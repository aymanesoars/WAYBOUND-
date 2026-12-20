import { useCallback, useEffect, useRef, useState } from 'react';
import { AlgorithmCompareModal } from './components/AlgorithmCompareModal';
import { GameShell } from './components/GameShell';
import { SettingsModal } from './components/SettingsModal';
import { WayboundEngine } from './game/engine/WayboundEngine';
import {
  createInitialGameState,
  getObjectiveCopy,
  PEACE_SANCTUARY_NODE_ID,
} from './game/gameState';
import { loadSettings, saveSettings, type GameSettings } from './game/settings';
import type {
  ComparisonBundle,
  HudSnapshot,
  PathfindingAlgorithmId,
  VictorySnapshot,
} from './game/types';

function makeInitialHud(autostart: boolean): HudSnapshot {
  const init = createInitialGameState();
  const obj = getObjectiveCopy(init);
  return {
    phase: autostart ? 'playing' : 'title',
    questStage: init.questStage,
    objectiveTitle: obj.title,
    objectiveDetail: obj.detail,
    activeGoalNodeId: PEACE_SANCTUARY_NODE_ID,
    activeGoalLabel: 'Peace Sanctuary',
    selectedAlgorithm: init.selectedAlgorithm,
    compareAllInWorld: false,
    ultimateUnlocked: false,
    ultimatePromptOpen: false,
    sectorTimeLeftSec: init.sectorTimeLeftSec,
    sectorTimeMaxSec: init.sectorTimeMaxSec,
    targetsHit: 0,
    targetsRequired: init.targetsRequired,
    robotsDefeated: 0,
    robotsRequired: init.robotsRequired,
    bossDefeated: false,
    shardsCollected: 0,
    shardsRequired: init.shardsRequired,
    totalShards: init.shards.length,
    aim: {
      isAiming: false,
      chargeRatio: 0,
      targetHover: 'none',
      hitmarkerKind: 'none',
      hitmarkerTimer: 0,
    },
    boostTimeLeftSec: 0,
    boostRingsHit: 0,
    waypointsHit: 0,
    distanceToPeaceMeters: 232,
    activeRouteStats: null,
    lastComparison: null,
    escapeSummary: null,
    health: init.health,
    maxHealth: init.maxHealth,
    energy: init.energy,
    maxEnergy: init.maxEnergy,
    score: 0,
    hazard: 'none',
    elapsedSeconds: 0,
    distanceTraveled: 0,
    muted: false,
    musicEnabled: true,
    regionName: 'Danger Sector',
    pointerLocked: false,
    interactPrompt: null,
    dialogue: null,
    toastMessage: null,
    hitFlash: 0,
    peaceBlend: 0,
    robotOverlays: [],
    minimapMarkers: [],
    minimapPaths: [],
  };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WayboundEngine | null>(null);
  const autostartRef = useRef(
    typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('autostart') === '1',
  );

  const [hud, setHud] = useState<HudSnapshot>(() => makeInitialHud(autostartRef.current));
  const [victory, setVictory] = useState<VictorySnapshot | null>(null);
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [customTrackName, setCustomTrackName] = useState<string | null>(null);
  const [compareState, setCompareState] = useState<{
    bundle: ComparisonBundle;
    context: 'expedition' | 'inspect';
  } | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const engine = new WayboundEngine(
      mount,
      {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onShowComparison: (bundle, context) => setCompareState({ bundle, context }),
        onVictory: (snap) => setVictory(snap),
      },
      autostartRef.current,
    );
    engineRef.current = engine;
    engine.applySettings(loadSettings());

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.applySettings(next);
  }, []);

  const handleLoadCustomMusic = useCallback((file: File) => {
    engineRef.current?.loadCustomMusicFile(file);
    setCustomTrackName(file.name.replace(/\.[^.]+$/, ''));
  }, []);

  const handleClearCustomMusic = useCallback(() => {
    engineRef.current?.clearCustomMusic();
    setCustomTrackName(null);
  }, []);

  const handleOpenSettings = useCallback(() => {
    setSettingsOpen(true);
    if (hud.phase === 'playing') {
      engineRef.current?.setPaused(true);
    }
  }, [hud.phase]);

  const handleCloseSettings = useCallback(() => {
    setSettingsOpen(false);
    if (hud.phase === 'paused' && !compareState) {
      engineRef.current?.setPaused(false);
    }
  }, [hud.phase, compareState]);

  const handleStart = useCallback(() => {
    setVictory(null);
    setCompareState(null);
    setSettingsOpen(false);
    engineRef.current?.startGame();
  }, []);

  const handleResume = useCallback(() => {
    setCompareState(null);
    setSettingsOpen(false);
    engineRef.current?.setPaused(false);
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.setPaused(true);
  }, []);

  const handleRestart = useCallback(() => {
    setVictory(null);
    setCompareState(null);
    setSettingsOpen(false);
    engineRef.current?.restartGame();
  }, []);

  const handleReturnTitle = useCallback(() => {
    setVictory(null);
    setCompareState(null);
    setSettingsOpen(false);
    engineRef.current?.returnToTitle();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleInteract = useCallback(() => {
    engineRef.current?.triggerInteract();
  }, []);

  const handleAdvanceDialogue = useCallback(() => {
    engineRef.current?.advanceDialogue();
  }, []);

  const handleKeepExploring = useCallback(() => {
    setCompareState(null);
    engineRef.current?.keepExploringAfterVictory();
  }, []);

  const handleSelectAlgorithm = useCallback((algo: PathfindingAlgorithmId) => {
    engineRef.current?.selectAlgorithm(algo);
    engineRef.current?.castWayfinder();
  }, []);

  const handleChooseUltimateAlgorithm = useCallback((algo: PathfindingAlgorithmId) => {
    engineRef.current?.chooseUltimateAlgorithm(algo);
  }, []);

  const handleDismissUltimatePrompt = useCallback(() => {
    engineRef.current?.dismissUltimatePrompt();
  }, []);

  const handleCastWayfinder = useCallback(() => {
    engineRef.current?.castWayfinder();
  }, []);

  const handleToggleCompareInWorld = useCallback(() => {
    engineRef.current?.setCompareAllInWorld(!hud.compareAllInWorld);
  }, [hud.compareAllInWorld]);

  const handleSetCompareInWorld = useCallback((enabled: boolean) => {
    engineRef.current?.setCompareAllInWorld(enabled);
  }, []);

  const handleOpenComparison = useCallback(() => {
    engineRef.current?.openComparisonReport();
  }, []);

  const handleCloseComparison = useCallback(() => {
    setCompareState(null);
    if (hud.phase === 'paused' && !settingsOpen) {
      engineRef.current?.setPaused(false);
    }
  }, [hud.phase, settingsOpen]);

  const handleChooseDestination = useCallback((nodeId: string) => {
    engineRef.current?.setFreeRoamDestination(nodeId);
  }, []);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#162326]">
      <div ref={mountRef} className="w-full h-full" />
      <GameShell
        hud={hud}
        victory={victory}
        compareOpen={Boolean(compareState)}
        settingsOpen={settingsOpen}
        onStart={handleStart}
        onResume={handleResume}
        onPause={handlePause}
        onRestart={handleRestart}
        onReturnTitle={handleReturnTitle}
        onToggleMute={handleToggleMute}
        onOpenSettings={handleOpenSettings}
        onInteract={handleInteract}
        onAdvanceDialogue={handleAdvanceDialogue}
        onKeepExploring={handleKeepExploring}
        onSelectAlgorithm={handleSelectAlgorithm}
        onChooseUltimateAlgorithm={handleChooseUltimateAlgorithm}
        onDismissUltimatePrompt={handleDismissUltimatePrompt}
        onCastWayfinder={handleCastWayfinder}
        onToggleCompareInWorld={handleToggleCompareInWorld}
        onOpenComparison={handleOpenComparison}
      />
      {compareState && (
        <AlgorithmCompareModal
          bundle={compareState.bundle}
          context={compareState.context}
          escapeSummary={hud.escapeSummary}
          compareAllInWorld={hud.compareAllInWorld}
          onClose={handleCloseComparison}
          onToggleCompareInWorld={handleSetCompareInWorld}
          onChooseDestination={handleChooseDestination}
          onSelectAlgorithm={(algo) => engineRef.current?.selectAlgorithm(algo)}
          onReplayBattle={handleRestart}
        />
      )}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          customTrackName={customTrackName}
          onChange={handleSettingsChange}
          onLoadCustomMusic={handleLoadCustomMusic}
          onClearCustomMusic={handleClearCustomMusic}
          onClose={handleCloseSettings}
        />
      )}
    </main>
  );
}
