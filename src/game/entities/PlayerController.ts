import * as THREE from 'three';
import { ColliderBox, ColliderCircle, InputState, WorldBounds } from '../types';
import { WORLD_LIMIT } from '../world/MirpurWorld';
import { soundEngine } from '../audio';

const _moveDir = new THREE.Vector3();
const _camFwd = new THREE.Vector3();
const _camRight = new THREE.Vector3();

export class PlayerController {
  public readonly group = new THREE.Group();
  public readonly position = new THREE.Vector3(18, 0.16, 24);
  public yaw = Math.PI * 0.75;
  public velocityY = 0;
  public isGrounded = true;
  public isMoving = false;
  public isSprinting = false;

  private bodyPivot = new THREE.Group();
  private headGroup = new THREE.Group();
  private leftArmPivot = new THREE.Group();
  private rightArmPivot = new THREE.Group();
  private leftLegPivot = new THREE.Group();
  private rightLegPivot = new THREE.Group();
  private shadowDisc: THREE.Mesh;

  private walkPhase = 0;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private landingSquash = 0;
  private disposables: Array<{ dispose: () => void }> = [];

  private readonly playerRadius = 0.44;
  private readonly walkSpeed = 5.4;
  private readonly sprintSpeed = 9.2;
  private readonly jumpSpeed = 8.4;
  private readonly gravity = 22.0;

  constructor(contactShadowTex: THREE.Texture) {
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.disposables.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.disposables.push(m);
      return m;
    };

    const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc68b59, roughness: 0.72 }));
    const shirtMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.65 }));
    const pantsMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 }));
    const shoeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 }));
    const hairMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 }));
    const bagMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 }));

    // Contact shadow disc (always keeps player grounded visually even on Low graphics)
    this.shadowDisc = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.15, 1.15)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: contactShadowTex,
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
        })
      )
    );
    this.shadowDisc.rotation.x = -Math.PI / 2;
    this.shadowDisc.position.y = 0.025;
    this.group.add(this.shadowDisc);

    this.group.add(this.bodyPivot);

    // Legs (pivoted at hip y = 0.78)
    const legGeo = trackGeo(new THREE.BoxGeometry(0.2, 0.66, 0.22));
    const shoeGeo = trackGeo(new THREE.BoxGeometry(0.21, 0.14, 0.3));

    const buildLeg = (pivot: THREE.Group, offsetX: number) => {
      pivot.position.set(offsetX, 0.78, 0);
      const leg = new THREE.Mesh(legGeo, pantsMat);
      leg.position.y = -0.34;
      leg.castShadow = true;
      pivot.add(leg);

      const shoe = new THREE.Mesh(shoeGeo, shoeMat);
      shoe.position.set(0, -0.71, 0.04);
      shoe.castShadow = true;
      pivot.add(shoe);

      this.bodyPivot.add(pivot);
    };
    buildLeg(this.leftLegPivot, -0.14);
    buildLeg(this.rightLegPivot, 0.14);

    // Torso
    const torso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.52, 0.64, 0.3)), shirtMat);
    torso.position.y = 1.1;
    torso.castShadow = true;
    this.bodyPivot.add(torso);

    // Backpack
    const backpack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.48, 0.18)), bagMat);
    backpack.position.set(0, 1.12, -0.22);
    backpack.castShadow = true;
    this.bodyPivot.add(backpack);

    // Arms (pivoted at shoulder y = 1.36)
    const upperArmGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.44, 0.16));
    const handGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.16, 0.14));

    const buildArm = (pivot: THREE.Group, offsetX: number) => {
      pivot.position.set(offsetX, 1.36, 0);
      const sleeve = new THREE.Mesh(upperArmGeo, shirtMat);
      sleeve.position.y = -0.2;
      sleeve.castShadow = true;
      pivot.add(sleeve);

      const hand = new THREE.Mesh(handGeo, skinMat);
      hand.position.y = -0.48;
      pivot.add(hand);

      this.bodyPivot.add(pivot);
    };
    buildArm(this.leftArmPivot, -0.35);
    buildArm(this.rightArmPivot, 0.35);

    // Head + Hair + Sunglasses
    this.headGroup.position.set(0, 1.56, 0);
    const head = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.36, 0.36)), skinMat);
    head.position.y = 0.06;
    head.castShadow = true;
    this.headGroup.add(head);

    const hair = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.39, 0.15, 0.39)), hairMat);
    hair.position.set(0, 0.22, -0.01);
    this.headGroup.add(hair);

    const shades = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, 0.08, 0.06)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.7 }))
    );
    shades.position.set(0, 0.09, 0.18);
    this.headGroup.add(shades);

    this.bodyPivot.add(this.headGroup);
    this.group.position.copy(this.position);
  }

  public setState(x: number, y: number, z: number, yaw: number) {
    this.position.set(x, y, z);
    this.yaw = yaw;
    this.velocityY = 0;
    this.isGrounded = true;
    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;
  }

  public setFirstPersonMode(is1st: boolean) {
    this.bodyPivot.visible = !is1st;
  }

  public update(
    dt: number,
    elapsed: number,
    input: InputState,
    cameraYaw: number,
    boxColliders: ColliderBox[],
    circleColliders: ColliderCircle[],
    getGroundHeight: (x: number, z: number) => number,
    canSprint: boolean,
    worldLimit: number | WorldBounds = WORLD_LIMIT
  ) {
    // 1. Compute camera-relative movement vector
    _camFwd.set(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
    _camRight.set(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));

    _moveDir.set(0, 0, 0);
    _moveDir.addScaledVector(_camFwd, input.moveY);
    _moveDir.addScaledVector(_camRight, input.moveX);

    const inputMag = Math.min(1, Math.hypot(input.moveX, input.moveY));
    this.isMoving = inputMag > 0.08;
    this.isSprinting = this.isMoving && canSprint && (input.sprint || inputMag > 0.88);

    if (this.isMoving) {
      _moveDir.normalize();
      const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
      // Shortest-angle yaw interpolation
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * (1 - Math.exp(-14 * dt));

      const speed = (this.isSprinting ? this.sprintSpeed : this.walkSpeed) * inputMag;
      this.position.x += _moveDir.x * speed * dt;
      this.position.z += _moveDir.z * speed * dt;

      if (this.isGrounded) {
        soundEngine.playFootstep(this.isSprinting);
      }
    }

    // 2. Jump buffering & coyote time
    if (this.isGrounded) {
      this.coyoteTimer = 0.12;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (input.jumpPressed) {
      this.jumpBufferTimer = 0.14;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.velocityY = this.jumpSpeed;
      this.isGrounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      soundEngine.playJump();
    }

    // 3. Vertical physics & ground landing
    this.velocityY -= this.gravity * dt;
    this.position.y += this.velocityY * dt;

    // 4. Sliding Collision Resolution (Box + Circle + World Perimeter)
    this.resolveCollisions(boxColliders, circleColliders);

    if (typeof worldLimit === 'number') {
      this.position.x = THREE.MathUtils.clamp(this.position.x, -worldLimit, worldLimit);
      this.position.z = THREE.MathUtils.clamp(this.position.z, -worldLimit, worldLimit);
    } else {
      this.position.x = THREE.MathUtils.clamp(this.position.x, worldLimit.minX, worldLimit.maxX);
      this.position.z = THREE.MathUtils.clamp(this.position.z, worldLimit.minZ, worldLimit.maxZ);
    }

    const floorY = getGroundHeight(this.position.x, this.position.z);
    if (this.position.y <= floorY) {
      if (!this.isGrounded && this.velocityY < -3.0) {
        this.landingSquash = 0.22;
        soundEngine.playLand();
      }
      this.position.y = floorY;
      this.velocityY = 0;
      this.isGrounded = true;
    } else if (this.position.y > floorY + 0.08) {
      this.isGrounded = false;
    }

    // 5. Procedural Articulated Animations (Idle, Walk, Run, Jump)
    this.landingSquash = THREE.MathUtils.damp(this.landingSquash, 0, 14, dt);

    if (!this.isGrounded) {
      // Airborne pose
      const airTilt = THREE.MathUtils.clamp(this.velocityY * 0.05, -0.35, 0.35);
      this.leftLegPivot.rotation.x = THREE.MathUtils.damp(this.leftLegPivot.rotation.x, 0.45, 12, dt);
      this.rightLegPivot.rotation.x = THREE.MathUtils.damp(this.rightLegPivot.rotation.x, -0.35, 12, dt);
      this.leftArmPivot.rotation.x = THREE.MathUtils.damp(this.leftArmPivot.rotation.x, -0.85, 12, dt);
      this.rightArmPivot.rotation.x = THREE.MathUtils.damp(this.rightArmPivot.rotation.x, -0.85, 12, dt);
      this.bodyPivot.rotation.x = airTilt * 0.3;
      this.bodyPivot.position.y = 0;
    } else if (this.isMoving) {
      const freq = this.isSprinting ? 14 : 9.2;
      const amp = this.isSprinting ? 0.85 : 0.55;
      this.walkPhase += dt * freq * Math.max(0.4, inputMag);
      const swing = Math.sin(this.walkPhase) * amp;

      this.leftLegPivot.rotation.x = swing;
      this.rightLegPivot.rotation.x = -swing;
      this.leftArmPivot.rotation.x = -swing * 0.9;
      this.rightArmPivot.rotation.x = swing * 0.9;
      this.bodyPivot.position.y = Math.abs(Math.cos(this.walkPhase)) * (this.isSprinting ? 0.08 : 0.045);
      this.bodyPivot.rotation.x = this.isSprinting ? 0.14 : 0.05;
    } else {
      // Idle breathing
      this.leftLegPivot.rotation.x = THREE.MathUtils.damp(this.leftLegPivot.rotation.x, 0, 12, dt);
      this.rightLegPivot.rotation.x = THREE.MathUtils.damp(this.rightLegPivot.rotation.x, 0, 12, dt);
      this.leftArmPivot.rotation.x = THREE.MathUtils.damp(
        this.leftArmPivot.rotation.x,
        Math.sin(elapsed * 2.1) * 0.05,
        10,
        dt
      );
      this.rightArmPivot.rotation.x = THREE.MathUtils.damp(
        this.rightArmPivot.rotation.x,
        -Math.sin(elapsed * 2.1) * 0.05,
        10,
        dt
      );
      this.bodyPivot.position.y = Math.sin(elapsed * 2.4) * 0.018;
      this.bodyPivot.rotation.x = THREE.MathUtils.damp(this.bodyPivot.rotation.x, 0, 10, dt);
    }

    // Subtle squash & stretch
    const scaleY = 1 - this.landingSquash * 0.65;
    const scaleXZ = 1 + this.landingSquash * 0.35;
    this.bodyPivot.scale.set(scaleXZ, scaleY, scaleXZ);

    // Keep contact shadow flush with ground height beneath player
    const heightAboveFloor = Math.max(0, this.position.y - floorY);
    this.shadowDisc.position.y = -heightAboveFloor + 0.025;
    this.shadowDisc.scale.setScalar(Math.max(0.45, 1 - heightAboveFloor * 0.18));
    (this.shadowDisc.material as THREE.MeshBasicMaterial).opacity = Math.max(
      0.15,
      0.5 - heightAboveFloor * 0.14
    );

    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;
  }

  private resolveCollisions(boxes: ColliderBox[], circles: ColliderCircle[]) {
    const r = this.playerRadius;

    // AABB sliding collision
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (this.position.y > b.maxY) continue;
      const closestX = THREE.MathUtils.clamp(this.position.x, b.minX, b.maxX);
      const closestZ = THREE.MathUtils.clamp(this.position.z, b.minZ, b.maxZ);
      const dx = this.position.x - closestX;
      const dz = this.position.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < r * r) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = r - dist;
          this.position.x += (dx / dist) * push;
          this.position.z += (dz / dist) * push;
        } else {
          // Inside AABB fallback: push along shallowest axis
          const leftPen = Math.abs(this.position.x - b.minX);
          const rightPen = Math.abs(b.maxX - this.position.x);
          const topPen = Math.abs(this.position.z - b.minZ);
          const botPen = Math.abs(b.maxZ - this.position.z);
          const minPen = Math.min(leftPen, rightPen, topPen, botPen);
          if (minPen === leftPen) this.position.x = b.minX - r;
          else if (minPen === rightPen) this.position.x = b.maxX + r;
          else if (minPen === topPen) this.position.z = b.minZ - r;
          else this.position.z = b.maxZ + r;
        }
      }
    }

    // Circle sliding collision (trees, Golchottor monument)
    for (let i = 0; i < circles.length; i++) {
      const c = circles[i];
      if (this.position.y > c.maxY) continue;
      const minD = r + c.radius;
      const dx = this.position.x - c.x;
      const dz = this.position.z - c.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < minD * minD && distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const push = minD - dist;
        this.position.x += (dx / dist) * push;
        this.position.z += (dz / dist) * push;
      }
    }
  }

  public dispose() {
    this.disposables.forEach((d) => d.dispose());
  }
}
