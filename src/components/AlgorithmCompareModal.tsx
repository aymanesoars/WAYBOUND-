import { useState } from 'react';
import { ALGORITHM_META } from '../game/pathfinding/algorithms';
import { FREE_ROAM_DESTINATIONS } from '../game/missions';
import type {
  ComparisonBundle,
  EscapeRunSummary,
  PathfindingAlgorithmId,
} from '../game/types';
import { HAZARD_ZONES, PEACE_ISLAND, SEA_BRIDGES, SEA_ISLETS } from '../game/world/terrain';
import { buildWayboundWorldGraph } from '../game/world/worldGraph';

interface AlgorithmCompareModalProps {
  bundle: ComparisonBundle;
  context: 'expedition' | 'inspect';
  escapeSummary: EscapeRunSummary | null;
  compareAllInWorld: boolean;
  onClose: () => void;
  onToggleCompareInWorld: (enabled: boolean) => void;
  onChooseDestination: (nodeId: string) => void;
  onSelectAlgorithm: (algo: PathfindingAlgorithmId) => void;
  onReplayBattle: () => void;
}

const STATIC_GRAPH = buildWayboundWorldGraph();

function RouteComparisonMap({
  bundle,
  focusAlgo,
}: {
  bundle: ComparisonBundle;
  focusAlgo: 'all' | PathfindingAlgorithmId;
}) {
  const width = 290;
  const height = 356;
  const half = width / 2;
  const toX = (x: number) => half + x * 1.06;
  const toY = (z: number) => 300 + z * 0.66;

  const algos: PathfindingAlgorithmId[] =
    focusAlgo === 'all' ? ['dijkstra', 'astar', 'greedy'] : [focusAlgo];

  const exploredSet =
    focusAlgo !== 'all' ? new Set(bundle.results[focusAlgo].exploredOrder) : null;

  return (
    <div className="rounded-lg bg-[#102026] border border-[#e2c892]/25 p-2 flex items-center justify-center">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full max-w-[290px] h-auto"
        aria-label="Ocean archipelago algorithm route comparison map"
      >
        <rect x="0" y="0" width={width} height={height} rx="6" fill="#111821" />
        {/* Far-North Celestial Peace Sanctuary Island (z=-328, r=74) */}
        <ellipse
          cx={toX(PEACE_ISLAND.x)}
          cy={toY(PEACE_ISLAND.z)}
          rx={PEACE_ISLAND.radius * 1.0}
          ry={PEACE_ISLAND.radius * 0.64}
          fill="#2e7a52"
          stroke="#ffe28a"
          strokeWidth="1.5"
        />
        <text x={toX(0)} y={toY(-388)} textAnchor="middle" fill="#ffeba6" fontSize="8" fontWeight="700">
          CELESTIAL PEACE ISLAND
        </text>
        <text x={toX(-36)} y={toY(-165)} textAnchor="middle" fill="#7aa6ba" fontSize="7" fontWeight="700" opacity="0.8">
          172m
        </text>
        <text x={toX(-36)} y={toY(-151)} textAnchor="middle" fill="#7aa6ba" fontSize="6.4" fontWeight="700" opacity="0.72">
          STRAIT
        </text>

        {/* All 15 Real Ocean Bridges spanning the Abyssal Strait */}
        {SEA_BRIDGES.map((br) => (
          <line
            key={br.id}
            x1={toX(br.ax)}
            y1={toY(br.az)}
            x2={toX(br.bx)}
            y2={toY(br.bz)}
            stroke={br.kind === 'safe' ? '#d9bc7a' : '#d65e40'}
            strokeWidth={br.kind === 'safe' ? 3.8 : 2.8}
            strokeDasharray={br.kind === 'hazard' ? '4 3' : undefined}
            strokeOpacity={0.85}
          />
        ))}

        {/* All 8 Real Ocean Islets */}
        {SEA_ISLETS.map((isl) => (
          <circle
            key={isl.id}
            cx={toX(isl.x)}
            cy={toY(isl.z)}
            r={Math.max(8, isl.radius * 0.78)}
            fill={isl.kind === 'hazard_center' ? '#6d2e24' : '#3a7a64'}
            stroke={isl.kind === 'hazard_center' ? '#f47b52' : '#7ef3e0'}
            strokeWidth="1.2"
          />
        ))}

        {/* Volcanic Danger Island */}
        <path
          d={`M ${toX(-98)} ${toY(6)} Q ${toX(-78)} ${toY(-70)} ${toX(0)} ${toY(-86)} Q ${toX(78)} ${toY(-70)} ${toX(98)} ${toY(6)} Q ${toX(78)} ${toY(58)} ${toX(0)} ${toY(64)} Q ${toX(-78)} ${toY(58)} ${toX(-98)} ${toY(6)} Z`}
          fill="#2b2224"
          stroke="#c96a4a"
          strokeOpacity="0.65"
          strokeWidth="1.2"
        />

        {/* Hazard zones highlighted softly so Greedy traps jump out visually */}
        {HAZARD_ZONES.map((hz) => (
          <g key={hz.id}>
            <circle
              cx={toX(hz.x)}
              cy={toY(hz.z)}
              r={Math.max(7, hz.radius * 0.72)}
              fill={hz.kind === 'mire' ? 'rgba(154,186,62,0.22)' : 'rgba(218,96,62,0.26)'}
              stroke={hz.kind === 'mire' ? '#a5c44e' : '#de6e4b'}
              strokeWidth="0.9"
              strokeDasharray="3 2"
            />
          </g>
        ))}

        {/* Background road graph edges */}
        {Array.from(STATIC_GRAPH.adjacency.entries()).map(([fromId, edges]) => {
          const na = STATIC_GRAPH.nodes.get(fromId);
          if (!na) return null;
          return edges.map((e) => {
            if (e.from > e.to) return null;
            const nb = STATIC_GRAPH.nodes.get(e.to);
            if (!nb) return null;
            const isHaz = e.kind === 'mire' || e.kind === 'briar';
            return (
              <line
                key={`${e.from}-${e.to}`}
                x1={toX(na.x)}
                y1={toY(na.z)}
                x2={toX(nb.x)}
                y2={toY(nb.z)}
                stroke={isHaz ? '#c66d4a' : '#8ea398'}
                strokeOpacity={isHaz ? 0.35 : 0.25}
                strokeWidth={isHaz ? 1.1 : 0.9}
              />
            );
          });
        })}

        {/* Explored node halos when spotlighting one algorithm */}
        {exploredSet &&
          Array.from(exploredSet).map((nid) => {
            const nd = STATIC_GRAPH.nodes.get(nid);
            if (!nd) return null;
            return (
              <circle
                key={`exp-${nid}`}
                cx={toX(nd.x)}
                cy={toY(nd.z)}
                r={5.5}
                fill={ALGORITHM_META[focusAlgo as PathfindingAlgorithmId].colorHex}
                fillOpacity={0.26}
                stroke={ALGORITHM_META[focusAlgo as PathfindingAlgorithmId].colorHex}
                strokeWidth={1.1}
              />
            );
          })}

        {/* Algorithm path lines (offset slightly when overlaid so all 3 stay visible) */}
        {algos.map((algo, idx) => {
          const res = bundle.results[algo];
          const offset = focusAlgo === 'all' ? (idx - 1) * 2.1 : 0;
          const pts = res.nodeIds
            .map((id) => STATIC_GRAPH.nodes.get(id))
            .filter((n): n is NonNullable<typeof n> => Boolean(n))
            .map((n) => `${toX(n.x) + offset},${toY(n.z) + offset}`)
            .join(' ');
          return (
            <polyline
              key={algo}
              points={pts}
              fill="none"
              stroke={ALGORITHM_META[algo].colorHex}
              strokeWidth={focusAlgo === 'all' ? 2.6 : 3.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity={0.95}
            />
          );
        })}

        {/* Start & Goal pins */}
        {(() => {
          const s = STATIC_GRAPH.nodes.get(bundle.startNodeId);
          const g = STATIC_GRAPH.nodes.get(bundle.goalNodeId);
          return (
            <>
              {s && (
                <circle
                  cx={toX(s.x)}
                  cy={toY(s.z)}
                  r={5}
                  fill="#fff6df"
                  stroke="#132224"
                  strokeWidth="1.5"
                />
              )}
              {g && (
                <polygon
                  points={`${toX(g.x)},${toY(g.z) - 6.8} ${toX(g.x) + 5.8},${toY(g.z)} ${toX(g.x)},${toY(g.z) + 6.8} ${toX(g.x) - 5.8},${toY(g.z)}`}
                  fill="#ffda6b"
                  stroke="#132224"
                  strokeWidth="1.4"
                />
              )}
            </>
          );
        })()}

        <text x={toX(24)} y={toY(18.5)} textAnchor="middle" fill="#c7e278" fontSize="8" fontWeight="600">
          Mire
        </text>
        <text x={toX(2)} y={toY(-41)} textAnchor="middle" fill="#f19576" fontSize="8" fontWeight="600">
          Briar
        </text>
      </svg>
    </div>
  );
}

export function AlgorithmCompareModal({
  bundle,
  context,
  escapeSummary,
  compareAllInWorld,
  onClose,
  onToggleCompareInWorld,
  onChooseDestination,
  onSelectAlgorithm,
  onReplayBattle,
}: AlgorithmCompareModalProps) {
  const [focusAlgo, setFocusAlgo] = useState<'all' | PathfindingAlgorithmId>('all');

  const list: PathfindingAlgorithmId[] = ['dijkstra', 'astar', 'greedy'];
  const maxTime = Math.max(...list.map((a) => bundle.results[a].estimatedTravelSec), 1);
  const maxDist = Math.max(...list.map((a) => bundle.results[a].distanceMeters), 1);
  const maxCost = Math.max(...list.map((a) => bundle.results[a].totalCost), 1);
  const maxNodes = Math.max(...list.map((a) => bundle.results[a].exploredNodes), 1);

  const chosenAlgo = escapeSummary?.chosenAlgorithm ?? null;
  const fastestAlgo = list.reduce((best, a) =>
    bundle.results[a].estimatedTravelSec < bundle.results[best].estimatedTravelSec ? a : best,
  );
  const chosenResult = chosenAlgo ? bundle.results[chosenAlgo] : null;
  const fastestResult = bundle.results[fastestAlgo];
  const timeDiffSec =
    chosenResult ? Number((chosenResult.estimatedTravelSec - fastestResult.estimatedTravelSec).toFixed(1)) : 0;

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      style={{ background: 'rgba(10, 22, 26, 0.7)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Algorithm comparison report"
    >
      <div className="hud-panel rounded-xl w-[min(960px,96vw)] max-h-[92vh] overflow-y-auto p-6 sm:p-7">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#e2c892]/20 pb-4 mb-5">
          <div>
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#6ef0cc] mb-1">
              {context === 'expedition'
                ? 'Main Report · Escape Route Algorithm Comparison'
                : 'Main Feature · Dijkstra vs A* vs Greedy Best-First'}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#f8f0dc]">
              Algorithm Route Comparison
            </h2>
            <p className="text-xs text-[#bfd0ca] mt-1">
              Route: <strong className="text-[#f4e5b8]">{bundle.startLabel}</strong> →{' '}
              <strong className="text-[#f4e5b8]">{bundle.goalLabel}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="hud-button-secondary text-xs font-medium px-4 py-2 rounded-md cursor-pointer"
          >
            {context === 'expedition' ? 'Explore Peace' : 'Close'}
          </button>
        </div>

        {/* High-visibility Side-by-Side Gap Callout */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-5">
          <div className="rounded-lg px-3.5 py-2.5 bg-[#102126] border border-[#4ca8f0]/45">
            <div className="text-[10px] uppercase tracking-wider text-[#90c7f5]">Safe Highway (Dijkstra / A*)</div>
            <div className="text-base font-bold text-[#f7f0de] tabular-nums">
              {bundle.results.dijkstra.distanceMeters.toFixed(0)}m · {bundle.results.dijkstra.estimatedTravelSec.toFixed(1)}s
            </div>
          </div>
          <div className="rounded-lg px-3.5 py-2.5 bg-[#102126] border border-[#f47b52]/50">
            <div className="text-[10px] uppercase tracking-wider text-[#f8a68a]">Direct Trap (Greedy)</div>
            <div className="text-base font-bold text-[#f7f0de] tabular-nums">
              {bundle.results.greedy.distanceMeters.toFixed(0)}m · {bundle.results.greedy.estimatedTravelSec.toFixed(1)}s
            </div>
          </div>
          <div className="rounded-lg px-3.5 py-2.5 bg-[#102126] border border-[#44e3c0]/45">
            <div className="text-[10px] uppercase tracking-wider text-[#7df0dd]">Real Difference</div>
            <div className="text-sm font-bold text-[#f7f0de] tabular-nums">
              {Math.abs(bundle.results.dijkstra.distanceMeters - bundle.results.greedy.distanceMeters).toFixed(0)}m gap ·{' '}
              {(bundle.results.greedy.estimatedTravelSec - bundle.results.dijkstra.estimatedTravelSec) >= 0 ? '+' : ''}
              {(bundle.results.greedy.estimatedTravelSec - bundle.results.dijkstra.estimatedTravelSec).toFixed(1)}s Greedy
            </div>
          </div>
        </div>

        {/* Actual Escape Summary Banner */}
        {escapeSummary && chosenAlgo && chosenResult && (
          <div className="rounded-lg mb-5 px-4 py-3.5 border border-[#6ef0cc]/35 bg-[#122b2e] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span
                className="w-3 h-3 rounded-full shrink-0"
                style={{ backgroundColor: ALGORITHM_META[chosenAlgo].colorHex }}
              />
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#9ddad0]">
                  Your Escape Choice: <strong className="text-[#f7f0de]">{ALGORITHM_META[chosenAlgo].name}</strong>
                </div>
                <div className="text-xs sm:text-sm text-[#e8f0ed]">
                  {timeDiffSec <= 0.1
                    ? `You picked the fastest route! Saved ${Math.max(
                        0,
                        bundle.results.greedy.estimatedTravelSec - chosenResult.estimatedTravelSec,
                      ).toFixed(1)}s over cutting through hazards.`
                    : `Taking ${ALGORITHM_META[chosenAlgo].shortName} added about +${timeDiffSec.toFixed(1)}s compared to ${ALGORITHM_META[fastestAlgo].shortName}'s safe road.`}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-5 text-xs tabular-nums">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#9cb9b4]">Actual Time</div>
                <div className="text-base font-bold text-[#f9f1dc]">
                  {escapeSummary.actualTravelSec.toFixed(1)}s
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#9cb9b4]">Walked</div>
                <div className="text-base font-bold text-[#7df0dd]">
                  {escapeSummary.actualWalkedMeters}m
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#9cb9b4]">Rings</div>
                <div className="text-base font-bold text-[#6ef0cc]">
                  {escapeSummary.boostRingsHit}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#9cb9b4]">Drones</div>
                <div className="text-base font-bold text-[#f5d57a]">
                  {escapeSummary.ambushRobotsDefeated}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#9cb9b4]">Hazards</div>
                <div
                  className="text-base font-bold"
                  style={{ color: escapeSummary.hazardHits > 0 ? '#f4936a' : '#6ef0cc' }}
                >
                  {escapeSummary.hazardHits}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Main 2-column grid: Map + Side-by-side Metrics */}
        <div className="grid grid-cols-1 lg:grid-cols-[305px_1fr] gap-6 items-start">
          <div className="flex flex-col gap-3">
            {/* Focus filter buttons */}
            <div className="grid grid-cols-4 gap-1 p-1 rounded-md bg-[#0e191c] border border-[#e2c892]/20">
              {(['all', 'dijkstra', 'astar', 'greedy'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFocusAlgo(tab)}
                  className={`py-1.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                    focusAlgo === tab
                      ? 'bg-[#22393e] text-[#f8efd7]'
                      : 'text-[#9cb0aa] hover:text-[#e8e3d5]'
                  }`}
                >
                  {tab === 'all' ? 'All 3' : ALGORITHM_META[tab].shortName}
                </button>
              ))}
            </div>

            <RouteComparisonMap bundle={bundle} focusAlgo={focusAlgo} />

            {/* Sandbox route tester */}
            <div className="text-left">
              <label
                htmlFor="dest-picker"
                className="block text-[11px] uppercase tracking-wider text-[#b9c9c3] mb-1.5"
              >
                Test Another Destination
              </label>
              <select
                id="dest-picker"
                value={bundle.goalNodeId}
                onChange={(e) => {
                  onChooseDestination(e.target.value);
                  onClose();
                }}
                className="w-full rounded-md bg-[#101e22] border border-[#e2c892]/35 text-xs text-[#f2ebda] px-3 py-2 cursor-pointer"
              >
                {FREE_ROAM_DESTINATIONS.map((d) => (
                  <option key={d.nodeId} value={d.nodeId}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Right column: real computed comparison table & insight */}
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-3">
              {list.map((algo) => {
                const res = bundle.results[algo];
                const meta = ALGORITHM_META[algo];
                const isFocused = focusAlgo === 'all' || focusAlgo === algo;
                const isYourChoice = chosenAlgo === algo;
                const isFastest = algo === fastestAlgo;
                return (
                  <div
                    key={algo}
                    className={`rounded-lg p-3.5 border transition-opacity ${
                      isFocused ? 'opacity-100' : 'opacity-45'
                    }`}
                    style={{
                      background: isYourChoice
                        ? 'rgba(20, 42, 46, 0.94)'
                        : 'rgba(13, 24, 27, 0.85)',
                      borderColor: isYourChoice ? meta.colorHex : `${meta.colorHex}55`,
                      boxShadow: isYourChoice ? `0 0 0 1px ${meta.colorHex}55` : 'none',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: meta.colorHex }}
                        />
                        <span className="font-display text-sm sm:text-base font-bold text-[#f7f0de]">
                          {meta.name}
                        </span>
                        <span className="text-[11px] font-mono text-[#9db4ae]">
                          {meta.formula}
                        </span>
                        {isYourChoice && (
                          <span
                            className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#f5d57a]/18 text-[#f9df94] border border-[#f5d57a]/50"
                          >
                            Your Choice
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-[11px] font-semibold">
                        <span style={{ color: res.optimal ? '#6ef0cc' : '#f4936a' }}>
                          {res.optimal
                            ? isFastest
                              ? 'Optimal & Fastest'
                              : 'Optimal'
                            : `+${res.costPercentOverOptimal}% Cost`}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectAlgorithm(algo);
                            onToggleCompareInWorld(false);
                            onClose();
                          }}
                          className="underline text-[#e8cf90] hover:text-[#fff1c9] cursor-pointer"
                        >
                          Follow
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-[#9db2ac]">
                          Est. Time
                        </div>
                        <div className="tabular-nums font-bold text-sm text-[#f7f1e0]">
                          {res.estimatedTravelSec.toFixed(1)}s
                        </div>
                        <div className="h-1.5 mt-1 rounded bg-[#091215] overflow-hidden">
                          <div
                            className="h-full rounded"
                            style={{
                              width: `${(res.estimatedTravelSec / maxTime) * 100}%`,
                              backgroundColor: meta.colorHex,
                            }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-[#9db2ac]">
                          Distance
                        </div>
                        <div className="tabular-nums font-bold text-sm text-[#f7f1e0]">
                          {res.distanceMeters.toFixed(1)}m
                        </div>
                        <div className="h-1.5 mt-1 rounded bg-[#091215] overflow-hidden">
                          <div
                            className="h-full rounded opacity-80"
                            style={{
                              width: `${(res.distanceMeters / maxDist) * 100}%`,
                              backgroundColor: meta.colorHex,
                            }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-[#9db2ac]">
                          Total Cost
                        </div>
                        <div className="tabular-nums font-bold text-sm text-[#f7f1e0]">
                          {res.totalCost.toFixed(1)}
                        </div>
                        <div className="h-1.5 mt-1 rounded bg-[#091215] overflow-hidden">
                          <div
                            className="h-full rounded"
                            style={{
                              width: `${(res.totalCost / maxCost) * 100}%`,
                              backgroundColor: meta.colorHex,
                            }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-[#9db2ac]">
                          Nodes
                        </div>
                        <div className="tabular-nums font-bold text-sm text-[#f7f1e0]">
                          {res.exploredNodes}
                        </div>
                        <div className="h-1.5 mt-1 rounded bg-[#091215] overflow-hidden">
                          <div
                            className="h-full rounded"
                            style={{
                              width: `${(res.exploredNodes / maxNodes) * 100}%`,
                              backgroundColor: meta.colorHex,
                            }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-[#9db2ac]">
                          Hazard Delay
                        </div>
                        <div
                          className="tabular-nums font-bold text-sm"
                          style={{ color: res.hazardDelaySec > 0 ? '#f4936a' : '#6ef0cc' }}
                        >
                          {res.hazardDelaySec > 0 ? `+${res.hazardDelaySec.toFixed(1)}s` : '0.0s'}
                        </div>
                        <div className="text-[10px] text-[#8fa49e] mt-0.5">
                          {res.hazardCost > 0 ? `Penalty +${res.hazardCost.toFixed(0)}` : 'Safe road'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-[#9db2ac]">
                          Compute
                        </div>
                        <div className="tabular-nums font-bold text-sm text-[#f7f1e0]">
                          {res.executionUs.toFixed(1)} µs
                        </div>
                        <div className="text-[10px] text-[#8fa49e] mt-0.5">
                          CPU time
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Dynamic computed insight */}
            <div className="rounded-lg px-4 py-3 bg-[#15292d] border border-[#e2c892]/25 text-xs sm:text-sm text-[#ece5d5] leading-relaxed">
              {bundle.insight}
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  onToggleCompareInWorld(!compareAllInWorld);
                  onClose();
                }}
                className="hud-button-secondary text-xs font-medium px-4 py-2.5 rounded-md cursor-pointer"
              >
                {compareAllInWorld ? 'Show Single Route in 3D' : 'Overlay All 3 in 3D'}
              </button>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onReplayBattle}
                  className="hud-button-secondary text-xs font-medium px-4 py-2.5 rounded-md cursor-pointer"
                >
                  Replay Danger Sector
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="hud-button-primary font-display text-xs font-bold tracking-wider uppercase px-5 py-2.5 rounded-md cursor-pointer"
                >
                  Explore Peace Sanctuary
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
