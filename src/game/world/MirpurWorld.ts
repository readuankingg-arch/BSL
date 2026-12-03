import * as THREE from 'three';
import { ColliderBox, ColliderCircle, GraphicsQuality } from '../types';
import { ProceduralTexturePack } from '../textures';
import { BUS_STANDS, MIRPUR_INTERACTABLES } from './MirpurData';
import { BuildingFootprint } from '../systems/BuildingCrowdSystem';

export const WORLD_LIMIT = 1560;
export const CHUNK_SIZE = 100;
export const CHUNK_RADIUS = 16; // 33x33 chunks => ±1600m (~3.2km x 3.2km Greater Dhaka!)

export const CROSS_ROAD_CENTERS = [
  -1480, -1340, -1200, -1060, -920, -800, -680, -560, -450, -345, -249, -161, -73,
  0,
  73, 161, 249, 345, 450, 560, 680, 800, 920, 1060, 1200, 1340, 1480,
];

const BLOCK_BANDS: Array<[number, number]> = [
  [8.5, 68],
  [78, 156],
  [166, 244],
  [254, 340],
  [350, 445],
  [455, 555],
  [565, 675],
  [685, 795],
  [805, 915],
  [925, 1055],
  [1065, 1195],
  [1205, 1335],
  [1345, 1475],
  [1485, 1555],
];

type PropKind = 'cone' | 'crate' | 'bench' | 'bin' | 'planter';

interface DestructibleProp {
  mesh: THREE.Group;
  kind: PropKind;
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

interface WorldChunk {
  cx: number;
  cz: number;
  centerX: number;
  centerZ: number;
  group: THREE.Group;
  detailGroup: THREE.Group;
}

export interface MetroTrainState {
  x: number;
  y: number;
  z: number;
  speed: number;
  direction: 1 | -1;
  stoppedAtStationId: string | null;
  stationLabel: string;
}

export interface PropSmashResult {
  smashedCount: number;
  bonusTaka: number;
  hitPosition: { x: number; y: number; z: number } | null;
}

export interface MirpurWorldResult {
  worldGroup: THREE.Group;
  boxColliders: ColliderBox[];
  circleColliders: ColliderCircle[];
  buildingFootprints: BuildingFootprint[];
  metroState: MetroTrainState;
  getGroundHeight: (x: number, z: number) => number;
  checkPropSmash: (
    x: number,
    y: number,
    z: number,
    impactRadius: number,
    velX: number,
    velZ: number,
    speed: number
  ) => PropSmashResult;
  updateChunkVisibility: (
    camX: number,
    camZ: number,
    camFwdX: number,
    camFwdZ: number,
    renderDistanceChunks: number
  ) => number;
  summonMetroToStation: (stationId: string) => void;
  update: (
    dt: number,
    elapsed: number,
    nightFactor: number,
    activeGigTargetId: string | null
  ) => void;
  setRainState: (rainIntensity: number) => void;
  setQuality: (quality: GraphicsQuality) => void;
  dispose: () => void;
}

function isMainOrCrossRoad(x: number, z: number): boolean {
  const distSq = x * x + z * z;
  if (distSq <= 15.8 * 15.8 && distSq > 8.2 * 8.2) return true;
  if (Math.abs(x) < 8.5 || Math.abs(z) < 8.5) return true;
  const ax = Math.abs(x);
  const az = Math.abs(z);
  const crossX =
    (ax >= 68 && ax <= 78) ||
    (ax >= 156 && ax <= 166) ||
    (ax >= 244 && ax <= 254) ||
    (ax >= 340 && ax <= 350) ||
    (ax >= 445 && ax <= 455) ||
    (ax >= 555 && ax <= 565) ||
    (ax >= 675 && ax <= 685) ||
    (ax >= 795 && ax <= 805) ||
    (ax >= 915 && ax <= 925) ||
    (ax >= 1055 && ax <= 1065) ||
    (ax >= 1195 && ax <= 1205) ||
    (ax >= 1335 && ax <= 1345) ||
    (ax >= 1475 && ax <= 1485);
  const crossZ =
    (az >= 68 && az <= 78) ||
    (az >= 156 && az <= 166) ||
    (az >= 244 && az <= 254) ||
    (az >= 340 && az <= 350) ||
    (az >= 445 && az <= 455) ||
    (az >= 555 && az <= 565) ||
    (az >= 675 && az <= 685) ||
    (az >= 795 && az <= 805) ||
    (az >= 915 && az <= 925) ||
    (az >= 1055 && az <= 1065) ||
    (az >= 1195 && az <= 1205) ||
    (az >= 1335 && az <= 1345) ||
    (az >= 1475 && az <= 1485);
  return crossX || crossZ;
}

export function buildMirpurWorld(textures: ProceduralTexturePack): MirpurWorldResult {
  const worldGroup = new THREE.Group();
  const boxColliders: ColliderBox[] = [];
  const circleColliders: ColliderCircle[] = [];
  const destructibleProps: DestructibleProp[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Chunk Grid (-16..16 on X and Z => 1089 directional streaming chunks with LOD detail group)
  const chunkMap = new Map<string, WorldChunk>();
  const chunks: WorldChunk[] = [];
  for (let cx = -CHUNK_RADIUS; cx <= CHUNK_RADIUS; cx++) {
    for (let cz = -CHUNK_RADIUS; cz <= CHUNK_RADIUS; cz++) {
      const g = new THREE.Group();
      const dg = new THREE.Group();
      g.add(dg);
      worldGroup.add(g);
      const ch: WorldChunk = {
        cx,
        cz,
        centerX: cx * CHUNK_SIZE,
        centerZ: cz * CHUNK_SIZE,
        group: g,
        detailGroup: dg,
      };
      chunkMap.set(`${cx},${cz}`, ch);
      chunks.push(ch);
    }
  }

  const getChunk = (x: number, z: number): WorldChunk | undefined => {
    const cx = THREE.MathUtils.clamp(Math.round(x / CHUNK_SIZE), -CHUNK_RADIUS, CHUNK_RADIUS);
    const cz = THREE.MathUtils.clamp(Math.round(z / CHUNK_SIZE), -CHUNK_RADIUS, CHUNK_RADIUS);
    return chunkMap.get(`${cx},${cz}`);
  };

  const getChunkGroup = (x: number, z: number): THREE.Group => {
    return getChunk(x, z)?.group ?? worldGroup;
  };

  const getChunkDetailGroup = (x: number, z: number): THREE.Group => {
    return getChunk(x, z)?.detailGroup ?? worldGroup;
  };

  // Shared materials (with optional Ultra bump/wet sheen)
  const asphaltMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.asphalt,
      bumpMap: textures.asphalt,
      bumpScale: 0,
      roughness: 0.88,
      metalness: 0.05,
    })
  );
  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.sidewalk,
      bumpMap: textures.sidewalk,
      bumpScale: 0,
      roughness: 0.85,
      metalness: 0.04,
    })
  );
  const grassMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.grass, roughness: 0.92, metalness: 0.0 })
  );
  const outerGroundMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x364336, roughness: 0.95, metalness: 0.0 })
  );
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb8bec6, roughness: 0.82, metalness: 0.05 })
  );
  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2a333d, roughness: 0.42, metalness: 0.72 })
  );
  const metroTealMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.35, metalness: 0.3 })
  );
  const curbRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.75, metalness: 0.05 })
  );
  const curbWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.75, metalness: 0.05 })
  );
  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85, metalness: 0.02 })
  );
  const tinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.65 })
  );
  const goldMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.28, metalness: 0.78 })
  );

  const buildingFacadeMats = [
    trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.facadeWarm,
        emissive: new THREE.Color(0xffcf70),
        emissiveMap: textures.facadeEmissive,
        emissiveIntensity: 0.0,
        roughness: 0.78,
        metalness: 0.05,
      })
    ),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.facadeTeal,
        emissive: new THREE.Color(0xffd98e),
        emissiveMap: textures.facadeEmissive,
        emissiveIntensity: 0.0,
        roughness: 0.76,
        metalness: 0.06,
      })
    ),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.facadeBrick,
        emissive: new THREE.Color(0xffc966),
        emissiveMap: textures.facadeEmissive,
        emissiveIntensity: 0.0,
        roughness: 0.82,
        metalness: 0.04,
      })
    ),
  ];

  // 1. Greater Dhaka Terrain & Asphalt Base (~3.2km x 3.2km city)
  const horizonGround = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4400, 4400)), outerGroundMat);
  horizonGround.rotation.x = -Math.PI / 2;
  horizonGround.position.y = 0;
  horizonGround.receiveShadow = true;
  worldGroup.add(horizonGround);

  const roadBase = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3220, 3220)), asphaltMat);
  roadBase.rotation.x = -Math.PI / 2;
  roadBase.position.y = 0.02;
  roadBase.receiveShadow = true;
  worldGroup.add(roadBase);

  // Buriganga River beyond Sadarghat southern waterfront (z = 1565..1950)
  const riverMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.25, metalness: 0.25 })
  );
  const buriganga = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4400, 520)), riverMat);
  buriganga.rotation.x = -Math.PI / 2;
  buriganga.position.set(0, 0.04, 1825);
  worldGroup.add(buriganga);

  // 2. Road Markings & Crosswalks (placed in chunks!)
  const stripeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const zebraMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf3f4f6,
      roughness: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  const zebraGeo = trackGeo(new THREE.PlaneGeometry(1.0, 3.2));
  const cardinalDirs = [
    { x: 0, z: -17.5, rot: 0 },
    { x: 0, z: 17.5, rot: 0 },
    { x: 17.5, z: 0, rot: Math.PI / 2 },
    { x: -17.5, z: 0, rot: Math.PI / 2 },
  ];
  cardinalDirs.forEach((dir) => {
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      const stripe = new THREE.Mesh(zebraGeo, zebraMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.rotation.z = dir.rot;
      const px = dir.rot === 0 ? i * 1.9 : dir.x;
      const pz = dir.rot === 0 ? dir.z : i * 1.9;
      stripe.position.set(px, 0.035, pz);
      getChunkGroup(px, pz).add(stripe);
    }
  });

  // Lane dashes along main avenues up to ±1540m
  const dashGeo = trackGeo(new THREE.PlaneGeometry(0.28, 4.0));
  for (let d = 24; d <= 1540; d += 18) {
    [-4.1, 4.1].forEach((offset) => {
      [d, -d].forEach((posZ) => {
        const m = new THREE.Mesh(dashGeo, zebraMat);
        m.rotation.x = -Math.PI / 2;
        m.position.set(offset, 0.034, posZ);
        getChunkDetailGroup(offset, posZ).add(m);
      });
      [d, -d].forEach((posX) => {
        const m = new THREE.Mesh(dashGeo, zebraMat);
        m.rotation.x = -Math.PI / 2;
        m.rotation.z = Math.PI / 2;
        m.position.set(posX, 0.034, offset);
        getChunkDetailGroup(posX, offset).add(m);
      });
    });
  }

  const ringStripe = new THREE.Mesh(trackGeo(new THREE.RingGeometry(11.8, 12.1, 48)), stripeMat);
  ringStripe.rotation.x = -Math.PI / 2;
  ringStripe.position.y = 0.035;
  worldGroup.add(ringStripe);

  // 3. Mirpur 10 Golchottor (Central Roundabout Island)
  const roundaboutGroup = new THREE.Group();
  const islandBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(8.2, 8.45, 0.22, 36)), concreteMat);
  islandBase.position.y = 0.11;
  islandBase.receiveShadow = true;
  roundaboutGroup.add(islandBase);

  const islandLawn = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(7.6, 7.6, 0.05, 32)), grassMat);
  islandLawn.position.y = 0.235;
  islandLawn.receiveShadow = true;
  roundaboutGroup.add(islandLawn);

  const curbSegmentCount = 24;
  const curbArcGeo = trackGeo(new THREE.BoxGeometry(1.9, 0.14, 0.38));
  for (let i = 0; i < curbSegmentCount; i++) {
    const angle = (i / curbSegmentCount) * Math.PI * 2;
    const seg = new THREE.Mesh(curbArcGeo, i % 2 === 0 ? curbRedMat : curbWhiteMat);
    seg.position.set(Math.cos(angle) * 8.15, 0.24, Math.sin(angle) * 8.15);
    seg.rotation.y = -angle + Math.PI / 2;
    roundaboutGroup.add(seg);
  }

  const plinth1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.8, 3.2, 0.45, 8)), concreteMat);
  plinth1.position.y = 0.45;
  plinth1.castShadow = true;
  roundaboutGroup.add(plinth1);

  const plinth2 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.0, 2.3, 0.4, 8)), metroTealMat);
  plinth2.position.y = 0.88;
  plinth2.castShadow = true;
  roundaboutGroup.add(plinth2);

  const spire = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.65, 1.05, 4.4, 8)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4, metalness: 0.15 }))
  );
  spire.position.y = 3.2;
  spire.castShadow = true;
  roundaboutGroup.add(spire);

  const crownBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.15, 0.75, 0.75, 8)), goldMat);
  crownBase.position.y = 5.65;
  roundaboutGroup.add(crownBase);

  const monumentGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x14b8a6,
      emissive: 0x14b8a6,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    })
  );
  const crownOrb = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.75, 0)), monumentGlowMat);
  crownOrb.position.y = 6.75;
  roundaboutGroup.add(crownOrb);

  worldGroup.add(roundaboutGroup);
  circleColliders.push({ x: 0, z: 0, radius: 3.4, maxY: 7.5, tag: 'monument' });

  // 4. City Block Sidewalks across 2,100m x 2,100m (shared geometry per band size)
  const quadrantSigns = [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ];

  // Cache sidewalk BoxGeometries by rounded dimension so memory stays tiny
  const swGeoCache = new Map<string, THREE.BoxGeometry>();
  const getSwGeo = (w: number, d: number) => {
    const k = `${w.toFixed(1)}_${d.toFixed(1)}`;
    let g = swGeoCache.get(k);
    if (!g) {
      g = trackGeo(new THREE.BoxGeometry(w, 0.16, d));
      swGeoCache.set(k, g);
    }
    return g;
  };

  BLOCK_BANDS.forEach(([minX, maxX], bx) => {
    BLOCK_BANDS.forEach(([minZ, maxZ], bz) => {
      const w = maxX - minX;
      const d = maxZ - minZ;
      const geo = getSwGeo(w, d);
      const cxAbs = (minX + maxX) / 2;
      const czAbs = (minZ + maxZ) / 2;

      quadrantSigns.forEach(([sx, sz]) => {
        const px = sx * cxAbs;
        const pz = sz * czAbs;
        const blockMesh = new THREE.Mesh(geo, sidewalkMat);
        blockMesh.position.set(px, 0.08, pz);
        blockMesh.receiveShadow = true;
        getChunkGroup(px, pz).add(blockMesh);
      });

      if (bx === 0) {
        const medGeoNS = getSwGeo(1.1, d - 12);
        [1, -1].forEach((sz) => {
          const mz = sz * czAbs;
          const m = new THREE.Mesh(medGeoNS, concreteMat);
          m.position.set(0, 0.11, mz);
          getChunkGroup(0, mz).add(m);
        });
      }
      if (bz === 0) {
        const medGeoEW = getSwGeo(w - 12, 1.1);
        [1, -1].forEach((sx) => {
          const mx = sx * cxAbs;
          const m = new THREE.Mesh(medGeoEW, concreteMat);
          m.position.set(mx, 0.11, 0);
          getChunkGroup(mx, 0).add(m);
        });
      }
    });
  });

  // 5. Elevated MRT Line-6 Metro Viaduct (Uttara North <-> Motijheel, 2.7km corridor)
  const metroGroup = new THREE.Group();
  const viaductDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.6, 0.9, 2720)), concreteMat);
  viaductDeck.position.set(0, 8.2, -80);
  viaductDeck.castShadow = false;
  viaductDeck.receiveShadow = true;
  metroGroup.add(viaductDeck);

  const parapetGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.85, 2720));
  [-3.2, 3.2].forEach((px) => {
    const p = new THREE.Mesh(parapetGeo, metroTealMat);
    p.position.set(px, 9.0, -80);
    metroGroup.add(p);
  });

  const railGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.12, 2720));
  [-1.8, -0.6, 0.6, 1.8].forEach((rx) => {
    const rail = new THREE.Mesh(railGeo, darkSteelMat);
    rail.position.set(rx, 8.72, -80);
    metroGroup.add(rail);
  });

  const pierColGeo = trackGeo(new THREE.CylinderGeometry(0.95, 1.15, 7.6, 8));
  const pierCapGeo = trackGeo(new THREE.BoxGeometry(6.0, 0.85, 1.8));
  for (let pz = -1420; pz <= 1260; pz += 36) {
    if (Math.abs(pz) < 18) continue;
    const col = new THREE.Mesh(pierColGeo, concreteMat);
    col.position.set(0, 3.8, pz);
    const ch = getChunkGroup(0, pz);
    ch.add(col);

    const cap = new THREE.Mesh(pierCapGeo, concreteMat);
    cap.position.set(0, 7.6, pz);
    ch.add(cap);

    boxColliders.push({
      minX: -1.1,
      maxX: 1.1,
      minZ: pz - 1.1,
      maxZ: pz + 1.1,
      maxY: 8.0,
      tag: 'metro_pier',
    });
  }

  const signMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.metroSign,
      emissive: new THREE.Color(0x14b8a6),
      emissiveMap: textures.metroSign,
      emissiveIntensity: 0.25,
      roughness: 0.3,
    })
  );
  const signGeo = trackGeo(new THREE.PlaneGeometry(14, 3.2));
  const concourseGeo = trackGeo(new THREE.BoxGeometry(11.6, 2.2, 26));
  const roofGeo = trackGeo(
    new THREE.CylinderGeometry(6.8, 6.8, 28, 12, 1, false, -Math.PI * 0.35, Math.PI * 0.7)
  );
  const roofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.35,
      metalness: 0.25,
      side: THREE.DoubleSide,
    })
  );

  const stationSpecs = [
    { id: 'metro_uttara_north', z: -1260, label: 'Uttara North Metro' },
    { id: 'metro_uttara', z: -620, label: 'Mirpur 12 Metro' },
    { id: 'metro_11', z: -180, label: 'Mirpur 11 Metro' },
    { id: 'metro_kiosk', z: -34, label: 'Mirpur 10 Metro' },
    { id: 'metro_kazipara', z: 180, label: 'Kazipara Metro' },
    { id: 'metro_agargaon', z: 495, label: 'Agargaon Metro' },
    { id: 'metro_farmgate', z: 720, label: 'Farmgate Metro' },
    { id: 'metro_motijheel', z: 1120, label: 'Motijheel Metro' },
  ];

  stationSpecs.forEach((st) => {
    const ch = getChunkGroup(0, st.z);
    const concourse = new THREE.Mesh(concourseGeo, concreteMat);
    concourse.position.set(0, 6.4, st.z);
    ch.add(concourse);

    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.rotation.x = Math.PI / 2;
    roof.position.set(0, 10.6, st.z);
    roof.scale.set(1.05, 1, 0.65);
    ch.add(roof);

    [-5.9, 5.9].forEach((sx, idx) => {
      const sign = new THREE.Mesh(signGeo, signMat);
      sign.position.set(sx, 6.6, st.z);
      sign.rotation.y = idx === 0 ? -Math.PI / 2 : Math.PI / 2;
      ch.add(sign);
    });

    const bridgeSpan = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10, 0.5, 3.2)), metroTealMat);
    bridgeSpan.position.set(9.5, 5.6, st.z + 10);
    ch.add(bridgeSpan);
  });

  // Animated Dhaka MRT-6 Metro Train
  const metroTrainGroup = new THREE.Group();
  const trainWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.35 })
  );
  const trainGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.35, metalness: 0.25 })
  );
  const trainRedStripeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 })
  );
  const trainWindowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: new THREE.Color(0xfef08a),
      emissiveIntensity: 0.2,
      roughness: 0.15,
      metalness: 0.8,
    })
  );

  for (let car = -1; car <= 1; car++) {
    const carGroup = new THREE.Group();
    const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.5, 2.3, 10.5)), trainWhiteMat);
    hull.position.y = 1.15;
    carGroup.add(hull);

    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.3, 0.28, 10.2)), trainGreenMat);
    roof.position.y = 2.4;
    carGroup.add(roof);

    const stripe = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.54, 0.32, 10.52)),
      trainRedStripeMat
    );
    stripe.position.y = 0.6;
    carGroup.add(stripe);

    const win = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.56, 0.75, 8.8)), trainWindowMat);
    win.position.y = 1.5;
    carGroup.add(win);

    carGroup.position.set(1.2, 8.8, car * 11.2);
    metroTrainGroup.add(carGroup);
  }
  metroTrainGroup.position.z = -34;
  metroGroup.add(metroTrainGroup);
  worldGroup.add(metroGroup);

  const metroState: MetroTrainState = {
    x: 1.2,
    y: 9.8,
    z: -34,
    speed: 0,
    direction: 1,
    stoppedAtStationId: 'metro_kiosk',
    stationLabel: 'Mirpur 10 Metro',
  };

  let trainStopTimer = 2.5;
  let lastStoppedStation = 'metro_kiosk';

  // 6. Chunked Dhaka City Buildings across the entire 2.1km x 2.1km map (using pooled BoxGeometries!)
  const blueTankMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4, metalness: 0.1 })
  );
  const darkRoofMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 }));
  const shutterMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.45 })
  );

  interface BuildingSpec {
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
    facadeIdx: number;
    awningColor?: number;
  }

  const buildings: BuildingSpec[] = [
    // Inner Mirpur 10 Core
    { x: 30, z: 24, w: 12, d: 10, h: 16, facadeIdx: 0, awningColor: 0x0f766e },
    { x: 24, z: 44, w: 11, d: 12, h: 20, facadeIdx: 2 },
    { x: 48, z: 26, w: 14, d: 12, h: 14, facadeIdx: 1, awningColor: 0xb45309 },
    { x: 48, z: 48, w: 15, d: 14, h: 24, facadeIdx: 0 },
    { x: -30, z: 24, w: 12, d: 11, h: 15, facadeIdx: 1, awningColor: 0x1d4ed8 },
    { x: -24, z: 44, w: 12, d: 12, h: 22, facadeIdx: 0 },
    { x: -48, z: 24, w: 14, d: 11, h: 18, facadeIdx: 2 },
    { x: -48, z: 48, w: 15, d: 14, h: 25, facadeIdx: 1 },
    { x: -30, z: -26, w: 12, d: 11, h: 17, facadeIdx: 2, awningColor: 0x991b1b },
    { x: -25, z: -46, w: 12, d: 13, h: 21, facadeIdx: 0 },
    { x: -49, z: -26, w: 14, d: 12, h: 15, facadeIdx: 1 },
    { x: -49, z: -48, w: 15, d: 14, h: 23, facadeIdx: 2 },
    { x: 34, z: -28, w: 12, d: 11, h: 18, facadeIdx: 0, awningColor: 0x047857 },
    { x: 26, z: -48, w: 12, d: 13, h: 22, facadeIdx: 1 },
    { x: 52, z: -26, w: 14, d: 12, h: 16, facadeIdx: 2 },
    { x: 50, z: -48, w: 15, d: 14, h: 26, facadeIdx: 0 },
  ];

  // Procedurally populate ALL city blocks in the 3.2km x 3.2km Dhaka map!
  const awningPalette = [0x0f766e, 0xb45309, 0x1d4ed8, 0x991b1b, 0x047857, undefined, undefined];
  BLOCK_BANDS.forEach(([minX, maxX], bx) => {
    BLOCK_BANDS.forEach(([minZ, maxZ], bz) => {
      if (bx === 0 && bz === 0) return;
      const cxAbs = (minX + maxX) / 2;
      const czAbs = (minZ + maxZ) / 2;

      quadrantSigns.forEach(([sx, sz], qi) => {
        if (sx > 0 && sz < 0 && bx === 1 && bz === 0) return; // Mirpur 14 Park
        if (sx > 0 && sz < 0 && bx === 5 && bz === 7) return; // Airport Runway & Apron
        if (sx < 0 && sz > 0 && bx === 4 && bz === 7) return; // Dhanmondi Lake clear pocket
        if (sx > 0 && sz > 0 && bx === 3 && bz === 10) return; // Motijheel Shapla Chattar plaza
        if (sx < 0 && sz > 0 && bx === 1 && bz === 0) {
          buildings.push({
            x: sx * (cxAbs + 12),
            z: sz * (czAbs + 18),
            w: 16,
            d: 14,
            h: 20,
            facadeIdx: 2,
          });
          return;
        }

        const hash = (bx * 17 + bz * 31 + qi * 13) % 97;
        buildings.push({
          x: sx * (minX + 24),
          z: sz * (minZ + 24),
          w: 14 + (hash % 3),
          d: 12 + (hash % 3),
          h: 16 + ((hash * 3) % 14),
          facadeIdx: (bx + bz + qi) % 3,
          awningColor: awningPalette[hash % awningPalette.length],
        });
        buildings.push({
          x: sx * (maxX - 24),
          z: sz * (maxZ - 24),
          w: 16 + (hash % 3),
          d: 14 + (hash % 3),
          h: 20 + ((hash * 5) % 16),
          facadeIdx: (bx + bz + qi + 1) % 3,
        });
      });
    });
  });

  // Shared 1x1x1 Unit Cube scaled per building (keeps GPU geometry count super low for 3GB RAM!)
  const unitBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const unitTankGeo = trackGeo(new THREE.CylinderGeometry(0.65, 0.65, 1.35, 8));
  const awningMatCache = new Map<number, THREE.MeshStandardMaterial>();
  const getAwningMat = (hex: number) => {
    let m = awningMatCache.get(hex);
    if (!m) {
      m = trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.6 }));
      awningMatCache.set(hex, m);
    }
    return m;
  };

  buildings.forEach((b) => {
    const body = new THREE.Mesh(
      unitBoxGeo,
      buildingFacadeMats[b.facadeIdx % buildingFacadeMats.length]
    );
    body.scale.set(b.w, b.h, b.d);
    body.position.set(b.x, 0.16 + b.h / 2, b.z);
    body.castShadow = true;
    body.receiveShadow = true;
    getChunkGroup(b.x, b.z).add(body);

    const dg = getChunkDetailGroup(b.x, b.z);

    const roof = new THREE.Mesh(unitBoxGeo, darkRoofMat);
    roof.scale.set(b.w + 0.3, 0.45, b.d + 0.3);
    roof.position.set(b.x, 0.16 + b.h + 0.22, b.z);
    dg.add(roof);

    const tank = new THREE.Mesh(unitTankGeo, blueTankMat);
    tank.position.set(b.x + b.w * 0.22, 0.16 + b.h + 1.1, b.z + b.d * 0.18);
    dg.add(tank);

    const shutter = new THREE.Mesh(unitBoxGeo, shutterMat);
    shutter.scale.set(b.w + 0.08, 2.6, b.d + 0.08);
    shutter.position.set(b.x, 0.16 + 1.3, b.z);
    dg.add(shutter);

    if (b.awningColor) {
      const awning = new THREE.Mesh(unitBoxGeo, getAwningMat(b.awningColor));
      awning.scale.set(b.w * 0.8, 0.22, 1.8);
      awning.position.set(b.x, 0.16 + 2.8, b.z + (b.z > 0 ? -b.d / 2 - 0.8 : b.d / 2 + 0.8));
      awning.rotation.x = b.z > 0 ? 0.2 : -0.2;
      dg.add(awning);
    }

    boxColliders.push({
      minX: b.x - b.w / 2 - 0.15,
      maxX: b.x + b.w / 2 + 0.15,
      minZ: b.z - b.d / 2 - 0.15,
      maxZ: b.z + b.d / 2 + 0.15,
      maxY: b.h + 1.5,
      tag: 'building',
    });
  });

  // 7. Interactive Shops, Police Box & Landmarks
  const stallLightBulbs: THREE.MeshStandardMaterial[] = [];
  const createSignMesh = (tex: THREE.CanvasTexture, w = 3.2, h = 0.8) => {
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: tex,
        emissiveIntensity: 0.15,
        roughness: 0.4,
      })
    );
    return new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, 0.12)), mat);
  };

  // A) Mama'r Cha Stall
  {
    const g = new THREE.Group();
    const counter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 1.05, 1.4)), woodMat);
    counter.position.y = 0.525;
    counter.castShadow = true;
    g.add(counter);
    [[-1.4, -0.55], [1.4, -0.55], [-1.4, 0.55], [1.4, 0.55]].forEach(([px, pz]) => {
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 6)), woodMat);
      post.position.set(px, 1.25, pz);
      g.add(post);
    });
    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 0.12, 2.4)), tinMat);
    roof.position.y = 2.55;
    roof.rotation.x = 0.12;
    g.add(roof);
    const sign = createSignMesh(textures.shopSigns.cha_stall, 3.0, 0.75);
    sign.position.set(0, 2.2, -0.8);
    sign.rotation.y = Math.PI;
    g.add(sign);
    const bulbMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.4 })
    );
    stallLightBulbs.push(bulbMat);
    const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.14, 8, 8)), bulbMat);
    bulb.position.set(0, 2.32, -0.2);
    g.add(bulb);
    g.position.set(17.5, 0.16, 16.5);
    g.rotation.y = -Math.PI * 0.25;
    getChunkGroup(17.5, 16.5).add(g);
    boxColliders.push({ minX: 15.8, maxX: 19.2, minZ: 15.2, maxZ: 17.8, maxY: 2.8, tag: 'cha_stall' });
  }

  // B) Mirpur Deshi Mart
  {
    const g = new THREE.Group();
    const kiosk = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.8, 2.6, 2.2)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.65 }))
    );
    kiosk.position.y = 1.3;
    kiosk.castShadow = true;
    g.add(kiosk);
    const sign = createSignMesh(textures.shopSigns.deshi_mart, 3.6, 0.85);
    sign.position.set(0, 2.95, -1.12);
    sign.rotation.y = Math.PI;
    g.add(sign);
    g.position.set(-18, 0.16, 18);
    g.rotation.y = Math.PI * 0.25;
    getChunkGroup(-18, 18).add(g);
    boxColliders.push({ minX: -20.0, maxX: -16.0, minZ: 16.2, maxZ: 19.8, maxY: 3.2, tag: 'deshi_mart' });
  }

  // C) Dhaka Kacchi & Fuchka Cart
  {
    const g = new THREE.Group();
    const cartBody = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.6, 1.0, 1.4)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55 }))
    );
    cartBody.position.y = 0.72;
    g.add(cartBody);
    const umbrella = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(1.75, 0.65, 8)),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.rickshawArt, roughness: 0.6 }))
    );
    umbrella.position.set(0.4, 3.0, 0);
    g.add(umbrella);
    const sign = createSignMesh(textures.shopSigns.biryani_cart, 2.5, 0.65);
    sign.position.set(0, 1.75, 0.75);
    g.add(sign);
    g.position.set(-17.5, 0.16, -17.5);
    g.rotation.y = Math.PI * 0.25;
    getChunkGroup(-17.5, -17.5).add(g);
    boxColliders.push({ minX: -19.2, maxX: -15.8, minZ: -19.0, maxZ: -16.0, maxY: 3.4, tag: 'biryani_cart' });
  }

  // D) All 8 Metro Gate Kiosks
  const metroKioskSpecs = [
    { x: 14.5, z: -1260, signTex: textures.shopSigns.metro_uttara_north, tag: 'metro_uttara_north' },
    { x: 14.5, z: -620, signTex: textures.shopSigns.metro_uttara, tag: 'metro_uttara' },
    { x: 14.5, z: -180, signTex: textures.shopSigns.metro_11, tag: 'metro_11' },
    { x: 14.5, z: -24, signTex: textures.shopSigns.metro_kiosk, tag: 'metro_kiosk' },
    { x: 14.5, z: 180, signTex: textures.shopSigns.metro_kazipara, tag: 'metro_kazipara' },
    { x: 14.5, z: 495, signTex: textures.shopSigns.metro_agargaon, tag: 'metro_agargaon' },
    { x: 14.5, z: 720, signTex: textures.shopSigns.metro_farmgate, tag: 'metro_farmgate' },
    { x: 14.5, z: 1120, signTex: textures.shopSigns.metro_motijheel, tag: 'metro_motijheel' },
  ];
  metroKioskSpecs.forEach((mk) => {
    const g = new THREE.Group();
    const booth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 2.5, 2.0)), metroTealMat);
    booth.position.y = 1.25;
    g.add(booth);
    const sign = createSignMesh(mk.signTex, 3.1, 0.75);
    sign.position.set(0, 2.95, 1.08);
    g.add(sign);
    g.position.set(mk.x, 0.16, mk.z);
    getChunkGroup(mk.x, mk.z).add(g);
    boxColliders.push({
      minX: mk.x - 1.8,
      maxX: mk.x + 1.8,
      minZ: mk.z - 1.2,
      maxZ: mk.z + 1.2,
      maxY: 3.2,
      tag: mk.tag,
    });
  });

  // E) Mirpur 10 Career & Work Hub
  {
    const g = new THREE.Group();
    const desk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 1.05, 1.3)), woodMat);
    desk.position.y = 0.525;
    g.add(desk);
    const sign = createSignMesh(textures.shopSigns.gig_stand, 3.0, 0.75);
    sign.position.set(0, 2.5, -0.45);
    g.add(sign);
    g.position.set(24, 0.16, -16.5);
    g.rotation.y = -Math.PI * 0.2;
    getChunkGroup(24, -16.5).add(g);
    boxColliders.push({ minX: 22.4, maxX: 25.6, minZ: -17.8, maxZ: -15.2, maxY: 3.1, tag: 'gig_stand' });
  }

  // F) DMP Traffic Police Box
  {
    const g = new THREE.Group();
    const policeBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.5 }));
    const policeYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 }));
    const box = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 2.4, 2.2)), policeBlueMat);
    box.position.y = 1.2;
    box.castShadow = true;
    g.add(box);
    const roof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.0, 0.7, 4)), policeYellowMat);
    roof.position.y = 2.75;
    roof.rotation.y = Math.PI / 4;
    g.add(roof);
    const sign = createSignMesh(textures.shopSigns.police_box, 2.2, 0.55);
    sign.position.set(0, 2.1, 1.15);
    g.add(sign);
    g.position.set(-12.5, 0.16, 12.5);
    g.rotation.y = Math.PI * 0.25;
    getChunkGroup(-12.5, 12.5).add(g);
    boxColliders.push({ minX: -13.8, maxX: -11.2, minZ: 11.2, maxZ: 13.8, maxY: 3.2, tag: 'police_box' });
  }

  // G) Regional Dhaka Hubs across all 14 districts
  const regionalKiosks = [
    { x: -18, z: -96, color: 0x713f12, awningColor: 0xf59e0b, tex: textures.shopSigns.mirpur11_bazar, tag: 'mirpur11_bazar' },
    { x: -18, z: -275, color: 0x7f1d1d, awningColor: 0xef4444, tex: textures.shopSigns.pallabi_hub, tag: 'pallabi_hub' },
    { x: -18, z: 275, color: 0x312e81, awningColor: 0x6366f1, tex: textures.shopSigns.shewrapara_mart, tag: 'shewrapara_mart' },
    { x: -620, z: 18, color: 0x7c2d12, awningColor: 0xf97316, tex: textures.shopSigns.gabtoli_hub, tag: 'gabtoli_hub' },
    { x: 620, z: -18, color: 0x1e3a8a, awningColor: 0x3b82f6, tex: textures.shopSigns.banani_gate, tag: 'banani_gate' },
    { x: 480, z: -822, color: 0x0f172a, awningColor: 0x38bdf8, tex: textures.shopSigns.airport_terminal, tag: 'airport_terminal' },
    { x: -18, z: -1270, color: 0x065f46, awningColor: 0xfacc15, tex: textures.shopSigns.uttara_sector_hub, tag: 'uttara_sector_hub' },
    { x: 835, z: -228, color: 0x1e293b, awningColor: 0x2dd4bf, tex: textures.shopSigns.gulshan_circle, tag: 'gulshan_circle' },
    { x: 1235, z: 182, color: 0x115e59, awningColor: 0xfde047, tex: textures.shopSigns.badda_rampura_hub, tag: 'badda_rampura_hub' },
    { x: 1090, z: 822, color: 0x7c2d12, awningColor: 0xfb923c, tex: textures.shopSigns.khilgaon_flyover, tag: 'khilgaon_flyover' },
    { x: 115, z: 704, color: 0x3730a3, awningColor: 0x818cf8, tex: textures.shopSigns.farmgate_hub, tag: 'farmgate_hub' },
    { x: -480, z: 472, color: 0x713f12, awningColor: 0xfcd34d, tex: textures.shopSigns.mohammadpur_townhall, tag: 'mohammadpur_townhall' },
    { x: -380, z: 822, color: 0x14532d, awningColor: 0x4ade80, tex: textures.shopSigns.dhanmondi_lake, tag: 'dhanmondi_lake' },
    { x: 275, z: 1085, color: 0x1e3a8a, awningColor: 0xfacc15, tex: textures.shopSigns.motijheel_shapla, tag: 'motijheel_shapla' },
    { x: -195, z: 1222, color: 0x881337, awningColor: 0xfbbf24, tex: textures.shopSigns.puran_dhaka_gate, tag: 'puran_dhaka_gate' },
    { x: 835, z: 1365, color: 0x7f1d1d, awningColor: 0xfca5a5, tex: textures.shopSigns.jatrabari_hub, tag: 'jatrabari_hub' },
    { x: 22, z: 1455, color: 0x0c4a6e, awningColor: 0x38bdf8, tex: textures.shopSigns.sadarghat_terminal, tag: 'sadarghat_terminal' },
  ];
  regionalKiosks.forEach((rk) => {
    const g = new THREE.Group();
    const stall = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(6.2, 2.8, 3.4)),
      trackMat(new THREE.MeshStandardMaterial({ color: rk.color, roughness: 0.7 }))
    );
    stall.position.y = 1.4;
    stall.castShadow = true;
    g.add(stall);
    const awning = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(6.8, 0.22, 2.4)),
      trackMat(new THREE.MeshStandardMaterial({ color: rk.awningColor, roughness: 0.55 }))
    );
    awning.position.set(0, 2.6, 2.0);
    awning.rotation.x = 0.2;
    g.add(awning);
    const sign = createSignMesh(rk.tex, 5.4, 1.0);
    sign.position.set(0, 3.3, 1.75);
    g.add(sign);
    g.position.set(rk.x, 0.16, rk.z);
    getChunkGroup(rk.x, rk.z).add(g);
    boxColliders.push({
      minX: rk.x - 3.2,
      maxX: rk.x + 3.2,
      minZ: rk.z - 1.9,
      maxZ: rk.z + 1.9,
      maxY: 3.6,
      tag: rk.tag,
    });
  });

  // Iconic District Landmarks: Airport ATC/Runway, Motijheel Shapla Chattar, Sadarghat Launch Boats, Dhanmondi Lake
  {
    // 1. Hazrat Shahjalal Airport Runway & Control Tower (Bimanbondor)
    const chAir = getChunkGroup(505, -860);
    const runway = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(82, 0.08, 22)), asphaltMat);
    runway.position.set(505, 0.2, -868);
    chAir.add(runway);
    const atc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.2, 3.2, 22, 8)), concreteMat);
    atc.position.set(478, 11, -838);
    chAir.add(atc);
    const atcCab = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.4, 3.4, 3.4, 8)), metroTealMat);
    atcCab.position.set(478, 22.8, -838);
    chAir.add(atcCab);
    boxColliders.push({ minX: 474, maxX: 482, minZ: -842, maxZ: -834, maxY: 25, tag: 'airport_atc' });

    // 2. Motijheel Shapla Chattar Monument
    const chMot = getChunkGroup(295, 1110);
    const basePool = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(9.5, 10, 0.4, 24)), riverMat);
    basePool.position.set(295, 0.36, 1115);
    chMot.add(basePool);
    const shaplaCore = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(3.8, 0)), curbWhiteMat);
    shaplaCore.position.set(295, 4.2, 1115);
    chMot.add(shaplaCore);
    circleColliders.push({ x: 295, z: 1115, radius: 9.8, maxY: 9, tag: 'shapla_chattar' });

    // 3. Dhanmondi Lake Pocket
    const chDhan = getChunkGroup(-395, 860);
    const dhanLake = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(58, 0.1, 48)), riverMat);
    dhanLake.position.set(-395, 0.21, 865);
    chDhan.add(dhanLake);

    // 4. Sadarghat Passenger Launch Vessels on Buriganga
    const chSad = getChunkGroup(10, 1540);
    [-28, 34].forEach((bx) => {
      const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11, 2.8, 34)), curbWhiteMat);
      hull.position.set(bx, 1.4, 1590);
      chSad.add(hull);
      const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.2, 2.2, 26)), curbRedMat);
      deck.position.set(bx, 3.8, 1590);
      chSad.add(deck);
    });
  }

  // H) Mirpur Sher-e-Bangla Cricket Stadium Gate
  {
    const g = new THREE.Group();
    const gateGreenMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.5 }));
    const wall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10, 4.8, 3.5)), gateGreenMat);
    wall.position.y = 2.4;
    wall.castShadow = true;
    g.add(wall);
    const arch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12, 1.4, 4.2)), curbRedMat);
    arch.position.y = 5.4;
    g.add(arch);
    const sign = createSignMesh(textures.shopSigns.stadium_gate, 7.2, 1.25);
    sign.position.set(0, 5.4, -2.18);
    sign.rotation.y = Math.PI;
    g.add(sign);
    [-8, 8].forEach((tx) => {
      const tower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.45, 0.85, 22, 8)), darkSteelMat);
      tower.position.set(tx, 11, 10);
      g.add(tower);
      const panel = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(4.2, 2.4, 0.4)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xfef9c3, emissiveIntensity: 0.7 }))
      );
      panel.position.set(tx, 21.5, 9.6);
      panel.rotation.x = 0.25;
      g.add(panel);
    });
    g.position.set(-96, 0.16, 18);
    getChunkGroup(-96, 18).add(g);
    boxColliders.push({ minX: -101.2, maxX: -90.8, minZ: 16.0, maxZ: 20.0, maxY: 6.2, tag: 'stadium_gate' });
  }

  // I) Mirpur 14 Lakefront Park
  {
    const g = new THREE.Group();
    const parkLawn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(36, 0.08, 34)), grassMat);
    parkLawn.position.set(6, 0.04, -12);
    g.add(parkLawn);
    const pond = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(8.5, 8.5, 0.12, 24)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.18, metalness: 0.35 }))
    );
    pond.position.set(10, 0.06, -15);
    g.add(pond);
    const kiosk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.6, 2.5, 2.4)), metroTealMat);
    kiosk.position.set(0, 1.25, 0);
    g.add(kiosk);
    const sign = createSignMesh(textures.shopSigns.park_cafe, 3.6, 0.85);
    sign.position.set(0, 2.9, 1.25);
    g.add(sign);
    g.position.set(96, 0.16, -18);
    getChunkGroup(96, -18).add(g);
    boxColliders.push({ minX: 94.0, maxX: 98.0, minZ: -19.4, maxZ: -16.6, maxY: 3.3, tag: 'park_cafe' });
    circleColliders.push({ x: 106, z: -33, radius: 8.6, maxY: 1.5, tag: 'park_pond' });
  }

  // 8. Destructible City Props across the 3x larger map
  const coneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 }));
  const coneStripeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 }));
  const crateMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85 }));
  const binMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.6 }));

  const spawnDestructibleProp = (kind: PropKind, x: number, z: number, rotY = 0) => {
    const g = new THREE.Group();
    let radius = 0.55;

    if (kind === 'cone') {
      const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.08, 0.46)), coneMat);
      base.position.y = 0.04;
      g.add(base);
      const cone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.18, 0.65, 8)), coneMat);
      cone.position.y = 0.36;
      g.add(cone);
      const band = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.14, 0.14, 8)), coneStripeMat);
      band.position.y = 0.38;
      g.add(band);
      radius = 0.45;
    } else if (kind === 'crate') {
      const box = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.85, 0.78, 0.85)), crateMat);
      box.position.y = 0.39;
      g.add(box);
      const trim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 0.12, 0.9)), woodMat);
      trim.position.y = 0.72;
      g.add(trim);
      radius = 0.65;
    } else if (kind === 'bench') {
      const top = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.75, 0.1, 0.55)), woodMat);
      top.position.y = 0.48;
      g.add(top);
      [-0.65, 0.65].forEach((lx) => {
        const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.46, 0.46)), darkSteelMat);
        leg.position.set(lx, 0.23, 0);
        g.add(leg);
      });
      radius = 0.85;
    } else if (kind === 'bin') {
      const body = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.24, 0.78, 8)), binMat);
      body.position.y = 0.39;
      g.add(body);
      const lid = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.31, 0.31, 0.1, 8)), darkSteelMat);
      lid.position.y = 0.8;
      g.add(lid);
      radius = 0.48;
    } else {
      const pot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.52, 0.95)), concreteMat);
      pot.position.y = 0.26;
      g.add(pot);
      const shrub = new THREE.Mesh(
        trackGeo(new THREE.DodecahedronGeometry(0.45, 0)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.8 }))
      );
      shrub.position.y = 0.68;
      g.add(shrub);
      radius = 0.65;
    }

    const homeY = getGroundHeight(x, z);
    g.position.set(x, homeY, z);
    g.rotation.y = rotY;
    getChunkGroup(x, z).add(g);

    destructibleProps.push({
      mesh: g,
      kind,
      homeX: x,
      homeY,
      homeZ: z,
      homeRotY: rotY,
      radius,
      smashed: false,
      vx: 0,
      vy: 0,
      vz: 0,
      rotSpeedX: 0,
      rotSpeedZ: 0,
      respawnTimer: 0,
    });
  };

  const propPlacements: Array<[PropKind, number, number, number]> = [
    ['cone', 14.5, 8.2, 0], ['cone', 14.5, -8.2, 0], ['cone', -14.5, 8.2, 0], ['cone', -14.5, -8.2, 0],
    ['cone', 8.2, 14.5, 0], ['cone', -8.2, 14.5, 0], ['cone', 8.2, -14.5, 0], ['cone', -8.2, -14.5, 0],
    ['bench', 20.5, 18.8, 0.4], ['crate', 21.5, 15.2, 0.2], ['bin', 15.2, 23.0, 0],
    ['crate', -21.5, 16.5, 0.1], ['bin', -15.5, 22.5, 0], ['bench', -23.0, 22.0, -0.3],
    ['bench', -21.2, -16.5, 0.5], ['crate', -20.0, -21.5, 0.3], ['bin', -15.0, -24.0, 0],
    ['cone', 11.5, -24.0, 0], ['bin', 17.8, -21.0, 0], ['crate', 27.5, -14.5, 0],
    ['cone', 8.2, -55, 0], ['cone', -8.2, -55, 0], ['crate', -14.0, -88, 0.2],
    ['bench', -14.5, -101, 0], ['bin', 13.0, -86, 0], ['planter', 13.0, -98, 0],
    ['cone', -55, 8.2, 0], ['crate', -88, 13.5, 0.4], ['bench', -92, 13.5, 0],
    ['planter', 55, -13.5, 0], ['bench', 90, -14.0, 0], ['bin', 88, 13.5, 0],
    ['cone', 8.2, 55, 0], ['crate', 14.0, 88, 0.3], ['bin', -14.0, 88, 0],
  ];
  for (let d = 180; d <= 1460; d += 140) {
    propPlacements.push(['cone', 8.2, -d, 0], ['crate', -13, -d + 8, 0.2]);
    propPlacements.push(['cone', -8.2, d, 0], ['bin', 13, d - 8, 0]);
    propPlacements.push(['crate', -d, 13, 0.3], ['bench', d, -13, 0]);
  }
  propPlacements.forEach(([k, px, pz, r]) => spawnDestructibleProp(k, px, pz, r));

  // 9. Chunked Shade & Krishnochura Trees across 3.2km x 3.2km
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.34, 2.8, 7));
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 }));
  const canopyGeo = trackGeo(new THREE.DodecahedronGeometry(1.9, 1));
  const canopyGreenMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.82 }));
  const canopyRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.78 }));

  const treeCoords: Array<[number, number]> = [
    [15, 32], [15, 52], [35, 15], [56, 15],
    [-15, 32], [-15, 52], [-35, 15], [-56, 15],
    [-15, -32], [-15, -52], [-35, -15], [-56, -15],
    [15, -42], [15, -58], [36, -15], [56, -15],
    [3.8, 4.8], [-3.8, -4.8],
  ];
  for (let d = 92; d <= 1510; d += 68) {
    treeCoords.push([15, -d], [-15, -d], [15, d], [-15, d], [-d, 15], [-d, -15], [d, 15], [d, -15]);
  }
  treeCoords.forEach(([tx, tz], idx) => {
    if (isMainOrCrossRoad(tx, tz)) return;
    const isRoundabout = Math.hypot(tx, tz) < 8;
    const baseY = isRoundabout ? 0.22 : 0.16;
    const scale = isRoundabout ? 0.85 : 0.95 + (idx % 3) * 0.14;

    const tg = new THREE.Group();
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 1.4 * scale;
    trunk.scale.set(scale, scale, scale);
    tg.add(trunk);

    const canopy = new THREE.Mesh(canopyGeo, idx % 3 === 0 ? canopyRedMat : canopyGreenMat);
    canopy.position.y = 3.25 * scale;
    canopy.scale.set(scale * 1.15, scale * 0.85, scale * 1.15);
    tg.add(canopy);

    tg.position.set(tx, baseY, tz);
    getChunkGroup(tx, tz).add(tg);
    circleColliders.push({ x: tx, z: tz, radius: 0.42 * scale, maxY: 5.0, tag: 'tree' });
  });

  // 10. Chunked Dhaka Streetlamps (LOD detailGroup so distant lamps cull cleanly!)
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 5.2, 6));
  const bulbGeo = trackGeo(new THREE.BoxGeometry(0.55, 0.16, 0.28));
  const lampBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xffd166,
      emissiveIntensity: 0.15,
      roughness: 0.25,
    })
  );

  for (let d = 24; d <= 1510; d += 54) {
    const coords: Array<[number, number]> = [
      [13.8, d], [-13.8, d], [13.8, -d], [-13.8, -d],
      [d, 13.8], [d, -13.8], [-d, 13.8], [-d, -13.8],
    ];
    coords.forEach(([lx, lz]) => {
      if (isMainOrCrossRoad(lx, lz)) return;
      const lg = new THREE.Group();
      const pole = new THREE.Mesh(poleGeo, darkSteelMat);
      pole.position.y = 2.6;
      lg.add(pole);

      const bulb = new THREE.Mesh(bulbGeo, lampBulbMat);
      const inwardX = Math.abs(lx) < 20 ? -Math.sign(lx) * 0.35 : 0;
      const inwardZ = Math.abs(lz) < 20 ? -Math.sign(lz) * 0.35 : 0;
      bulb.position.set(inwardX, 5.2, inwardZ);
      lg.add(bulb);

      lg.position.set(lx, 0.16, lz);
      getChunkDetailGroup(lx, lz).add(lg);
    });
  }

  // 11. 20 Frequent Dhaka Bus Stands with Waiting Passengers!
  const bsRoofGeo = trackGeo(new THREE.BoxGeometry(4.2, 0.14, 1.8));
  const bsPostGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 2.55, 6));
  const bsBenchGeo = trackGeo(new THREE.BoxGeometry(2.6, 0.45, 0.55));
  const bsSignGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.65, 0.14));
  const bsSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    })
  );
  const bsRoofMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.35, metalness: 0.35 }));
  const bsWaitShirtMats = [
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.7 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.7 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.7 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.7 })),
  ];
  const bsSkinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb97d4b, roughness: 0.75 }));
  const bsWaitBodyGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.95, 0.24));
  const bsWaitHeadGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.28, 0.28));
  const bsBayGeo = trackGeo(new THREE.RingGeometry(1.6, 2.0, 20));
  const bsBayMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );

  BUS_STANDS.forEach((bs) => {
    const bsg = new THREE.Group();

    const roof = new THREE.Mesh(bsRoofGeo, bsRoofMat);
    roof.position.y = 2.55;
    roof.rotation.x = 0.08;
    bsg.add(roof);

    [-1.7, 1.7].forEach((px) => {
      const post = new THREE.Mesh(bsPostGeo, darkSteelMat);
      post.position.set(px, 1.28, -0.55);
      bsg.add(post);
    });

    const bench = new THREE.Mesh(bsBenchGeo, woodMat);
    bench.position.set(0, 0.23, -0.35);
    bsg.add(bench);

    const signPost = new THREE.Mesh(bsPostGeo, darkSteelMat);
    signPost.position.set(2.35, 1.35, 0.2);
    bsg.add(signPost);

    const signBoard = new THREE.Mesh(bsSignGeo, bsSignMat);
    signBoard.position.set(2.35, 2.65, 0.2);
    bsg.add(signBoard);

    // 4 Waiting Passengers queuing at the Bus Stand curb
    for (let w = 0; w < 4; w++) {
      const wx = -1.35 + w * 0.92;
      const body = new THREE.Mesh(bsWaitBodyGeo, bsWaitShirtMats[w]);
      body.position.set(wx, 0.48, 0.55);
      bsg.add(body);
      const head = new THREE.Mesh(bsWaitHeadGeo, bsSkinMat);
      head.position.set(wx, 1.12, 0.55);
      bsg.add(head);
    }

    bsg.position.set(bs.x, 0.16, bs.z);
    bsg.rotation.y = bs.yaw;
    getChunkGroup(bs.x, bs.z).add(bsg);

    const bayRing = new THREE.Mesh(bsBayGeo, bsBayMat);
    bayRing.rotation.x = -Math.PI / 2;
    bayRing.position.set(bs.x, 0.18, bs.z);
    getChunkGroup(bs.x, bs.z).add(bayRing);
  });

  // 12. Interactable Ground Rings & Active Mission Beacon
  const ringMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x14b8a6,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const ringGeo = trackGeo(new THREE.RingGeometry(1.15, 1.45, 24));
  MIRPUR_INTERACTABLES.forEach((pt) => {
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pt.position.x, 0.18, pt.position.z);
    getChunkGroup(pt.position.x, pt.position.z).add(ring);
  });

  const gigBeaconGroup = new THREE.Group();
  const beaconMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.75,
      roughness: 0.2,
    })
  );
  const beaconDiamond = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.95, 0)), beaconMat);
  beaconDiamond.position.y = 5.4;
  gigBeaconGroup.add(beaconDiamond);
  gigBeaconGroup.visible = false;
  worldGroup.add(gigBeaconGroup);

  function getGroundHeight(x: number, z: number): number {
    const distSq = x * x + z * z;
    if (distSq <= 8.2 * 8.2) return 0.22;
    if (distSq <= 15.8 * 15.8) return 0.02;
    if (!isMainOrCrossRoad(x, z) && Math.abs(x) <= 1555 && Math.abs(z) <= 1555) {
      return 0.16;
    }
    return 0.02;
  }

  function checkPropSmash(
    x: number,
    y: number,
    z: number,
    impactRadius: number,
    velX: number,
    velZ: number,
    speed: number
  ): PropSmashResult {
    let smashedCount = 0;
    let bonusTaka = 0;
    let hitPosition: { x: number; y: number; z: number } | null = null;

    if (speed < 2.2) return { smashedCount, bonusTaka, hitPosition };

    for (let i = 0; i < destructibleProps.length; i++) {
      const p = destructibleProps[i];
      if (p.smashed) continue;
      if (Math.abs(y - p.homeY) > 1.8) continue;

      const dx = p.mesh.position.x - x;
      const dz = p.mesh.position.z - z;
      const minD = impactRadius + p.radius;
      if (dx * dx + dz * dz <= minD * minD) {
        p.smashed = true;
        p.respawnTimer = 32;
        const dist = Math.max(0.1, Math.hypot(dx, dz));
        const pushSpeed = Math.max(6.5, speed * 1.15);
        p.vx = (dx / dist) * pushSpeed + velX * 0.45;
        p.vz = (dz / dist) * pushSpeed + velZ * 0.45;
        p.vy = 4.6 + Math.random() * 2.5;
        p.rotSpeedX = (Math.random() - 0.5) * 14;
        p.rotSpeedZ = (Math.random() - 0.5) * 14;

        smashedCount += 1;
        if (p.kind === 'crate' || p.kind === 'bench') {
          bonusTaka += 10;
        }
        hitPosition = {
          x: p.mesh.position.x,
          y: p.mesh.position.y + 0.4,
          z: p.mesh.position.z,
        };
      }
    }

    return { smashedCount, bonusTaka, hitPosition };
  }

  function updateChunkVisibility(
    camX: number,
    camZ: number,
    camFwdX: number,
    camFwdZ: number,
    renderDistanceChunks: number
  ): number {
    const camCx = camX / CHUNK_SIZE;
    const camCz = camZ / CHUNK_SIZE;
    const maxChunkDist = Math.max(1, Math.min(10, renderDistanceChunks)) + 0.35;
    const fwdLen = Math.hypot(camFwdX, camFwdZ) || 1;
    const fx = camFwdX / fwdLen;
    const fz = camFwdZ / fwdLen;
    const showDetails = currentQuality !== 'low';

    let visibleCount = 0;

    for (let i = 0; i < chunks.length; i++) {
      const ch = chunks[i];
      const dCx = ch.cx - camCx;
      const dCz = ch.cz - camCz;
      const chunkDist = Math.hypot(dCx, dCz);

      if (chunkDist > maxChunkDist) {
        ch.group.visible = false;
        continue;
      }

      if (chunkDist <= 1.35) {
        ch.group.visible = true;
        ch.detailGroup.visible = showDetails || chunkDist <= 0.85;
        visibleCount++;
        continue;
      }

      const toX = ch.centerX - camX;
      const toZ = ch.centerZ - camZ;
      const toLen = Math.hypot(toX, toZ) || 1;
      const dot = (toX / toLen) * fx + (toZ / toLen) * fz;

      const isVisible = dot > 0.14;
      ch.group.visible = isVisible;
      if (isVisible) {
        ch.detailGroup.visible =
          currentQuality === 'ultra' ? true : showDetails && chunkDist <= 2.1;
        visibleCount++;
      }
    }

    return visibleCount;
  }

  function summonMetroToStation(stationId: string) {
    const target = stationSpecs.find((s) => s.id === stationId);
    if (!target) return;
    metroTrainGroup.position.z = target.z;
    metroState.z = target.z;
    metroState.speed = 0;
    metroState.stoppedAtStationId = target.id;
    metroState.stationLabel = target.label;
    lastStoppedStation = target.id;
    trainStopTimer = 4.5;
  }

  let currentQuality: GraphicsQuality = 'medium';

  function update(
    dt: number,
    elapsed: number,
    nightFactor: number,
    activeGigTargetId: string | null
  ) {
    if (trainStopTimer > 0) {
      trainStopTimer -= dt;
      metroState.speed = 0;
    } else {
      const cruiseSpeed = 28; // Express MRT-6 across 2km corridor!
      metroState.speed = cruiseSpeed;
      const nextZ = metroTrainGroup.position.z + metroState.direction * cruiseSpeed * dt;

      let stopped = false;
      for (let i = 0; i < stationSpecs.length; i++) {
        const st = stationSpecs[i];
        if (st.id === lastStoppedStation) continue;
        const crossedForward =
          metroState.direction === 1 &&
          metroTrainGroup.position.z < st.z &&
          nextZ >= st.z;
        const crossedBack =
          metroState.direction === -1 &&
          metroTrainGroup.position.z > st.z &&
          nextZ <= st.z;

        if (crossedForward || crossedBack) {
          metroTrainGroup.position.z = st.z;
          trainStopTimer = 4.2;
          lastStoppedStation = st.id;
          metroState.stoppedAtStationId = st.id;
          metroState.stationLabel = st.label;
          metroState.speed = 0;
          stopped = true;
          break;
        }
      }

      if (!stopped) {
        metroTrainGroup.position.z = nextZ;
        metroState.stoppedAtStationId = null;
        if (nextZ >= 1240) {
          metroTrainGroup.position.z = 1240;
          metroState.direction = -1;
          lastStoppedStation = '';
        } else if (nextZ <= -1380) {
          metroTrainGroup.position.z = -1380;
          metroState.direction = 1;
          lastStoppedStation = '';
        }
      }
    }
    metroState.z = metroTrainGroup.position.z;

    if (!metroState.stoppedAtStationId) {
      if (metroState.z < -950) metroState.stationLabel = 'Uttara Sector Corridor';
      else if (metroState.z < -400) metroState.stationLabel = 'Mirpur 12 Corridor';
      else if (metroState.z < -105) metroState.stationLabel = 'Mirpur 11 Corridor';
      else if (metroState.z > 900) metroState.stationLabel = 'Motijheel · Paltan Corridor';
      else if (metroState.z > 600) metroState.stationLabel = 'Farmgate · Tejgaon Corridor';
      else if (metroState.z > 320) metroState.stationLabel = 'Agargaon · Shewrapara';
      else if (metroState.z > 85) metroState.stationLabel = 'Kazipara Corridor';
      else metroState.stationLabel = 'Mirpur 10 Corridor';
    }

    const windowGlow = THREE.MathUtils.clamp((nightFactor - 0.15) * 1.4, 0, 0.95);
    buildingFacadeMats.forEach((m) => {
      m.emissiveIntensity = windowGlow;
    });
    lampBulbMat.emissiveIntensity = 0.15 + nightFactor * 2.1;
    stallLightBulbs.forEach((m) => {
      m.emissiveIntensity = 0.3 + nightFactor * 1.6;
    });
    trainWindowMat.emissiveIntensity = 0.15 + nightFactor * 1.2;
    monumentGlowMat.emissiveIntensity = 0.25 + nightFactor * 1.1;
    crownOrb.rotation.y = elapsed * 0.6;

    for (let i = 0; i < destructibleProps.length; i++) {
      const p = destructibleProps[i];
      if (!p.smashed) continue;

      p.respawnTimer -= dt;
      if (p.respawnTimer <= 0) {
        p.smashed = false;
        p.mesh.visible = true;
        p.mesh.position.set(p.homeX, p.homeY, p.homeZ);
        p.mesh.rotation.set(0, p.homeRotY, 0);
        continue;
      }

      if (p.respawnTimer < 26) {
        p.mesh.visible = false;
        continue;
      }

      p.vy -= 18 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rotSpeedX * dt;
      p.mesh.rotation.z += p.rotSpeedZ * dt;

      const floor = getGroundHeight(p.mesh.position.x, p.mesh.position.z);
      if (p.mesh.position.y < floor) {
        p.mesh.position.y = floor;
        p.vy = Math.abs(p.vy) * 0.32;
        p.vx *= 0.65;
        p.vz *= 0.65;
        p.rotSpeedX *= 0.5;
        p.rotSpeedZ *= 0.5;
      }
    }

    if (activeGigTargetId) {
      const target = MIRPUR_INTERACTABLES.find((p) => p.id === activeGigTargetId);
      if (target) {
        gigBeaconGroup.visible = true;
        gigBeaconGroup.position.set(target.position.x, 0, target.position.z);
        beaconDiamond.rotation.y = elapsed * 2.2;
        beaconDiamond.position.y = 5.2 + Math.sin(elapsed * 3.5) * 0.4;
      } else {
        gigBeaconGroup.visible = false;
      }
    } else {
      gigBeaconGroup.visible = false;
    }
    void currentQuality;
  }

  function setRainState(rainIntensity: number) {
    if (currentQuality === 'ultra') {
      asphaltMat.roughness = Math.max(0.14, 0.82 - rainIntensity * 0.66);
      asphaltMat.metalness = 0.06 + rainIntensity * 0.24;
    } else {
      asphaltMat.roughness = 0.88 - rainIntensity * 0.44;
      asphaltMat.metalness = 0.05 + rainIntensity * 0.08;
    }
  }

  function setQuality(quality: GraphicsQuality) {
    currentQuality = quality;
    const bump = quality === 'ultra' ? 0.045 : quality === 'high' ? 0.02 : 0;
    asphaltMat.bumpScale = bump;
    sidewalkMat.bumpScale = bump * 0.75;
  }

  const buildingFootprints: BuildingFootprint[] = buildings.map((b) => ({
    x: b.x,
    z: b.z,
    w: b.w,
    d: b.d,
  }));

  return {
    worldGroup,
    boxColliders,
    circleColliders,
    buildingFootprints,
    metroState,
    getGroundHeight,
    checkPropSmash,
    updateChunkVisibility,
    summonMetroToStation,
    update,
    setRainState,
    setQuality,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
