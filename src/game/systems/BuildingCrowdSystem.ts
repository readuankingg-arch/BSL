import * as THREE from 'three';
import { GraphicsQuality } from '../types';
import { CHUNK_SIZE } from '../world/MirpurWorld';

export interface BuildingFootprint {
  x: number;
  z: number;
  w: number;
  d: number;
}

interface CrowdCitizen {
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  side: number; // 0..3 perimeter edge or 4 = front standing cluster
  offset: number;
  dir: number;
  speed: number;
  phase: number;
  colorIdx: number;
}

const MAX_BUILDINGS_ACTIVE = 150;
const NPCS_PER_BUILDING = 15;
const MAX_INSTANCES = MAX_BUILDINGS_ACTIVE * NPCS_PER_BUILDING; // 2,250 instanced citizens

const SHIRT_COLORS = [
  new THREE.Color(0x0284c7),
  new THREE.Color(0xd97706),
  new THREE.Color(0xbe123c),
  new THREE.Color(0x059669),
  new THREE.Color(0x7c3aed),
  new THREE.Color(0xe2e8f0),
  new THREE.Color(0x0d9488),
  new THREE.Color(0xea580c),
];

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3(1, 1, 1);

/**
 * High-performance InstancedMesh Crowd System: spawns 15 animated citizens around
 * EVERY nearby building using just 4 GPU draw calls total (3GB RAM & Ultra friendly).
 */
export class BuildingCrowdSystem {
  public readonly group = new THREE.Group();

  private bucketMap = new Map<string, BuildingFootprint[]>();
  private activeCitizens: CrowdCitizen[] = [];
  private activeCount = 0;
  private quality: GraphicsQuality = 'low';

  private lastAnchorX = Infinity;
  private lastAnchorZ = Infinity;
  private refreshTimer = 0;

  private torsoMesh: THREE.InstancedMesh;
  private headMesh: THREE.InstancedMesh;
  private leftLegMesh: THREE.InstancedMesh;
  private rightLegMesh: THREE.InstancedMesh;

  private disposables: Array<{ dispose: () => void }> = [];

  constructor(footprints: BuildingFootprint[]) {
    for (let i = 0; i < footprints.length; i++) {
      const b = footprints[i];
      const gx = Math.round(b.x / CHUNK_SIZE);
      const gz = Math.round(b.z / CHUNK_SIZE);
      const key = `${gx},${gz}`;
      let arr = this.bucketMap.get(key);
      if (!arr) {
        arr = [];
        this.bucketMap.set(key, arr);
      }
      arr.push(b);
    }

    const torsoGeo = new THREE.BoxGeometry(0.42, 0.56, 0.24);
    const headGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
    const legGeo = new THREE.BoxGeometry(0.14, 0.54, 0.15);

    const torsoMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xb97d4b, roughness: 0.76 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82 });

    this.disposables.push(torsoGeo, headGeo, legGeo, torsoMat, headMat, legMat);

    this.torsoMesh = new THREE.InstancedMesh(torsoGeo, torsoMat, MAX_INSTANCES);
    this.headMesh = new THREE.InstancedMesh(headGeo, headMat, MAX_INSTANCES);
    this.leftLegMesh = new THREE.InstancedMesh(legGeo, legMat, MAX_INSTANCES);
    this.rightLegMesh = new THREE.InstancedMesh(legGeo, legMat, MAX_INSTANCES);

    [this.torsoMesh, this.headMesh, this.leftLegMesh, this.rightLegMesh].forEach((m) => {
      m.frustumCulled = false;
      m.count = 0;
      this.group.add(m);
    });

    for (let i = 0; i < MAX_INSTANCES; i++) {
      this.activeCitizens.push({
        cx: 0,
        cz: 0,
        halfW: 5,
        halfD: 5,
        side: 0,
        offset: 0,
        dir: 1,
        speed: 1.4,
        phase: i * 0.7,
        colorIdx: i % SHIRT_COLORS.length,
      });
    }
  }

  public setQuality(q: GraphicsQuality) {
    if (this.quality !== q) {
      this.quality = q;
      this.lastAnchorX = Infinity; // force refresh on next update
    }
  }

  private rebuildAround(anchorX: number, anchorZ: number) {
    const maxBuildings =
      this.quality === 'low'
        ? 36
        : this.quality === 'medium'
        ? 70
        : this.quality === 'high'
        ? 110
        : MAX_BUILDINGS_ACTIVE;

    const searchChunks = this.quality === 'low' ? 1 : 2;
    const gx = Math.round(anchorX / CHUNK_SIZE);
    const gz = Math.round(anchorZ / CHUNK_SIZE);

    const candidates: Array<{ b: BuildingFootprint; distSq: number }> = [];
    for (let dx = -searchChunks; dx <= searchChunks; dx++) {
      for (let dz = -searchChunks; dz <= searchChunks; dz++) {
        const list = this.bucketMap.get(`${gx + dx},${gz + dz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const b = list[i];
          const bx = b.x - anchorX;
          const bz = b.z - anchorZ;
          candidates.push({ b, distSq: bx * bx + bz * bz });
        }
      }
    }

    candidates.sort((a, b) => a.distSq - b.distSq);
    const selectedCount = Math.min(maxBuildings, candidates.length);
    this.activeCount = selectedCount * NPCS_PER_BUILDING;

    let slotIdx = 0;
    for (let i = 0; i < selectedCount; i++) {
      const b = candidates[i].b;
      const halfW = b.w * 0.5 + 1.45;
      const halfD = b.d * 0.5 + 1.45;

      for (let n = 0; n < NPCS_PER_BUILDING; n++) {
        const c = this.activeCitizens[slotIdx];
        c.cx = b.x;
        c.cz = b.z;
        c.halfW = halfW;
        c.halfD = halfD;
        // 15 citizens per building: 10 walking around all 4 sides + 5 chatting/standing at front entrance
        c.side = n < 10 ? n % 4 : 4;
        const frac = ((n * 37 + Math.round(b.x + b.z)) % 100) / 100;
        c.offset = (frac - 0.5) * 2;
        c.dir = n % 2 === 0 ? 1 : -1;
        c.speed = n < 10 ? 0.14 + (n % 4) * 0.035 : 0;
        c.phase = n * 1.15 + (Math.abs(b.x) % 7);
        c.colorIdx = (n + Math.abs(Math.round(b.x + b.z))) % SHIRT_COLORS.length;
        this.torsoMesh.setColorAt(slotIdx, SHIRT_COLORS[c.colorIdx]);
        slotIdx++;
      }
    }

    if (this.torsoMesh.instanceColor) {
      this.torsoMesh.instanceColor.needsUpdate = true;
    }

    this.torsoMesh.count = this.activeCount;
    this.headMesh.count = this.activeCount;
    this.leftLegMesh.count = this.activeCount;
    this.rightLegMesh.count = this.activeCount;
  }

  public update(dt: number, anchorX: number, anchorZ: number) {
    this.refreshTimer += dt;
    const movedSq =
      (anchorX - this.lastAnchorX) * (anchorX - this.lastAnchorX) +
      (anchorZ - this.lastAnchorZ) * (anchorZ - this.lastAnchorZ);

    if (movedSq > 100 || this.refreshTimer >= 0.4) {
      this.lastAnchorX = anchorX;
      this.lastAnchorZ = anchorZ;
      this.refreshTimer = 0;
      this.rebuildAround(anchorX, anchorZ);
    }

    if (this.activeCount === 0) return;

    const baseGroundY = 0.16;

    for (let i = 0; i < this.activeCount; i++) {
      const c = this.activeCitizens[i];
      let px = c.cx;
      let pz = c.cz;
      let yaw = 0;
      let swing = 0;

      if (c.side < 4) {
        c.offset += c.dir * c.speed * dt;
        if (c.offset > 0.95) {
          c.offset = 0.95;
          c.dir = -1;
        } else if (c.offset < -0.95) {
          c.offset = -0.95;
          c.dir = 1;
        }

        if (c.side === 0) {
          px = c.cx + c.offset * c.halfW;
          pz = c.cz + c.halfD;
          yaw = c.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        } else if (c.side === 1) {
          px = c.cx + c.offset * c.halfW;
          pz = c.cz - c.halfD;
          yaw = c.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        } else if (c.side === 2) {
          px = c.cx + c.halfW;
          pz = c.cz + c.offset * c.halfD;
          yaw = c.dir > 0 ? 0 : Math.PI;
        } else {
          px = c.cx - c.halfW;
          pz = c.cz + c.offset * c.halfD;
          yaw = c.dir > 0 ? 0 : Math.PI;
        }

        c.phase += dt * 5.8;
        swing = Math.sin(c.phase) * 0.42;
      } else {
        // Standing / chatting at building entrance
        const angle = (c.phase % (Math.PI * 2));
        px = c.cx + c.offset * (c.halfW * 0.72);
        pz = c.cz + (c.cz > 0 ? -c.halfD - 0.55 : c.halfD + 0.55);
        c.phase += dt * 1.4;
        yaw = angle + Math.sin(c.phase) * 0.35;
      }

      // Torso
      _euler.set(0, yaw, 0);
      _quat.setFromEuler(_euler);
      _pos.set(px, baseGroundY + 0.96, pz);
      _mat4.compose(_pos, _quat, _scale);
      this.torsoMesh.setMatrixAt(i, _mat4);

      // Head
      _pos.set(px, baseGroundY + 1.44, pz);
      _mat4.compose(_pos, _quat, _scale);
      this.headMesh.setMatrixAt(i, _mat4);

      // Left & Right Legs (rotated around local hip offset)
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const legOffset = 0.11;

      _euler.set(swing, yaw, 0, 'YXZ');
      _quat.setFromEuler(_euler);
      _pos.set(px - cosY * legOffset, baseGroundY + 0.38, pz + sinY * legOffset);
      _mat4.compose(_pos, _quat, _scale);
      this.leftLegMesh.setMatrixAt(i, _mat4);

      _euler.set(-swing, yaw, 0, 'YXZ');
      _quat.setFromEuler(_euler);
      _pos.set(px + cosY * legOffset, baseGroundY + 0.38, pz - sinY * legOffset);
      _mat4.compose(_pos, _quat, _scale);
      this.rightLegMesh.setMatrixAt(i, _mat4);
    }

    this.torsoMesh.instanceMatrix.needsUpdate = true;
    this.headMesh.instanceMatrix.needsUpdate = true;
    this.leftLegMesh.instanceMatrix.needsUpdate = true;
    this.rightLegMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
