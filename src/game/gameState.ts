import { LANDMARK_POSITIONS } from './world/terrain';
import type {
  CoreGameState,
  DialogueState,
  EscapeRunSummary,
  PathfindingAlgorithmId,
} from './types';

export const TARGETS_REQUIRED_TO_ESCAPE = 0;
export const ROBOTS_REQUIRED_TO_ESCAPE = 5;
export const ENFORCERS_REQUIRED_TO_ESCAPE = 2;
export const SHARDS_REQUIRED_TO_ESCAPE = 0;
export const SECTOR_TIME_MAX_SEC = 220; // 3:40 tactical pace for varied robot army
export const MAX_ENERGY = 100;
export const MAX_HEALTH = 6;
export const PEACE_SANCTUARY_NODE_ID = 'peace_sanctuary';

export function createInitialGameState(): CoreGameState {
  return {
    phase: 'title',
    questStage: 'missions',
    selectedAlgorithm: 'astar',
    ultimateUnlocked: false,
    targetsHit: 0,
    targetsRequired: ENFORCERS_REQUIRED_TO_ESCAPE,
    robotsDefeated: 0,
    robotsRequired: ROBOTS_REQUIRED_TO_ESCAPE,
    bossDefeated: false,
    shardsRequired: SHARDS_REQUIRED_TO_ESCAPE,
    sectorTimeLeftSec: SECTOR_TIME_MAX_SEC,
    sectorTimeMaxSec: SECTOR_TIME_MAX_SEC,
    health: MAX_HEALTH,
    maxHealth: MAX_HEALTH,
    energy: 0,
    maxEnergy: MAX_ENERGY,
    score: 0,
    shards: LANDMARK_POSITIONS.shards.map((s) => ({
      id: s.id,
      name: s.name,
      x: s.x,
      z: s.z,
      collected: false,
    })),
    escapeSummary: null,
    metElder: false,
    elapsedSeconds: 0,
    distanceTraveled: 0,
    victorySnapshot: null,
  };
}

export function getCollectedShardCount(state: CoreGameState): number {
  let count = 0;
  for (const s of state.shards) {
    if (s.collected) count++;
  }
  return count;
}

export function computeUltimateCharge(state: CoreGameState): number {
  if (state.ultimateUnlocked) return 100;
  const enforcerFrac = Math.min(1, state.targetsHit / Math.max(1, state.targetsRequired));
  const robotFrac = Math.min(1, state.robotsDefeated / Math.max(1, state.robotsRequired));
  const bossFrac = state.bossDefeated ? 1 : 0;
  return Math.round((robotFrac * 0.45 + enforcerFrac * 0.30 + bossFrac * 0.25) * 100);
}

export function checkMissionsComplete(state: CoreGameState): boolean {
  return (
    state.targetsHit >= state.targetsRequired &&
    state.robotsDefeated >= state.robotsRequired &&
    state.bossDefeated
  );
}

export function getObjectiveCopy(state: CoreGameState): { title: string; detail: string } {
  if (state.questStage === 'peace') {
    return {
      title: 'Peace Sanctuary Island',
      detail: 'You crossed the Grand Skybridge! Explore freely, compare routes, or replay the trials.',
    };
  }
  if (state.questStage === 'escape') {
    return {
      title: 'Cross to Peace Island',
      detail: `Ride ${getAlgorithmLabel(state.selectedAlgorithm)}'s wind rings, out-aim lookouts, and cross the Grand Skybridge!`,
    };
  }
  if (state.questStage === 'ultimate_ready') {
    return {
      title: 'Ultimate Unlocked!',
      detail: 'Choose Dijkstra, A*, or Greedy Best-First to ignite the escape route across the Skybridge.',
    };
  }
  const remEnforcers = Math.max(0, state.targetsRequired - state.targetsHit);
  const remBots = Math.max(0, state.robotsRequired - state.robotsDefeated);
  if (remEnforcers === 0 && remBots === 0 && !state.bossDefeated) {
    return {
      title: 'Defeat Shrine Warden',
      detail: 'The Shrine Warden Boss guards Sunstone Shrine — hold Right-Click to zoom and hit its gold eye!',
    };
  }
  return {
    title: 'Clear the Robot Army',
    detail: `Defeat ${remBots} Sentinel${remBots === 1 ? '' : 's'}, ${remEnforcers} Gate Enforcer${remEnforcers === 1 ? '' : 's'}, and the Shrine Warden to unlock the ocean escape.`,
  };
}

export function advanceAfterMeetingElder(state: CoreGameState): CoreGameState {
  return {
    ...state,
    metElder: true,
  };
}

export function recordTargetHit(state: CoreGameState): {
  next: CoreGameState;
  justUnlockedUltimate: boolean;
} {
  const draft: CoreGameState = {
    ...state,
    targetsHit: Math.min(state.targetsRequired, state.targetsHit + 1),
    score: state.score + 180,
  };
  const nowReady = !state.ultimateUnlocked && state.questStage === 'missions' && checkMissionsComplete(draft);
  return {
    justUnlockedUltimate: nowReady,
    next: {
      ...draft,
      ultimateUnlocked: draft.ultimateUnlocked || nowReady,
      questStage: nowReady ? 'ultimate_ready' : draft.questStage,
      energy: nowReady ? 100 : computeUltimateCharge(draft),
    },
  };
}

export function collectWayshard(state: CoreGameState, shardId: string): {
  next: CoreGameState;
  collectedShardName: string | null;
  justUnlockedUltimate: boolean;
} {
  let foundName: string | null = null;
  const nextShards = state.shards.map((shard) => {
    if (shard.id === shardId && !shard.collected) {
      foundName = shard.name;
      return { ...shard, collected: true };
    }
    return shard;
  });

  if (!foundName) {
    return { next: state, collectedShardName: null, justUnlockedUltimate: false };
  }

  const draft: CoreGameState = {
    ...state,
    shards: nextShards,
    health: Math.min(state.maxHealth, state.health + 1),
    score: state.score + 150,
  };
  const nowReady = !state.ultimateUnlocked && state.questStage === 'missions' && checkMissionsComplete(draft);
  return {
    collectedShardName: foundName,
    justUnlockedUltimate: nowReady,
    next: {
      ...draft,
      ultimateUnlocked: draft.ultimateUnlocked || nowReady,
      questStage: nowReady ? 'ultimate_ready' : draft.questStage,
      energy: nowReady ? 100 : computeUltimateCharge(draft),
    },
  };
}

export function recordRobotDefeated(state: CoreGameState, isBoss = false, critKill = false): {
  next: CoreGameState;
  justUnlockedUltimate: boolean;
} {
  const basePts = isBoss ? 500 : 140;
  const draft: CoreGameState = {
    ...state,
    robotsDefeated: isBoss ? state.robotsDefeated : state.robotsDefeated + 1,
    bossDefeated: state.bossDefeated || isBoss,
    health: Math.min(state.maxHealth, state.health + (isBoss ? 3 : 0)),
    score: state.score + basePts + (critKill ? 60 : 0),
  };
  const nowReady = !state.ultimateUnlocked && state.questStage === 'missions' && checkMissionsComplete(draft);

  return {
    justUnlockedUltimate: nowReady,
    next: {
      ...draft,
      ultimateUnlocked: draft.ultimateUnlocked || nowReady,
      questStage: nowReady ? 'ultimate_ready' : draft.questStage,
      energy: nowReady ? 100 : computeUltimateCharge(draft),
    },
  };
}

export function activateEscapeAlgorithm(
  state: CoreGameState,
  algo: PathfindingAlgorithmId,
): CoreGameState {
  return {
    ...state,
    selectedAlgorithm: algo,
    ultimateUnlocked: true,
    questStage: 'escape',
    energy: 100,
    health: state.maxHealth,
  };
}

export function completePeaceEscape(
  state: CoreGameState,
  summary: EscapeRunSummary,
): CoreGameState {
  const chosen = summary.comparison.results[summary.chosenAlgorithm];
  const bonus =
    (chosen.optimal ? 450 : 200) +
    summary.boostRingsHit * 75 +
    summary.waypointsHit * 50 +
    summary.ambushRobotsDefeated * 120;
  const finalScore = state.score + bonus;
  return {
    ...state,
    questStage: 'peace',
    health: state.maxHealth,
    score: finalScore,
    escapeSummary: summary,
    victorySnapshot: {
      elapsedSeconds: state.elapsedSeconds,
      shardsCollected: getCollectedShardCount(state),
      totalShards: state.shards.length,
      distanceTraveled: state.distanceTraveled,
      score: finalScore,
      totalRobotsDefeated: state.robotsDefeated + (state.bossDefeated ? 1 : 0) + summary.ambushRobotsDefeated,
      targetsHit: state.targetsHit,
      escapeSummary: summary,
    },
  };
}

export function getAlgorithmLabel(id: PathfindingAlgorithmId): string {
  if (id === 'dijkstra') return 'Dijkstra';
  if (id === 'astar') return 'A*';
  return 'Greedy';
}

export function getElderDialogue(state: CoreGameState): DialogueState {
  if (state.questStage === 'peace') {
    return {
      speaker: 'Elder Rowan',
      role: 'Keeper of Peace Island',
      lineIndex: 0,
      lines: [
        'Welcome to Peace Sanctuary Island! Your marksmanship unsealed the Grand Skybridge!',
        'Open the Comparison Report [C] anytime to inspect how each algorithm would have handled the escape.',
      ],
    };
  }
  if (state.questStage === 'escape') {
    return {
      speaker: 'Elder Rowan',
      role: 'Keeper of the Crossroads',
      lineIndex: 0,
      lines: [
        `Sprint through the spinning Wind-Boost Rings along the ${getAlgorithmLabel(state.selectedAlgorithm)} route!`,
        'Aim for the glowing gold eye cores on Skybridge lookouts to break through cleanly.',
      ],
    };
  }
  return {
    speaker: 'Elder Rowan',
    role: 'Keeper of the Crossroads',
    lineIndex: 0,
    lines: [
      'Celestial Peace Island lies 172m north across the open Abyssal Strait — choose your crossing wisely.',
      'Hold Right-Click to aim over your shoulder, and hold Fire to charge a Focused Starshot!',
      `Destroy ${state.robotsRequired} Sentinel Robots, ${state.targetsRequired} armored Gate Enforcers, and the Shrine Warden Boss to unseal all three ocean crossings.`,
    ],
  };
}

export function formatTime(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
