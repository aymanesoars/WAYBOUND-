import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WayboundAudio } from '../audio';
import {
  PEACE_SANCTUARY_NODE_ID,
  SECTOR_TIME_MAX_SEC,
  activateEscapeAlgorithm,
  advanceAfterMeetingElder,
  collectWayshard,
  completePeaceEscape,
  createInitialGameState,
  getAlgorithmLabel,
  getCollectedShardCount,
  getElderDialogue,
  getObjectiveCopy,
  recordRobotDefeated,
  recordTargetHit,
} from '../gameState';
import { ALGORITHM_META, compareAllAlgorithms } from '../pathfinding/algorithms';
import {
  DANGER_SECTOR_SPAWNS,
  ESCAPE_AMBUSH_SPAWNS,
  SKY_BEACON_TARGETS,
} from '../missions';
import {
  buildBoostRings,
  buildGrandSkybridge,
  buildOceanGateBarriers,
  buildPeaceSanctuaryDecor,
  createWaypointCrystal,
  type BoostRingRig,
  type OceanGateBarrier,
  type PeaceWorldDecor,
  type WaypointCrystalRig,
} from './peaceWorld';
import { loadSettings, type GameSettings } from '../settings';
import type {
  AimState,
  AlgorithmRunResult,
  ComparisonBundle,
  CoreGameState,
  DialogueState,
  GamePhase,
  HazardType,
  HudSnapshot,
  InteractPrompt,
  InteractTargetKind,
  MinimapMarker,
  MinimapPathLine,
  PathfindingAlgorithmId,
  RobotHpOverlay,
  VictorySnapshot,
} from '../types';
import {
  BRIDGE_BOUNDS,
  HAZARD_ZONES,
  ISLAND_PLAYABLE_RADIUS,
  LANDMARK_POSITIONS,
  PEACE_ISLAND,
  TERRAIN_SEGMENTS,
  TERRAIN_SIZE,
  WATER_LEVEL,
  hazardTypeAt,
  isOnAnySeaIslet,
  isOnBridge,
  isOnSkybridge,
  regionNameAt,
  resolveWorldCollisions,
  roadFactorAt,
  streamCarveFactor,
  terrainHeightAt,
  terrainNormalAt,
  walkableHeightAt,
  type CircleCollider,
} from '../world/terrain';
import { buildWayboundWorldGraph, findNearestGraphNode, type WorldGraph } from '../world/worldGraph';
import {
  createAdventurerModel,
  createBriarArchModel,
  createBridgeModel,
  createCitadelModel,
  createDestinationBeacon,
  createDockModel,
  createLanternPostModel,
  createNpcModel,
  createRobotModel,
  createRuinArchModel,
  createShrineModel,
  createSignpostModel,
  createSkyBeaconTargetModel,
  createWatchtowerModel,
  createWayshardModel,
  type AdventurerRig,
  type NpcRig,
  type RobotRig,
  type ShrineRig,
  type SkyBeaconTargetRig,
  type WayshardRig,
} from './models';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';

export interface WayboundEngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onShowComparison: (bundle: ComparisonBundle, context: 'expedition' | 'inspect') => void;
  onVictory: (snapshot: VictorySnapshot) => void;
}

interface ActiveInteractable {
  kind: InteractTargetKind;
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
}

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
  px: number;
  py: number;
  pz: number;
  color: THREE.Color;
}

interface SearchWaveRing {
  mesh: THREE.Mesh;
  revealAt: number;
  revealed: boolean;
  baseScale: number;
}

interface ActiveRobot {
  id: string;
  name: string;
  rig: RobotRig;
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeZ: number;
  hp: number;
  maxHp: number;
  isBoss: boolean;
  role?: 'sentinel' | 'enforcer' | 'boss';
  behavior?: 'scout' | 'sniper' | 'bulwark' | 'flanker' | 'mortar' | 'enforcer' | 'warden';
  isAmbush?: boolean;
  fireCooldown: number;
  telegraphTimer: number;
  hitFlashTimer: number;
  strafeSign: number;
  strafeTimer: number;
  alive: boolean;
}

interface ActiveSkyTarget {
  id: string;
  name: string;
  rig: SkyBeaconTargetRig;
  x: number;
  y: number;
  z: number;
  elevation: number;
  hit: boolean;
}

interface ActiveProjectile {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  fromPlayer: boolean;
  damage: number;
  charged: boolean;
}

const STORM_FOG_COLOR = 0x443942;
const PEACE_FOG_COLOR = 0xb4e8f0;
const SUN_DIRECTION = new THREE.Vector3(0.55, 0.56, 0.62).normalize();
const MAX_BURST_PARTICLES = 120;
const AMBIENT_MOTE_COUNT = 150;

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class WayboundEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: WayboundEngineCallbacks;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly textures: ProceduralTextureSet;
  private readonly audio = new WayboundAudio();

  public readonly worldGraph: WorldGraph;

  private readonly colliders: CircleCollider[] = [];
  private readonly hero: AdventurerRig;
  private readonly elder: NpcRig;
  private readonly shrine: ShrineRig;
  private readonly watchtowerVane: THREE.Group;
  private readonly citadelRing: THREE.Mesh;
  private readonly citadelCrystal: THREE.Mesh;
  private readonly beacon: { group: THREE.Group; ring: THREE.Mesh; beam: THREE.Mesh };
  private readonly shardRigs = new Map<string, WayshardRig>();

  // 3D Pathfinding Visualization Layer (real tubes + animated explored-node wave!)
  private readonly pathGroup = new THREE.Group();
  private readonly waveGroup = new THREE.Group();
  private waveRings: SearchWaveRing[] = [];
  private waveElapsed = 0;

  // Escape Setpieces (3 sealed Ocean Gates, Peace Island living nature, Wind-Boost Rings, Waypoints)
  private readonly oceanGates: OceanGateBarrier[];
  private gateWarnCooldown = 0;
  private readonly peaceDecor: PeaceWorldDecor;
  private readonly lanternGroup = new THREE.Group();
  private floatingLanterns: Array<{ mesh: THREE.Group; vy: number; vx: number; vz: number; life: number; phase: number }> = [];
  private boostRingGroup!: THREE.Group;
  private boostRings: BoostRingRig[] = [];
  private readonly waypointGroup = new THREE.Group();
  private waypoints: WaypointCrystalRig[] = [];

  // Tactical marksmanship & Sky Beacon Target layer
  private readonly robotGroup = new THREE.Group();
  private readonly skyTargetGroup = new THREE.Group();
  private readonly projectileGroup = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private readonly aimNdc = new THREE.Vector2(0, 0);
  private robots: ActiveRobot[] = [];
  private skyTargets: ActiveSkyTarget[] = [];
  private projectiles: ActiveProjectile[] = [];
  private fireCooldown = 0;
  private fireAnimTimer = 0;
  private playerInvulnTimer = 0;
  private hitFlash = 0;
  private isAiming = false;
  private isChargingShot = false;
  private chargeTimeSec = 0;
  private aimTargetHover: AimState['targetHover'] = 'none';
  private hitmarkerKind: AimState['hitmarkerKind'] = 'none';
  private hitmarkerTimer = 0;
  private ultimatePromptOpen = false;
  private settings: GameSettings = loadSettings();
  private pointerDownX = 0;
  private pointerDownY = 0;

  private waterUniforms!: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uFogColor: { value: THREE.Color };
    uFogDensity: { value: number };
  };
  private skyUniforms!: { uSunDir: { value: THREE.Vector3 }; uTime: { value: number }; uPeace: { value: number } };
  private grassUniforms!: { uTime: { value: number } };
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private peaceBlend = 0;
  private targetPeaceBlend = 0;
  private readonly stormFogColor = new THREE.Color(STORM_FOG_COLOR);
  private readonly peaceFogColor = new THREE.Color(PEACE_FOG_COLOR);
  private readonly currentFogColor = new THREE.Color(STORM_FOG_COLOR);

  // Particle pools
  private readonly burstMesh: THREE.Points;
  private readonly burstPositions = new Float32Array(MAX_BURST_PARTICLES * 3);
  private readonly burstColors = new Float32Array(MAX_BURST_PARTICLES * 3);
  private readonly burstPool: ParticleSlot[] = [];
  private burstCursor = 0;

  private readonly moteMesh: THREE.Points;
  private readonly moteBase = new Float32Array(AMBIENT_MOTE_COUNT * 3);
  private readonly motePhase = new Float32Array(AMBIENT_MOTE_COUNT);

  // Simulation & expedition state
  private gameState: CoreGameState = createInitialGameState();
  private dialogue: DialogueState | null = null;
  private toastMessage: string | null = null;
  private toastTimer = 0;

  private activeGoalNodeId: string = PEACE_SANCTUARY_NODE_ID;
  private lastComparison: ComparisonBundle | null = null;
  private activeRouteStats: AlgorithmRunResult | null = null;
  private compareAllInWorld = false;
  private escapeStartNodeId = 'crossroads';
  private escapeWalkedMeters = 0;
  private escapeStartSeconds = 0;
  private escapeHazardHits = 0;
  private boostTimeLeftSec = 0;
  private boostRingsHit = 0;
  private waypointsHit = 0;
  private ambushRobotsDefeated = 0;
  private currentHazard: HazardType = 'none';
  private hazardWarnCooldown = 0;

  private playerX: number = LANDMARK_POSITIONS.spawn.x;
  private playerY: number = walkableHeightAt(LANDMARK_POSITIONS.spawn.x, LANDMARK_POSITIONS.spawn.z);
  private playerZ: number = LANDMARK_POSITIONS.spawn.z;
  private playerVx = 0;
  private playerVy = 0;
  private playerVz = 0;
  private playerFacingYaw = Math.PI;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private walkCyclePhase = 0;
  private lastStepSinSign = 1;
  private scaleX = 1;
  private scaleY = 1;

  // Camera
  private camYaw = Math.PI;
  private camPitch = 0.14;
  private camTargetPos = new THREE.Vector3();
  private camCurrentPos = new THREE.Vector3();
  private camLookTarget = new THREE.Vector3();
  private cameraInitialized = false;
  private camTrauma = 0;
  private pointerLocked = false;
  private draggingCamera = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Inputs & loop
  private readonly keysHeld = new Set<string>();
  private interactQueued = false;
  private frameId = 0;
  private disposed = false;
  private lastTimeMs = performance.now();
  private simTime = 0;
  private hudEmitAccum = 0;
  private resizeObserver: ResizeObserver;
  private viewportW = 1440;
  private viewportH = 900;

  private currentTarget: ActiveInteractable | null = null;
  private lastInteractPrompt: InteractPrompt | null = null;

  constructor(
    container: HTMLElement,
    callbacks: WayboundEngineCallbacks,
    autostart: boolean,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.worldGraph = buildWayboundWorldGraph();

    const rect = container.getBoundingClientRect();
    this.viewportW = Math.max(320, rect.width || window.innerWidth);
    this.viewportH = Math.max(240, rect.height || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.viewportW, this.viewportH);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'waybound-canvas');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(STORM_FOG_COLOR);
    this.scene.fog = new THREE.FogExp2(STORM_FOG_COLOR, 0.0050);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.24;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(56, this.viewportW / this.viewportH, 0.25, 860);
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    this.setupLighting();
    this.buildSkyDome();
    this.buildTerrain();
    this.buildWater();
    this.buildDistantMountains();
    this.buildWorldPropsAndLandmarks();
    this.buildVegetation();

    // Path visualization & tactical marksmanship groups
    this.scene.add(this.pathGroup);
    this.scene.add(this.waveGroup);
    this.scene.add(this.robotGroup);
    this.scene.add(this.skyTargetGroup);
    this.scene.add(this.projectileGroup);

    // Apply initial persistent audio settings
    this.audio.setMusicEnabled(this.settings.musicEnabled);
    this.audio.setMusicVolume(this.settings.musicVolume);
    this.audio.setSfxVolume(this.settings.sfxVolume);
    this.audio.setCustomIntroLoop(this.settings.customIntroOnly, this.settings.customIntroEndSec);

    // Destination beacon positioned at Expedition I goal
    this.beacon = createDestinationBeacon();
    this.scene.add(this.beacon.group);
    this.moveBeaconToNode(this.activeGoalNodeId);

    // Hero
    this.hero = createAdventurerModel(this.textures);
    this.hero.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.hero.root.rotation.y = this.playerFacingYaw;
    this.scene.add(this.hero.root);

    // Elder Rowan NPC
    this.elder = createNpcModel(this.textures);
    const elderY = walkableHeightAt(LANDMARK_POSITIONS.elder.x, LANDMARK_POSITIONS.elder.z);
    this.elder.root.position.set(LANDMARK_POSITIONS.elder.x, elderY, LANDMARK_POSITIONS.elder.z);
    this.elder.root.rotation.y = Math.atan2(
      LANDMARK_POSITIONS.spawn.x - LANDMARK_POSITIONS.elder.x,
      LANDMARK_POSITIONS.spawn.z - LANDMARK_POSITIONS.elder.z,
    );
    this.scene.add(this.elder.root);
    this.colliders.push({
      id: 'npc-elder',
      x: LANDMARK_POSITIONS.elder.x,
      z: LANDMARK_POSITIONS.elder.z,
      radius: 0.75,
    });

    // Sunstone Shrine
    this.shrine = createShrineModel(this.textures);
    this.shrine.root.position.set(
      LANDMARK_POSITIONS.shrine.x,
      terrainHeightAt(LANDMARK_POSITIONS.shrine.x, LANDMARK_POSITIONS.shrine.z),
      LANDMARK_POSITIONS.shrine.z,
    );
    this.scene.add(this.shrine.root);
    this.colliders.push({ id: 'shrine-altar', x: LANDMARK_POSITIONS.shrine.x, z: LANDMARK_POSITIONS.shrine.z, radius: 1.55 });
    for (let i = 0; i < 4; i++) {
      const ang = i * (Math.PI * 0.5);
      this.colliders.push({
        id: `shrine-pillar-${i}`,
        x: LANDMARK_POSITIONS.shrine.x + Math.cos(ang) * 4.4,
        z: LANDMARK_POSITIONS.shrine.z + Math.sin(ang) * 4.4,
        radius: 0.85,
      });
    }

    // Stormwatch Spire (west cliff watchtower)
    const wt = createWatchtowerModel(this.textures);
    const wtX = LANDMARK_POSITIONS.stormwatchSpire.x;
    const wtZ = LANDMARK_POSITIONS.stormwatchSpire.z;
    wt.group.position.set(wtX - 5.2, terrainHeightAt(wtX - 5.2, wtZ), wtZ);
    this.watchtowerVane = wt.vane;
    this.scene.add(wt.group);
    this.colliders.push({ id: 'stormwatch-tower', x: wtX - 5.2, z: wtZ, radius: 3.1 });

    // Tidewater Docks (east coastal pier & boat)
    const dock = createDockModel(this.textures);
    const dkX = LANDMARK_POSITIONS.tidewaterDocks.x + 2.5;
    const dkZ = LANDMARK_POSITIONS.tidewaterDocks.z;
    dock.position.set(dkX, WATER_LEVEL + 0.55, dkZ);
    this.scene.add(dock);

    // Peace Sanctuary Citadel (on the far-apart northern Peace Sanctuary Island!)
    const cit = createCitadelModel(this.textures);
    const px = LANDMARK_POSITIONS.peaceSanctuary.x;
    const pz = LANDMARK_POSITIONS.peaceSanctuary.z - 2.2;
    cit.group.position.set(px, terrainHeightAt(px, pz), pz);
    this.citadelRing = cit.beaconRing;
    this.citadelCrystal = cit.coreCrystal;
    this.scene.add(cit.group);
    for (const sx of [-5.2, 5.2]) {
      this.colliders.push({ id: `citadel-tower-${sx}`, x: px + sx, z: pz - 1.8, radius: 1.5 });
    }

    // All 15 walkable ocean bridges across the 172m Strait + expanded 74m Peace Sanctuary Island
    this.scene.add(buildGrandSkybridge(this.textures));
    this.peaceDecor = buildPeaceSanctuaryDecor(this.textures);
    this.scene.add(this.peaceDecor.group);
    this.scene.add(this.lanternGroup);

    // 3 unmistakable sealed Sea-Gate archways blocking West, Center, and East crossings until missions finish!
    this.oceanGates = buildOceanGateBarriers(this.textures);
    for (const g of this.oceanGates) {
      this.scene.add(g.group);
    }

    // Wind-Boost Rings along roads & the Grand Skybridge + Waypoint Crystal layer
    const ringsBuilt = buildBoostRings();
    this.boostRingGroup = ringsBuilt.group;
    this.boostRings = ringsBuilt.rigs;
    this.boostRingGroup.visible = false;
    this.scene.add(this.boostRingGroup);
    this.scene.add(this.waypointGroup);

    // Briar Ravine thorny hazard arches
    for (const [bx, bz, rot] of [
      [1.2, -47, 0.12],
      [2.5, -56, -0.15],
    ]) {
      const arch = createBriarArchModel();
      arch.position.set(bx, terrainHeightAt(bx, bz) - 0.15, bz);
      arch.rotation.y = rot;
      this.scene.add(arch);
    }

    // 4 Collectible Wayshards
    for (const def of LANDMARK_POSITIONS.shards) {
      const rig = createWayshardModel(this.textures);
      rig.root.position.set(def.x, walkableHeightAt(def.x, def.z), def.z);
      this.scene.add(rig.root);
      this.shardRigs.set(def.id, rig);
      this.colliders.push({ id: `pedestal-${def.id}`, x: def.x, z: def.z, radius: 0.78 });
    }

    // Burst particles
    const burstGeo = new THREE.BufferGeometry();
    burstGeo.setAttribute('position', new THREE.BufferAttribute(this.burstPositions, 3));
    burstGeo.setAttribute('color', new THREE.BufferAttribute(this.burstColors, 3));
    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      this.burstPool.push({
        active: false,
        life: 0,
        maxLife: 1,
        vx: 0,
        vy: 0,
        vz: 0,
        px: 0,
        py: -100,
        pz: 0,
        color: new THREE.Color(0xffe08a),
      });
      this.burstPositions[i * 3 + 1] = -100;
    }
    this.burstMesh = new THREE.Points(
      burstGeo,
      new THREE.PointsMaterial({
        size: 0.55,
        map: this.textures.particleGlow,
        transparent: true,
        depthWrite: false,
        vertexColors: true,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.burstMesh.frustumCulled = false;
    this.scene.add(this.burstMesh);

    // Ambient golden meadow motes
    const motePos = new Float32Array(AMBIENT_MOTE_COUNT * 3);
    const randM = mulberry32(9001);
    for (let i = 0; i < AMBIENT_MOTE_COUNT; i++) {
      const ang = randM() * Math.PI * 2;
      const rad = 5 + Math.sqrt(randM()) * 68;
      const mx = Math.cos(ang) * rad;
      const mz = Math.sin(ang) * rad - 8;
      const my = Math.max(WATER_LEVEL + 1.2, walkableHeightAt(mx, mz) + 0.9 + randM() * 4.5);
      this.moteBase[i * 3] = mx;
      this.moteBase[i * 3 + 1] = my;
      this.moteBase[i * 3 + 2] = mz;
      motePos[i * 3] = mx;
      motePos[i * 3 + 1] = my;
      motePos[i * 3 + 2] = mz;
      this.motePhase[i] = randM() * Math.PI * 2;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    this.moteMesh = new THREE.Points(
      moteGeo,
      new THREE.PointsMaterial({
        color: 0xff8b4a,
        size: 0.42,
        map: this.textures.particleGlow,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.scene.add(this.moteMesh);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Spawn Danger Sector tactical Sentinel duelists & elevated Sky Beacon Targets
    this.spawnExpeditionRobots(0);
    this.spawnSkyBeaconTargets();
    // Pre-compute comparison silently so Peace Arrival report is instant & accurate
    this.lastComparison = compareAllAlgorithms(this.worldGraph, 'crossroads', PEACE_SANCTUARY_NODE_ID, {
      expeditionId: 'escape-to-peace',
      expeditionTitle: 'Escape to Peace Sanctuary',
    });
    this.activeRouteStats = this.lastComparison.results[this.gameState.selectedAlgorithm];
    this.beacon.group.visible = false;

    if (autostart) {
      this.gameState.phase = 'playing';
      this.gameState.questStage = 'missions';
    }
    this.syncBodyDataset();
    this.updateCamera(0.016, true);
    this.emitHud();

    this.lastTimeMs = performance.now();
    this.tick();
  }

  private setupLighting(): void {
    this.hemiLight = new THREE.HemisphereLight(0x6f5866, 0x2b1f1c, 0.62);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xf28b59, 1.15);
    this.sunLight.position.copy(SUN_DIRECTION).multiplyScalar(95);
    if (!this.isSoftwareGl) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      const d = 78;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.near = 10;
      this.sunLight.shadow.camera.far = 220;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.04;
    }
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0xd6482b, 0.68);
    this.rimLight.position.set(-55, 32, -62);
    this.scene.add(this.rimLight);
  }

  private buildSkyDome(): void {
    this.skyUniforms = {
      uSunDir: { value: SUN_DIRECTION.clone() },
      uTime: { value: 0 },
      uPeace: { value: 0 },
    };
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.skyUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform float uTime;
        uniform float uPeace;
        varying vec3 vWorldDir;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y
          );
        }
        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);

          // Volcanic Storm-Forge Danger Island palette
          vec3 stormCol = mix(vec3(0.36, 0.23, 0.26), vec3(0.22, 0.16, 0.22), smoothstep(0.0, 0.3, h));
          stormCol = mix(stormCol, vec3(0.11, 0.08, 0.14), smoothstep(0.24, 0.85, h));
          float stormSun = max(dot(dir, normalize(uSunDir)), 0.0);
          stormCol += vec3(1.0, 0.44, 0.18) * pow(stormSun, 7.0) * 0.38;

          // Celestial Golden-Jade Peace Sanctuary palette
          vec3 peaceCol = mix(vec3(0.76, 0.94, 0.96), vec3(0.42, 0.78, 0.92), smoothstep(0.0, 0.28, h));
          peaceCol = mix(peaceCol, vec3(0.18, 0.52, 0.82), smoothstep(0.22, 0.85, h));
          peaceCol += vec3(1.0, 0.92, 0.72) * pow(stormSun, 10.0) * 0.44;
          peaceCol += vec3(1.0, 0.98, 0.88) * smoothstep(0.9965, 0.9992, stormSun) * 1.25;

          vec3 col = mix(stormCol, peaceCol, uPeace);

          if (dir.y > 0.03) {
            vec2 uv = dir.xz / (dir.y + 0.22) * 1.6 + vec2(uTime * mix(0.028, 0.011, uPeace), uTime * 0.004);
            float n = noise(uv) * 0.6 + noise(uv * 2.2 + 4.0) * 0.4;
            float cloud = smoothstep(mix(0.44, 0.58, uPeace), mix(0.72, 0.8, uPeace), n) * smoothstep(0.03, 0.2, dir.y) * smoothstep(0.9, 0.42, dir.y);
            vec3 cloudCol = mix(vec3(0.28, 0.21, 0.24), vec3(0.99, 0.97, 0.94), uPeace);
            col = mix(col, cloudCol, cloud * mix(0.72, 0.48, uPeace));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(780, 28, 18), skyMat));
  }

  private buildTerrain(): void {
    const geo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_SEGMENTS, TERRAIN_SEGMENTS);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    // Danger Island: Volcanic Storm-Forge / Obsidian Ashland
    const cVolcSand = new THREE.Color(0x6b5648);
    const cVolcWet = new THREE.Color(0x3a322d);
    const cVolcGrassA = new THREE.Color(0x2d322c);
    const cVolcGrassB = new THREE.Color(0x463930);
    const cVolcRoad = new THREE.Color(0x7c5442);
    const cBasalt = new THREE.Color(0x3e3b42);
    const cAshHigh = new THREE.Color(0x4d3f3c);
    const cMire = new THREE.Color(0x5c6822);
    const cBriar = new THREE.Color(0x7d291e);

    // Peace Sanctuary Island: Celestial Sky-Garden / Golden Dawn Haven
    const cPeaceSand = new THREE.Color(0xf2dda8);
    const cPeaceWet = new THREE.Color(0xb6c69e);
    const cPeaceGrassA = new THREE.Color(0x58ad52);
    const cPeaceGrassB = new THREE.Color(0x9be06b);
    const cPeaceRoad = new THREE.Color(0xf0e8ce);
    const cPeaceStone = new THREE.Color(0xd2cfc4);
    const cPeaceHigh = new THREE.Color(0x7cd179);
    const cSafeIsleGrass = new THREE.Color(0x4b8f6e);
    const cSafeIsleStone = new THREE.Color(0x9ca7a0);

    const tmpPeace = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = terrainHeightAt(x, z);
      pos.setY(i, y);

      const n = terrainNormalAt(x, z);
      const road = roadFactorAt(x, z);
      const carve = streamCarveFactor(x, z);
      const meadowMix = 0.5 + 0.5 * Math.sin(x * 0.08 + z * 0.065);
      const peaceMix = 1 - THREE.MathUtils.smoothstep(z, -264, -238);
      const islet = isOnAnySeaIslet(x, z, -3);
      const rockMask = Math.max(0, Math.min(1, (0.86 - n.ny) * 5.2));
      const hz = hazardTypeAt(x, z);

      // Compute Volcanic Danger color
      _color.copy(cVolcGrassA).lerp(cVolcGrassB, meadowMix * 0.78 + 0.12);
      if (y > 5.0) _color.lerp(cAshHigh, Math.min(0.55, (y - 5.0) * 0.08));
      _color.lerp(cBasalt, rockMask * 0.94);

      if (islet && islet.kind !== 'hazard_center') {
        _color.copy(cSafeIsleGrass).lerp(cSafeIsleStone, rockMask * 0.75);
      }

      if (hz === 'mire') _color.lerp(cMire, 0.85);
      if (hz === 'briar') _color.lerp(cBriar, 0.88);

      if (y < 0.75) {
        const shoreT = Math.max(0, Math.min(1, (0.75 - y) / 1.35));
        _color.lerp(cVolcSand, shoreT * (hz === 'mire' ? 0.35 : 0.92));
        if (y < 0.05) _color.lerp(cVolcWet, Math.min(1, (0.05 - y) * 0.75));
      }
      if (road > 0.01 && carve < 0.45) {
        _color.lerp(cVolcRoad, road * 0.9);
      }

      // Blend smoothly into Celestial Peace Sanctuary palette on the far-north Peace Island (z <= -250)
      if (peaceMix > 0.001) {
        tmpPeace.copy(cPeaceGrassA).lerp(cPeaceGrassB, meadowMix * 0.72 + 0.14);
        if (y > 5.0) tmpPeace.lerp(cPeaceHigh, Math.min(0.5, (y - 5.0) * 0.07));
        tmpPeace.lerp(cPeaceStone, rockMask * 0.88);
        if (y < 0.75) {
          const shoreT = Math.max(0, Math.min(1, (0.75 - y) / 1.35));
          tmpPeace.lerp(cPeaceSand, shoreT * 0.95);
          if (y < 0.05) tmpPeace.lerp(cPeaceWet, Math.min(1, (0.05 - y) * 0.7));
        }
        if (road > 0.01 && carve < 0.45) {
          tmpPeace.lerp(cPeaceRoad, road * 0.92);
        }
        _color.lerp(tmpPeace, peaceMix);
      }

      colors[i * 3] = _color.r;
      colors[i * 3 + 1] = _color.g;
      colors[i * 3 + 2] = _color.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: this.textures.terrainDetail,
      bumpMap: this.textures.terrainBump,
      bumpScale: 0.14,
      roughness: 0.93,
      metalness: 0.02,
    });
    const terrainMesh = new THREE.Mesh(geo, terrainMat);
    terrainMesh.receiveShadow = true;
    this.scene.add(terrainMesh);
  }

  private buildWater(): void {
    this.waterUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIRECTION.clone() },
      uFogColor: { value: new THREE.Color(STORM_FOG_COLOR) },
      uFogDensity: { value: 0.0052 },
    };
    const waterMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: this.waterUniforms,
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying float vWave;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float w = sin(wp.x * 0.22 + uTime * 1.45) * 0.06 + cos(wp.z * 0.28 + uTime * 1.15) * 0.05;
          wp.y += w;
          vWorldPos = wp.xyz;
          vWave = w;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        varying vec3 vWorldPos;
        varying float vWave;
        void main() {
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 N = normalize(vec3(
            sin(vWorldPos.x * 0.5 + uTime * 1.7) * 0.08, 1.0,
            cos(vWorldPos.z * 0.48 + uTime * 1.35) * 0.08
          ));
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
          float ripple = sin(vWorldPos.x * 1.2 + vWorldPos.z * 0.9 + uTime * 2.0) * 0.5 + 0.5;
          vec3 col = mix(vec3(0.11, 0.44, 0.54), vec3(0.24, 0.68, 0.72), 0.45 + ripple * 0.25 + vWave * 2.2);
          col = mix(col, vec3(0.72, 0.88, 0.92), fresnel * 0.65);
          vec3 H = normalize(normalize(uSunDir) + V);
          col += vec3(1.0, 0.95, 0.82) * pow(max(dot(N, H), 0.0), 64.0) * 0.72;
          float dist = length(cameraPosition - vWorldPos);
          col = mix(col, uFogColor, clamp(1.0 - exp(-pow(dist * uFogDensity, 2.0)), 0.0, 1.0));
          gl_FragColor = vec4(col, 0.82);
        }
      `,
    });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(1180, 1180, 48, 48), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, WATER_LEVEL, -148);
    this.scene.add(water);
  }

  private buildDistantMountains(): void {
    const rand = mulberry32(7733);
    const matPeak = new THREE.MeshStandardMaterial({ color: 0x6b8391, roughness: 0.96, flatShading: true });
    const peaks = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7), matPeak, 28);
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2 + (rand() - 0.5) * 0.2;
      const dist = 460 + rand() * 70;
      const h = 46 + rand() * 58;
      const r = 32 + rand() * 28;
      _dummy.position.set(Math.cos(ang) * dist, h * 0.42 - 7, -148 + Math.sin(ang) * dist);
      _dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      _dummy.scale.set(r, h, r * (0.75 + rand() * 0.4));
      _dummy.updateMatrix();
      peaks.setMatrixAt(i, _dummy.matrix);
      _color.setHSL(0.54 + (rand() - 0.5) * 0.04, 0.16, 0.46 + (rand() - 0.5) * 0.1);
      peaks.setColorAt(i, _color);
    }
    peaks.instanceMatrix.needsUpdate = true;
    if (peaks.instanceColor) peaks.instanceColor.needsUpdate = true;
    peaks.computeBoundingSphere();
    this.scene.add(peaks);
  }

  private buildWorldPropsAndLandmarks(): void {
    this.scene.add(createBridgeModel(this.textures));

    const sign = createSignpostModel(this.textures);
    sign.position.set(LANDMARK_POSITIONS.signpost.x, walkableHeightAt(LANDMARK_POSITIONS.signpost.x, LANDMARK_POSITIONS.signpost.z), LANDMARK_POSITIONS.signpost.z);
    this.scene.add(sign);
    this.colliders.push({ id: 'signpost', x: LANDMARK_POSITIONS.signpost.x, z: LANDMARK_POSITIONS.signpost.z, radius: 0.45 });

    // Eastern Sunlit Ruin Arch
    const ruinArch = createRuinArchModel(this.textures);
    const rx = LANDMARK_POSITIONS.ruins.x;
    const rz = LANDMARK_POSITIONS.ruins.z - 4.0;
    ruinArch.position.set(rx, terrainHeightAt(rx, rz) - 0.25, rz);
    ruinArch.rotation.y = -0.35;
    this.scene.add(ruinArch);
    for (const sx of [-3.2, 3.2]) {
      this.colliders.push({
        id: `ruin-pillar-${sx}`,
        x: rx + sx * Math.cos(-0.35),
        z: rz - sx * Math.sin(-0.35),
        radius: 0.95,
      });
    }

    // Trailside lantern posts guiding major paved routes
    const lanternSpots: Array<[number, number, number]> = [
      [3.9, 26.5, Math.PI],
      [-3.7, 5.2, 0],
      [3.7, -14.0, Math.PI],
      [-4.2, -26.5, 0.2],
      [18, 28, -0.3],
      [38, 23, -0.6],
      [-25.2, 16.5, 0.45],
      [-40, 10, 0.7],
      [27, -45, -0.4],
      [-25, -49, 0.5],
      [-12.5, -18.2, 0.8],
      [14.5, -17.5, -0.6],
    ];
    for (let i = 0; i < lanternSpots.length; i++) {
      const [lx, lz, rot] = lanternSpots[i];
      const post = createLanternPostModel(this.textures);
      post.position.set(lx, walkableHeightAt(lx, lz), lz);
      post.rotation.y = rot;
      this.scene.add(post);
      this.colliders.push({ id: `lantern-${i}`, x: lx, z: lz, radius: 0.3 });
    }

    // Standing monolith stones around Whispering Grove
    const matMono = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.stoneMap,
      bumpMap: this.textures.stoneBump,
      bumpScale: 0.06,
      roughness: 0.9,
    });
    const gx = LANDMARK_POSITIONS.pineGrove.x;
    const gz = LANDMARK_POSITIONS.pineGrove.z;
    for (let i = 0; i < 4; i++) {
      const ang = 0.7 + i * 1.45;
      const sx = gx + Math.cos(ang) * 4.4;
      const sz = gz + Math.sin(ang) * 4.4;
      const stone = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.8 + (i % 2) * 0.9, 0.75), matMono);
      stone.position.set(sx, terrainHeightAt(sx, sz) + 1.15, sz);
      stone.rotation.set((i % 2 === 0 ? 1 : -1) * 0.08, -ang, 0.04);
      stone.castShadow = true;
      stone.receiveShadow = true;
      this.scene.add(stone);
      this.colliders.push({ id: `grove-stone-${i}`, x: sx, z: sz, radius: 0.75 });
    }

    // Sunken Mire glowing amber-moss spore lanterns (subtle visual danger warning!)
    const sporeMat = new THREE.MeshBasicMaterial({ color: 0xb7da5c });
    const stalkMat = new THREE.MeshStandardMaterial({ color: 0x3f4c2c, roughness: 0.95 });
    const mireSpots = [
      [19, 8], [23, 5], [27, 2], [25, -1], [32, -3], [36, -5], [21, 2],
    ];
    for (const [mx, mz] of mireSpots) {
      const my = terrainHeightAt(mx, mz);
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 1.35, 5), stalkMat);
      stalk.position.set(mx, my + 0.6, mz);
      this.scene.add(stalk);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.28, 7, 5), sporeMat);
      cap.scale.set(1.2, 0.6, 1.2);
      cap.position.set(mx, my + 1.32, mz);
      this.scene.add(cap);
    }

    // Subtle ground warning rings marking hazard boundaries softly
    for (const hz of HAZARD_ZONES) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: hz.kind === 'mire' ? 0x9cb848 : 0xd96844,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(hz.radius - 0.35, hz.radius, 48), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(hz.x, terrainHeightAt(hz.x, hz.z) + 0.22, hz.z);
      this.scene.add(ring);
    }
  }

  private isClearForProp(x: number, z: number, minPad: number): boolean {
    if (Math.hypot(x, z) > ISLAND_PLAYABLE_RADIUS - 5) return false;
    const y = terrainHeightAt(x, z);
    if (y < WATER_LEVEL + 0.9) return false;
    if (roadFactorAt(x, z) > 0.25) return false;
    if (streamCarveFactor(x, z) > 0.28) return false;
    if (isOnBridge(x, z)) return false;
    if (hazardTypeAt(x, z) !== 'none') return false;
    if (Math.hypot(x - LANDMARK_POSITIONS.spawn.x, z - LANDMARK_POSITIONS.spawn.z) < 7.2 + minPad) return false;
    if (Math.hypot(x - LANDMARK_POSITIONS.elder.x, z - LANDMARK_POSITIONS.elder.z) < 4.5 + minPad) return false;
    if (Math.hypot(x - LANDMARK_POSITIONS.shrine.x, z - LANDMARK_POSITIONS.shrine.z) < 10.5 + minPad) return false;
    if (Math.hypot(x - LANDMARK_POSITIONS.crownCitadel.x, z - LANDMARK_POSITIONS.crownCitadel.z) < 13.0 + minPad) return false;
    if (Math.hypot(x - LANDMARK_POSITIONS.stormwatchSpire.x, z - LANDMARK_POSITIONS.stormwatchSpire.z) < 11.0 + minPad) return false;
    if (Math.hypot(x - LANDMARK_POSITIONS.tidewaterDocks.x, z - LANDMARK_POSITIONS.tidewaterDocks.z) < 9.5 + minPad) return false;
    // Preserve clean vista corridor between spawn and Sunstone Shrine
    if (Math.abs(x) < 6.8 && z < LANDMARK_POSITIONS.spawn.z && z > LANDMARK_POSITIONS.shrine.z) return false;
    for (const s of LANDMARK_POSITIONS.shards) {
      if (Math.hypot(x - s.x, z - s.z) < 4.5 + minPad) return false;
    }
    return true;
  }

  private buildVegetation(): void {
    const rand = mulberry32(4242);
    const oaks: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
    const pines: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
    const rocks: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];

    for (let i = 0; i < 900 && oaks.length < 56; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = 12 + Math.sqrt(rand()) * 68;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      if (x < -12 && z < -6) continue;
      if (!this.isClearForProp(x, z, 1.5)) continue;
      if (oaks.some((o) => Math.hypot(o.x - x, o.z - z) < 6.8)) continue;
      oaks.push({ x, y: terrainHeightAt(x, z), z, s: 0.88 + rand() * 0.45, r: rand() * Math.PI * 2 });
    }

    for (let i = 0; i < 1000 && pines.length < 76; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = 14 + Math.sqrt(rand()) * 70;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      if (!this.isClearForProp(x, z, 1.2)) continue;
      if (oaks.some((o) => Math.hypot(o.x - x, o.z - z) < 5.5)) continue;
      if (pines.some((p) => Math.hypot(p.x - x, p.z - z) < 5.5)) continue;
      pines.push({ x, y: terrainHeightAt(x, z), z, s: 0.9 + rand() * 0.52, r: rand() * Math.PI * 2 });
    }

    for (let i = 0; i < 550 && rocks.length < 56; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = 9 + Math.sqrt(rand()) * 74;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      const y = terrainHeightAt(x, z);
      if (y < WATER_LEVEL - 0.1 || roadFactorAt(x, z) > 0.35 || isOnBridge(x, z)) continue;
      if (Math.hypot(x - LANDMARK_POSITIONS.spawn.x, z - LANDMARK_POSITIONS.spawn.z) < 6.5) continue;
      if (Math.hypot(x - LANDMARK_POSITIONS.shrine.x, z - LANDMARK_POSITIONS.shrine.z) < 9.0) continue;
      if (Math.hypot(x - LANDMARK_POSITIONS.crownCitadel.x, z - LANDMARK_POSITIONS.crownCitadel.z) < 11.0) continue;
      if (LANDMARK_POSITIONS.shards.some((s) => Math.hypot(x - s.x, z - s.z) < 3.6)) continue;
      rocks.push({ x, y, z, s: 0.65 + rand() * 1.15, r: rand() * Math.PI * 2 });
    }

    const matBark = new THREE.MeshStandardMaterial({ color: 0x674931, roughness: 0.92 });
    const matOakLeaf = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, flatShading: true });
    const oakTrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.24, 0.44, 3.2, 7), matBark, oaks.length);
    const oakLeafGeo = new THREE.DodecahedronGeometry(1.55, 1);
    const oakCrownA = new THREE.InstancedMesh(oakLeafGeo, matOakLeaf, oaks.length);
    const oakCrownB = new THREE.InstancedMesh(oakLeafGeo, matOakLeaf, oaks.length);
    const oakCrownC = new THREE.InstancedMesh(oakLeafGeo, matOakLeaf, oaks.length);
    [oakTrunks, oakCrownA, oakCrownB, oakCrownC].forEach((m) => { m.castShadow = !this.isSoftwareGl; });
    oakCrownA.receiveShadow = true;

    oaks.forEach((o, i) => {
      _dummy.position.set(o.x, o.y + 1.45 * o.s, o.z);
      _dummy.rotation.set(0, o.r, 0);
      _dummy.scale.set(o.s, o.s, o.s);
      _dummy.updateMatrix();
      oakTrunks.setMatrixAt(i, _dummy.matrix);

      const tint = new THREE.Color().setHSL(0.27 + (rand() - 0.5) * 0.055, 0.52, 0.27 + (rand() - 0.5) * 0.06);
      _dummy.position.set(o.x, o.y + 3.6 * o.s, o.z);
      _dummy.scale.set(1.18 * o.s, 0.85 * o.s, 1.1 * o.s);
      _dummy.updateMatrix();
      oakCrownA.setMatrixAt(i, _dummy.matrix);
      oakCrownA.setColorAt(i, tint);

      _dummy.position.set(o.x + Math.cos(o.r) * 0.9 * o.s, o.y + 3.25 * o.s, o.z + Math.sin(o.r) * 0.9 * o.s);
      _dummy.scale.set(0.84 * o.s, 0.72 * o.s, 0.86 * o.s);
      _dummy.updateMatrix();
      oakCrownB.setMatrixAt(i, _dummy.matrix);
      oakCrownB.setColorAt(i, tint.clone().offsetHSL(0.015, 0.04, 0.06));

      _dummy.position.set(o.x - Math.cos(o.r) * 0.82 * o.s, o.y + 4.35 * o.s, o.z - Math.sin(o.r) * 0.68 * o.s);
      _dummy.scale.set(0.76 * o.s, 0.72 * o.s, 0.76 * o.s);
      _dummy.updateMatrix();
      oakCrownC.setMatrixAt(i, _dummy.matrix);
      oakCrownC.setColorAt(i, tint.clone().offsetHSL(-0.015, 0.02, -0.04));

      this.colliders.push({ id: `oak-${i}`, x: o.x, z: o.z, radius: 0.62 * o.s });
    });

    [oakTrunks, oakCrownA, oakCrownB, oakCrownC].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
      this.scene.add(m);
    });

    const matPine = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, flatShading: true });
    const pineTrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.34, 2.8, 6), matBark, pines.length);
    const pineConeGeo = new THREE.ConeGeometry(1.75, 3.0, 7);
    const pineT1 = new THREE.InstancedMesh(pineConeGeo, matPine, pines.length);
    const pineT2 = new THREE.InstancedMesh(pineConeGeo, matPine, pines.length);
    const pineT3 = new THREE.InstancedMesh(pineConeGeo, matPine, pines.length);
    [pineTrunks, pineT1, pineT2, pineT3].forEach((m) => { m.castShadow = !this.isSoftwareGl; });

    pines.forEach((p, i) => {
      _dummy.position.set(p.x, p.y + 1.25 * p.s, p.z);
      _dummy.rotation.set(0, p.r, 0);
      _dummy.scale.set(p.s, p.s, p.s);
      _dummy.updateMatrix();
      pineTrunks.setMatrixAt(i, _dummy.matrix);

      const tint = new THREE.Color().setHSL(0.36 + (rand() - 0.5) * 0.04, 0.44, 0.17 + (rand() - 0.5) * 0.05);
      _dummy.position.set(p.x, p.y + 3.0 * p.s, p.z);
      _dummy.scale.set(1.12 * p.s, 1.0 * p.s, 1.12 * p.s);
      _dummy.updateMatrix();
      pineT1.setMatrixAt(i, _dummy.matrix);
      pineT1.setColorAt(i, tint);

      _dummy.position.set(p.x, p.y + 4.7 * p.s, p.z);
      _dummy.scale.set(0.86 * p.s, 0.96 * p.s, 0.86 * p.s);
      _dummy.updateMatrix();
      pineT2.setMatrixAt(i, _dummy.matrix);
      pineT2.setColorAt(i, tint.clone().offsetHSL(0.01, 0.03, 0.04));

      _dummy.position.set(p.x, p.y + 6.2 * p.s, p.z);
      _dummy.scale.set(0.6 * p.s, 0.9 * p.s, 0.6 * p.s);
      _dummy.updateMatrix();
      pineT3.setMatrixAt(i, _dummy.matrix);
      pineT3.setColorAt(i, tint.clone().offsetHSL(0.015, 0.03, 0.08));

      this.colliders.push({ id: `pine-${i}`, x: p.x, z: p.z, radius: 0.5 * p.s });
    });

    [pineTrunks, pineT1, pineT2, pineT3].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
      this.scene.add(m);
    });

    const rockGeo = new THREE.IcosahedronGeometry(1.0, 1);
    const rp = rockGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const vx = rp.getX(i), vy = rp.getY(i), vz = rp.getZ(i);
      const warp = 0.85 + 0.22 * Math.sin(vx * 3.1 + vz * 2.4) * Math.cos(vy * 2.7);
      rp.setXYZ(i, vx * warp, vy * warp * 0.68, vz * warp);
    }
    rockGeo.computeVertexNormals();
    const rockMesh = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.91, flatShading: true }), rocks.length);
    rockMesh.castShadow = !this.isSoftwareGl;
    rockMesh.receiveShadow = true;
    rocks.forEach((rk, i) => {
      _dummy.position.set(rk.x, rk.y + 0.26 * rk.s, rk.z);
      _dummy.rotation.set(rand() * 0.4, rk.r, rand() * 0.4);
      _dummy.scale.set(rk.s * (0.9 + rand() * 0.35), rk.s * (0.75 + rand() * 0.3), rk.s * (0.9 + rand() * 0.3));
      _dummy.updateMatrix();
      rockMesh.setMatrixAt(i, _dummy.matrix);
      _color.setHSL(0.12 + (rand() - 0.5) * 0.06, 0.12, 0.34 + (rand() - 0.5) * 0.09);
      rockMesh.setColorAt(i, _color);
      if (rk.s > 0.9) this.colliders.push({ id: `rock-${i}`, x: rk.x, z: rk.z, radius: 0.78 * rk.s });
    });
    rockMesh.instanceMatrix.needsUpdate = true;
    if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
    rockMesh.computeBoundingSphere();
    this.scene.add(rockMesh);

    // Multi-blade grass tufts gently swaying in breeze
    this.grassUniforms = { uTime: { value: 0 } };
    const tuftGeo = new THREE.BufferGeometry();
    const bladeVerts: number[] = [];
    const bladeCols: number[] = [];
    const addBlade = (angle: number, tilt: number, width: number, height: number, ox: number, oz: number) => {
      const cx = Math.cos(angle), cz = Math.sin(angle);
      const px = -cz * width * 0.5, pz = cx * width * 0.5;
      const mx = ox + cx * tilt * 0.42, mz = oz + cz * tilt * 0.42;
      const tx = ox + cx * tilt, tz = oz + cz * tilt;
      const my = height * 0.55;
      bladeVerts.push(
        ox - px, 0, oz - pz, ox + px, 0, oz + pz, mx + px * 0.55, my, mz + pz * 0.55,
        ox - px, 0, oz - pz, mx + px * 0.55, my, mz + pz * 0.55, mx - px * 0.55, my, mz - pz * 0.55,
        mx - px * 0.55, my, mz - pz * 0.55, mx + px * 0.55, my, mz + pz * 0.55, tx, height, tz,
      );
      const bc = [0.42, 0.54, 0.34], mc = [0.78, 0.92, 0.65], tc = [1.0, 1.0, 0.82];
      bladeCols.push(...bc, ...bc, ...mc, ...bc, ...mc, ...mc, ...mc, ...mc, ...tc);
    };
    addBlade(0.0, 0.24, 0.14, 0.56, -0.05, 0.02);
    addBlade(2.1, 0.28, 0.13, 0.48, 0.06, -0.04);
    addBlade(4.2, 0.22, 0.12, 0.52, -0.02, -0.05);
    tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(bladeVerts, 3));
    tuftGeo.setAttribute('color', new THREE.Float32BufferAttribute(bladeCols, 3));
    tuftGeo.computeVertexNormals();

    const tuftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    tuftMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.grassUniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float hFactor = max(0.0, position.y);
           #ifdef USE_INSTANCING
             vec3 instPos = instanceMatrix[3].xyz;
             float sway = sin(uTime * 2.1 + instPos.x * 0.35 + instPos.z * 0.28) * 0.2 * hFactor;
             transformed.x += sway; transformed.z += sway * 0.5;
           #endif`,
        );
    };

    const grassCount = 520;
    const grassMesh = new THREE.InstancedMesh(tuftGeo, tuftMat, grassCount);
    let gPlaced = 0;
    for (let i = 0; i < 2000 && gPlaced < grassCount; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = 2 + Math.sqrt(rand()) * 72;
      const gx = Math.cos(ang) * rad;
      const gz = Math.sin(ang) * rad;
      const gy = terrainHeightAt(gx, gz);
      if (gy < WATER_LEVEL + 0.6 || roadFactorAt(gx, gz) > 0.3 || streamCarveFactor(gx, gz) > 0.38 || isOnBridge(gx, gz)) continue;
      if (hazardTypeAt(gx, gz) === 'briar') continue;
      const s = 0.78 + rand() * 0.75;
      _dummy.position.set(gx, gy - 0.03, gz);
      _dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      _dummy.scale.set(s * 1.15, s, s * 1.15);
      _dummy.updateMatrix();
      grassMesh.setMatrixAt(gPlaced, _dummy.matrix);
      const isMire = hazardTypeAt(gx, gz) === 'mire';
      _color.setHSL(isMire ? 0.19 : 0.26 + (rand() - 0.5) * 0.05, isMire ? 0.42 : 0.52, isMire ? 0.24 : 0.31 + (rand() - 0.5) * 0.08);
      grassMesh.setColorAt(gPlaced, _color);
      gPlaced++;
    }
    grassMesh.count = gPlaced;
    grassMesh.instanceMatrix.needsUpdate = true;
    if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
    grassMesh.computeBoundingSphere();
    this.scene.add(grassMesh);

    // Wildflowers
    const flowerMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.14, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 }), 120);
    const fPal = [0xfff4bc, 0xf7d26a, 0xa8d8ff, 0xf2b5c4];
    let fPlaced = 0;
    for (let i = 0; i < 600 && fPlaced < 120; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = 3 + Math.sqrt(rand()) * 66;
      const fx = Math.cos(ang) * rad;
      const fz = Math.sin(ang) * rad;
      const fy = terrainHeightAt(fx, fz);
      if (fy < WATER_LEVEL + 0.7 || roadFactorAt(fx, fz) > 0.35 || hazardTypeAt(fx, fz) !== 'none' || isOnBridge(fx, fz)) continue;
      const s = 0.75 + rand() * 0.55;
      _dummy.position.set(fx, fy + 0.32 * s, fz);
      _dummy.rotation.set(0, rand() * Math.PI, 0);
      _dummy.scale.set(s, s * 0.8, s);
      _dummy.updateMatrix();
      flowerMesh.setMatrixAt(fPlaced, _dummy.matrix);
      _color.setHex(fPal[Math.floor(rand() * fPal.length)]);
      flowerMesh.setColorAt(fPlaced, _color);
      fPlaced++;
    }
    flowerMesh.count = fPlaced;
    flowerMesh.instanceMatrix.needsUpdate = true;
    if (flowerMesh.instanceColor) flowerMesh.instanceColor.needsUpdate = true;
    flowerMesh.computeBoundingSphere();
    this.scene.add(flowerMesh);
  }

  // ---- Real 3D Path Ribbons & Animated Explored-Node Search Wave ----

  private clearGroup(grp: THREE.Group): void {
    while (grp.children.length > 0) {
      const child = grp.children[0];
      grp.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => m.dispose());
      }
    }
  }

  private moveBeaconToNode(nodeId: string): void {
    const node = this.worldGraph.nodes.get(nodeId);
    if (!node) return;
    this.beacon.group.position.set(node.x, node.y, node.z);
  }

  private buildRibbonForResult(result: AlgorithmRunResult, yOffset: number, radius: number, opacity: number): void {
    if (result.nodeIds.length < 2) return;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < result.nodeIds.length - 1; i++) {
      const a = this.worldGraph.nodes.get(result.nodeIds[i]);
      const b = this.worldGraph.nodes.get(result.nodeIds[i + 1]);
      if (!a || !b) continue;
      const steps = 10;
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        pts.push(new THREE.Vector3(x, walkableHeightAt(x, z) + yOffset, z));
      }
    }
    const last = this.worldGraph.nodes.get(result.nodeIds[result.nodeIds.length - 1]);
    if (last) pts.push(new THREE.Vector3(last.x, last.y + yOffset, last.z));
    if (pts.length < 2) return;

    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, Math.max(24, pts.length * 2), radius, 6, false);
    const color = ALGORITHM_META[result.algorithm].colorInt;
    const tubeMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    this.pathGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

    // Glowing node waypoint jewels along path
    const nodeGeo = new THREE.OctahedronGeometry(radius * 2.15, 0);
    const nodeMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: Math.min(1, opacity + 0.15) });
    for (const nid of result.nodeIds) {
      const nd = this.worldGraph.nodes.get(nid);
      if (!nd) continue;
      const gem = new THREE.Mesh(nodeGeo, nodeMat);
      gem.position.set(nd.x, nd.y + yOffset + 0.25, nd.z);
      this.pathGroup.add(gem);
    }
  }

  private renderPathVisuals(withWave: boolean): void {
    this.clearGroup(this.pathGroup);
    if (!this.lastComparison) return;

    if (this.compareAllInWorld) {
      this.buildRibbonForResult(this.lastComparison.results.dijkstra, 0.92, 0.26, 0.78);
      this.buildRibbonForResult(this.lastComparison.results.astar, 1.38, 0.26, 0.88);
      this.buildRibbonForResult(this.lastComparison.results.greedy, 0.52, 0.24, 0.84);
    } else if (this.activeRouteStats) {
      this.buildRibbonForResult(this.activeRouteStats, 0.92, 0.3, 0.9);
    }

    if (withWave && this.activeRouteStats) {
      this.clearGroup(this.waveGroup);
      this.waveRings = [];
      this.waveElapsed = 0;
      const color = ALGORITHM_META[this.activeRouteStats.algorithm].colorInt;
      const ringGeo = new THREE.RingGeometry(1.1, 1.7, 24);
      ringGeo.rotateX(-Math.PI / 2);

      this.activeRouteStats.exploredOrder.forEach((nid, idx) => {
        const nd = this.worldGraph.nodes.get(nid);
        if (!nd) return;
        const mat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(ringGeo.clone(), mat);
        mesh.position.set(nd.x, nd.y + 0.25, nd.z);
        this.waveGroup.add(mesh);
        this.waveRings.push({
          mesh,
          revealAt: idx * 0.14,
          revealed: false,
          baseScale: 1.0,
        });
      });
    }
  }

  private computeAndRenderPath(
    algo: PathfindingAlgorithmId,
    startNodeId: string,
    goalNodeId: string,
    withWave: boolean,
  ): ComparisonBundle {
    const bundle = compareAllAlgorithms(this.worldGraph, startNodeId, goalNodeId, {
      expeditionId: 'escape-to-peace',
      expeditionTitle: 'Escape to Peace Sanctuary',
    });
    this.lastComparison = bundle;
    this.activeRouteStats = bundle.results[algo];
    this.renderPathVisuals(withWave);
    return bundle;
  }

  // ---- Particles ----

  private spawnBurst(x: number, y: number, z: number, count: number, colorHex: number, speed = 3.2): void {
    for (let i = 0; i < count; i++) {
      const slot = this.burstPool[this.burstCursor];
      this.burstCursor = (this.burstCursor + 1) % MAX_BURST_PARTICLES;
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.85) * speed;
      slot.active = true;
      slot.life = 0;
      slot.maxLife = 0.42 + Math.random() * 0.45;
      slot.px = x; slot.py = y; slot.pz = z;
      slot.vx = Math.cos(ang) * spd;
      slot.vy = 1.6 + Math.random() * 2.8;
      slot.vz = Math.sin(ang) * spd;
      slot.color.setHex(colorHex);
    }
  }

  private showToast(msg: string, duration = 3.0): void {
    this.toastMessage = msg;
    this.toastTimer = duration;
    this.emitHud();
  }

  // ---- Public API called by React UI ----

  public startGame(): void {
    this.audio.unlock();
    this.audio.setPaused(false);
    this.keysHeld.clear();
    this.interactQueued = false;
    this.dialogue = null;
    this.gameState.phase = 'playing';
    this.syncBodyDataset();
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    if (this.gameState.phase !== 'playing' && this.gameState.phase !== 'paused') return;
    this.gameState.phase = paused ? 'paused' : 'playing';
    this.audio.setPaused(paused);
    this.keysHeld.clear();
    this.draggingCamera = false;
    if (paused) document.exitPointerLock?.();
    this.syncBodyDataset();
    this.emitHud();
  }

  public togglePause(): void {
    if (this.gameState.phase === 'playing') this.setPaused(true);
    else if (this.gameState.phase === 'paused') this.setPaused(false);
  }

  public returnToTitle(): void {
    document.exitPointerLock?.();
    this.resetWorldState('title');
  }

  public restartGame(): void {
    document.exitPointerLock?.();
    this.audio.unlock();
    this.audio.setPaused(false);
    this.resetWorldState('playing');
  }

  public keepExploringAfterVictory(): void {
    this.gameState.phase = 'playing';
    this.syncBodyDataset();
    this.emitHud();
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitHud();
  }

  public applySettings(next: GameSettings): void {
    this.settings = {
      ...next,
      bindings: { ...next.bindings },
    };
    this.audio.setMusicEnabled(this.settings.musicEnabled);
    this.audio.setMusicVolume(this.settings.musicVolume);
    this.audio.setSfxVolume(this.settings.sfxVolume);
    this.audio.setCustomIntroLoop(this.settings.customIntroOnly, this.settings.customIntroEndSec);
    this.emitHud();
  }

  public loadCustomMusicFile(file: File): void {
    this.audio.setCustomIntroLoop(this.settings.customIntroOnly, this.settings.customIntroEndSec);
    this.audio.loadCustomMusicFile(file);
    this.showToast(`Now playing: ${file.name.replace(/\.[^.]+$/, '')}`, 3.5);
    this.emitHud();
  }

  public clearCustomMusic(): void {
    this.audio.clearCustomMusic();
    this.showToast('Switched back to Overcast Skin (Intro) soundtrack', 3.0);
    this.emitHud();
  }

  public getCustomTrackName(): string | null {
    return this.audio.getCustomTrackName();
  }

  public dismissUltimatePrompt(): void {
    this.ultimatePromptOpen = false;
    this.emitHud();
  }

  public chooseUltimateAlgorithm(algo: PathfindingAlgorithmId): void {
    this.audio.unlock();
    this.ultimatePromptOpen = false;
    this.gameState = activateEscapeAlgorithm(this.gameState, algo);
    const startNode = findNearestGraphNode(this.worldGraph, this.playerX, this.playerZ);
    const peaceAlready = startNode && startNode.id.startsWith('peace_');
    this.escapeStartNodeId =
      startNode && !peaceAlready ? startNode.id : 'crossroads';
    this.escapeStartSeconds = this.gameState.elapsedSeconds;
    this.escapeWalkedMeters = 0;
    this.escapeHazardHits = 0;
    this.boostTimeLeftSec = 0;
    this.boostRingsHit = 0;
    this.waypointsHit = 0;
    this.ambushRobotsDefeated = 0;
    this.activeGoalNodeId = PEACE_SANCTUARY_NODE_ID;
    this.moveBeaconToNode(PEACE_SANCTUARY_NODE_ID);
    this.beacon.group.visible = true;
    for (const g of this.oceanGates) {
      g.curtain.visible = false;
      g.lockCrystal.visible = false;
      this.spawnBurst(g.x, g.y + 3.4, g.z, 22, 0x62f7e0, 5.2);
      this.spawnBurst(g.x, g.y + 3.4, g.z, 12, 0xffdf7a, 4.4);
    }
    this.boostRingGroup.visible = true;
    for (const r of this.boostRings) {
      r.cooldown = 0;
      r.group.visible = true;
    }
    this.targetPeaceBlend = 0.32;
    this.castWayfinder(PEACE_SANCTUARY_NODE_ID);
    this.spawnEscapeAmbushRobots();
    this.spawnWaypointsForActiveRoute();
    this.showToast(
      `All 3 ocean crossings unsealed! Ride Wind-Boost Rings across the islets to Peace Island!`,
      4.5,
    );
  }

  public selectAlgorithm(algo: PathfindingAlgorithmId): void {
    this.audio.unlock();
    if (this.gameState.questStage !== 'peace' && this.gameState.questStage !== 'escape' && this.gameState.questStage !== 'ultimate_ready') {
      this.showToast('Clear 5 Sentinels, 2 Gate Enforcers, and the Shrine Warden to unlock your Ultimate!', 2.8);
      this.emitHud();
      return;
    }
    this.gameState.selectedAlgorithm = algo;
    if (this.lastComparison && this.gameState.ultimateUnlocked) {
      this.activeRouteStats = this.lastComparison.results[algo];
      this.renderPathVisuals(false);
    }
    this.emitHud();
  }

  public castWayfinder(goalOverrideId?: string): void {
    this.audio.unlock();
    if (!this.gameState.ultimateUnlocked && this.gameState.questStage !== 'peace') {
      this.showToast('Defeat 5 Sentinels, 2 Gate Enforcers, and the Shrine Warden Boss to unlock your Ultimate!', 3.2);
      this.emitHud();
      return;
    }
    if (goalOverrideId && this.worldGraph.nodes.has(goalOverrideId)) {
      this.activeGoalNodeId = goalOverrideId;
      this.moveBeaconToNode(goalOverrideId);
    }
    this.beacon.group.visible = true;
    const startId = this.gameState.questStage === 'escape'
      ? this.escapeStartNodeId
      : (findNearestGraphNode(this.worldGraph, this.playerX, this.playerZ)?.id ?? 'crossroads');

    const algo = this.gameState.selectedAlgorithm;
    const bundle = this.computeAndRenderPath(algo, startId, this.activeGoalNodeId, true);
    const chosen = bundle.results[algo];
    this.audio.playAlgorithmCast(algo);
    this.spawnBurst(this.playerX, this.playerY + 1.2, this.playerZ, 24, ALGORITHM_META[algo].colorInt, 4.4);
    if (this.gameState.questStage === 'escape') {
      this.showToast(
        `${ALGORITHM_META[algo].shortName}: ${chosen.distanceMeters.toFixed(0)}m (~${chosen.estimatedTravelSec.toFixed(1)}s est.) — follow the glowing ribbon to Peace Island!`,
        4.6,
      );
    } else {
      this.showToast(
        `${ALGORITHM_META[algo].shortName}: ${chosen.estimatedTravelSec.toFixed(1)}s est. · ${chosen.distanceMeters.toFixed(0)}m · ${chosen.exploredNodes} nodes`,
        3.8,
      );
    }
    this.emitHud();
  }

  public setCompareAllInWorld(enabled: boolean): void {
    this.audio.unlock();
    if (enabled && this.gameState.questStage !== 'peace' && !this.gameState.ultimateUnlocked) {
      this.showToast('Finish your missions and reach Peace Sanctuary to overlay all 3 routes!', 3.2);
      this.emitHud();
      return;
    }
    this.compareAllInWorld = enabled;
    if (!this.lastComparison) {
      const startNode = findNearestGraphNode(this.worldGraph, this.playerX, this.playerZ);
      if (startNode) this.computeAndRenderPath(this.gameState.selectedAlgorithm, startNode.id, this.activeGoalNodeId, false);
    } else {
      this.renderPathVisuals(false);
    }
    this.showToast(
      enabled
        ? 'Showing all 3 routes: Blue Dijkstra · Teal A* · Coral Greedy'
        : `Showing ${getAlgorithmLabel(this.gameState.selectedAlgorithm)} route`,
      3.2,
    );
    this.emitHud();
  }

  public setFreeRoamDestination(nodeId: string): void {
    if (!this.worldGraph.nodes.has(nodeId)) return;
    this.activeGoalNodeId = nodeId;
    this.moveBeaconToNode(nodeId);
    if (this.gameState.questStage === 'peace') {
      this.castWayfinder(nodeId);
    } else {
      const startNode = findNearestGraphNode(this.worldGraph, this.playerX, this.playerZ);
      this.lastComparison = compareAllAlgorithms(this.worldGraph, startNode?.id ?? 'crossroads', nodeId);
      this.activeRouteStats = this.lastComparison.results[this.gameState.selectedAlgorithm];
      this.emitHud();
    }
  }

  public openComparisonReport(): void {
    this.audio.unlock();
    if (this.gameState.phase === 'playing') {
      this.setPaused(true);
    }
    const bundle = this.gameState.escapeSummary?.comparison
      ?? this.lastComparison
      ?? compareAllAlgorithms(this.worldGraph, 'crossroads', PEACE_SANCTUARY_NODE_ID);
    this.callbacks.onShowComparison(bundle, this.gameState.escapeSummary ? 'expedition' : 'inspect');
  }

  public advanceDialogue(): void {
    if (!this.dialogue) return;
    this.audio.playDialogueTick();
    if (this.dialogue.lineIndex + 1 < this.dialogue.lines.length) {
      this.dialogue = { ...this.dialogue, lineIndex: this.dialogue.lineIndex + 1 };
    } else {
      this.gameState = advanceAfterMeetingElder(this.gameState);
      this.dialogue = null;
    }
    this.emitHud();
  }

  public triggerInteract(): void {
    if (this.gameState.phase !== 'playing') return;
    this.audio.unlock();
    if (this.dialogue) {
      this.advanceDialogue();
      return;
    }
    this.executeCurrentInteraction();
  }

  // ---- Robot Enemies & Pulse Blaster Combat ----

  private clearCombatEntities(): void {
    while (this.robotGroup.children.length > 0) {
      const child = this.robotGroup.children[0];
      this.robotGroup.remove(child);
      child.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => m.dispose());
        }
      });
    }
    while (this.projectileGroup.children.length > 0) {
      const child = this.projectileGroup.children[0];
      this.projectileGroup.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
    this.robots = [];
    this.projectiles = [];
  }

  private clearSkyTargets(): void {
    while (this.skyTargetGroup.children.length > 0) {
      const child = this.skyTargetGroup.children[0];
      this.skyTargetGroup.remove(child);
      child.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => m.dispose());
        }
      });
    }
    this.skyTargets = [];
  }

  private spawnSkyBeaconTargets(): void {
    this.clearSkyTargets();
    const gateTarget = new THREE.Vector3(0, walkableHeightAt(0, -79.2) + 4.2, -79.2);
    for (const def of SKY_BEACON_TARGETS) {
      const rig = createSkyBeaconTargetModel(def.elevation);
      const gy = walkableHeightAt(def.x, def.z);
      rig.root.position.set(def.x, gy, def.z);
      rig.root.rotation.y = def.yaw;
      // Aim luminous tether beam in local space directly from crystal toward Crown Gate!
      const localGate = gateTarget.clone().applyMatrix4(
        new THREE.Matrix4().compose(
          rig.root.position,
          rig.root.quaternion,
          new THREE.Vector3(1, 1, 1),
        ).invert(),
      );
      const crystalLocal = new THREE.Vector3(0, def.elevation, 0);
      const dir = localGate.clone().sub(crystalLocal);
      const len = dir.length();
      rig.tether.scale.set(1, len, 1);
      rig.tether.position.copy(crystalLocal).addScaledVector(dir, 0.5);
      rig.tether.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      this.skyTargetGroup.add(rig.root);
      this.skyTargets.push({
        id: def.id,
        name: def.name,
        rig,
        x: def.x,
        y: gy,
        z: def.z,
        elevation: def.elevation,
        hit: false,
      });
    }
  }

  private spawnExpeditionRobots(_expeditionIndex: number): void {
    this.clearCombatEntities();
    DANGER_SECTOR_SPAWNS.forEach((sp, idx) => {
      const rig = createRobotModel(this.textures, Boolean(sp.isBoss));
      if (sp.behavior === 'bulwark') {
        rig.root.scale.setScalar(1.18);
      } else if (sp.behavior === 'scout') {
        rig.root.scale.setScalar(0.92);
      }
      const gy = walkableHeightAt(sp.x, sp.z);
      rig.root.position.set(sp.x, gy, sp.z);
      this.robotGroup.add(rig.root);
      this.robots.push({
        id: sp.id,
        name: sp.name,
        rig,
        x: sp.x,
        y: gy,
        z: sp.z,
        homeX: sp.x,
        homeZ: sp.z,
        hp: sp.hp,
        maxHp: sp.hp,
        isBoss: Boolean(sp.isBoss),
        role: sp.role ?? (sp.isBoss ? 'boss' : 'sentinel'),
        behavior: sp.behavior ?? (sp.isBoss ? 'warden' : 'scout'),
        isAmbush: false,
        fireCooldown: 1.4 + idx * 0.45,
        telegraphTimer: 0,
        hitFlashTimer: 0,
        strafeSign: idx % 2 === 0 ? 1 : -1,
        strafeTimer: 1.8 + (idx % 3) * 0.7,
        alive: true,
      });
    });
  }

  private spawnEscapeAmbushRobots(): void {
    this.clearCombatEntities();
    ESCAPE_AMBUSH_SPAWNS.forEach((sp, idx) => {
      const rig = createRobotModel(this.textures, Boolean(sp.isBoss));
      if (sp.behavior === 'bulwark') rig.root.scale.setScalar(1.18);
      const gy = walkableHeightAt(sp.x, sp.z);
      rig.root.position.set(sp.x, gy, sp.z);
      this.robotGroup.add(rig.root);
      this.robots.push({
        id: sp.id,
        name: sp.name,
        rig,
        x: sp.x,
        y: gy,
        z: sp.z,
        homeX: sp.x,
        homeZ: sp.z,
        hp: sp.hp,
        maxHp: sp.hp,
        isBoss: Boolean(sp.isBoss),
        role: sp.role ?? 'sentinel',
        behavior: sp.behavior ?? (sp.isBoss ? 'enforcer' : 'flanker'),
        isAmbush: true,
        fireCooldown: 1.1 + idx * 0.4,
        telegraphTimer: 0,
        hitFlashTimer: 0,
        strafeSign: idx % 2 === 0 ? 1 : -1,
        strafeTimer: 1.6 + (idx % 3) * 0.6,
        alive: true,
      });
    });
  }

  private clearWaypoints(): void {
    while (this.waypointGroup.children.length > 0) {
      const child = this.waypointGroup.children[0];
      this.waypointGroup.remove(child);
      child.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => m.dispose());
        }
      });
    }
    this.waypoints = [];
  }

  private spawnWaypointsForActiveRoute(): void {
    this.clearWaypoints();
    if (!this.activeRouteStats) return;
    const colorInt = ALGORITHM_META[this.gameState.selectedAlgorithm].colorInt;
    const ids = this.activeRouteStats.nodeIds;
    // Skip start node and final goal crystal; spawn floating waypoints along every step in between
    for (let i = 1; i < ids.length - 1; i++) {
      const nd = this.worldGraph.nodes.get(ids[i]);
      if (!nd) continue;
      const rig = createWaypointCrystal(nd.x, nd.y, nd.z, colorInt);
      this.waypointGroup.add(rig.group);
      this.waypoints.push(rig);
    }
  }

  /** True manual precision shot fired strictly along the center crosshair 3D ray (zero auto-aim!). */
  public fireBlaster(chargeRatio = 0): void {
    if (this.gameState.phase !== 'playing' || this.dialogue || this.ultimatePromptOpen) return;
    if (this.fireCooldown > 0) return;
    this.audio.unlock();
    const charged = chargeRatio >= 0.72;
    const damage = charged ? 2 : 1;
    // Greedy "Stormbreaker Blitz" grants 35% faster Pulse Blaster fire rate during escape!
    const blitz = this.gameState.questStage === 'escape' && this.gameState.selectedAlgorithm === 'greedy';
    this.fireCooldown = blitz ? 0.14 : (charged ? 0.34 : 0.24);
    this.fireAnimTimer = charged ? 0.32 : 0.22;

    // Exact 3D crosshair raycast — NO cone magnetism or auto-aim!
    this.raycaster.setFromCamera(this.aimNdc, this.camera);
    const ray = this.raycaster.ray;
    let aimPointDist = 90;

    // Converge onto the nearest sky target or construct lying directly under the crosshair ray
    for (const st of this.skyTargets) {
      if (st.hit) continue;
      _v3.set(st.x, st.y + st.elevation, st.z);
      const t = _v3.clone().sub(ray.origin).dot(ray.direction);
      if (t > 1 && t < aimPointDist) {
        const closest = ray.origin.clone().addScaledVector(ray.direction, t);
        if (closest.distanceTo(_v3) < 2.2) aimPointDist = t;
      }
    }
    for (const bot of this.robots) {
      if (!bot.alive) continue;
      _v3.set(bot.x, bot.y + (bot.isBoss ? 2.4 : 1.65), bot.z);
      const t = _v3.clone().sub(ray.origin).dot(ray.direction);
      if (t > 1 && t < aimPointDist) {
        const closest = ray.origin.clone().addScaledVector(ray.direction, t);
        if (closest.distanceTo(_v3) < (bot.isBoss ? 2.5 : 1.6)) aimPointDist = t;
      }
    }
    _v1.copy(ray.origin).addScaledVector(ray.direction, aimPointDist);

    const originX = this.playerX + Math.sin(this.camYaw) * 0.78 + Math.cos(this.camYaw) * 0.22;
    const originY = this.playerY + 1.54;
    const originZ = this.playerZ + Math.cos(this.camYaw) * 0.78 - Math.sin(this.camYaw) * 0.22;

    _v2.set(_v1.x - originX, _v1.y - originY, _v1.z - originZ).normalize();
    this.playerFacingYaw = Math.atan2(_v2.x, _v2.z);

    const boltGeo = new THREE.SphereGeometry(charged ? 0.25 : 0.16, 8, 8);
    boltGeo.scale(0.85, 0.85, charged ? 2.8 : 2.1);
    const boltMat = new THREE.MeshBasicMaterial({ color: charged ? 0xffe07d : 0x62f7e0 });
    const mesh = new THREE.Mesh(boltGeo, boltMat);
    mesh.position.set(originX, originY, originZ);
    mesh.lookAt(originX + _v2.x, originY + _v2.y, originZ + _v2.z);
    this.projectileGroup.add(mesh);

    const speed = charged ? 58 : 48;
    this.projectiles.push({
      mesh,
      x: originX,
      y: originY,
      z: originZ,
      vx: _v2.x * speed,
      vy: _v2.y * speed,
      vz: _v2.z * speed,
      life: 1.9,
      fromPlayer: true,
      damage,
      charged,
    });

    this.audio.playBlasterShot(charged);
    if (charged) this.camTrauma = Math.min(0.32, this.camTrauma + 0.14);
    this.spawnBurst(originX, originY, originZ, charged ? 12 : 5, charged ? 0xffe07d : 0x62f7e0, charged ? 3.8 : 2.4);
  }

  /** Live crosshair target detection for crisp visual feedback (strictly read-only — zero aim magnetism). */
  private updateAimHover(): void {
    this.aimTargetHover = 'none';
    if (this.gameState.phase !== 'playing' || this.dialogue || this.ultimatePromptOpen) return;
    this.raycaster.setFromCamera(this.aimNdc, this.camera);
    const ray = this.raycaster.ray;
    let bestT = 95;

    for (const st of this.skyTargets) {
      if (st.hit) continue;
      _v3.set(st.x, st.y + st.elevation, st.z);
      const t = _v3.clone().sub(ray.origin).dot(ray.direction);
      if (t > 1 && t < bestT) {
        const d = ray.distanceToPoint(_v3);
        if (d < 1.58) {
          bestT = t;
          this.aimTargetHover = 'beacon';
        }
      }
    }

    for (const bot of this.robots) {
      if (!bot.alive) continue;
      bot.rig.coreEye.getWorldPosition(_v3);
      const tEye = _v3.clone().sub(ray.origin).dot(ray.direction);
      if (tEye > 1 && tEye < bestT && ray.distanceToPoint(_v3) < (bot.isBoss ? 0.62 : 0.45)) {
        bestT = tEye;
        this.aimTargetHover = 'crit';
        continue;
      }
      _v3.set(bot.x, bot.y + (bot.isBoss ? 2.4 : 1.65), bot.z);
      const tBody = _v3.clone().sub(ray.origin).dot(ray.direction);
      if (tBody > 1 && tBody < bestT && ray.distanceToPoint(_v3) < (bot.isBoss ? 2.0 : 1.25)) {
        bestT = tBody;
        this.aimTargetHover = 'body';
      }
    }
  }

  private updateSkyTargets(dt: number): void {
    for (const st of this.skyTargets) {
      const spin = st.hit ? 2.4 : 1.05;
      st.rig.ring.rotation.z += dt * spin;
      st.rig.bullseye.rotation.y += dt * (st.hit ? 1.8 : 0.85);
      st.rig.discGroup.position.y = st.elevation + Math.sin(this.simTime * 2.2 + st.x) * 0.16;
    }
  }

  private breakBridgeSeal(st: ActiveSkyTarget): void {
    if (st.hit) return;
    st.hit = true;
    const cy = st.y + st.elevation;
    st.rig.mat.color.setHex(0x62f7e0);
    st.rig.mat.emissive.setHex(0x27d8bd);
    st.rig.mat.emissiveIntensity = 2.8;
    st.rig.beam.visible = true;
    st.rig.tether.visible = true;
    this.hitmarkerKind = 'target';
    this.hitmarkerTimer = 0.34;
    this.audio.playTargetBeaconHit();
    this.camTrauma = Math.min(0.4, this.camTrauma + 0.18);
    this.spawnBurst(st.x, cy, st.z, 32, 0x62f7e0, 5.2);
    const res = recordTargetHit(this.gameState);
    this.gameState = res.next;
    if (res.justUnlockedUltimate) {
      this.audio.playUltimateReady();
      this.ultimatePromptOpen = true;
      this.showToast('All Trials Complete! Ultimate Wayfinder Unlocked!', 4.2);
    } else {
      const rem = Math.max(0, this.gameState.targetsRequired - this.gameState.targetsHit);
      this.showToast(`${st.name} shattered! +180 pts${rem > 0 ? ` · ${rem} Seal${rem === 1 ? '' : 's'} left` : ''}`, 2.8);
    }
    this.emitHud();
  }

  private updateRobots(dt: number): void {
    for (const bot of this.robots) {
      if (!bot.alive) continue;

      const behav = bot.behavior ?? (bot.isBoss ? 'warden' : 'scout');
      const hoverOffset = Math.sin(this.simTime * (behav === 'scout' ? 3.8 : 2.5) + bot.homeX) * (behav === 'scout' ? 0.34 : 0.22);
      const dx = this.playerX - bot.x;
      const dz = this.playerZ - bot.z;
      const dist = Math.hypot(dx, dz);
      const homeDist = Math.hypot(bot.x - bot.homeX, bot.z - bot.homeZ);

      const aggroDist = behav === 'sniper' ? 38 : bot.isBoss ? 35 : 28;
      if (dist < aggroDist && homeDist < 24 && !this.dialogue) {
        const yawToPlayer = Math.atan2(dx, dz);
        bot.rig.root.rotation.y = yawToPlayer;

        // Distinct engagement distance, speed, and strafe personality per robot archetype!
        let desiredDist = 12.0;
        let spd = 3.2;
        let strafeWeight = 0.65;
        let windup = 0.52;
        let baseCd = 2.4;

        if (behav === 'scout') {
          desiredDist = 9.5; spd = 4.6; strafeWeight = 0.92; windup = 0.42; baseCd = 1.9;
        } else if (behav === 'sniper') {
          desiredDist = 20.0; spd = 2.5; strafeWeight = 0.4; windup = 0.72; baseCd = 2.7;
        } else if (behav === 'bulwark') {
          desiredDist = 10.5; spd = 2.2; strafeWeight = 0.35; windup = 0.58; baseCd = 2.5;
        } else if (behav === 'flanker') {
          desiredDist = 11.5; spd = 4.2; strafeWeight = 1.05; windup = 0.46; baseCd = 2.15;
        } else if (behav === 'mortar') {
          desiredDist = 15.0; spd = 2.7; strafeWeight = 0.5; windup = 0.64; baseCd = 2.85;
        } else if (behav === 'enforcer') {
          desiredDist = 14.0; spd = 2.7; strafeWeight = 0.55; windup = 0.54; baseCd = 2.1;
        } else if (behav === 'warden') {
          desiredDist = 15.0; spd = 3.0; strafeWeight = 0.68; windup = 0.5; baseCd = 1.65;
        }

        if (behav === 'flanker' || behav === 'scout') {
          bot.strafeTimer -= dt;
          if (bot.strafeTimer <= 0) {
            bot.strafeSign *= -1;
            bot.strafeTimer = behav === 'flanker' ? 1.5 : 2.1;
          }
        }

        let moveX = 0;
        let moveZ = 0;
        if (dist > desiredDist + 2.2) {
          moveX = dx / Math.max(dist, 0.1);
          moveZ = dz / Math.max(dist, 0.1);
        } else if (dist < desiredDist - 2.5) {
          moveX = -dx / Math.max(dist, 0.1);
          moveZ = -dz / Math.max(dist, 0.1);
        } else {
          moveX = (-dz / Math.max(dist, 0.1)) * bot.strafeSign * strafeWeight;
          moveZ = (dx / Math.max(dist, 0.1)) * bot.strafeSign * strafeWeight;
        }
        const resolved = resolveWorldCollisions(bot.x + moveX * spd * dt, bot.z + moveZ * spd * dt, bot.isBoss ? 1.2 : 0.85, []);
        bot.x = resolved.x;
        bot.z = resolved.z;

        if (dist < aggroDist + 4) {
          bot.fireCooldown -= dt;
          if (bot.fireCooldown <= windup && bot.fireCooldown > 0) {
            bot.telegraphTimer = windup - bot.fireCooldown;
            bot.rig.visorMat.emissiveIntensity = behav === 'sniper' ? 6.2 : 4.6;
            bot.rig.coreEyeMat.emissiveIntensity = behav === 'sniper' ? 6.8 : 5.2;
          } else if (bot.fireCooldown <= 0) {
            bot.fireCooldown = baseCd;
            bot.telegraphTimer = 0;
            bot.rig.visorMat.emissiveIntensity = 1.9;
            bot.rig.coreEyeMat.emissiveIntensity = 2.6;
            this.spawnEnemyOrb(bot);
          }
        }
      } else if (homeDist > 2.5) {
        const hx = bot.homeX - bot.x;
        const hz = bot.homeZ - bot.z;
        const hd = Math.max(0.1, Math.hypot(hx, hz));
        bot.rig.root.rotation.y = Math.atan2(hx, hz);
        const resolved = resolveWorldCollisions(bot.x + (hx / hd) * 2.6 * dt, bot.z + (hz / hd) * 2.6 * dt, bot.isBoss ? 1.2 : 0.85, []);
        bot.x = resolved.x;
        bot.z = resolved.z;
        bot.rig.visorMat.emissiveIntensity = 1.5;
        bot.rig.coreEyeMat.emissiveIntensity = 2.4;
      } else {
        bot.rig.root.rotation.y += dt * 0.4;
        bot.rig.visorMat.emissiveIntensity = 1.5;
        bot.rig.coreEyeMat.emissiveIntensity = 2.4;
      }

      if (bot.hitFlashTimer > 0) {
        bot.hitFlashTimer -= dt;
        bot.rig.armorMat.emissive.setHex(0x66fff0);
        bot.rig.armorMat.emissiveIntensity = 1.2;
      } else {
        bot.rig.armorMat.emissive.setHex(0x000000);
        bot.rig.armorMat.emissiveIntensity = 0;
      }

      bot.y = walkableHeightAt(bot.x, bot.z);
      bot.rig.root.position.set(bot.x, bot.y, bot.z);
      bot.rig.chassis.position.y = (bot.isBoss ? 1.65 * 1.55 : 1.65) + hoverOffset;
      bot.rig.leftPauldron.rotation.x = Math.sin(this.simTime * 3.1 + bot.homeZ) * 0.12;
      bot.rig.rightPauldron.rotation.x = -Math.sin(this.simTime * 3.1 + bot.homeZ) * 0.12;
      bot.rig.thrusterGlow.scale.set(1, 0.85 + Math.sin(this.simTime * 15) * 0.2, 1);
    }
  }

  private spawnEnemyOrb(bot: ActiveRobot): void {
    const behav = bot.behavior ?? (bot.isBoss ? 'warden' : 'scout');
    const startY = bot.y + (bot.isBoss ? 2.4 : 1.65);
    const targetY = this.playerY + 1.25;
    _v3.set(this.playerX - bot.x, targetY - startY, this.playerZ - bot.z).normalize();

    const baseYaw = Math.atan2(_v3.x, _v3.z);
    let spreadOffsets: number[] = [0];
    let orbColor = 0xff6b45;
    let orbRadius = 0.26;
    let rawSpeed = 12.6;

    if (behav === 'scout') {
      rawSpeed = 14.0; orbColor = 0xffe066; orbRadius = 0.24;
    } else if (behav === 'sniper') {
      rawSpeed = 22.0; orbColor = 0x8cf7ff; orbRadius = 0.29;
    } else if (behav === 'bulwark') {
      spreadOffsets = [-0.08, 0.08]; rawSpeed = 12.4; orbColor = 0xff7b3a; orbRadius = 0.3;
    } else if (behav === 'flanker') {
      spreadOffsets = [bot.strafeSign * 0.06]; rawSpeed = 14.8; orbColor = 0xff63b8;
    } else if (behav === 'mortar') {
      spreadOffsets = [-0.24, 0, 0.24]; rawSpeed = 11.4; orbColor = 0xffa638; orbRadius = 0.32;
    } else if (behav === 'enforcer') {
      spreadOffsets = [-0.22, 0, 0.22]; rawSpeed = 13.8; orbColor = 0xff8a3d; orbRadius = 0.34;
    } else if (behav === 'warden') {
      spreadOffsets = [-0.3, -0.1, 0.1, 0.3]; rawSpeed = 15.0; orbColor = 0xffae45; orbRadius = 0.36;
    }

    const aegisSlow = this.gameState.questStage === 'escape' && this.gameState.selectedAlgorithm === 'dijkstra' ? 0.7 : 1.0;
    const speed = rawSpeed * aegisSlow;

    for (const off of spreadOffsets) {
      const yaw = baseYaw + off;
      const horiz = Math.hypot(_v3.x, _v3.z);
      const dx = Math.sin(yaw) * horiz;
      const dz = Math.cos(yaw) * horiz;
      const orbGeo = new THREE.SphereGeometry(orbRadius, 8, 8);
      const orbMat = new THREE.MeshBasicMaterial({ color: orbColor });
      const mesh = new THREE.Mesh(orbGeo, orbMat);
      mesh.position.set(bot.x, startY, bot.z);
      this.projectileGroup.add(mesh);

      this.projectiles.push({
        mesh,
        x: bot.x,
        y: startY,
        z: bot.z,
        vx: dx * speed,
        vy: _v3.y * speed,
        vz: dz * speed,
        life: 3.4,
        fromPlayer: false,
        damage: 1,
        charged: false,
      });
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);

      let remove = p.life <= 0 || p.y < walkableHeightAt(p.x, p.z) - 0.1;

      if (!remove && p.fromPlayer) {
        // 1) Check grounded Bridge Seal altars first (shoot crystal to break seal!)
        for (const st of this.skyTargets) {
          if (st.hit) continue;
          const cy = st.y + st.elevation;
          if (Math.hypot(p.x - st.x, p.y - cy, p.z - st.z) < 1.55) {
            remove = true;
            this.breakBridgeSeal(st);
            break;
          }
        }
      }

      if (!remove && p.fromPlayer) {
        // 1b) Shoot musical Harmony Chimes on Peace Island for harp notes & sparkles!
        for (const ch of this.peaceDecor.chimes) {
          if (ch.cooldown > 0) continue;
          if (Math.hypot(p.x - ch.x, p.y - (ch.y + 2.75), p.z - ch.z) < 1.45) {
            remove = true;
            ch.cooldown = 1.4;
            this.gameState.score += 50;
            this.hitmarkerKind = 'target';
            this.hitmarkerTimer = 0.24;
            this.audio.playHarmonyChime(ch.noteIndex);
            this.spawnBurst(ch.x, ch.y + 2.75, ch.z, 22, ch.noteIndex % 2 === 0 ? 0xffdf7a : 0x7ef7e6, 4.8);
            break;
          }
        }
      }

      if (!remove && p.fromPlayer) {
        // 1c) Shoot regenerating Peace Practice Targets for confetti & chimes forever!
        for (const pt of this.peaceDecor.practiceTargets) {
          if (!pt.active) continue;
          if (Math.hypot(p.x - pt.x, p.y - pt.y, p.z - pt.z) < 1.55) {
            remove = true;
            pt.active = false;
            pt.respawnTimer = 4.5;
            pt.group.visible = false;
            this.gameState.score += 75;
            this.hitmarkerKind = 'crit';
            this.hitmarkerTimer = 0.28;
            this.audio.playHarmonyChime(Math.floor(Math.random() * 8));
            this.spawnBurst(pt.x, pt.y, pt.z, 20, 0xffe47a, 5.2);
            this.spawnBurst(pt.x, pt.y, pt.z, 16, 0xff85c8, 4.6);
            this.showToast('Bullseye! +75 pts · Target regenerating...', 1.8);
            break;
          }
        }
      }

      if (!remove && p.fromPlayer) {
        for (const bot of this.robots) {
          if (!bot.alive) continue;
          // 2) Check precision Weak-Point Gold Eye Core first (2× CRIT damage!)
          bot.rig.coreEye.getWorldPosition(_v3);
          const critRadius = bot.isBoss ? 0.88 : 0.62;
          const isCrit = Math.hypot(p.x - _v3.x, p.y - _v3.y, p.z - _v3.z) < critRadius;
          const hitRadius = bot.isBoss ? 2.1 : 1.34;
          const centerY = bot.y + (bot.isBoss ? 2.4 : 1.65);

          if (isCrit || Math.hypot(p.x - bot.x, p.y - centerY, p.z - bot.z) < hitRadius) {
            remove = true;
            const dmg = isCrit ? p.damage * 2 : p.damage;
            bot.hp -= dmg;
            bot.hitFlashTimer = 0.14;
            this.hitmarkerKind = isCrit ? 'crit' : 'hit';
            this.hitmarkerTimer = isCrit ? 0.28 : 0.16;

            if (bot.hp <= 0) {
              this.destroyRobot(bot, isCrit);
            } else if (isCrit) {
              this.audio.playCritHit();
              this.spawnBurst(_v3.x, _v3.y, _v3.z, 18, 0xffe07d, 5.0);
              this.showToast(`Weak-Point Crit! -${dmg}`, 1.1);
            } else {
              this.audio.playRobotHit();
              this.spawnBurst(p.x, p.y, p.z, 10, 0xffaa6b, 3.6);
            }
            break;
          }
        }
      } else if (!remove && !p.fromPlayer && this.playerInvulnTimer <= 0) {
        const dPlayer = Math.hypot(p.x - this.playerX, p.y - (this.playerY + 1.1), p.z - this.playerZ);
        if (dPlayer < 0.96) {
          remove = true;
          this.damagePlayer();
        }
      }

      if (remove) {
        this.projectileGroup.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  private destroyRobot(bot: ActiveRobot, critKill = false): void {
    bot.alive = false;
    this.robotGroup.remove(bot.rig.root);
    bot.rig.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => m.dispose());
      }
    });

    this.audio.playRobotExplode();
    this.camTrauma = Math.min(0.6, this.camTrauma + (bot.isBoss ? 0.55 : 0.28));
    this.spawnBurst(bot.x, bot.y + 1.8, bot.z, bot.isBoss ? 48 : 28, critKill ? 0xffe07d : 0xffa85c, bot.isBoss ? 6.8 : 5.0);
    this.spawnBurst(bot.x, bot.y + 1.8, bot.z, 14, 0x62f7e0, 4.2);

    if (bot.isAmbush) {
      this.ambushRobotsDefeated++;
      // Greedy "Stormbreaker Blitz" grants +50% bounty points per ambush lookout!
      const bounty = this.gameState.selectedAlgorithm === 'greedy' ? 240 : 160;
      this.gameState.score += bounty;
      this.showToast(`Lookout cleared! +${bounty} pts`, 2.2);
      this.emitHud();
      return;
    }

    if (bot.role === 'enforcer') {
      const res = recordTargetHit(this.gameState);
      this.gameState = res.next;
      if (res.justUnlockedUltimate) {
        this.audio.playUltimateReady();
        this.ultimatePromptOpen = true;
        this.showToast('All 3 Robot Trials Complete! Ultimate Wayfinder Unlocked!', 4.2);
      } else {
        const rem = Math.max(0, this.gameState.targetsRequired - this.gameState.targetsHit);
        this.showToast(
          `${bot.name} destroyed! +180 pts${rem > 0 ? ` · ${rem} Enforcer${rem === 1 ? '' : 's'} left` : ''}`,
          2.8,
        );
      }
      this.emitHud();
      return;
    }

    const isTrueBoss = bot.role === 'boss' || bot.isBoss;
    const res = recordRobotDefeated(this.gameState, isTrueBoss, critKill);
    this.gameState = res.next;

    if (res.justUnlockedUltimate) {
      this.audio.playUltimateReady();
      this.ultimatePromptOpen = true;
      this.showToast('All 3 Robot Trials Complete! Ultimate Wayfinder Unlocked!', 4.2);
    } else if (isTrueBoss) {
      this.showToast(`Shrine Warden defeated! +${critKill ? 560 : 500} pts`, 3.4);
    } else {
      const rem = Math.max(0, this.gameState.robotsRequired - this.gameState.robotsDefeated);
      this.showToast(
        `${bot.name} defeated! +${critKill ? 200 : 140} pts${critKill ? ' (Crit Bonus!)' : ''}${rem > 0 ? ` · ${rem} Sentinel${rem === 1 ? '' : 's'} left` : ''}`,
        2.5,
      );
    }
    this.emitHud();
  }

  private damagePlayer(): void {
    this.playerInvulnTimer = 1.05;
    this.hitFlash = 1.0;
    this.camTrauma = Math.min(0.65, this.camTrauma + 0.36);
    this.audio.playPlayerHit();
    this.gameState.health = Math.max(0, this.gameState.health - 1);
    if (this.gameState.health <= 0) {
      this.gameState.health = this.gameState.maxHealth;
      this.playerX = LANDMARK_POSITIONS.spawn.x;
      this.playerZ = LANDMARK_POSITIONS.spawn.z;
      this.playerY = walkableHeightAt(this.playerX, this.playerZ);
      this.showToast('Shield shattered — restored at camp with full health!', 3.2);
    }
    this.emitHud();
  }

  private resetWorldState(phase: GamePhase): void {
    this.gameState = createInitialGameState();
    this.gameState.phase = phase;
    this.dialogue = null;
    this.toastMessage = null;
    this.toastTimer = 0;
    this.keysHeld.clear();
    this.interactQueued = false;
    this.draggingCamera = false;
    this.compareAllInWorld = false;
    this.activeGoalNodeId = PEACE_SANCTUARY_NODE_ID;
    this.escapeStartNodeId = 'crossroads';
    this.escapeWalkedMeters = 0;
    this.escapeStartSeconds = 0;
    this.escapeHazardHits = 0;
    this.boostTimeLeftSec = 0;
    this.boostRingsHit = 0;
    this.waypointsHit = 0;
    this.ambushRobotsDefeated = 0;
    this.currentHazard = 'none';
    this.peaceBlend = 0;
    this.targetPeaceBlend = 0;

    this.playerX = LANDMARK_POSITIONS.spawn.x;
    this.playerZ = LANDMARK_POSITIONS.spawn.z;
    this.playerY = walkableHeightAt(this.playerX, this.playerZ);
    this.playerVx = 0; this.playerVy = 0; this.playerVz = 0;
    this.playerFacingYaw = Math.PI;
    this.camYaw = Math.PI;
    this.camPitch = 0.14;
    this.grounded = true;

    this.hero.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.hero.root.rotation.y = this.playerFacingYaw;

    for (const rig of this.shardRigs.values()) {
      rig.crystalGroup.visible = true;
      rig.glowLight.visible = true;
    }

    this.moveBeaconToNode(PEACE_SANCTUARY_NODE_ID);
    this.beacon.group.visible = false;
    for (const g of this.oceanGates) {
      g.curtain.visible = true;
      g.lockCrystal.visible = true;
    }
    this.gateWarnCooldown = 0;
    while (this.lanternGroup.children.length > 0) {
      this.lanternGroup.remove(this.lanternGroup.children[0]);
    }
    this.floatingLanterns = [];
    this.boostRingGroup.visible = false;
    this.clearWaypoints();
    this.ultimatePromptOpen = false;
    this.fireCooldown = 0;
    this.fireAnimTimer = 0;
    this.playerInvulnTimer = 0;
    this.hitFlash = 0;
    this.clearGroup(this.pathGroup);
    this.clearGroup(this.waveGroup);
    this.waveRings = [];
    this.isAiming = false;
    this.isChargingShot = false;
    this.chargeTimeSec = 0;
    this.aimTargetHover = 'none';
    this.hitmarkerKind = 'none';
    this.hitmarkerTimer = 0;
    this.spawnExpeditionRobots(0);
    this.spawnSkyBeaconTargets();
    this.lastComparison = compareAllAlgorithms(this.worldGraph, 'crossroads', PEACE_SANCTUARY_NODE_ID, {
      expeditionId: 'escape-to-peace',
      expeditionTitle: 'Escape to Peace Sanctuary',
    });
    this.activeRouteStats = this.lastComparison.results[this.gameState.selectedAlgorithm];
    this.updateCamera(0.016, true);
    this.syncBodyDataset();
    this.emitHud();
  }

  private syncBodyDataset(): void {
    document.body.dataset.state = this.gameState.phase === 'victory' ? 'gameover' : this.gameState.phase;
  }

  // ---- Input ----

  private readonly onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    const b = this.settings.bindings;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code) && (this.gameState.phase === 'playing' || this.gameState.phase === 'title')) {
      e.preventDefault();
    }

    if (this.gameState.phase === 'title' && (code === 'Enter' || code === 'Space')) {
      this.startGame();
      return;
    }

    // Do not steal keystrokes while typing/rebinding inside Settings or modals
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

    if (code === 'KeyM' && !e.repeat) { this.toggleMute(); return; }

    if ((code === 'Escape' || code === b.pause) && !e.repeat) {
      if (this.ultimatePromptOpen) { this.ultimatePromptOpen = false; this.emitHud(); return; }
      if (this.dialogue) { this.dialogue = null; this.emitHud(); return; }
      if (this.gameState.phase === 'playing' || this.gameState.phase === 'paused') { this.togglePause(); return; }
    }

    if (code === 'KeyR' && !e.repeat && (this.gameState.phase === 'playing' || this.gameState.phase === 'paused')) {
      this.restartGame();
      return;
    }

    if (this.gameState.phase !== 'playing') return;

    if (!e.repeat) {
      if (code === 'Digit1') {
        if (this.ultimatePromptOpen) this.chooseUltimateAlgorithm('dijkstra');
        else { this.selectAlgorithm('dijkstra'); this.castWayfinder(); }
        return;
      }
      if (code === 'Digit2') {
        if (this.ultimatePromptOpen) this.chooseUltimateAlgorithm('astar');
        else { this.selectAlgorithm('astar'); this.castWayfinder(); }
        return;
      }
      if (code === 'Digit3') {
        if (this.ultimatePromptOpen) this.chooseUltimateAlgorithm('greedy');
        else { this.selectAlgorithm('greedy'); this.castWayfinder(); }
        return;
      }
      if (code === b.castUltimate) { this.castWayfinder(); return; }
      if (code === b.compare) { this.openComparisonReport(); return; }
      if (code === b.overlayAll) { this.setCompareAllInWorld(!this.compareAllInWorld); return; }
      if (code === b.fire && !this.isChargingShot) {
        this.isChargingShot = true;
        this.chargeTimeSec = 0;
        this.keysHeld.add(code);
        return;
      }
    }

    if (code === b.jump && !e.repeat) {
      if (this.dialogue) this.advanceDialogue();
      else this.jumpBufferTimer = 0.13;
    }

    if (code === b.interact && !e.repeat) {
      if (this.dialogue) this.advanceDialogue();
      else this.interactQueued = true;
    }

    if (code === 'Enter' && !e.repeat && this.dialogue) {
      this.advanceDialogue();
      return;
    }

    this.keysHeld.add(code);
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.code);
    if (e.code === this.settings.bindings.fire && this.isChargingShot) {
      const ratio = Math.min(1, this.chargeTimeSec / 0.45);
      this.isChargingShot = false;
      this.chargeTimeSec = 0;
      this.fireBlaster(ratio);
    }
    if (e.code === this.settings.bindings.jump && this.playerVy > 2.2) this.playerVy *= 0.52;
  };

  private readonly onContextMenu = (e: MouseEvent) => {
    if (this.gameState.phase === 'playing') e.preventDefault();
  };

  private readonly onPointerDown = (e: PointerEvent) => {
    if (this.gameState.phase !== 'playing' || e.target !== this.renderer.domElement) return;
    this.audio.unlock();
    if (e.button === 2) {
      this.isAiming = true;
      return;
    }
    this.draggingCamera = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
    // Pointer-locked left click charges (quick tap shoots immediately on release!)
    if (e.button === 0 && this.pointerLocked) {
      this.isChargingShot = true;
      this.chargeTimeSec = 0;
    }
    if (e.button === 0 && !this.pointerLocked && this.renderer.domElement.requestPointerLock) {
      try {
        const res = this.renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
        res?.catch?.(() => {});
      } catch {
        // Iframe-safe ignore
      }
    }
  };

  private readonly onPointerMove = (e: PointerEvent) => {
    if (this.gameState.phase !== 'playing') return;
    const aimScale = this.isAiming ? 0.55 : 1.0;
    const sens = 0.0046 * this.settings.mouseSensitivity * aimScale;
    if (this.pointerLocked) {
      this.camYaw -= e.movementX * sens;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + e.movementY * sens * 0.85, -0.48, 0.85);
    } else if (this.draggingCamera || this.isAiming) {
      this.camYaw -= (e.clientX - this.lastPointerX) * sens * 1.15;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + (e.clientY - this.lastPointerY) * sens * 0.85, -0.48, 0.85);
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private readonly onPointerUp = (e: PointerEvent) => {
    if (e.button === 2) {
      this.isAiming = false;
      return;
    }
    const moved = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
    if (e.button === 0 && this.isChargingShot) {
      const ratio = Math.min(1, this.chargeTimeSec / 0.45);
      this.isChargingShot = false;
      this.chargeTimeSec = 0;
      this.fireBlaster(ratio);
    } else if (this.draggingCamera && !this.pointerLocked && e.button === 0 && moved < 7 && !this.ultimatePromptOpen && !this.dialogue) {
      this.fireBlaster(0);
    }
    this.draggingCamera = false;
  };
  private readonly onPointerLockChange = () => { this.pointerLocked = document.pointerLockElement === this.renderer.domElement; this.emitHud(); };
  private readonly onWindowBlur = () => { this.keysHeld.clear(); this.draggingCamera = false; this.isAiming = false; this.isChargingShot = false; this.chargeTimeSec = 0; };
  private readonly onVisibilityChange = () => { if (document.hidden) { this.keysHeld.clear(); this.draggingCamera = false; this.isAiming = false; this.isChargingShot = false; this.chargeTimeSec = 0; } };
  private readonly onContextLost = (e: Event) => { e.preventDefault(); };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
  }

  private handleResize(): void {
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(320, rect.width || window.innerWidth);
    const h = Math.max(240, rect.height || window.innerHeight);
    this.viewportW = w; this.viewportH = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) { if (sync) gl.deleteSync(sync); return; }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) this.frameId = window.setTimeout(poll, 5);
      else { if (sync) gl.deleteSync(sync); this.frameId = window.setTimeout(cb, 80); }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private readonly tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(Math.max(0.001, (now - this.lastTimeMs) / 1000), 0.05);
    this.lastTimeMs = now;

    if (this.gameState.phase !== 'paused') {
      this.simTime += dt;
      this.updateAmbientWorld(dt);
      this.updateSearchWaves(dt);
      if (this.gameState.phase === 'playing') {
        this.gameState.elapsedSeconds += dt;
        // Urgency countdown inside Danger Sector (pauses once Ultimate unlocks!)
        if (this.gameState.questStage === 'missions' && !this.dialogue) {
          this.gameState.sectorTimeLeftSec = Math.max(0, this.gameState.sectorTimeLeftSec - dt);
          if (this.gameState.sectorTimeLeftSec <= 0) {
            this.gameState.sectorTimeLeftSec = SECTOR_TIME_MAX_SEC;
            this.hitFlash = 0.9;
            this.camTrauma = 0.5;
            this.audio.playHazardWarn();
            this.showToast('Sector surge! Stay sharp — finish the missions to escape!', 3.6);
          }
        }
        if (this.fireCooldown > 0) this.fireCooldown -= dt;
        if (this.fireAnimTimer > 0) this.fireAnimTimer -= dt;
        if (this.playerInvulnTimer > 0) this.playerInvulnTimer -= dt;
        if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 2.8);
        if (this.hitmarkerTimer > 0) {
          this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);
          if (this.hitmarkerTimer <= 0) this.hitmarkerKind = 'none';
        }
        if (this.isChargingShot) {
          this.chargeTimeSec = Math.min(0.65, this.chargeTimeSec + dt);
        }
        this.updatePlayer(dt);
        this.updateSkyTargets(dt);
        if (this.gameState.questStage !== 'peace') {
          this.updateRobots(dt);
        }
        this.updateProjectiles(dt);
        this.updateInteractionTarget();
      } else {
        this.animateHeroIdle(dt);
      }
      this.updateParticles(dt);
      this.updateCamera(dt, false);
      if (this.gameState.phase === 'playing') {
        this.updateAimHover();
      }
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) { this.toastMessage = null; this.emitHud(); }
    }

    this.renderer.render(this.scene, this.camera);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.12) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  };

  private updateSearchWaves(dt: number): void {
    if (this.waveRings.length === 0) return;
    this.waveElapsed += dt;
    let anyAlive = false;
    for (const r of this.waveRings) {
      if (this.waveElapsed < r.revealAt) { anyAlive = true; continue; }
      const age = this.waveElapsed - r.revealAt;
      if (age < 1.35) {
        anyAlive = true;
        const t = age / 1.35;
        const mat = r.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - t) * 0.85;
        const s = r.baseScale + t * 2.6;
        r.mesh.scale.set(s, s, 1);
      } else {
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0;
      }
    }
    if (!anyAlive) {
      this.clearGroup(this.waveGroup);
      this.waveRings = [];
    }
  }

  private updateAmbientWorld(dt: number): void {
    // Smooth two-world transformation: 0 = Stormy Danger Sector -> 1 = Sunlit Peace Sanctuary!
    this.peaceBlend = THREE.MathUtils.damp(this.peaceBlend, this.targetPeaceBlend, 1.8, dt);
    this.skyUniforms.uPeace.value = this.peaceBlend;
    this.currentFogColor.copy(this.stormFogColor).lerp(this.peaceFogColor, this.peaceBlend);
    (this.scene.fog as THREE.FogExp2).color.copy(this.currentFogColor);
    (this.scene.fog as THREE.FogExp2).density = THREE.MathUtils.lerp(0.0050, 0.0028, this.peaceBlend);
    (this.scene.background as THREE.Color).copy(this.currentFogColor);
    this.waterUniforms.uFogColor.value.copy(this.currentFogColor);
    this.waterUniforms.uFogDensity.value = THREE.MathUtils.lerp(0.0050, 0.0028, this.peaceBlend);

    this.hemiLight.color.setHex(0x6f5866).lerp(_color.setHex(0x9ce2ff), this.peaceBlend);
    this.hemiLight.groundColor.setHex(0x2b1f1c).lerp(_color.setHex(0x689e64), this.peaceBlend);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.62, 0.9, this.peaceBlend);
    this.sunLight.color.setHex(0xf28b59).lerp(_color.setHex(0xfff0be), this.peaceBlend);
    this.sunLight.intensity = THREE.MathUtils.lerp(1.15, 2.6, this.peaceBlend);
    this.rimLight.color.setHex(0xd6482b).lerp(_color.setHex(0x7be0d0), this.peaceBlend);
    this.rimLight.intensity = THREE.MathUtils.lerp(0.68, 0.56, this.peaceBlend);
    (this.moteMesh.material as THREE.PointsMaterial).color.setHex(0xff8b4a).lerp(_color.setHex(0xffdfe8), this.peaceBlend);

    this.waterUniforms.uTime.value = this.simTime;
    this.skyUniforms.uTime.value = this.simTime;
    this.grassUniforms.uTime.value = this.simTime;

    this.elder.bodyPivot.scale.y = 1 + Math.sin(this.simTime * 1.9) * 0.018;
    this.elder.staffPivot.rotation.z = Math.sin(this.simTime * 1.4) * 0.03;
    this.elder.markerDiamond.visible = this.gameState.questStage === 'missions' && !this.gameState.metElder;
    this.elder.markerDiamond.position.y = 2.75 + Math.sin(this.simTime * 2.8) * 0.14;
    this.elder.markerDiamond.rotation.y += dt * 1.6;

    this.shrine.crystal.rotation.y += dt * 0.8;
    this.shrine.crystal.position.y = 5.4 + Math.sin(this.simTime * 1.8) * 0.24;
    this.shrine.ringOuter.rotation.y += dt * 0.55;
    this.shrine.ringInner.rotation.z -= dt * 0.8;
    this.shrine.brazierFlames.forEach((f, idx) => { f.scale.set(1, 0.88 + Math.sin(this.simTime * 9.5 + idx * 2.1) * 0.14, 1); });

    this.watchtowerVane.rotation.y += dt * 0.9;
    this.citadelCrystal.rotation.y += dt * 0.95;
    this.citadelCrystal.position.y = 6.2 + Math.sin(this.simTime * 1.6) * 0.28;
    this.citadelRing.rotation.y -= dt * 0.7;
    this.citadelRing.rotation.x = Math.sin(this.simTime * 0.5) * 0.35;

    // Animate all 3 sealed Ocean Gate curtains & lock crystals while locked
    for (const g of this.oceanGates) {
      if (g.lockCrystal.visible) {
        g.lockCrystal.rotation.y += dt * 1.9;
        g.lockCrystal.position.y = 4.1 + Math.sin(this.simTime * 2.6 + g.x) * 0.25;
        const cMat = g.curtain.material as THREE.MeshBasicMaterial;
        cMat.opacity = 0.4 + Math.sin(this.simTime * 3.4 + g.x) * 0.1;
      }
    }

    // Spin Skyward Observatory astrolabe, Peace Harbor Lighthouse beacon, chimes, birds, butterflies & lanterns!
    this.peaceDecor.observatoryRings.forEach((r, idx) => {
      r.rotation.y += dt * (0.42 + idx * 0.22) * (idx % 2 === 0 ? 1 : -1);
      r.rotation.x += dt * (0.2 + idx * 0.14);
    });
    if (this.peaceDecor.lighthouseBeacon) {
      this.peaceDecor.lighthouseBeacon.rotation.z += dt * 1.2;
      this.peaceDecor.lighthouseBeacon.scale.setScalar(0.95 + Math.sin(this.simTime * 2.4) * 0.12);
    }
    for (const ch of this.peaceDecor.chimes) {
      ch.orb.rotation.y += dt * 1.8;
      ch.orb.position.y = 2.75 + Math.sin(this.simTime * 2.5 + ch.x) * 0.2;
      if (ch.cooldown > 0) ch.cooldown -= dt;
    }
    for (const b of this.peaceDecor.birds) {
      const ang = this.simTime * b.speed + b.phase;
      b.group.position.set(
        b.cx + Math.cos(ang) * b.orbitR,
        b.height + Math.sin(this.simTime * 0.8 + b.phase) * 1.6,
        b.cz + Math.sin(ang) * b.orbitR,
      );
      b.group.rotation.y = -ang;
      const flap = Math.sin(this.simTime * 6.5 + b.phase) * 0.48;
      b.leftWing.rotation.z = flap;
      b.rightWing.rotation.z = -flap;
    }
    for (const bf of this.peaceDecor.butterflies) {
      const t = this.simTime * bf.speed + bf.phase;
      bf.group.position.set(
        bf.homeX + Math.cos(t) * bf.radius,
        bf.homeY + Math.sin(t * 2.1) * 0.55,
        bf.homeZ + Math.sin(t * 2.0) * bf.radius * 0.55,
      );
      bf.group.rotation.y = -t;
      const flap = Math.sin(this.simTime * 18 + bf.phase) * 0.72;
      bf.leftWing.rotation.z = flap;
      bf.rightWing.rotation.z = -flap;
    }
    for (const pt of this.peaceDecor.practiceTargets) {
      if (pt.active) {
        pt.orb.rotation.y += dt * 1.6;
        pt.ring.rotation.z -= dt * 1.8;
        pt.group.position.y = pt.y + Math.sin(this.simTime * 2.4 + pt.x) * 0.22;
      } else {
        pt.respawnTimer -= dt;
        if (pt.respawnTimer <= 0) {
          pt.active = true;
          pt.group.visible = true;
          this.spawnBurst(pt.x, pt.y, pt.z, 12, 0x62f7e0, 3.2);
        }
      }
    }
    for (let i = this.floatingLanterns.length - 1; i >= 0; i--) {
      const ln = this.floatingLanterns[i];
      ln.life -= dt;
      ln.mesh.position.y += ln.vy * dt;
      ln.mesh.position.x += (ln.vx + Math.sin(this.simTime * 0.9 + ln.phase) * 0.35) * dt;
      ln.mesh.position.z += (ln.vz + Math.cos(this.simTime * 0.7 + ln.phase) * 0.25) * dt;
      ln.mesh.rotation.y += dt * 0.6;
      if (ln.life <= 0) {
        this.lanternGroup.remove(ln.mesh);
        this.floatingLanterns.splice(i, 1);
      }
    }

    this.beacon.ring.scale.setScalar(1 + Math.sin(this.simTime * 3.0) * 0.08);
    (this.beacon.beam.material as THREE.MeshBasicMaterial).opacity = 0.16 + Math.sin(this.simTime * 2.2) * 0.05;

    for (const shard of this.gameState.shards) {
      const rig = this.shardRigs.get(shard.id);
      if (!rig) continue;
      rig.crystalGroup.visible = !shard.collected;
      rig.glowLight.visible = !shard.collected;
      if (!shard.collected) {
        rig.crystalGroup.position.y = 1.85 + Math.sin(this.simTime * 2.5 + shard.x) * 0.2;
        rig.crystalGroup.rotation.y += dt * 1.45;
        rig.ring.rotation.z += dt * 1.1;
      }
    }

    // Spin Wind-Boost Rings & Waypoint Crystals during escape and Peace Island exploration
    if (this.boostRingGroup.visible) {
      for (const r of this.boostRings) {
        r.outerRing.rotation.z += dt * 1.4;
        r.innerRing.rotation.z -= dt * 2.6;
        if (r.cooldown > 0) {
          r.cooldown -= dt;
          r.group.scale.setScalar(0.75);
        } else {
          r.group.scale.setScalar(1.0 + Math.sin(this.simTime * 3.0 + r.z) * 0.04);
        }
      }
    }
    for (const wp of this.waypoints) {
      if (wp.collected) continue;
      wp.crystal.rotation.y += dt * 2.2;
      wp.group.position.y = wp.y + 1.55 + Math.sin(this.simTime * 3.2 + wp.x) * 0.22;
    }

    const mp = this.moteMesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < AMBIENT_MOTE_COUNT; i++) {
      const ph = this.motePhase[i];
      mp.setXYZ(
        i,
        this.moteBase[i * 3] + Math.sin(this.simTime * 0.42 + ph) * 1.15,
        this.moteBase[i * 3 + 1] + Math.sin(this.simTime * 0.78 + ph * 1.3) * 0.45,
        this.moteBase[i * 3 + 2] + Math.cos(this.simTime * 0.36 + ph) * 1.15,
      );
    }
    mp.needsUpdate = true;
  }

  private animateHeroIdle(dt: number): void {
    this.hero.bodyPivot.position.y = Math.sin(this.simTime * 2.1) * 0.025;
    this.hero.leftLeg.rotation.x = THREE.MathUtils.damp(this.hero.leftLeg.rotation.x, 0, 9, dt);
    this.hero.rightLeg.rotation.x = THREE.MathUtils.damp(this.hero.rightLeg.rotation.x, 0, 9, dt);
    this.hero.leftArm.rotation.x = THREE.MathUtils.damp(this.hero.leftArm.rotation.x, 0, 9, dt);
    this.hero.rightArm.rotation.x = THREE.MathUtils.damp(this.hero.rightArm.rotation.x, 0, 9, dt);
    this.hero.capePivot.rotation.x = 0.08 + Math.sin(this.simTime * 2.4) * 0.05;
  }

  private updatePlayer(dt: number): void {
    if (this.keysHeld.has('ArrowLeft')) this.camYaw += dt * 1.9;
    if (this.keysHeld.has('ArrowRight')) this.camYaw -= dt * 1.9;

    const b = this.settings.bindings;
    const lockedByDialogue = this.dialogue !== null || this.ultimatePromptOpen;
    let inputForward = 0, inputRight = 0;
    if (!lockedByDialogue) {
      if (this.keysHeld.has(b.forward) || this.keysHeld.has('ArrowUp')) inputForward += 1;
      if (this.keysHeld.has(b.backward) || this.keysHeld.has('ArrowDown')) inputForward -= 1;
      if (this.keysHeld.has(b.right)) inputRight += 1;
      if (this.keysHeld.has(b.left)) inputRight -= 1;
    }
    const inputLen = Math.hypot(inputForward, inputRight);
    if (inputLen > 1) { inputForward /= inputLen; inputRight /= inputLen; }

    const fwdX = Math.sin(this.camYaw), fwdZ = Math.cos(this.camYaw);
    const wishX = fwdX * inputForward + -fwdZ * inputRight;
    const wishZ = fwdZ * inputForward + fwdX * inputRight;

    // Live hazard slowdown inside Sunken Mire or Briar Ravine so Greedy's high cost FEELS real!
    const hz = hazardTypeAt(this.playerX, this.playerZ);
    if (hz !== this.currentHazard) {
      this.currentHazard = hz;
      if (hz !== 'none' && this.hazardWarnCooldown <= 0) {
        if (this.gameState.questStage === 'escape') {
          this.escapeHazardHits++;
        }
        this.hazardWarnCooldown = 2.6;
        this.audio.playHazardWarn();
        this.showToast(
          hz === 'mire'
            ? 'Sunken Mire! Heavy mud slows your stride — paved roads cost far less.'
            : 'Briar Ravine! Rough thorny canyon — high danger penalty!',
          3.2,
        );
      }
    }
    if (this.hazardWarnCooldown > 0) this.hazardWarnCooldown -= dt;

    if (this.boostTimeLeftSec > 0) this.boostTimeLeftSec = Math.max(0, this.boostTimeLeftSec - dt);
    const sprinting = !lockedByDialogue && (this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight')) && inputLen > 0.1;
    const hazardSlow = hz === 'none' ? 1.0 : 0.56;
    const roadFactor = roadFactorAt(this.playerX, this.playerZ) > 0.45 || isOnSkybridge(this.playerX, this.playerZ);
    const roadBoost = roadFactor ? 1.12 : 1.0;
    // A* "Starlight Vector" grants +18% Guided Stride speed on optimal roads/bridges!
    const astarBonus =
      this.gameState.questStage === 'escape' && this.gameState.selectedAlgorithm === 'astar' && roadFactor
        ? 1.18
        : 1.0;
    const ringBoost = this.boostTimeLeftSec > 0 ? 1.62 : 1.0;
    const maxSpeed = (sprinting ? 11.4 : 7.6) * hazardSlow * roadBoost * astarBonus * ringBoost;

    this.playerVx = THREE.MathUtils.damp(this.playerVx, wishX * maxSpeed, this.grounded ? 12.0 : 5.2, dt);
    this.playerVz = THREE.MathUtils.damp(this.playerVz, wishZ * maxSpeed, this.grounded ? 12.0 : 5.2, dt);

    const prevX = this.playerX, prevZ = this.playerZ;
    const allowSky = this.gameState.questStage !== 'missions';
    const resolved = resolveWorldCollisions(this.playerX + this.playerVx * dt, this.playerZ + this.playerVz * dt, 0.55, this.colliders, allowSky);
    this.playerX = resolved.x;
    this.playerZ = resolved.z;

    // Firm physical + toast guard on all 3 Ocean Gates while missions remain incomplete
    if (this.gateWarnCooldown > 0) this.gateWarnCooldown -= dt;
    if (this.gameState.questStage === 'missions') {
      for (const g of this.oceanGates) {
        const d = Math.hypot(this.playerX - g.x, this.playerZ - g.z);
        if (d < g.radius + 1.0) {
          const pushAng = Math.atan2(this.playerX - g.x, Math.max(0.15, this.playerZ - g.z));
          this.playerX = g.x + Math.sin(pushAng) * (g.radius + 1.15);
          this.playerZ = g.z + Math.max(1.2, Math.cos(pushAng) * (g.radius + 1.15));
          this.playerVz = Math.max(0, this.playerVz);
          if (this.gateWarnCooldown <= 0) {
            this.gateWarnCooldown = 3.0;
            this.audio.playHazardWarn();
            this.showToast(`${g.label} SEALED! Defeat the remaining robots to unlock the ocean crossings.`, 3.4);
          }
        }
      }
    }

    const horizStep = Math.hypot(this.playerX - prevX, this.playerZ - prevZ);
    this.gameState.distanceTraveled += horizStep;
    if (this.gameState.questStage === 'escape') {
      this.escapeWalkedMeters += horizStep;
    }

    // Wind-Boost Ring pickup check!
    if (this.boostRingGroup.visible) {
      for (const r of this.boostRings) {
        if (r.cooldown > 0) continue;
        if (Math.hypot(this.playerX - r.x, this.playerZ - r.z) < 3.4) {
          r.cooldown = 6.0;
          this.boostTimeLeftSec = 2.6;
          this.boostRingsHit++;
          this.gameState.score += 100;
          this.camTrauma = Math.min(0.4, this.camTrauma + 0.16);
          this.spawnBurst(r.x, r.y, r.z, 24, 0x62f7e0, 5.5);
          this.audio.playCollectShard();
          this.showToast('Wind Boost! +100 pts · Speed Surge!', 1.8);
        }
      }
    }

    // Waypoint Crystal pickup along the active escape route!
    for (const wp of this.waypoints) {
      if (wp.collected) continue;
      if (Math.hypot(this.playerX - wp.x, this.playerZ - wp.z) < 3.2) {
        wp.collected = true;
        wp.group.visible = false;
        this.waypointsHit++;
        this.gameState.score += 75;
        this.spawnBurst(wp.x, wp.y + 1.5, wp.z, 16, 0xffe48c, 4.2);
        this.audio.playCollectShard();
      }
    }

    // Interactive Peace Island Harmony Chimes (pentatonic harp notes!)
    for (const ch of this.peaceDecor.chimes) {
      if (ch.cooldown > 0) continue;
      if (Math.hypot(this.playerX - ch.x, this.playerZ - ch.z) < 2.8) {
        ch.cooldown = 3.5;
        this.gameState.score += 100;
        this.spawnBurst(ch.x, ch.y + 2.75, ch.z, 22, ch.noteIndex % 2 === 0 ? 0xffdf7a : 0x7ef7e6, 4.6);
        this.audio.playHarmonyChime(ch.noteIndex);
        this.showToast('Harmony Chime echoed! +100 pts', 1.8);
      }
    }

    if (this.grounded) this.coyoteTimer = 0.11;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      if (this.coyoteTimer > 0 && !lockedByDialogue) {
        this.playerVy = 9.6;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.scaleX = 0.84; this.scaleY = 1.2;
        this.audio.playJump();
        this.spawnBurst(this.playerX, this.playerY + 0.1, this.playerZ, 6, 0xdfe9cb, 1.8);
      }
    }

    this.playerVy -= 23.5 * dt;
    this.playerY += this.playerVy * dt;
    const groundY = walkableHeightAt(this.playerX, this.playerZ);
    if (this.playerY <= groundY) {
      if (!this.grounded && this.playerVy < -3.5) {
        this.scaleX = 1.2; this.scaleY = 0.8;
        this.camTrauma = Math.min(0.45, this.camTrauma + Math.abs(this.playerVy) * 0.015);
        this.audio.playLand();
        this.spawnBurst(this.playerX, groundY + 0.1, this.playerZ, 7, 0xd4c8a6, 2.0);
      }
      this.playerY = groundY; this.playerVy = 0; this.grounded = true;
    } else if (this.playerY - groundY > 0.18) {
      this.grounded = false;
    }

    const speed = Math.hypot(this.playerVx, this.playerVz);
    if (speed > 0.45) {
      let delta = Math.atan2(this.playerVx, this.playerVz) - this.playerFacingYaw;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      this.playerFacingYaw += delta * (1 - Math.exp(-12 * dt));
    }

    this.scaleX = THREE.MathUtils.damp(this.scaleX, 1.0, 12, dt);
    this.scaleY = THREE.MathUtils.damp(this.scaleY, 1.0, 12, dt);

    if (this.grounded && speed > 0.4) {
      this.walkCyclePhase += horizStep * 2.15;
      const swing = Math.sin(this.walkCyclePhase) * Math.min(1, speed / 7.0);
      this.hero.leftLeg.rotation.x = swing * 0.68;
      this.hero.rightLeg.rotation.x = -swing * 0.68;
      this.hero.leftArm.rotation.x = -swing * 0.56;
      this.hero.rightArm.rotation.x = swing * 0.56;
      this.hero.bodyPivot.position.y = Math.abs(Math.sin(this.walkCyclePhase)) * 0.09;
      this.hero.capePivot.rotation.x = 0.28 + Math.min(0.55, speed * 0.05) + Math.sin(this.simTime * 11) * 0.06;

      const sinVal = Math.sin(this.walkCyclePhase);
      if (Math.sign(sinVal) !== this.lastStepSinSign && Math.abs(sinVal) > 0.4) {
        this.lastStepSinSign = Math.sign(sinVal);
        const surf = isOnBridge(this.playerX, this.playerZ) ? 'wood' : roadFactorAt(this.playerX, this.playerZ) > 0.45 ? 'road' : 'grass';
        this.audio.playFootstep(surf);
      }
    } else if (!this.grounded) {
      this.hero.leftLeg.rotation.x = THREE.MathUtils.damp(this.hero.leftLeg.rotation.x, 0.35, 8, dt);
      this.hero.rightLeg.rotation.x = THREE.MathUtils.damp(this.hero.rightLeg.rotation.x, -0.35, 8, dt);
      this.hero.capePivot.rotation.x = THREE.MathUtils.damp(this.hero.capePivot.rotation.x, 0.68, 7, dt);
    } else {
      this.animateHeroIdle(dt);
    }

    if (this.fireAnimTimer > 0 || this.isAiming || this.isChargingShot) {
      // Crisp raised aim posture for precision shooting
      this.hero.rightArm.rotation.x = -1.42 + (this.fireAnimTimer > 0 ? (0.24 - this.fireAnimTimer) * 0.4 : 0);
      if (this.isAiming) {
        let deltaYaw = this.camYaw - this.playerFacingYaw;
        while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
        while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
        this.playerFacingYaw += deltaYaw * (1 - Math.exp(-16 * dt));
      }
    }

    this.hero.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.hero.root.rotation.y = this.playerFacingYaw;
    this.hero.bodyPivot.scale.set(this.scaleX, this.scaleY, this.scaleX);
    this.hero.shadowMesh.position.y = Math.max(0.025, groundY - this.playerY + 0.03);
    this.hero.shadowMesh.scale.setScalar(THREE.MathUtils.clamp(1 - Math.max(0, this.playerY - groundY) * 0.14, 0.4, 1.0));

    // Check reaching the Peace Sanctuary Portal once escaping!
    const goalNode = this.worldGraph.nodes.get(PEACE_SANCTUARY_NODE_ID);
    if (goalNode && this.gameState.questStage === 'escape') {
      if (Math.hypot(this.playerX - goalNode.x, this.playerZ - goalNode.z) < 6.4) {
        this.arriveAtPeaceSanctuary();
      }
    }

    if (this.interactQueued) {
      this.interactQueued = false;
      this.executeCurrentInteraction();
    }
  }

  private arriveAtPeaceSanctuary(): void {
    this.clearCombatEntities();
    const cmp = compareAllAlgorithms(this.worldGraph, this.escapeStartNodeId, PEACE_SANCTUARY_NODE_ID, {
      expeditionId: 'escape-to-peace',
      expeditionTitle: 'Escape to Peace Sanctuary',
    });
    const algo = this.gameState.selectedAlgorithm;
    const actualTravelSec = Math.max(1, Number((this.gameState.elapsedSeconds - this.escapeStartSeconds).toFixed(1)));
    const summary = {
      chosenAlgorithm: algo,
      actualTravelSec,
      actualWalkedMeters: Math.round(this.escapeWalkedMeters),
      hazardHits: this.escapeHazardHits,
      boostRingsHit: this.boostRingsHit,
      waypointsHit: this.waypointsHit,
      ambushRobotsDefeated: this.ambushRobotsDefeated,
      comparison: cmp,
    };

    this.gameState = completePeaceEscape(this.gameState, summary);
    this.clearWaypoints();
    this.lastComparison = cmp;
    this.activeRouteStats = cmp.results[algo];
    this.targetPeaceBlend = 1.0;
    this.peaceBlend = 0.94;
    this.skyUniforms.uPeace.value = this.peaceBlend;
    this.compareAllInWorld = true;
    this.renderPathVisuals(false);

    this.camTrauma = 0.45;
    const gn = this.worldGraph.nodes.get(PEACE_SANCTUARY_NODE_ID);
    if (gn) {
      this.spawnBurst(gn.x, gn.y + 3.0, gn.z, 44, 0xffe48c, 6.0);
      this.spawnBurst(gn.x, gn.y + 3.0, gn.z, 26, 0x62f7e0, 5.2);
    }

    this.audio.playShrineAwaken();
    this.setPaused(true);
    this.showToast('Welcome to the Peace Sanctuary! Compare what each algorithm would have taken.', 4.5);
    this.callbacks.onShowComparison(cmp, 'expedition');
    if (this.gameState.victorySnapshot) {
      this.callbacks.onVictory(this.gameState.victorySnapshot);
    }
    this.emitHud();
  }

  private updateInteractionTarget(): void {
    let best: ActiveInteractable | null = null;
    let bestDist = Infinity;

    const dElder = Math.hypot(this.playerX - LANDMARK_POSITIONS.elder.x, this.playerZ - LANDMARK_POSITIONS.elder.z);
    if (dElder < 4.8 && dElder < bestDist) {
      bestDist = dElder;
      best = {
        kind: 'npc',
        id: 'elder',
        label: 'Talk to Elder Rowan',
        x: LANDMARK_POSITIONS.elder.x,
        y: walkableHeightAt(LANDMARK_POSITIONS.elder.x, LANDMARK_POSITIONS.elder.z) + 2.35,
        z: LANDMARK_POSITIONS.elder.z,
      };
    }

    for (const shard of this.gameState.shards) {
      if (shard.collected) continue;
      const d = Math.hypot(this.playerX - shard.x, this.playerZ - shard.z);
      if (d < 3.6 && d < bestDist) {
        bestDist = d;
        best = {
          kind: 'shard',
          id: shard.id,
          label: `Collect ${shard.name}`,
          x: shard.x,
          y: walkableHeightAt(shard.x, shard.z) + 2.8,
          z: shard.z,
        };
      }
      if (d < 1.9) this.collectShardById(shard.id);
    }

    for (const st of this.skyTargets) {
      if (st.hit) continue;
      const d = Math.hypot(this.playerX - st.x, this.playerZ - st.z);
      if (d < 4.2 && d < bestDist) {
        bestDist = d;
        best = {
          kind: 'bridge_seal',
          id: st.id,
          label: `Break ${st.name}`,
          x: st.x,
          y: st.y + 3.0,
          z: st.z,
        };
      }
    }

    for (const bz of this.peaceDecor.lanternBraziers) {
      const d = Math.hypot(this.playerX - bz.x, this.playerZ - bz.z);
      if (d < 4.5 && d < bestDist) {
        bestDist = d;
        best = {
          kind: 'lantern',
          id: bz.id,
          label: bz.label,
          x: bz.x,
          y: bz.y + 2.5,
          z: bz.z,
        };
      }
    }

    this.currentTarget = best;
    if (best && !this.dialogue) {
      _proj.set(best.x, best.y, best.z).project(this.camera);
      this.lastInteractPrompt = {
        kind: best.kind,
        label: best.label,
        keyLabel: 'E',
        screenX: THREE.MathUtils.clamp((_proj.x * 0.5 + 0.5) * this.viewportW, 120, this.viewportW - 120),
        screenY: THREE.MathUtils.clamp((-_proj.y * 0.5 + 0.5) * this.viewportH, 90, this.viewportH - 120),
        visible: _proj.z >= -1 && _proj.z <= 1,
      };
    } else {
      this.lastInteractPrompt = null;
    }
  }

  private collectShardById(shardId: string): void {
    const res = collectWayshard(this.gameState, shardId);
    if (!res.collectedShardName) return;
    this.gameState = res.next;
    const rig = this.shardRigs.get(shardId);
    if (rig) {
      rig.crystalGroup.visible = false;
      rig.glowLight.visible = false;
      this.spawnBurst(rig.root.position.x, rig.root.position.y + 1.85, rig.root.position.z, 24, 0xffd76a, 4.4);
    }
    this.camTrauma = Math.min(0.42, this.camTrauma + 0.24);
    this.audio.playCollectShard();
    if (res.justUnlockedUltimate) {
      this.audio.playUltimateReady();
      this.ultimatePromptOpen = true;
      this.showToast('Both Missions Complete! Ultimate Wayfinder Unlocked!', 4.2);
    } else {
      this.showToast(`${res.collectedShardName} secured! (+150 pts · +1 ❤️)`, 3.0);
    }
    this.emitHud();
  }

  private executeCurrentInteraction(): void {
    if (!this.currentTarget) return;
    if (this.currentTarget.kind === 'npc') {
      this.audio.playDialogueTick();
      this.dialogue = getElderDialogue(this.gameState);
      this.emitHud();
    } else if (this.currentTarget.kind === 'shard') {
      this.collectShardById(this.currentTarget.id);
    } else if (this.currentTarget.kind === 'bridge_seal') {
      const st = this.skyTargets.find((t) => t.id === this.currentTarget!.id);
      if (st) this.breakBridgeSeal(st);
    } else if (this.currentTarget.kind === 'lantern') {
      const bz = this.peaceDecor.lanternBraziers.find((b) => b.id === this.currentTarget!.id);
      if (bz) this.launchWishLantern(bz.x, bz.y, bz.z);
    }
  }

  private launchWishLantern(x: number, y: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, y + 1.8, z);
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.34, 0.72, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.92 }),
    );
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xfff8d6 }),
    );
    core.position.y = -0.18;
    g.add(body, core);
    this.lanternGroup.add(g);
    this.floatingLanterns.push({
      mesh: g,
      vy: 1.55 + Math.random() * 0.65,
      vx: (Math.random() - 0.5) * 0.5,
      vz: (Math.random() - 0.5) * 0.5,
      life: 26,
      phase: Math.random() * Math.PI * 2,
    });
    this.gameState.score += 25;
    this.audio.playLanternLaunch();
    this.spawnBurst(x, y + 1.8, z, 14, 0xffe08a, 3.0);
    this.showToast('Sky Lantern launched into the dawn sky! +25 pts', 2.2);
    this.emitHud();
  }

  private updateParticles(dt: number): void {
    const posAttr = this.burstMesh.geometry.attributes.position as THREE.BufferAttribute;
    const colAttr = this.burstMesh.geometry.attributes.color as THREE.BufferAttribute;
    let dirty = false;
    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      const p = this.burstPool[i];
      if (!p.active) continue;
      dirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) { p.active = false; posAttr.setXYZ(i, 0, -100, 0); continue; }
      p.vy -= 5.8 * dt;
      p.px += p.vx * dt; p.py += p.vy * dt; p.pz += p.vz * dt;
      const fade = 1 - p.life / p.maxLife;
      posAttr.setXYZ(i, p.px, p.py, p.pz);
      colAttr.setXYZ(i, p.color.r * fade, p.color.g * fade, p.color.b * fade);
    }
    if (dirty) { posAttr.needsUpdate = true; colAttr.needsUpdate = true; }
  }

  private updateCamera(dt: number, snap: boolean): void {
    if (this.gameState.phase === 'title') {
      const orbitAng = Math.sin(this.simTime * 0.12) * 0.36;
      _v1.set(Math.sin(orbitAng) * 18 + 2.0, 11.2 + Math.sin(this.simTime * 0.25) * 0.65, 44.0 + Math.cos(orbitAng) * 4.5);
      _v2.set(2, 5.2, -16);
      if (snap || !this.cameraInitialized) {
        this.camCurrentPos.copy(_v1); this.camLookTarget.copy(_v2); this.cameraInitialized = true;
      } else {
        this.camCurrentPos.lerp(_v1, 1 - Math.exp(-3.5 * dt));
        this.camLookTarget.lerp(_v2, 1 - Math.exp(-3.5 * dt));
      }
      this.camera.position.copy(this.camCurrentPos);
      this.camera.lookAt(this.camLookTarget);
      return;
    }

    const aiming = this.isAiming;
    const armDist = aiming ? 4.8 : 8.8;
    const shoulderOffset = aiming ? 1.02 : 0.0;
    const rightX = Math.cos(this.camYaw) * shoulderOffset;
    const rightZ = -Math.sin(this.camYaw) * shoulderOffset;
    const tx = this.playerX + rightX;
    const ty = this.playerY + (aiming ? 2.02 : 2.35);
    const tz = this.playerZ + rightZ;
    const horiz = Math.cos(this.camPitch) * armDist;
    const dx = tx - Math.sin(this.camYaw) * horiz;
    const dz = tz - Math.cos(this.camYaw) * horiz;
    let dy = ty + Math.sin(this.camPitch) * armDist + 0.14;
    const camGround = walkableHeightAt(dx, dz);
    if (dy < camGround + 1.15) dy = camGround + 1.15;

    this.camTargetPos.set(dx, dy, dz);
    // Look far downrange when aiming (allows tilting UP cleanly at Sky Beacon Targets!)
    const lookDist = aiming ? 18 : 1.0;
    _v3.set(
      tx + Math.sin(this.camYaw) * Math.cos(this.camPitch) * lookDist,
      ty - Math.sin(this.camPitch) * lookDist,
      tz + Math.cos(this.camYaw) * Math.cos(this.camPitch) * lookDist,
    );
    if (snap || !this.cameraInitialized) {
      this.camCurrentPos.copy(this.camTargetPos); this.camLookTarget.copy(_v3); this.cameraInitialized = true;
    } else {
      const k = aiming ? 14 : 9.5;
      this.camCurrentPos.lerp(this.camTargetPos, 1 - Math.exp(-k * dt));
      this.camLookTarget.lerp(_v3, 1 - Math.exp(-16 * dt));
    }
    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camLookTarget);

    // Unified dynamic FOV: Aim Zoom (42°) > Wind-Boost Surge (66°) > Default (56°)
    const targetFov = aiming ? 42 : this.boostTimeLeftSec > 0 ? 66 : 56;
    if (Math.abs(this.camera.fov - targetFov) > 0.08) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, aiming ? 11 : 7.5, dt);
      this.camera.updateProjectionMatrix();
    }

    if (this.camTrauma > 0) {
      const s = this.camTrauma * this.camTrauma;
      this.camera.rotation.z += Math.sin(this.simTime * 41) * s * 0.04;
      this.camera.rotation.x += Math.cos(this.simTime * 37) * s * 0.03;
      this.camTrauma = Math.max(0, this.camTrauma - dt * 1.45);
    }
  }

  private emitHud(): void {
    const obj = getObjectiveCopy(this.gameState);
    const goalNode = this.worldGraph.nodes.get(this.activeGoalNodeId);
    const markers: MinimapMarker[] = [
      { id: 'player', kind: 'player', x: this.playerX, z: this.playerZ, yaw: this.playerFacingYaw, active: true },
      { id: 'elder', kind: 'npc', x: LANDMARK_POSITIONS.elder.x, z: LANDMARK_POSITIONS.elder.z, active: this.gameState.questStage === 'missions' && !this.gameState.metElder },
      { id: 'shrine', kind: 'shrine', x: LANDMARK_POSITIONS.shrine.x, z: LANDMARK_POSITIONS.shrine.z, active: false },
      { id: 'spire', kind: 'landmark', x: LANDMARK_POSITIONS.stormwatchSpire.x, z: LANDMARK_POSITIONS.stormwatchSpire.z, active: false },
      { id: 'docks', kind: 'landmark', x: LANDMARK_POSITIONS.tidewaterDocks.x, z: LANDMARK_POSITIONS.tidewaterDocks.z, active: false },
      { id: 'citadel', kind: 'landmark', x: LANDMARK_POSITIONS.crownCitadel.x, z: LANDMARK_POSITIONS.crownCitadel.z, active: false },
      { id: 'gardens', kind: 'landmark', x: LANDMARK_POSITIONS.blossomGardens.x, z: LANDMARK_POSITIONS.blossomGardens.z, active: false },
      { id: 'observatory', kind: 'landmark', x: LANDMARK_POSITIONS.skyObservatory.x, z: LANDMARK_POSITIONS.skyObservatory.z, active: false },
      { id: 'harbor', kind: 'landmark', x: LANDMARK_POSITIONS.peaceHarbor.x, z: LANDMARK_POSITIONS.peaceHarbor.z, active: false },
    ];
    if (goalNode) {
      markers.push({ id: 'active-goal', kind: 'beacon', x: goalNode.x, z: goalNode.z, active: true, label: goalNode.label });
    }
    const robotOverlays: RobotHpOverlay[] = [];
    for (const bot of this.robots) {
      if (!bot.alive) continue;
      markers.push({ id: bot.id, kind: 'robot', x: bot.x, z: bot.z, active: true, label: bot.name });
      // Project HP bar onto screen for nearby or damaged robots
      const dist = Math.hypot(bot.x - this.playerX, bot.z - this.playerZ);
      if (dist < 42) {
        _proj.set(bot.x, bot.y + (bot.isBoss ? 4.4 : 2.95), bot.z).project(this.camera);
        if (_proj.z >= -1 && _proj.z <= 1) {
          const sx = (_proj.x * 0.5 + 0.5) * this.viewportW;
          const sy = (-_proj.y * 0.5 + 0.5) * this.viewportH;
          if (sx > 20 && sx < this.viewportW - 20 && sy > 20 && sy < this.viewportH - 20) {
            robotOverlays.push({
              id: bot.id,
              name: bot.name,
              hp: bot.hp,
              maxHp: bot.maxHp,
              isBoss: bot.isBoss,
              screenX: sx,
              screenY: sy,
            });
          }
        }
      }
    }

    const minimapPaths: MinimapPathLine[] = [];
    if (this.lastComparison && (this.gameState.questStage === 'escape' || this.gameState.questStage === 'peace')) {
      const algos: PathfindingAlgorithmId[] = this.compareAllInWorld
        ? ['dijkstra', 'astar', 'greedy']
        : [this.gameState.selectedAlgorithm];
      for (const a of algos) {
        const res = this.lastComparison.results[a];
        const pts = res.nodeIds
          .map((id) => this.worldGraph.nodes.get(id))
          .filter((n): n is NonNullable<typeof n> => Boolean(n))
          .map((n) => ({ x: n.x, z: n.z }));
        minimapPaths.push({ algorithm: a, points: pts, active: a === this.gameState.selectedAlgorithm });
      }
    }

    this.callbacks.onHudUpdate({
      phase: this.gameState.phase,
      questStage: this.gameState.questStage,
      objectiveTitle: obj.title,
      objectiveDetail: obj.detail,
      activeGoalNodeId: this.activeGoalNodeId,
      activeGoalLabel: goalNode?.label ?? this.activeGoalNodeId,
      selectedAlgorithm: this.gameState.selectedAlgorithm,
      compareAllInWorld: this.compareAllInWorld,
      ultimateUnlocked: this.gameState.ultimateUnlocked,
      ultimatePromptOpen: this.ultimatePromptOpen,
      sectorTimeLeftSec: this.gameState.sectorTimeLeftSec,
      sectorTimeMaxSec: this.gameState.sectorTimeMaxSec,
      targetsHit: this.gameState.targetsHit,
      targetsRequired: this.gameState.targetsRequired,
      robotsDefeated: this.gameState.robotsDefeated,
      robotsRequired: this.gameState.robotsRequired,
      bossDefeated: this.gameState.bossDefeated,
      shardsCollected: getCollectedShardCount(this.gameState),
      shardsRequired: this.gameState.shardsRequired,
      totalShards: this.gameState.shards.length,
      aim: {
        isAiming: this.isAiming,
        chargeRatio: this.isChargingShot ? Math.min(1, this.chargeTimeSec / 0.45) : 0,
        targetHover: this.aimTargetHover,
        hitmarkerKind: this.hitmarkerKind,
        hitmarkerTimer: this.hitmarkerTimer,
      },
      boostTimeLeftSec: this.boostTimeLeftSec,
      boostRingsHit: this.boostRingsHit,
      waypointsHit: this.waypointsHit,
      distanceToPeaceMeters: Math.round(
        Math.hypot(this.playerX - PEACE_ISLAND.x, this.playerZ - PEACE_ISLAND.z),
      ),
      activeRouteStats: this.activeRouteStats,
      lastComparison: this.lastComparison,
      escapeSummary: this.gameState.escapeSummary,
      health: this.gameState.health,
      maxHealth: this.gameState.maxHealth,
      energy: Math.round(this.gameState.energy),
      maxEnergy: this.gameState.maxEnergy,
      score: this.gameState.score,
      hazard: this.currentHazard,
      elapsedSeconds: this.gameState.elapsedSeconds,
      distanceTraveled: Math.round(this.gameState.distanceTraveled),
      muted: this.audio.isMuted(),
      musicEnabled: this.audio.isMusicEnabled(),
      regionName: this.gameState.questStage === 'peace' ? 'Peace Sanctuary' : regionNameAt(this.playerX, this.playerZ),
      pointerLocked: this.pointerLocked,
      interactPrompt: this.lastInteractPrompt,
      dialogue: this.dialogue,
      toastMessage: this.toastMessage,
      hitFlash: this.hitFlash,
      peaceBlend: this.peaceBlend,
      robotOverlays,
      minimapMarkers: markers,
      minimapPaths,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.unbindEvents();
    document.exitPointerLock?.();
    this.audio.dispose();
    this.textures.dispose();
    this.clearGroup(this.pathGroup);
    this.clearGroup(this.waveGroup);
    this.clearCombatEntities();
    this.clearSkyTargets();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m.dispose());
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
