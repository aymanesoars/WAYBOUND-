/**
 * Authentic, zero-fake implementations of:
 *   1. Dijkstra's Algorithm      — f(n) = g(n)            (optimal, explores broadly)
 *   2. A* Search                 — f(n) = g(n) + h(n)     (optimal with admissible h, explores less)
 *   3. Greedy Best-First Search  — f(n) = h(n)            (fast/focused, NOT guaranteed optimal)
 *
 * Also computes realistic estimated player travel time (seconds) and hazard delay
 * from the exact same road-boost and hazard-slowdown physics used in 3D gameplay.
 */

import type { AlgorithmRunResult, ComparisonBundle, PathfindingAlgorithmId } from '../types';
import { MIN_EDGE_MULTIPLIER, type GraphEdge, type WorldGraph } from '../world/worldGraph';

/** Average player movement speed across terrain (between jog 7.3 m/s and sprint 11.4 m/s). */
const BASE_TRAVEL_SPEED_MPS = 8.4;

function edgeEffectiveSpeed(edge: GraphEdge): number {
  if (edge.kind === 'road' || edge.kind === 'bridge') return BASE_TRAVEL_SPEED_MPS * 1.12;
  if (edge.kind === 'mire') return BASE_TRAVEL_SPEED_MPS * 0.56;
  if (edge.kind === 'briar') return BASE_TRAVEL_SPEED_MPS * 0.52;
  if (edge.kind === 'forest' || edge.kind === 'slope') return BASE_TRAVEL_SPEED_MPS * 0.85;
  return BASE_TRAVEL_SPEED_MPS * 0.96;
}

interface HeapItem {
  nodeId: string;
  priority: number;
}

class MinHeap {
  private readonly items: HeapItem[] = [];

  get size(): number {
    return this.items.length;
  }

  push(nodeId: string, priority: number): void {
    this.items.push({ nodeId, priority });
    this.bubbleUp(this.items.length - 1);
  }

  pop(): HeapItem | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  private bubbleUp(idx: number): void {
    let i = idx;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.items[i].priority >= this.items[parent].priority) break;
      const tmp = this.items[i];
      this.items[i] = this.items[parent];
      this.items[parent] = tmp;
      i = parent;
    }
  }

  private sinkDown(idx: number): void {
    let i = idx;
    const n = this.items.length;
    while (true) {
      let smallest = i;
      const left = i * 2 + 1;
      const right = i * 2 + 2;
      if (left < n && this.items[left].priority < this.items[smallest].priority) smallest = left;
      if (right < n && this.items[right].priority < this.items[smallest].priority) smallest = right;
      if (smallest === i) break;
      const tmp = this.items[i];
      this.items[i] = this.items[smallest];
      this.items[smallest] = tmp;
      i = smallest;
    }
  }
}

/** Admissible Euclidean 3D heuristic scaled by the minimum edge multiplier. */
export function computeHeuristic(graph: WorldGraph, fromId: string, goalId: string): number {
  const a = graph.nodes.get(fromId);
  const b = graph.nodes.get(goalId);
  if (!a || !b) return 0;
  return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) * MIN_EDGE_MULTIPLIER;
}

function findEdge(graph: WorldGraph, from: string, to: string): GraphEdge | undefined {
  const list = graph.adjacency.get(from);
  if (!list) return undefined;
  return list.find((e) => e.to === to);
}

function reconstructPath(
  cameFrom: Map<string, string>,
  startId: string,
  goalId: string,
): string[] {
  const path: string[] = [];
  let cur: string | undefined = goalId;
  let guard = 0;
  while (cur !== undefined && guard < 200) {
    path.push(cur);
    if (cur === startId) break;
    cur = cameFrom.get(cur);
    guard++;
  }
  path.reverse();
  if (path[0] !== startId) return [];
  return path;
}

function measurePathMetrics(graph: WorldGraph, nodeIds: string[]) {
  let totalCost = 0;
  let distanceMeters = 0;
  let hazardCost = 0;
  let estimatedTravelSec = 0;
  let hazardDelaySec = 0;
  const roadBaselineSpeed = BASE_TRAVEL_SPEED_MPS * 1.12;

  for (let i = 0; i < nodeIds.length - 1; i++) {
    const edge = findEdge(graph, nodeIds[i], nodeIds[i + 1]);
    if (!edge) continue;
    totalCost += edge.weight;
    distanceMeters += edge.distance;
    hazardCost += edge.dangerCost;

    const segTime = edge.distance / edgeEffectiveSpeed(edge);
    const roadBaselineTime = edge.distance / roadBaselineSpeed;
    const isHazard = edge.kind === 'mire' || edge.kind === 'briar';
    const obstaclePenalty = isHazard ? 4.8 : 0;

    estimatedTravelSec += segTime + obstaclePenalty;
    if (isHazard) {
      hazardDelaySec += Math.max(0, segTime - roadBaselineTime) + obstaclePenalty;
    }
  }
  return {
    totalCost: Number(totalCost.toFixed(2)),
    distanceMeters: Number(distanceMeters.toFixed(1)),
    hazardCost: Number(hazardCost.toFixed(1)),
    estimatedTravelSec: Number(estimatedTravelSec.toFixed(1)),
    hazardDelaySec: Number(hazardDelaySec.toFixed(1)),
  };
}

function executeSearch(
  algorithm: PathfindingAlgorithmId,
  graph: WorldGraph,
  startId: string,
  goalId: string,
): Omit<AlgorithmRunResult, 'executionUs' | 'optimal' | 'costDeltaFromOptimal' | 'costPercentOverOptimal'> {
  if (!graph.nodes.has(startId) || !graph.nodes.has(goalId)) {
    return {
      algorithm,
      nodeIds: [],
      totalCost: Infinity,
      distanceMeters: 0,
      hazardCost: 0,
      estimatedTravelSec: 0,
      hazardDelaySec: 0,
      exploredNodes: 0,
      exploredOrder: [],
    };
  }

  if (startId === goalId) {
    return {
      algorithm,
      nodeIds: [startId],
      totalCost: 0,
      distanceMeters: 0,
      hazardCost: 0,
      estimatedTravelSec: 0,
      hazardDelaySec: 0,
      exploredNodes: 1,
      exploredOrder: [startId],
    };
  }

  const heap = new MinHeap();
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>();
  const closed = new Set<string>();
  const exploredOrder: string[] = [];

  gScore.set(startId, 0);
  const startH = algorithm === 'dijkstra' ? 0 : computeHeuristic(graph, startId, goalId);
  heap.push(startId, startH);

  while (heap.size > 0) {
    const current = heap.pop()!;
    if (closed.has(current.nodeId)) continue;
    closed.add(current.nodeId);
    exploredOrder.push(current.nodeId);

    if (current.nodeId === goalId) {
      break;
    }

    const curG = gScore.get(current.nodeId) ?? Infinity;
    const neighbors = graph.adjacency.get(current.nodeId) ?? [];

    for (let i = 0; i < neighbors.length; i++) {
      const edge = neighbors[i];
      if (closed.has(edge.to)) continue;

      if (algorithm === 'greedy') {
        if (!cameFrom.has(edge.to) && edge.to !== startId) {
          cameFrom.set(edge.to, current.nodeId);
          gScore.set(edge.to, curG + edge.weight);
          heap.push(edge.to, computeHeuristic(graph, edge.to, goalId));
        }
      } else {
        const tentativeG = curG + edge.weight;
        const prevG = gScore.get(edge.to) ?? Infinity;
        if (tentativeG < prevG) {
          cameFrom.set(edge.to, current.nodeId);
          gScore.set(edge.to, tentativeG);
          const h = algorithm === 'astar' ? computeHeuristic(graph, edge.to, goalId) : 0;
          heap.push(edge.to, tentativeG + h);
        }
      }
    }
  }

  const nodeIds = reconstructPath(cameFrom, startId, goalId);
  const metrics = measurePathMetrics(graph, nodeIds);

  return {
    algorithm,
    nodeIds,
    totalCost: metrics.totalCost,
    distanceMeters: metrics.distanceMeters,
    hazardCost: metrics.hazardCost,
    estimatedTravelSec: metrics.estimatedTravelSec,
    hazardDelaySec: metrics.hazardDelaySec,
    exploredNodes: exploredOrder.length,
    exploredOrder,
  };
}

function nowHighResMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function timedSearch(
  algorithm: PathfindingAlgorithmId,
  graph: WorldGraph,
  startId: string,
  goalId: string,
  iterations = 120,
) {
  const sample = executeSearch(algorithm, graph, startId, goalId);
  const t0 = nowHighResMs();
  for (let i = 0; i < iterations; i++) {
    executeSearch(algorithm, graph, startId, goalId);
  }
  const t1 = nowHighResMs();
  const executionUs = Number((((t1 - t0) * 1000) / iterations).toFixed(2));
  return { ...sample, executionUs };
}

export function runDijkstra(graph: WorldGraph, startId: string, goalId: string): AlgorithmRunResult {
  const res = timedSearch('dijkstra', graph, startId, goalId);
  return {
    ...res,
    optimal: true,
    costDeltaFromOptimal: 0,
    costPercentOverOptimal: 0,
  };
}

export function runAStar(graph: WorldGraph, startId: string, goalId: string): AlgorithmRunResult {
  const opt = executeSearch('dijkstra', graph, startId, goalId).totalCost;
  const res = timedSearch('astar', graph, startId, goalId);
  const delta = Math.max(0, Number((res.totalCost - opt).toFixed(2)));
  const pct = opt > 0 ? Number(((delta / opt) * 100).toFixed(1)) : 0;
  return {
    ...res,
    optimal: delta <= 0.05,
    costDeltaFromOptimal: delta,
    costPercentOverOptimal: pct,
  };
}

export function runGreedyBestFirst(graph: WorldGraph, startId: string, goalId: string): AlgorithmRunResult {
  const opt = executeSearch('dijkstra', graph, startId, goalId).totalCost;
  const res = timedSearch('greedy', graph, startId, goalId);
  const delta = Math.max(0, Number((res.totalCost - opt).toFixed(2)));
  const pct = opt > 0 ? Number(((delta / opt) * 100).toFixed(1)) : 0;
  return {
    ...res,
    optimal: delta <= 0.05,
    costDeltaFromOptimal: delta,
    costPercentOverOptimal: pct,
  };
}

function buildComparisonInsight(
  dijkstra: AlgorithmRunResult,
  astar: AlgorithmRunResult,
  greedy: AlgorithmRunResult,
): string {
  const nodeDiff = dijkstra.exploredNodes - astar.exploredNodes;
  const nodePct = dijkstra.exploredNodes > 0 ? Math.round((nodeDiff / dijkstra.exploredNodes) * 100) : 0;
  const timeDiff = Number((greedy.estimatedTravelSec - dijkstra.estimatedTravelSec).toFixed(1));

  if (greedy.optimal) {
    return nodeDiff > 0
      ? `All three found the exact same safe route (${dijkstra.estimatedTravelSec.toFixed(1)}s, ${dijkstra.distanceMeters.toFixed(0)}m). A* explored ${nodePct}% fewer nodes than Dijkstra.`
      : `All three algorithms found the exact same optimal path (${dijkstra.estimatedTravelSec.toFixed(1)}s, ${dijkstra.distanceMeters.toFixed(0)}m).`;
  }

  const distDiff = greedy.distanceMeters - dijkstra.distanceMeters;
  const distNote = distDiff < -1
    ? `${Math.abs(distDiff).toFixed(0)}m shorter in raw distance, yet `
    : '';
  const timeNote = timeDiff > 0.2
    ? `${timeDiff.toFixed(1)}s SLOWER to travel (${greedy.estimatedTravelSec.toFixed(1)}s vs ${dijkstra.estimatedTravelSec.toFixed(1)}s) because hazards slowed your pace!`
    : `+${greedy.costPercentOverOptimal}% higher total terrain cost due to hazards.`;

  return `Dijkstra & A* found the fastest safe road (${dijkstra.estimatedTravelSec.toFixed(1)}s, ${dijkstra.distanceMeters.toFixed(0)}m) — A* trimmed search by ${nodePct}% (${astar.exploredNodes} vs ${dijkstra.exploredNodes} nodes). Greedy was ${distNote}${timeNote}`;
}

/** Runs all 3 algorithms dynamically on identical graph data and produces a side-by-side comparison. */
export function compareAllAlgorithms(
  graph: WorldGraph,
  startId: string,
  goalId: string,
  meta?: { expeditionId?: string; expeditionTitle?: string },
): ComparisonBundle {
  const dijkstraRaw = timedSearch('dijkstra', graph, startId, goalId);
  const astarRaw = timedSearch('astar', graph, startId, goalId);
  const greedyRaw = timedSearch('greedy', graph, startId, goalId);

  const optimalCost = dijkstraRaw.totalCost;
  const finalize = (raw: typeof dijkstraRaw): AlgorithmRunResult => {
    const delta = Math.max(0, Number((raw.totalCost - optimalCost).toFixed(2)));
    const pct = optimalCost > 0 ? Number(((delta / optimalCost) * 100).toFixed(1)) : 0;
    return {
      ...raw,
      optimal: delta <= 0.05,
      costDeltaFromOptimal: delta,
      costPercentOverOptimal: pct,
    };
  };

  const dijkstra = finalize(dijkstraRaw);
  const astar = finalize(astarRaw);
  const greedy = finalize(greedyRaw);
  const fastestTravelSec = Math.min(
    dijkstra.estimatedTravelSec,
    astar.estimatedTravelSec,
    greedy.estimatedTravelSec,
  );

  return {
    startNodeId: startId,
    startLabel: graph.nodes.get(startId)?.label ?? startId,
    goalNodeId: goalId,
    goalLabel: graph.nodes.get(goalId)?.label ?? goalId,
    expeditionId: meta?.expeditionId,
    expeditionTitle: meta?.expeditionTitle,
    results: { dijkstra, astar, greedy },
    optimalCost,
    fastestTravelSec,
    insight: buildComparisonInsight(dijkstra, astar, greedy),
  };
}

export const ALGORITHM_META: Record<
  PathfindingAlgorithmId,
  {
    name: string;
    shortName: string;
    formula: string;
    colorHex: string;
    colorInt: number;
    tagline: string;
    powerName: string;
    powerPerk: string;
  }
> = {
  dijkstra: {
    name: "Dijkstra's Algorithm",
    shortName: 'Dijkstra',
    formula: 'f(n) = g(n)',
    colorHex: '#4ca8f0',
    colorInt: 0x4ca8f0,
    tagline: 'Checks every safe path thoroughly · guaranteed lowest cost & safest road',
    powerName: 'Flood-Wave Atlas',
    powerPerk: 'Aegis Ward: slows enemy orbs by 30% & scans routes with blue sonar waves',
  },
  astar: {
    name: 'A* Search',
    shortName: 'A*',
    formula: 'f(n) = g(n) + h(n)',
    colorHex: '#44e3c0',
    colorInt: 0x44e3c0,
    tagline: 'Smart goal-guided compass · guaranteed lowest cost with far less searching',
    powerName: 'Starlight Vector',
    powerPerk: 'Guided Stride: +18% speed on optimal roads with far fewer nodes scanned',
  },
  greedy: {
    name: 'Greedy Best-First',
    shortName: 'Greedy',
    formula: 'f(n) = h(n)',
    colorHex: '#f47b52',
    colorInt: 0xf47b52,
    tagline: 'Rushes straight toward the portal · ignores danger & rough terrain',
    powerName: 'Stormbreaker Blitz',
    powerPerk: 'High-Risk Overdrive: +35% faster blaster & +50% ambush drone bonus points',
  },
};
