import { formatTime } from '../game/gameState';
import { ALGORITHM_META } from '../game/pathfinding/algorithms';
import type { HudSnapshot, PathfindingAlgorithmId, VictorySnapshot } from '../game/types';
import { HAZARD_ZONES, PEACE_ISLAND, SEA_BRIDGES, SEA_ISLETS } from '../game/world/terrain';
import { PWAInstallButton } from './PWAInstallButton';

interface GameShellProps {
  hud: HudSnapshot;
  victory: VictorySnapshot | null;
  compareOpen: boolean;
  settingsOpen: boolean;
  onStart: () => void;
  onResume: () => void;
  onPause: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onInteract: () => void;
  onAdvanceDialogue: () => void;
  onKeepExploring: () => void;
  onSelectAlgorithm: (algo: PathfindingAlgorithmId) => void;
  onChooseUltimateAlgorithm: (algo: PathfindingAlgorithmId) => void;
  onDismissUltimatePrompt: () => void;
  onCastWayfinder: () => void;
  onToggleCompareInWorld: () => void;
  onOpenComparison: () => void;
}

function WayboundCrest({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 88 88" className={className} fill="none" aria-hidden="true">
      <circle cx="44" cy="44" r="39" stroke="#e2be76" strokeWidth="1.6" strokeOpacity="0.65" />
      <circle cx="44" cy="44" r="32" stroke="#e2be76" strokeWidth="1" strokeOpacity="0.4" strokeDasharray="3 4" />
      <path d="M44 6 L50 38 L44 33 L38 38 Z" fill="#f3d896" stroke="#182325" strokeWidth="1.2" />
      <path d="M44 82 L50 50 L44 55 L38 50 Z" fill="#b7914a" stroke="#182325" strokeWidth="1.2" />
      <path d="M6 44 L38 38 L33 44 L38 50 Z" fill="#b7914a" stroke="#182325" strokeWidth="1.2" />
      <path d="M82 44 L50 38 L55 44 L50 50 Z" fill="#e2be76" stroke="#182325" strokeWidth="1.2" />
      <circle cx="44" cy="44" r="6.5" fill="#6ae8dc" stroke="#182325" strokeWidth="1.5" />
      <circle cx="44" cy="44" r="2.2" fill="#e9fffc" />
    </svg>
  );
}

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
      <path
        d="M12 20.6C11.7 20.6 11.4 20.5 11.2 20.3C6.1 15.8 3 12.9 3 9.1C3 6.2 5.2 4 8 4C9.7 4 11.2 4.8 12 6.1C12.8 4.8 14.3 4 16 4C18.8 4 21 6.2 21 9.1C21 12.9 17.9 15.8 12.8 20.3C12.6 20.5 12.3 20.6 12 20.6Z"
        fill={filled ? '#d4584b' : 'rgba(18, 28, 30, 0.72)'}
        stroke={filled ? '#f6cabd' : 'rgba(226, 200, 146, 0.45)'}
        strokeWidth="1.7"
      />
    </svg>
  );
}

function CheckIcon({ done }: { done: boolean }) {
  return (
    <span
      className={`w-4 h-4 rounded flex items-center justify-center text-[10px] font-bold shrink-0 border ${
        done
          ? 'bg-[#2a5c4f] border-[#6ef0cc] text-[#9ffae0]'
          : 'bg-[#122024] border-[#e2c892]/35 text-transparent'
      }`}
      aria-hidden="true"
    >
      ✓
    </span>
  );
}

function IslandMinimap({
  markers,
  paths,
  peaceMode,
  sealedGates,
}: {
  markers: HudSnapshot['minimapMarkers'];
  paths: HudSnapshot['minimapPaths'];
  peaceMode: boolean;
  sealedGates: boolean;
}) {
  const width = 158;
  const height = 192;
  const half = width / 2;
  // Real archipelago chart: Danger Island (+64) -> 172m Abyssal Strait (8 islets, 15 bridges) -> Expanded 74m Peace Island (-328)!
  const toX = (x: number) => half + x * 0.56;
  const toY = (z: number) => 162 + z * 0.355;
  const player = markers.find((m) => m.kind === 'player');
  const gateBridges = SEA_BRIDGES.filter((b) => b.id === 'br-w0' || b.id === 'br-c0' || b.id === 'br-e0');

  return (
    <div
      className="hud-panel relative rounded-xl flex items-center justify-center overflow-hidden"
      style={{ width, height }}
      aria-label="Ocean archipelago compass map"
    >
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full">
        <rect x="0" y="0" width={width} height={height} fill={peaceMode ? '#144452' : '#131820'} />
        {/* Far-North Celestial Peace Sanctuary Island (z=-328, r=74) */}
        <ellipse
          cx={toX(PEACE_ISLAND.x)}
          cy={toY(PEACE_ISLAND.z)}
          rx={PEACE_ISLAND.radius * 0.55}
          ry={PEACE_ISLAND.radius * 0.35}
          fill="#2f8558"
          stroke="#ffe28a"
          strokeOpacity="0.95"
          strokeWidth="1.2"
        />
        {/* All 15 Real Ocean Bridges spanning the 172m Abyssal Strait */}
        {SEA_BRIDGES.map((br) => (
          <line
            key={br.id}
            x1={toX(br.ax)}
            y1={toY(br.az)}
            x2={toX(br.bx)}
            y2={toY(br.bz)}
            stroke={br.kind === 'safe' ? '#d9bc7a' : '#d65e40'}
            strokeWidth={br.kind === 'safe' ? 2.4 : 1.8}
            strokeDasharray={br.kind === 'hazard' ? '2.5 2' : undefined}
            strokeOpacity={0.9}
          />
        ))}
        {/* All 8 Real Ocean Islets */}
        {SEA_ISLETS.map((isl) => (
          <circle
            key={isl.id}
            cx={toX(isl.x)}
            cy={toY(isl.z)}
            r={Math.max(4.5, isl.radius * 0.4)}
            fill={isl.kind === 'hazard_center' ? '#6d2e24' : '#3a7a64'}
            stroke={isl.kind === 'hazard_center' ? '#f47b52' : '#7ef3e0'}
            strokeWidth="0.9"
          />
        ))}
        {/* Volcanic Danger Island (south) */}
        <path
          d={`M ${toX(-102)} ${toY(6)} Q ${toX(-82)} ${toY(-72)} ${toX(0)} ${toY(-86)} Q ${toX(82)} ${toY(-72)} ${toX(102)} ${toY(6)} Q ${toX(82)} ${toY(58)} ${toX(0)} ${toY(66)} Q ${toX(-82)} ${toY(58)} ${toX(-102)} ${toY(6)} Z`}
          fill={peaceMode ? '#3b4a42' : '#2d2324'}
          stroke="#d4724e"
          strokeOpacity="0.6"
          strokeWidth="1.1"
        />
        {/* Sealed Ocean Gate markers while missions remain active */}
        {sealedGates &&
          gateBridges.map((g) => (
            <g key={`lock-${g.id}`}>
              <rect
                x={toX(g.ax) - 4.5}
                y={toY(g.az) - 1.6}
                width={9}
                height={3.2}
                rx={1}
                fill="#ff5a36"
                stroke="#ffdf7a"
                strokeWidth="0.7"
              />
            </g>
          ))}
        {HAZARD_ZONES.map((hz) => (
          <circle
            key={hz.id}
            cx={toX(hz.x)}
            cy={toY(hz.z)}
            r={Math.max(3.5, hz.radius * 0.36)}
            fill={hz.kind === 'mire' ? 'rgba(154,186,62,0.36)' : 'rgba(218,96,62,0.4)'}
          />
        ))}
        <path
          d={`M ${toX(-34)} ${toY(-5)} Q ${toX(-12)} ${toY(-3)} ${toX(0)} ${toY(-5)} Q ${toX(14)} ${toY(-7)} ${toX(34)} ${toY(-5)}`}
          fill="none"
          stroke="#469ca8"
          strokeWidth="2.4"
          strokeLinecap="round"
        />

        {paths.map((line, idx) => {
          const offset = paths.length > 1 ? (idx - 1) * 1.3 : 0;
          const pts = line.points.map((p) => `${toX(p.x) + offset},${toY(p.z) + offset}`).join(' ');
          return (
            <polyline
              key={line.algorithm}
              points={pts}
              fill="none"
              stroke={ALGORITHM_META[line.algorithm].colorHex}
              strokeWidth={paths.length > 1 ? 1.8 : 2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}

        <text x={half} y={13} textAnchor="middle" fill="#edd395" fontSize="7.4" fontWeight="700" fontFamily="Cinzel, Georgia, serif">
          PEACE ISLE
        </text>
        <text x={toX(-34)} y={toY(-163)} textAnchor="middle" fill="#7aa6ba" fontSize="6.0" fontWeight="700" opacity="0.8">
          172m
        </text>
        <text x={toX(-34)} y={toY(-148)} textAnchor="middle" fill="#7aa6ba" fontSize="5.4" fontWeight="700" opacity="0.72">
          STRAIT
        </text>

        {markers.map((m) => {
          const cx = toX(m.x);
          const cy = toY(m.z);
          if (m.kind === 'player') return null;
          if (m.kind === 'beacon') {
            return (
              <polygon
                key={m.id}
                points={`${cx},${cy - 5.5} ${cx + 4.5},${cy} ${cx},${cy + 5.5} ${cx - 4.5},${cy}`}
                fill="#ffe072"
                stroke="#132224"
                strokeWidth="1.2"
              />
            );
          }
          if (m.kind === 'npc') {
            return (
              <circle
                key={m.id}
                cx={cx}
                cy={cy}
                r={2.8}
                fill={m.active ? '#f7d572' : '#93b0cb'}
                stroke="#132224"
                strokeWidth="1"
              />
            );
          }
          if (m.kind === 'shard') {
            return (
              <polygon
                key={m.id}
                points={`${cx},${cy - 3.2} ${cx + 2.5},${cy} ${cx},${cy + 3.2} ${cx - 2.5},${cy}`}
                fill="#ffcf5c"
                stroke="#1b231e"
                strokeWidth="0.9"
              />
            );
          }
          if (m.kind === 'target') {
            return (
              <g key={m.id}>
                <circle cx={cx} cy={cy} r={3.4} fill="none" stroke="#4ef5e2" strokeWidth="1.2" />
                <circle cx={cx} cy={cy} r={1.2} fill="#fff3b5" />
              </g>
            );
          }
          if (m.kind === 'robot') {
            return <circle key={m.id} cx={cx} cy={cy} r={3.0} fill="#ff5d47" stroke="#220e0b" strokeWidth="1" />;
          }
          return <circle key={m.id} cx={cx} cy={cy} r={1.8} fill="#b7d5ce" stroke="#132224" strokeWidth="0.8" />;
        })}

        {player && (() => {
          const px = toX(player.x);
          const py = toY(player.z);
          const deg = ((player.yaw ?? Math.PI) * 180) / Math.PI;
          return (
            <g transform={`translate(${px}, ${py}) rotate(${180 - deg})`}>
              <polygon points="0,-5.8 3.6,3.8 0,1.8 -3.6,3.8" fill="#fff6df" stroke="#132224" strokeWidth="1.1" />
            </g>
          );
        })()}
      </svg>
    </div>
  );
}

export function GameShell({
  hud,
  victory,
  compareOpen,
  settingsOpen,
  onStart,
  onResume,
  onPause,
  onRestart,
  onReturnTitle,
  onToggleMute,
  onOpenSettings,
  onInteract,
  onAdvanceDialogue,
  onKeepExploring,
  onSelectAlgorithm,
  onChooseUltimateAlgorithm,
  onDismissUltimatePrompt,
  onCastWayfinder,
  onToggleCompareInWorld,
  onOpenComparison,
}: GameShellProps) {
  const activeMeta = ALGORITHM_META[hud.selectedAlgorithm];
  const isPeace = hud.questStage === 'peace';
  const isMissions = hud.questStage === 'missions';
  const isEscape = hud.questStage === 'escape';
  const targetsDone = hud.targetsHit >= hud.targetsRequired;
  const robotsDone = hud.robotsDefeated >= hud.robotsRequired;
  const timerUrgent = hud.sectorTimeLeftSec <= 30;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden text-[#f4ede0]">
      {/* TITLE SCREEN */}
      {hud.phase === 'title' && (
        <div className="pointer-events-auto relative w-full h-full flex flex-col justify-between p-8 sm:p-12">
          <div
            className="pointer-events-none fixed inset-0"
            style={{
              background:
                'linear-gradient(100deg, rgba(12,18,24,0.74) 0%, rgba(12,18,24,0.36) 40%, rgba(12,18,24,0.0) 70%), linear-gradient(0deg, rgba(12,18,24,0.62) 0%, rgba(12,18,24,0) 30%)',
            }}
          />
          <div className="relative z-10 max-w-2xl pt-2">
            <div className="flex items-center gap-4 mb-4">
              <WayboundCrest className="w-16 h-16 shrink-0" />
              <h1
                className="font-display text-5xl sm:text-6xl font-bold tracking-[0.14em] text-[#f9f2e1] hud-text-shadow"
                style={{ lineHeight: 1.05 }}
              >
                WAYBOUND
              </h1>
            </div>
            <p className="text-base sm:text-lg text-[#e7e0cf] hud-text-shadow max-w-md leading-relaxed mb-7">
              Break through Danger Island&apos;s varied robot army — Scouts, Snipers, Bulwarks, Flankers, Mortars, Gate Enforcers, and the Shrine Warden Boss — to shatter the 3 sealed ocean gates. Compare Dijkstra, A*, and Greedy across a 172m sea strait, then stay on the lush Peace Island to launch sky lanterns, play harmony chimes, and race boost rings!
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onStart();
                }}
                className="hud-button-primary font-display text-sm sm:text-base font-bold tracking-[0.12em] uppercase px-8 py-3.5 rounded-md cursor-pointer whitespace-nowrap"
              >
                Start Escape
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenSettings();
                }}
                className="hud-button-secondary font-display text-xs sm:text-sm font-semibold tracking-[0.1em] uppercase px-5 py-3.5 rounded-md cursor-pointer whitespace-nowrap"
              >
                Settings
              </button>
              <PWAInstallButton variant="title" />
            </div>
          </div>
          <div className="relative z-10 text-xs sm:text-sm text-[#e6dfd0]/90 hud-text-shadow">
            WASD Move · Hold Right-Click Aim · Click / Hold F Charge Shot · Space Jump · Esc Pause
          </div>
        </div>
      )}

      {/* PLAYING HUD */}
      {hud.phase === 'playing' && (
        <>
          {/* Top-Left: World Status, Vitality & Two-Mission Checklist */}
          <div className="fixed top-4 left-4 flex flex-col gap-2.5 max-w-[300px]">
            <div className="hud-panel rounded-lg px-3.5 py-2.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-[10px] font-bold uppercase tracking-[0.14em] ${
                    isPeace ? 'text-[#7bf2cf]' : 'text-[#ff9c78]'
                  }`}
                >
                  {isPeace ? 'Celestial Peace' : 'Volcanic Danger'}
                </span>
                {isMissions ? (
                  <span
                    className={`tabular-nums text-xs font-bold ${
                      timerUrgent ? 'text-[#ff6a4f]' : 'text-[#f8e19f]'
                    }`}
                  >
                    {formatTime(hud.sectorTimeLeftSec)}
                  </span>
                ) : (
                  <span className="text-[11px] font-medium tracking-wider uppercase text-[#e4c686]">
                    {hud.regionName}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1" aria-label={`Health ${hud.health} of ${hud.maxHealth}`}>
                  {Array.from({ length: hud.maxHealth }).map((_, idx) => (
                    <HeartIcon key={idx} filled={idx < hud.health} />
                  ))}
                </div>
                <span className="tabular-nums text-xs font-semibold text-[#f5d57a]">
                  {hud.score} pts
                </span>
              </div>
            </div>

            <div className="hud-panel rounded-lg px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-display text-xs font-semibold tracking-wider uppercase text-[#ecd08e]">
                  {hud.objectiveTitle}
                </span>
              </div>
              <p className="text-[11px] text-[#d7dfd9] leading-snug mb-2">{hud.objectiveDetail}</p>

              {/* Show clean 3-mission Robot Checklist while on Danger Island */}
              {isMissions && (
                <div className="flex flex-col gap-1.5 mb-2.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckIcon done={robotsDone} />
                      <span className={robotsDone ? 'line-through text-[#8fa79f]' : 'text-[#f2e8d4]'}>
                        Sentinel Robots
                      </span>
                    </div>
                    <span className="tabular-nums font-semibold text-[#ff9f7c]">
                      {Math.min(hud.robotsDefeated, hud.robotsRequired)}/{hud.robotsRequired}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckIcon done={targetsDone} />
                      <span className={targetsDone ? 'line-through text-[#8fa79f]' : 'text-[#f2e8d4]'}>
                        Gate Enforcers
                      </span>
                    </div>
                    <span className="tabular-nums font-semibold text-[#5cf7e6]">
                      {Math.min(hud.targetsHit, hud.targetsRequired)}/{hud.targetsRequired}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckIcon done={hud.bossDefeated} />
                      <span className={hud.bossDefeated ? 'line-through text-[#8fa79f]' : 'text-[#f2e8d4]'}>
                        Shrine Warden Boss
                      </span>
                    </div>
                    <span className="tabular-nums font-semibold text-[#ffd075]">
                      {hud.bossDefeated ? '1/1' : '0/1'}
                    </span>
                  </div>
                </div>
              )}

              {/* Ultimate Charge Gauge */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[10px] uppercase tracking-wider">
                  <span className={hud.ultimateUnlocked ? 'text-[#6ef0cc] font-semibold' : 'text-[#f2b57a]'}>
                    {hud.ultimateUnlocked ? 'Ultimate Wayfinder Active' : 'Ultimate Charge'}
                  </span>
                  <span className="tabular-nums text-[#f5d57a]">{hud.energy}%</span>
                </div>
                <div className="h-2 rounded-full bg-[#132226] overflow-hidden border border-[#e2c892]/25">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.round((hud.energy / Math.max(1, hud.maxEnergy)) * 100))}%`,
                      background: hud.ultimateUnlocked
                        ? 'linear-gradient(90deg, #44e3c0, #f5d57a)'
                        : 'linear-gradient(90deg, #f47b52, #f5c36b)',
                    }}
                  />
                </div>
              </div>
            </div>

            {hud.hazard !== 'none' && (
              <div className="rounded-md px-3 py-1.5 text-xs font-semibold border border-[#f2845a]/70 bg-[#4e2116]/85 text-[#ffd2be]">
                {hud.hazard === 'mire'
                  ? 'Sunken Mire · Heavy mud slowing you down'
                  : 'Briar Ravine · Thorns slowing you down'}
              </div>
            )}
          </div>

          {/* Top-Right: Utility Icon Buttons & Live Minimap */}
          <div className="fixed top-4 right-4 flex flex-col items-end gap-2.5">
            <div className="pointer-events-auto flex items-center gap-1.5">
              {/* Algorithm Comparison is the centerpiece — prominently highlighted once Ultimate unlocks */}
              {(hud.ultimateUnlocked || isEscape || isPeace) && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Open algorithm comparison report"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenComparison();
                  }}
                  className="hud-button-primary px-3 h-9 rounded-md text-xs font-bold tracking-wide cursor-pointer whitespace-nowrap"
                  title="Compare Algorithms [C]"
                >
                  Compare Routes [C]
                </button>
              )}
              <button
                type="button"
                tabIndex={-1}
                aria-label="Open settings"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenSettings();
                }}
                className="hud-button-secondary w-9 h-9 rounded-md flex items-center justify-center cursor-pointer"
                title="Settings & Controls"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0A1.65 1.65 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                className="hud-button-secondary w-9 h-9 rounded-md flex items-center justify-center cursor-pointer"
                title="Mute [M]"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 5L6 9H3v6h3l5 4V5z" />
                  {hud.muted ? (
                    <>
                      <line x1="17" y1="9" x2="21" y2="15" />
                      <line x1="21" y1="9" x2="17" y2="15" />
                    </>
                  ) : (
                    <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                  )}
                </svg>
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Restart adventure"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                className="hud-button-secondary w-9 h-9 rounded-md flex items-center justify-center cursor-pointer"
                title="Restart [R]"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Pause game"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onPause();
                }}
                className="hud-button-secondary w-9 h-9 rounded-md flex items-center justify-center cursor-pointer"
                title="Pause [P / Esc]"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
                  <rect x="6" y="5" width="4" height="14" rx="1" />
                  <rect x="14" y="5" width="4" height="14" rx="1" />
                </svg>
              </button>
            </div>
            <IslandMinimap
              markers={hud.minimapMarkers}
              paths={hud.minimapPaths}
              peaceMode={isPeace}
              sealedGates={isMissions}
            />
          </div>

          {/* Subtle damage edge flash */}
          {hud.hitFlash > 0.02 && (
            <div
              className="pointer-events-none fixed inset-0"
              style={{
                boxShadow: `inset 0 0 110px rgba(235, 68, 48, ${(hud.hitFlash * 0.55).toFixed(2)})`,
              }}
            />
          )}

          {/* Precision Tactical Crosshair (Zero Auto-Aim · Live Weak-Point Hover · Charge Ring · Hitmarker) */}
          {!hud.dialogue && !hud.ultimatePromptOpen && !compareOpen && !settingsOpen && (() => {
            const aim = hud.aim;
            const ringColor =
              aim.targetHover === 'crit'
                ? '#ffd95e'
                : aim.targetHover === 'beacon'
                  ? '#5bf7e8'
                  : aim.targetHover === 'body'
                    ? '#ff9372'
                    : aim.chargeRatio >= 0.72
                      ? '#ffe07d'
                      : '#8ef5ea';
            const outerSize = aim.isAiming ? 34 : 26;
            const gap = aim.isAiming ? 8 : 6;
            return (
              <div className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
                <div className="relative flex items-center justify-center" style={{ width: 56, height: 56 }}>
                  {/* Focused charge progress ring */}
                  {aim.chargeRatio > 0.04 && (
                    <svg viewBox="0 0 44 44" className="absolute inset-0 w-full h-full -rotate-90">
                      <circle
                        cx="22"
                        cy="22"
                        r="18"
                        fill="none"
                        stroke="rgba(255,255,255,0.18)"
                        strokeWidth="2.2"
                      />
                      <circle
                        cx="22"
                        cy="22"
                        r="18"
                        fill="none"
                        stroke={aim.chargeRatio >= 0.72 ? '#ffe07d' : '#5bf7e8'}
                        strokeWidth="2.5"
                        strokeDasharray={113.1}
                        strokeDashoffset={113.1 * (1 - aim.chargeRatio)}
                        strokeLinecap="round"
                      />
                    </svg>
                  )}
                  {/* Outer crosshair ring */}
                  <div
                    className="rounded-full transition-all duration-75"
                    style={{
                      width: outerSize,
                      height: outerSize,
                      border: `1.5px solid ${ringColor}`,
                      opacity: aim.isAiming ? 0.95 : 0.68,
                    }}
                  />
                  {/* Cardinal precision ticks */}
                  <span
                    className="absolute w-[1.5px] h-2"
                    style={{ backgroundColor: ringColor, top: `calc(50% - ${gap + 8}px)` }}
                  />
                  <span
                    className="absolute w-[1.5px] h-2"
                    style={{ backgroundColor: ringColor, bottom: `calc(50% - ${gap + 8}px)` }}
                  />
                  <span
                    className="absolute h-[1.5px] w-2"
                    style={{ backgroundColor: ringColor, left: `calc(50% - ${gap + 8}px)` }}
                  />
                  <span
                    className="absolute h-[1.5px] w-2"
                    style={{ backgroundColor: ringColor, right: `calc(50% - ${gap + 8}px)` }}
                  />
                  {/* Crisp center dot */}
                  <div
                    className="absolute rounded-full"
                    style={{
                      width: aim.targetHover === 'crit' ? 5 : 4,
                      height: aim.targetHover === 'crit' ? 5 : 4,
                      backgroundColor: ringColor,
                    }}
                  />
                  {/* Crisp Hitmarker X Flash */}
                  {aim.hitmarkerTimer > 0 && aim.hitmarkerKind !== 'none' && (
                    <svg viewBox="0 0 32 32" className="absolute w-8 h-8">
                      <g
                        stroke={aim.hitmarkerKind === 'crit' || aim.hitmarkerKind === 'target' ? '#ffe066' : '#ffffff'}
                        strokeWidth={aim.hitmarkerKind === 'crit' ? 2.6 : 2.0}
                        strokeLinecap="round"
                      >
                        <line x1="6" y1="6" x2="12" y2="12" />
                        <line x1="26" y1="6" x2="20" y2="12" />
                        <line x1="6" y1="26" x2="12" y2="20" />
                        <line x1="26" y1="26" x2="20" y2="20" />
                      </g>
                    </svg>
                  )}
                </div>
                {aim.targetHover === 'crit' && (
                  <span className="mt-0.5 text-[10px] font-bold tracking-[0.14em] uppercase text-[#ffe066] hud-text-shadow">
                    2× Weak Point
                  </span>
                )}
                {aim.targetHover === 'beacon' && (
                  <span className="mt-0.5 text-[10px] font-bold tracking-[0.14em] uppercase text-[#6ef7e8] hud-text-shadow">
                    Bridge Seal
                  </span>
                )}
                {aim.isAiming && aim.targetHover === 'none' && (
                  <span className="mt-0.5 text-[10px] tracking-[0.14em] uppercase text-[#cfece8]/80 hud-text-shadow">
                    Aiming
                  </span>
                )}
              </div>
            );
          })()}

          {/* Floating Robot HP Bars */}
          {hud.robotOverlays.map((bot) => (
            <div
              key={bot.id}
              className="pointer-events-none fixed -translate-x-1/2 -translate-y-full flex flex-col items-center gap-0.5"
              style={{ left: bot.screenX, top: bot.screenY }}
            >
              <span
                className={`text-[10px] font-semibold tracking-wide hud-text-shadow ${
                  bot.isBoss ? 'text-[#ffd075]' : 'text-[#ffe8dc]'
                }`}
              >
                {bot.name}
              </span>
              <div
                className={`h-1.5 rounded-full bg-[#191d1f]/90 border border-[#ffd0a6]/45 overflow-hidden ${
                  bot.isBoss ? 'w-24' : 'w-14'
                }`}
              >
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${Math.max(0, Math.round((bot.hp / Math.max(1, bot.maxHp)) * 100))}%`,
                    backgroundColor: bot.isBoss ? '#f4b44b' : '#ff6b4a',
                  }}
                />
              </div>
            </div>
          ))}

          {/* Top-Center Toast */}
          {hud.toastMessage && (
            <div className="fixed top-4 left-1/2 -translate-x-1/2 hud-panel rounded-md px-4 py-2 text-xs sm:text-sm font-medium text-[#f8ebc8] whitespace-nowrap">
              {hud.toastMessage}
            </div>
          )}

          {/* World-Projected Diegetic Interact Prompt */}
          {hud.interactPrompt && hud.interactPrompt.visible && !hud.dialogue && (
            <div
              className="pointer-events-auto fixed -translate-x-1/2 -translate-y-full"
              style={{ left: hud.interactPrompt.screenX, top: hud.interactPrompt.screenY }}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onInteract();
                }}
                className="hud-panel rounded-md px-3.5 py-2 flex items-center gap-2.5 cursor-pointer hover:border-[#f0d28b]"
              >
                <span className="w-6 h-6 rounded bg-[#e2be76] text-[#172122] font-bold text-xs flex items-center justify-center shrink-0">
                  {hud.interactPrompt.keyLabel}
                </span>
                <span className="text-xs sm:text-sm font-medium text-[#f5efe0] whitespace-nowrap">
                  {hud.interactPrompt.label}
                </span>
              </button>
            </div>
          )}

          {/* NPC Dialogue Box */}
          {hud.dialogue && (
            <div className="pointer-events-auto fixed bottom-24 left-1/2 -translate-x-1/2 w-[min(640px,92vw)] hud-panel rounded-xl px-6 py-5">
              <div className="flex items-baseline justify-between gap-4 mb-2">
                <div>
                  <h2 className="font-display text-lg font-bold tracking-wide text-[#f1d288]">
                    {hud.dialogue.speaker}
                  </h2>
                  <p className="text-xs text-[#b8c6c2]">{hud.dialogue.role}</p>
                </div>
                <span className="text-xs tabular-nums text-[#cfd8d5]">
                  {hud.dialogue.lineIndex + 1} / {hud.dialogue.lines.length}
                </span>
              </div>
              <p className="text-sm sm:text-base text-[#f4efe2] leading-relaxed mb-4">
                {hud.dialogue.lines[hud.dialogue.lineIndex]}
              </p>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onAdvanceDialogue();
                  }}
                  className="hud-button-primary text-xs sm:text-sm font-semibold px-5 py-2 rounded-md cursor-pointer"
                >
                  {hud.dialogue.lineIndex + 1 < hud.dialogue.lines.length ? 'Continue [E]' : 'Got It [E]'}
                </button>
              </div>
            </div>
          )}

          {/* Action-Packed Escape HUD Banner while crossing to far-apart Peace Island */}
          {isEscape && !hud.ultimatePromptOpen && (
            <div className="pointer-events-none fixed bottom-5 left-1/2 -translate-x-1/2 hud-panel rounded-full px-5 py-2 flex items-center gap-3.5 whitespace-nowrap">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: activeMeta.colorHex }}
              />
              <span className="text-xs font-semibold text-[#f7f0de]">
                <strong style={{ color: activeMeta.colorHex }}>{activeMeta.powerName}</strong> · Peace Isle{' '}
                <strong className="tabular-nums text-[#ffe082]">{hud.distanceToPeaceMeters}m</strong>
              </span>
              <span className="h-3.5 w-px bg-[#e2c892]/25" />
              <span className="text-[11px] tabular-nums text-[#7bf2cf]">
                Rings {hud.boostRingsHit}
              </span>
              <span className="text-[11px] tabular-nums text-[#f5d57a]">
                Waypoints {hud.waypointsHit}
              </span>
              {hud.boostTimeLeftSec > 0.05 && (
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#62f7e0]">
                  Boost {hud.boostTimeLeftSec.toFixed(1)}s
                </span>
              )}
            </div>
          )}

          {/* Full Bottom Wayfinder Compass Dock — shown once in the Peace Sanctuary */}
          {isPeace && (
            <div className="pointer-events-auto fixed bottom-4 left-1/2 -translate-x-1/2 max-w-[96vw] hud-panel rounded-lg px-2.5 py-2 flex flex-wrap md:flex-nowrap items-center justify-center gap-2 whitespace-nowrap">
              <div className="flex items-center gap-1 shrink-0">
                {(['dijkstra', 'astar', 'greedy'] as const).map((algo, idx) => {
                  const meta = ALGORITHM_META[algo];
                  const selected = hud.selectedAlgorithm === algo;
                  return (
                    <button
                      key={algo}
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onSelectAlgorithm(algo);
                      }}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap ${
                        selected
                          ? 'bg-[#21383d] text-[#f9f2e1] border border-[#e2c892]/55'
                          : 'text-[#b7c7c2] hover:text-[#f1ead8] border border-transparent'
                      }`}
                      title={meta.tagline}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: meta.colorHex }}
                      />
                      <span>
                        [{idx + 1}] {meta.shortName}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="h-5 w-px bg-[#e2c892]/25 hidden sm:block shrink-0" />

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onCastWayfinder();
                }}
                className="hud-button-primary px-3.5 py-1.5 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
              >
                Cast [Q]
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleCompareInWorld();
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  hud.compareAllInWorld
                    ? 'bg-[#22424a] text-[#7df0dd] border-[#49dfc0]/60'
                    : 'hud-button-secondary'
                }`}
              >
                {hud.compareAllInWorld ? '3D All: On [V]' : '3D All [V]'}
              </button>

              {hud.activeRouteStats && (
                <div className="hidden md:flex items-center gap-2 pl-1.5 text-[11px] tabular-nums text-[#d8e0db] whitespace-nowrap shrink-0">
                  <span style={{ color: activeMeta.colorHex }}>
                    {hud.activeRouteStats.estimatedTravelSec.toFixed(1)}s
                  </span>
                  <span>·</span>
                  <span>{hud.activeRouteStats.distanceMeters.toFixed(0)}m</span>
                  <span>·</span>
                  <span>{hud.activeRouteStats.exploredNodes} nodes</span>
                </div>
              )}
            </div>
          )}

          {/* ULTIMATE WAYFINDER UNLOCKED — CHOOSE ESCAPE ALGORITHM (NO SPOILER TIMES!) */}
          {hud.ultimatePromptOpen && !compareOpen && !settingsOpen && (
            <div
              className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center p-4"
              style={{ background: 'rgba(8, 16, 20, 0.68)' }}
              role="dialog"
              aria-modal="true"
              aria-label="Choose your Ultimate Escape Algorithm"
            >
              <div className="hud-panel rounded-xl w-[min(680px,95vw)] p-6 sm:p-7 text-center">
                <p className="text-[11px] font-semibold tracking-[0.22em] uppercase text-[#6ef0cc] mb-1.5">
                  All 3 Robot Trials Complete · Ocean Crossings Ready
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#f8e7b8] mb-2">
                  Choose Your Escape Algorithm
                </h2>
                <p className="text-xs sm:text-sm text-[#d4dfda] max-w-lg mx-auto mb-5 leading-relaxed">
                  Unseal all 3 branching ocean routes across the <strong className="text-[#f5d57a]">172m Abyssal Strait</strong> to{' '}
                  <strong className="text-[#7bf2cf]">Celestial Peace Island</strong>. Ride Wind-Boost Rings, defeat ambush turrets, and compare every algorithm&apos;s real route on arrival!
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 mb-4">
                  {(['dijkstra', 'astar', 'greedy'] as const).map((algo, idx) => {
                    const meta = ALGORITHM_META[algo];
                    return (
                      <button
                        key={algo}
                        type="button"
                        onClick={() => onChooseUltimateAlgorithm(algo)}
                        className="rounded-lg p-4 text-left bg-[#112227] border hover:bg-[#1a333b] cursor-pointer transition-colors flex flex-col gap-1.5"
                        style={{ borderColor: `${meta.colorHex}88` }}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: meta.colorHex }}
                          />
                          <span className="text-[10px] font-semibold text-[#a7bab4]">
                            Key [{idx + 1}]
                          </span>
                        </div>
                        <div className="font-display text-base font-bold text-[#f6ecd7]">
                          {meta.name}
                        </div>
                        <div className="text-[11px] font-semibold" style={{ color: meta.colorHex }}>
                          {meta.powerName}
                        </div>
                        <div className="text-[10px] font-mono text-[#8fc9be]">
                          {meta.formula}
                        </div>
                        <p className="text-[11px] text-[#dce8e4] leading-snug mt-1">
                          {meta.powerPerk}
                        </p>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={onDismissUltimatePrompt}
                  className="text-xs text-[#aebfb9] hover:text-[#f5ecd7] cursor-pointer"
                >
                  Close for now
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* PAUSE MODAL */}
      {hud.phase === 'paused' && !compareOpen && !settingsOpen && (
        <div
          className="pointer-events-auto fixed inset-0 flex items-center justify-center p-6"
          style={{ background: 'rgba(10, 18, 20, 0.58)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Game paused"
        >
          <div className="hud-panel rounded-xl w-[min(420px,92vw)] p-7 text-center">
            <h2 className="font-display text-3xl font-bold tracking-[0.1em] text-[#f5ecd7] mb-1">
              Paused
            </h2>
            <p className="text-xs text-[#c7d3cf] mb-6">{hud.regionName}</p>
            <div className="grid grid-cols-4 gap-2 mb-7 border-y border-[#e2c892]/20 py-4">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#b6c4c0]">Sentinels</div>
                <div className="tabular-nums text-lg font-bold text-[#ff9f7c]">
                  {hud.robotsDefeated}/{hud.robotsRequired}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#b6c4c0]">Enforcers</div>
                <div className="tabular-nums text-lg font-bold text-[#5cf7e6]">
                  {hud.targetsHit}/{hud.targetsRequired}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#b6c4c0]">Boss</div>
                <div className="tabular-nums text-lg font-bold text-[#f4c96b]">
                  {hud.bossDefeated ? '1/1' : '0/1'}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#b6c4c0]">Time</div>
                <div className="tabular-nums text-lg font-bold text-[#f3ecda]">
                  {formatTime(hud.elapsedSeconds)}
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="hud-button-primary font-display text-sm font-bold tracking-wider uppercase py-3 rounded-md cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="hud-button-secondary text-sm font-medium py-2.5 rounded-md cursor-pointer"
              >
                Settings &amp; Controls
              </button>
              {(hud.ultimateUnlocked || isEscape || isPeace) && (
                <button
                  type="button"
                  onClick={onOpenComparison}
                  className="hud-button-primary text-sm font-bold py-2.5 rounded-md cursor-pointer"
                >
                  Compare Algorithms
                </button>
              )}
              <button
                type="button"
                onClick={onRestart}
                className="hud-button-secondary text-sm font-medium py-2.5 rounded-md cursor-pointer"
              >
                Replay Danger Sector
              </button>
              <button
                type="button"
                onClick={onReturnTitle}
                className="hud-button-secondary text-sm font-medium py-2.5 rounded-md cursor-pointer"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GRAND VICTORY MODAL */}
      {hud.phase === 'victory' && victory && !compareOpen && !settingsOpen && (
        <div
          className="pointer-events-auto fixed inset-0 flex items-center justify-center p-6"
          style={{ background: 'rgba(10, 22, 24, 0.65)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Peace Sanctuary reached"
        >
          <div className="hud-panel rounded-xl w-[min(560px,94vw)] p-7 sm:p-8 text-center">
            <div className="flex justify-center mb-3">
              <WayboundCrest className="w-14 h-14" />
            </div>
            <h2 className="font-display text-3xl font-bold tracking-[0.08em] text-[#f8e7b8] mb-2">
              Peace Restored
            </h2>
            <p className="text-sm text-[#d9e2de] mb-5 leading-relaxed">
              You escaped the stormy Danger Sector via{' '}
              <strong style={{ color: ALGORITHM_META[victory.escapeSummary.chosenAlgorithm].colorHex }}>
                {ALGORITHM_META[victory.escapeSummary.chosenAlgorithm].name}
              </strong>{' '}
              and restored peace to the valley.
            </p>
            <div className="grid grid-cols-4 gap-3 mb-6 border-y border-[#e2c892]/25 py-4">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#b6c4c0]">Escape</div>
                <div className="tabular-nums text-lg font-bold text-[#f3ecda]">
                  {victory.escapeSummary.actualTravelSec.toFixed(1)}s
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#b6c4c0]">Score</div>
                <div className="tabular-nums text-lg font-bold text-[#f4c96b]">{victory.score}</div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#b6c4c0]">Enforcers</div>
                <div className="tabular-nums text-lg font-bold text-[#5cf7e6]">
                  {victory.targetsHit}/{hud.targetsRequired}
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#b6c4c0]">Walked</div>
                <div className="tabular-nums text-lg font-bold text-[#78ede0]">
                  {victory.escapeSummary.actualWalkedMeters}m
                </div>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={onOpenComparison}
                className="hud-button-primary flex-1 font-display text-xs sm:text-sm font-bold tracking-wider uppercase py-3 rounded-md cursor-pointer"
              >
                View Comparison
              </button>
              <button
                type="button"
                onClick={onKeepExploring}
                className="hud-button-secondary flex-1 text-xs sm:text-sm font-medium py-3 rounded-md cursor-pointer"
              >
                Explore Peace
              </button>
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="hud-button-secondary flex-1 text-xs sm:text-sm font-medium py-3 rounded-md cursor-pointer"
              >
                Play Again
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
