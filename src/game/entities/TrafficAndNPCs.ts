import * as THREE from 'three';
import { GraphicsQuality, TrafficSignalAxis, VehicleKind } from '../types';
import { ProceduralTexturePack } from '../textures';
import { soundEngine } from '../audio';
import { DriveableVehicle } from './DriveableVehicle';
import { CHUNK_SIZE, CROSS_ROAD_CENTERS, WORLD_LIMIT } from '../world/MirpurWorld';

interface NPCAgent {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  x: number;
  z: number;
  baseX: number;
  baseZ: number;
  axis: 'x' | 'z';
  range: number;
  dir: number;
  speed: number;
  phase: number;
}

interface HawkerAgent {
  group: THREE.Group;
  hawkerArm: THREE.Mesh;
  customerHead: THREE.Mesh;
  x: number;
  z: number;
  phase: number;
}

interface TrafficPoliceAgent {
  group: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  isController: boolean;
  phase: number;
  whistleCooldown: number;
}

export interface TrafficUpdateResult {
  caughtByPolice: boolean;
}

const WRAP_LIMIT = WORLD_LIMIT - 25; // ±1535m across the 3.2km x 3.2km Greater Dhaka map
const JAM_JUNCTIONS = [-720, -249, -161, -73, 0, 73, 161, 249, 450, 720, 1200];

export class TrafficAndNPCManager {
  public readonly group = new THREE.Group();
  public currentSignal: TrafficSignalAxis = 'ns_go';
  public readonly vehicles: DriveableVehicle[] = [];

  private signalTimer = 0;
  private npcs: NPCAgent[] = [];
  private hawkers: HawkerAgent[] = [];
  private policeOfficers: TrafficPoliceAgent[] = [];
  private disposables: Array<{ dispose: () => void }> = [];
  private quality: GraphicsQuality = 'low';

  constructor(textures: ProceduralTexturePack) {
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.disposables.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.disposables.push(m);
      return m;
    };

    const spawnLaneVehicle = (
      kind: VehicleKind,
      routeType: 'ns_lane' | 'ew_lane',
      roadCenter: number,
      laneOffset: number,
      dir: number,
      progress: number,
      speed: number
    ) => {
      const v = new DriveableVehicle({
        kind,
        isPersonal: false,
        canopyTex: textures.rickshawArt,
        contactShadowTex: textures.contactShadow,
      });
      v.routeType = routeType;
      v.roadCenter = roadCenter;
      v.laneOffset = laneOffset;
      v.dir = dir;
      v.progress = progress;
      v.aiMaxSpeed = speed;
      v.aiCurrentSpeed = speed;
      v.setOccupied(true);
      if (routeType === 'ew_lane') {
        v.position.set(progress, 0.02, roadCenter + laneOffset);
        v.yaw = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        v.position.set(roadCenter + laneOffset, 0.02, progress);
        v.yaw = dir > 0 ? 0 : Math.PI;
      }
      v.group.position.copy(v.position);
      v.group.rotation.y = v.yaw;
      this.group.add(v.group);
      this.vehicles.push(v);
    };

    // 1. Mirpur 10 Golchottor Roundabout Ring Vehicles (busy circle with Bus, Microbus, Rickshaw, CNG)
    const ringConfigs: Array<{ kind: VehicleKind; angle: number; lane: number; speed: number }> = [
      { kind: 'cng', angle: 0.15, lane: 10.2, speed: 0.48 },
      { kind: 'rickshaw', angle: 1.05, lane: 13.5, speed: 0.34 },
      { kind: 'bus', angle: 1.95, lane: 10.6, speed: 0.4 },
      { kind: 'microbus', angle: 2.85, lane: 13.2, speed: 0.5 },
      { kind: 'cng', angle: 3.75, lane: 10.2, speed: 0.49 },
      { kind: 'rickshaw', angle: 4.65, lane: 13.5, speed: 0.33 },
      { kind: 'bus', angle: 5.5, lane: 10.5, speed: 0.42 },
    ];
    ringConfigs.forEach((cfg) => {
      const v = new DriveableVehicle({
        kind: cfg.kind,
        isPersonal: false,
        canopyTex: textures.rickshawArt,
        contactShadowTex: textures.contactShadow,
      });
      v.routeType = 'ring';
      v.roadCenter = 0;
      v.angle = cfg.angle;
      v.laneOffset = cfg.lane;
      v.aiMaxSpeed = cfg.speed;
      v.aiCurrentSpeed = cfg.speed;
      v.setOccupied(true);
      v.position.set(Math.cos(cfg.angle) * cfg.lane, 0.02, Math.sin(cfg.angle) * cfg.lane);
      v.yaw = -cfg.angle;
      v.group.position.copy(v.position);
      v.group.rotation.y = v.yaw;
      this.group.add(v.group);
      this.vehicles.push(v);
    });

    // 2A. Dense Dhaka Traffic Jams: Buses, Rickshaws, Microbuses & CNGs!
    const kindCycle: VehicleKind[] = [
      'bus',
      'rickshaw',
      'microbus',
      'cng',
      'bus',
      'microbus',
      'rickshaw',
      'bus',
      'cng',
      'microbus',
      'rickshaw',
    ];
    const speedFor = (k: VehicleKind, idx: number) =>
      k === 'microbus'
        ? 9.6 + (idx % 3) * 0.5
        : k === 'cng'
        ? 8.8 + (idx % 3) * 0.45
        : k === 'bus'
        ? 7.2 + (idx % 3) * 0.4
        : 4.3 + (idx % 3) * 0.25;

    let seq = 0;

    // Dense central Dhaka jam belt (-480..480) every 21m on both main avenues (HIGH JAM)
    for (let p = -480; p <= 480; p += 21) {
      if (Math.abs(p) < 20) continue;

      const k1 = kindCycle[seq % kindCycle.length];
      spawnLaneVehicle(k1, 'ns_lane', 0, 4.1, -1, p, speedFor(k1, seq));
      seq++;
      const k2 = kindCycle[(seq + 2) % kindCycle.length];
      spawnLaneVehicle(k2, 'ns_lane', 0, -4.1, 1, p + 9, speedFor(k2, seq));
      seq++;

      const k3 = kindCycle[(seq + 1) % kindCycle.length];
      spawnLaneVehicle(k3, 'ew_lane', 0, 4.1, 1, p - 7, speedFor(k3, seq));
      seq++;
      const k4 = kindCycle[(seq + 4) % kindCycle.length];
      spawnLaneVehicle(k4, 'ew_lane', 0, -4.1, -1, p + 7, speedFor(k4, seq));
      seq++;
    }

    // Outer Dhaka main corridors (-1480..-490 and 490..1480) every 44m
    for (let p = -1480; p <= 1480; p += 44) {
      if (Math.abs(p) < 495) continue;

      const k1 = kindCycle[seq % kindCycle.length];
      spawnLaneVehicle(k1, 'ns_lane', 0, 4.1, -1, p, speedFor(k1, seq));
      seq++;
      const k2 = kindCycle[(seq + 3) % kindCycle.length];
      spawnLaneVehicle(k2, 'ns_lane', 0, -4.1, 1, p + 16, speedFor(k2, seq));
      seq++;

      const k3 = kindCycle[(seq + 2) % kindCycle.length];
      spawnLaneVehicle(k3, 'ew_lane', 0, 4.1, 1, p - 12, speedFor(k3, seq));
      seq++;
      const k4 = kindCycle[(seq + 5) % kindCycle.length];
      spawnLaneVehicle(k4, 'ew_lane', 0, -4.1, -1, p + 12, speedFor(k4, seq));
      seq++;
    }

    // 2B. Heavy Traffic across Cross-Streets (6 vehicles/axis on major hubs, 3/axis on outer blocks)
    CROSS_ROAD_CENTERS.forEach((center, rIdx) => {
      if (center === 0) return;
      const isMajorHub =
        Math.abs(center) <= 350 ||
        Math.abs(center) === 450 ||
        Math.abs(center) === 680 ||
        Math.abs(center) === 800 ||
        Math.abs(center) === 1200;

      const slots = isMajorHub ? [-780, -340, -125, 95, 290, 680] : [-680, -40, 620];
      slots.forEach((offsetSeed, sIdx) => {
        const idx = rIdx * 7 + sIdx;
        const nsK1 = kindCycle[idx % kindCycle.length];
        const nsK2 = kindCycle[(idx + 3) % kindCycle.length];
        spawnLaneVehicle(nsK1, 'ns_lane', center, -2.35, 1, offsetSeed - 30, speedFor(nsK1, idx));
        spawnLaneVehicle(nsK2, 'ns_lane', center, 2.35, -1, offsetSeed + 35, speedFor(nsK2, idx + 1));

        const ewK1 = kindCycle[(idx + 1) % kindCycle.length];
        const ewK2 = kindCycle[(idx + 4) % kindCycle.length];
        spawnLaneVehicle(ewK1, 'ew_lane', center, 2.35, 1, offsetSeed + 15, speedFor(ewK1, idx));
        spawnLaneVehicle(ewK2, 'ew_lane', center, -2.35, -1, offsetSeed - 45, speedFor(ewK2, idx + 2));
      });
    });

    // Shared NPC & Footpath Hawker Assets (Low-poly, reused geometries/materials)
    const npcShirtColors = [0x0284c7, 0xd97706, 0xbe123c, 0x059669, 0x7c3aed, 0xe2e8f0];
    const npcSkinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb97d4b, roughness: 0.75 }));
    const npcPantsMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 }));
    const npcTorsoGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.58, 0.26));
    const npcHeadGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.32, 0.32));
    const npcLimbGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.56, 0.16));

    // 3. Footpath Hawkers Doing Business along Sidewalks ("ফুটপাতে হকাররা বিজনেস করছে")
    const cartWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 }));
    const tarpBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.8 }));
    const canopyColors = [0xdc2626, 0xea580c, 0x059669, 0xca8a04, 0x7c3aed];
    const canopyMats = canopyColors.map((c) =>
      trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.65 }))
    );
    const mangoMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 }));
    const melonMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.6 }));
    const clothStackMats = [
      trackMat(new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.7 })),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.7 })),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.7 })),
    ];
    const chromePoleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.6 }));

    const tableGeo = trackGeo(new THREE.BoxGeometry(1.85, 0.66, 0.95));
    const tarpGeo = trackGeo(new THREE.BoxGeometry(1.92, 0.08, 1.02));
    const poleGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 2.35, 6));
    const umbrellaGeo = trackGeo(new THREE.ConeGeometry(1.35, 0.55, 6));
    const itemBoxGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.24, 0.34));
    const fruitPileGeo = trackGeo(new THREE.SphereGeometry(0.16, 6, 5));
    const jarGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.32, 6));

    type HawkerKind = 'fruit' | 'clothes' | 'snacks' | 'shoes';
    const hawkerSpecs: Array<{ x: number; z: number; yaw: number; kind: HawkerKind }> = [
      // Mirpur 10 High-Density Footpath Market (East, West, North, South sidewalks)
      { x: 11.4, z: 26, yaw: -Math.PI / 2, kind: 'snacks' },
      { x: 11.4, z: 36, yaw: -Math.PI / 2, kind: 'fruit' },
      { x: 11.4, z: 46, yaw: -Math.PI / 2, kind: 'clothes' },
      { x: 11.4, z: 56, yaw: -Math.PI / 2, kind: 'shoes' },
      { x: 11.4, z: 66, yaw: -Math.PI / 2, kind: 'snacks' },
      { x: -11.4, z: 28, yaw: Math.PI / 2, kind: 'fruit' },
      { x: -11.4, z: 38, yaw: Math.PI / 2, kind: 'snacks' },
      { x: -11.4, z: 48, yaw: Math.PI / 2, kind: 'clothes' },
      { x: -11.4, z: 58, yaw: Math.PI / 2, kind: 'shoes' },
      { x: -11.4, z: -26, yaw: Math.PI / 2, kind: 'fruit' },
      { x: -11.4, z: -38, yaw: Math.PI / 2, kind: 'clothes' },
      { x: -11.4, z: -49, yaw: Math.PI / 2, kind: 'snacks' },
      { x: -11.4, z: -60, yaw: Math.PI / 2, kind: 'shoes' },
      { x: 11.4, z: -38, yaw: -Math.PI / 2, kind: 'fruit' },
      { x: 11.4, z: -50, yaw: -Math.PI / 2, kind: 'snacks' },
      { x: 11.4, z: -62, yaw: -Math.PI / 2, kind: 'clothes' },
      { x: 26, z: 11.4, yaw: Math.PI, kind: 'clothes' },
      { x: 38, z: 11.4, yaw: Math.PI, kind: 'fruit' },
      { x: 50, z: 11.4, yaw: Math.PI, kind: 'snacks' },
      { x: -26, z: -11.4, yaw: 0, kind: 'snacks' },
      { x: -38, z: -11.4, yaw: 0, kind: 'shoes' },
      { x: -50, z: -11.4, yaw: 0, kind: 'clothes' },
      // Mirpur 11, Pallabi & Mirpur 12 Busy Sidewalks
      { x: -11.4, z: -90, yaw: Math.PI / 2, kind: 'fruit' },
      { x: -11.4, z: -104, yaw: Math.PI / 2, kind: 'clothes' },
      { x: 11.4, z: -96, yaw: -Math.PI / 2, kind: 'snacks' },
      { x: 11.4, z: -170, yaw: -Math.PI / 2, kind: 'clothes' },
      { x: -11.4, z: -178, yaw: Math.PI / 2, kind: 'shoes' },
      { x: -11.4, z: -275, yaw: Math.PI / 2, kind: 'snacks' },
      { x: 11.4, z: -282, yaw: -Math.PI / 2, kind: 'fruit' },
      { x: 11.4, z: -612, yaw: -Math.PI / 2, kind: 'clothes' },
      { x: -11.4, z: -622, yaw: Math.PI / 2, kind: 'snacks' },
      // Uttara & Airport Road
      { x: -11.4, z: -1258, yaw: Math.PI / 2, kind: 'fruit' },
      { x: 11.4, z: -1268, yaw: -Math.PI / 2, kind: 'clothes' },
      { x: 468, z: -808, yaw: 0, kind: 'snacks' },
      // Kazipara, Shewrapara & Agargaon Footpaths
      { x: 11.4, z: 172, yaw: -Math.PI / 2, kind: 'snacks' },
      { x: -11.4, z: 184, yaw: Math.PI / 2, kind: 'fruit' },
      { x: -11.4, z: 268, yaw: Math.PI / 2, kind: 'shoes' },
      { x: 11.4, z: 278, yaw: -Math.PI / 2, kind: 'clothes' },
      { x: 11.4, z: 488, yaw: -Math.PI / 2, kind: 'snacks' },
      { x: -11.4, z: 498, yaw: Math.PI / 2, kind: 'fruit' },
      // Farmgate, Mohammadpur & Dhanmondi High-Density Hawkers
      { x: 11.4, z: 702, yaw: -Math.PI / 2, kind: 'snacks' },
      { x: 11.4, z: 714, yaw: -Math.PI / 2, kind: 'clothes' },
      { x: 11.4, z: 726, yaw: -Math.PI / 2, kind: 'shoes' },
      { x: -11.4, z: 710, yaw: Math.PI / 2, kind: 'fruit' },
      { x: -468, z: 461, yaw: Math.PI, kind: 'fruit' },
      { x: -480, z: 461, yaw: Math.PI, kind: 'clothes' },
      { x: -368, z: 811, yaw: Math.PI, kind: 'snacks' },
      { x: -382, z: 811, yaw: Math.PI, kind: 'fruit' },
      // Motijheel, Puran Dhaka, Gulshan, Badda, Jatrabari & Sadarghat
      { x: 11.4, z: 1106, yaw: -Math.PI / 2, kind: 'shoes' },
      { x: 11.4, z: 1120, yaw: -Math.PI / 2, kind: 'snacks' },
      { x: 262, z: 1071, yaw: Math.PI, kind: 'snacks' },
      { x: 276, z: 1071, yaw: Math.PI, kind: 'clothes' },
      { x: -175, z: 1208, yaw: Math.PI, kind: 'clothes' },
      { x: -189, z: 1208, yaw: Math.PI, kind: 'snacks' },
      { x: 822, z: -217, yaw: Math.PI, kind: 'fruit' },
      { x: 1226, z: 171, yaw: Math.PI, kind: 'clothes' },
      { x: 11.4, z: 1438, yaw: -Math.PI / 2, kind: 'fruit' },
      { x: -11.4, z: 1442, yaw: Math.PI / 2, kind: 'snacks' },
    ];

    hawkerSpecs.forEach((spec, idx) => {
      const hg = new THREE.Group();

      // Footpath Table / Van Cart + Blue Tarpaulin
      const base = new THREE.Mesh(tableGeo, cartWoodMat);
      base.position.y = 0.33;
      hg.add(base);

      const tarp = new THREE.Mesh(tarpGeo, idx % 2 === 0 ? tarpBlueMat : canopyMats[idx % canopyMats.length]);
      tarp.position.y = 0.68;
      hg.add(tarp);

      // Umbrella Canopy
      const pole = new THREE.Mesh(poleGeo, chromePoleMat);
      pole.position.set(0, 1.45, -0.2);
      hg.add(pole);

      const umbrella = new THREE.Mesh(umbrellaGeo, canopyMats[(idx + 1) % canopyMats.length]);
      umbrella.position.set(0, 2.55, -0.2);
      hg.add(umbrella);

      // Merchandise on stall
      if (spec.kind === 'fruit') {
        for (let f = -2; f <= 2; f++) {
          const fruit = new THREE.Mesh(fruitPileGeo, f % 2 === 0 ? mangoMat : melonMat);
          fruit.position.set(f * 0.34, 0.85, 0.14);
          hg.add(fruit);
        }
      } else if (spec.kind === 'clothes') {
        for (let c = -1; c <= 1; c++) {
          const stack = new THREE.Mesh(itemBoxGeo, clothStackMats[(c + 1 + idx) % clothStackMats.length]);
          stack.position.set(c * 0.56, 0.84, 0.08);
          hg.add(stack);
        }
      } else if (spec.kind === 'snacks') {
        const bowl = new THREE.Mesh(jarGeo, chromePoleMat);
        bowl.position.set(-0.35, 0.86, 0.1);
        hg.add(bowl);
        const jar = new THREE.Mesh(jarGeo, mangoMat);
        jar.position.set(0.35, 0.86, 0.1);
        hg.add(jar);
      } else {
        for (let s = -2; s <= 2; s++) {
          const shoe = new THREE.Mesh(itemBoxGeo, clothStackMats[Math.abs(s) % clothStackMats.length]);
          shoe.scale.set(0.6, 0.45, 0.7);
          shoe.position.set(s * 0.36, 0.78, 0.14);
          hg.add(shoe);
        }
      }

      // Hawker NPC behind stall waving/selling
      const hawkerShirtMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: npcShirtColors[(idx + 2) % npcShirtColors.length],
          roughness: 0.7,
        })
      );
      const hTorso = new THREE.Mesh(npcTorsoGeo, hawkerShirtMat);
      hTorso.position.set(0, 0.98, -0.78);
      hg.add(hTorso);
      const hHead = new THREE.Mesh(npcHeadGeo, npcSkinMat);
      hHead.position.set(0, 1.48, -0.78);
      hg.add(hHead);
      const hLeftLeg = new THREE.Mesh(npcLimbGeo, npcPantsMat);
      hLeftLeg.position.set(-0.12, 0.38, -0.78);
      hg.add(hLeftLeg);
      const hRightLeg = new THREE.Mesh(npcLimbGeo, npcPantsMat);
      hRightLeg.position.set(0.12, 0.38, -0.78);
      hg.add(hRightLeg);
      const hawkerArm = new THREE.Mesh(npcLimbGeo, hawkerShirtMat);
      hawkerArm.position.set(0.32, 1.05, -0.76);
      hg.add(hawkerArm);

      // Customer NPC browsing in front of the hawker stall
      const custShirtMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: npcShirtColors[(idx + 4) % npcShirtColors.length],
          roughness: 0.7,
        })
      );
      const cTorso = new THREE.Mesh(npcTorsoGeo, custShirtMat);
      cTorso.position.set(0.22, 0.98, 0.88);
      hg.add(cTorso);
      const customerHead = new THREE.Mesh(npcHeadGeo, npcSkinMat);
      customerHead.position.set(0.22, 1.48, 0.88);
      hg.add(customerHead);
      const cLeftLeg = new THREE.Mesh(npcLimbGeo, npcPantsMat);
      cLeftLeg.position.set(0.1, 0.38, 0.88);
      hg.add(cLeftLeg);
      const cRightLeg = new THREE.Mesh(npcLimbGeo, npcPantsMat);
      cRightLeg.position.set(0.34, 0.38, 0.88);
      hg.add(cRightLeg);

      hg.position.set(spec.x, 0.16, spec.z);
      hg.rotation.y = spec.yaw;
      this.group.add(hg);

      this.hawkers.push({
        group: hg,
        hawkerArm,
        customerHead,
        x: spec.x,
        z: spec.z,
        phase: idx * 1.1,
      });
    });

    // 4. Dhaka NPC Pedestrians across all 14 Dhaka Regions
    const npcRoutes: Array<{ x: number; z: number; axis: 'x' | 'z'; range: number; speed: number }> = [
      // Mirpur 10 Hub
      { x: 11.8, z: 32, axis: 'z', range: 14, speed: 1.7 },
      { x: 26, z: 11.8, axis: 'x', range: 12, speed: 1.5 },
      { x: -11.8, z: 30, axis: 'z', range: 12, speed: 1.8 },
      { x: -28, z: 11.8, axis: 'x', range: 14, speed: 1.6 },
      { x: -11.8, z: -32, axis: 'z', range: 14, speed: 1.65 },
      { x: -30, z: -11.8, axis: 'x', range: 12, speed: 1.5 },
      { x: 11.8, z: -34, axis: 'z', range: 14, speed: 1.9 },
      { x: 30, z: -11.8, axis: 'x', range: 14, speed: 1.6 },
      // Mirpur 1-14 Spine & Stadium
      { x: -12, z: -92, axis: 'z', range: 12, speed: 1.6 },
      { x: 12, z: -180, axis: 'z', range: 14, speed: 1.75 },
      { x: -12, z: -270, axis: 'z', range: 12, speed: 1.55 },
      { x: 12, z: 180, axis: 'z', range: 14, speed: 1.7 },
      { x: -12, z: 270, axis: 'z', range: 12, speed: 1.6 },
      { x: -88, z: 12, axis: 'x', range: 12, speed: 1.55 },
      { x: 88, z: -12, axis: 'x', range: 12, speed: 1.5 },
      { x: 12, z: -618, axis: 'z', range: 16, speed: 1.75 },
      { x: -615, z: 12, axis: 'x', range: 16, speed: 1.6 },
      { x: 615, z: -12, axis: 'x', range: 16, speed: 1.65 },
      // Uttara Sectors 1-18 & Airport Area
      { x: -12, z: -1265, axis: 'z', range: 16, speed: 1.7 },
      { x: 24, z: -1272, axis: 'x', range: 15, speed: 1.55 },
      { x: 472, z: -815, axis: 'x', range: 18, speed: 1.65 },
      // Gulshan, Banani, Badda & Rampura
      { x: 828, z: -222, axis: 'x', range: 16, speed: 1.6 },
      { x: 842, z: -235, axis: 'z', range: 15, speed: 1.7 },
      { x: 1228, z: 176, axis: 'x', range: 16, speed: 1.65 },
      // Agargaon, Shewrapara, Farmgate & Tejgaon
      { x: 12, z: 495, axis: 'z', range: 16, speed: 1.7 },
      { x: 112, z: 696, axis: 'x', range: 16, speed: 1.65 },
      { x: -12, z: 720, axis: 'z', range: 16, speed: 1.75 },
      // Mohammadpur & Dhanmondi
      { x: -475, z: 465, axis: 'x', range: 16, speed: 1.6 },
      { x: -375, z: 815, axis: 'x', range: 18, speed: 1.55 },
      // Khilgaon, Motijheel & Paltan
      { x: 1085, z: 815, axis: 'x', range: 16, speed: 1.65 },
      { x: 268, z: 1078, axis: 'x', range: 18, speed: 1.75 },
      { x: 12, z: 1120, axis: 'z', range: 16, speed: 1.7 },
      // Puran Dhaka, Jatrabari & Sadarghat
      { x: -188, z: 1215, axis: 'x', range: 16, speed: 1.6 },
      { x: 828, z: 1358, axis: 'x', range: 16, speed: 1.7 },
      { x: 16, z: 1448, axis: 'x', range: 20, speed: 1.6 },
      { x: -16, z: 1445, axis: 'z', range: 14, speed: 1.55 },
    ];
    npcRoutes.forEach((route, idx) => {
      const npcGroup = new THREE.Group();
      const shirtMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: npcShirtColors[idx % npcShirtColors.length],
          roughness: 0.7,
        })
      );

      const torso = new THREE.Mesh(npcTorsoGeo, shirtMat);
      torso.position.y = 0.98;
      torso.castShadow = true;
      npcGroup.add(torso);

      const head = new THREE.Mesh(npcHeadGeo, npcSkinMat);
      head.position.y = 1.48;
      npcGroup.add(head);

      const leftLeg = new THREE.Mesh(npcLimbGeo, npcPantsMat);
      leftLeg.position.set(-0.12, 0.38, 0);
      npcGroup.add(leftLeg);

      const rightLeg = new THREE.Mesh(npcLimbGeo, npcPantsMat);
      rightLeg.position.set(0.12, 0.38, 0);
      npcGroup.add(rightLeg);

      const leftArm = new THREE.Mesh(npcLimbGeo, shirtMat);
      leftArm.position.set(-0.32, 0.94, 0);
      npcGroup.add(leftArm);

      const rightArm = new THREE.Mesh(npcLimbGeo, shirtMat);
      rightArm.position.set(0.32, 0.94, 0);
      npcGroup.add(rightArm);

      npcGroup.position.set(route.x, 0.16, route.z);
      this.group.add(npcGroup);

      this.npcs.push({
        group: npcGroup,
        leftLeg,
        rightLeg,
        leftArm,
        rightArm,
        x: route.x,
        z: route.z,
        baseX: route.x,
        baseZ: route.z,
        axis: route.axis,
        range: route.range,
        dir: idx % 2 === 0 ? 1 : -1,
        speed: route.speed,
        phase: idx * 1.2,
      });
    });

    // 5. DMP Traffic Police Officers across major Greater Dhaka junctions
    const dmpShirtMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.6 }));
    const dmpVestMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0x854d0e, emissiveIntensity: 0.25, roughness: 0.45 })
    );
    const dmpPantsMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.75 }));
    const dmpCapMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
    const batonMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }));

    const policeSpecs = [
      { x: -10.5, z: 10.5, isController: true },
      { x: 11.2, z: -21.5, isController: false },
      { x: -24.0, z: -11.0, isController: false },
      { x: 11.2, z: -175, isController: false },
      { x: 11.2, z: 175, isController: false },
      { x: 11.2, z: -612, isController: false },
      { x: 11.2, z: -1255, isController: false },
      { x: 468, z: -810, isController: false },
      { x: 822, z: -215, isController: false },
      { x: 1222, z: 172, isController: false },
      { x: 11.2, z: 492, isController: false },
      { x: 108, z: 710, isController: false },
      { x: -468, z: 462, isController: false },
      { x: -372, z: 810, isController: false },
      { x: 268, z: 1072, isController: false },
      { x: -185, z: 1210, isController: false },
      { x: 825, z: 1352, isController: false },
      { x: 11.2, z: 1450, isController: false },
    ];

    policeSpecs.forEach((spec, idx) => {
      const pg = new THREE.Group();
      const torso = new THREE.Mesh(npcTorsoGeo, dmpShirtMat);
      torso.position.y = 0.98;
      torso.castShadow = true;
      pg.add(torso);

      const vest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.49, 0.42, 0.29)), dmpVestMat);
      vest.position.y = 1.02;
      pg.add(vest);

      const head = new THREE.Mesh(npcHeadGeo, npcSkinMat);
      head.position.y = 1.48;
      pg.add(head);

      const capCrown = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.2, 0.17, 0.12, 10)), dmpCapMat);
      capCrown.position.y = 1.68;
      pg.add(capCrown);

      const capVisor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 0.04, 0.14)), batonMat);
      capVisor.position.set(0, 1.62, 0.17);
      pg.add(capVisor);

      const leftLeg = new THREE.Mesh(npcLimbGeo, dmpPantsMat);
      leftLeg.position.set(-0.12, 0.38, 0);
      pg.add(leftLeg);

      const rightLeg = new THREE.Mesh(npcLimbGeo, dmpPantsMat);
      rightLeg.position.set(0.12, 0.38, 0);
      pg.add(rightLeg);

      const leftArm = new THREE.Mesh(npcLimbGeo, dmpShirtMat);
      leftArm.position.set(-0.32, 0.94, 0);
      pg.add(leftArm);

      const rightArmPivot = new THREE.Group();
      rightArmPivot.position.set(0.32, 1.2, 0);
      const rArmMesh = new THREE.Mesh(npcLimbGeo, dmpShirtMat);
      rArmMesh.position.y = -0.25;
      rightArmPivot.add(rArmMesh);
      const baton = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 6)), batonMat);
      baton.position.set(0, -0.52, 0.14);
      baton.rotation.x = Math.PI / 3;
      rightArmPivot.add(baton);
      pg.add(rightArmPivot);

      pg.position.set(spec.x, 0.16, spec.z);
      this.group.add(pg);

      this.policeOfficers.push({
        group: pg,
        rightArm: rightArmPivot,
        leftLeg,
        rightLeg,
        homeX: spec.x,
        homeZ: spec.z,
        x: spec.x,
        z: spec.z,
        isController: spec.isController,
        phase: idx,
        whistleCooldown: 0,
      });
    });
  }

  public setQuality(q: GraphicsQuality) {
    this.quality = q;
  }

  public findNearestDriveableVehicle(
    x: number,
    z: number,
    maxDist: number,
    exclude?: DriveableVehicle | null
  ): DriveableVehicle | null {
    let best: DriveableVehicle | null = null;
    let bestSq = maxDist * maxDist;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (!v.group.visible || v === exclude) continue;
      const dx = v.position.x - x;
      const dz = v.position.z - z;
      const dSq = dx * dx + dz * dz;
      const reach = maxDist + (v.kind === 'bus' ? 1.5 : v.kind === 'microbus' ? 0.9 : 0);
      if (dSq <= reach * reach && dSq < bestSq) {
        best = v;
        bestSq = dSq;
      }
    }
    return best;
  }

  public update(
    dt: number,
    nightFactor: number,
    playerPos: THREE.Vector3,
    personalVehiclePos: THREE.Vector3,
    activeDrivenVehicle: DriveableVehicle | null,
    policeHeat: number,
    renderDistanceChunks = 3
  ): TrafficUpdateResult {
    this.signalTimer += dt;
    const cyclePos = this.signalTimer % 36;
    if (cyclePos < 12) this.currentSignal = 'ns_go';
    else if (cyclePos < 17) this.currentSignal = 'all_stop';
    else if (cyclePos < 29) this.currentSignal = 'ew_go';
    else this.currentSignal = 'all_stop';

    const maxVisDist =
      this.quality === 'low'
        ? Math.min(130, Math.max(85, renderDistanceChunks * CHUNK_SIZE + 30))
        : Math.max(95, renderDistanceChunks * CHUNK_SIZE + 50);
    const maxVisDistSq = maxVisDist * maxVisDist;
    const simDistSq = Math.max(135 * 135, maxVisDistSq);

    // 1. Update Dense Dhaka Vehicles (Buses, Microbuses, Rickshaws, CNGs) + HIGH Traffic Jams
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v === activeDrivenVehicle) {
        v.group.visible = true;
        continue;
      }

      if (!v.aiControlled) {
        const dxV = v.position.x - playerPos.x;
        const dzV = v.position.z - playerPos.z;
        v.group.visible = dxV * dxV + dzV * dzV <= Math.max(maxVisDistSq, 180 * 180);
        continue;
      }

      const dxP = v.position.x - playerPos.x;
      const dzP = v.position.z - playerPos.z;
      const distSqToPlayer = dxP * dxP + dzP * dzP;

      // Within 65m keep full HIGH traffic jam visible even on Low preset
      const lowQualityDrop = this.quality === 'low' && i % 2 === 1 && distSqToPlayer > 65 * 65;
      const isVisible = distSqToPlayer <= maxVisDistSq && !lowQualityDrop;
      v.group.visible = isVisible;

      // Far-away vehicles outside simulation radius advance cleanly
      if (distSqToPlayer > simDistSq) {
        if (v.routeType === 'ring') {
          v.angle = (v.angle + v.aiMaxSpeed * dt) % (Math.PI * 2);
          v.position.set(Math.cos(v.angle) * v.laneOffset, 0.02, Math.sin(v.angle) * v.laneOffset);
          v.yaw = -v.angle;
        } else if (v.routeType === 'ew_lane') {
          v.progress += v.dir * v.aiMaxSpeed * dt;
          if (Math.abs(v.roadCenter) < 1 && Math.abs(v.progress) < 15.8) {
            v.progress = v.dir > 0 ? 16.0 : -16.0;
          }
          if (v.progress > WRAP_LIMIT) v.progress = -WRAP_LIMIT;
          if (v.progress < -WRAP_LIMIT) v.progress = WRAP_LIMIT;
          v.position.set(v.progress, 0.02, v.roadCenter + v.laneOffset);
          v.yaw = v.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          v.progress += v.dir * v.aiMaxSpeed * dt;
          if (Math.abs(v.roadCenter) < 1 && Math.abs(v.progress) < 15.8) {
            v.progress = v.dir > 0 ? 16.0 : -16.0;
          }
          if (v.progress > WRAP_LIMIT) v.progress = -WRAP_LIMIT;
          if (v.progress < -WRAP_LIMIT) v.progress = WRAP_LIMIT;
          v.position.set(v.roadCenter + v.laneOffset, 0.02, v.progress);
          v.yaw = v.dir > 0 ? 0 : Math.PI;
        }
        continue;
      }

      v.hornCooldown = Math.max(0, v.hornCooldown - dt);
      let mustStop = false;

      // Traffic signal stops at Mirpur 10 Golchottor & major Dhaka junctions (creates natural queues/jams!)
      if (v.routeType === 'ns_lane' && this.currentSignal !== 'ns_go') {
        for (let k = 0; k < JAM_JUNCTIONS.length; k++) {
          const jc = JAM_JUNCTIONS[k];
          if (jc === 0 && Math.abs(v.roadCenter) > 1) continue;
          const stopMin = jc === 0 ? 17.2 : 6.8;
          const stopMax = jc === 0 ? 27.0 : 14.5;
          const distBefore = (jc - v.progress) * v.dir;
          if (distBefore > stopMin && distBefore < stopMax) {
            mustStop = true;
            break;
          }
        }
      } else if (v.routeType === 'ew_lane' && this.currentSignal !== 'ew_go') {
        for (let k = 0; k < JAM_JUNCTIONS.length; k++) {
          const jc = JAM_JUNCTIONS[k];
          if (jc === 0 && Math.abs(v.roadCenter) > 1) continue;
          const stopMin = jc === 0 ? 17.2 : 6.8;
          const stopMax = jc === 0 ? 27.0 : 14.5;
          const distBefore = (jc - v.progress) * v.dir;
          if (distBefore > stopMin && distBefore < stopMax) {
            mustStop = true;
            break;
          }
        }
      }

      const checkActorBlock = (ax: number, az: number, ar: number) => {
        const dx = ax - v.position.x;
        const dz = az - v.position.z;
        const distSq = dx * dx + dz * dz;
        const stopRadius = v.radius + ar + 2.0;
        if (distSq < stopRadius * stopRadius) {
          const fwdX = Math.sin(v.yaw);
          const fwdZ = Math.cos(v.yaw);
          if (dx * fwdX + dz * fwdZ > -0.2) {
            mustStop = true;
            if (v.hornCooldown <= 0) {
              v.hornCooldown = 3.5;
              if (distSqToPlayer < 42 * 42) {
                v.honk();
              }
            }
          }
        }
      };

      if (playerPos.y < 1.8) checkActorBlock(playerPos.x, playerPos.z, 0.5);
      checkActorBlock(personalVehiclePos.x, personalVehiclePos.z, 1.2);
      if (activeDrivenVehicle) {
        checkActorBlock(
          activeDrivenVehicle.position.x,
          activeDrivenVehicle.position.z,
          activeDrivenVehicle.radius
        );
      }

      for (let j = 0; j < this.vehicles.length; j++) {
        if (i === j) continue;
        const other = this.vehicles[j];
        if (!other.aiControlled) continue;

        if (v.routeType === 'ring' && other.routeType === 'ring') {
          if (Math.abs(v.laneOffset - other.laneOffset) < 1.8) {
            let dAngle = other.angle - v.angle;
            while (dAngle < 0) dAngle += Math.PI * 2;
            const arcDist = dAngle * v.laneOffset;
            if (arcDist > 0.1 && arcDist < (v.length + other.length) * 0.65 + 1.5) {
              mustStop = true;
            }
          }
        } else if (
          v.routeType === other.routeType &&
          Math.abs(v.roadCenter - other.roadCenter) < 1.5 &&
          v.dir === other.dir &&
          Math.abs(v.laneOffset - other.laneOffset) < 1.5
        ) {
          const forwardGap = (other.progress - v.progress) * v.dir;
          const minGap = (v.length + other.length) * 0.5 + 1.15;
          if (forwardGap > 0 && forwardGap < minGap) {
            mustStop = true;
          }
        }
      }

      if (mustStop && v.hornCooldown <= 0 && distSqToPlayer < 32 * 32 && Math.random() < 0.012) {
        v.hornCooldown = 5.5 + (i % 4) * 1.2;
        v.honk();
      }

      const targetSpeed = mustStop ? 0 : v.aiMaxSpeed;
      v.aiCurrentSpeed = THREE.MathUtils.damp(v.aiCurrentSpeed, targetSpeed, mustStop ? 9 : 3.5, dt);
      v.setLights(nightFactor, mustStop);

      if (v.routeType === 'ring') {
        v.angle = (v.angle + v.aiCurrentSpeed * dt) % (Math.PI * 2);
        const nx = Math.cos(v.angle) * v.laneOffset;
        const nz = Math.sin(v.angle) * v.laneOffset;
        v.position.set(nx, 0.02, nz);
        v.yaw = -v.angle;
      } else if (v.routeType === 'ew_lane') {
        v.progress += v.dir * v.aiCurrentSpeed * dt;
        if (Math.abs(v.roadCenter) < 1 && Math.abs(v.progress) < 15.8) {
          v.progress = v.dir > 0 ? 16.0 : -16.0;
        }
        if (v.progress > WRAP_LIMIT) v.progress = -WRAP_LIMIT;
        if (v.progress < -WRAP_LIMIT) v.progress = WRAP_LIMIT;
        v.position.set(v.progress, 0.02, v.roadCenter + v.laneOffset);
        v.yaw = v.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        v.progress += v.dir * v.aiCurrentSpeed * dt;
        if (Math.abs(v.roadCenter) < 1 && Math.abs(v.progress) < 15.8) {
          v.progress = v.dir > 0 ? 16.0 : -16.0;
        }
        if (v.progress > WRAP_LIMIT) v.progress = -WRAP_LIMIT;
        if (v.progress < -WRAP_LIMIT) v.progress = WRAP_LIMIT;
        v.position.set(v.roadCenter + v.laneOffset, 0.02, v.progress);
        v.yaw = v.dir > 0 ? 0 : Math.PI;
      }

      if (isVisible) {
        v.group.position.copy(v.position);
        v.group.rotation.y = v.yaw;
      }
    }

    // 2. Update Footpath Hawkers doing business on sidewalks (high density near player)
    const hawkerMaxSq = this.quality === 'low' ? 115 * 115 : maxVisDistSq;
    for (let i = 0; i < this.hawkers.length; i++) {
      const h = this.hawkers[i];
      const dxH = h.x - playerPos.x;
      const dzH = h.z - playerPos.z;
      const dSqH = dxH * dxH + dzH * dzH;
      const visible = dSqH <= hawkerMaxSq && (this.quality !== 'low' || i % 2 === 0 || dSqH < 65 * 65);
      h.group.visible = visible;
      if (!visible) continue;

      h.phase += dt * 3.2;
      h.hawkerArm.rotation.x = -0.65 + Math.sin(h.phase * 1.4) * 0.45;
      h.customerHead.rotation.y = Math.sin(h.phase * 0.7) * 0.28;
    }

    // 3. Update Pedestrians (distance-culled, tighter on 3GB RAM Low preset)
    const npcLowMaxSq = 75 * 75;
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      const dxN = n.x - playerPos.x;
      const dzN = n.z - playerPos.z;
      const distSqN = dxN * dxN + dzN * dzN;
      const visible =
        distSqN <= (this.quality === 'low' ? Math.min(maxVisDistSq, npcLowMaxSq) : maxVisDistSq) &&
        (this.quality !== 'low' || i % 2 === 0 || distSqN < 32 * 32);
      n.group.visible = visible;
      if (!visible) continue;

      if (n.axis === 'x') {
        n.x += n.dir * n.speed * dt;
        if (n.x > n.baseX + n.range) n.dir = -1;
        if (n.x < n.baseX - n.range) n.dir = 1;
        n.group.rotation.y = n.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        n.z += n.dir * n.speed * dt;
        if (n.z > n.baseZ + n.range) n.dir = -1;
        if (n.z < n.baseZ - n.range) n.dir = 1;
        n.group.rotation.y = n.dir > 0 ? 0 : Math.PI;
      }
      n.group.position.set(n.x, 0.16, n.z);
      n.phase += dt * n.speed * 4.5;
      const s = Math.sin(n.phase) * 0.45;
      n.leftLeg.rotation.x = s;
      n.rightLeg.rotation.x = -s;
      n.leftArm.rotation.x = -s * 0.75;
      n.rightArm.rotation.x = s * 0.75;
    }

    // 4. Update DMP Traffic Police (distance-culled)
    let caughtByPolice = false;
    for (let i = 0; i < this.policeOfficers.length; i++) {
      const p = this.policeOfficers[i];
      p.whistleCooldown = Math.max(0, p.whistleCooldown - dt);
      const dxP = playerPos.x - p.x;
      const dzP = playerPos.z - p.z;
      const distSqP = dxP * dxP + dzP * dzP;
      const visible = distSqP <= maxVisDistSq;
      p.group.visible = visible;
      if (!visible) continue;

      const distP = Math.sqrt(distSqP);

      if (!p.isController && policeHeat > 15 && distP < 48 && playerPos.y < 3) {
        const chaseSpeed = 4.5;
        if (distP > 0.2) {
          p.x += (dxP / distP) * chaseSpeed * dt;
          p.z += (dzP / distP) * chaseSpeed * dt;
          p.group.rotation.y = Math.atan2(dxP, dzP);
        }
        p.phase += dt * 11;
        const sw = Math.sin(p.phase) * 0.55;
        p.leftLeg.rotation.x = sw;
        p.rightLeg.rotation.x = -sw;
        p.rightArm.rotation.x = -0.9 + Math.sin(p.phase * 1.5) * 0.3;
        if (p.whistleCooldown <= 0 && distP < 24) {
          p.whistleCooldown = 4.5;
          soundEngine.playWhistle();
        }
        if (distP < 1.95) caughtByPolice = true;
      } else {
        const dxH = p.homeX - p.x;
        const dzH = p.homeZ - p.z;
        const distH = Math.hypot(dxH, dzH);
        if (distH > 0.25) {
          p.x += (dxH / distH) * 2.5 * dt;
          p.z += (dzH / distH) * 2.5 * dt;
          p.group.rotation.y = Math.atan2(dxH, dzH);
          p.phase += dt * 6;
          p.leftLeg.rotation.x = Math.sin(p.phase) * 0.35;
          p.rightLeg.rotation.x = -Math.sin(p.phase) * 0.35;
        } else {
          p.leftLeg.rotation.x = THREE.MathUtils.damp(p.leftLeg.rotation.x, 0, 10, dt);
          p.rightLeg.rotation.x = THREE.MathUtils.damp(p.rightLeg.rotation.x, 0, 10, dt);
          if (p.isController) {
            p.group.rotation.y = this.currentSignal === 'ns_go' ? 0 : Math.PI / 2;
            p.phase += dt * 3.5;
            p.rightArm.rotation.x = -1.2 + Math.sin(p.phase) * 0.45;
          } else {
            p.rightArm.rotation.x = THREE.MathUtils.damp(p.rightArm.rotation.x, 0, 8, dt);
          }
        }
      }
      p.group.position.set(p.x, 0.16, p.z);
    }

    return { caughtByPolice };
  }

  public dispose() {
    this.vehicles.forEach((v) => v.dispose());
    this.disposables.forEach((d) => d.dispose());
  }
}
