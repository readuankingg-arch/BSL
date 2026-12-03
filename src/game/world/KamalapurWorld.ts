import * as THREE from 'three';
import {
  ColliderBox,
  ColliderCircle,
  GraphicsQuality,
  TrainServiceType,
  VehicleKind,
  WorldBounds,
} from '../types';
import { ProceduralTexturePack } from '../textures';
import { BuildingFootprint } from '../systems/BuildingCrowdSystem';
import { DriveableVehicle } from '../entities/DriveableVehicle';
import { soundEngine } from '../audio';
import {
  KAMALAPUR_BUS_STANDS,
  KAMALAPUR_INTERACTABLES,
  RAIL_STATIONS,
  RailStationSpec,
} from './MapCatalog';
import {
  AirportOrRailWorldResult,
  CustomWorldPropSmash,
  TrainControlCommand,
  TrainRideState,
  TrainStationStopEvent,
} from './WorldInterface';

interface TrainAgent {
  id: string;
  label: string;
  serviceType: TrainServiceType;
  group: THREE.Group;
  headlightMat: THREE.MeshStandardMaterial;
  windowMat: THREE.MeshStandardMaterial;
  trackZ: number;
  x: number;
  direction: 1 | -1;
  speed: number;
  maxSpeed: number;
  dwellTimer: number;
  stoppedAtStation: boolean;
  currentStationIdx: number;
  hasHonkedApproach: boolean;
  lastServedStationIdx: number;
  isPlayerDriven: boolean;
  isRunning: boolean;
  targetSpeedKmh: number;
  autoStopStations: boolean;
  passengers: number;
  capacity: number;
}

interface CorridorChunk {
  centerX: number;
  group: THREE.Group;
}

interface LevelCrossingGate {
  x: number;
  armNorth: THREE.Mesh;
  armSouth: THREE.Mesh;
  redLampMat: THREE.MeshStandardMaterial;
  closedAmount: number;
}

interface RailProp {
  mesh: THREE.Group;
  homeX: number;
  homeY: number;
  homeZ: number;
  homeRotY: number;
  radius: number;
  smashed: boolean;
  vx: number;
  vy: number;
  vz: number;
  rotSpeedX: number;
  rotSpeedZ: number;
  respawnTimer: number;
}

function createStationSignTexture(mainText: string, subText: string, bgHex = '#065f46'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 1024, 192);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 1008, 176);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 38px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(mainText, 512, 70);

  ctx.fillStyle = '#fde68a';
  ctx.font = '600 28px system-ui, sans-serif';
  ctx.fillText(subText, 512, 134);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlatformBoardTexture(name: string, bnName: string, isIntercity: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = isIntercity ? '#065f46' : '#0f766e';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 7;
  ctx.strokeRect(5, 5, 502, 150);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 256, 48);

  ctx.fillStyle = '#fde68a';
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillText(bnName, 256, 98);

  ctx.fillStyle = '#a7f3d0';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText(isIntercity ? 'INTERCITY + LOCAL STOP' : 'LOCAL TRAIN STOP', 256, 136);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates crisp 10-story-per-tile high-rise facade + night emissive textures.
 * When tiled 3x–4x vertically on 64m–130m towers, renders unmistakable 20–40 floor towers!
 */
function createSkyscraperFacadeTextures(
  wallHex: string,
  mullionHex: string,
  glassHex: string,
  repeatY: number
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const ec = document.createElement('canvas');
  ec.width = w;
  ec.height = h;
  const ectx = ec.getContext('2d')!;

  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  const floorsPerTile = 10;
  const cols = 8;
  const floorH = h / floorsPerTile;
  const colW = w / cols;

  for (let f = 0; f < floorsPerTile; f++) {
    const fy = f * floorH;
    // Horizontal concrete slab spandrel
    ctx.fillStyle = mullionHex;
    ctx.fillRect(0, fy, w, 7);

    for (let col = 0; col < cols; col++) {
      const wx = col * colW + 4;
      const wy = fy + 9;
      const ww = colW - 8;
      const wh = floorH - 13;

      ctx.fillStyle = glassHex;
      ctx.fillRect(wx, wy, ww, wh);

      // Subtle sky reflection highlight
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(wx + 2, wy + 2, Math.max(3, ww * 0.35), wh - 4);

      // Lit office/apartment windows for night view
      const hash = (f * 13 + col * 7) % 5;
      if (hash !== 0) {
        ectx.fillStyle = hash === 1 ? '#fde68a' : hash === 2 ? '#bae6fd' : '#fef3c7';
        ectx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      }
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, repeatY);

  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.repeat.set(2, repeatY);

  return { map, emissiveMap };
}

export function buildKamalapurWorld(textures: ProceduralTexturePack): AirportOrRailWorldResult {
  const worldGroup = new THREE.Group();
  const boxColliders: ColliderBox[] = [];
  const circleColliders: ColliderCircle[] = [];
  const buildingFootprints: BuildingFootprint[] = [];
  const streetVehicles: DriveableVehicle[] = [];
  const trains: TrainAgent[] = [];
  const chunks: CorridorChunk[] = [];
  const crossings: LevelCrossingGate[] = [];
  const props: RailProp[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const lastStationX = RAIL_STATIONS[RAIL_STATIONS.length - 1].x; // 46,000m (46km!)
  const worldBounds: WorldBounds = {
    minX: -180,
    maxX: lastStationX + 180,
    minZ: -185,
    maxZ: 136,
  };
  const worldLimit = lastStationX + 180;
  let currentQuality: GraphicsQuality = 'low';

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposables.push(t);
    return t;
  };

  // Cloned per-chunk textures so 1000m highway/grass chunks keep crisp tiling without affecting Mirpur!
  const chunkAsphaltTex = trackTex(textures.asphalt.clone());
  chunkAsphaltTex.repeat.set(26, 2);
  chunkAsphaltTex.needsUpdate = true;

  const chunkGrassTex = trackTex(textures.grass.clone());
  chunkGrassTex.repeat.set(32, 16);
  chunkGrassTex.needsUpdate = true;

  // Shared Corridor Materials
  const grassMat = trackMat(
    new THREE.MeshStandardMaterial({ map: chunkGrassTex, roughness: 0.94, metalness: 0.02 })
  );
  const asphaltMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: chunkAsphaltTex,
      bumpMap: chunkAsphaltTex,
      bumpScale: 0,
      roughness: 0.85,
      metalness: 0.06,
    })
  );
  const ballastMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.95, metalness: 0.04 })
  );
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72, metalness: 0.05 })
  );
  const promenadeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.78, metalness: 0.05 })
  );
  const concourseTileMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.08 })
  );
  const lotusWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38, metalness: 0.08 })
  );
  const terracottaBrickMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.82, metalness: 0.05 })
  );
  const chattogramRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.75, metalness: 0.08 })
  );
  const platformCanopyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.48, metalness: 0.25 })
  );
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.72 })
  );
  const trussMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.78 })
  );
  const railSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.85 })
  );
  const sleeperMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.92 })
  );
  const yellowSafetyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 })
  );
  const whiteLaneMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 })
  );
  const waterMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0e7490, roughness: 0.22, metalness: 0.35 })
  );
  const hillMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.92 })
  );
  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 })
  );
  const barrierRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 })
  );
  const beaconRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.5,
    })
  );
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.16,
      roughness: 0.14,
      metalness: 0.55,
      transparent: true,
      opacity: 0.65,
    })
  );
  const lampBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfde047,
      emissiveIntensity: 0.25,
    })
  );

  // 20–40 Story Skyscraper Materials (4 distinct modern Dhaka/Chattogram high-rise styles)
  const towerStyles = [
    createSkyscraperFacadeTextures('#cbd5e1', '#64748b', '#0f2942', 3),
    createSkyscraperFacadeTextures('#e2e8f0', '#475569', '#1e3a5f', 4),
    createSkyscraperFacadeTextures('#d6d3d1', '#78716c', '#134e4a', 3),
    createSkyscraperFacadeTextures('#b45309', '#78350f', '#1e293b', 3),
  ];
  const skyscraperMats = towerStyles.map((st) => {
    trackTex(st.map);
    trackTex(st.emissiveMap);
    return trackMat(
      new THREE.MeshStandardMaterial({
        map: st.map,
        emissive: 0xffffff,
        emissiveMap: st.emissiveMap,
        emissiveIntensity: 0.12,
        roughness: 0.5,
        metalness: 0.25,
      })
    );
  });

  // 1. Continuous 4 Mainline Rail Tracks Across Entire 46 km Corridor!
  // Track 1 (z = -14): Intercity Eastbound (Kamalapur -> Chattogram)
  // Track 2 (z = -24): Intercity Westbound (Chattogram -> Kamalapur)
  // Track 3 (z = -44): Local/Commuter Eastbound (Kamalapur -> Chattogram)
  // Track 4 (z = -54): Local/Commuter Westbound (Chattogram -> Kamalapur)
  const corridorLen = lastStationX + 600;
  const corridorMidX = lastStationX * 0.5;
  const trackZCoords = [-14, -24, -44, -54];
  trackZCoords.forEach((tz) => {
    [-0.75, 0.75].forEach((rOff) => {
      const rail = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(corridorLen, 0.16, 0.14)),
        railSteelMat
      );
      rail.position.set(corridorMidX, 0.22, tz + rOff);
      worldGroup.add(rail);
    });
  });

  // Shared Geometries Reused Across All 47 Chunks (1000m each)
  const chunkGrassGeo = trackGeo(new THREE.PlaneGeometry(1020, 620));
  const chunkBallastGeo = trackGeo(new THREE.PlaneGeometry(1010, 64));
  const chunkHighwayGeo = trackGeo(new THREE.PlaneGeometry(1010, 36));
  const chunkCityDeckGeo = trackGeo(new THREE.PlaneGeometry(1010, 176));
  const chunkCityAveGeo = trackGeo(new THREE.PlaneGeometry(1010, 14));
  const chunkCityBlvdGeo = trackGeo(new THREE.PlaneGeometry(1010, 12));
  const cityCrossStreetGeo = trackGeo(new THREE.PlaneGeometry(12, 166));
  const dashGeo = trackGeo(new THREE.PlaneGeometry(7.5, 0.42));
  const sleeperGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.14, 2.35));

  // Station shared geometries
  const stationPlatPrimaryGeo = trackGeo(new THREE.BoxGeometry(118, 0.85, 12.5));
  const stationPlatIslandGeo = trackGeo(new THREE.BoxGeometry(118, 0.85, 11.5));
  const stationSafetyEdgeGeo = trackGeo(new THREE.PlaneGeometry(116, 0.5));
  const stationCanopyGeo = trackGeo(new THREE.BoxGeometry(84, 0.3, 10.5));
  const stationColGeo = trackGeo(new THREE.BoxGeometry(0.4, 4.8, 0.4));
  const stationLampGeo = trackGeo(new THREE.BoxGeometry(1.3, 0.14, 0.35));
  const stationBuildingGeo = trackGeo(new THREE.BoxGeometry(28, 6.4, 14));
  const stationPorchGeo = trackGeo(new THREE.BoxGeometry(16, 0.45, 8));
  const stationRampGeo = trackGeo(new THREE.BoxGeometry(28, 0.45, 7));
  const linkRoadGeo = trackGeo(new THREE.PlaneGeometry(14, 52));
  const boardGeo = trackGeo(new THREE.BoxGeometry(6.8, 2.1, 0.28));

  // Roadside trees & hawkers (on South road side)
  const treeTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.35, 3.2, 6));
  const treeCrownGeo = trackGeo(new THREE.ConeGeometry(2.2, 4.4, 7));
  const treeCrownMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.88 }));
  const streetPoleGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.13, 6.4, 6));
  const hawkerColors = [0xef4444, 0xf59e0b, 0x06b6d4, 0x10b981, 0xec4899];
  const hawkerMats = hawkerColors.map((hex) =>
    trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.7 }))
  );
  const hawkerTableGeo = trackGeo(new THREE.BoxGeometry(2.6, 0.9, 1.4));
  const hawkerUmbrellaGeo = trackGeo(new THREE.ConeGeometry(1.75, 0.75, 8));
  const hawkerPostGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 6));

  const facadeTextures = [textures.facadeTeal, textures.facadeWarm, textures.facadeBrick];
  const bldgColors = [0xd6d3d1, 0xbfdbfe, 0xfde68a, 0xe2e8f0, 0xc7d2fe, 0xfecdd3];
  const stationHouseMats = bldgColors.map((col, idx) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: col,
        map: facadeTextures[idx % facadeTextures.length],
        roughness: 0.82,
      })
    )
  );

  // Shared City Mid-Rise Commercial / Apartment Geometries (8–14 stories)
  const cityMidArchetypes = [
    { w: 22, h: 24, d: 16 },
    { w: 24, h: 36, d: 18 },
    { w: 20, h: 18, d: 15 },
  ];
  const cityMidGeos = cityMidArchetypes.map((a) =>
    trackGeo(new THREE.BoxGeometry(a.w, a.h, a.d))
  );
  const cityAwningGeo = trackGeo(new THREE.BoxGeometry(18, 0.42, 3.6));
  const cityDeckMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88, metalness: 0.05 })
  );

  // Shared 20–40 Story High-Rise Geometries (heights: 66m = 20 floors, 84m = 26 floors, 102m = 31 floors, 118m = 36 floors, 130m = 40 floors!)
  const towerArchetypes = [
    { w: 24, h: 66, d: 20 },  // ~20 tola
    { w: 22, h: 84, d: 22 },  // ~26 tola
    { w: 26, h: 102, d: 24 }, // ~31 tola
    { w: 24, h: 118, d: 22 }, // ~36 tola
    { w: 28, h: 130, d: 26 }, // ~40 tola
  ];
  const towerShaftGeos = towerArchetypes.map((a) =>
    trackGeo(new THREE.BoxGeometry(a.w, a.h, a.d))
  );
  const towerCrownGeos = towerArchetypes.map((a) =>
    trackGeo(new THREE.BoxGeometry(a.w * 0.62, 6.5, a.d * 0.62))
  );
  const towerPodiumGeos = towerArchetypes.map((a) =>
    trackGeo(new THREE.BoxGeometry(a.w + 4, 8, a.d + 4))
  );
  const beaconGeo = trackGeo(new THREE.SphereGeometry(0.55, 6, 6));

  // Hero Landmarks inside their chunks:
  const buildKamalapurHeroTerminal = (chunkGroup: THREE.Group) => {
    const forecourtPlaza = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(150, 0.2, 56)),
      concourseTileMat
    );
    forecourtPlaza.position.set(0, 0.1, 44);
    chunkGroup.add(forecourtPlaza);

    const concourseDeck = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(148, 0.45, 36)),
      concourseTileMat
    );
    concourseDeck.position.set(0, 0.225, 34);
    chunkGroup.add(concourseDeck);

    // Iconic 24 Lotus-Vault Concrete Shells!
    const lotusShellGeo = trackGeo(new THREE.CylinderGeometry(9.2, 2.2, 4.8, 8, 1, false));
    const lotusCapGeo = trackGeo(new THREE.BoxGeometry(16.6, 0.45, 13.8));
    const pillarGeo = trackGeo(new THREE.CylinderGeometry(0.48, 0.58, 11.5, 8));

    for (let bx = -56; bx <= 56; bx += 16) {
      for (let bz = 24; bz <= 50; bz += 13) {
        const pillar = new THREE.Mesh(pillarGeo, lotusWhiteMat);
        pillar.position.set(bx, 6.2, bz);
        chunkGroup.add(pillar);

        const shell = new THREE.Mesh(lotusShellGeo, lotusWhiteMat);
        shell.position.set(bx, 11.8, bz);
        shell.rotation.y = Math.PI / 8;
        chunkGroup.add(shell);

        const cap = new THREE.Mesh(lotusCapGeo, lotusWhiteMat);
        cap.position.set(bx, 14.3, bz);
        chunkGroup.add(cap);

        circleColliders.push({ x: bx, z: bz, radius: 0.72, maxY: 12 });
      }
    }

    const hallLeft = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(34, 7.5, 22)),
      terracottaBrickMat
    );
    hallLeft.position.set(-54, 4.2, 36);
    chunkGroup.add(hallLeft);
    boxColliders.push({ minX: -71, maxX: -37, minZ: 25, maxZ: 47, maxY: 8 });

    const hallRight = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(34, 7.5, 22)),
      terracottaBrickMat
    );
    hallRight.position.set(54, 4.2, 36);
    chunkGroup.add(hallRight);
    boxColliders.push({ minX: 37, maxX: 71, minZ: 25, maxZ: 47, maxY: 8 });

    const signTex = trackTex(
      createStationSignTexture(
        'KAMALAPUR RAILWAY STATION',
        'কমলাপুর রেলওয়ে স্টেশন · ঢাকা → চট্টগ্রাম (46 KM)'
      )
    );
    const signBoard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(34, 4.6, 0.8)),
      trackMat(new THREE.MeshBasicMaterial({ map: signTex }))
    );
    signBoard.position.set(0, 12.2, 57.5);
    chunkGroup.add(signBoard);

    const clockTower = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(5.2, 22, 5.2)),
      terracottaBrickMat
    );
    clockTower.position.set(-76, 11, 52);
    chunkGroup.add(clockTower);
    boxColliders.push({ minX: -78.6, maxX: -73.4, minZ: 49.4, maxZ: 54.6, maxY: 22 });

    // Elevated Foot-Overbridge spanning all tracks across to North 20–40 Story Towers!
    const fobDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.4, 0.45, 96)), concreteMat);
    fobDeck.position.set(-44, 6.2, -26);
    chunkGroup.add(fobDeck);
    const southStair = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.4, 0.4, 14)), steelMat);
    southStair.position.set(-44, 3.3, 28);
    southStair.rotation.x = 0.43;
    chunkGroup.add(southStair);
    const northStair = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.4, 0.4, 14)), steelMat);
    northStair.position.set(-44, 3.3, -68);
    northStair.rotation.x = -0.43;
    chunkGroup.add(northStair);
  };

  const buildChattogramHeroTerminal = (chunkGroup: THREE.Group, sx: number) => {
    const plaza = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(150, 0.22, 56)), concourseTileMat);
    plaza.position.set(sx, 0.11, 44);
    chunkGroup.add(plaza);

    const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(142, 0.45, 34)), concourseTileMat);
    deck.position.set(sx, 0.225, 33);
    chunkGroup.add(deck);

    const mainHall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(88, 13, 20)), chattogramRedMat);
    mainHall.position.set(sx, 6.9, 35);
    chunkGroup.add(mainHall);
    boxColliders.push({ minX: sx - 44, maxX: sx - 12, minZ: 25, maxZ: 45, maxY: 14 });
    boxColliders.push({ minX: sx + 12, maxX: sx + 44, minZ: 25, maxZ: 45, maxY: 14 });

    const dome = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(11, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)),
      lotusWhiteMat
    );
    dome.position.set(sx, 13.4, 35);
    chunkGroup.add(dome);

    [-46, 46].forEach((txOff) => {
      const tower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6, 21, 6)), chattogramRedMat);
      tower.position.set(sx + txOff, 10.5, 42);
      chunkGroup.add(tower);
      const cap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(4.4, 4.5, 8)), lotusWhiteMat);
      cap.position.set(sx + txOff, 23, 42);
      chunkGroup.add(cap);
    });

    const ctgSignTex = trackTex(
      createStationSignTexture(
        'CHATTOGRAM RAILWAY STATION',
        'চট্টগ্রাম রেলওয়ে স্টেশন · বন্দর নগরী টার্মিনাল',
        '#7f1d1d'
      )
    );
    const signBoard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(38, 4.8, 0.8)),
      trackMat(new THREE.MeshBasicMaterial({ map: ctgSignTex }))
    );
    signBoard.position.set(sx, 14.5, 46);
    chunkGroup.add(signBoard);
  };

  const buildMeghnaTrussBridge = (chunkGroup: THREE.Group, bridgeCenterX: number) => {
    const river = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(420, 560)), waterMat);
    river.rotation.x = -Math.PI / 2;
    river.position.set(bridgeCenterX, 0.05, -20);
    chunkGroup.add(river);

    // Iconic Bhairab–Ashuganj Meghna Steel Truss Railway Bridge spans across all 4 tracks!
    for (let s = -4; s <= 4; s++) {
      const spanX = bridgeCenterX + s * 42;
      [-8, -29, -49, -60].forEach((rz) => {
        const chordTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(40, 0.8, 0.8)), trussMat);
        chordTop.position.set(spanX, 9.6, rz);
        chunkGroup.add(chordTop);
      });
      const pier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 9.8, 58)), concreteMat);
      pier.position.set(spanX - 20, 4.7, -34);
      chunkGroup.add(pier);
    }

    // Parallel N1 Highway Meghna Road Bridge Deck on the South Road Side!
    const roadBridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(420, 1.4, 38)), concreteMat);
    roadBridge.position.set(bridgeCenterX, 0.65, 92);
    chunkGroup.add(roadBridge);
  };

  // Helper: Populate Full North-Side City ("একদিকে সিটি" — avenues, shops, mid-rises & 20–40 story towers)
  const dummy = new THREE.Object3D();
  const populateNorthCityDistrict = (chunkGroup: THREE.Group, cx: number, chunkIdx: number) => {
    // Urban Concrete City District Base (z = -62 .. -238)
    const cityDeck = new THREE.Mesh(chunkCityDeckGeo, cityDeckMat);
    cityDeck.rotation.x = -Math.PI / 2;
    cityDeck.position.set(cx, 0.018, -150);
    cityDeck.receiveShadow = true;
    chunkGroup.add(cityDeck);

    // City Main Avenue (z = -66 .. -80) & Secondary City Boulevard (z = -120 .. -132)
    const cityAve = new THREE.Mesh(chunkCityAveGeo, asphaltMat);
    cityAve.rotation.x = -Math.PI / 2;
    cityAve.position.set(cx, 0.028, -73);
    cityAve.receiveShadow = true;
    chunkGroup.add(cityAve);

    const cityBlvd = new THREE.Mesh(chunkCityBlvdGeo, asphaltMat);
    cityBlvd.rotation.x = -Math.PI / 2;
    cityBlvd.position.set(cx, 0.028, -126);
    cityBlvd.receiveShadow = true;
    chunkGroup.add(cityBlvd);

    // 4 Northbound City Cross-Streets dividing urban blocks cleanly
    const crossOffsets = [-375, -125, 125, 375];
    for (let c = 0; c < crossOffsets.length; c++) {
      const cs = new THREE.Mesh(cityCrossStreetGeo, asphaltMat);
      cs.rotation.x = -Math.PI / 2;
      cs.position.set(cx + crossOffsets[c], 0.029, -148);
      chunkGroup.add(cs);
    }

    // Instanced White Center Line Dashes along City Main Avenue & Secondary City Boulevard
    const cityDashCount = 52;
    const cityDashInst = new THREE.InstancedMesh(dashGeo, whiteLaneMat, cityDashCount * 2);
    for (let i = 0; i < cityDashCount; i++) {
      const dx = cx - 490 + i * 19;
      dummy.position.set(dx, 0.038, -73);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      cityDashInst.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(dx, 0.038, -126);
      dummy.updateMatrix();
      cityDashInst.setMatrixAt(i * 2 + 1, dummy.matrix);
    }
    cityDashInst.instanceMatrix.needsUpdate = true;
    chunkGroup.add(cityDashInst);

    // City Avenue Streetlights
    for (let k = -450; k <= 450; k += 150) {
      const pole = new THREE.Mesh(streetPoleGeo, steelMat);
      pole.position.set(cx + k, 3.2, -65);
      chunkGroup.add(pole);

      const bulb = new THREE.Mesh(stationLampGeo, lampBulbMat);
      bulb.position.set(cx + k, 6.4, -66.5);
      chunkGroup.add(bulb);
    }

    // 8 Urban Block Slots cleanly positioned between the cross-streets (±375, ±125)
    const blockXs = [-440, -310, -190, -60, 60, 190, 310, 440];

    // Block Row 1 (Avenue-front mixed Commercial Shops/Mid-Rises + 20–40 Story Skyscrapers)
    for (let i = 0; i < blockXs.length; i++) {
      const tx = cx + blockXs[i];
      if (i % 2 === 0) {
        const archIdx = (chunkIdx * 3 + i) % towerArchetypes.length;
        const arch = towerArchetypes[archIdx];
        const matIdx = (chunkIdx + i) % skyscraperMats.length;
        const tz = -102;

        const podium = new THREE.Mesh(towerPodiumGeos[archIdx], concreteMat);
        podium.position.set(tx, 4, tz);
        chunkGroup.add(podium);

        const shaft = new THREE.Mesh(towerShaftGeos[archIdx], skyscraperMats[matIdx]);
        shaft.position.set(tx, arch.h * 0.5, tz);
        chunkGroup.add(shaft);

        const crown = new THREE.Mesh(towerCrownGeos[archIdx], steelMat);
        crown.position.set(tx, arch.h + 3.25, tz);
        chunkGroup.add(crown);

        const awning = new THREE.Mesh(cityAwningGeo, hawkerMats[(chunkIdx + i) % hawkerMats.length]);
        awning.position.set(tx, 4.2, tz + arch.d * 0.5 + 3.2);
        chunkGroup.add(awning);

        if (arch.h >= 100) {
          const beacon = new THREE.Mesh(beaconGeo, beaconRedMat);
          beacon.position.set(tx, arch.h + 7.1, tz);
          chunkGroup.add(beacon);
        }

        boxColliders.push({
          minX: tx - (arch.w * 0.5 + 2),
          maxX: tx + (arch.w * 0.5 + 2),
          minZ: tz - (arch.d * 0.5 + 2),
          maxZ: tz + (arch.d * 0.5 + 2),
          maxY: arch.h + 6,
        });
        buildingFootprints.push({ x: tx, z: tz, w: arch.w + 4, d: arch.d + 4 });
      } else {
        const midIdx = (chunkIdx + i) % cityMidArchetypes.length;
        const mid = cityMidArchetypes[midIdx];
        const tz = -96;

        const bldg = new THREE.Mesh(
          cityMidGeos[midIdx],
          stationHouseMats[(chunkIdx + i) % stationHouseMats.length]
        );
        bldg.position.set(tx, mid.h * 0.5, tz);
        chunkGroup.add(bldg);

        const awning = new THREE.Mesh(
          cityAwningGeo,
          hawkerMats[(chunkIdx + i + 2) % hawkerMats.length]
        );
        awning.position.set(tx, 3.8, tz + mid.d * 0.5 + 1.8);
        chunkGroup.add(awning);

        boxColliders.push({
          minX: tx - mid.w * 0.5,
          maxX: tx + mid.w * 0.5,
          minZ: tz - mid.d * 0.5,
          maxZ: tz + mid.d * 0.5,
          maxY: mid.h,
        });
        buildingFootprints.push({ x: tx, z: tz, w: mid.w, d: mid.d });
      }
    }

    // Block Row 2 (Central Metro District: 26–40 Story Skyscrapers at z = -152)
    for (let j = 0; j < blockXs.length; j++) {
      const archIdx = 1 + ((chunkIdx * 2 + j) % 4);
      const arch = towerArchetypes[archIdx];
      const matIdx = (chunkIdx * 2 + j + 1) % skyscraperMats.length;
      const tx = cx + blockXs[j];
      const tz = -152 - (j % 2) * 6;

      const shaft = new THREE.Mesh(towerShaftGeos[archIdx], skyscraperMats[matIdx]);
      shaft.position.set(tx, arch.h * 0.5, tz);
      chunkGroup.add(shaft);

      const crown = new THREE.Mesh(towerCrownGeos[archIdx], steelMat);
      crown.position.set(tx, arch.h + 3.25, tz);
      chunkGroup.add(crown);

      if (arch.h >= 100) {
        const beacon = new THREE.Mesh(beaconGeo, beaconRedMat);
        beacon.position.set(tx, arch.h + 7.1, tz);
        chunkGroup.add(beacon);
      }

      boxColliders.push({
        minX: tx - arch.w * 0.5,
        maxX: tx + arch.w * 0.5,
        minZ: tz - arch.d * 0.5,
        maxZ: tz + arch.d * 0.5,
        maxY: arch.h,
      });
    }

    // Block Row 3 (Distant Skyline Mega-Towers: 31–40 Stories at z = -198)
    for (let k = 0; k < 5; k++) {
      const archIdx = 2 + ((chunkIdx + k) % 3);
      const arch = towerArchetypes[archIdx];
      const matIdx = (chunkIdx + k * 2) % skyscraperMats.length;
      const tx = cx - 400 + k * 200;
      const tz = -198 - (k % 2) * 8;

      const shaft = new THREE.Mesh(towerShaftGeos[archIdx], skyscraperMats[matIdx]);
      shaft.position.set(tx, arch.h * 0.5, tz);
      chunkGroup.add(shaft);

      const crown = new THREE.Mesh(towerCrownGeos[archIdx], steelMat);
      crown.position.set(tx, arch.h + 3.25, tz);
      chunkGroup.add(crown);
    }
  };

  // Helper: Populate South Highway Base ("1 pase road" — N1 Highway z = 74 .. 110) inside each 1000m chunk
  const populateChunkCorridorBase = (chunkGroup: THREE.Group, cx: number, chunkIdx: number) => {
    const grass = new THREE.Mesh(chunkGrassGeo, grassMat);
    grass.rotation.x = -Math.PI / 2;
    grass.position.set(cx, 0, -55);
    grass.receiveShadow = true;
    chunkGroup.add(grass);

    const ballast = new THREE.Mesh(chunkBallastGeo, ballastMat);
    ballast.rotation.x = -Math.PI / 2;
    ballast.position.set(cx, 0.015, -34);
    ballast.receiveShadow = true;
    chunkGroup.add(ballast);

    // South N1 Highway ("1 pase road": z = 74 .. 110, center = 92)
    const hwy = new THREE.Mesh(chunkHighwayGeo, asphaltMat);
    hwy.rotation.x = -Math.PI / 2;
    hwy.position.set(cx, 0.02, 92);
    hwy.receiveShadow = true;
    chunkGroup.add(hwy);

    // Instanced Center Yellow Divider + Dual White Lane Dashes on this 1000m highway strip
    const centerDashCount = 56;
    const laneDashInst = new THREE.InstancedMesh(dashGeo, yellowSafetyMat, centerDashCount);
    const laneWhiteInst = new THREE.InstancedMesh(dashGeo, whiteLaneMat, centerDashCount * 2);
    for (let i = 0; i < centerDashCount; i++) {
      const dx = cx - 495 + i * 18;
      dummy.position.set(dx, 0.035, 92);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      laneDashInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(dx, 0.035, 82);
      dummy.updateMatrix();
      laneWhiteInst.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(dx, 0.035, 102);
      dummy.updateMatrix();
      laneWhiteInst.setMatrixAt(i * 2 + 1, dummy.matrix);
    }
    laneDashInst.instanceMatrix.needsUpdate = true;
    laneWhiteInst.instanceMatrix.needsUpdate = true;
    chunkGroup.add(laneDashInst);
    chunkGroup.add(laneWhiteInst);

    // Instanced Sleepers across 4 Rail Tracks inside this 1000m chunk
    const sleepersPerTrack = 285;
    const totalSleepers = sleepersPerTrack * 4;
    const sleepers = new THREE.InstancedMesh(sleeperGeo, sleeperMat, totalSleepers);
    let sIdx = 0;
    trackZCoords.forEach((tz) => {
      for (let lx = -496; lx <= 496; lx += 3.5) {
        if (sIdx >= totalSleepers) break;
        dummy.position.set(cx + lx, 0.1, tz);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        sleepers.setMatrixAt(sIdx++, dummy.matrix);
      }
    });
    sleepers.count = sIdx;
    sleepers.instanceMatrix.needsUpdate = true;
    chunkGroup.add(sleepers);

    // Highway Streetlights & Roadside Trees along South Highway Edges (no high-rises on South side!)
    for (let k = -450; k <= 450; k += 150) {
      const pole = new THREE.Mesh(streetPoleGeo, steelMat);
      pole.position.set(cx + k, 3.2, 72.5);
      chunkGroup.add(pole);

      const bulb = new THREE.Mesh(stationLampGeo, lampBulbMat);
      bulb.position.set(cx + k, 6.4, 74);
      chunkGroup.add(bulb);

      const trunk = new THREE.Mesh(treeTrunkGeo, woodMat);
      trunk.position.set(cx + k + 40, 1.6, 114);
      chunkGroup.add(trunk);
      const crown = new THREE.Mesh(treeCrownGeo, treeCrownMat);
      crown.position.set(cx + k + 40, 4.4, 114);
      chunkGroup.add(crown);
    }

    // Chittagong Coastal Green Hills rising behind the North City skyline near Chattogram!
    if (cx >= 39500) {
      for (let h = 0; h < 3; h++) {
        const hill = new THREE.Mesh(
          trackGeo(new THREE.ConeGeometry(85 + h * 20, 75 + (chunkIdx % 3) * 14, 7)),
          hillMat
        );
        hill.position.set(cx - 320 + h * 320, 32, -268 - (h % 2) * 24);
        chunkGroup.add(hill);
      }
    }
  };

  // 2. Build 47 Chunk-Streamed 1000m Corridor Segments (0km .. 46km)
  const stationByX = new Map<number, { spec: RailStationSpec; idx: number }>();
  RAIL_STATIONS.forEach((st, idx) => stationByX.set(st.x, { spec: st, idx }));

  const totalChunks = Math.floor(lastStationX / 1000) + 1; // 47 chunks: 0, 1000, 2000 ... 46000
  for (let cIdx = 0; cIdx < totalChunks; cIdx++) {
    const cx = cIdx * 1000;
    const chunkGroup = new THREE.Group();

    populateChunkCorridorBase(chunkGroup, cx, cIdx);
    populateNorthCityDistrict(chunkGroup, cx, cIdx);

    // Meghna River Steel Truss Rail + Highway Bridge at km 21 (between Bhairab 20km & Ashuganj 22km)
    if (cx === 21000) {
      buildMeghnaTrussBridge(chunkGroup, 21000);
    }

    // Station Facilities on Even Kilometers (0, 2000, 4000, ... 46000)
    const stEntry = stationByX.get(cx);
    if (stEntry) {
      const st = stEntry.spec;
      const stIdx = stEntry.idx;
      const sx = st.x;

      // Raised Primary Platform 1 (z = -2) & Island Platform 2 (z = -34)
      const plat1 = new THREE.Mesh(stationPlatPrimaryGeo, concreteMat);
      plat1.position.set(sx, 0.425, -2);
      chunkGroup.add(plat1);

      const plat2 = new THREE.Mesh(stationPlatIslandGeo, concreteMat);
      plat2.position.set(sx, 0.425, -34);
      chunkGroup.add(plat2);

      [-7.8, 3.8].forEach((ez) => {
        const strip = new THREE.Mesh(stationSafetyEdgeGeo, yellowSafetyMat);
        strip.rotation.x = -Math.PI / 2;
        strip.position.set(sx, 0.86, ez);
        chunkGroup.add(strip);
      });
      [-39.2, -28.8].forEach((ez) => {
        const strip = new THREE.Mesh(stationSafetyEdgeGeo, yellowSafetyMat);
        strip.rotation.x = -Math.PI / 2;
        strip.position.set(sx, 0.86, ez);
        chunkGroup.add(strip);
      });

      [-2, -34].forEach((pz) => {
        const canopy = new THREE.Mesh(stationCanopyGeo, platformCanopyMat);
        canopy.position.set(sx, 5.2, pz);
        chunkGroup.add(canopy);

        for (let px = -36; px <= 36; px += 18) {
          const col = new THREE.Mesh(stationColGeo, steelMat);
          col.position.set(sx + px, 2.9, pz);
          chunkGroup.add(col);
          const bulb = new THREE.Mesh(stationLampGeo, lampBulbMat);
          bulb.position.set(sx + px, 5.02, pz);
          chunkGroup.add(bulb);
        }
      });

      // Official Bilingual Nameplate Boards
      const boardTex = trackTex(createPlatformBoardTexture(st.name, st.bnName, st.isIntercityStop));
      const boardMat = trackMat(new THREE.MeshBasicMaterial({ map: boardTex }));
      [-34, 34].forEach((bx) => {
        const board = new THREE.Mesh(boardGeo, boardMat);
        board.position.set(sx + bx, 3.8, -2);
        chunkGroup.add(board);
      });

      // Concourse Ramp linking Platform 1 to Station Ground
      const ramp = new THREE.Mesh(stationRampGeo, concreteMat);
      ramp.position.set(sx, 0.56, 8);
      chunkGroup.add(ramp);

      if (st.landmark === 'kamalapur') {
        buildKamalapurHeroTerminal(chunkGroup);
      } else if (st.landmark === 'chattogram') {
        buildChattogramHeroTerminal(chunkGroup, sx);
      } else {
        const porch = new THREE.Mesh(stationPorchGeo, concourseTileMat);
        porch.position.set(sx, 0.25, 16);
        chunkGroup.add(porch);

        const bldg = new THREE.Mesh(
          stationBuildingGeo,
          st.isJunction ? terracottaBrickMat : stationHouseMats[stIdx % stationHouseMats.length]
        );
        bldg.position.set(sx - 24, 3.2, 24);
        chunkGroup.add(bldg);
        boxColliders.push({ minX: sx - 38, maxX: sx - 10, minZ: 17, maxZ: 31, maxY: 7 });
        buildingFootprints.push({ x: sx - 24, z: 24, w: 28, d: 14 });
      }

      // Station Link Road connecting Station Forecourt to Parallel South N1 Highway
      const linkRoad = new THREE.Mesh(linkRoadGeo, asphaltMat);
      linkRoad.rotation.x = -Math.PI / 2;
      linkRoad.position.set(sx + 48, 0.025, 48);
      chunkGroup.add(linkRoad);

      // Level Crossing Gates connecting South Highway -> Tracks -> North Tower Promenade
      if (st.hasLevelCrossing) {
        const crossRoad = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(11, 150)), asphaltMat);
        crossRoad.rotation.x = -Math.PI / 2;
        crossRoad.position.set(sx + 64, 0.024, 5);
        chunkGroup.add(crossRoad);

        const postSouth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.6, 2.6, 0.6)), steelMat);
        postSouth.position.set(sx + 58, 1.3, 6);
        chunkGroup.add(postSouth);

        const postNorth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.6, 2.6, 0.6)), steelMat);
        postNorth.position.set(sx + 70, 1.3, -60);
        chunkGroup.add(postNorth);

        const armSouth = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(10.5, 0.25, 0.25)),
          barrierRedMat
        );
        armSouth.position.set(sx + 63.5, 1.8, 6);
        chunkGroup.add(armSouth);

        const armNorth = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(10.5, 0.25, 0.25)),
          barrierRedMat
        );
        armNorth.position.set(sx + 64.5, 1.8, -60);
        chunkGroup.add(armNorth);

        const redLampMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xef4444,
            emissive: 0xef4444,
            emissiveIntensity: 0.2,
          })
        );
        const redLamp = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.35, 8, 8)), redLampMat);
        redLamp.position.set(sx + 58, 2.9, 6);
        chunkGroup.add(redLamp);

        crossings.push({
          x: sx + 64,
          armNorth,
          armSouth,
          redLampMat,
          closedAmount: 0,
        });
      }

      // Footpath Hawker Stalls along Station Forecourt & South Highway Shoulder
      [-16, 16].forEach((hxOff, hIdx) => {
        const hz = 66;
        const table = new THREE.Mesh(hawkerTableGeo, woodMat);
        table.position.set(sx + hxOff, 0.55, hz);
        chunkGroup.add(table);

        const post = new THREE.Mesh(hawkerPostGeo, steelMat);
        post.position.set(sx + hxOff, 1.45, hz);
        chunkGroup.add(post);

        const umb = new THREE.Mesh(
          hawkerUmbrellaGeo,
          hawkerMats[(stIdx + hIdx) % hawkerMats.length]
        );
        umb.position.set(sx + hxOff, 2.45, hz);
        chunkGroup.add(umb);
      });
    }

    worldGroup.add(chunkGroup);
    chunks.push({ centerX: cx, group: chunkGroup });
  }

  // Bus Stand Shelters along the South Highway ("1 pase road")
  KAMALAPUR_BUS_STANDS.forEach((bs) => {
    const shelter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.2, 0.25, 3.0)), platformCanopyMat);
    shelter.position.set(bs.x, 3.1, bs.z);
    shelter.rotation.y = bs.yaw;
    worldGroup.add(shelter);

    const bench = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 0.5, 0.7)), steelMat);
    bench.position.set(bs.x, 0.35, bs.z);
    bench.rotation.y = bs.yaw;
    worldGroup.add(bench);
  });

  // 3. Build 16 Frequent Live Running Bangladesh Railway Trains Across All 4 Tracks (Shared Geometries!)
  const sharedRoofMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.35 })
  );
  const sharedBogieMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7, metalness: 0.45 })
  );
  const sharedWindowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0xfef08a,
      emissiveIntensity: 0.35,
      roughness: 0.15,
    })
  );
  const sharedHeadlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef9c3,
      emissiveIntensity: 1.4,
    })
  );

  const liveryCache = new Map<string, { bodyMat: THREE.Material; stripeMat: THREE.Material }>();
  const getLiveryMats = (primaryHex: number, stripeHex: number) => {
    const key = `${primaryHex}_${stripeHex}`;
    let found = liveryCache.get(key);
    if (!found) {
      found = {
        bodyMat: trackMat(
          new THREE.MeshStandardMaterial({ color: primaryHex, roughness: 0.42, metalness: 0.22 })
        ),
        stripeMat: trackMat(
          new THREE.MeshStandardMaterial({ color: stripeHex, roughness: 0.45 })
        ),
      };
      liveryCache.set(key, found);
    }
    return found;
  };

  const locoBodyGeo = trackGeo(new THREE.BoxGeometry(15.5, 3.3, 3.15));
  const locoStripeGeo = trackGeo(new THREE.BoxGeometry(15.6, 0.45, 3.2));
  const locoRoofGeo = trackGeo(new THREE.BoxGeometry(14.8, 0.4, 2.85));
  const cabWinGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.9, 2.5));
  const hlGeo = trackGeo(new THREE.BoxGeometry(0.2, 0.38, 0.38));
  const locoBogieGeo = trackGeo(new THREE.BoxGeometry(3.6, 0.75, 2.4));
  const coachBodyGeo = trackGeo(new THREE.BoxGeometry(16.8, 3.2, 3.1));
  const coachStripeGeo = trackGeo(new THREE.BoxGeometry(16.9, 0.42, 3.16));
  const coachRoofGeo = trackGeo(new THREE.BoxGeometry(16.4, 0.35, 2.8));
  const winStripGeo = trackGeo(new THREE.BoxGeometry(14.2, 0.88, 3.16));
  const doorGeo = trackGeo(new THREE.BoxGeometry(0.95, 2.1, 3.18));
  const coachBogieGeo = trackGeo(new THREE.BoxGeometry(3.2, 0.7, 2.35));
  const couplerGeo = trackGeo(new THREE.BoxGeometry(1.5, 2.2, 2.0));

  const createTrainConsist = (
    id: string,
    label: string,
    serviceType: TrainServiceType,
    trackZ: number,
    startStationIdx: number,
    direction: 1 | -1,
    primaryHex: number,
    stripeHex: number,
    targetSpeedKmh: number
  ): TrainAgent => {
    const group = new THREE.Group();
    const { bodyMat, stripeMat } = getLiveryMats(primaryHex, stripeHex);

    const locoX = 28;
    const locoBody = new THREE.Mesh(locoBodyGeo, bodyMat);
    locoBody.position.set(locoX, 2.25, 0);
    group.add(locoBody);

    const locoStripe = new THREE.Mesh(locoStripeGeo, stripeMat);
    locoStripe.position.set(locoX, 1.55, 0);
    group.add(locoStripe);

    const locoRoof = new THREE.Mesh(locoRoofGeo, sharedRoofMat);
    locoRoof.position.set(locoX, 4.05, 0);
    group.add(locoRoof);

    const cabWindshield = new THREE.Mesh(cabWinGeo, sharedWindowMat);
    cabWindshield.position.set(locoX + 7.75, 2.9, 0);
    group.add(cabWindshield);

    [-0.8, 0.8].forEach((hz) => {
      const hl = new THREE.Mesh(hlGeo, sharedHeadlightMat);
      hl.position.set(locoX + 7.8, 1.75, hz);
      group.add(hl);
    });

    [-4.8, 4.8].forEach((bx) => {
      const bogie = new THREE.Mesh(locoBogieGeo, sharedBogieMat);
      bogie.position.set(locoX + bx, 0.55, 0);
      group.add(bogie);
    });

    const coachCount = serviceType === 'intercity' ? 5 : 4;
    for (let c = 0; c < coachCount; c++) {
      const cx = 10 - c * 18.2;
      const coach = new THREE.Mesh(coachBodyGeo, bodyMat);
      coach.position.set(cx, 2.25, 0);
      group.add(coach);

      const cStripe = new THREE.Mesh(coachStripeGeo, stripeMat);
      cStripe.position.set(cx, 1.5, 0);
      group.add(cStripe);

      const cRoof = new THREE.Mesh(coachRoofGeo, sharedRoofMat);
      cRoof.position.set(cx, 3.98, 0);
      group.add(cRoof);

      const winStrip = new THREE.Mesh(winStripGeo, sharedWindowMat);
      winStrip.position.set(cx, 2.55, 0);
      group.add(winStrip);

      [-7.2, 7.2].forEach((dx) => {
        const door = new THREE.Mesh(doorGeo, sharedRoofMat);
        door.position.set(cx + dx, 1.9, 0);
        group.add(door);
      });

      [-5.5, 5.5].forEach((bx) => {
        const bogie = new THREE.Mesh(coachBogieGeo, sharedBogieMat);
        bogie.position.set(cx + bx, 0.55, 0);
        group.add(bogie);
      });

      const coupler = new THREE.Mesh(couplerGeo, sharedBogieMat);
      coupler.position.set(cx + 9.1, 2.05, 0);
      group.add(coupler);
    }

    const startX = RAIL_STATIONS[startStationIdx].x;
    group.position.set(startX, 0.12, trackZ);
    group.rotation.y = direction === 1 ? 0 : Math.PI;
    worldGroup.add(group);

    const capacity = serviceType === 'intercity' ? 320 : 220;
    return {
      id,
      label,
      serviceType,
      group,
      headlightMat: sharedHeadlightMat,
      windowMat: sharedWindowMat,
      trackZ,
      x: startX,
      direction,
      speed: 0,
      maxSpeed: targetSpeedKmh / 3.6,
      dwellTimer: startStationIdx === 0 ? 4.5 : 0.6 + (startStationIdx % 4) * 0.5,
      stoppedAtStation: true,
      currentStationIdx: startStationIdx,
      hasHonkedApproach: false,
      lastServedStationIdx: startStationIdx,
      isPlayerDriven: false,
      isRunning: true,
      targetSpeedKmh,
      autoStopStations: true,
      passengers: Math.round(capacity * (0.28 + ((startStationIdx % 3) * 0.12))),
      capacity,
    };
  };

  // High-frequency 16-train Bangladesh Railway timetable across all 4 tracks!
  // Track 1 (Eastbound Intercity): 0, 6, 12, 18
  trains.push(createTrainConsist('suborno_express', 'Suborno Express (Intercity)', 'intercity', -14, 0, 1, 0x047857, 0xdc2626, 180));
  trains.push(createTrainConsist('turna_express', 'Turna Nishitha (Intercity)', 'intercity', -14, 6, 1, 0x047857, 0xfacc15, 165));
  trains.push(createTrainConsist('mahanagar_provati', 'Mahanagar Provati (Intercity)', 'intercity', -14, 12, 1, 0x065f46, 0xdc2626, 175));
  trains.push(createTrainConsist('coxsbazar_express', 'Cox’s Bazar Express (Intercity)', 'intercity', -14, 18, 1, 0x047857, 0xf8fafc, 190));

  // Track 2 (Westbound Intercity): 1 (arriving Kamalapur shortly!), 7, 13, 19
  trains.push(createTrainConsist('sonar_bangla', 'Sonar Bangla Express (Intercity)', 'intercity', -24, 1, -1, 0x065f46, 0xfacc15, 180));
  trains.push(createTrainConsist('mahanagar_godhuli', 'Mahanagar Godhuli (Intercity)', 'intercity', -24, 7, -1, 0x047857, 0xdc2626, 170));
  trains.push(createTrainConsist('parjatak_express', 'Parjatak Express (Intercity)', 'intercity', -24, 13, -1, 0x065f46, 0xf8fafc, 185));
  trains.push(createTrainConsist('chattogram_intercity', 'Padma–Chattogram IC (Intercity)', 'intercity', -24, 21, -1, 0x047857, 0xfacc15, 175));

  // Track 3 (Eastbound Local/Commuter): 0, 5, 11, 17
  trains.push(createTrainConsist('karnafuli_local', 'Karnafuli Commuter (Local)', 'local', -44, 0, 1, 0x1d4ed8, 0xfacc15, 140));
  trains.push(createTrainConsist('cumilla_demu', 'Dhaka–Cumilla Commuter (Local)', 'local', -44, 5, 1, 0x0f766e, 0xfacc15, 135));
  trains.push(createTrainConsist('laksam_local', 'Laksam Mail (Local)', 'local', -44, 11, 1, 0x1d4ed8, 0xf8fafc, 130));
  trains.push(createTrainConsist('feni_commuter', 'Feni Express Local (Local)', 'local', -44, 17, 1, 0x0369a1, 0xfacc15, 135));

  // Track 4 (Westbound Local/Commuter): 2, 8, 14, 22
  trains.push(createTrainConsist('chattala_local', 'Chattala Local (Local)', 'local', -54, 2, -1, 0x0f766e, 0xf8fafc, 135));
  trains.push(createTrainConsist('akhaura_mail', 'Akhaura Mail (Local)', 'local', -54, 8, -1, 0x1d4ed8, 0xfacc15, 130));
  trains.push(createTrainConsist('pahartali_shuttle', 'Pahartali Shuttle (Local)', 'local', -54, 14, -1, 0x0369a1, 0xf8fafc, 135));
  trains.push(createTrainConsist('ctg_port_local', 'Chattogram Port Local (Local)', 'local', -54, 22, -1, 0x0f766e, 0xfacc15, 140));

  // 4. Destructible Railway Cones & Luggage Crates at Major Hubs
  const coneGeo = trackGeo(new THREE.ConeGeometry(0.28, 0.72, 8));
  const coneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 }));
  const crateGeo = trackGeo(new THREE.BoxGeometry(0.8, 0.65, 0.65));
  const crateMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.75 }));

  RAIL_STATIONS.filter((s) => s.isIntercityStop).forEach((s) => {
    [-12, 12].forEach((ox) => {
      const g = new THREE.Group();
      const isCone = ox < 0;
      const m = new THREE.Mesh(isCone ? coneGeo : crateGeo, isCone ? coneMat : crateMat);
      m.position.y = isCone ? 0.36 : 0.33;
      g.add(m);
      g.position.set(s.x + ox, 0.85, 2.5);
      worldGroup.add(g);
      props.push({
        mesh: g,
        homeX: s.x + ox,
        homeY: 0.85,
        homeZ: 2.5,
        homeRotY: 0,
        radius: 0.65,
        smashed: false,
        vx: 0,
        vy: 0,
        vz: 0,
        rotSpeedX: 0,
        rotSpeedZ: 0,
        respawnTimer: 0,
      });
    });
  });

  // 5. Dense Pooled South Highway Traffic ("1 pase road": z = 76 .. 108)
  const poolKinds: VehicleKind[] = [
    'bus',
    'bus',
    'microbus',
    'cng',
    'cng',
    'rickshaw',
    'bus',
    'microbus',
    'cng',
    'rickshaw',
  ];
  const vehicleCruisers: Array<{
    veh: DriveableVehicle;
    laneZ: number;
    dir: 1 | -1;
    baseSpeed: number;
  }> = [];

  for (let i = 0; i < 38; i++) {
    const kind = poolKinds[i % poolKinds.length];
    const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
    const laneZ =
      kind === 'rickshaw'
        ? dir === 1
          ? 77
          : 106
        : dir === 1
        ? 85
        : 98;
    const startX = -110 + i * 11.5;
    const baseSpeed =
      kind === 'bus'
        ? 9.2 + (i % 3) * 1.4
        : kind === 'microbus'
        ? 10.4 + (i % 3) * 1.2
        : kind === 'cng'
        ? 8.2 + (i % 3) * 0.9
        : 4.8 + (i % 2) * 0.6;

    const v = new DriveableVehicle({
      kind,
      isPersonal: false,
      canopyTex: textures.rickshawArt,
      contactShadowTex: textures.contactShadow,
    });
    v.setOccupied(true);
    v.setState(startX, 0.04, laneZ, dir === 1 ? Math.PI / 2 : -Math.PI / 2);
    worldGroup.add(v.group);
    streetVehicles.push(v);
    vehicleCruisers.push({ veh: v, laneZ, dir, baseSpeed });
  }

  let pendingStationEvent: TrainStationStopEvent | null = null;

  const findNextStopIdx = (tr: TrainAgent): number => {
    // Every train stops at ALL 24 stations along the route!
    const nearIdx = getNearestStationIndex(tr.x);
    const nearX = RAIL_STATIONS[nearIdx].x;
    const aheadOffset = (nearX - tr.x) * tr.direction;
    if (aheadOffset > 2) {
      return nearIdx;
    }
    const next = nearIdx + tr.direction;
    return THREE.MathUtils.clamp(next, 0, RAIL_STATIONS.length - 1);
  };

  const getNearestStationIndex = (x: number): number => {
    let bestIdx = 0;
    let bestD = Infinity;
    for (let i = 0; i < RAIL_STATIONS.length; i++) {
      const d = Math.abs(x - RAIL_STATIONS[i].x);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  };

  const getGroundHeight = (x: number, z: number): number => {
    // Kamalapur Foot-Overbridge deck
    if (x >= -47.2 && x <= -40.8 && z >= -72 && z <= 22) return 6.45;
    if (x >= -46.8 && x <= -41.2 && z > 22 && z <= 34.5) {
      return 0.45 + THREE.MathUtils.clamp((34.5 - z) / 12.5, 0, 1) * 6.0;
    }

    // Kamalapur & Chattogram main concourses
    if (Math.abs(x) <= 76 && z >= 14 && z <= 55) return 0.45;
    if (Math.abs(x - lastStationX) <= 74 && z >= 14 && z <= 52) return 0.45;

    // Platforms near any of the 24 stations (each 2km apart)
    const stIdx = getNearestStationIndex(x);
    const st = RAIL_STATIONS[stIdx];
    if (Math.abs(x - st.x) <= 60) {
      if (z >= -8.3 && z <= 4.3) return 0.85;
      if (z >= -39.8 && z <= -28.2) return 0.85;
      if (z > 4.3 && z <= 12) {
        return 0.16 + THREE.MathUtils.clamp((12 - z) / 7.7, 0, 1) * 0.69;
      }
    }

    // Meghna Highway Bridge Deck (km 21)
    if (Math.abs(x - 21000) <= 210 && z >= 73 && z <= 111) return 1.35;

    // South N1 Highway
    if (z >= 74 && z <= 110) return 0.04;
    return 0.16;
  };

  const getDistrictLabel = (x: number, z: number): string => {
    const stIdx = getNearestStationIndex(x);
    const st = RAIL_STATIONS[stIdx];
    const dist = Math.abs(x - st.x);
    const kmStr = `${(Math.max(0, x) / 1000).toFixed(1)} km`;
    if (x >= -48 && x <= -40 && z >= -72 && z <= 24) return 'Kamalapur · Steel Foot-Overbridge';
    if (Math.abs(x - 21000) <= 220) return `Meghna Bridge · ${kmStr}`;
    if (z <= -84) return `Metro City Towers · ${st.name} (${kmStr})`;
    if (z <= -62) return `City Main Avenue · ${st.name} (${kmStr})`;
    if (z >= 72) return `N1 Highway · Near ${st.name} (${kmStr})`;
    if (dist <= 65 && z <= 55) return `${st.name} (${st.bnName})`;
    return `${st.name} Sector · ${kmStr}`;
  };

  const getTrainStateObj = (tr: TrainAgent): TrainRideState => {
    const nearIdx = getNearestStationIndex(tr.x);
    const atStation = Math.abs(tr.x - RAIL_STATIONS[nearIdx].x) <= 60;
    const nextIdx = findNextStopIdx(tr);
    const nextDist = Math.max(0, Math.round((RAIL_STATIONS[nextIdx].x - tr.x) * tr.direction));
    return {
      active: true,
      trainId: tr.id,
      trainLabel: tr.label,
      serviceType: tr.serviceType,
      nextStationName: RAIL_STATIONS[nextIdx]?.name ?? 'Terminus',
      currentStationName: atStation ? RAIL_STATIONS[nearIdx].name : null,
      nextStationDistM: nextDist,
      x: tr.x,
      y: 2.35,
      z: tr.trackZ,
      yaw: tr.direction === 1 ? 0 : Math.PI,
      speed: tr.speed,
      targetSpeedKmh: tr.targetSpeedKmh,
      isRunning: tr.isRunning,
      autoStopStations: tr.autoStopStations,
      passengers: tr.passengers,
      capacity: tr.capacity,
      direction: tr.direction,
      stoppedAtStation: tr.stoppedAtStation,
    };
  };

  const getNearestTrain = (x: number, z: number, maxDist: number): TrainRideState | null => {
    let best: TrainAgent | null = null;
    let bestSq = maxDist * maxDist;
    for (let i = 0; i < trains.length; i++) {
      const tr = trains[i];
      const closestX = THREE.MathUtils.clamp(x, tr.x - 52, tr.x + 36);
      const dx = x - closestX;
      const dz = z - tr.trackZ;
      const dSq = dx * dx + dz * dz;
      if (dSq <= bestSq) {
        bestSq = dSq;
        best = tr;
      }
    }
    return best ? getTrainStateObj(best) : null;
  };

  const getActiveTrainState = (trainId?: string): TrainRideState | null => {
    const tr = trainId ? trains.find((t) => t.id === trainId) ?? trains[0] : trains[0];
    return tr ? getTrainStateObj(tr) : null;
  };

  const summonTrainToPlatform = (trainId?: string, nearX = 0): TrainRideState | null => {
    const tr = trainId ? trains.find((t) => t.id === trainId) ?? trains[0] : trains[0];
    if (!tr) return null;
    const stIdx = getNearestStationIndex(nearX);
    tr.x = RAIL_STATIONS[stIdx].x;
    tr.currentStationIdx = stIdx;
    tr.lastServedStationIdx = stIdx;
    tr.speed = 0;
    tr.dwellTimer = 5.5;
    tr.stoppedAtStation = true;
    tr.hasHonkedApproach = true;
    if (stIdx === RAIL_STATIONS.length - 1) tr.direction = -1;
    else if (stIdx === 0) tr.direction = 1;
    tr.group.position.set(tr.x, 0.12, tr.trackZ);
    tr.group.rotation.y = tr.direction === 1 ? 0 : Math.PI;
    soundEngine.playTrainHorn();
    return getTrainStateObj(tr);
  };

  const setTrainDriver = (trainId: string | null) => {
    for (let i = 0; i < trains.length; i++) {
      const tr = trains[i];
      const active = tr.id === trainId;
      tr.isPlayerDriven = active;
      if (active) {
        tr.targetSpeedKmh = THREE.MathUtils.clamp(tr.targetSpeedKmh, 700, 2000);
        tr.maxSpeed = tr.targetSpeedKmh / 3.6;
        tr.isRunning = tr.speed > 2;
        tr.dwellTimer = 0;
      } else {
        tr.isRunning = true;
      }
    }
  };

  const controlTrain = (trainId: string, cmd: TrainControlCommand) => {
    const tr = trains.find((t) => t.id === trainId);
    if (!tr) return;
    if (typeof cmd.targetSpeedKmh === 'number') {
      tr.targetSpeedKmh = THREE.MathUtils.clamp(Math.round(cmd.targetSpeedKmh), 700, 2000);
      tr.maxSpeed = tr.targetSpeedKmh / 3.6;
    }
    if (typeof cmd.running === 'boolean') {
      tr.isRunning = cmd.running;
      if (cmd.running) {
        tr.dwellTimer = 0;
        soundEngine.playTrainHorn();
      }
    }
    if (typeof cmd.autoStopStations === 'boolean') {
      tr.autoStopStations = cmd.autoStopStations;
    }
    if (cmd.reverseDirection) {
      tr.direction = tr.direction === 1 ? -1 : 1;
      tr.speed = 0;
      tr.dwellTimer = 0;
      tr.lastServedStationIdx = -1;
      tr.group.rotation.y = tr.direction === 1 ? 0 : Math.PI;
      soundEngine.playTrainHorn();
    }
  };

  const consumeTrainStationEvent = (): TrainStationStopEvent | null => {
    const ev = pendingStationEvent;
    pendingStationEvent = null;
    return ev;
  };

  const serveStationPassengers = (tr: TrainAgent, stIdx: number) => {
    const st = RAIL_STATIONS[stIdx];
    const dropped =
      tr.passengers > 0
        ? Math.max(4, Math.min(tr.passengers, Math.round(tr.passengers * 0.25) + (stIdx % 8)))
        : 0;
    const remaining = tr.passengers - dropped;
    const boarded = Math.min(tr.capacity - remaining, 14 + ((stIdx * 7 + tr.id.length * 3) % 26));
    tr.passengers = remaining + boarded;
    tr.lastServedStationIdx = stIdx;

    if (tr.isPlayerDriven) {
      const fareEarned =
        dropped * (tr.serviceType === 'intercity' ? 25 : 12) +
        boarded * (tr.serviceType === 'intercity' ? 15 : 8);
      pendingStationEvent = {
        stationName: st.name,
        dropped,
        boarded,
        fareEarned,
      };
    }
  };

  const checkPropSmash = (
    x: number,
    y: number,
    z: number,
    impactRadius: number,
    velX: number,
    velZ: number,
    speed: number
  ): CustomWorldPropSmash => {
    let smashedCount = 0;
    let bonusTaka = 0;
    let hitPosition: { x: number; y: number; z: number } | null = null;
    if (speed < 3.2) return { smashedCount, bonusTaka, hitPosition };

    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (p.smashed) continue;
      if (Math.abs(x - p.homeX) > 25) continue;
      const d = Math.hypot(x - p.homeX, z - p.homeZ);
      if (d < impactRadius + p.radius && Math.abs(y - p.homeY) < 2.5) {
        p.smashed = true;
        p.vx = velX * 1.35 + (Math.random() - 0.5) * 3;
        p.vy = 5.5 + Math.random() * 2.5;
        p.vz = velZ * 1.35 + (Math.random() - 0.5) * 3;
        p.rotSpeedX = (Math.random() - 0.5) * 14;
        p.rotSpeedZ = (Math.random() - 0.5) * 14;
        p.respawnTimer = 14;
        smashedCount++;
        bonusTaka += 15;
        hitPosition = { x: p.homeX, y: p.homeY + 0.4, z: p.homeZ };
      }
    }
    return { smashedCount, bonusTaka, hitPosition };
  };

  const updateChunkVisibility = (
    camX: number,
    _camZ: number,
    _camFwdX: number,
    _camFwdZ: number,
    renderDistanceChunks: number
  ): number => {
    // High-speed 700–2000 km/h streaming: keep wide horizon loaded so stations & city never pop in
    const visibleRadius = Math.max(2400, renderDistanceChunks * 700);
    let visibleCount = 0;
    for (let i = 0; i < chunks.length; i++) {
      const c = chunks[i];
      const vis = Math.abs(c.centerX - camX) <= visibleRadius;
      c.group.visible = vis;
      if (vis) visibleCount++;
    }
    return visibleCount;
  };

  const update = (
    dt: number,
    elapsed: number,
    nightFactor: number,
    _activeGigTargetId: string | null,
    playerPos: THREE.Vector3,
    activeDrivenVehicle: DriveableVehicle | null
  ) => {
    lampBulbMat.emissiveIntensity = 0.22 + nightFactor * 1.45;
    sharedWindowMat.emissiveIntensity = 0.22 + nightFactor * 1.15;
    sharedHeadlightMat.emissiveIntensity = 0.8 + nightFactor * 1.6;
    beaconRedMat.emissiveIntensity = 0.6 + Math.max(0, Math.sin(elapsed * 4.2)) * 1.6;
    for (let m = 0; m < skyscraperMats.length; m++) {
      skyscraperMats[m].emissiveIntensity = 0.08 + nightFactor * 1.15;
    }

    const anchorX = activeDrivenVehicle ? activeDrivenVehicle.position.x : playerPos.x;

    // 1. Update All 16 Trains (Player-Driven 700–2000 km/h High-Speed Cab + AI All-24-Station Frequent Fleet)
    for (let i = 0; i < trains.length; i++) {
      const tr = trains[i];
      tr.group.visible = tr.isPlayerDriven || Math.abs(tr.x - anchorX) < 900;

      const nearIdx = getNearestStationIndex(tr.x);
      tr.currentStationIdx = nearIdx;
      const nearStationX = RAIL_STATIONS[nearIdx].x;

      if (tr.lastServedStationIdx >= 0 && Math.abs(tr.x - RAIL_STATIONS[tr.lastServedStationIdx].x) > 85) {
        tr.lastServedStationIdx = -1;
      }

      if (tr.isPlayerDriven) {
        const cruiseMaxMs = tr.targetSpeedKmh / 3.6; // 700..2000 km/h -> 194.4..555.6 m/s
        if (tr.dwellTimer > 0 && tr.isRunning) {
          tr.dwellTimer = Math.max(0, tr.dwellTimer - dt);
          tr.speed = 0;
          tr.stoppedAtStation = true;
          if (tr.dwellTimer === 0) {
            if (tr.x >= lastStationX - 5 && tr.direction === 1) tr.direction = -1;
            else if (tr.x <= 5 && tr.direction === -1) tr.direction = 1;
            tr.hasHonkedApproach = false;
            soundEngine.playTrainHorn();
          }
        } else {
          let desiredSpeed = tr.isRunning ? cruiseMaxMs : 0;
          if (tr.isRunning && tr.autoStopStations) {
            const nextStopIdx = findNextStopIdx(tr);
            const stopX = RAIL_STATIONS[nextStopIdx].x;
            const distToStop = (stopX - tr.x) * tr.direction;
            const stopZone = Math.max(240, Math.min(880, Math.max(tr.speed, cruiseMaxMs) * 1.48));
            const snapDist = Math.max(8, tr.speed * dt * 1.8);
            if (distToStop > 0 && distToStop <= stopZone && nextStopIdx !== tr.lastServedStationIdx) {
              if (!tr.hasHonkedApproach && distToStop < Math.min(360, stopZone * 0.65)) {
                tr.hasHonkedApproach = true;
                soundEngine.playTrainHorn();
              }
              if (distToStop <= snapDist) {
                tr.x = stopX;
                tr.speed = 0;
                tr.dwellTimer = 2.8;
                tr.stoppedAtStation = true;
                serveStationPassengers(tr, nextStopIdx);
              } else {
                desiredSpeed = Math.max(12, (distToStop / stopZone) * cruiseMaxMs);
              }
            }
          }

          if (tr.dwellTimer <= 0) {
            const accelRate = desiredSpeed > tr.speed ? 2.6 : 6.2;
            tr.speed = THREE.MathUtils.damp(tr.speed, desiredSpeed, accelRate, dt);
            if (!tr.isRunning && tr.speed < 0.8) tr.speed = 0;
            const prevX = tr.x;
            const nextX = tr.x + tr.direction * tr.speed * dt;
            if (tr.isRunning && tr.autoStopStations) {
              const nextStopIdx = findNextStopIdx(tr);
              const stopX = RAIL_STATIONS[nextStopIdx].x;
              if (
                nextStopIdx !== tr.lastServedStationIdx &&
                (stopX - prevX) * tr.direction > 0 &&
                (stopX - nextX) * tr.direction <= 0
              ) {
                tr.x = stopX;
                tr.speed = 0;
                tr.dwellTimer = 2.8;
                tr.stoppedAtStation = true;
                serveStationPassengers(tr, nextStopIdx);
              } else {
                tr.x = nextX;
              }
            } else {
              tr.x = nextX;
            }

            // Stop smoothly at Chattogram / Kamalapur ends and flip direction
            if (tr.x >= lastStationX && tr.direction === 1) {
              tr.x = lastStationX;
              tr.speed = 0;
              tr.isRunning = false;
              tr.direction = -1;
            } else if (tr.x <= 0 && tr.direction === -1) {
              tr.x = 0;
              tr.speed = 0;
              tr.isRunning = false;
              tr.direction = 1;
            }

            tr.stoppedAtStation = tr.speed < 1.2 && Math.abs(tr.x - nearStationX) <= 58;
            if (tr.stoppedAtStation && tr.lastServedStationIdx !== nearIdx) {
              serveStationPassengers(tr, nearIdx);
            }
          }
        }
      } else {
        // AI Frequent Train Schedule — stops at ALL 24 stations!
        if (tr.dwellTimer > 0) {
          tr.dwellTimer = Math.max(0, tr.dwellTimer - dt);
          tr.speed = 0;
          tr.stoppedAtStation = true;
          if (tr.dwellTimer === 0) {
            if (tr.currentStationIdx >= RAIL_STATIONS.length - 1) tr.direction = -1;
            else if (tr.currentStationIdx <= 0) tr.direction = 1;
            tr.hasHonkedApproach = false;
            if (tr.group.visible) soundEngine.playTrainHorn();
          }
        } else {
          tr.stoppedAtStation = false;
          const nextStopIdx = findNextStopIdx(tr);
          const stopX = RAIL_STATIONS[nextStopIdx].x;
          const distToStop = (stopX - tr.x) * tr.direction;

          let targetSpeed = tr.maxSpeed;
          if (distToStop > 0 && distToStop < 145 && nextStopIdx !== tr.lastServedStationIdx) {
            if (!tr.hasHonkedApproach && distToStop < 110) {
              tr.hasHonkedApproach = true;
              if (Math.abs(anchorX - tr.x) < 200) {
                soundEngine.playTrainHorn();
              }
            }
            targetSpeed = Math.max(4.5, (distToStop / 145) * tr.maxSpeed);
            if (distToStop < 2.2) {
              tr.x = stopX;
              tr.speed = 0;
              tr.currentStationIdx = nextStopIdx;
              serveStationPassengers(tr, nextStopIdx);
              tr.dwellTimer = tr.serviceType === 'intercity' ? 4.8 : 4.2;
              tr.stoppedAtStation = true;
            }
          }

          tr.speed = THREE.MathUtils.damp(tr.speed, targetSpeed, 2.2, dt);
          tr.x += tr.direction * tr.speed * dt;
          tr.x = THREE.MathUtils.clamp(tr.x, -45, lastStationX + 45);
        }
      }

      tr.group.position.set(tr.x, 0.12, tr.trackZ);
      tr.group.rotation.y = tr.direction === 1 ? 0 : Math.PI;
    }

    // 2. Update Level Crossing Gates & Red Warning Lights
    for (let i = 0; i < crossings.length; i++) {
      const cg = crossings[i];
      if (Math.abs(cg.x - anchorX) > 650) continue;
      let trainNear = false;
      for (let t = 0; t < trains.length; t++) {
        if (Math.abs(trains[t].x - cg.x) < 165) {
          trainNear = true;
          break;
        }
      }
      cg.closedAmount = THREE.MathUtils.damp(cg.closedAmount, trainNear ? 1 : 0, 4, dt);
      cg.armSouth.rotation.z = (1 - cg.closedAmount) * 1.1;
      cg.armNorth.rotation.z = (1 - cg.closedAmount) * 1.1;
      const blink = trainNear && Math.sin(elapsed * 10) > 0;
      cg.redLampMat.emissiveIntensity = blink ? 2.2 : 0.15;
    }

    // 3. Sliding-Window Pooled Highway Traffic on the South Highway ("1 pase road")
    for (let i = 0; i < vehicleCruisers.length; i++) {
      const vc = vehicleCruisers[i];
      if (!vc.veh.aiControlled || vc.veh === activeDrivenVehicle) continue;

      const dxAnchor = vc.veh.position.x - anchorX;
      if (dxAnchor > 260) {
        vc.veh.position.x = anchorX - 250 + (i % 5) * 4;
      } else if (dxAnchor < -260) {
        vc.veh.position.x = anchorX + 250 - (i % 5) * 4;
      }
      vc.veh.position.x = THREE.MathUtils.clamp(vc.veh.position.x, worldBounds.minX, worldBounds.maxX);

      let mustStop = false;
      if (Math.hypot(playerPos.x - vc.veh.position.x, playerPos.z - vc.veh.position.z) < 5.5) {
        mustStop = true;
      }
      for (let j = 0; j < vehicleCruisers.length; j++) {
        if (i === j) continue;
        const ov = vehicleCruisers[j].veh;
        if (Math.abs(ov.position.z - vc.veh.position.z) > 2.2) continue;
        const gap = (ov.position.x - vc.veh.position.x) * vc.dir;
        if (gap > 0 && gap < (vc.veh.length + ov.length) * 0.5 + 3.2) {
          mustStop = true;
          break;
        }
      }

      vc.veh.aiCurrentSpeed = THREE.MathUtils.damp(
        vc.veh.aiCurrentSpeed,
        mustStop ? 0 : vc.baseSpeed,
        5,
        dt
      );
      vc.veh.position.x += vc.dir * vc.veh.aiCurrentSpeed * dt;
      vc.veh.yaw = vc.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      vc.veh.group.position.copy(vc.veh.position);
      vc.veh.group.rotation.y = vc.veh.yaw;
      vc.veh.setLights(nightFactor, mustStop);
    }

    // 4. Smashed Props Physics & Respawn
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (!p.smashed) continue;
      p.respawnTimer -= dt;
      if (p.respawnTimer <= 0) {
        p.smashed = false;
        p.mesh.position.set(p.homeX, p.homeY, p.homeZ);
        p.mesh.rotation.set(0, p.homeRotY, 0);
        continue;
      }
      p.vy -= 18 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rotSpeedX * dt;
      p.mesh.rotation.z += p.rotSpeedZ * dt;
      if (p.mesh.position.y < 0.25) {
        p.mesh.position.y = 0.25;
        p.vy = -p.vy * 0.3;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
    }
  };

  const setQuality = (quality: GraphicsQuality) => {
    currentQuality = quality;
    const isUltra = quality === 'ultra';
    asphaltMat.bumpScale = isUltra ? 0.04 : quality === 'high' ? 0.02 : 0;
    glassMat.roughness = isUltra ? 0.06 : 0.14;
    void currentQuality;
  };

  return {
    mapId: 'kamalapur',
    worldGroup,
    worldLimit,
    worldBounds,
    spawnPlayerPos: { x: 0, y: 0.45, z: 32, yaw: Math.PI },
    spawnVehiclePos: { x: -16, y: 0.04, z: 77, yaw: Math.PI / 2 },
    menuCameraTarget: { x: 0, y: 12, z: -10 },
    menuCameraOrbitRadius: 115,
    boxColliders,
    circleColliders,
    buildingFootprints,
    interactables: KAMALAPUR_INTERACTABLES,
    busStands: KAMALAPUR_BUS_STANDS,
    streetVehicles,
    getNearestTrain,
    getActiveTrainState,
    summonTrainToPlatform,
    setTrainDriver,
    controlTrain,
    consumeTrainStationEvent,
    getGroundHeight,
    getDistrictLabel,
    checkPropSmash,
    updateChunkVisibility,
    update,
    setRainState: (rainIntensity: number) => {
      asphaltMat.roughness = 0.85 - rainIntensity * 0.5;
      concourseTileMat.roughness = 0.45 - rainIntensity * 0.22;
    },
    setQuality,
    dispose: () => {
      streetVehicles.forEach((v) => v.dispose());
      disposables.forEach((d) => d.dispose());
    },
  };
}
