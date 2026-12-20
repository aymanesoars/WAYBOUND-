export type GamePhase = 'title' | 'playing' | 'paused' | 'victory';

export type PathfindingAlgorithmId = 'dijkstra' | 'astar' | 'greedy';

export type HazardType = 'none' | 'mire' | 'briar';

/**
 * Core player progression across two distinct far-apart islands:
 * - 'missions'        : Stormy Danger Island — balanced tactical trials:
 *                       hit 3 elevated Sky Beacon Targets (precision aiming),
 *                       clear 3 Sentinel duelists + the Shrine Warden Boss (weak-point crits),
 *                       and recover 3 Wayshards (exploration)!
 * - 'ultimate_ready'  : All trials done! Ultimate Wayfinder unlocks algorithm choice.
 * - 'escape'          : Thrilling escape across the island & Grand Skybridge with wind rings & ambushes!
 * - 'peace'           : Arrived at far-apart sunlit Peace Sanctuary Island — full sandbox & comparison.
 */
export type QuestStage =
  | 'missions'
  | 'ultimate_ready'
  | 'escape'
  | 'peace';

export type InteractTargetKind = 'npc' | 'shard' | 'bridge_seal' | 'expedition_beacon' | 'shrine' | 'lantern';

export interface InteractPrompt {
  kind: InteractTargetKind;
  label: string;
  keyLabel: string;
  screenX: number;
  screenY: number;
  visible: boolean;
}

export interface DialogueState {
  speaker: string;
  role: string;
  lines: string[];
  lineIndex: number;
}

export interface WayshardState {
  id: string;
  name: string;
  x: number;
  z: number;
  collected: boolean;
}

export interface MinimapPathLine {
  algorithm: PathfindingAlgorithmId;
  points: Array<{ x: number; z: number }>;
  active: boolean;
}

export interface MinimapMarker {
  id: string;
  kind: 'player' | 'npc' | 'shard' | 'shrine' | 'beacon' | 'landmark' | 'robot' | 'target';
  x: number;
  z: number;
  yaw?: number;
  active: boolean;
  label?: string;
}

export interface RobotHpOverlay {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  isBoss: boolean;
  screenX: number;
  screenY: number;
}

export interface AimState {
  isAiming: boolean;
  chargeRatio: number; // 0..1 focused shot charge
  targetHover: 'none' | 'body' | 'crit' | 'beacon';
  hitmarkerKind: 'none' | 'hit' | 'crit' | 'target';
  hitmarkerTimer: number;
}

export interface AlgorithmRunResult {
  algorithm: PathfindingAlgorithmId;
  nodeIds: string[];
  totalCost: number;
  distanceMeters: number;
  hazardCost: number;
  estimatedTravelSec: number;
  hazardDelaySec: number;
  exploredNodes: number;
  exploredOrder: string[];
  executionUs: number;
  optimal: boolean;
  costDeltaFromOptimal: number;
  costPercentOverOptimal: number;
}

export interface ComparisonBundle {
  startNodeId: string;
  startLabel: string;
  goalNodeId: string;
  goalLabel: string;
  expeditionId?: string;
  expeditionTitle?: string;
  results: Record<PathfindingAlgorithmId, AlgorithmRunResult>;
  optimalCost: number;
  fastestTravelSec: number;
  insight: string;
}

export interface EscapeRunSummary {
  chosenAlgorithm: PathfindingAlgorithmId;
  actualTravelSec: number;
  actualWalkedMeters: number;
  hazardHits: number;
  boostRingsHit: number;
  waypointsHit: number;
  ambushRobotsDefeated: number;
  comparison: ComparisonBundle;
}

export interface HudSnapshot {
  phase: GamePhase;
  questStage: QuestStage;
  objectiveTitle: string;
  objectiveDetail: string;
  activeGoalNodeId: string;
  activeGoalLabel: string;
  selectedAlgorithm: PathfindingAlgorithmId;
  compareAllInWorld: boolean;
  ultimateUnlocked: boolean;
  ultimatePromptOpen: boolean;
  sectorTimeLeftSec: number;
  sectorTimeMaxSec: number;
  targetsHit: number;
  targetsRequired: number;
  robotsDefeated: number;
  robotsRequired: number;
  bossDefeated: boolean;
  shardsCollected: number;
  shardsRequired: number;
  totalShards: number;
  aim: AimState;
  boostTimeLeftSec: number;
  boostRingsHit: number;
  waypointsHit: number;
  distanceToPeaceMeters: number;
  activeRouteStats: AlgorithmRunResult | null;
  lastComparison: ComparisonBundle | null;
  escapeSummary: EscapeRunSummary | null;
  health: number;
  maxHealth: number;
  energy: number;
  maxEnergy: number;
  score: number;
  hazard: HazardType;
  elapsedSeconds: number;
  distanceTraveled: number;
  muted: boolean;
  musicEnabled: boolean;
  regionName: string;
  pointerLocked: boolean;
  interactPrompt: InteractPrompt | null;
  dialogue: DialogueState | null;
  toastMessage: string | null;
  hitFlash: number;
  peaceBlend: number;
  robotOverlays: RobotHpOverlay[];
  minimapMarkers: MinimapMarker[];
  minimapPaths: MinimapPathLine[];
}

export interface VictorySnapshot {
  elapsedSeconds: number;
  shardsCollected: number;
  totalShards: number;
  distanceTraveled: number;
  score: number;
  totalRobotsDefeated: number;
  targetsHit: number;
  escapeSummary: EscapeRunSummary;
}

export interface CoreGameState {
  phase: GamePhase;
  questStage: QuestStage;
  selectedAlgorithm: PathfindingAlgorithmId;
  ultimateUnlocked: boolean;
  targetsHit: number;
  targetsRequired: number;
  robotsDefeated: number;
  robotsRequired: number;
  bossDefeated: boolean;
  shardsRequired: number;
  sectorTimeLeftSec: number;
  sectorTimeMaxSec: number;
  health: number;
  maxHealth: number;
  energy: number;
  maxEnergy: number;
  score: number;
  shards: WayshardState[];
  escapeSummary: EscapeRunSummary | null;
  metElder: boolean;
  elapsedSeconds: number;
  distanceTraveled: number;
  victorySnapshot: VictorySnapshot | null;
}
