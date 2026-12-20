import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWayboundWorldGraph } from '../world/worldGraph';
import { EXPEDITIONS } from '../missions';
import {
  compareAllAlgorithms,
  computeHeuristic,
  runAStar,
  runDijkstra,
  runGreedyBestFirst,
} from './algorithms';

test('A* heuristic is mathematically admissible across every graph edge', () => {
  const graph = buildWayboundWorldGraph();
  for (const goalId of graph.nodes.keys()) {
    for (const [, edges] of graph.adjacency.entries()) {
      for (const e of edges) {
        const hFrom = computeHeuristic(graph, e.from, goalId);
        const hTo = computeHeuristic(graph, e.to, goalId);
        // Consistency (triangle inequality): h(u) <= w(u, v) + h(v)
        assert.ok(
          hFrom <= e.weight + hTo + 1e-3,
          `heuristic violated consistency on ${e.from}->${e.to} toward ${goalId}`,
        );
      }
    }
  }
});

test('Dijkstra and A* always find identical optimal cost across all expeditions', () => {
  const graph = buildWayboundWorldGraph();
  for (const exp of EXPEDITIONS) {
    const bundle = compareAllAlgorithms(graph, exp.startNodeId, exp.goalNodeId);
    const d = bundle.results.dijkstra;
    const a = bundle.results.astar;
    const g = bundle.results.greedy;

    assert.ok(d.nodeIds.length >= 2, `${exp.id} dijkstra path empty`);
    assert.ok(a.nodeIds.length >= 2, `${exp.id} astar path empty`);
    assert.ok(g.nodeIds.length >= 2, `${exp.id} greedy path empty`);
    assert.equal(d.optimal, true);
    assert.equal(a.optimal, true);
    assert.ok(
      Math.abs(d.totalCost - a.totalCost) < 0.05,
      `${exp.id} A* cost (${a.totalCost}) must match Dijkstra (${d.totalCost})`,
    );
    assert.ok(
      a.exploredNodes <= d.exploredNodes,
      `${exp.id} A* (${a.exploredNodes}) should explore <= Dijkstra (${d.exploredNodes})`,
    );
    assert.ok(
      g.totalCost + 0.05 >= d.totalCost,
      `${exp.id} Greedy cannot beat optimal cost`,
    );
  }
});

test('Greedy diverges into higher-cost hazard shortcuts on at least two expeditions', () => {
  const graph = buildWayboundWorldGraph();
  let divergentCount = 0;
  for (const exp of EXPEDITIONS) {
    const d = runDijkstra(graph, exp.startNodeId, exp.goalNodeId);
    const g = runGreedyBestFirst(graph, exp.startNodeId, exp.goalNodeId);
    const a = runAStar(graph, exp.startNodeId, exp.goalNodeId);
    console.log(
      `[${exp.id}] Dijkstra: cost=${d.totalCost} dist=${d.distanceMeters}m nodes=${d.exploredNodes} | A*: cost=${a.totalCost} nodes=${a.exploredNodes} | Greedy: cost=${g.totalCost} dist=${g.distanceMeters}m nodes=${g.exploredNodes} (+${g.costPercentOverOptimal}%)`,
    );
    if (!g.optimal && g.totalCost > d.totalCost + 5) {
      divergentCount++;
    }
  }
  assert.ok(
    divergentCount >= 2,
    `Expected Greedy to fall into hazard shortcuts on >= 2 expeditions, got ${divergentCount}`,
  );
});
