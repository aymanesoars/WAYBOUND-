/**
 * Pure Robot-Driven WAYBOUND Missions & Multi-Path Ocean Archipelago Escape!
 * ZERO floating yellow diamond Wayshards, ZERO tall disc poles.
 * Every mission is a clear, tactical robot battle unlocking the 3-path ocean crossing!
 */

export interface RobotSpawnDef {
  id: string;
  name: string;
  x: number;
  z: number;
  hp: number;
  isBoss?: boolean;
  role?: 'sentinel' | 'enforcer' | 'boss';
  behavior?: 'scout' | 'sniper' | 'bulwark' | 'flanker' | 'mortar' | 'enforcer' | 'warden';
}

export interface SkyTargetSpawnDef {
  id: string;
  name: string;
  x: number;
  z: number;
  elevation: number;
  yaw: number;
}

export interface BoostRingDef {
  id: string;
  x: number;
  z: number;
  yaw: number;
}

export interface ExpeditionDef {
  id: string;
  index: number;
  title: string;
  subtitle: string;
  startNodeId: string;
  goalNodeId: string;
  robotsRequired: number;
  briefCombat: string;
  briefUltimate: string;
  spawns: RobotSpawnDef[];
}

/** Empty — weird sky targets removed completely per player feedback. */
export const SKY_BEACON_TARGETS: SkyTargetSpawnDef[] = [];

/** Diverse, harder Danger Island Robot Army: 5 unique Sentinel archetypes + 2 Gate Enforcers + Shrine Warden Boss! */
export const DANGER_SECTOR_SPAWNS: RobotSpawnDef[] = [
  { id: 'bot-s1', name: 'West Gate Scout', x: -13.5, z: 10.5, hp: 5, role: 'sentinel', behavior: 'scout' },
  { id: 'bot-s2', name: 'East Arch Sniper', x: 15.5, z: 12.0, hp: 6, role: 'sentinel', behavior: 'sniper' },
  { id: 'bot-s3', name: 'Bridge Bulwark', x: 0, z: -2.0, hp: 8, role: 'sentinel', behavior: 'bulwark' },
  { id: 'bot-s4', name: 'Grove Flanker', x: -24.5, z: -21.0, hp: 6, role: 'sentinel', behavior: 'flanker' },
  { id: 'bot-s5', name: 'Ruin Mortar', x: 26.5, z: -19.0, hp: 7, role: 'sentinel', behavior: 'mortar' },
  { id: 'enf-west', name: 'West Coast Enforcer', x: -48.0, z: -4.0, hp: 10, isBoss: true, role: 'enforcer', behavior: 'enforcer' },
  { id: 'enf-east', name: 'East Bluff Enforcer', x: 46.0, z: -14.0, hp: 10, isBoss: true, role: 'enforcer', behavior: 'enforcer' },
  { id: 'boss-warden', name: 'Shrine Warden', x: 0, z: -32, hp: 18, isBoss: true, role: 'boss', behavior: 'warden' },
];

/** Ocean Archipelago ambush robots guarding the 3 sea crossings (central hazard route is fiercest!). */
export const ESCAPE_AMBUSH_SPAWNS: RobotSpawnDef[] = [
  { id: 'amb-west-isle', name: 'Atoll Scout', x: -76, z: -124, hp: 5, role: 'sentinel', behavior: 'scout' },
  { id: 'amb-west-mid', name: 'Dawnwind Sniper', x: -94, z: -186, hp: 6, role: 'sentinel', behavior: 'sniper' },
  { id: 'amb-east-isle', name: 'Reef Lookout', x: 70, z: -126, hp: 5, role: 'sentinel', behavior: 'flanker' },
  { id: 'amb-east-mid', name: 'Stormarch Mortar', x: 88, z: -188, hp: 6, role: 'sentinel', behavior: 'mortar' },
  // Central Storm-Wreck Causeway (Greedy's trap!) — heavy robot ambush!
  { id: 'amb-shoal1', name: 'Wreck Shoal Enforcer', x: 0, z: -136, hp: 10, isBoss: true, role: 'enforcer', behavior: 'enforcer' },
  { id: 'amb-shoal2', name: 'Briar Atoll Turret I', x: -5, z: -194, hp: 6, role: 'sentinel', behavior: 'bulwark' },
  { id: 'amb-shoal3', name: 'Briar Atoll Turret II', x: 5, z: -202, hp: 6, role: 'sentinel', behavior: 'mortar' },
];

/** Spinning Wind-Boost Rings along the SAFE Western & Eastern Ocean Skyways + Expanded Peace Island circuit! */
export const ESCAPE_BOOST_RINGS: BoostRingDef[] = [
  // Western Golden Skyway across the 172m Strait!
  { id: 'ring-w-land1', x: -56, z: -14, yaw: -0.2 },
  { id: 'ring-w-land2', x: -56, z: -60, yaw: 0.4 },
  { id: 'ring-w-sea1', x: -52, z: -100, yaw: 0.72 },
  { id: 'ring-w-sea2', x: -85, z: -155, yaw: 0.25 },
  { id: 'ring-w-sea3', x: -79, z: -212, yaw: -0.5 },
  { id: 'ring-w-sea4', x: -49, z: -253, yaw: -0.78 },
  // Eastern Sea-Arch Chain!
  { id: 'ring-e-land1', x: 68, z: -54, yaw: 0.25 },
  { id: 'ring-e-sea1', x: 49, z: -99, yaw: -0.68 },
  { id: 'ring-e-sea2', x: 79, z: -157, yaw: -0.28 },
  { id: 'ring-e-sea3', x: 73, z: -213, yaw: 0.52 },
  { id: 'ring-e-sea4', x: 46, z: -253, yaw: 0.72 },
  // Expanded Peace Sanctuary Island celebratory sky-loop (playable forever after victory!)
  { id: 'ring-p1', x: 0, z: -292, yaw: 0 },
  { id: 'ring-p2', x: -28, z: -322, yaw: Math.PI * 0.5 },
  { id: 'ring-p3', x: 28, z: -322, yaw: Math.PI * 0.5 },
  { id: 'ring-p4', x: -16, z: -362, yaw: -0.55 },
  { id: 'ring-p5', x: 16, z: -362, yaw: 0.55 },
];

export const EXPEDITIONS: ExpeditionDef[] = [
  {
    id: 'exp-mire',
    index: 0,
    title: 'I. Crossing the Mire',
    subtitle: 'Outer volcanic coast road vs. Sunken Mire hazard trap',
    startNodeId: 'crossroads',
    goalNodeId: 'tidewater_docks',
    robotsRequired: 5,
    briefCombat: 'Clear the five Sentinel robots across the volcanic crossroads.',
    briefUltimate: 'Choose your algorithm to reach Tidewater Docks.',
    spawns: DANGER_SECTOR_SPAWNS.slice(0, 5),
  },
  {
    id: 'exp-cliffs',
    index: 1,
    title: 'II. Relic of the Cliffs',
    subtitle: 'Western basalt highway vs. central hazard shortcut',
    startNodeId: 'tidewater_docks',
    goalNodeId: 'stormwatch_spire',
    robotsRequired: 5,
    briefCombat: 'Out-aim the fortified cliffside robots.',
    briefUltimate: 'Navigate across Danger Island to Stormwatch Spire.',
    spawns: DANGER_SECTOR_SPAWNS.slice(0, 5),
  },
  {
    id: 'exp-crown',
    index: 2,
    title: 'III. Abyssal Strait Crossing',
    subtitle: '3 real ocean island routes spanning 172m to Celestial Peace Island',
    startNodeId: 'crossroads',
    goalNodeId: 'peace_sanctuary',
    robotsRequired: 5,
    briefCombat: 'Destroy 5 Sentinels, 2 Gate Enforcers, and the Shrine Warden Boss.',
    briefUltimate: 'Compare Dijkstra, A*, and Greedy across the 8-island Abyssal Strait.',
    spawns: DANGER_SECTOR_SPAWNS,
  },
];

export const FREE_ROAM_DESTINATIONS: Array<{ nodeId: string; label: string }> = [
  { nodeId: 'peace_sanctuary', label: 'Peace Sanctuary (Far North)' },
  { nodeId: 'blossom_gardens', label: 'Blossom Gardens (Peace West)' },
  { nodeId: 'sky_observatory', label: 'Sky Observatory (Peace East)' },
  { nodeId: 'peace_harbor', label: 'Peace Harbor (North Shore)' },
  { nodeId: 'west_isle_2', label: 'Dawnwind Isle (West Ocean)' },
  { nodeId: 'east_isle_2', label: 'Stormarch Isle (East Ocean)' },
  { nodeId: 'crown_citadel', label: 'Crown Gate (Danger North)' },
  { nodeId: 'tidewater_docks', label: 'Tidewater Docks' },
  { nodeId: 'sunlit_ruins', label: 'Scorched Ruins' },
  { nodeId: 'shrine', label: 'Sunstone Shrine' },
  { nodeId: 'stormwatch_spire', label: 'Stormwatch Spire' },
  { nodeId: 'crossroads', label: 'Elder Crossroads' },
];
