import * as THREE from 'three';

export interface ProceduralTexturePack {
  asphalt: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  facadeWarm: THREE.CanvasTexture;
  facadeTeal: THREE.CanvasTexture;
  facadeBrick: THREE.CanvasTexture;
  facadeEmissive: THREE.CanvasTexture;
  metroSign: THREE.CanvasTexture;
  rickshawArt: THREE.CanvasTexture;
  myRickshawArt: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  shopSigns: Record<string, THREE.CanvasTexture>;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(4, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function makeShopSign(
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string,
  maxAniso: number
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 14);
  ctx.fillRect(0, 114, 512, 14);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 38px Outfit, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 50);

  ctx.fillStyle = '#fde68a';
  ctx.font = '600 21px Plus Jakarta Sans, system-ui, sans-serif';
  ctx.fillText(subtitle, 256, 90);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  const [asphC, asphCtx] = makeCanvas(256, 256);
  asphCtx.fillStyle = '#2d3238';
  asphCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 36 + Math.floor(Math.random() * 24);
    asphCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    asphCtx.fillRect(x, y, 2, 2);
  }
  const asphalt = configureTexture(asphC, true, maxAnisotropy, 270, 270);

  const [swC, swCtx] = makeCanvas(256, 256);
  swCtx.fillStyle = '#9ca3af';
  swCtx.fillRect(0, 0, 256, 256);
  const tileSize = 64;
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const shade = 148 + ((gx + gy) % 2) * 10 + Math.floor(Math.random() * 8);
      swCtx.fillStyle = `rgb(${shade},${shade - 2},${shade - 6})`;
      swCtx.fillRect(gx * tileSize + 2, gy * tileSize + 2, tileSize - 4, tileSize - 4);
    }
  }
  const sidewalk = configureTexture(swC, true, maxAnisotropy, 6, 6);

  const [grC, grCtx] = makeCanvas(256, 256);
  grCtx.fillStyle = '#3f7a44';
  grCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    grCtx.fillStyle = i % 2 === 0 ? '#4d8c4f' : '#336838';
    grCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  const grass = configureTexture(grC, true, maxAnisotropy, 6, 6);

  const buildFacade = (wallColor: string, trimColor: string) => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = wallColor;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = trimColor;
    for (let y = 0; y < 256; y += 64) {
      ctx.fillRect(0, y, 256, 6);
    }
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const wx = 14 + col * 62;
        const wy = 16 + row * 64;
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(wx, wy, 36, 34);
        ctx.fillStyle = '#334155';
        ctx.fillRect(wx + 3, wy + 3, 14, 28);
        ctx.fillRect(wx + 19, wy + 3, 14, 28);
        ctx.fillStyle = trimColor;
        ctx.fillRect(wx - 4, wy + 34, 44, 5);
      }
    }
    return configureTexture(c, true, maxAnisotropy, 2, 3);
  };

  const facadeWarm = buildFacade('#d8cbb8', '#bfa98e');
  const facadeTeal = buildFacade('#cbd5d1', '#94a8a3');
  const facadeBrick = buildFacade('#b8684e', '#8e4d38');

  const [emC, emCtx] = makeCanvas(256, 256);
  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      if ((row * 3 + col * 5) % 3 !== 0) {
        const wx = 17 + col * 62;
        const wy = 19 + row * 64;
        emCtx.fillStyle = (row + col) % 2 === 0 ? '#ffd27d' : '#ffedb3';
        emCtx.fillRect(wx, wy, 30, 28);
      }
    }
  }
  const facadeEmissive = configureTexture(emC, true, maxAnisotropy, 2, 3);

  const [mC, mCtx] = makeCanvas(512, 128);
  mCtx.fillStyle = '#0f766e';
  mCtx.fillRect(0, 0, 512, 128);
  mCtx.fillStyle = '#14b8a6';
  mCtx.fillRect(0, 0, 512, 12);
  mCtx.fillRect(0, 116, 512, 12);
  mCtx.fillStyle = '#ffffff';
  mCtx.font = 'bold 44px Outfit, system-ui, sans-serif';
  mCtx.textAlign = 'center';
  mCtx.textBaseline = 'middle';
  mCtx.fillText('MIRPUR 10  ·  MRT-6', 256, 48);
  mCtx.fillStyle = '#ccfbf1';
  mCtx.font = '600 24px Plus Jakarta Sans, system-ui, sans-serif';
  mCtx.fillText('DHAKA METRO RAIL STATION', 256, 88);
  const metroSign = new THREE.CanvasTexture(mC);
  metroSign.colorSpace = THREE.SRGBColorSpace;
  metroSign.anisotropy = Math.min(4, maxAnisotropy);
  metroSign.needsUpdate = true;

  const [rC, rCtx] = makeCanvas(256, 256);
  rCtx.fillStyle = '#dc2626';
  rCtx.fillRect(0, 0, 256, 256);
  const stripeColors = ['#16a34a', '#facc15', '#2563eb', '#ec4899'];
  for (let i = 0; i < 8; i++) {
    rCtx.fillStyle = stripeColors[i % stripeColors.length];
    rCtx.fillRect(0, i * 32, 256, 12);
  }
  rCtx.fillStyle = '#fef08a';
  for (let x = 32; x < 256; x += 64) {
    rCtx.beginPath();
    rCtx.arc(x, 128, 16, 0, Math.PI * 2);
    rCtx.fill();
  }
  const rickshawArt = configureTexture(rC, true, maxAnisotropy, 1, 1);

  const [mrC, mrCtx] = makeCanvas(256, 256);
  mrCtx.fillStyle = '#065f46';
  mrCtx.fillRect(0, 0, 256, 256);
  mrCtx.fillStyle = '#f59e0b';
  mrCtx.fillRect(0, 20, 256, 22);
  mrCtx.fillRect(0, 214, 256, 22);
  mrCtx.fillStyle = '#ef4444';
  mrCtx.beginPath();
  mrCtx.arc(128, 128, 46, 0, Math.PI * 2);
  mrCtx.fill();
  mrCtx.fillStyle = '#ffffff';
  mrCtx.font = 'bold 28px Outfit, system-ui, sans-serif';
  mrCtx.textAlign = 'center';
  mrCtx.textBaseline = 'middle';
  mrCtx.fillText('BLS-10', 128, 128);
  const myRickshawArt = configureTexture(mrC, true, maxAnisotropy, 1, 1);

  const [shC, shCtx] = makeCanvas(128, 128);
  const grad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.25)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shC);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  const shopSigns: Record<string, THREE.CanvasTexture> = {
    cha_stall: makeShopSign("MAMA'R CHA STALL", 'Dudh Cha · Singara · Biscuit', '#7c2d12', '#f59e0b', maxAnisotropy),
    deshi_mart: makeShopSign('MIRPUR DESHI MART', 'Drinks · Snacks · Daily Needs', '#1e3a8a', '#38bdf8', maxAnisotropy),
    biryani_cart: makeShopSign('DHAKA KACCHI & FUCHKA', 'Hot Kacchi · Crispy Fuchka', '#991b1b', '#facc15', maxAnisotropy),
    metro_kiosk: makeShopSign('MIRPUR 10 METRO', 'Board MRT-6 Train · Rapid Pass', '#065f46', '#2dd4bf', maxAnisotropy),
    metro_11: makeShopSign('MIRPUR 11 METRO', 'Northbound MRT-6 Station', '#065f46', '#2dd4bf', maxAnisotropy),
    metro_kazipara: makeShopSign('KAZIPARA METRO', 'Southbound MRT-6 Station', '#065f46', '#2dd4bf', maxAnisotropy),
    metro_uttara: makeShopSign('MIRPUR 12 / PALLABI METRO', 'MRT-6 Northern Station', '#065f46', '#2dd4bf', maxAnisotropy),
    metro_uttara_north: makeShopSign('UTTARA NORTH METRO', 'Sector 1-18 · Diabari MRT-6', '#065f46', '#2dd4bf', maxAnisotropy),
    metro_agargaon: makeShopSign('AGARGAON METRO', 'Agargaon · Shewrapara MRT-6', '#065f46', '#2dd4bf', maxAnisotropy),
    metro_farmgate: makeShopSign('FARMGATE METRO', 'Farmgate · Tejgaon MRT-6', '#065f46', '#2dd4bf', maxAnisotropy),
    metro_motijheel: makeShopSign('MOTIJHEEL METRO', 'Motijheel · Paltan MRT-6', '#065f46', '#2dd4bf', maxAnisotropy),
    gig_stand: makeShopSign('MIRPUR WORK & CAREER HUB', 'Rickshaw · Bus · Business Income', '#3f3f46', '#22c55e', maxAnisotropy),
    mirpur11_bazar: makeShopSign('MIRPUR 11 BAZAR', 'Fresh Market · Street Food', '#713f12', '#fbbf24', maxAnisotropy),
    pallabi_hub: makeShopSign('PALLABI BUS TERMINAL', 'Mirpur 12 · Route Hub', '#7f1d1d', '#fca5a5', maxAnisotropy),
    stadium_gate: makeShopSign('MIRPUR CRICKET STADIUM', 'Sher-e-Bangla Gate · Mirpur 2', '#14532d', '#ef4444', maxAnisotropy),
    park_cafe: makeShopSign('MIRPUR 14 PARK TEA', 'Lakeview Garden · Juice & Cha', '#0f766e', '#5eead4', maxAnisotropy),
    shewrapara_mart: makeShopSign('SHEWRAPARA TRADE PLAZA', 'Wholesale Business Hub', '#312e81', '#a5b4fc', maxAnisotropy),
    gabtoli_hub: makeShopSign('GABTOLI BUS TERMINAL', 'West Dhaka Intercity Hub', '#7c2d12', '#fdba74', maxAnisotropy),
    banani_gate: makeShopSign('BANANI / CANTONMENT GATE', 'Gulshan-Banani Express Road', '#1e3a8a', '#93c5fd', maxAnisotropy),
    airport_terminal: makeShopSign('DHAKA AIRPORT TERMINAL', 'Hazrat Shahjalal Int. · Bimanbondor', '#0f172a', '#38bdf8', maxAnisotropy),
    uttara_sector_hub: makeShopSign('UTTARA SECTOR 7 BAZAR', 'Sectors 1-18 · North Dhaka', '#065f46', '#facc15', maxAnisotropy),
    gulshan_circle: makeShopSign('GULSHAN CIRCLE 2 PLAZA', 'Gulshan · Banani Corporate Hub', '#1e293b', '#2dd4bf', maxAnisotropy),
    badda_rampura_hub: makeShopSign('BADDA & RAMPURA BRIDGE', 'Hatirjheel Link · East Dhaka', '#115e59', '#fde047', maxAnisotropy),
    khilgaon_flyover: makeShopSign('KHILGAON FLYOVER HUB', 'Khilgaon Taltola · Cafe Street', '#7c2d12', '#fb923c', maxAnisotropy),
    farmgate_hub: makeShopSign('FARMGATE & TEJGAON HUB', 'Central Overpass · Commercial Zone', '#3730a3', '#a5b4fc', maxAnisotropy),
    mohammadpur_townhall: makeShopSign('MOHAMMADPUR TOWN HALL', 'Market & Bosila Corridor', '#713f12', '#fcd34d', maxAnisotropy),
    dhanmondi_lake: makeShopSign('DHANMONDI LAKE CAFE', 'Rabindra Sarobar · Road 27', '#14532d', '#4ade80', maxAnisotropy),
    motijheel_shapla: makeShopSign('SHAPLA CHATTAR MOTIJHEEL', 'Dhaka Financial District & Paltan', '#1e3a8a', '#facc15', maxAnisotropy),
    puran_dhaka_gate: makeShopSign('PURAN DHAKA CHAWKBAZAR', 'Haji Biriyani · Lalbagh Heritage', '#881337', '#fbbf24', maxAnisotropy),
    jatrabari_hub: makeShopSign('JATRABARI FLYOVER TERMINAL', 'South-East Highway Gateway', '#7f1d1d', '#fca5a5', maxAnisotropy),
    sadarghat_terminal: makeShopSign('SADARGHAT LAUNCH TERMINAL', 'Buriganga Riverfront Port', '#0c4a6e', '#38bdf8', maxAnisotropy),
    police_box: makeShopSign('DMP TRAFFIC POLICE', 'Mirpur 10 Control Box', '#1e3a8a', '#facc15', maxAnisotropy),
  };

  return {
    asphalt,
    sidewalk,
    grass,
    facadeWarm,
    facadeTeal,
    facadeBrick,
    facadeEmissive,
    metroSign,
    rickshawArt,
    myRickshawArt,
    contactShadow,
    shopSigns,
    dispose: () => {
      asphalt.dispose();
      sidewalk.dispose();
      grass.dispose();
      facadeWarm.dispose();
      facadeTeal.dispose();
      facadeBrick.dispose();
      facadeEmissive.dispose();
      metroSign.dispose();
      rickshawArt.dispose();
      myRickshawArt.dispose();
      contactShadow.dispose();
      Object.values(shopSigns).forEach((t) => t.dispose());
    },
  };
}
