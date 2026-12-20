import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWayboundWorldGraph, findNearestGraphNode } from './worldGraph';

test('expanded world graph has non-negative edge weights and symmetric connectivity', () => {
  const graph = buildWayboundWorldGraph();
  assert.ok(graph.nodes.size >= 24);

  for (const [nodeId, edges] of graph.adjacency.entries()) {
    assert.ok(edges.length > 0, `node ${nodeId} should be connected`);
    for (const edge of edges) {
      assert.ok(edge.weight >= 0, `edge ${edge.from}->${edge.to} weight must be non-negative`);
      assert.ok(graph.nodes.has(edge.to));
      const reverse = graph.adjacency.get(edge.to)!.find((e) => e.to === edge.from);
      assert.ok(reverse, `missing reverse edge for ${edge.from}->${edge.to}`);
    }
  }
});

test('nearest graph node lookup resolves key expedition landmarks', () => {
  const graph = buildWayboundWorldGraph();
  assert.equal(findNearestGraphNode(graph, 0, 34)?.id, 'spawn');
  assert.equal(findNearestGraphNode(graph, 52, 12)?.id, 'tidewater_docks');
  assert.equal(findNearestGraphNode(graph, -50, -12)?.id, 'stormwatch_spire');
  assert.equal(findNearestGraphNode(graph, 0, -68)?.id, 'crown_citadel');
});
