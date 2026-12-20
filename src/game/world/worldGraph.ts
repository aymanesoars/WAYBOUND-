/**
 * Expanded 43-node two-island & ocean-archipelago weighted graph!
 * Built directly over the REAL 3D terrain:
 * - Volcanic Danger Island (z > -80) with 3 distinct departure gates
 * - Massive 172m Abyssal Strait (z = -80..-252) with 8 REAL sea islets & 14 REAL bridges:
 *   1) Western Golden Skyway (safe, long sweeping highway — Dijkstra & A* optimal!)
 *   2) Central Storm-Wreck Causeway (straight short line through BOTH toxic hazard shoals — Greedy trap!)
 *   3) Eastern Winding Sea-Arch Chain (medium safe island-hopping alternative!)
 *   4) Cross-ocean hazard connectors linking all 3 corridors into a true multi-path web!
 * - Celestial Peace Sanctuary Island far north at z = -310!
 */

import { LANDMARK_POSITIONS, PEACE_ISLAND, walkableHeightAt } from './terrain';

export type TerrainCostClass =
  | 'road'
  | 'bridge'
  | 'meadow'
  | 'forest'
  | 'ruin'
  | 'slope'
  | 'mire'
  | 'briar';

export const MIN_EDGE_MULTIPLIER = 0.85;

export interface GraphNode {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  region: TerrainCostClass;
}

export interface GraphEdge {
  from: string;
  to: string;
  distance: number;
  terrainMultiplier: number;
  dangerCost: number;
  kind: TerrainCostClass;
  weight: number;
}

export interface WorldGraph {
  nodes: Map<string, GraphNode>;
  adjacency: Map<string, GraphEdge[]>;
}

interface RawNodeDef {
  id: string;
  label: string;
  x: number;
  z: number;
  region: TerrainCostClass;
}

interface RawEdgeDef {
  a: string;
  b: string;
  terrainMultiplier: number;
  dangerCost: number;
  kind: TerrainCostClass;
}

const RAW_NODES: RawNodeDef[] = [
  // Danger Island — Volcanic Storm-Forge
  { id: 'spawn', label: 'Obsidian Trailhead', x: 0, z: 34, region: 'road' },
  { id: 'crossroads', label: 'Elder Crossroads', x: 1.5, z: 20, region: 'road' },
  { id: 'south_overlook', label: 'South Ash Overlook', x: 24, z: 34, region: 'meadow' },
  { id: 'coast_bend', label: 'Southern Coast', x: 52, z: 28, region: 'road' },
  { id: 'tidewater_docks', label: 'Tidewater Docks', x: LANDMARK_POSITIONS.tidewaterDocks.x, z: LANDMARK_POSITIONS.tidewaterDocks.z, region: 'road' },
  { id: 'mire_south', label: 'Mire Edge South', x: 16, z: 10, region: 'mire' },
  { id: 'sunken_mire', label: 'Sunken Mire', x: 24, z: 4, region: 'mire' },
  { id: 'east_marsh', label: 'East Marsh', x: 38, z: -4, region: 'mire' },
  { id: 'emerald_bank', label: 'West Ember Bank', x: LANDMARK_POSITIONS.emeraldBank.x, z: LANDMARK_POSITIONS.emeraldBank.z, region: 'meadow' },
  { id: 'west_trail', label: 'Western Rim Road', x: -56, z: 14, region: 'road' },
  { id: 'stormwatch_spire', label: 'Stormwatch Spire', x: LANDMARK_POSITIONS.stormwatchSpire.x, z: LANDMARK_POSITIONS.stormwatchSpire.z, region: 'slope' },
  { id: 'bridge_south', label: 'Bridge South', x: 0, z: 3, region: 'bridge' },
  { id: 'bridge_north', label: 'Bridge North', x: 0, z: -12, region: 'bridge' },
  { id: 'forest_fork', label: 'Ashwood Fork', x: -14, z: -16, region: 'forest' },
  { id: 'pine_grove', label: 'Whispering Grove', x: LANDMARK_POSITIONS.pineGrove.x, z: LANDMARK_POSITIONS.pineGrove.z, region: 'forest' },
  { id: 'grove_ridge', label: 'West Cliff Highway', x: -68, z: -38, region: 'road' },
  { id: 'ruin_fork', label: 'Ruins Fork', x: 15, z: -15, region: 'road' },
  { id: 'sunlit_ruins', label: 'Scorched Ruins', x: LANDMARK_POSITIONS.ruins.x, z: LANDMARK_POSITIONS.ruins.z, region: 'ruin' },
  { id: 'east_bluff', label: 'East Basalt Bluff', x: 66, z: -20, region: 'road' },
  { id: 'shrine', label: 'Sunstone Shrine', x: LANDMARK_POSITIONS.shrine.x, z: LANDMARK_POSITIONS.shrine.z, region: 'ruin' },
  { id: 'briar_ravine', label: 'Briar Ravine', x: LANDMARK_POSITIONS.briarCenter.x, z: LANDMARK_POSITIONS.briarCenter.z, region: 'briar' },
  { id: 'west_switchback', label: 'West Switchback', x: -56, z: -60, region: 'road' },
  { id: 'east_switchback', label: 'East Switchback', x: 68, z: -54, region: 'road' },
  { id: 'north_west_gate', label: 'West Sea Gate', x: -28, z: -76, region: 'road' },
  { id: 'north_east_gate', label: 'East Sea Gate', x: 28, z: -72, region: 'road' },
  { id: 'crown_citadel', label: 'Crown Gate', x: LANDMARK_POSITIONS.crownCitadel.x, z: LANDMARK_POSITIONS.crownCitadel.z, region: 'ruin' },

  // --- 8 REAL 3D Ocean Archipelago Islets across the 172m Abyssal Strait! ---
  { id: 'west_isle_1', label: 'West Beacon Atoll', x: -76, z: -124, region: 'bridge' },
  { id: 'west_isle_2', label: 'Dawnwind Sanctuary Isle', x: -94, z: -186, region: 'bridge' },
  { id: 'west_isle_3', label: 'Crescent Landing Isle', x: -64, z: -238, region: 'bridge' },
  { id: 'shoal_south', label: 'Sulfur Wreck Shoal', x: 0, z: -136, region: 'mire' },
  { id: 'shoal_north', label: 'Crimson Briar Atoll', x: 0, z: -198, region: 'briar' },
  { id: 'east_isle_1', label: 'Basalt Reef Isle', x: 70, z: -126, region: 'bridge' },
  { id: 'east_isle_2', label: 'Stormarch Cliff Isle', x: 88, z: -188, region: 'bridge' },
  { id: 'east_isle_3', label: 'Harborwatch Isle', x: 58, z: -238, region: 'bridge' },

  // --- Peace Island Landing Docks (3 distinct entrances!) ---
  { id: 'peace_west_dock', label: 'Peace West Landing', x: -34, z: -268, region: 'road' },
  { id: 'peace_landing', label: 'Peace Center Landing', x: 0, z: -258, region: 'bridge' },
  { id: 'peace_east_dock', label: 'Peace East Landing', x: 34, z: -268, region: 'road' },

  // --- Massive 74m Peace Sanctuary Island (centered at z=-328!) ---
  { id: 'peace_sanctuary', label: 'Peace Sanctuary', x: PEACE_ISLAND.x, z: PEACE_ISLAND.z, region: 'ruin' },
  { id: 'blossom_gardens', label: 'Blossom Gardens', x: LANDMARK_POSITIONS.blossomGardens.x, z: LANDMARK_POSITIONS.blossomGardens.z, region: 'meadow' },
  { id: 'sky_observatory', label: 'Sky Observatory', x: LANDMARK_POSITIONS.skyObservatory.x, z: LANDMARK_POSITIONS.skyObservatory.z, region: 'slope' },
  { id: 'peace_harbor', label: 'Peace Harbor', x: LANDMARK_POSITIONS.peaceHarbor.x, z: LANDMARK_POSITIONS.peaceHarbor.z, region: 'road' },
  { id: 'peace_west_arch', label: 'Ivory Arch West', x: -28, z: -360, region: 'road' },
  { id: 'peace_east_arch', label: 'Golden Arch East', x: 28, z: -360, region: 'road' },
];

const RAW_EDGES: RawEdgeDef[] = [
  // Danger Island central spine
  { a: 'spawn', b: 'crossroads', terrainMultiplier: 0.85, dangerCost: 0, kind: 'road' },
  { a: 'crossroads', b: 'bridge_south', terrainMultiplier: 1.05, dangerCost: 0, kind: 'road' },
  { a: 'bridge_south', b: 'bridge_north', terrainMultiplier: 1.15, dangerCost: 0, kind: 'bridge' },
  { a: 'bridge_north', b: 'shrine', terrainMultiplier: 1.4, dangerCost: 14, kind: 'slope' },

  // Eastern coast & Sunken Mire
  { a: 'crossroads', b: 'south_overlook', terrainMultiplier: 0.92, dangerCost: 0, kind: 'road' },
  { a: 'south_overlook', b: 'coast_bend', terrainMultiplier: 0.92, dangerCost: 0, kind: 'road' },
  { a: 'coast_bend', b: 'tidewater_docks', terrainMultiplier: 0.92, dangerCost: 0, kind: 'road' },
  { a: 'crossroads', b: 'mire_south', terrainMultiplier: 2.9, dangerCost: 34, kind: 'mire' },
  { a: 'mire_south', b: 'sunken_mire', terrainMultiplier: 3.1, dangerCost: 42, kind: 'mire' },
  { a: 'sunken_mire', b: 'east_marsh', terrainMultiplier: 3.1, dangerCost: 42, kind: 'mire' },
  { a: 'east_marsh', b: 'tidewater_docks', terrainMultiplier: 2.8, dangerCost: 36, kind: 'mire' },
  { a: 'sunken_mire', b: 'coast_bend', terrainMultiplier: 2.4, dangerCost: 22, kind: 'mire' },
  { a: 'bridge_south', b: 'mire_south', terrainMultiplier: 2.2, dangerCost: 18, kind: 'mire' },

  // Eastern cliff road
  { a: 'tidewater_docks', b: 'east_bluff', terrainMultiplier: 0.88, dangerCost: 0, kind: 'road' },
  { a: 'east_bluff', b: 'sunlit_ruins', terrainMultiplier: 0.9, dangerCost: 0, kind: 'road' },
  { a: 'east_bluff', b: 'east_marsh', terrainMultiplier: 2.6, dangerCost: 28, kind: 'mire' },
  { a: 'east_marsh', b: 'ruin_fork', terrainMultiplier: 2.6, dangerCost: 28, kind: 'mire' },
  { a: 'east_marsh', b: 'briar_ravine', terrainMultiplier: 3.1, dangerCost: 62, kind: 'mire' },
  { a: 'sunlit_ruins', b: 'ruin_fork', terrainMultiplier: 0.92, dangerCost: 0, kind: 'road' },
  { a: 'ruin_fork', b: 'bridge_north', terrainMultiplier: 1.05, dangerCost: 0, kind: 'road' },

  // Western Golden Highway on Danger Island
  { a: 'crossroads', b: 'emerald_bank', terrainMultiplier: 0.85, dangerCost: 0, kind: 'road' },
  { a: 'emerald_bank', b: 'west_trail', terrainMultiplier: 0.85, dangerCost: 0, kind: 'road' },
  { a: 'west_trail', b: 'stormwatch_spire', terrainMultiplier: 0.85, dangerCost: 0, kind: 'road' },
  { a: 'stormwatch_spire', b: 'grove_ridge', terrainMultiplier: 0.85, dangerCost: 0, kind: 'road' },
  { a: 'grove_ridge', b: 'west_switchback', terrainMultiplier: 0.85, dangerCost: 0, kind: 'road' },
  { a: 'west_switchback', b: 'north_west_gate', terrainMultiplier: 0.85, dangerCost: 0, kind: 'road' },
  { a: 'north_west_gate', b: 'crown_citadel', terrainMultiplier: 0.92, dangerCost: 0, kind: 'road' },

  // Danger Island inner forest/meadow cross-links
  { a: 'emerald_bank', b: 'bridge_south', terrainMultiplier: 1.35, dangerCost: 4, kind: 'meadow' },
  { a: 'bridge_north', b: 'forest_fork', terrainMultiplier: 1.25, dangerCost: 4, kind: 'forest' },
  { a: 'forest_fork', b: 'pine_grove', terrainMultiplier: 1.4, dangerCost: 12, kind: 'forest' },
  { a: 'pine_grove', b: 'grove_ridge', terrainMultiplier: 1.35, dangerCost: 10, kind: 'forest' },
  { a: 'forest_fork', b: 'stormwatch_spire', terrainMultiplier: 2.1, dangerCost: 26, kind: 'forest' },

  // Upper East Switchback
  { a: 'east_bluff', b: 'east_switchback', terrainMultiplier: 0.86, dangerCost: 0, kind: 'road' },
  { a: 'sunlit_ruins', b: 'east_switchback', terrainMultiplier: 0.9, dangerCost: 0, kind: 'road' },
  { a: 'east_switchback', b: 'north_east_gate', terrainMultiplier: 0.86, dangerCost: 0, kind: 'road' },
  { a: 'north_east_gate', b: 'crown_citadel', terrainMultiplier: 0.92, dangerCost: 0, kind: 'road' },

  // Briar Ravine traps leading to Crown Gate
  { a: 'pine_grove', b: 'shrine', terrainMultiplier: 1.8, dangerCost: 24, kind: 'forest' },
  { a: 'ruin_fork', b: 'shrine', terrainMultiplier: 1.7, dangerCost: 22, kind: 'slope' },
  { a: 'ruin_fork', b: 'briar_ravine', terrainMultiplier: 3.1, dangerCost: 64, kind: 'briar' },
  { a: 'sunlit_ruins', b: 'briar_ravine', terrainMultiplier: 3.2, dangerCost: 72, kind: 'briar' },
  { a: 'east_bluff', b: 'briar_ravine', terrainMultiplier: 3.1, dangerCost: 66, kind: 'briar' },
  { a: 'shrine', b: 'west_switchback', terrainMultiplier: 2.25, dangerCost: 44, kind: 'briar' },
  { a: 'shrine', b: 'east_switchback', terrainMultiplier: 2.25, dangerCost: 44, kind: 'briar' },
  { a: 'shrine', b: 'briar_ravine', terrainMultiplier: 3.1, dangerCost: 68, kind: 'briar' },
  { a: 'briar_ravine', b: 'crown_citadel', terrainMultiplier: 3.2, dangerCost: 72, kind: 'briar' },
  { a: 'grove_ridge', b: 'briar_ravine', terrainMultiplier: 2.8, dangerCost: 46, kind: 'briar' },
  { a: 'east_switchback', b: 'briar_ravine', terrainMultiplier: 2.8, dangerCost: 46, kind: 'briar' },

  // --- REAL 3D OCEAN ARCHIPELAGO: 3 Distinct Multi-Bridge Sea Crossings! ---
  // 1) Western Golden Skyway (SAFE, WIDE, LONG — Optimal for Dijkstra & A*!)
  { a: 'north_west_gate', b: 'west_isle_1', terrainMultiplier: 0.85, dangerCost: 0, kind: 'bridge' },
  { a: 'west_isle_1', b: 'west_isle_2', terrainMultiplier: 0.85, dangerCost: 0, kind: 'bridge' },
  { a: 'west_isle_2', b: 'west_isle_3', terrainMultiplier: 0.85, dangerCost: 0, kind: 'bridge' },
  { a: 'west_isle_3', b: 'peace_west_dock', terrainMultiplier: 0.85, dangerCost: 0, kind: 'bridge' },

  // 2) Central Storm-Wreck Causeway (STRAIGHT SHORTCUT — Massive Hazard Trap for Greedy!)
  { a: 'crown_citadel', b: 'shoal_south', terrainMultiplier: 3.0, dangerCost: 66, kind: 'mire' },
  { a: 'shoal_south', b: 'shoal_north', terrainMultiplier: 3.2, dangerCost: 74, kind: 'briar' },
  { a: 'shoal_north', b: 'peace_landing', terrainMultiplier: 3.1, dangerCost: 68, kind: 'briar' },

  // 3) Eastern Winding Sea-Arch Chain (Safe island-hopping alternative!)
  { a: 'north_east_gate', b: 'east_isle_1', terrainMultiplier: 0.88, dangerCost: 0, kind: 'bridge' },
  { a: 'east_isle_1', b: 'east_isle_2', terrainMultiplier: 0.88, dangerCost: 0, kind: 'bridge' },
  { a: 'east_isle_2', b: 'east_isle_3', terrainMultiplier: 0.88, dangerCost: 0, kind: 'bridge' },
  { a: 'east_isle_3', b: 'peace_east_dock', terrainMultiplier: 0.88, dangerCost: 0, kind: 'bridge' },

  // 4) Cross-Ocean Hazard Connectors (true branching web across the Abyssal Strait!)
  { a: 'west_isle_1', b: 'shoal_south', terrainMultiplier: 2.9, dangerCost: 58, kind: 'mire' },
  { a: 'east_isle_1', b: 'shoal_south', terrainMultiplier: 2.9, dangerCost: 58, kind: 'mire' },
  { a: 'west_isle_2', b: 'shoal_north', terrainMultiplier: 3.0, dangerCost: 62, kind: 'briar' },
  { a: 'east_isle_2', b: 'shoal_north', terrainMultiplier: 3.0, dangerCost: 62, kind: 'briar' },

  // --- Celestial Peace Sanctuary Island Network (far north at z=-310!) ---
  { a: 'peace_west_dock', b: 'blossom_gardens', terrainMultiplier: 0.85, dangerCost: 0, kind: 'road' },
  { a: 'peace_east_dock', b: 'sky_observatory', terrainMultiplier: 0.85, dangerCost: 0, kind: 'road' },
  { a: 'peace_landing', b: 'peace_sanctuary', terrainMultiplier: 0.85, dangerCost: 0, kind: 'road' },
  { a: 'peace_landing', b: 'peace_west_dock', terrainMultiplier: 0.9, dangerCost: 0, kind: 'road' },
  { a: 'peace_landing', b: 'peace_east_dock', terrainMultiplier: 0.9, dangerCost: 0, kind: 'road' },
  { a: 'peace_sanctuary', b: 'blossom_gardens', terrainMultiplier: 0.85, dangerCost: 0, kind: 'road' },
  { a: 'peace_sanctuary', b: 'sky_observatory', terrainMultiplier: 0.85, dangerCost: 0, kind: 'road' },
  { a: 'peace_sanctuary', b: 'peace_harbor', terrainMultiplier: 0.85, dangerCost: 0, kind: 'road' },
  { a: 'blossom_gardens', b: 'peace_west_arch', terrainMultiplier: 0.88, dangerCost: 0, kind: 'road' },
  { a: 'peace_west_arch', b: 'peace_harbor', terrainMultiplier: 0.85, dangerCost: 0, kind: 'road' },
  { a: 'sky_observatory', b: 'peace_east_arch', terrainMultiplier: 0.88, dangerCost: 0, kind: 'road' },
  { a: 'peace_east_arch', b: 'peace_harbor', terrainMultiplier: 0.85, dangerCost: 0, kind: 'road' },
];

export function buildWayboundWorldGraph(): WorldGraph {
  const nodes = new Map<string, GraphNode>();
  const adjacency = new Map<string, GraphEdge[]>();

  for (const def of RAW_NODES) {
    nodes.set(def.id, {
      id: def.id,
      label: def.label,
      x: def.x,
      y: walkableHeightAt(def.x, def.z),
      z: def.z,
      region: def.region,
    });
    adjacency.set(def.id, []);
  }

  for (const edge of RAW_EDGES) {
    const na = nodes.get(edge.a);
    const nb = nodes.get(edge.b);
    if (!na || !nb) continue;
    const distance = Math.hypot(nb.x - na.x, nb.y - na.y, nb.z - na.z);
    const weight = Number((distance * edge.terrainMultiplier + edge.dangerCost).toFixed(3));
    adjacency.get(edge.a)!.push({
      from: edge.a,
      to: edge.b,
      distance,
      terrainMultiplier: edge.terrainMultiplier,
      dangerCost: edge.dangerCost,
      kind: edge.kind,
      weight,
    });
    adjacency.get(edge.b)!.push({
      from: edge.b,
      to: edge.a,
      distance,
      terrainMultiplier: edge.terrainMultiplier,
      dangerCost: edge.dangerCost,
      kind: edge.kind,
      weight,
    });
  }

  return { nodes, adjacency };
}

export function findNearestGraphNode(graph: WorldGraph, x: number, z: number): GraphNode | null {
  let nearest: GraphNode | null = null;
  let bestDistSq = Infinity;
  for (const node of graph.nodes.values()) {
    const dSq = (node.x - x) * (node.x - x) + (node.z - z) * (node.z - z);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      nearest = node;
    }
  }
  return nearest;
}
