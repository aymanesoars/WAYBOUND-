import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRIDGE_BOUNDS,
  LANDMARK_POSITIONS,
  PEACE_ISLAND,
  SEA_BRIDGES,
  SEA_ISLETS,
  SKYBRIDGE_BOUNDS,
  WATER_LEVEL,
  hazardTypeAt,
  isOnBridge,
  isOnSkybridge,
  resolveWorldCollisions,
  sampleSeaBridgeAt,
  terrainHeightAt,
  walkableHeightAt,
} from './terrain';

test('all major landmarks, 8 sea islets, and Peace Island sit safely above water level', () => {
  const points = [
    ['spawn', LANDMARK_POSITIONS.spawn],
    ['elder', LANDMARK_POSITIONS.elder],
    ['shrine', LANDMARK_POSITIONS.shrine],
    ['tidewaterDocks', LANDMARK_POSITIONS.tidewaterDocks],
    ['stormwatchSpire', LANDMARK_POSITIONS.stormwatchSpire],
    ['crownCitadel', LANDMARK_POSITIONS.crownCitadel],
    ['peaceSanctuary', LANDMARK_POSITIONS.peaceSanctuary],
    ['blossomGardens', LANDMARK_POSITIONS.blossomGardens],
    ['skyObservatory', LANDMARK_POSITIONS.skyObservatory],
    ['peaceHarbor', LANDMARK_POSITIONS.peaceHarbor],
    ['ruins', LANDMARK_POSITIONS.ruins],
    ['pineGrove', LANDMARK_POSITIONS.pineGrove],
    ...SEA_ISLETS.map((isl) => [isl.id, isl] as const),
  ] as const;

  for (const [name, p] of points) {
    assert.ok(terrainHeightAt(p.x, p.z) > WATER_LEVEL + 0.8, `${name} should be dry`);
  }
  assert.equal(LANDMARK_POSITIONS.shards.length, 0, 'Wayshards should be completely removed');
});

test('all 15 ocean bridges span open water safely across the 172m Abyssal Strait', () => {
  assert.equal(isOnBridge(BRIDGE_BOUNDS.x, BRIDGE_BOUNDS.z), true);
  assert.ok(terrainHeightAt(BRIDGE_BOUNDS.x, BRIDGE_BOUNDS.z) < WATER_LEVEL);
  assert.ok(walkableHeightAt(BRIDGE_BOUNDS.x, BRIDGE_BOUNDS.z) > WATER_LEVEL + 2.5);

  assert.equal(SEA_ISLETS.length, 8);
  assert.equal(SEA_BRIDGES.length, 15);
  for (const br of SEA_BRIDGES) {
    const mx = (br.ax + br.bx) * 0.5;
    const mz = (br.az + br.bz) * 0.5;
    const hit = sampleSeaBridgeAt(mx, mz, 0.2);
    assert.ok(hit !== null, `Bridge ${br.id} midpoint should be walkable`);
    assert.ok(walkableHeightAt(mx, mz) > WATER_LEVEL + 4.0, `Bridge ${br.id} should sit above sea level`);
    assert.equal(isOnSkybridge(mx, mz), true);
  }

  assert.ok(Math.abs(PEACE_ISLAND.z - LANDMARK_POSITIONS.crownCitadel.z) >= 220, 'Peace Island must sit >= 220m north of Danger Island');
  assert.ok(PEACE_ISLAND.radius >= 55, 'Peace Sanctuary Island should be expansive');
});

test('hazard zones detect Danger Island and central ocean shoal traps', () => {
  assert.equal(hazardTypeAt(LANDMARK_POSITIONS.mireCenter.x, LANDMARK_POSITIONS.mireCenter.z), 'mire');
  assert.equal(hazardTypeAt(LANDMARK_POSITIONS.briarCenter.x, LANDMARK_POSITIONS.briarCenter.z), 'briar');
  assert.equal(hazardTypeAt(0, -136), 'mire');
  assert.equal(hazardTypeAt(0, -198), 'briar');
  assert.equal(hazardTypeAt(LANDMARK_POSITIONS.spawn.x, LANDMARK_POSITIONS.spawn.z), 'none');
});

test('collision resolver keeps player on bridge guardrails and within Danger Island', () => {
  const hit = resolveWorldCollisions(0.2, 0, 0.5, [{ id: 'rock', x: 0, z: 0, radius: 1.0 }]);
  assert.equal(hit.collided, true);
  assert.ok(Math.hypot(hit.x, hit.z) >= 1.49);

  // Midpoint of br-c0 (0,-80 -> 0,-136) has halfWidth 2.8
  const onSeaBr = resolveWorldCollisions(2.6, -108, 0.55, [], true);
  assert.equal(onSeaBr.collided, true);
  assert.ok(Math.abs(onSeaBr.x) <= SKYBRIDGE_BOUNDS.halfWidth);

  const bound = resolveWorldCollisions(160, 0, 0.5, []);
  assert.equal(bound.collided, true);
  assert.ok(Math.hypot(bound.x, bound.z) <= 132);
});
