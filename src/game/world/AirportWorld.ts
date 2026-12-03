import * as THREE from 'three';
import {
  ColliderBox,
  ColliderCircle,
  GraphicsQuality,
  VehicleKind,
} from '../types';
import { ProceduralTexturePack } from '../textures';
import { BuildingFootprint } from '../systems/BuildingCrowdSystem';
import { DriveableVehicle } from '../entities/DriveableVehicle';
import { soundEngine } from '../audio';
import { AIRPORT_BUS_STANDS, AIRPORT_INTERACTABLES } from './MapCatalog';
import { AirportOrRailWorldResult, CustomWorldPropSmash } from './WorldInterface';

interface AirplaneAgent {
  group: THREE.Group;
  gearGroup: THREE.Group;
  leftFan: THREE.Mesh;
  rightFan: THREE.Mesh;
  strobeMat: THREE.MeshBasicMaterial;
  mode: 'runway_cycle' | 'cruise_orbit';
  phase: number;
  orbitRadius: number;
  cruiseAlt: number;
  flybySoundCooldown: number;
}

interface AirportProp {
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

function createAirportSignTexture(mainText: string, subText: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#064e3b';
  ctx.fillRect(0, 0, 1024, 192);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 1008, 176);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 40px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(mainText, 512, 72);

  ctx.fillStyle = '#5eead4';
  ctx.font = '600 30px system-ui, sans-serif';
  ctx.fillText(subText, 512, 134);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRunwayTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e242b';
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle weathered tire rubber marks in center
  ctx.fillStyle = 'rgba(10, 12, 16, 0.45)';
  ctx.fillRect(80, 96, 864, 64);

  // Yellow runway edge stripes
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 10, 1024, 6);
  ctx.fillRect(0, 240, 1024, 6);

  // White threshold piano keys on both ends
  ctx.fillStyle = '#f8fafc';
  for (let i = 0; i < 8; i++) {
    const y = 26 + i * 26;
    ctx.fillRect(18, y, 42, 14);
    ctx.fillRect(964, y, 42, 14);
  }

  // Runway numbers "14" and "32"
  ctx.font = '800 42px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(92, 128);
  ctx.rotate(Math.PI / 2);
  ctx.fillText('14', 0, 0);
  ctx.restore();

  ctx.save();
  ctx.translate(932, 128);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('32', 0, 0);
  ctx.restore();

  // Touchdown blocks
  ctx.fillRect(160, 74, 48, 18);
  ctx.fillRect(160, 164, 48, 18);
  ctx.fillRect(816, 74, 48, 18);
  ctx.fillRect(816, 164, 48, 18);

  // Centerline dashes
  for (let x = 140; x <= 860; x += 56) {
    ctx.fillRect(x, 123, 34, 10);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(anisotropy, 8);
  return tex;
}

export function buildAirportWorld(textures: ProceduralTexturePack): AirportOrRailWorldResult {
  const worldGroup = new THREE.Group();
  const boxColliders: ColliderBox[] = [];
  const circleColliders: ColliderCircle[] = [];
  const buildingFootprints: BuildingFootprint[] = [];
  const streetVehicles: DriveableVehicle[] = [];
  const airplanes: AirplaneAgent[] = [];
  const props: AirportProp[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const worldLimit = 430;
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

  // Materials
  const grassMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.grass, roughness: 0.94, metalness: 0.02 })
  );
  const asphaltMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.asphalt,
      bumpMap: textures.asphalt,
      bumpScale: 0,
      roughness: 0.85,
      metalness: 0.06,
    })
  );
  const apronMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.82, metalness: 0.05 })
  );
  const runwayTex = trackTex(createRunwayTexture(8));
  const runwayMat = trackMat(
    new THREE.MeshStandardMaterial({ map: runwayTex, roughness: 0.78, metalness: 0.05 })
  );
  const terminalFloorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.12 })
  );
  const terminalWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.55, metalness: 0.1 })
  );
  const glassFacadeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.2,
      roughness: 0.12,
      metalness: 0.6,
      transparent: true,
      opacity: 0.68,
    })
  );
  const roofSilverMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.32, metalness: 0.65 })
  );
  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 })
  );
  const yellowLineMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 })
  );
  const lampBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfde047,
      emissiveIntensity: 0.25,
    })
  );
  const runwayLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfacc15,
      emissiveIntensity: 1.0,
    })
  );
  const approachBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.9,
    })
  );

  // 1. Extended Ground Plane + Airport Road + Apron + Runway 14/32
  const ground = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1900, 1900)), grassMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  worldGroup.add(ground);

  // Airside Apron (z = -125 .. 14, x = -280 .. 280)
  const apron = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(560, 140)), apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, 0.015, -55);
  apron.receiveShadow = true;
  worldGroup.add(apron);

  // Main Runway 14/32 (z = -195, x = -390 .. 390)
  const runway = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(780, 48)), runwayMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(0, 0.025, -195);
  runway.receiveShadow = true;
  worldGroup.add(runway);

  // Runway taxiway connectors
  [-210, -70, 70, 210].forEach((tx) => {
    const conn = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(18, 86)), apronMat);
    conn.rotation.x = -Math.PI / 2;
    conn.position.set(tx, 0.02, -148);
    worldGroup.add(conn);

    const leadLine = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.9, 82)), yellowLineMat);
    leadLine.rotation.x = -Math.PI / 2;
    leadLine.position.set(tx, 0.028, -148);
    worldGroup.add(leadLine);
  });

  // Runway Edge & Approach Lights (InstancedMesh or pooled small boxes)
  for (let x = -370; x <= 370; x += 30) {
    [-171, -219].forEach((lz) => {
      const rl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.6, 0.35, 0.6)), runwayLightMat);
      rl.position.set(x, 0.18, lz);
      worldGroup.add(rl);
    });
  }
  for (let x = -435; x <= -395; x += 10) {
    [-205, -195, -185].forEach((lz) => {
      const al = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 0.32, 0.65)), approachBlueMat);
      al.position.set(x, 0.16, lz);
      worldGroup.add(al);
    });
  }

  // Outside Airport Forecourt Road & Highway (z = 66 .. 360)
  const forecourtDrive = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(520, 46)), asphaltMat);
  forecourtDrive.rotation.x = -Math.PI / 2;
  forecourtDrive.position.set(0, 0.02, 92);
  forecourtDrive.receiveShadow = true;
  worldGroup.add(forecourtDrive);

  const airportRoadHwy = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(860, 28)), asphaltMat);
  airportRoadHwy.rotation.x = -Math.PI / 2;
  airportRoadHwy.position.set(0, 0.02, 185);
  airportRoadHwy.receiveShadow = true;
  worldGroup.add(airportRoadHwy);

  // Connecting N-S Airport Approach Spine
  const approachAxis = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(24, 340)), asphaltMat);
  approachAxis.rotation.x = -Math.PI / 2;
  approachAxis.position.set(0, 0.02, 240);
  approachAxis.receiveShadow = true;
  worldGroup.add(approachAxis);

  // Sidewalk island between Terminal & Forecourt Driveway
  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.sidewalk,
      bumpMap: textures.sidewalk,
      bumpScale: 0,
      roughness: 0.9,
    })
  );
  const frontPlaza = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(260, 0.16, 16)), sidewalkMat);
  frontPlaza.position.set(0, 0.08, 70);
  frontPlaza.receiveShadow = true;
  worldGroup.add(frontPlaza);

  // Airport Road Golchottor Roundabout (x = 0, z = 185)
  const roundabout = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(16, 17, 0.45, 24)),
    sidewalkMat
  );
  roundabout.position.set(0, 0.22, 185);
  worldGroup.add(roundabout);
  circleColliders.push({ x: 0, z: 185, radius: 16.5, maxY: 6, tag: 'airport_roundabout' });

  // Tall Airport Flagpole & Sculpture at Roundabout
  const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.25, 16, 10)), roofSilverMat);
  pole.position.set(0, 8.2, 185);
  worldGroup.add(pole);
  const flagGreen = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.8, 2.8, 0.08)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x006a4e, roughness: 0.7 }))
  );
  flagGreen.position.set(2.5, 14.4, 185);
  worldGroup.add(flagGreen);
  const flagRed = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.85, 0.85, 0.12, 14)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf42a41, roughness: 0.6 }))
  );
  flagRed.rotation.x = Math.PI / 2;
  flagRed.position.set(2.3, 14.4, 185);
  worldGroup.add(flagRed);

  // Iconic Airport Road Arch Signboard Overpass (x = 0, z = 235)
  const archLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 8.5, 2.2)), terminalWallMat);
  archLeft.position.set(-14, 4.25, 235);
  worldGroup.add(archLeft);
  const archRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 8.5, 2.2)), terminalWallMat);
  archRight.position.set(14, 4.25, 235);
  worldGroup.add(archRight);
  const archBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(31, 2.4, 2.6)), terminalWallMat);
  archBeam.position.set(0, 8.2, 235);
  worldGroup.add(archBeam);
  const archSignTex = trackTex(
    createAirportSignTexture('HAZRAT SHAHJALAL INT. AIRPORT', 'হজরত শাহজালাল আন্তর্জাতিক বিমানবন্দর · DHAKA')
  );
  const archSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: archSignTex,
      emissive: 0x0f766e,
      emissiveIntensity: 0.35,
    })
  );
  const archSignF = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(24, 2.2)), archSignMat);
  archSignF.position.set(0, 8.2, 236.35);
  worldGroup.add(archSignF);
  const archSignB = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(24, 2.2)), archSignMat);
  archSignB.rotation.y = Math.PI;
  archSignB.position.set(0, 8.2, 233.65);
  worldGroup.add(archSignB);

  // 2. Main Terminal 1/2/3 Building Complex (Walkable Concourse + Glass Curtain + Canopy Wing Roof!)
  const concourseDeck = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(210, 0.25, 52)),
    terminalFloorMat
  );
  concourseDeck.position.set(0, 0.125, 38);
  concourseDeck.receiveShadow = true;
  worldGroup.add(concourseDeck);

  // Sweeping Wing Roof Shells (Terminal 1/2 + Terminal 3 iconic winged roof)
  const mainRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(216, 1.4, 58)), roofSilverMat);
  mainRoof.position.set(0, 12.6, 38);
  mainRoof.castShadow = true;
  worldGroup.add(mainRoof);

  // Curved Terminal 3 Eastern Wing Extension
  const t3Wing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(82, 1.6, 46)), roofSilverMat);
  t3Wing.position.set(148, 13.8, 34);
  t3Wing.rotation.z = 0.04;
  t3Wing.castShadow = true;
  worldGroup.add(t3Wing);
  const t3Base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(76, 11.5, 38)), glassFacadeMat);
  t3Base.position.set(148, 5.75, 34);
  worldGroup.add(t3Base);
  boxColliders.push({ minX: 110, maxX: 186, minZ: 15, maxZ: 53, maxY: 14 });
  buildingFootprints.push({ x: 148, z: 34, w: 76, d: 38 });

  // Terminal Front Drop-Off Canopy & Signboard
  const dropCanopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(190, 0.7, 13)), roofSilverMat);
  dropCanopy.position.set(0, 7.6, 68);
  dropCanopy.castShadow = true;
  worldGroup.add(dropCanopy);

  const termSignF = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(36, 3.2)), archSignMat);
  termSignF.position.set(0, 10.6, 67.2);
  worldGroup.add(termSignF);

  // Structural Columns & Side Concourse Walls (leave wide front & apron entrances walkable!)
  for (let x = -96; x <= 96; x += 24) {
    const fCol = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.55, 0.65, 12.4, 8)), terminalWallMat);
    fCol.position.set(x, 6.2, 64);
    worldGroup.add(fCol);
    circleColliders.push({ x, z: 64, radius: 0.75, maxY: 12 });

    const bCol = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.55, 0.65, 12.4, 8)), terminalWallMat);
    bCol.position.set(x, 6.2, 14);
    worldGroup.add(bCol);
    circleColliders.push({ x, z: 14, radius: 0.75, maxY: 12 });
  }
  // Upper Glass Clerestory Curtain (leaves ground-level 0..4.2m wide open to walk straight into Terminal!)
  const upperGlassFront = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(208, 7.6, 0.4)), glassFacadeMat);
  upperGlassFront.position.set(0, 8.6, 64);
  worldGroup.add(upperGlassFront);
  const upperGlassBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(208, 7.6, 0.4)), glassFacadeMat);
  upperGlassBack.position.set(0, 8.6, 14);
  worldGroup.add(upperGlassBack);

  // Side Enclosure Walls (West & East of Terminal)
  [-104, 104].forEach((wx) => {
    const sWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.2, 12.2, 50)), terminalWallMat);
    sWall.position.set(wx, 6.1, 38);
    worldGroup.add(sWall);
    boxColliders.push({ minX: wx - 0.8, maxX: wx + 0.8, minZ: 13, maxZ: 63, maxY: 12.5 });
  });

  // Interior Check-in Islands & Baggage Carousels inside Terminal Hall
  const deskMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.5 }));
  [-55, -18, 55].forEach((dx) => {
    const desk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16, 1.15, 3.2)), deskMat);
    desk.position.set(dx, 0.75, 44);
    worldGroup.add(desk);
    boxColliders.push({ minX: dx - 8, maxX: dx + 8, minZ: 42.4, maxZ: 45.6, maxY: 1.8 });

    const belt = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14, 0.65, 3.8)), darkSteelMat);
    belt.position.set(dx, 0.55, 26);
    worldGroup.add(belt);
    boxColliders.push({ minX: dx - 7, maxX: dx + 7, minZ: 24.1, maxZ: 27.9, maxY: 1.4 });
  });

  // 6 Glass & Steel Boarding Jetbridges + 3 Parked Airliners on Apron
  const jetBridgeXs = [-82, -48, -14, 18, 52, 86];
  jetBridgeXs.forEach((jx) => {
    const tunnel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 3.2, 22)), glassFacadeMat);
    tunnel.position.set(jx, 4.4, 3);
    worldGroup.add(tunnel);
    const pier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 4.2, 1.1)), darkSteelMat);
    pier.position.set(jx, 2.1, -6.5);
    worldGroup.add(pier);
  });

  // Helper to assemble detailed 12-part Airliner Group
  const buildAirliner = (
    tailColor: number,
    stripeColor: number,
    withGear: boolean
  ): {
    group: THREE.Group;
    gearGroup: THREE.Group;
    leftFan: THREE.Mesh;
    rightFan: THREE.Mesh;
    strobeMat: THREE.MeshBasicMaterial;
  } => {
    const g = new THREE.Group();
    const fuseMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.26, metalness: 0.25 }));
    const wingMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.35 }));
    const tailMat = trackMat(new THREE.MeshStandardMaterial({ color: tailColor, roughness: 0.4 }));
    const accentMat = trackMat(new THREE.MeshStandardMaterial({ color: stripeColor, roughness: 0.4 }));
    const cockpitMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.7 }));
    const engineMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.7 }));
    const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 }));

    // Fuselage cylinder (oriented along +X nose)
    const fuse = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.1, 2.1, 24, 14)), fuseMat);
    fuse.rotation.z = Math.PI / 2;
    fuse.position.y = 3.2;
    fuse.castShadow = true;
    g.add(fuse);

    // Nose cone
    const nose = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.1, 5.2, 14)), fuseMat);
    nose.rotation.z = -Math.PI / 2;
    nose.position.set(14.5, 3.05, 0);
    g.add(nose);

    // Cockpit visor
    const cockpit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, 0.9, 2.4)), cockpitMat);
    cockpit.position.set(12.2, 4.15, 0);
    g.add(cockpit);

    // Tail cone
    const tailCone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.05, 5.8, 12)), tailMat);
    tailCone.rotation.z = Math.PI / 2;
    tailCone.position.set(-14.8, 3.35, 0);
    g.add(tailCone);

    // Swept Main Wings + Winglets
    const wings = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 0.42, 30)), wingMat);
    wings.position.set(1.2, 2.8, 0);
    wings.castShadow = true;
    g.add(wings);

    [-15.1, 15.1].forEach((wz) => {
      const winglet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 1.5, 0.24)), accentMat);
      winglet.position.set(0.6, 3.55, wz);
      g.add(winglet);
    });

    // Vertical Tail Fin + Horizontal Stabilizers
    const vTail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 6.2, 0.35)), tailMat);
    vTail.position.set(-13.8, 6.6, 0);
    vTail.rotation.z = 0.25;
    g.add(vTail);

    const redDisc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.3, 1.3, 0.42, 12)), accentMat);
    redDisc.rotation.x = Math.PI / 2;
    redDisc.position.set(-13.8, 6.6, 0);
    g.add(redDisc);

    const hTail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.3, 10.5)), wingMat);
    hTail.position.set(-14.2, 3.6, 0);
    g.add(hTail);

    // Dual Under-wing Turbofan Engines + Spinning Fan Discs
    const fanGeo = trackGeo(new THREE.CylinderGeometry(0.85, 0.85, 0.2, 10));
    const nacelleGeo = trackGeo(new THREE.CylinderGeometry(1.05, 0.95, 3.6, 12));
    const lEngine = new THREE.Mesh(nacelleGeo, engineMat);
    lEngine.rotation.z = Math.PI / 2;
    lEngine.position.set(2.4, 1.85, -6.2);
    g.add(lEngine);
    const leftFan = new THREE.Mesh(fanGeo, accentMat);
    leftFan.rotation.z = Math.PI / 2;
    leftFan.position.set(4.2, 1.85, -6.2);
    g.add(leftFan);

    const rEngine = new THREE.Mesh(nacelleGeo, engineMat);
    rEngine.rotation.z = Math.PI / 2;
    rEngine.position.set(2.4, 1.85, 6.2);
    g.add(rEngine);
    const rightFan = new THREE.Mesh(fanGeo, accentMat);
    rightFan.rotation.z = Math.PI / 2;
    rightFan.position.set(4.2, 1.85, 6.2);
    g.add(rightFan);

    // Strobe light on top
    const strobeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const strobe = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.32, 8, 6)), strobeMat);
    strobe.position.set(0, 5.45, 0);
    g.add(strobe);

    // Landing Gear Group
    const gearGroup = new THREE.Group();
    const strutGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 1.8, 8));
    const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.55, 0.55, 0.35, 10));
    [
      [10.2, 0],
      [-0.5, -3.2],
      [-0.5, 3.2],
    ].forEach(([gx, gz]) => {
      const strut = new THREE.Mesh(strutGeo, darkSteelMat);
      strut.position.set(gx, 1.2, gz);
      gearGroup.add(strut);
      const wheel = new THREE.Mesh(wheelGeo, tireMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(gx, 0.55, gz);
      gearGroup.add(wheel);
    });
    gearGroup.visible = withGear;
    g.add(gearGroup);

    return { group: g, gearGroup, leftFan, rightFan, strobeMat };
  };

  // 3 Parked Widebody Airliners at Terminal Gates (with colliders)
  [
    { x: -48, z: -26, yaw: Math.PI / 2, tail: 0x006a4e, accent: 0xe11d48 },
    { x: 18, z: -26, yaw: Math.PI / 2, tail: 0x0284c7, accent: 0xf59e0b },
    { x: 86, z: -26, yaw: Math.PI / 2, tail: 0xb91c1c, accent: 0xfbbf24 },
  ].forEach((p) => {
    const jet = buildAirliner(p.tail, p.accent, true);
    jet.group.position.set(p.x, 0.02, p.z);
    jet.group.rotation.y = p.yaw;
    worldGroup.add(jet.group);
    boxColliders.push({ minX: p.x - 14, maxX: p.x + 14, minZ: p.z - 14, maxZ: p.z + 14, maxY: 8 });
  });

  // 4 LIVE FLYING, LANDING & TAKEOFF PLANES!
  const activeFlights: Array<{
    tail: number;
    accent: number;
    mode: 'runway_cycle' | 'cruise_orbit';
    phase: number;
    orbitRadius: number;
    cruiseAlt: number;
  }> = [
    { tail: 0x006a4e, accent: 0xe11d48, mode: 'runway_cycle', phase: 0.05, orbitRadius: 340, cruiseAlt: 118 },
    { tail: 0x0284c7, accent: 0x38bdf8, mode: 'runway_cycle', phase: 0.55, orbitRadius: 360, cruiseAlt: 132 },
    { tail: 0xb91c1c, accent: 0xfacc15, mode: 'cruise_orbit', phase: 0.25, orbitRadius: 270, cruiseAlt: 105 },
    { tail: 0x0f766e, accent: 0xfbbf24, mode: 'cruise_orbit', phase: 0.72, orbitRadius: 410, cruiseAlt: 155 },
  ];
  activeFlights.forEach((f) => {
    const jet = buildAirliner(f.tail, f.accent, true);
    worldGroup.add(jet.group);
    airplanes.push({
      group: jet.group,
      gearGroup: jet.gearGroup,
      leftFan: jet.leftFan,
      rightFan: jet.rightFan,
      strobeMat: jet.strobeMat,
      mode: f.mode,
      phase: f.phase,
      orbitRadius: f.orbitRadius,
      cruiseAlt: f.cruiseAlt,
      flybySoundCooldown: 0,
    });
  });

  // 3. Tall ATC Control Tower (x = -132, z = 4) + Radar Dish
  const atcShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.4, 5.2, 34, 8)), terminalWallMat);
  atcShaft.position.set(-132, 17, 4);
  atcShaft.castShadow = true;
  worldGroup.add(atcShaft);
  const atcCab = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(7.2, 5.2, 5.5, 8)), glassFacadeMat);
  atcCab.position.set(-132, 36.5, 4);
  worldGroup.add(atcCab);
  const atcRoof = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(7.8, 7.5, 1.4, 8)), roofSilverMat);
  atcRoof.position.set(-132, 39.8, 4);
  worldGroup.add(atcRoof);
  const radarDish = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 1.6, 0.6)), yellowLineMat);
  radarDish.position.set(-132, 41.8, 4);
  worldGroup.add(radarDish);
  circleColliders.push({ x: -132, z: 4, radius: 5.8, maxY: 40 });
  buildingFootprints.push({ x: -132, z: 4, w: 12, d: 12 });

  // Aircraft Hangar (x = 240, z = -38)
  const hangar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(58, 16, 44)), roofSilverMat);
  hangar.position.set(240, 8, -38);
  hangar.castShadow = true;
  worldGroup.add(hangar);
  boxColliders.push({ minX: 211, maxX: 269, minZ: -60, maxZ: -16, maxY: 16 });
  buildingFootprints.push({ x: 240, z: -38, w: 58, d: 44 });

  // 4. Outside Airport Surrounding Buildings (Uttara / Kurmitola / Hotel Zone) — gets 15 NPCs each!
  const outerSpecs = [
    { x: -120, z: 228, w: 34, d: 24, h: 22, c: 0x64748b },
    { x: -65, z: 228, w: 28, d: 22, h: 18, c: 0x94a3b8 },
    { x: 68, z: 228, w: 30, d: 22, h: 24, c: 0x475569 },
    { x: 126, z: 228, w: 36, d: 24, h: 20, c: 0x0f766e },
    { x: -95, z: 138, w: 26, d: 18, h: 12, c: 0x78716c },
    { x: 96, z: 138, w: 28, d: 18, h: 14, c: 0x334155 },
  ];
  outerSpecs.forEach((b) => {
    const bMat = trackMat(new THREE.MeshStandardMaterial({ color: b.c, roughness: 0.72 }));
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(b.w, b.h, b.d)), bMat);
    mesh.position.set(b.x, b.h * 0.5, b.z);
    mesh.castShadow = true;
    worldGroup.add(mesh);
    boxColliders.push({
      minX: b.x - b.w * 0.5,
      maxX: b.x + b.w * 0.5,
      minZ: b.z - b.d * 0.5,
      maxZ: b.z + b.d * 0.5,
      maxY: b.h,
    });
    buildingFootprints.push({ x: b.x, z: b.z, w: b.w, d: b.d });
  });

  // Airport Bus Stands (3D shelters outside Terminal Arrival & Highway)
  const shelterMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5 }));
  AIRPORT_BUS_STANDS.forEach((st) => {
    const sg = new THREE.Group();
    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.8, 0.25, 2.4)), shelterMat);
    roof.position.y = 2.8;
    sg.add(roof);
    const back = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.6, 2.6, 0.2)), terminalWallMat);
    back.position.set(0, 1.4, -1.0);
    sg.add(back);
    const bench = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 0.45, 0.7)), yellowLineMat);
    bench.position.set(0, 0.45, -0.4);
    sg.add(bench);
    sg.position.set(st.x, 0.04, st.z);
    sg.rotation.y = st.yaw;
    worldGroup.add(sg);
  });

  // Interactable Cafe / Cha / Police Kiosks
  const beaconMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.8 })
  );
  AIRPORT_INTERACTABLES.forEach((pt) => {
    const ring = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.1, 1.45, 20)), beaconMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pt.position.x, pt.position.y + 0.03, pt.position.z);
    worldGroup.add(ring);

    const kiosk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 2.6, 2.6)), deskMat);
    kiosk.position.set(pt.position.x + 2.8, pt.position.y + 1.3, pt.position.z);
    worldGroup.add(kiosk);
  });

  // Footpath Trees & Streetlights along Forecourt
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 }));
  const leafMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.82 }));
  for (let x = -180; x <= 180; x += 36) {
    [134, 204].forEach((tz) => {
      const trunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.38, 3.6, 6)), trunkMat);
      trunk.position.set(x, 1.8, tz);
      worldGroup.add(trunk);
      const crown = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(2.3, 0)), leafMat);
      crown.position.set(x, 4.6, tz);
      worldGroup.add(crown);
      circleColliders.push({ x, z: tz, radius: 0.65, maxY: 6 });
    });
  }

  for (let x = -150; x <= 150; x += 38) {
    const poleL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.14, 6.2, 6)), darkSteelMat);
    poleL.position.set(x, 3.1, 76);
    worldGroup.add(poleL);
    const bulb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.8, 0.25, 0.4)), lampBulbMat);
    bulb.position.set(x, 6.2, 76.5);
    worldGroup.add(bulb);
  }

  // Destructible Luggage Carts & Traffic Cones outside Arrival
  const coneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 }));
  const cartMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.5, metalness: 0.4 }));
  for (let i = -5; i <= 5; i++) {
    if (i === 0) continue;
    const g = new THREE.Group();
    const isCone = i % 2 === 0;
    const m = new THREE.Mesh(
      isCone ? trackGeo(new THREE.ConeGeometry(0.32, 0.78, 8)) : trackGeo(new THREE.BoxGeometry(0.95, 0.8, 0.65)),
      isCone ? coneMat : cartMat
    );
    m.position.y = 0.4;
    g.add(m);
    const px = i * 16;
    const pz = 75;
    g.position.set(px, 0.16, pz);
    worldGroup.add(g);
    props.push({
      mesh: g,
      homeX: px,
      homeY: 0.16,
      homeZ: pz,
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
  }

  // 5. Driveable Street Vehicles Outside Airport Terminal (Buses, Microbuses, CNGs, Rickshaws)
  const airportVehicleSpecs: Array<{
    kind: VehicleKind;
    laneZ: number;
    dir: number;
    startX: number;
    speed: number;
  }> = [
    { kind: 'microbus', laneZ: 88, dir: 1, startX: -120, speed: 9.2 },
    { kind: 'bus', laneZ: 88, dir: 1, startX: -35, speed: 7.4 },
    { kind: 'cng', laneZ: 88, dir: 1, startX: 45, speed: 8.6 },
    { kind: 'microbus', laneZ: 96, dir: -1, startX: 110, speed: 9.0 },
    { kind: 'bus', laneZ: 96, dir: -1, startX: 15, speed: 7.2 },
    { kind: 'rickshaw', laneZ: 96, dir: -1, startX: -75, speed: 4.4 },
    { kind: 'bus', laneZ: 181, dir: 1, startX: -180, speed: 9.5 },
    { kind: 'microbus', laneZ: 181, dir: 1, startX: -50, speed: 10.5 },
    { kind: 'cng', laneZ: 189, dir: -1, startX: 140, speed: 9.4 },
    { kind: 'bus', laneZ: 189, dir: -1, startX: 30, speed: 8.2 },
  ];
  airportVehicleSpecs.forEach((cfg) => {
    const v = new DriveableVehicle({
      kind: cfg.kind,
      isPersonal: false,
      canopyTex: textures.rickshawArt,
      contactShadowTex: textures.contactShadow,
    });
    v.routeType = 'ew_lane';
    v.roadCenter = cfg.laneZ;
    v.laneOffset = 0;
    v.dir = cfg.dir;
    v.progress = cfg.startX;
    v.aiMaxSpeed = cfg.speed;
    v.aiCurrentSpeed = cfg.speed;
    v.setOccupied(true);
    v.position.set(cfg.startX, 0.02, cfg.laneZ);
    v.yaw = cfg.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    v.group.position.copy(v.position);
    v.group.rotation.y = v.yaw;
    worldGroup.add(v.group);
    streetVehicles.push(v);
  });

  // Ground height lookup
  function getGroundHeight(x: number, z: number): number {
    if (Math.abs(x) <= 105 && z >= 12 && z <= 64) return 0.25;
    if (Math.abs(x) <= 130 && z >= 62 && z <= 78) return 0.16;
    return 0.02;
  }

  function getDistrictLabel(x: number, z: number): string {
    if (z < -160) return 'HSIA Runway 14/32 · Airside';
    if (z < 12) return 'HSIA Jet Apron & Control Tower';
    if (z <= 66 && Math.abs(x) <= 110) return 'HSIA Terminal Concourse';
    if (x > 105 && z <= 66) return 'HSIA Terminal 3 Wing';
    if (z <= 125) return 'Airport Arrival Forecourt';
    return 'Airport Road · Bimanbondor';
  }

  function checkPropSmash(
    x: number,
    y: number,
    z: number,
    impactRadius: number,
    velX: number,
    velZ: number,
    speed: number
  ): CustomWorldPropSmash {
    if (speed < 4.5 || y > 2.2) return { smashedCount: 0, bonusTaka: 0, hitPosition: null };
    let smashedCount = 0;
    let bonusTaka = 0;
    let hitPosition: { x: number; y: number; z: number } | null = null;
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (p.smashed) continue;
      const dx = p.mesh.position.x - x;
      const dz = p.mesh.position.z - z;
      const r = impactRadius + p.radius;
      if (dx * dx + dz * dz <= r * r) {
        p.smashed = true;
        p.respawnTimer = 26;
        p.vx = velX * 0.8 + (dx >= 0 ? 4 : -4);
        p.vy = 5.5;
        p.vz = velZ * 0.8 + (dz >= 0 ? 4 : -4);
        p.rotSpeedX = 7;
        p.rotSpeedZ = 5;
        smashedCount++;
        bonusTaka += 15;
        hitPosition = { x: p.mesh.position.x, y: p.mesh.position.y + 0.4, z: p.mesh.position.z };
      }
    }
    return { smashedCount, bonusTaka, hitPosition };
  }

  function updateChunkVisibility(
    _camX: number,
    _camZ: number,
    _camFwdX: number,
    _camFwdZ: number,
    renderDistanceChunks: number
  ): number {
    return Math.max(4, renderDistanceChunks * 2);
  }

  function update(
    dt: number,
    elapsed: number,
    nightFactor: number,
    _activeGigTargetId: string | null,
    playerPos: THREE.Vector3,
    activeDrivenVehicle: DriveableVehicle | null
  ) {
    radarDish.rotation.y = elapsed * 1.4;
    lampBulbMat.emissiveIntensity = 0.2 + nightFactor * 2.2;
    glassFacadeMat.emissiveIntensity = 0.15 + nightFactor * 0.9;
    const pulse = 0.75 + Math.sin(elapsed * 4.5) * 0.45;
    runwayLightMat.emissiveIntensity = (0.6 + nightFactor * 1.6) * pulse;
    approachBlueMat.emissiveIntensity = (0.5 + nightFactor * 1.4) * pulse;

    // 1. Update Live Flying, Landing & Takeoff Airplanes!
    for (let i = 0; i < airplanes.length; i++) {
      const plane = airplanes[i];
      plane.flybySoundCooldown = Math.max(0, plane.flybySoundCooldown - dt);
      plane.leftFan.rotation.x += dt * 16;
      plane.rightFan.rotation.x += dt * 16;
      const strobeFlash = Math.sin(elapsed * 8 + i * 2) > 0.75;
      plane.strobeMat.color.setHex(strobeFlash ? 0xffffff : 0xef4444);

      if (plane.mode === 'runway_cycle') {
        plane.phase = (plane.phase + dt * 0.024) % 1;
        const p = plane.phase;
        let px = 0;
        let py = 0.15;
        let pz = -195;
        let yaw = 0;
        let pitchZ = 0;
        let rollX = 0;
        let gearDown = true;

        if (p < 0.22) {
          // Takeoff roll & liftoff along Runway 14->32 (+X)
          const t = p / 0.22;
          const ease = t * t;
          px = -320 + ease * 640;
          py = t > 0.45 ? Math.pow((t - 0.45) / 0.55, 1.6) * 58 : 0.15;
          pz = -195;
          pitchZ = t > 0.38 ? Math.min(0.24, (t - 0.38) * 0.5) : 0;
          gearDown = t < 0.65;
        } else if (p < 0.74) {
          // Scenic airborne banking climb & wide Dhaka sky circuit
          const t = (p - 0.22) / 0.52;
          const ang = -Math.PI * 0.5 + t * Math.PI * 2;
          // Loop north/above airport
          px = 180 + Math.cos(ang + Math.PI * 0.5) * 440;
          pz = -265 + Math.sin(ang + Math.PI * 0.5) * 240;
          py = 58 + Math.sin(t * Math.PI) * (plane.cruiseAlt - 58);
          yaw = -ang;
          pitchZ = Math.cos(t * Math.PI) * 0.12;
          rollX = 0.22;
          gearDown = t > 0.85;
        } else {
          // Final Approach from West -> Touchdown on Runway 14 -> Rollout!
          const t = (p - 0.74) / 0.26;
          px = -520 + t * 620;
          py = t < 0.55 ? (1 - t / 0.55) * 58 + 0.15 : 0.15;
          pz = -195;
          pitchZ = t < 0.55 ? -0.09 : t < 0.65 ? 0.06 : 0;
          gearDown = true;
        }

        plane.gearGroup.visible = gearDown;
        plane.group.position.set(px, py, pz);
        plane.group.rotation.set(rollX, yaw, pitchZ);

        // Realistic jet flyby audio when passing low near player
        const dist = Math.hypot(px - playerPos.x, pz - playerPos.z);
        if (py < 48 && dist < 135 && plane.flybySoundCooldown <= 0) {
          plane.flybySoundCooldown = 14;
          soundEngine.playJetFlyby();
        }
      } else {
        // High sky orbiting airliner
        plane.phase = (plane.phase + dt * 0.022) % 1;
        const ang = plane.phase * Math.PI * 2;
        const px = Math.cos(ang) * plane.orbitRadius;
        const pz = -130 + Math.sin(ang) * (plane.orbitRadius * 0.65);
        plane.gearGroup.visible = false;
        plane.group.position.set(px, plane.cruiseAlt + Math.sin(ang * 2) * 8, pz);
        plane.group.rotation.set(0.2, -ang - Math.PI / 2, 0.04);
      }
    }

    // 2. Update Airport Road & Forecourt AI Traffic
    for (let i = 0; i < streetVehicles.length; i++) {
      const v = streetVehicles[i];
      if (!v.aiControlled || v === activeDrivenVehicle) continue;

      let mustStop = false;
      const dxP = playerPos.x - v.position.x;
      const dzP = playerPos.z - v.position.z;
      if (dxP * dxP + dzP * dzP < 16) mustStop = true;

      for (let j = 0; j < streetVehicles.length; j++) {
        if (i === j) continue;
        const o = streetVehicles[j];
        if (!o.aiControlled || Math.abs(o.roadCenter - v.roadCenter) > 1.5 || o.dir !== v.dir) continue;
        const gap = (o.progress - v.progress) * v.dir;
        if (gap > 0 && gap < (v.length + o.length) * 0.5 + 2.0) {
          mustStop = true;
          break;
        }
      }

      v.aiCurrentSpeed = THREE.MathUtils.damp(v.aiCurrentSpeed, mustStop ? 0 : v.aiMaxSpeed, 6, dt);
      v.setLights(nightFactor, mustStop);
      v.progress += v.dir * v.aiCurrentSpeed * dt;
      if (v.progress > 260) v.progress = -260;
      if (v.progress < -260) v.progress = 260;
      v.position.set(v.progress, 0.02, v.roadCenter);
      v.yaw = v.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      v.group.position.copy(v.position);
      v.group.rotation.y = v.yaw;
    }

    // 3. Respawn/animate smashed airport cones/carts
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (!p.smashed) continue;
      p.respawnTimer -= dt;
      if (p.respawnTimer <= 0) {
        p.smashed = false;
        p.mesh.visible = true;
        p.mesh.position.set(p.homeX, p.homeY, p.homeZ);
        p.mesh.rotation.set(0, p.homeRotY, 0);
        continue;
      }
      if (p.respawnTimer < 22) {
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
        p.vy = Math.abs(p.vy) * 0.3;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
    }
  }

  function setRainState(rainIntensity: number) {
    if (currentQuality === 'ultra') {
      asphaltMat.roughness = Math.max(0.14, 0.82 - rainIntensity * 0.66);
      apronMat.roughness = Math.max(0.18, 0.8 - rainIntensity * 0.6);
    } else {
      asphaltMat.roughness = 0.85 - rainIntensity * 0.4;
      apronMat.roughness = 0.82 - rainIntensity * 0.35;
    }
  }

  function setQuality(quality: GraphicsQuality) {
    currentQuality = quality;
    const bump = quality === 'ultra' ? 0.045 : quality === 'high' ? 0.02 : 0;
    asphaltMat.bumpScale = bump;
    sidewalkMat.bumpScale = bump * 0.75;
  }

  return {
    mapId: 'airport',
    worldGroup,
    worldLimit,
    spawnPlayerPos: { x: 0, y: 0.16, z: 74, yaw: Math.PI },
    spawnVehiclePos: { x: -16, y: 0.02, z: 88, yaw: Math.PI / 2 },
    menuCameraTarget: { x: 0, y: 8, z: -20 },
    menuCameraOrbitRadius: 95,
    boxColliders,
    circleColliders,
    buildingFootprints,
    interactables: AIRPORT_INTERACTABLES,
    busStands: AIRPORT_BUS_STANDS,
    streetVehicles,
    getGroundHeight,
    getDistrictLabel,
    checkPropSmash,
    updateChunkVisibility,
    update,
    setRainState,
    setQuality,
    dispose: () => {
      streetVehicles.forEach((v) => v.dispose());
      disposables.forEach((d) => d.dispose());
    },
  };
}
