import * as THREE from 'three';
import { ColliderBox, ColliderCircle, InputState, VehicleKind, WorldBounds } from '../types';
import { soundEngine } from '../audio';

export interface DriveableVehicleOptions {
  kind: VehicleKind;
  isPersonal?: boolean;
  canopyTex: THREE.Texture;
  contactShadowTex: THREE.Texture;
}

export class DriveableVehicle {
  public readonly group = new THREE.Group();
  public readonly kind: VehicleKind;
  public readonly isPersonal: boolean;
  public readonly position = new THREE.Vector3(0, 0.02, 0);
  public yaw = 0;
  public speed = 0; // forward m/s
  public steerAngle = 0;
  public readonly radius: number;
  public readonly length: number;
  public readonly maxForwardSpeed: number;
  public readonly maxReverseSpeed: number;
  public readonly label: string;

  // Driver seat local offset for 1st-person camera & dummy visibility
  public readonly driverEyeOffset: { y: number; z: number };
  public readonly cameraDist: number;

  private forkGroup = new THREE.Group();
  private wheels: THREE.Group[] = [];
  private riderDummy = new THREE.Group();
  private headlightMat: THREE.MeshBasicMaterial;
  private brakeLightMat: THREE.MeshBasicMaterial;
  private disposables: Array<{ dispose: () => void }> = [];

  // AI Traffic route state (used when not occupied by player)
  public aiControlled = true;
  public routeType: 'ring' | 'ns_lane' | 'ew_lane' = 'ns_lane';
  public roadCenter = 0;
  public angle = 0;
  public laneOffset = 4.1;
  public dir = 1;
  public progress = 0;
  public aiMaxSpeed = 7.5;
  public aiCurrentSpeed = 0;
  public hornCooldown = 0;

  constructor(opts: DriveableVehicleOptions) {
    this.kind = opts.kind;
    this.isPersonal = Boolean(opts.isPersonal);

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.disposables.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.disposables.push(m);
      return m;
    };

    const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 }));
    const chromeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.85 }));
    const glassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.15, metalness: 0.7 }));
    const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc68b59, roughness: 0.72 }));
    const shirtMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.65 }));
    const pantsMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 }));

    this.headlightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    this.brakeLightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x7f1d1d }));

    const shadowW = opts.kind === 'bus' ? 3.2 : opts.kind === 'microbus' ? 2.4 : 2.1;
    const shadowL = opts.kind === 'bus' ? 6.6 : opts.kind === 'microbus' ? 4.6 : 2.7;
    const shadowDisc = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(shadowW, shadowL)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: opts.contactShadowTex,
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
        })
      )
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.025;
    this.group.add(shadowDisc);

    if (opts.kind === 'rickshaw') {
      this.label = this.isPersonal ? 'My Rickshaw (BLS-10)' : 'Cycle Rickshaw';
      this.radius = 1.05;
      this.length = 2.3;
      this.maxForwardSpeed = 13.89; // 50 km/h!
      this.maxReverseSpeed = -4.5;
      this.driverEyeOffset = { y: 1.72, z: 0.45 };
      this.cameraDist = 9.2;

      const frameMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x047857, roughness: 0.4, metalness: 0.55 }));
      const seatRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 }));
      const hoodMat = trackMat(new THREE.MeshStandardMaterial({ map: opts.canopyTex, roughness: 0.55 }));
      const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.6 }));

      const wheelRimGeo = trackGeo(new THREE.TorusGeometry(0.32, 0.05, 8, 16));
      const spokeGeo = trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.62, 5));
      const buildWheel = (x: number, y: number, z: number, parent: THREE.Group) => {
        const wg = new THREE.Group();
        const tire = new THREE.Mesh(wheelRimGeo, tireMat);
        tire.rotation.y = Math.PI / 2;
        wg.add(tire);
        for (let i = 0; i < 3; i++) {
          const sp = new THREE.Mesh(spokeGeo, chromeMat);
          sp.rotation.x = (i / 3) * Math.PI;
          wg.add(sp);
        }
        wg.position.set(x, y, z);
        parent.add(wg);
        this.wheels.push(wg);
      };

      buildWheel(-0.62, 0.37, -0.58, this.group);
      buildWheel(0.62, 0.37, -0.58, this.group);

      this.forkGroup.position.set(0, 0.37, 0.96);
      buildWheel(0, 0, 0, this.forkGroup);

      const forkStem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.85, 6)), chromeMat);
      forkStem.position.set(0, 0.42, -0.05);
      forkStem.rotation.x = -0.2;
      this.forkGroup.add(forkStem);

      const handleBar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.72, 6)), chromeMat);
      handleBar.rotation.z = Math.PI / 2;
      handleBar.position.set(0, 0.84, -0.12);
      this.forkGroup.add(handleBar);

      const bell = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.055, 8, 6)), goldMat);
      bell.position.set(0.22, 0.88, -0.12);
      this.forkGroup.add(bell);

      const headlamp = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 0.14, 8)), this.headlightMat);
      headlamp.rotation.x = Math.PI / 2;
      headlamp.position.set(0, 0.58, 0.08);
      this.forkGroup.add(headlamp);
      this.group.add(this.forkGroup);

      const spine = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.12, 1.55)), frameMat);
      spine.position.set(0, 0.52, 0.2);
      this.group.add(spine);

      const saddle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.08, 0.32)), tireMat);
      saddle.position.set(0, 0.92, 0.36);
      this.group.add(saddle);

      const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.06, 0.14, 0.95)), frameMat);
      deck.position.set(0, 0.48, -0.55);
      this.group.add(deck);

      const seatBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.98, 0.22, 0.62)), seatRedMat);
      seatBase.position.set(0, 0.64, -0.62);
      this.group.add(seatBase);

      const seatBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.02, 0.52, 0.14)), seatRedMat);
      seatBack.position.set(0, 0.96, -0.92);
      this.group.add(seatBack);

      const hoodTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.08, 0.12, 0.96)), hoodMat);
      hoodTop.position.set(0, 1.66, -0.58);
      hoodTop.rotation.x = 0.08;
      this.group.add(hoodTop);

      const hoodBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.08, 0.72, 0.1)), hoodMat);
      hoodBack.position.set(0, 1.32, -1.02);
      this.group.add(hoodBack);

      const tail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.5, 0.1, 0.08)), this.brakeLightMat);
      tail.position.set(0, 0.55, -1.05);
      this.group.add(tail);

      // Rider figure
      const rTorso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.56, 0.26)), shirtMat);
      rTorso.position.set(0, 1.24, 0.38);
      rTorso.rotation.x = 0.22;
      this.riderDummy.add(rTorso);
      const rHead = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.32, 0.32)), skinMat);
      rHead.position.set(0, 1.68, 0.48);
      this.riderDummy.add(rHead);
      [-0.24, 0.24].forEach((ax) => {
        const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.45, 0.14)), shirtMat);
        arm.position.set(ax, 1.24, 0.62);
        arm.rotation.x = -0.95;
        this.riderDummy.add(arm);
        const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.48, 0.16)), pantsMat);
        leg.position.set(ax * 0.65, 0.78, 0.45);
        leg.rotation.x = -0.5;
        this.riderDummy.add(leg);
      });
    } else if (opts.kind === 'cng') {
      this.label = 'CNG Auto-Rickshaw';
      this.radius = 1.15;
      this.length = 2.4;
      this.maxForwardSpeed = 16.5; // ~60 km/h zippy CNG!
      this.maxReverseSpeed = -5.5;
      this.driverEyeOffset = { y: 1.38, z: 0.45 };
      this.cameraDist = 9.5;

      const cngGreenMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.45, metalness: 0.25 }));
      const cngCanopyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.8 }));

      const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.32, 0.92, 2.25)), cngGreenMat);
      body.position.y = 0.65;
      body.castShadow = true;
      this.group.add(body);

      const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.26, 0.65, 1.8)), cngCanopyMat);
      canopy.position.set(0, 1.4, -0.1);
      this.group.add(canopy);

      const windshield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.08, 0.54, 0.1)), glassMat);
      windshield.position.set(0, 1.26, 0.98);
      windshield.rotation.x = -0.22;
      this.group.add(windshield);

      const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 10));
      const addWheel = (wx: number, wy: number, wz: number, parent: THREE.Group) => {
        const wg = new THREE.Group();
        const m = new THREE.Mesh(wheelGeo, tireMat);
        m.rotation.z = Math.PI / 2;
        wg.add(m);
        wg.position.set(wx, wy, wz);
        parent.add(wg);
        this.wheels.push(wg);
      };
      this.forkGroup.position.set(0, 0.28, 0.88);
      addWheel(0, 0, 0, this.forkGroup);
      this.group.add(this.forkGroup);
      addWheel(-0.6, 0.28, -0.78, this.group);
      addWheel(0.6, 0.28, -0.78, this.group);

      const lamp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 0.15, 0.08)), this.headlightMat);
      lamp.position.set(0, 0.62, 1.13);
      this.group.add(lamp);

      const tail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.84, 0.14, 0.08)), this.brakeLightMat);
      tail.position.set(0, 0.56, -1.13);
      this.group.add(tail);

      const dHead = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 0.3, 0.3)), skinMat);
      dHead.position.set(0, 1.38, 0.42);
      this.riderDummy.add(dHead);
    } else if (opts.kind === 'microbus') {
      // Dhaka Microbus (Toyota Hiace / Noah style)
      this.label = 'Dhaka Microbus';
      this.radius = 1.65;
      this.length = 4.2;
      this.maxForwardSpeed = 55.56; // 200 km/h!
      this.maxReverseSpeed = -10.0;
      this.driverEyeOffset = { y: 1.58, z: 1.45 };
      this.cameraDist = 11.2;

      const microWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.38, metalness: 0.25 }));
      const microStripeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.42, metalness: 0.2 }));
      const darkGlassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.75 }));

      const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.82, 1.38, 4.1)), microWhiteMat);
      body.position.y = 1.05;
      body.castShadow = true;
      this.group.add(body);

      const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.85, 0.22, 4.12)), microStripeMat);
      stripe.position.y = 0.72;
      this.group.add(stripe);

      const sideWin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.86, 0.56, 3.35)), darkGlassMat);
      sideWin.position.set(0, 1.34, -0.1);
      this.group.add(sideWin);

      const frontWindshield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.62, 0.62, 0.1)), darkGlassMat);
      frontWindshield.position.set(0, 1.34, 2.02);
      frontWindshield.rotation.x = -0.18;
      this.group.add(frontWindshield);

      const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 10));
      [
        [-0.84, 0.34, 1.25],
        [0.84, 0.34, 1.25],
        [-0.84, 0.34, -1.28],
        [0.84, 0.34, -1.28],
      ].forEach(([wx, wy, wz]) => {
        const wg = new THREE.Group();
        const w = new THREE.Mesh(wheelGeo, tireMat);
        w.rotation.z = Math.PI / 2;
        wg.add(w);
        wg.position.set(wx, wy, wz);
        this.group.add(wg);
        this.wheels.push(wg);
      });

      [-0.58, 0.58].forEach((hx) => {
        const l = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.16, 0.08)), this.headlightMat);
        l.position.set(hx, 0.62, 2.07);
        this.group.add(l);

        const b = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 0.16, 0.08)), this.brakeLightMat);
        b.position.set(hx, 0.66, -2.07);
        this.group.add(b);
      });

      const dHead = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 0.3, 0.3)), skinMat);
      dHead.position.set(-0.42, 1.54, 1.38);
      this.riderDummy.add(dHead);
    } else {
      // Dhaka City Bus!
      this.label = this.isPersonal ? 'My Dhaka Bus' : 'Dhaka City Bus';
      this.radius = 2.15;
      this.length = 5.8;
      this.maxForwardSpeed = 50.0; // 180 km/h!
      this.maxReverseSpeed = -9.0;
      this.driverEyeOffset = { y: 2.05, z: 2.25 };
      this.cameraDist = 13.5;

      const busRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5, metalness: 0.2 }));
      const busGreenMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x047857, roughness: 0.5, metalness: 0.2 }));

      const lower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 1.25, 5.7)), busRedMat);
      lower.position.y = 0.95;
      lower.castShadow = true;
      this.group.add(lower);

      const upper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.14, 1.18, 5.6)), busGreenMat);
      upper.position.y = 2.16;
      upper.castShadow = true;
      this.group.add(upper);

      const win = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.18, 0.68, 5.1)), glassMat);
      win.position.y = 2.05;
      this.group.add(win);

      const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 10));
      [
        [-0.98, 0.42, 1.75],
        [0.98, 0.42, 1.75],
        [-0.98, 0.42, -1.75],
        [0.98, 0.42, -1.75],
      ].forEach(([wx, wy, wz]) => {
        const wg = new THREE.Group();
        const w = new THREE.Mesh(wheelGeo, tireMat);
        w.rotation.z = Math.PI / 2;
        wg.add(w);
        wg.position.set(wx, wy, wz);
        this.group.add(wg);
        this.wheels.push(wg);
      });

      [-0.7, 0.7].forEach((hx) => {
        const l = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.18, 0.08)), this.headlightMat);
        l.position.set(hx, 0.7, 2.87);
        this.group.add(l);

        const b = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.35, 0.18, 0.08)), this.brakeLightMat);
        b.position.set(hx, 0.7, -2.87);
        this.group.add(b);
      });

      const dHead = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.32, 0.32)), skinMat);
      dHead.position.set(-0.55, 2.05, 2.2);
      this.riderDummy.add(dHead);
    }

    this.riderDummy.visible = !this.isPersonal;
    this.group.add(this.riderDummy);
  }

  public setState(x: number, y: number, z: number, yaw: number) {
    this.position.set(x, y, z);
    this.yaw = yaw;
    this.speed = 0;
    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;
  }

  public setOccupied(occupied: boolean, hideDriverIn1stPerson = false) {
    this.riderDummy.visible = occupied && !hideDriverIn1stPerson;
  }

  public setLights(nightFactor: number, braking: boolean) {
    this.headlightMat.color.setHex(nightFactor > 0.25 ? 0xfef9c3 : 0xe5e7eb);
    this.brakeLightMat.color.setHex(braking ? 0xef4444 : 0x7f1d1d);
  }

  public honk() {
    if (this.kind === 'rickshaw') soundEngine.playRickshawBell();
    else soundEngine.playHorn(this.kind === 'bus');
  }

  public updatePlayerDrive(
    dt: number,
    occupied: boolean,
    input: InputState,
    nightFactor: number,
    boxColliders: ColliderBox[],
    circleColliders: ColliderCircle[],
    getGroundHeight: (x: number, z: number) => number,
    worldLimit: number | WorldBounds
  ) {
    if (occupied) {
      const throttle = input.moveY;
      const steerInput = -input.moveX;
      const accel =
        this.kind === 'bus'
          ? throttle > 0
            ? 24
            : 22
          : this.kind === 'microbus'
          ? throttle > 0
            ? 28
            : 24
          : throttle > 0
          ? 15.5
          : 12.0;

      if (Math.abs(throttle) > 0.08) {
        const boost = input.sprint ? 1.25 : 1.0;
        this.speed += throttle * accel * boost * dt;
      } else {
        this.speed *= Math.exp(-3.0 * dt);
      }
      this.speed = THREE.MathUtils.clamp(
        this.speed,
        this.maxReverseSpeed,
        this.maxForwardSpeed
      );

      const speedSteerScale = Math.max(0.32, 1 - Math.abs(this.speed) / 72);
      const targetSteer = steerInput * (this.kind === 'bus' ? 0.42 : 0.55) * speedSteerScale;
      this.steerAngle = THREE.MathUtils.damp(this.steerAngle, targetSteer, 11, dt);
      this.forkGroup.rotation.y = this.steerAngle;

      if (Math.abs(this.speed) > 0.25) {
        const dirSign = this.speed >= 0 ? 1 : -1;
        const turnRate = this.kind === 'bus' ? 2.2 : 3.0;
        this.yaw += this.steerAngle * turnRate * dirSign * Math.min(1, Math.abs(this.speed) / 4.2) * dt;
      }
      this.setLights(nightFactor, throttle < -0.1);
    } else {
      this.speed *= Math.exp(-5.0 * dt);
      if (Math.abs(this.speed) < 0.05) this.speed = 0;
      this.steerAngle = THREE.MathUtils.damp(this.steerAngle, 0, 8, dt);
      this.forkGroup.rotation.y = this.steerAngle;
      this.setLights(nightFactor, false);
    }

    if (Math.abs(this.speed) > 0.02) {
      this.position.x += Math.sin(this.yaw) * this.speed * dt;
      this.position.z += Math.cos(this.yaw) * this.speed * dt;
      const wheelSpin = (this.speed * dt) / 0.36;
      for (let i = 0; i < this.wheels.length; i++) {
        this.wheels[i].rotation.x += wheelSpin;
      }
    }

    this.resolveCollisions(boxColliders, circleColliders);
    if (typeof worldLimit === 'number') {
      this.position.x = THREE.MathUtils.clamp(this.position.x, -worldLimit, worldLimit);
      this.position.z = THREE.MathUtils.clamp(this.position.z, -worldLimit, worldLimit);
    } else {
      this.position.x = THREE.MathUtils.clamp(this.position.x, worldLimit.minX, worldLimit.maxX);
      this.position.z = THREE.MathUtils.clamp(this.position.z, worldLimit.minZ, worldLimit.maxZ);
    }

    const floorY = getGroundHeight(this.position.x, this.position.z);
    this.position.y = THREE.MathUtils.damp(this.position.y, floorY, 16, dt);
    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;
  }

  private resolveCollisions(boxes: ColliderBox[], circles: ColliderCircle[]) {
    const r = this.radius;
    let collided = false;

    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      const closestX = THREE.MathUtils.clamp(this.position.x, b.minX, b.maxX);
      const closestZ = THREE.MathUtils.clamp(this.position.z, b.minZ, b.maxZ);
      const dx = this.position.x - closestX;
      const dz = this.position.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < r * r) {
        collided = true;
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = r - dist;
          this.position.x += (dx / dist) * push;
          this.position.z += (dz / dist) * push;
        }
      }
    }

    for (let i = 0; i < circles.length; i++) {
      const c = circles[i];
      const minD = r + c.radius;
      const dx = this.position.x - c.x;
      const dz = this.position.z - c.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < minD * minD && distSq > 0.00001) {
        collided = true;
        const dist = Math.sqrt(distSq);
        const push = minD - dist;
        this.position.x += (dx / dist) * push;
        this.position.z += (dz / dist) * push;
      }
    }

    if (collided && Math.abs(this.speed) > 3.5) {
      this.speed *= 0.45;
    }
  }

  public dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
