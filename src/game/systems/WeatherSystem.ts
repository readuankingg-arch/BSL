import * as THREE from 'three';
import { GraphicsQuality, WeatherCondition, WeatherMode } from '../types';

interface RainDrop {
  x: number;
  y: number;
  z: number;
  speed: number;
}

const MAX_DROPS = 960;
const RAIN_AREA_HALF = 25;
const RAIN_TOP_Y = 21;

/**
 * Pooled mobile-friendly Weather System (Sunny, Fog, Rain + Day/Night integration).
 * Uses zero per-frame allocations and a single LineSegments draw call.
 */
export class WeatherSystem {
  public readonly group = new THREE.Group();
  public currentCondition: WeatherCondition = 'sunny';
  public rainIntensity = 0; // 0..1 smooth blend
  public fogFactor = 0; // 0..1 smooth blend

  private mode: WeatherMode = 'auto';
  private autoTimer = 0;
  private cycleDuration = 140; // seconds per weather change in auto mode
  private activeDropCount = 240;

  private drops: RainDrop[] = [];
  private positions: Float32Array;
  private rainGeo: THREE.BufferGeometry;
  private rainMat: THREE.LineBasicMaterial;
  private rainLines: THREE.LineSegments;

  constructor() {
    this.positions = new Float32Array(MAX_DROPS * 2 * 3);
    for (let i = 0; i < MAX_DROPS; i++) {
      const x = (Math.random() - 0.5) * RAIN_AREA_HALF * 2;
      const y = Math.random() * RAIN_TOP_Y;
      const z = (Math.random() - 0.5) * RAIN_AREA_HALF * 2;
      this.drops.push({
        x,
        y,
        z,
        speed: 17 + Math.random() * 6,
      });
      this.writeDropVertices(i, x, y, z);
    }

    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.rainGeo.setDrawRange(0, 0);

    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });

    this.rainLines = new THREE.LineSegments(this.rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.group.add(this.rainLines);
  }

  private writeDropVertices(idx: number, x: number, y: number, z: number) {
    const base = idx * 6;
    this.positions[base] = x;
    this.positions[base + 1] = y;
    this.positions[base + 2] = z;
    this.positions[base + 3] = x - 0.12;
    this.positions[base + 4] = y - 0.85;
    this.positions[base + 5] = z - 0.08;
  }

  public setQuality(quality: GraphicsQuality) {
    this.activeDropCount =
      quality === 'low'
        ? 220
        : quality === 'medium'
        ? 460
        : quality === 'high'
        ? 700
        : MAX_DROPS;
  }

  public setMode(mode: WeatherMode) {
    this.mode = mode;
    if (mode !== 'auto') {
      this.currentCondition = mode;
    }
  }

  public cycleWeather(): WeatherCondition {
    const order: WeatherCondition[] = ['sunny', 'fog', 'rain'];
    const next = order[(order.indexOf(this.currentCondition) + 1) % order.length];
    this.currentCondition = next;
    this.autoTimer = 0;
    return next;
  }

  public update(dt: number, anchorX: number, anchorZ: number) {
    if (this.mode === 'auto') {
      this.autoTimer += dt;
      if (this.autoTimer >= this.cycleDuration) {
        this.autoTimer = 0;
        const nextOrder: WeatherCondition[] = ['sunny', 'fog', 'rain', 'sunny'];
        const idx = nextOrder.indexOf(this.currentCondition);
        this.currentCondition = nextOrder[(idx + 1) % nextOrder.length];
      }
    } else {
      this.currentCondition = this.mode;
    }

    const targetRain = this.currentCondition === 'rain' ? 1 : 0;
    const targetFog =
      this.currentCondition === 'fog' ? 1 : this.currentCondition === 'rain' ? 0.55 : 0;

    this.rainIntensity = THREE.MathUtils.damp(this.rainIntensity, targetRain, 1.8, dt);
    this.fogFactor = THREE.MathUtils.damp(this.fogFactor, targetFog, 1.5, dt);

    if (this.rainIntensity < 0.02) {
      this.rainLines.visible = false;
      return;
    }

    this.rainLines.visible = true;
    this.rainMat.opacity = 0.48 * this.rainIntensity;

    const count = Math.max(40, Math.floor(this.activeDropCount * this.rainIntensity));
    this.rainGeo.setDrawRange(0, count * 2);

    const minX = anchorX - RAIN_AREA_HALF;
    const maxX = anchorX + RAIN_AREA_HALF;
    const minZ = anchorZ - RAIN_AREA_HALF;
    const maxZ = anchorZ + RAIN_AREA_HALF;
    const span = RAIN_AREA_HALF * 2;

    for (let i = 0; i < count; i++) {
      const d = this.drops[i];
      d.y -= d.speed * dt;
      d.x -= 1.8 * dt;

      if (d.y < 0.2) {
        d.y += RAIN_TOP_Y;
        d.x = anchorX + (Math.random() - 0.5) * span;
        d.z = anchorZ + (Math.random() - 0.5) * span;
      } else {
        if (d.x < minX) d.x += span;
        else if (d.x > maxX) d.x -= span;
        if (d.z < minZ) d.z += span;
        else if (d.z > maxZ) d.z -= span;
      }

      this.writeDropVertices(i, d.x, d.y, d.z);
    }

    const posAttr = this.rainGeo.getAttribute('position') as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
  }

  public dispose() {
    this.rainGeo.dispose();
    this.rainMat.dispose();
  }
}
