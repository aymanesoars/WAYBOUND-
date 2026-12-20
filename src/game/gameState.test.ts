import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activateEscapeAlgorithm,
  completePeaceEscape,
  createInitialGameState,
  formatTime,
  PEACE_SANCTUARY_NODE_ID,
  recordRobotDefeated,
  recordTargetHit,
} from './gameState';
import { buildWayboundWorldGraph } from './world/worldGraph';
import { compareAllAlgorithms } from './pathfinding/algorithms';

test('Ultimate unlocks after ALL 3 robot trials: 5 Sentinels + 2 Gate Enforcers + Shrine Warden Boss (0 shards)', () => {
  let state = createInitialGameState();
  assert.equal(state.questStage, 'missions');
  assert.equal(state.ultimateUnlocked, false);
  assert.equal(state.shardsRequired, 0);
  assert.equal(state.targetsRequired, 2);
  assert.equal(state.energy, 0);

  // Defeat 5 Sentinel robots — still need 2 Enforcers + Boss!
  for (let i = 0; i < 5; i++) {
    const r = recordRobotDefeated(state, false, i === 0);
    state = r.next;
    assert.equal(r.justUnlockedUltimate, false);
  }
  assert.equal(state.robotsDefeated, 5);
  assert.equal(state.ultimateUnlocked, false);
  assert.equal(state.energy, 45);

  // Destroy 2 Gate Enforcers — still need Shrine Warden Boss!
  for (let i = 0; i < 2; i++) {
    const r = recordTargetHit(state);
    state = r.next;
    assert.equal(r.justUnlockedUltimate, false);
  }
  assert.equal(state.targetsHit, 2);
  assert.equal(state.ultimateUnlocked, false);
  assert.equal(state.energy, 75);

  // Defeat Shrine Warden Boss -> Ultimate Wayfinder UNLOCKED!
  const boss = recordRobotDefeated(state, true, true);
  state = boss.next;
  assert.equal(state.bossDefeated, true);
  assert.equal(boss.justUnlockedUltimate, true);
  assert.equal(state.ultimateUnlocked, true);
  assert.equal(state.questStage, 'ultimate_ready');
  assert.equal(state.energy, 100);
});

test('Ultimate escape diverges massively across the 172m 8-island ocean archipelago', () => {
  const graph = buildWayboundWorldGraph();
  let state = createInitialGameState();
  for (let i = 0; i < 5; i++) state = recordRobotDefeated(state, false).next;
  for (let i = 0; i < 2; i++) state = recordTargetHit(state).next;
  state = recordRobotDefeated(state, true).next;
  assert.equal(state.questStage, 'ultimate_ready');

  state = activateEscapeAlgorithm(state, 'greedy');
  assert.equal(state.questStage, 'escape');
  assert.equal(state.selectedAlgorithm, 'greedy');

  const cmp = compareAllAlgorithms(graph, 'crossroads', PEACE_SANCTUARY_NODE_ID);
  assert.ok(cmp.results.dijkstra.estimatedTravelSec > 0);
  assert.ok(cmp.results.astar.estimatedTravelSec > 0);
  assert.ok(cmp.results.greedy.estimatedTravelSec > cmp.results.astar.estimatedTravelSec + 10);
  assert.ok(cmp.results.astar.distanceMeters > cmp.results.greedy.distanceMeters + 30);
  assert.ok(cmp.results.astar.nodeIds.includes('peace_sanctuary'));

  state = completePeaceEscape(state, {
    chosenAlgorithm: 'greedy',
    actualTravelSec: 52.4,
    actualWalkedMeters: 318,
    hazardHits: 4,
    boostRingsHit: 3,
    waypointsHit: 6,
    ambushRobotsDefeated: 2,
    comparison: cmp,
  });

  assert.equal(state.questStage, 'peace');
  assert.ok(state.escapeSummary !== null);
  assert.equal(state.escapeSummary.boostRingsHit, 3);
  assert.equal(state.escapeSummary.ambushRobotsDefeated, 2);
  assert.ok(state.victorySnapshot !== null);
  assert.equal(formatTime(65.8), '1:05');
});
