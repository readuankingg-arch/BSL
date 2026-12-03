import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ActiveGig,
  BusStandSpec,
  CameraMode,
  ColliderBox,
  ColliderCircle,
  GameHUDState,
  GameMapId,
  GameScreen,
  GameSettings,
  InputState,
  InteractablePoint,
  PlayerRole,
  PlayerSaveData,
  ShopItem,
  TimePhase,
  VehicleKind,
  WeatherMode,
  WorldBounds,
} from './types';
import { createProceduralTextures } from './textures';
import {
  buildMirpurWorld,
  CHUNK_SIZE,
  MirpurWorldResult,
  WORLD_LIMIT,
} from './world/MirpurWorld';
import {
  BUS_STANDS,
  getCareerMissions,
  MIRPUR_INTERACTABLES,
  ROLE_CONFIGS,
} from './world/MirpurData';
import { buildAirportWorld } from './world/AirportWorld';
import { buildKamalapurWorld } from './world/KamalapurWorld';
import {
  AirportOrRailWorldResult,
  TrainControlCommand,
  TrainRideState,
} from './world/WorldInterface';
import { PlayerController } from './entities/PlayerController';
import { DriveableVehicle } from './entities/DriveableVehicle';
import { TrafficAndNPCManager } from './entities/TrafficAndNPCs';
import { WeatherSystem } from './systems/WeatherSystem';
import { BuildingCrowdSystem } from './systems/BuildingCrowdSystem';
import { GameStorage, createInitialSave } from './storage';
import { soundEngine } from './audio';

// Reusable math objects (Zero GC inside render loop)
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camFwdDir = new THREE.Vector3();
const _skyColor = new THREE.Color();
const _fogColor = new THREE.Color();
const _hemiSky = new THREE.Color();
const _hemiGround = new THREE.Color();
const _sunColor = new THREE.Color();
const _dummyObj = new THREE.Object3D();

const SKY_NIGHT = new THREE.Color(0x0b132b);
const SKY_DAWN = new THREE.Color(0xf4a261);
const SKY_DAY = new THREE.Color(0x7cc6fe);
const SKY_DUSK = new THREE.Color(0xe76f51);
const SKY_FOG_DAY = new THREE.Color(0x94a3b8);
const SKY_FOG_NIGHT = new THREE.Color(0x1e293b);
const SKY_RAIN_DAY = new THREE.Color(0x475569);
const SKY_RAIN_NIGHT = new THREE.Color(0x090f1d);
const HEMI_GROUND_DAY = new THREE.Color(0x4a4238);
const HEMI_GROUND_NIGHT = new THREE.Color(0x111827);

const SUN_NIGHT = new THREE.Color(0x7aa2f7);
const SUN_WARM = new THREE.Color(0xffb703);
const SUN_DAY = new THREE.Color(0xfff4d6);

interface DebrisParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function getTimePhase(hour: number): TimePhase {
  if (hour >= 5 && hour < 7) return 'Dawn';
  if (hour >= 7 && hour < 12) return 'Morning';
  if (hour >= 12 && hour < 16.5) return 'Afternoon';
  if (hour >= 16.5 && hour < 18.5) return 'Golden Hour';
  if (hour >= 18.5 && hour < 20) return 'Dusk';
  return 'Night';
}

export interface GameEngineCallbacks {
  onHudUpdate: (state: GameHUDState) => void;
  onInteractPrompt: (point: InteractablePoint) => void;
  onToast: (message: string) => void;
  onContextLost: (lost: boolean) => void;
  onCameraModeChange?: (mode: CameraMode) => void;
  onWeatherModeChange?: (mode: WeatherMode) => void;
}

export class GameEngine {
  private container: HTMLElement;
  private callbacks: GameEngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private currentMapId: GameMapId = 'dhaka';
  private world: MirpurWorldResult | null = null;
  private customWorld: AirportOrRailWorldResult | null = null;
  private player: PlayerController;
  private personalVehicle: DriveableVehicle;
  private activeVehicle: DriveableVehicle | null = null;
  private traffic: TrafficAndNPCManager | null = null;
  private weather: WeatherSystem;
  private buildingCrowds: BuildingCrowdSystem;
  private textures: ReturnType<typeof createProceduralTextures>;
  private envRT: THREE.WebGLRenderTarget;

  private debrisMesh: THREE.InstancedMesh;
  private debrisGeo: THREE.BoxGeometry;
  private debrisMat: THREE.MeshStandardMaterial;
  private debrisPool: DebrisParticle[] = [];

  private screen: GameScreen = 'menu';
  private settings: GameSettings;
  private saveData: PlayerSaveData;
  private activeGig: ActiveGig | null = null;
  private gigCounter = 0;

  private inMetro = false;
  private inTrain = false;
  private activeTrainId: string | null = null;
  private trainKeyCooldown = 0;
  private policeHeat = 0;
  private busPassengers = 0;
  private lastBusStandId: string | null = null;
  private busStandCooldown = 0;
  private cameraShake = 0;
  private cameraYaw = Math.PI * 0.75;
  private cameraPitch = 0.28;
  private cameraDist = 8.6;
  private visibleChunksCount = 0;

  private frameId = 0;
  private disposed = false;
  private lastTimeMs = performance.now();
  private elapsed = 0;
  private hudSyncTimer = 0;
  private autoSaveTimer = 0;

  private input: InputState = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    jumpPressed: false,
    interactPressed: false,
    lookDeltaX: 0,
    lookDeltaY: 0,
  };

  private keysHeld: Record<string, boolean> = {};
  private lastNearbyId: string | null = null;
  private lastNearVehLabel: string | null = null;
  private lastNearBusStandId: string | null = null;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    callbacks: GameEngineCallbacks
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;
    this.saveData = GameStorage.loadSave() ?? createInitialSave('Rahim', 'rickshaw_puller');
    soundEngine.setMuted(this.settings.muted);

    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.settings.quality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x7cc6fe);
    this.scene.fog = new THREE.FogExp2(0x7cc6fe, 0.0045);

    const aspect =
      (container.clientWidth || window.innerWidth) /
      (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.2, 480);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmremGenerator.dispose();

    this.hemiLight = new THREE.HemisphereLight(0xa5d8ff, 0x5c4d3c, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 1.85);
    this.sunLight.position.set(30, 48, 25);
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 140;
    const d = 32;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.world = buildMirpurWorld(this.textures);
    this.scene.add(this.world.worldGroup);

    this.player = new PlayerController(this.textures.contactShadow);
    this.player.setState(
      this.saveData.position.x,
      this.saveData.position.y,
      this.saveData.position.z,
      this.saveData.yaw
    );
    this.scene.add(this.player.group);

    this.personalVehicle = this.buildPersonalVehicle(this.saveData.role);
    this.personalVehicle.setState(
      this.saveData.rickshawPosition.x,
      this.saveData.rickshawPosition.y,
      this.saveData.rickshawPosition.z,
      this.saveData.rickshawYaw
    );
    this.personalVehicle.setOccupied(false);
    this.scene.add(this.personalVehicle.group);

    this.traffic = new TrafficAndNPCManager(this.textures);
    this.scene.add(this.traffic.group);

    this.weather = new WeatherSystem();
    this.scene.add(this.weather.group);

    this.buildingCrowds = new BuildingCrowdSystem(this.world.buildingFootprints);
    this.scene.add(this.buildingCrowds.group);

    this.debrisGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    this.debrisMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.7 });
    this.debrisMesh = new THREE.InstancedMesh(this.debrisGeo, this.debrisMat, 24);
    this.debrisMesh.frustumCulled = false;
    for (let i = 0; i < 24; i++) {
      this.debrisPool.push({ active: false, x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, life: 0 });
      _dummyObj.position.set(0, -10, 0);
      _dummyObj.scale.set(0, 0, 0);
      _dummyObj.updateMatrix();
      this.debrisMesh.setMatrixAt(i, _dummyObj.matrix);
    }
    this.debrisMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.debrisMesh);

    this.applyQualityAndRenderDistance();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.emitHud();
    this.scheduleNextFrame();
  }

  private buildPersonalVehicle(role: PlayerRole): DriveableVehicle {
    const kind = role === 'bus_driver' ? 'bus' : 'rickshaw';
    return new DriveableVehicle({
      kind,
      isPersonal: true,
      canopyTex: this.textures.myRickshawArt,
      contactShadowTex: this.textures.contactShadow,
    });
  }

  private ensurePersonalVehicleMatchesRole(role: PlayerRole) {
    const desiredKind = role === 'bus_driver' ? 'bus' : 'rickshaw';
    if (this.personalVehicle.kind === desiredKind) return;
    if (this.activeVehicle === this.personalVehicle) {
      this.activeVehicle = null;
    }
    this.scene.remove(this.personalVehicle.group);
    this.personalVehicle.dispose();
    this.personalVehicle = this.buildPersonalVehicle(role);
    this.scene.add(this.personalVehicle.group);
  }

  public applySettings(newSettings: GameSettings) {
    const qualityChanged = newSettings.quality !== this.settings.quality;
    const renderChanged = newSettings.renderDistanceChunks !== this.settings.renderDistanceChunks;
    const weatherChanged = newSettings.weatherMode !== this.settings.weatherMode;
    this.settings = { ...newSettings };
    soundEngine.setMuted(newSettings.muted);
    if (qualityChanged || renderChanged || weatherChanged) {
      this.applyQualityAndRenderDistance();
    }
    this.emitHud();
  }

  private applyQualityAndRenderDistance() {
    const quality = this.settings.quality;
    const dpr = window.devicePixelRatio || 1;
    let shadowBounds = 32;

    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.renderer.toneMappingExposure = 1.06;
      this.scene.environmentIntensity = 0.9;
    } else if (quality === 'low') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.renderer.toneMappingExposure = 1.04;
      this.scene.environmentIntensity = 0.78;
    } else if (quality === 'medium') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.radius = 1;
      this.renderer.toneMappingExposure = 1.08;
      this.scene.environmentIntensity = 1.0;
      if (this.sunLight.shadow.mapSize.width !== 1024) {
        this.sunLight.shadow.mapSize.set(1024, 1024);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    } else if (quality === 'high') {
      this.renderer.setPixelRatio(Math.min(dpr, 2.0));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.radius = 1.5;
      this.renderer.toneMappingExposure = 1.1;
      this.scene.environmentIntensity = 1.08;
      shadowBounds = 38;
      if (this.sunLight.shadow.mapSize.width !== 2048) {
        this.sunLight.shadow.mapSize.set(2048, 2048);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    } else {
      // ULTRA REALISTIC PRESET
      this.renderer.setPixelRatio(Math.min(dpr, 2.5));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.radius = 2.2;
      this.renderer.toneMappingExposure = 1.16;
      this.scene.environmentIntensity = 1.35;
      shadowBounds = 54;
      if (this.sunLight.shadow.mapSize.width !== 2048) {
        this.sunLight.shadow.mapSize.set(2048, 2048);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    }

    if (this.sunLight.shadow.camera.right !== shadowBounds) {
      this.sunLight.shadow.camera.left = -shadowBounds;
      this.sunLight.shadow.camera.right = shadowBounds;
      this.sunLight.shadow.camera.top = shadowBounds;
      this.sunLight.shadow.camera.bottom = -shadowBounds;
      this.sunLight.shadow.camera.updateProjectionMatrix();
    }

    // Minecraft-style Render Distance scaling (1..10 chunks)
    const chunks = THREE.MathUtils.clamp(this.settings.renderDistanceChunks, 1, 10);
    const farDist =
      this.currentMapId === 'kamalapur'
        ? Math.max(920, chunks * 260)
        : quality === 'ultra'
        ? Math.max(145, (chunks + 1.5) * CHUNK_SIZE + 85)
        : Math.max(115, chunks * CHUNK_SIZE + 80);
    this.camera.far = farDist;
    this.camera.updateProjectionMatrix();

    this.world?.setQuality(quality);
    this.customWorld?.setQuality(quality);
    this.traffic?.setQuality(quality);
    this.weather.setQuality(quality);
    this.weather.setMode(this.settings.weatherMode);
    this.buildingCrowds.setQuality(quality);
  }

  private getActiveBoxColliders(): ColliderBox[] {
    return this.customWorld ? this.customWorld.boxColliders : this.world!.boxColliders;
  }

  private getActiveCircleColliders(): ColliderCircle[] {
    return this.customWorld ? this.customWorld.circleColliders : this.world!.circleColliders;
  }

  private getActiveWorldLimit(): number {
    return this.customWorld ? this.customWorld.worldLimit : WORLD_LIMIT;
  }

  private getActiveWorldBounds(): number | WorldBounds {
    return this.customWorld?.worldBounds ?? this.getActiveWorldLimit();
  }

  private clampToWorldBounds(x: number, z: number, margin = 0): { x: number; z: number } {
    const b = this.customWorld?.worldBounds;
    if (b) {
      return {
        x: THREE.MathUtils.clamp(x, b.minX + margin, b.maxX - margin),
        z: THREE.MathUtils.clamp(z, b.minZ + margin, b.maxZ - margin),
      };
    }
    const limit = this.getActiveWorldLimit() - margin;
    return {
      x: THREE.MathUtils.clamp(x, -limit, limit),
      z: THREE.MathUtils.clamp(z, -limit, limit),
    };
  }

  private getActiveGroundHeight = (x: number, z: number): number => {
    return this.customWorld ? this.customWorld.getGroundHeight(x, z) : this.world!.getGroundHeight(x, z);
  };

  private getActiveInteractables(): InteractablePoint[] {
    return this.customWorld ? this.customWorld.interactables : MIRPUR_INTERACTABLES;
  }

  private getActiveBusStands(): BusStandSpec[] {
    return this.customWorld ? this.customWorld.busStands : BUS_STANDS;
  }

  private getActiveTrainState(): TrainRideState | null {
    return this.customWorld?.getActiveTrainState?.(this.activeTrainId ?? undefined) ?? null;
  }

  private loadMap(mapId: GameMapId) {
    if (this.currentMapId === mapId && (this.world || this.customWorld)) {
      return;
    }

    if (this.activeVehicle) {
      this.activeVehicle.setOccupied(false);
      this.activeVehicle = null;
    }
    this.inMetro = false;
    this.inTrain = false;
    this.activeTrainId = null;
    soundEngine.stopVehicleEngine();

    if (this.world) {
      this.scene.remove(this.world.worldGroup);
      this.world.dispose();
      this.world = null;
    }
    if (this.customWorld) {
      this.scene.remove(this.customWorld.worldGroup);
      this.customWorld.dispose();
      this.customWorld = null;
    }
    if (this.traffic) {
      this.scene.remove(this.traffic.group);
      this.traffic.dispose();
      this.traffic = null;
    }

    this.scene.remove(this.buildingCrowds.group);
    this.buildingCrowds.dispose();

    this.currentMapId = mapId;

    if (mapId === 'dhaka') {
      this.world = buildMirpurWorld(this.textures);
      this.scene.add(this.world.worldGroup);
      this.traffic = new TrafficAndNPCManager(this.textures);
      this.scene.add(this.traffic.group);
      this.buildingCrowds = new BuildingCrowdSystem(this.world.buildingFootprints);
    } else if (mapId === 'airport') {
      this.customWorld = buildAirportWorld(this.textures);
      this.scene.add(this.customWorld.worldGroup);
      this.buildingCrowds = new BuildingCrowdSystem(this.customWorld.buildingFootprints);
    } else {
      this.customWorld = buildKamalapurWorld(this.textures);
      this.scene.add(this.customWorld.worldGroup);
      this.buildingCrowds = new BuildingCrowdSystem(this.customWorld.buildingFootprints);
    }
    this.scene.add(this.buildingCrowds.group);

    this.camera.far = mapId === 'kamalapur' ? 920 : 480;
    this.camera.updateProjectionMatrix();

    this.applyQualityAndRenderDistance();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  public setScreen(screen: GameScreen) {
    this.screen = screen;
    if (screen !== 'playing') {
      this.clearInputs();
      soundEngine.stopVehicleEngine();
      soundEngine.stopRainAmbience();
    }
  }

  public startNewGame(
    playerName: string,
    role: PlayerRole = 'rickshaw_puller',
    mapId: GameMapId = 'dhaka'
  ) {
    this.loadMap(mapId);
    this.saveData = createInitialSave(playerName, role);
    this.ensurePersonalVehicleMatchesRole(role);
    this.activeGig = null;
    this.activeVehicle = null;
    this.inMetro = false;
    this.inTrain = false;
    this.activeTrainId = null;
    this.policeHeat = 0;
    this.busPassengers = 0;
    this.lastBusStandId = null;
    this.busStandCooldown = 0;
    this.player.group.visible = true;
    this.personalVehicle.setOccupied(false);

    if (this.customWorld) {
      const sp = this.customWorld.spawnPlayerPos;
      const sv = this.customWorld.spawnVehiclePos;
      this.player.setState(sp.x, sp.y, sp.z, sp.yaw);
      this.personalVehicle.setState(sv.x, sv.y, sv.z, sv.yaw);
      this.cameraYaw = sp.yaw + Math.PI;
    } else {
      this.player.setState(
        this.saveData.position.x,
        this.saveData.position.y,
        this.saveData.position.z,
        this.saveData.yaw
      );
      this.personalVehicle.setState(
        this.saveData.rickshawPosition.x,
        this.saveData.rickshawPosition.y,
        this.saveData.rickshawPosition.z,
        this.saveData.rickshawYaw
      );
      this.cameraYaw = this.saveData.yaw + Math.PI;
    }
    this.cameraPitch = 0.28;
    GameStorage.writeSave(this.saveData);
    this.screen = 'playing';
    const mapToast =
      mapId === 'airport'
        ? 'Welcome to Hazrat Shahjalal Int. Airport!'
        : mapId === 'kamalapur'
        ? 'Welcome to Kamalapur Railway Station!'
        : `Started as ${ROLE_CONFIGS[role].title}!`;
    this.callbacks.onToast(mapToast);
    this.emitHud();
  }

  public continueSavedGame(mapId: GameMapId = 'dhaka') {
    this.loadMap(mapId);
    const loaded = GameStorage.loadSave();
    if (loaded) {
      this.saveData = loaded;
      this.ensurePersonalVehicleMatchesRole(loaded.role);
    }
    this.activeVehicle = null;
    this.inMetro = false;
    this.inTrain = false;
    this.activeTrainId = null;
    this.policeHeat = 0;
    this.busPassengers = 0;
    this.lastBusStandId = null;
    this.busStandCooldown = 0;
    this.player.group.visible = true;
    this.personalVehicle.setOccupied(false);

    if (this.customWorld) {
      const sp = this.customWorld.spawnPlayerPos;
      const sv = this.customWorld.spawnVehiclePos;
      this.player.setState(sp.x, sp.y, sp.z, sp.yaw);
      this.personalVehicle.setState(sv.x, sv.y, sv.z, sv.yaw);
      this.cameraYaw = sp.yaw + Math.PI;
    } else if (loaded) {
      this.player.setState(loaded.position.x, loaded.position.y, loaded.position.z, loaded.yaw);
      this.personalVehicle.setState(
        loaded.rickshawPosition.x,
        loaded.rickshawPosition.y,
        loaded.rickshawPosition.z,
        loaded.rickshawYaw
      );
      this.cameraYaw = loaded.yaw + Math.PI;
    }
    this.screen = 'playing';
    this.emitHud();
  }

  public saveGameNow(): boolean {
    if (this.currentMapId === 'dhaka') {
      const activePos = this.getActiveActorPosition();
      this.saveData.position = {
        x: Number(activePos.x.toFixed(2)),
        y: Number(this.inMetro ? 0.16 : activePos.y.toFixed(2)),
        z: Number(activePos.z.toFixed(2)),
      };
      this.saveData.yaw = Number(this.player.yaw.toFixed(3));
      this.saveData.rickshawPosition = {
        x: Number(this.personalVehicle.position.x.toFixed(2)),
        y: Number(this.personalVehicle.position.y.toFixed(2)),
        z: Number(this.personalVehicle.position.z.toFixed(2)),
      };
      this.saveData.rickshawYaw = Number(this.personalVehicle.yaw.toFixed(3));
    }
    const ok = GameStorage.writeSave(this.saveData);
    if (ok) {
      this.callbacks.onToast('Game saved to device storage');
    }
    return ok;
  }

  public setPlayerName(name: string) {
    this.saveData.playerName = name.trim().slice(0, 20) || 'Rahim';
    this.emitHud();
  }

  public cycleCameraMode(): CameraMode {
    const order: CameraMode[] = ['3rd', '1st', '2nd'];
    const next = order[(order.indexOf(this.settings.cameraMode) + 1) % order.length];
    this.settings.cameraMode = next;
    GameStorage.writeSettings(this.settings);
    this.callbacks.onCameraModeChange?.(next);
    soundEngine.playTap();
    this.callbacks.onToast(
      next === '1st' ? '1st Person Camera' : next === '2nd' ? '2nd Person Camera' : '3rd Person Camera'
    );
    this.emitHud();
    return next;
  }

  public cycleWeather() {
    const next = this.weather.cycleWeather();
    this.settings.weatherMode = next;
    GameStorage.writeSettings(this.settings);
    this.callbacks.onWeatherModeChange?.(next);
    soundEngine.playTap();
    const label = next === 'rain' ? 'Monsoon Rain' : next === 'fog' ? 'Dhaka Fog' : 'Sunny Sky';
    this.callbacks.onToast(`Weather: ${label}`);
    this.emitHud();
  }

  public advanceTimeOfDay(hoursDelta: number) {
    this.saveData.timeOfDay = (this.saveData.timeOfDay + hoursDelta) % 24;
    if (this.saveData.timeOfDay < 0) this.saveData.timeOfDay += 24;
    this.emitHud();
  }

  public setTouchJoystick(x: number, y: number) {
    this.input.moveX = x;
    this.input.moveY = y;
  }

  public setTouchSprint(active: boolean) {
    this.input.sprint = active;
  }

  public triggerJump() {
    if (this.inTrain) {
      soundEngine.playTrainHorn();
      return;
    }
    if (this.inMetro) {
      soundEngine.playMetroChime();
      return;
    }
    if (this.activeVehicle) {
      this.activeVehicle.honk();
      return;
    }
    this.input.jumpPressed = true;
  }

  public triggerInteract() {
    this.input.interactPressed = true;
  }

  private findNearestAnyVehicle(): DriveableVehicle | null {
    if (this.inMetro || this.inTrain) return null;
    const px = this.player.position.x;
    const pz = this.player.position.z;

    const pDist = Math.hypot(
      px - this.personalVehicle.position.x,
      pz - this.personalVehicle.position.z
    );
    const reachPersonal = this.personalVehicle.kind === 'bus' ? 4.4 : 3.4;

    let streetNearest: DriveableVehicle | null = null;
    if (this.traffic) {
      streetNearest = this.traffic.findNearestDriveableVehicle(px, pz, 3.6, this.activeVehicle);
    } else if (this.customWorld) {
      let bestSq = 3.6 * 3.6;
      for (let i = 0; i < this.customWorld.streetVehicles.length; i++) {
        const v = this.customWorld.streetVehicles[i];
        if (!v.group.visible || v === this.activeVehicle) continue;
        const dSq = (px - v.position.x) ** 2 + (pz - v.position.z) ** 2;
        if (dSq <= bestSq) {
          bestSq = dSq;
          streetNearest = v;
        }
      }
    }

    if (pDist <= reachPersonal) {
      if (!streetNearest) return this.personalVehicle;
      const sDist = Math.hypot(px - streetNearest.position.x, pz - streetNearest.position.z);
      return pDist <= sDist ? this.personalVehicle : streetNearest;
    }
    return streetNearest;
  }

  public toggleEnterVehicle() {
    if (this.inTrain) {
      this.exitTrain();
      return;
    }
    if (this.inMetro) {
      this.exitMetro();
      return;
    }

    const limit = this.getActiveWorldLimit();
    if (this.activeVehicle) {
      const veh = this.activeVehicle;
      this.activeVehicle = null;
      this.busPassengers = 0;
      this.lastBusStandId = null;
      veh.setOccupied(false);
      soundEngine.stopVehicleEngine();
      this.player.group.visible = true;
      const sideDist = veh.kind === 'bus' ? 2.2 : 1.45;
      const sideX = veh.position.x + Math.cos(veh.yaw) * sideDist;
      const sideZ = veh.position.z - Math.sin(veh.yaw) * sideDist;
      const clamped = this.clampToWorldBounds(sideX, sideZ);
      this.player.setState(
        clamped.x,
        this.getActiveGroundHeight(clamped.x, clamped.z),
        clamped.z,
        veh.yaw
      );
      soundEngine.playTap();
      this.emitHud();
      return;
    }

    const nearest = this.findNearestAnyVehicle();
    if (nearest) {
      nearest.aiControlled = false;
      nearest.speed = 0;
      this.activeVehicle = nearest;
      this.busPassengers = 0;
      this.lastBusStandId = null;
      this.busStandCooldown = 0;
      nearest.setOccupied(true, this.settings.cameraMode === '1st');
      this.player.group.visible = false;
      this.cameraYaw = nearest.yaw + Math.PI;
      nearest.honk();
      this.callbacks.onToast(
        nearest.kind === 'bus' || nearest.kind === 'microbus'
          ? `Driving ${nearest.label}! Stop at Bus Stands to board passengers!`
          : `Driving ${nearest.label}!`
      );
      this.emitHud();
    }
  }

  public summonPersonalVehicle() {
    if (this.activeVehicle || this.inMetro || this.inTrain) return;
    const distAhead = this.personalVehicle.kind === 'bus' ? 4.2 : 2.5;
    const clamped = this.clampToWorldBounds(
      this.player.position.x + Math.sin(this.player.yaw) * distAhead,
      this.player.position.z + Math.cos(this.player.yaw) * distAhead
    );
    this.personalVehicle.setState(
      clamped.x,
      this.getActiveGroundHeight(clamped.x, clamped.z),
      clamped.z,
      this.player.yaw
    );
    this.personalVehicle.honk();
    this.callbacks.onToast(`${this.personalVehicle.label} arrived!`);
    this.emitHud();
  }

  public boardMetro(stationId?: string) {
    if (!this.world || this.inMetro) return;
    if (this.activeVehicle) {
      this.activeVehicle.setOccupied(false);
      this.activeVehicle = null;
    }
    this.busPassengers = 0;
    this.lastBusStandId = null;
    if (stationId) {
      const st = MIRPUR_INTERACTABLES.find((p) => p.id === stationId);
      if (st && Math.abs(this.world.metroState.z - st.position.z) > 35) {
        this.world.summonMetroToStation(stationId);
      }
    }
    this.inMetro = true;
    this.player.group.visible = false;
    this.cameraYaw = this.world.metroState.direction > 0 ? Math.PI : 0;
    soundEngine.playMetroChime();
    this.callbacks.onToast('Boarded Dhaka MRT-6 Metro! Press R or Exit to get off.');
    this.emitHud();
  }

  public exitMetro() {
    if (!this.world || !this.inMetro) return;
    this.inMetro = false;
    soundEngine.stopVehicleEngine();
    const exitZ = THREE.MathUtils.clamp(
      this.world.metroState.z,
      -WORLD_LIMIT + 35,
      WORLD_LIMIT - 35
    );
    const exitX = 12.5;
    this.player.setState(exitX, this.world.getGroundHeight(exitX, exitZ), exitZ, Math.PI / 2);
    this.player.group.visible = true;
    soundEngine.playMetroChime();
    this.callbacks.onToast(`Exited MRT-6 near ${this.world.metroState.stationLabel}`);
    this.emitHud();
  }

  public boardTrain(trainId?: string) {
    if (!this.customWorld || this.currentMapId !== 'kamalapur' || this.inTrain) return;
    if (this.activeVehicle) {
      this.activeVehicle.setOccupied(false);
      this.activeVehicle = null;
    }
    this.busPassengers = 0;
    this.lastBusStandId = null;

    let tr = trainId
      ? this.customWorld.summonTrainToPlatform?.(trainId, this.player.position.x) ??
        this.customWorld.getActiveTrainState?.(trainId) ??
        null
      : this.customWorld.getNearestTrain?.(this.player.position.x, this.player.position.z, 24) ??
        null;

    if (!tr) {
      tr = this.customWorld.summonTrainToPlatform?.(undefined, this.player.position.x) ?? null;
    }
    if (!tr) return;

    this.inTrain = true;
    this.activeTrainId = tr.trainId;
    this.customWorld.setTrainDriver?.(tr.trainId);
    this.player.group.visible = false;
    this.cameraYaw = tr.direction === 1 ? -Math.PI / 2 : Math.PI / 2;
    soundEngine.playTrainHorn();
    this.callbacks.onToast(`Driving ${tr.trainLabel}! Speed 700–2000 km/h`);
    this.emitHud();
  }

  public controlActiveTrain(cmd: TrainControlCommand) {
    if (!this.customWorld || !this.inTrain || !this.activeTrainId) return;
    this.customWorld.controlTrain?.(this.activeTrainId, cmd);
    this.emitHud();
  }

  public exitTrain() {
    if (!this.customWorld || !this.inTrain) return;
    const tr = this.getActiveTrainState();
    this.customWorld.setTrainDriver?.(null);
    this.inTrain = false;
    this.activeTrainId = null;
    soundEngine.stopVehicleEngine();

    // Step safely onto Platform 1 (z = -2) for Intercity or Island Platform 2 (z = -34) for Local
    const rawZ = tr && tr.z < -30 ? -34 : -2;
    const clamped = this.clampToWorldBounds(tr ? tr.x : 0, rawZ, 8);
    this.player.setState(
      clamped.x,
      this.getActiveGroundHeight(clamped.x, clamped.z),
      clamped.z,
      0
    );
    this.player.group.visible = true;
    soundEngine.playTrainHorn();
    this.callbacks.onToast(`Exited ${tr?.trainLabel ?? 'Bangladesh Railway Train'}`);
    this.emitHud();
  }

  public triggerSmashKick() {
    if (this.inMetro || this.inTrain) return;
    const pos = this.getActiveActorPosition();
    const yaw = this.activeVehicle ? this.activeVehicle.yaw : this.player.yaw;
    const vx = Math.sin(yaw) * 8;
    const vz = Math.cos(yaw) * 8;
    const res = this.customWorld
      ? this.customWorld.checkPropSmash(pos.x, pos.y, pos.z, 2.3, vx, vz, 8.5)
      : this.world!.checkPropSmash(pos.x, pos.y, pos.z, 2.3, vx, vz, 8.5);
    if (res.smashedCount > 0) {
      this.handlePropSmashed(res.smashedCount, res.bonusTaka, res.hitPosition);
    } else if (this.activeVehicle) {
      this.activeVehicle.honk();
    } else {
      soundEngine.playTap();
    }
  }

  public addCameraLookDelta(dx: number, dy: number) {
    const sens = this.settings.cameraSensitivity;
    this.cameraYaw -= dx * 0.0055 * sens;
    const minPitch = this.settings.cameraMode === '1st' ? -0.55 : 0.08;
    const maxPitch = this.settings.cameraMode === '1st' ? 0.55 : 1.05;
    this.cameraPitch = THREE.MathUtils.clamp(
      this.cameraPitch + dy * 0.0042 * sens,
      minPitch,
      maxPitch
    );
  }

  public buyShopItem(item: ShopItem): { ok: boolean; reason?: string } {
    if (this.saveData.money < item.price) {
      return { ok: false, reason: `Need ৳${item.price} Taka!` };
    }
    this.saveData.money -= item.price;
    this.saveData.energy = 100;
    this.saveData.inventory[item.id] = (this.saveData.inventory[item.id] || 0) + 1;
    soundEngine.playPurchase();
    this.saveGameNow();
    this.emitHud();
    return { ok: true };
  }

  public payPoliceFine(): boolean {
    if (this.policeHeat <= 0) return false;
    const fine = Math.min(this.saveData.money, 50);
    this.saveData.money -= fine;
    this.policeHeat = 0;
    soundEngine.playCoin();
    this.callbacks.onToast(`Traffic Fine settled (৳${fine}). Drive safely!`);
    this.emitHud();
    return true;
  }

  public acceptGig(): boolean {
    if (this.activeGig) return false;
    const list = getCareerMissions(this.saveData.role);
    const tpl = list[this.gigCounter % list.length];
    this.gigCounter++;
    this.activeGig = {
      ...tpl,
      id: `gig_${Date.now()}`,
    };
    soundEngine.playTap();
    this.callbacks.onToast(`Mission started: ${tpl.title}`);
    this.emitHud();
    return true;
  }

  public completeActiveGigIfTarget(pointId: string): boolean {
    if (!this.activeGig || this.activeGig.targetPointId !== pointId) return false;
    this.saveData.money += this.activeGig.reward;
    this.saveData.energy = 100;
    this.saveData.gigsCompleted += 1;
    const reward = this.activeGig.reward;
    this.activeGig = null;
    soundEngine.playCoin();
    this.callbacks.onToast(`Income earned! +৳${reward} Taka`);
    this.saveGameNow();
    this.emitHud();
    return true;
  }

  private spawnDebrisBurst(x: number, y: number, z: number) {
    let spawned = 0;
    for (let i = 0; i < this.debrisPool.length && spawned < 8; i++) {
      const p = this.debrisPool[i];
      if (!p.active) {
        p.active = true;
        p.x = x + (Math.random() - 0.5) * 0.4;
        p.y = y + 0.2;
        p.z = z + (Math.random() - 0.5) * 0.4;
        p.vx = (Math.random() - 0.5) * 8;
        p.vy = 3.5 + Math.random() * 4.5;
        p.vz = (Math.random() - 0.5) * 8;
        p.life = 0.9;
        spawned++;
      }
    }
  }

  private handlePropSmashed(
    count: number,
    bonusTaka: number,
    hitPos: { x: number; y: number; z: number } | null
  ) {
    this.saveData.propsSmashed += count;
    this.cameraShake = 0.35;
    soundEngine.playSmash();
    if (hitPos) {
      this.spawnDebrisBurst(hitPos.x, hitPos.y, hitPos.z);
    }
    if (bonusTaka > 0) {
      this.saveData.money += bonusTaka;
      this.callbacks.onToast(`Smashed! +৳${bonusTaka} Taka`);
    }
    const prevHeat = this.policeHeat;
    this.policeHeat = Math.min(100, this.policeHeat + count * 28);
    if (prevHeat <= 15 && this.policeHeat > 15) {
      soundEngine.playWhistle();
      this.callbacks.onToast('Traffic Police Alert! Watch out for DMP patrol!');
    }
    this.emitHud();
  }

  private clearInputs() {
    this.keysHeld = {};
    this.input.moveX = 0;
    this.input.moveY = 0;
    this.input.sprint = false;
    this.input.jumpPressed = false;
    this.input.interactPressed = false;
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (this.screen !== 'playing') return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.keysHeld[e.code] = true;
    if (e.code === 'Space' && !e.repeat) this.triggerJump();
    if (e.code === 'KeyE' && !e.repeat) this.input.interactPressed = true;
    if (e.code === 'KeyR' && !e.repeat) this.toggleEnterVehicle();
    if (e.code === 'KeyF' && !e.repeat) this.triggerSmashKick();
    if (e.code === 'KeyV' && !e.repeat) this.cycleCameraMode();
    if (e.code === 'KeyM' && !e.repeat) {
      if (this.inMetro) this.exitMetro();
      else if (this.inTrain) this.exitTrain();
      else {
        const nearby = this.findNearbyInteractable();
        if (nearby?.type === 'metro') this.boardMetro(nearby.id);
        else if (this.currentMapId === 'kamalapur') {
          const nearTr = this.customWorld?.getNearestTrain?.(
            this.player.position.x,
            this.player.position.z,
            18
          );
          if (nearTr || nearby?.type === 'train') {
            this.boardTrain(nearTr?.trainId);
          }
        }
      }
    }
    if (e.code === 'KeyT' && !e.repeat && this.currentMapId === 'kamalapur') {
      if (this.inTrain) this.exitTrain();
      else this.boardTrain();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keysHeld[e.code] = false;
  };

  private handleBlur = () => {
    this.clearInputs();
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = () => {
    this.callbacks.onContextLost(false);
  };

  private getActiveActorPosition(): THREE.Vector3 {
    if (this.inTrain) {
      const tr = this.getActiveTrainState();
      if (tr) {
        _camTarget.set(tr.x, tr.y, tr.z);
        return _camTarget;
      }
    }
    if (this.inMetro && this.world) {
      _camTarget.set(this.world.metroState.x, this.world.metroState.y, this.world.metroState.z);
      return _camTarget;
    }
    if (this.activeVehicle) return this.activeVehicle.position;
    return this.player.position;
  }

  private updateDayNightLighting(hour: number): number {
    const sunAngle = ((hour - 6) / 24) * Math.PI * 2;
    const sunElev = Math.sin(sunAngle);
    const nightFactor = THREE.MathUtils.clamp((-sunElev + 0.1) * 1.4, 0, 1);

    if (hour >= 5 && hour < 7.5) {
      const t = (hour - 5) / 2.5;
      _skyColor.copy(SKY_NIGHT).lerp(SKY_DAWN, Math.min(1, t * 1.6));
      if (t > 0.5) _skyColor.lerp(SKY_DAY, (t - 0.5) * 2);
    } else if (hour >= 7.5 && hour < 16.5) {
      _skyColor.copy(SKY_DAY);
    } else if (hour >= 16.5 && hour < 19.5) {
      const t = (hour - 16.5) / 3.0;
      _skyColor.copy(SKY_DAY).lerp(SKY_DUSK, Math.min(1, t * 1.6));
      if (t > 0.5) _skyColor.lerp(SKY_NIGHT, (t - 0.5) * 2);
    } else {
      _skyColor.copy(SKY_NIGHT);
    }

    // Apply Dynamic Weather tint (Fog & Monsoon Rain)
    const fogFactor = this.weather.fogFactor;
    const rainIntensity = this.weather.rainIntensity;
    if (fogFactor > 0.01) {
      _fogColor.copy(SKY_FOG_DAY).lerp(SKY_FOG_NIGHT, nightFactor * 0.88);
      _skyColor.lerp(_fogColor, fogFactor * 0.65);
    }
    if (rainIntensity > 0.01) {
      _fogColor.copy(SKY_RAIN_DAY).lerp(SKY_RAIN_NIGHT, nightFactor * 0.9);
      _skyColor.lerp(_fogColor, rainIntensity * 0.7);
    }

    (this.scene.background as THREE.Color).copy(_skyColor);
    _fogColor.copy(_skyColor);
    const sceneFog = this.scene.fog as THREE.FogExp2;
    sceneFog.color.copy(_fogColor);

    const chunks = THREE.MathUtils.clamp(this.settings.renderDistanceChunks, 1, 10);
    const baseFog =
      this.currentMapId === 'kamalapur'
        ? Math.max(0.00075, 0.0055 - chunks * 0.00045)
        : Math.max(0.0014, 0.0135 - chunks * 0.00115);
    sceneFog.density = baseFog + fogFactor * 0.0095 + rainIntensity * 0.003;

    const activePos = this.getActiveActorPosition();
    const sunDist = 48;
    const sunX = Math.cos(sunAngle) * sunDist;
    const sunY = Math.max(12, Math.abs(sunElev) * sunDist + 10);
    const sunZ = 22;

    this.sunLight.position.set(activePos.x + sunX, sunY, activePos.z + sunZ);
    this.sunLight.target.position.set(activePos.x, 0, activePos.z);

    if (nightFactor > 0.65) {
      _sunColor.copy(SUN_NIGHT);
      this.sunLight.intensity = 0.55;
    } else if (sunElev < 0.35) {
      _sunColor.copy(SUN_WARM).lerp(SUN_DAY, Math.max(0, sunElev / 0.35));
      this.sunLight.intensity = 1.2 + Math.max(0, sunElev) * 1.2;
    } else {
      _sunColor.copy(SUN_DAY);
      this.sunLight.intensity = 1.85;
    }
    this.sunLight.intensity *= Math.max(0.28, 1 - rainIntensity * 0.55 - fogFactor * 0.25);
    this.sunLight.color.copy(_sunColor);

    _hemiSky.copy(_skyColor);
    _hemiGround.copy(HEMI_GROUND_DAY).lerp(HEMI_GROUND_NIGHT, nightFactor * 0.7 + rainIntensity * 0.2);
    this.hemiLight.color.copy(_hemiSky);
    this.hemiLight.groundColor.copy(_hemiGround);
    this.hemiLight.intensity = Math.max(0.28, 0.75 - nightFactor * 0.35 - rainIntensity * 0.14);

    this.world?.setRainState(rainIntensity);
    this.customWorld?.setRainState(rainIntensity);

    return nightFactor;
  }

  private findNearbyInteractable(): InteractablePoint | null {
    if (this.inMetro || this.inTrain) return null;
    const activePos = this.activeVehicle ? this.activeVehicle.position : this.player.position;
    const list = this.getActiveInteractables();
    let best: InteractablePoint | null = null;
    let bestDistSq = Infinity;

    for (let i = 0; i < list.length; i++) {
      const pt = list[i];
      const dx = activePos.x - pt.position.x;
      const dz = activePos.z - pt.position.z;
      const dSq = dx * dx + dz * dz;
      const rad = this.activeVehicle ? pt.radius + 1.6 : pt.radius;
      if (dSq <= rad * rad && dSq < bestDistSq) {
        best = pt;
        bestDistSq = dSq;
      }
    }
    return best;
  }

  private getDistrictLabel(): string {
    const pos = this.getActiveActorPosition();
    if (this.customWorld) {
      return this.customWorld.getDistrictLabel(pos.x, pos.z);
    }
    const x = pos.x;
    const z = pos.z;

    // Far North & Northeast
    if (z < -1050) return 'Uttara · Sectors 1–18';
    if (x > 340 && z < -650) return 'Airport Area · Bimanbondor';

    // Far South, Southwest & Southeast
    if (z > 1410) return 'Sadarghat · Buriganga';
    if (x > 550 && z > 1150) return 'Jatrabari · Hanif Flyover';
    if (z > 1160) return 'Puran Dhaka · Chawkbazar';
    if (z > 900 && x >= 0 && x <= 680) return 'Motijheel & Paltan';
    if (x > 700 && z > 620) return 'Khilgaon · Taltola';

    // West & Central-South Dhaka
    if (x < -160 && z > 660) return 'Dhanmondi · Lakefront';
    if (x < -300 && z > 240) return 'Mohammadpur · Town Hall';
    if (z > 560 && x >= -160 && x < 700) return 'Farmgate & Tejgaon';
    if (z > 240) return 'Agargaon & Shewrapara';

    // East Dhaka
    if (x > 950) return 'Badda & Rampura';
    if (x > 460) return 'Gulshan & Banani';

    // Mirpur (1–14) & Immediate Surrounding Spokes
    if (z < -560) return 'Mirpur 12 · Pallabi';
    if (z < -300) return 'Pallabi · Mirpur 12';
    if (z < -150) return 'Mirpur 11 Metro';
    if (z < -76) return 'Mirpur 11 Bazar';
    if (z > 150) return 'Kazipara · Mirpur 10 South';
    if (z > 76) return 'South Kazipara · Mirpur';
    if (x < -560) return 'Mirpur 1 · Gabtoli';
    if (x < -280) return 'Mirpur 1 · Mazar Road';
    if (x < -76) return 'Mirpur 2 · Cricket Stadium';
    if (x > 280) return 'Kafrul · Mirpur 14';
    if (x > 76) return 'Mirpur 14 · Lakefront';

    if (Math.hypot(x, z) < 16) return 'Mirpur 10 Golchottor';
    if (z < -18 && Math.abs(x) < 18) return 'Mirpur 10 Metro Station';
    if (Math.abs(x) < 9) return 'Begum Rokeya Sarani';
    if (Math.abs(z) < 9) return 'Mirpur 10 Main Avenue';
    return 'Mirpur 10 · Dhaka';
  }

  private getBusCapacity(kind: VehicleKind | null): number {
    if (kind === 'bus') return 28;
    if (kind === 'microbus') return 12;
    return 0;
  }

  private findNearbyBusStand(x: number, z: number, radius = 11.5): BusStandSpec | null {
    const stands = this.getActiveBusStands();
    let best: BusStandSpec | null = null;
    let bestSq = radius * radius;
    for (let i = 0; i < stands.length; i++) {
      const st = stands[i];
      const dx = x - st.x;
      const dz = z - st.z;
      const dSq = dx * dx + dz * dz;
      if (dSq <= bestSq) {
        best = st;
        bestSq = dSq;
      }
    }
    return best;
  }

  private emitHud() {
    const nearby = this.findNearbyInteractable();
    const nearVeh = this.activeVehicle ? null : this.findNearestAnyVehicle();
    const busStandPos = this.activeVehicle ? this.activeVehicle.position : this.player.position;
    const nearbyBusStand =
      this.inMetro || this.inTrain
        ? null
        : this.findNearbyBusStand(busStandPos.x, busStandPos.z, 11.5);

    const activeTrain = this.getActiveTrainState();
    const nearbyTrain =
      !this.inTrain && !this.activeVehicle && this.customWorld?.getNearestTrain
        ? this.customWorld.getNearestTrain(this.player.position.x, this.player.position.z, 16)
        : null;

    const speedKmh = this.inTrain
      ? Math.round((activeTrain?.speed ?? 0) * 3.6)
      : this.inMetro && this.world
      ? Math.round(this.world.metroState.speed * 3.6)
      : this.activeVehicle
      ? Math.round(Math.abs(this.activeVehicle.speed) * 3.6)
      : this.player.isMoving
      ? this.player.isSprinting
        ? 14
        : 7
      : 0;

    this.callbacks.onHudUpdate({
      mapId: this.currentMapId,
      playerName: this.saveData.playerName,
      role: this.saveData.role,
      money: this.saveData.money,
      energy: 100,
      timeOfDay: this.saveData.timeOfDay,
      dayCount: this.saveData.dayCount,
      timePhase: getTimePhase(this.saveData.timeOfDay),
      weather: this.weather.currentCondition,
      nearbyInteractable: nearby,
      nearbyVehicleKind: nearVeh?.kind ?? null,
      nearbyVehicleLabel: nearVeh?.label ?? null,
      drivingVehicleKind: this.activeVehicle?.kind ?? null,
      busPassengers: this.busPassengers,
      busCapacity: this.getBusCapacity(this.activeVehicle?.kind ?? null),
      nearbyBusStandTitle: nearbyBusStand?.title ?? null,
      inMetro: this.inMetro,
      metroStationLabel: this.world?.metroState.stationLabel ?? 'Mirpur 10 Metro',
      inTrain: this.inTrain,
      trainLabel: activeTrain?.trainLabel ?? 'Suborno Express (Intercity)',
      trainServiceType: activeTrain?.serviceType ?? 'intercity',
      trainNextStop: activeTrain?.nextStationName ?? 'Tejgaon',
      trainCurrentStation: activeTrain?.currentStationName ?? null,
      trainNextStationDistM: activeTrain?.nextStationDistM ?? 0,
      trainRunning: activeTrain?.isRunning ?? false,
      trainTargetSpeedKmh: activeTrain?.targetSpeedKmh ?? 700,
      trainAutoStopStations: activeTrain?.autoStopStations ?? true,
      trainDirection: activeTrain?.direction ?? 1,
      trainPassengers: activeTrain?.passengers ?? 0,
      trainCapacity: activeTrain?.capacity ?? 320,
      nearbyTrainLabel: nearbyTrain?.trainLabel ?? null,
      speedKmh,
      propsSmashed: this.saveData.propsSmashed,
      policeHeat: Math.round(this.policeHeat),
      trafficSignal: this.traffic?.currentSignal ?? 'ns_go',
      cameraMode: this.settings.cameraMode,
      renderDistanceChunks: this.settings.renderDistanceChunks,
      visibleChunksCount: this.visibleChunksCount,
      activeGig: this.activeGig,
      gigsCompleted: this.saveData.gigsCompleted,
      districtLabel: this.getDistrictLabel(),
      isMoving: this.player.isMoving,
      isSprinting: this.player.isSprinting,
    });
  }

  private updateDebris(dt: number) {
    let dirty = false;
    for (let i = 0; i < this.debrisPool.length; i++) {
      const p = this.debrisPool[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummyObj.position.set(0, -10, 0);
        _dummyObj.scale.set(0, 0, 0);
        _dummyObj.updateMatrix();
        this.debrisMesh.setMatrixAt(i, _dummyObj.matrix);
        continue;
      }
      p.vy -= 18 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = Math.max(0.1, p.life);
      _dummyObj.position.set(p.x, p.y, p.z);
      _dummyObj.rotation.set(p.life * 8, p.life * 6, 0);
      _dummyObj.scale.set(s, s, s);
      _dummyObj.updateMatrix();
      this.debrisMesh.setMatrixAt(i, _dummyObj.matrix);
    }
    if (dirty) {
      this.debrisMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateAmbientOrDrivenAudio(dt: number) {
    if (this.screen !== 'playing') {
      soundEngine.stopVehicleEngine();
      return;
    }
    if (this.inTrain) {
      const tr = this.getActiveTrainState();
      soundEngine.updateVehicleEngine('train', Math.min(1, (tr?.speed ?? 0) / 555.56), dt);
      return;
    }
    if (this.inMetro && this.world) {
      soundEngine.updateVehicleEngine('metro', this.world.metroState.speed / 24, dt);
      return;
    }
    if (this.activeVehicle) {
      soundEngine.updateVehicleEngine(
        this.activeVehicle.kind,
        this.activeVehicle.speed / this.activeVehicle.maxForwardSpeed,
        dt
      );
      return;
    }

    // Check closest moving street CNG/Bus/Rickshaw within 15m for live ambient Dhaka traffic sound!
    const vehList = this.traffic
      ? this.traffic.vehicles
      : this.customWorld
      ? this.customWorld.streetVehicles
      : [];
    let closestDist = 15;
    let closestVeh: DriveableVehicle | null = null;
    for (let i = 0; i < vehList.length; i++) {
      const v = vehList[i];
      if (!v.group.visible || !v.aiControlled || v.aiCurrentSpeed < 0.3) continue;
      const d = Math.hypot(
        v.position.x - this.player.position.x,
        v.position.z - this.player.position.z
      );
      if (d < closestDist) {
        closestDist = d;
        closestVeh = v;
      }
    }

    if (closestVeh) {
      const atten = (1 - closestDist / 15) * 0.55;
      soundEngine.updateVehicleEngine(
        closestVeh.kind,
        Math.min(1, closestVeh.aiCurrentSpeed / 9) * atten,
        dt
      );
    } else {
      soundEngine.updateVehicleEngine(null, 0, dt);
    }
  }

  private updateCamera(dt: number) {
    const mode = this.settings.cameraMode;
    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.6);

    const is1st = mode === '1st';
    this.player.setFirstPersonMode(is1st && !this.activeVehicle && !this.inMetro && !this.inTrain);
    if (this.activeVehicle) {
      this.activeVehicle.setOccupied(true, is1st);
    }

    if (is1st) {
      // 1ST PERSON CAMERA
      if (this.inTrain) {
        const tr = this.getActiveTrainState();
        if (tr) {
          _camDesired.set(tr.x + tr.direction * 36.2, tr.y + 0.9, tr.z);
        }
      } else if (this.inMetro && this.world) {
        const ms = this.world.metroState;
        _camDesired.set(ms.x, ms.y + 1.9, ms.z + ms.direction * 14.5);
      } else if (this.activeVehicle) {
        const v = this.activeVehicle;
        _camDesired.set(
          v.position.x + Math.sin(v.yaw) * v.driverEyeOffset.z,
          v.position.y + v.driverEyeOffset.y,
          v.position.z + Math.cos(v.yaw) * v.driverEyeOffset.z
        );
      } else {
        _camDesired.set(
          this.player.position.x,
          this.player.position.y + 1.62,
          this.player.position.z
        );
      }

      if (this.cameraShake > 0) {
        _camDesired.x += (Math.random() - 0.5) * this.cameraShake * 0.4;
        _camDesired.y += (Math.random() - 0.5) * this.cameraShake * 0.3;
      }
      this.camera.position.copy(_camDesired);

      const cosP = Math.cos(this.cameraPitch);
      _camTarget.set(
        _camDesired.x - Math.sin(this.cameraYaw) * cosP * 14,
        _camDesired.y - Math.sin(this.cameraPitch) * 14,
        _camDesired.z - Math.cos(this.cameraYaw) * cosP * 14
      );
      this.camera.lookAt(_camTarget);
      return;
    }

    // 2ND PERSON (Front-facing camera looking back at player) or 3RD PERSON (Follow behind)
    if (this.inTrain) {
      const tr = this.getActiveTrainState();
      if (tr) _camTarget.set(tr.x, tr.y + 1.2, tr.z);
    } else if (this.inMetro && this.world) {
      _camTarget.set(this.world.metroState.x, this.world.metroState.y + 1.5, this.world.metroState.z);
    } else if (this.activeVehicle) {
      _camTarget.set(
        this.activeVehicle.position.x,
        this.activeVehicle.position.y + (this.activeVehicle.kind === 'bus' ? 2.1 : 1.4),
        this.activeVehicle.position.z
      );
    } else {
      _camTarget.set(this.player.position.x, this.player.position.y + 1.5, this.player.position.z);
    }

    const desiredDist = this.inTrain
      ? 36
      : this.inMetro
      ? 22
      : this.activeVehicle
      ? this.activeVehicle.cameraDist
      : 8.5;
    this.cameraDist = THREE.MathUtils.damp(
      this.cameraDist,
      mode === '2nd' ? desiredDist * 0.78 : desiredDist,
      6,
      dt
    );

    const sign = mode === '2nd' ? -1 : 1;
    const horizDist = Math.cos(this.cameraPitch) * this.cameraDist;
    const vertDist = Math.sin(this.cameraPitch) * this.cameraDist;

    _camDesired.set(
      _camTarget.x + Math.sin(this.cameraYaw) * horizDist * sign,
      _camTarget.y + vertDist,
      _camTarget.z + Math.cos(this.cameraYaw) * horizDist * sign
    );

    if (this.cameraShake > 0) {
      _camDesired.x += (Math.random() - 0.5) * this.cameraShake;
      _camDesired.y += (Math.random() - 0.5) * this.cameraShake * 0.6;
    }

    this.camera.position.lerp(_camDesired, 1 - Math.exp(-10 * dt));
    this.camera.lookAt(_camTarget);
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTimeMs) / 1000;
    this.lastTimeMs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsed += dt;

    if (this.screen === 'playing') {
      const hoursPerSec = 0.055 * this.settings.daySpeedMultiplier;
      this.saveData.timeOfDay += dt * hoursPerSec;
      if (this.saveData.timeOfDay >= 24) {
        this.saveData.timeOfDay -= 24;
        this.saveData.dayCount += 1;
      }
    }

    const anchorPos = this.getActiveActorPosition();
    this.weather.update(dt, anchorPos.x, anchorPos.z);
    if (this.screen === 'playing') {
      soundEngine.updateRainAmbience(this.weather.rainIntensity);
    } else {
      soundEngine.stopRainAmbience();
    }

    const nightFactor = this.updateDayNightLighting(this.saveData.timeOfDay);
    this.updateDebris(dt);

    if (this.screen === 'playing') {
      let kx = 0;
      let ky = 0;
      if (this.keysHeld['KeyW'] || this.keysHeld['ArrowUp']) ky += 1;
      if (this.keysHeld['KeyS'] || this.keysHeld['ArrowDown']) ky -= 1;
      if (this.keysHeld['KeyD'] || this.keysHeld['ArrowRight']) kx += 1;
      if (this.keysHeld['KeyA'] || this.keysHeld['ArrowLeft']) kx -= 1;
      if (kx !== 0 && ky !== 0 && !this.activeVehicle) {
        kx *= 0.7071;
        ky *= 0.7071;
      }

      const combinedInput: InputState = {
        moveX: Math.abs(this.input.moveX) > 0.05 ? this.input.moveX : kx,
        moveY: Math.abs(this.input.moveY) > 0.05 ? this.input.moveY : ky,
        sprint:
          this.input.sprint ||
          Boolean(this.keysHeld['ShiftLeft'] || this.keysHeld['ShiftRight']),
        jumpPressed: this.input.jumpPressed,
        interactPressed: this.input.interactPressed,
        lookDeltaX: 0,
        lookDeltaY: 0,
      };
      this.input.jumpPressed = false;

      const boxes = this.getActiveBoxColliders();
      const circles = this.getActiveCircleColliders();
      const groundFn = this.getActiveGroundHeight;
      const worldBounds = this.getActiveWorldBounds();

      if (this.inTrain) {
        const tr = this.getActiveTrainState();
        this.trainKeyCooldown = Math.max(0, this.trainKeyCooldown - dt);
        if (tr && this.activeTrainId && this.trainKeyCooldown <= 0) {
          if (combinedInput.moveY > 0.35) {
            if (!tr.isRunning) {
              this.customWorld?.controlTrain?.(this.activeTrainId, { running: true });
            } else {
              this.customWorld?.controlTrain?.(this.activeTrainId, {
                targetSpeedKmh: Math.min(2000, tr.targetSpeedKmh + 100),
              });
            }
            this.trainKeyCooldown = 0.25;
          } else if (combinedInput.moveY < -0.35) {
            if (tr.targetSpeedKmh > 700 && tr.isRunning) {
              this.customWorld?.controlTrain?.(this.activeTrainId, {
                targetSpeedKmh: Math.max(700, tr.targetSpeedKmh - 100),
              });
            } else {
              this.customWorld?.controlTrain?.(this.activeTrainId, { running: false });
            }
            this.trainKeyCooldown = 0.25;
          }
        }
        if (tr) {
          this.player.position.set(tr.x, tr.y, tr.z);
        }
      } else if (this.inMetro && this.world) {
        // Player riding MRT-6 Metro
        this.player.position.set(
          this.world.metroState.x,
          this.world.metroState.y,
          this.world.metroState.z
        );
      } else if (this.activeVehicle) {
        this.activeVehicle.updatePlayerDrive(
          dt,
          true,
          combinedInput,
          nightFactor,
          boxes,
          circles,
          groundFn,
          worldBounds
        );
        if (this.activeVehicle !== this.personalVehicle) {
          this.personalVehicle.updatePlayerDrive(
            dt,
            false,
            combinedInput,
            nightFactor,
            boxes,
            circles,
            groundFn,
            worldBounds
          );
        }

        this.player.position.copy(this.activeVehicle.position);
        this.player.yaw = this.activeVehicle.yaw;

        // Ram into destructible city props!
        const speedAbs = Math.abs(this.activeVehicle.speed);
        const vx = Math.sin(this.activeVehicle.yaw) * this.activeVehicle.speed;
        const vz = Math.cos(this.activeVehicle.yaw) * this.activeVehicle.speed;
        const smash = this.customWorld
          ? this.customWorld.checkPropSmash(
              this.activeVehicle.position.x,
              this.activeVehicle.position.y,
              this.activeVehicle.position.z,
              this.activeVehicle.radius + 0.2,
              vx,
              vz,
              speedAbs
            )
          : this.world!.checkPropSmash(
              this.activeVehicle.position.x,
              this.activeVehicle.position.y,
              this.activeVehicle.position.z,
              this.activeVehicle.radius + 0.2,
              vx,
              vz,
              speedAbs
            );
        if (smash.smashedCount > 0) {
          this.handlePropSmashed(smash.smashedCount, smash.bonusTaka, smash.hitPosition);
        }
      } else {
        const canSprint = true;
        this.saveData.energy = 100;
        this.player.update(
          dt,
          this.elapsed,
          combinedInput,
          this.cameraYaw,
          boxes,
          circles,
          groundFn,
          canSprint,
          worldBounds
        );
        this.personalVehicle.updatePlayerDrive(
          dt,
          false,
          combinedInput,
          nightFactor,
          boxes,
          circles,
          groundFn,
          worldBounds
        );

        if (this.player.isSprinting) {
          const vx = Math.sin(this.player.yaw) * 8;
          const vz = Math.cos(this.player.yaw) * 8;
          const smash = this.customWorld
            ? this.customWorld.checkPropSmash(
                this.player.position.x,
                this.player.position.y,
                this.player.position.z,
                0.75,
                vx,
                vz,
                8.0
              )
            : this.world!.checkPropSmash(
                this.player.position.x,
                this.player.position.y,
                this.player.position.z,
                0.75,
                vx,
                vz,
                8.0
              );
          if (smash.smashedCount > 0) {
            this.handlePropSmashed(smash.smashedCount, smash.bonusTaka, smash.hitPosition);
          }
        }
      }

      // Bus & Microbus Passenger Boarding & Fare Collection at Bus Stands
      let nearBusStand: BusStandSpec | null = null;
      if (this.activeVehicle && (this.activeVehicle.kind === 'bus' || this.activeVehicle.kind === 'microbus')) {
        this.busStandCooldown = Math.max(0, this.busStandCooldown - dt);
        nearBusStand = this.findNearbyBusStand(
          this.activeVehicle.position.x,
          this.activeVehicle.position.z,
          11.5
        );
        if (
          nearBusStand &&
          Math.abs(this.activeVehicle.speed) < 3.6 &&
          nearBusStand.id !== this.lastBusStandId &&
          this.busStandCooldown <= 0
        ) {
          const cap = this.getBusCapacity(this.activeVehicle.kind);
          let drop = 0;
          let fare = 0;
          if (this.busPassengers > 0) {
            drop = Math.max(1, Math.min(this.busPassengers, 2 + Math.floor(this.busPassengers * 0.45)));
            fare = drop * (this.activeVehicle.kind === 'bus' ? 45 : 65);
            this.busPassengers -= drop;
            this.saveData.money += fare;
          }
          const board = Math.min(cap - this.busPassengers, 4 + (nearBusStand.id.length % 4));
          this.busPassengers += board;
          this.lastBusStandId = nearBusStand.id;
          this.busStandCooldown = 4.0;
          soundEngine.playCoin();
          if (drop > 0 && board > 0) {
            this.callbacks.onToast(
              `Dropped ${drop} (+৳${fare}) & ${board} boarded at ${nearBusStand.title}!`
            );
          } else if (drop > 0) {
            this.callbacks.onToast(`Dropped ${drop} passengers at ${nearBusStand.title} (+৳${fare})!`);
          } else {
            this.callbacks.onToast(
              `${board} passengers boarded your ${this.activeVehicle.kind === 'bus' ? 'Bus' : 'Microbus'} at ${nearBusStand.title}!`
            );
          }
          this.saveGameNow();
          this.emitHud();
        }
      } else if (!this.inMetro && !this.inTrain) {
        const standCheckPos = this.activeVehicle ? this.activeVehicle.position : this.player.position;
        nearBusStand = this.findNearbyBusStand(standCheckPos.x, standCheckPos.z, 11.5);
      }

      const nearby = this.findNearbyInteractable();
      const nearVeh = this.activeVehicle ? null : this.findNearestAnyVehicle();

      if (this.input.interactPressed) {
        this.input.interactPressed = false;
        if (nearby) {
          if (!this.completeActiveGigIfTarget(nearby.id)) {
            this.callbacks.onInteractPrompt(nearby);
          }
        } else if (nearVeh) {
          this.toggleEnterVehicle();
        }
      }

      if (this.policeHeat > 0) {
        this.policeHeat = Math.max(0, this.policeHeat - dt * 4.5);
      }

      const actorPos = this.activeVehicle ? this.activeVehicle.position : this.player.position;
      if (this.traffic) {
        const trafficChunks =
          this.settings.quality === 'ultra'
            ? Math.max(this.settings.renderDistanceChunks + 2, 5)
            : this.settings.renderDistanceChunks;
        const trafficRes = this.traffic.update(
          dt,
          nightFactor,
          actorPos,
          this.personalVehicle.position,
          this.activeVehicle,
          this.policeHeat,
          trafficChunks
        );
        if (trafficRes.caughtByPolice && this.policeHeat > 15) {
          const fine = Math.min(this.saveData.money, 50);
          this.saveData.money -= fine;
          this.policeHeat = 0;
          this.cameraShake = 0.3;
          soundEngine.playWhistle();
          this.callbacks.onToast(`Caught by Traffic Police! Fined ৳${fine} Taka`);
          this.emitHud();
        }
      }

      this.buildingCrowds.update(dt, anchorPos.x, anchorPos.z);
      this.world?.update(dt, this.elapsed, nightFactor, this.activeGig?.targetPointId ?? null);
      this.customWorld?.update(
        dt,
        this.elapsed,
        nightFactor,
        this.activeGig?.targetPointId ?? null,
        this.player.position,
        this.activeVehicle
      );

      if (this.inTrain) {
        const stopEv = this.customWorld?.consumeTrainStationEvent?.();
        if (stopEv) {
          this.saveData.money += stopEv.fareEarned;
          soundEngine.playCoin();
          this.callbacks.onToast(
            `${stopEv.stationName}: Dropped ${stopEv.dropped}, Boarded ${stopEv.boarded} (+৳${stopEv.fareEarned})`
          );
          this.emitHud();
        }
      }

      this.updateCamera(dt);
      this.updateAmbientOrDrivenAudio(dt);

      // Update Minecraft-style directional chunk culling!
      this.camera.getWorldDirection(_camFwdDir);
      this.visibleChunksCount = this.customWorld
        ? this.customWorld.updateChunkVisibility(
            this.camera.position.x,
            this.camera.position.z,
            _camFwdDir.x,
            _camFwdDir.z,
            this.settings.renderDistanceChunks
          )
        : this.world!.updateChunkVisibility(
            this.camera.position.x,
            this.camera.position.z,
            _camFwdDir.x,
            _camFwdDir.z,
            this.settings.renderDistanceChunks
          );

      this.autoSaveTimer += dt;
      if (this.autoSaveTimer >= 25) {
        this.autoSaveTimer = 0;
        this.saveGameNow();
      }

      this.hudSyncTimer += dt;
      const nearbyId = nearby?.id ?? null;
      const nearVehLabel = nearVeh?.label ?? null;
      const nearBusStandId = nearBusStand?.id ?? null;
      if (
        this.hudSyncTimer >= 0.1 ||
        nearbyId !== this.lastNearbyId ||
        nearVehLabel !== this.lastNearVehLabel ||
        nearBusStandId !== this.lastNearBusStandId
      ) {
        this.hudSyncTimer = 0;
        this.lastNearbyId = nearbyId;
        this.lastNearVehLabel = nearVehLabel;
        this.lastNearBusStandId = nearBusStandId;
        this.emitHud();
      }
    } else {
      if (this.traffic) {
        this.traffic.update(
          dt,
          nightFactor,
          this.player.position,
          this.personalVehicle.position,
          null,
          0,
          Math.max(4, this.settings.renderDistanceChunks)
        );
      }
      this.buildingCrowds.update(dt, anchorPos.x, anchorPos.z);
      this.world?.update(dt, this.elapsed, nightFactor, null);
      this.customWorld?.update(dt, this.elapsed, nightFactor, null, this.player.position, null);

      if (this.screen === 'menu') {
        const orbitAngle = this.elapsed * 0.14;
        if (this.customWorld) {
          const mt = this.customWorld.menuCameraTarget;
          const r = this.customWorld.menuCameraOrbitRadius;
          _camTarget.set(mt.x, mt.y, mt.z);
          _camDesired.set(
            mt.x + Math.sin(orbitAngle) * r,
            mt.y + 18 + Math.sin(this.elapsed * 0.25) * 3,
            mt.z + Math.cos(orbitAngle) * r
          );
        } else {
          _camTarget.set(0, 3.2, -6);
          _camDesired.set(
            Math.sin(orbitAngle) * 34,
            15.5 + Math.sin(this.elapsed * 0.25) * 1.5,
            Math.cos(orbitAngle) * 34
          );
        }
        this.camera.position.lerp(_camDesired, 1 - Math.exp(-3 * dt));
        this.camera.lookAt(_camTarget);
      }

      this.camera.getWorldDirection(_camFwdDir);
      this.visibleChunksCount = this.customWorld
        ? this.customWorld.updateChunkVisibility(
            this.camera.position.x,
            this.camera.position.z,
            _camFwdDir.x,
            _camFwdDir.z,
            Math.max(4, this.settings.renderDistanceChunks)
          )
        : this.world!.updateChunkVisibility(
            this.camera.position.x,
            this.camera.position.z,
            _camFwdDir.x,
            _camFwdDir.z,
            Math.max(4, this.settings.renderDistanceChunks)
          );
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private scheduleNextFrame() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose() {
    this.disposed = true;
    soundEngine.stopVehicleEngine();
    soundEngine.stopRainAmbience();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.debrisGeo.dispose();
    this.debrisMat.dispose();
    this.world?.dispose();
    this.customWorld?.dispose();
    this.buildingCrowds.dispose();
    this.player.dispose();
    this.personalVehicle.dispose();
    this.traffic?.dispose();
    this.weather.dispose();
    this.textures.dispose();
    this.envRT.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
