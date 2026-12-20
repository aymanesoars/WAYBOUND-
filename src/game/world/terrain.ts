/**
 * Massive two-island archipelago deterministic heightfield:
 * - Volcanic Danger Island (radius 112m, centered at 0,0) with ashlands, Sunken Mire,
 *   Briar Ravine, and three departure gates (West, Crown Gate, East).
 * - Wide 172m Abyssal Strait (z=-80..-252) containing 8 real 3D sea islets connected by
 *   14 real walkable sea bridges forming 3 distinct island-hopping escape highways
 *   plus cross-bridge connectors so pathfinding algorithms diverge dramatically!
 * - Celestial Peace Sanctuary Island (radius 58m, centered far north at z=-310).
 */

import type { HazardType } from '../types';

export const WATER_LEVEL = 0.0;
export const ISLAND_PLAYABLE_RADIUS = 128;
export const TERRAIN_SIZE = 980;
export const TERRAIN_SEGMENTS = 200;

/** Celestial Peace Sanctuary Island shifted WAY north across a 172m open sea, now a huge 74m radius sanctuary! */
export const PEACE_ISLAND = {
  x: 0,
  z: -328,
  radius: 74,
  baseHeight: 7.2,
} as const;

/** Primary northern bridge bounds kept for legacy compat (central bridge segment). */
export const SKYBRIDGE_BOUNDS = {
  x: 0,
  zStart: -80,
  zEnd: -256,
  halfWidth: 3.4,
  deckStartY: 11.4,
  deckEndY: 7.6,
  archBoost: 3.4,
} as const;

export interface Vec2 {
  x: number;
  z: number;
}

export interface CircleCollider {
  id: string;
  x: number;
  z: number;
  radius: number;
  height?: number;
}

export interface RoadSegment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  width: number;
}

export interface SeaIsletDef {
  id: string;
  label: string;
  x: number;
  z: number;
  radius: number;
  height: number;
  kind: 'safe_west' | 'safe_east' | 'hazard_center';
}

export interface SeaBridgeDef {
  id: string;
  from: string;
  to: string;
  ax: number;
  az: number;
  ay: number;
  bx: number;
  bz: number;
  by: number;
  halfWidth: number;
  kind: 'safe' | 'hazard';
  archBoost: number;
}

/** 8 Real 3D Ocean Islets across the wide Abyssal Strait (z=-80..-252). */
export const SEA_ISLETS: SeaIsletDef[] = [
  // Western Golden Skyway (long, wide, safe — Dijkstra & A* optimal route!)
  { id: 'west_isle_1', label: 'West Beacon Atoll', x: -76, z: -124, radius: 15, height: 6.4, kind: 'safe_west' },
  { id: 'west_isle_2', label: 'Dawnwind Sanctuary Isle', x: -94, z: -186, radius: 16, height: 6.8, kind: 'safe_west' },
  { id: 'west_isle_3', label: 'Crescent Landing Isle', x: -64, z: -238, radius: 14, height: 6.6, kind: 'safe_west' },
  // Central Storm-Wreck Causeway (straight shortcut, HEAVY hazard trap — Greedy!)
  { id: 'shoal_south', label: 'Sulfur Wreck Shoal', x: 0, z: -136, radius: 14.5, height: 4.2, kind: 'hazard_center' },
  { id: 'shoal_north', label: 'Crimson Briar Atoll', x: 0, z: -198, radius: 14.5, height: 4.4, kind: 'hazard_center' },
  // Eastern Winding Sea-Arch Chain (alternative safe island-hopping route!)
  { id: 'east_isle_1', label: 'Basalt Reef Isle', x: 70, z: -126, radius: 14, height: 6.2, kind: 'safe_east' },
  { id: 'east_isle_2', label: 'Stormarch Cliff Isle', x: 88, z: -188, radius: 15, height: 6.7, kind: 'safe_east' },
  { id: 'east_isle_3', label: 'Harborwatch Isle', x: 58, z: -238, radius: 13.5, height: 6.5, kind: 'safe_east' },
];

/** 14 Real Walkable 3D Sea Bridges linking Danger Island -> Sea Islets -> Peace Island. */
export const SEA_BRIDGES: SeaBridgeDef[] = [
  // --- Western Golden Skyway (5 safe, wide bridges) ---
  { id: 'br-w0', from: 'north_west_gate', to: 'west_isle_1', ax: -28, az: -76, ay: 7.4, bx: -76, bz: -124, by: 6.4, halfWidth: 3.3, kind: 'safe', archBoost: 3.0 },
  { id: 'br-w1', from: 'west_isle_1', to: 'west_isle_2', ax: -76, az: -124, ay: 6.4, bx: -94, bz: -186, by: 6.8, halfWidth: 3.3, kind: 'safe', archBoost: 3.4 },
  { id: 'br-w2', from: 'west_isle_2', to: 'west_isle_3', ax: -94, az: -186, ay: 6.8, bx: -64, bz: -238, by: 6.6, halfWidth: 3.3, kind: 'safe', archBoost: 3.2 },
  { id: 'br-w3', from: 'west_isle_3', to: 'peace_west_dock', ax: -64, az: -238, ay: 6.6, bx: -34, bz: -268, by: 7.6, halfWidth: 3.3, kind: 'safe', archBoost: 2.6 },

  // --- Central Storm-Wreck Causeway (3 narrow hazard bridges plunging straight north!) ---
  { id: 'br-c0', from: 'crown_citadel', to: 'shoal_south', ax: 0, az: -80, ay: 11.4, bx: 0, bz: -136, by: 4.2, halfWidth: 2.8, kind: 'hazard', archBoost: 2.2 },
  { id: 'br-c1', from: 'shoal_south', to: 'shoal_north', ax: 0, az: -136, ay: 4.2, bx: 0, bz: -198, by: 4.4, halfWidth: 2.8, kind: 'hazard', archBoost: 2.6 },
  { id: 'br-c2', from: 'shoal_north', to: 'peace_landing', ax: 0, az: -198, ay: 4.4, bx: 0, bz: -258, by: 7.6, halfWidth: 2.8, kind: 'hazard', archBoost: 2.4 },

  // --- Eastern Winding Sea-Arch Chain (4 safe, scenic bridges) ---
  { id: 'br-e0', from: 'north_east_gate', to: 'east_isle_1', ax: 28, az: -72, ay: 6.2, bx: 70, bz: -126, by: 6.2, halfWidth: 3.1, kind: 'safe', archBoost: 3.2 },
  { id: 'br-e1', from: 'east_isle_1', to: 'east_isle_2', ax: 70, az: -126, ay: 6.2, bx: 88, bz: -188, by: 6.7, halfWidth: 3.1, kind: 'safe', archBoost: 3.5 },
  { id: 'br-e2', from: 'east_isle_2', to: 'east_isle_3', ax: 88, az: -188, ay: 6.7, bx: 58, bz: -238, by: 6.5, halfWidth: 3.1, kind: 'safe', archBoost: 3.0 },
  { id: 'br-e3', from: 'east_isle_3', to: 'peace_east_dock', ax: 58, az: -238, ay: 6.5, bx: 34, bz: -268, by: 7.6, halfWidth: 3.1, kind: 'safe', archBoost: 2.6 },

  // --- Cross-Ocean Connectors (creates a TRUE branching web of routes across the sea!) ---
  { id: 'br-xw1', from: 'west_isle_1', to: 'shoal_south', ax: -76, az: -124, ay: 6.4, bx: 0, bz: -136, by: 4.2, halfWidth: 2.6, kind: 'hazard', archBoost: 2.8 },
  { id: 'br-xe1', from: 'east_isle_1', to: 'shoal_south', ax: 70, az: -126, ay: 6.2, bx: 0, bz: -136, by: 4.2, halfWidth: 2.6, kind: 'hazard', archBoost: 2.8 },
  { id: 'br-xw2', from: 'west_isle_2', to: 'shoal_north', ax: -94, az: -186, ay: 6.8, bx: 0, bz: -198, by: 4.4, halfWidth: 2.6, kind: 'hazard', archBoost: 3.2 },
  { id: 'br-xe2', from: 'east_isle_2', to: 'shoal_north', ax: 88, az: -188, ay: 6.7, bx: 0, bz: -198, by: 4.4, halfWidth: 2.6, kind: 'hazard', archBoost: 3.2 },
];

export const ROAD_SEGMENTS: RoadSegment[] = [
  // Danger Island Central Spine: Spawn -> Crossroads -> Bridge -> Shrine -> Crown Gate
  { ax: 0, az: 34, bx: 1.5, bz: 20, width: 3.4 },
  { ax: 1.5, az: 20, bx: 0, bz: 3, width: 3.2 },
  { ax: 0, az: 3, bx: 0, bz: -12, width: 3.0 },
  { ax: 0, az: -12, bx: -1.5, bz: -24, width: 3.2 },
  { ax: -1.5, az: -24, bx: 0, bz: -36, width: 3.4 },
  // Northern Climb: Shrine -> Crown Gate (start of central causeway)
  { ax: 0, az: -36, bx: -12, bz: -46, width: 2.8 },
  { ax: -12, az: -46, bx: -10, bz: -64, width: 2.8 },
  { ax: -10, az: -64, bx: 0, bz: -80, width: 3.3 },
  // East Scenic Loop -> Tidewater Docks -> Sunlit Ruins -> East Sea Gate
  { ax: 1.5, az: 20, bx: 20, bz: 28, width: 2.6 },
  { ax: 20, az: 28, bx: 42, bz: 26, width: 2.6 },
  { ax: 42, az: 26, bx: 62, bz: 12, width: 2.8 },
  { ax: 62, az: 12, bx: 66, bz: -20, width: 2.6 },
  { ax: 66, az: -20, bx: 32, bz: -22, width: 2.6 },
  { ax: 32, az: -22, bx: 15, bz: -15, width: 2.5 },
  { ax: 15, az: -15, bx: 0, bz: -12, width: 2.5 },
  { ax: 66, az: -20, bx: 68, bz: -54, width: 2.8 },
  { ax: 68, az: -54, bx: 28, bz: -72, width: 3.0 },
  { ax: 28, az: -72, bx: 0, bz: -80, width: 2.8 },
  // West Scenic Loop -> West Ember Bank -> Stormwatch Spire -> West Sea Gate
  { ax: 1.5, az: 20, bx: -20, bz: 12, width: 2.6 },
  { ax: -20, az: 12, bx: -56, bz: 14, width: 2.8 },
  { ax: -56, az: 14, bx: -60, bz: -14, width: 2.8 },
  { ax: -60, az: -14, bx: -68, bz: -38, width: 2.8 },
  { ax: -68, az: -38, bx: -56, bz: -60, width: 2.8 },
  { ax: -56, az: -60, bx: -28, bz: -76, width: 3.2 },
  { ax: -28, az: -76, bx: 0, bz: -80, width: 2.8 },
  // Peace Sanctuary Island Grand Promenades & Gardens Loop (expanded 74m island centered at z=-328!)
  { ax: 0, az: -258, bx: 0, bz: -328, width: 4.2 },
  { ax: -34, az: -268, bx: -42, bz: -318, width: 3.3 },
  { ax: 34, az: -268, bx: 42, bz: -318, width: 3.3 },
  { ax: 0, az: -328, bx: 0, bz: -376, width: 3.6 },
  { ax: 0, az: -328, bx: -42, bz: -318, width: 3.2 },
  { ax: -42, az: -318, bx: -28, bz: -360, width: 2.9 },
  { ax: -28, az: -360, bx: 0, bz: -376, width: 2.9 },
  { ax: 0, az: -328, bx: 42, bz: -318, width: 3.2 },
  { ax: 42, az: -318, bx: 28, bz: -360, width: 2.9 },
  { ax: 28, az: -360, bx: 0, bz: -376, width: 2.9 },
];

export const LANDMARK_POSITIONS = {
  spawn: { x: 0, z: 34 },
  elder: { x: 4.4, z: 21.5 },
  signpost: { x: -4.2, z: 20.0 },
  bridgeCenter: { x: 0, z: -5.0 },
  shrine: { x: 0, z: -36 },
  mireCenter: { x: 24, z: 4 },
  briarCenter: { x: 2, z: -56 },
  tidewaterDocks: { x: 62, z: 12 },
  stormwatchSpire: { x: -60, z: -14 },
  crownCitadel: { x: 0, z: -80 },
  peaceSanctuary: { x: 0, z: -328 },
  blossomGardens: { x: -42, z: -318 },
  skyObservatory: { x: 42, z: -318 },
  peaceHarbor: { x: 0, z: -376 },
  ruins: { x: 32, z: -22 },
  pineGrove: { x: -24, z: -26 },
  emeraldBank: { x: -20, z: 12 },
  shards: [] as readonly { id: string; name: string; x: number; z: number }[],
} as const;

export const HAZARD_ZONES = [
  // Danger Island hazards
  { id: 'sunken-mire', kind: 'mire' as const, x: 24, z: 4, radius: 14.5, label: 'Sunken Mire' },
  { id: 'east-marsh', kind: 'mire' as const, x: 38, z: -4, radius: 10.0, label: 'Sunken Mire' },
  { id: 'briar-ravine', kind: 'briar' as const, x: 2, z: -56, radius: 12.5, label: 'Briar Ravine' },
  // Central Strait wreckage islet hazards (physically slows Greedy's straight-line path!)
  { id: 'shoal-south-mire', kind: 'mire' as const, x: 0, z: -136, radius: 12.5, label: 'Sulfur Wreck Shoal' },
  { id: 'shoal-north-briar', kind: 'briar' as const, x: 0, z: -198, radius: 12.5, label: 'Crimson Briar Atoll' },
] as const;

export const BRIDGE_BOUNDS = {
  x: 0,
  z: -5.0,
  halfWidth: 2.3,
  halfLength: 7.4,
  deckBaseY: 2.25,
  archHeight: 1.2,
} as const;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function fbmHills(x: number, z: number): number {
  let value = 0;
  value += Math.sin(x * 0.042 + 0.4) * Math.cos(z * 0.04 - 0.3) * 1.55;
  value += Math.sin(x * 0.088 - z * 0.07 + 1.1) * 0.72;
  value += Math.cos(x * 0.025 + z * 0.028 - 0.7) * 1.3;
  value += Math.sin(x * 0.16 + z * 0.14) * 0.2;
  return value;
}

export function distanceToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  return Math.hypot(px - (ax + t * abx), pz - (az + t * abz));
}

export function roadFactorAt(x: number, z: number): number {
  let best = 0;
  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const seg = ROAD_SEGMENTS[i];
    const d = distanceToSegment(x, z, seg.ax, seg.az, seg.bx, seg.bz);
    const f = 1 - smoothstep(seg.width * 0.48, seg.width * 1.12, d);
    if (f > best) best = f;
  }
  if (Math.abs(x - BRIDGE_BOUNDS.x) < BRIDGE_BOUNDS.halfWidth && Math.abs(z - BRIDGE_BOUNDS.z) < 4.8) {
    return 0;
  }
  return best;
}

export function streamCenterZ(x: number): number {
  return -5.0 + Math.sin(x * 0.055) * 2.2 + Math.cos(x * 0.028) * 1.0;
}

export function streamHalfWidth(x: number): number {
  return 4.2 + Math.sin(x * 0.095 + 1.2) * 0.5;
}

export function streamCarveFactor(x: number, z: number): number {
  const endFade = 1 - smoothstep(34, 48, Math.abs(x));
  if (endFade <= 0.001) return 0;
  const dz = Math.abs(z - streamCenterZ(x));
  const hw = streamHalfWidth(x);
  return (1 - smoothstep(hw * 0.45, hw * 1.48, dz)) * endFade;
}

export function hazardTypeAt(x: number, z: number): HazardType {
  for (const hz of HAZARD_ZONES) {
    if (Math.hypot(x - hz.x, z - hz.z) <= hz.radius) {
      return hz.kind;
    }
  }
  return 'none';
}

export function isOnBridge(x: number, z: number): boolean {
  return (
    Math.abs(x - BRIDGE_BOUNDS.x) <= BRIDGE_BOUNDS.halfWidth &&
    Math.abs(z - BRIDGE_BOUNDS.z) <= BRIDGE_BOUNDS.halfLength
  );
}

export function bridgeDeckHeightAt(z: number): number {
  const local = (z - BRIDGE_BOUNDS.z) / BRIDGE_BOUNDS.halfLength;
  const clamped = Math.max(-1, Math.min(1, local));
  const arch = Math.cos(clamped * Math.PI * 0.5);
  return BRIDGE_BOUNDS.deckBaseY + arch * BRIDGE_BOUNDS.archHeight;
}

/** Sample deck height of a specific SeaBridge segment at position (x, z), or null if not on it. */
export function sampleSeaBridgeAt(
  x: number,
  z: number,
  margin = 0,
): { bridge: SeaBridgeDef; y: number; t: number; dist: number } | null {
  let best: { bridge: SeaBridgeDef; y: number; t: number; dist: number } | null = null;
  for (let i = 0; i < SEA_BRIDGES.length; i++) {
    const br = SEA_BRIDGES[i];
    const abx = br.bx - br.ax;
    const abz = br.bz - br.az;
    const lenSq = abx * abx + abz * abz;
    if (lenSq < 1e-4) continue;
    const rawT = ((x - br.ax) * abx + (z - br.az) * abz) / lenSq;
    if (rawT < -0.02 || rawT > 1.02) continue;
    const t = Math.max(0, Math.min(1, rawT));
    const px = br.ax + abx * t;
    const pz = br.az + abz * t;
    const dist = Math.hypot(x - px, z - pz);
    if (dist <= br.halfWidth + margin) {
      const y = br.ay + (br.by - br.ay) * t + Math.sin(t * Math.PI) * br.archBoost;
      if (!best || y > best.y) {
        best = { bridge: br, y, t, dist };
      }
    }
  }
  return best;
}

export function isOnSkybridge(x: number, z: number): boolean {
  return sampleSeaBridgeAt(x, z, 0.25) !== null;
}

export function skybridgeDeckHeightAt(z: number): number {
  const t = Math.max(
    0,
    Math.min(1, (SKYBRIDGE_BOUNDS.zStart - z) / (SKYBRIDGE_BOUNDS.zStart - SKYBRIDGE_BOUNDS.zEnd)),
  );
  const linear = SKYBRIDGE_BOUNDS.deckStartY + (SKYBRIDGE_BOUNDS.deckEndY - SKYBRIDGE_BOUNDS.deckStartY) * t;
  const arch = Math.sin(t * Math.PI) * SKYBRIDGE_BOUNDS.archBoost;
  return linear + arch;
}

export function isOnAnySeaIslet(x: number, z: number, margin = 0): SeaIsletDef | null {
  for (let i = 0; i < SEA_ISLETS.length; i++) {
    const isl = SEA_ISLETS[i];
    if (Math.hypot(x - isl.x, z - isl.z) <= isl.radius - margin) {
      return isl;
    }
  }
  return null;
}

export function isOnPeaceIsland(x: number, z: number): boolean {
  return Math.hypot(x - PEACE_ISLAND.x, z - PEACE_ISLAND.z) <= PEACE_ISLAND.radius - 2;
}

function seaIsletsHeightAt(x: number, z: number): number {
  let maxH = -7.2;
  for (let i = 0; i < SEA_ISLETS.length; i++) {
    const isl = SEA_ISLETS[i];
    const d = Math.hypot(x - isl.x, z - isl.z);
    if (d > isl.radius + 11) continue;
    const wave = Math.sin(Math.atan2(z - isl.z, x - isl.x) * 4 + i * 1.1) * 1.1;
    const r = isl.radius + wave;
    const flat = 1 - smoothstep(r * 0.45, r * 0.88, d);
    const edge = smoothstep(r * 0.72, r + 9, d);
    const localH = (isl.height + Math.sin(x * 0.14 + z * 0.11) * 0.45) * flat + isl.height * 0.82 * (1 - flat);
    const h = localH * (1 - edge) + -6.8 * edge;
    if (h > maxH) maxH = h;
  }
  return maxH;
}

function peaceIslandHeightAt(x: number, z: number): number {
  const d = Math.hypot(x - PEACE_ISLAND.x, z - PEACE_ISLAND.z);
  const ang = Math.atan2(z - PEACE_ISLAND.z, x - PEACE_ISLAND.x);
  const coast = PEACE_ISLAND.radius + Math.sin(ang * 5 + 0.4) * 3.8 + Math.cos(ang * 3 - 0.5) * 2.5;
  if (d > coast + 18) return -7.2;

  let h = PEACE_ISLAND.baseHeight + Math.sin(x * 0.05) * Math.cos(z * 0.05) * 1.15;

  // Grand Sanctuary center plateau
  const centerPad = 1 - smoothstep(10, 22, d);
  h = h * (1 - centerPad) + 8.6 * centerPad;

  // Blossom Gardens terrace (west)
  const gardDist = Math.hypot(x - LANDMARK_POSITIONS.blossomGardens.x, z - LANDMARK_POSITIONS.blossomGardens.z);
  const gardPad = 1 - smoothstep(7, 15, gardDist);
  h = h * (1 - gardPad * 0.78) + 7.5 * (gardPad * 0.78);

  // Skyward Observatory ridge (east)
  const obsDist = Math.hypot(x - LANDMARK_POSITIONS.skyObservatory.x, z - LANDMARK_POSITIONS.skyObservatory.z);
  h += (1 - smoothstep(7, 18, obsDist)) * 3.8;
  const obsPad = 1 - smoothstep(6, 11, obsDist);
  h = h * (1 - obsPad) + 10.6 * obsPad;

  // North Peace Harbor gentle sandy slope
  const harborDist = Math.hypot(x - LANDMARK_POSITIONS.peaceHarbor.x, z - LANDMARK_POSITIONS.peaceHarbor.z);
  const harborPad = 1 - smoothstep(6, 15, harborDist);
  h = h * (1 - harborPad * 0.85) + 2.4 * (harborPad * 0.85);

  const seaBlend = smoothstep(coast - 10, coast + 10, d);
  const floor = -6.5;
  return h * (1 - seaBlend) + floor * seaBlend;
}

export function terrainHeightAt(x: number, z: number): number {
  const distFromCenter = Math.hypot(x, z);
  const ang = Math.atan2(z, x);
  const edgeWave = Math.sin(ang * 5 + 0.5) * 7.0 + Math.cos(ang * 3 - 0.6) * 5.0;
  const coastRadius = ISLAND_PLAYABLE_RADIUS + edgeWave;

  let h = 2.45 + fbmHills(x, z) * 0.9;

  // Spawn meadow & Elder crossroads
  const crossroadsDist = Math.hypot(x, z - 25);
  const crossroadsFlat = 1 - smoothstep(6, 18, crossroadsDist);
  h = h * (1 - crossroadsFlat * 0.74) + 2.35 * (crossroadsFlat * 0.74);

  // Sunstone Shrine plateau
  const shrineDist = Math.hypot(x - LANDMARK_POSITIONS.shrine.x, z - LANDMARK_POSITIONS.shrine.z);
  h += (1 - smoothstep(8, 22, shrineDist)) * 4.1;
  const shrinePad = 1 - smoothstep(5.5, 9.5, shrineDist);
  h = h * (1 - shrinePad) + 6.7 * shrinePad;

  // Grand Crown Gate peak (northern departure to Central Causeway!)
  const citadelDist = Math.hypot(x - LANDMARK_POSITIONS.crownCitadel.x, z - LANDMARK_POSITIONS.crownCitadel.z);
  h += (1 - smoothstep(10, 28, citadelDist)) * 8.6;
  const citadelPad = 1 - smoothstep(7, 12.5, citadelDist);
  h = h * (1 - citadelPad) + 11.4 * citadelPad;

  // Stormwatch Spire western cliff overlook
  const spireDist = Math.hypot(x - LANDMARK_POSITIONS.stormwatchSpire.x, z - LANDMARK_POSITIONS.stormwatchSpire.z);
  h += (1 - smoothstep(8, 24, spireDist)) * 5.6;
  const spirePad = 1 - smoothstep(5.5, 10, spireDist);
  h = h * (1 - spirePad) + 7.8 * spirePad;

  // North-West Gate landing pad
  const nwDist = Math.hypot(x - -28, z - -76);
  const nwPad = 1 - smoothstep(5, 12, nwDist);
  h = h * (1 - nwPad * 0.72) + 7.4 * (nwPad * 0.72);

  // North-East Gate landing pad
  const neDist = Math.hypot(x - 28, z - -72);
  const nePad = 1 - smoothstep(5, 12, neDist);
  h = h * (1 - nePad * 0.72) + 6.2 * (nePad * 0.72);

  // Whispering Grove knoll
  const groveDist = Math.hypot(x - LANDMARK_POSITIONS.pineGrove.x, z - LANDMARK_POSITIONS.pineGrove.z);
  h += (1 - smoothstep(7, 20, groveDist)) * 2.1;
  const grovePad = 1 - smoothstep(4, 9.5, groveDist);
  h = h * (1 - grovePad * 0.65) + 4.35 * (grovePad * 0.65);

  // Eastern Ruin Terrace plateau
  const ruinDist = Math.hypot(x - LANDMARK_POSITIONS.ruins.x, z - LANDMARK_POSITIONS.ruins.z);
  h += (1 - smoothstep(7, 19, ruinDist)) * 2.3;
  const ruinPad = 1 - smoothstep(4.5, 8.8, ruinDist);
  h = h * (1 - ruinPad * 0.7) + 4.55 * (ruinPad * 0.7);

  // Tidewater Docks low coastal landing
  const dockDist = Math.hypot(x - LANDMARK_POSITIONS.tidewaterDocks.x, z - LANDMARK_POSITIONS.tidewaterDocks.z);
  const dockPad = 1 - smoothstep(6, 15, dockDist);
  h = h * (1 - dockPad * 0.8) + 1.65 * (dockPad * 0.8);

  // Emerald Bank clearing
  const bankDist = Math.hypot(x - LANDMARK_POSITIONS.emeraldBank.x, z - LANDMARK_POSITIONS.emeraldBank.z);
  const bankPad = 1 - smoothstep(3, 9, bankDist);
  h = h * (1 - bankPad * 0.7) + 2.2 * (bankPad * 0.7);

  // Sunken Mire basin
  const mireDist = Math.hypot(x - LANDMARK_POSITIONS.mireCenter.x, z - LANDMARK_POSITIONS.mireCenter.z);
  const mireSink = 1 - smoothstep(4, 16, mireDist);
  h = h * (1 - mireSink * 0.78) + 0.52 * (mireSink * 0.78);

  // Briar Ravine rocky hollow
  const briarDist = Math.hypot(x - LANDMARK_POSITIONS.briarCenter.x, z - LANDMARK_POSITIONS.briarCenter.z);
  const briarSink = 1 - smoothstep(4, 14, briarDist);
  h = h * (1 - briarSink * 0.55) + 4.1 * (briarSink * 0.55);

  // Carve central crystal stream
  const carve = streamCarveFactor(x, z);
  h = h * (1 - carve) + -1.65 * carve;

  // Danger Island shoreline (expanded east/west/south while keeping northern Abyssal Strait deep!)
  const seaBlend = smoothstep(coastRadius - 12, coastRadius + 12, distFromCenter);
  const seaFloor = -4.6 - smoothstep(coastRadius + 6, coastRadius + 30, distFromCenter) * 3.0;
  h = h * (1 - seaBlend) + seaFloor * seaBlend;

  const straitCut = smoothstep(-82, -98, z);
  h = h * (1 - straitCut) + -6.8 * straitCut;

  // Blend in the 8 real 3D sea islets + far-north Celestial Peace Sanctuary Island!
  const islH = seaIsletsHeightAt(x, z);
  const peaceH = peaceIslandHeightAt(x, z);
  return Math.max(h, islH, peaceH);
}

export function walkableHeightAt(x: number, z: number): number {
  const terrain = terrainHeightAt(x, z);
  const brHit = sampleSeaBridgeAt(x, z, 0.2);
  if (brHit) {
    return Math.max(terrain, brHit.y);
  }
  if (isOnBridge(x, z)) {
    return Math.max(terrain, bridgeDeckHeightAt(z));
  }
  return terrain;
}

export function terrainNormalAt(x: number, z: number): { nx: number; ny: number; nz: number } {
  const e = 0.7;
  const hL = terrainHeightAt(x - e, z);
  const hR = terrainHeightAt(x + e, z);
  const hD = terrainHeightAt(x, z - e);
  const hU = terrainHeightAt(x, z + e);
  const nx = hL - hR;
  const ny = 2 * e;
  const nz = hD - hU;
  const invLen = 1 / Math.hypot(nx, ny, nz);
  return { nx: nx * invLen, ny: ny * invLen, nz: nz * invLen };
}

export function regionNameAt(x: number, z: number): string {
  if (isOnPeaceIsland(x, z)) {
    if (Math.hypot(x - LANDMARK_POSITIONS.blossomGardens.x, z - LANDMARK_POSITIONS.blossomGardens.z) < 18) {
      return 'Blossom Gardens';
    }
    if (Math.hypot(x - LANDMARK_POSITIONS.skyObservatory.x, z - LANDMARK_POSITIONS.skyObservatory.z) < 18) {
      return 'Sky Observatory';
    }
    if (Math.hypot(x - LANDMARK_POSITIONS.peaceHarbor.x, z - LANDMARK_POSITIONS.peaceHarbor.z) < 18) {
      return 'Peace Harbor';
    }
    return 'Peace Sanctuary Island';
  }
  const isl = isOnAnySeaIslet(x, z, 0);
  if (isl) return isl.label;
  const br = sampleSeaBridgeAt(x, z, 0.25);
  if (br) return br.bridge.kind === 'hazard' ? 'Storm-Wreck Causeway' : 'Ocean Skyway';
  if (Math.hypot(x - LANDMARK_POSITIONS.crownCitadel.x, z - LANDMARK_POSITIONS.crownCitadel.z) < 18) {
    return 'Crown Gate';
  }
  if (Math.hypot(x - LANDMARK_POSITIONS.shrine.x, z - LANDMARK_POSITIONS.shrine.z) < 15) {
    return 'Sunstone Shrine';
  }
  if (Math.hypot(x - LANDMARK_POSITIONS.stormwatchSpire.x, z - LANDMARK_POSITIONS.stormwatchSpire.z) < 17) {
    return 'Stormwatch Spire';
  }
  if (Math.hypot(x - LANDMARK_POSITIONS.tidewaterDocks.x, z - LANDMARK_POSITIONS.tidewaterDocks.z) < 17) {
    return 'Tidewater Docks';
  }
  const hz = hazardTypeAt(x, z);
  if (hz === 'mire') return 'Sunken Mire';
  if (hz === 'briar') return 'Briar Ravine';
  if (isOnBridge(x, z)) return 'Stonearch Bridge';
  if (x < -14 && z < -10) return 'Whispering Grove';
  if (x > 16 && z < -8) return 'Sunlit Ruins';
  if (x < -12 && z >= 0) return 'West Ember Bank';
  if (z < -12) return 'Ashland Trail';
  return 'Volcanic Crossroads';
}

export function resolveWorldCollisions(
  x: number,
  z: number,
  entityRadius: number,
  colliders: readonly CircleCollider[],
  allowSkybridge = true,
): { x: number; z: number; collided: boolean } {
  let rx = x;
  let rz = z;
  let collided = false;

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const dx = rx - c.x;
      const dz = rz - c.z;
      const minDist = entityRadius + c.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        collided = true;
        const dist = Math.sqrt(distSq);
        if (dist > 1e-5) {
          const push = minDist - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          rx += minDist;
        }
      }
    }
  }

  // Keep player inside Stonearch Bridge rails
  const onBridgeZone =
    Math.abs(rz - BRIDGE_BOUNDS.z) < BRIDGE_BOUNDS.halfLength - 0.8 &&
    Math.abs(rx - BRIDGE_BOUNDS.x) < BRIDGE_BOUNDS.halfWidth + 0.25;
  if (onBridgeZone) {
    const railLimit = BRIDGE_BOUNDS.halfWidth - entityRadius * 0.72;
    if (rx < -railLimit) { rx = -railLimit; collided = true; }
    else if (rx > railLimit) { rx = railLimit; collided = true; }
  }

  // If crossing ANY of the 14 real Ocean Skyway / Causeway bridges, stay safely on the deck!
  if (allowSkybridge) {
    const onSeaBridge = sampleSeaBridgeAt(rx, rz, 0.35);
    if (onSeaBridge) {
      const br = onSeaBridge.bridge;
      const px = br.ax + (br.bx - br.ax) * onSeaBridge.t;
      const pz = br.az + (br.bz - br.az) * onSeaBridge.t;
      const maxOff = br.halfWidth - entityRadius * 0.65;
      if (onSeaBridge.dist > maxOff && !isOnAnySeaIslet(rx, rz, 1.5) && !isOnPeaceIsland(rx, rz) && terrainHeightAt(rx, rz) < WATER_LEVEL + 0.4) {
        const dx = rx - px;
        const dz = rz - pz;
        const inv = 1 / Math.max(1e-5, Math.hypot(dx, dz));
        rx = px + dx * inv * maxOff;
        rz = pz + dz * inv * maxOff;
        collided = true;
      }
      return { x: rx, z: rz, collided };
    }
  }

  // If standing on ANY of the 8 sea islets, keep gently above water!
  const islet = isOnAnySeaIslet(rx, rz, -2.5);
  if (islet) {
    if (terrainHeightAt(rx, rz) < WATER_LEVEL - 0.25) {
      const ang = Math.atan2(rz - islet.z, rx - islet.x);
      rx = islet.x + Math.cos(ang) * (islet.radius - 2.2);
      rz = islet.z + Math.sin(ang) * (islet.radius - 2.2);
      collided = true;
    }
    return { x: rx, z: rz, collided };
  }

  // Far-north Celestial Peace Sanctuary Island containment
  const dPeace = Math.hypot(rx - PEACE_ISLAND.x, rz - PEACE_ISLAND.z);
  if (dPeace < PEACE_ISLAND.radius + 8) {
    if (terrainHeightAt(rx, rz) < WATER_LEVEL - 0.35) {
      const ang = Math.atan2(rz - PEACE_ISLAND.z, rx - PEACE_ISLAND.x);
      rx = PEACE_ISLAND.x + Math.cos(ang) * (PEACE_ISLAND.radius - 5.5);
      rz = PEACE_ISLAND.z + Math.sin(ang) * (PEACE_ISLAND.radius - 5.5);
      collided = true;
    }
    return { x: rx, z: rz, collided };
  }

  // Massive Danger Island shoreline containment
  if (!isOnBridge(rx, rz)) {
    const h = terrainHeightAt(rx, rz);
    if (h < WATER_LEVEL - 0.42) {
      if (Math.abs(rx) < 36 && Math.abs(rz - streamCenterZ(rx)) < 7.5) {
        const scz = streamCenterZ(rx);
        const dir = rz >= scz ? 1 : -1;
        rz = scz + dir * streamHalfWidth(rx) * 0.92;
      } else {
        const angle = Math.atan2(rz, rx);
        rx -= Math.cos(angle) * 1.15;
        rz -= Math.sin(angle) * 1.15;
      }
      collided = true;
    }
  }

  const maxR = ISLAND_PLAYABLE_RADIUS + 4;
  const curR = Math.hypot(rx, rz);
  if (curR > maxR && !(allowSkybridge && rz < -65)) {
    const s = maxR / curR;
    rx *= s;
    rz *= s;
    collided = true;
  }

  return { x: rx, z: rz, collided };
}
