import * as THREE from 'three';

export interface ProceduralTextures {
  asphaltV: THREE.CanvasTexture;
  asphaltH: THREE.CanvasTexture;
  highwayV: THREE.CanvasTexture;
  highwayH: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  crosswalk: THREE.CanvasTexture;
  rumbleStrip: THREE.CanvasTexture;
  terrainNoise: THREE.CanvasTexture;
  terrainBump: THREE.CanvasTexture;
  terrainRoughness: THREE.CanvasTexture;
  parkingLot: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  sidewalkBump: THREE.CanvasTexture;
  showroomDark: THREE.CanvasTexture;
  showroomWarm: THREE.CanvasTexture;
  showroomWhite: THREE.CanvasTexture;
  showroomRough: THREE.CanvasTexture;
  buildingGlass: THREE.CanvasTexture;
  buildingGlassEmissive: THREE.CanvasTexture;
  buildingGlassRough: THREE.CanvasTexture;
  buildingGlassBump: THREE.CanvasTexture;
  buildingWarm: THREE.CanvasTexture;
  buildingWarmEmissive: THREE.CanvasTexture;
  buildingWarmRough: THREE.CanvasTexture;
  buildingWarmBump: THREE.CanvasTexture;
  buildingEuro: THREE.CanvasTexture;
  buildingEuroEmissive: THREE.CanvasTexture;
  buildingEuroRough: THREE.CanvasTexture;
  buildingEuroBump: THREE.CanvasTexture;
  buildingSlate: THREE.CanvasTexture;
  buildingSlateEmissive: THREE.CanvasTexture;
  buildingSlateRough: THREE.CanvasTexture;
  buildingSlateBump: THREE.CanvasTexture;
  carbonWeave: THREE.CanvasTexture;
  carbonBump: THREE.CanvasTexture;
  tireTread: THREE.CanvasTexture;
  tireBump: THREE.CanvasTexture;
  rockStrata: THREE.CanvasTexture;
  rockStrataBump: THREE.CanvasTexture;
  woodDeck: THREE.CanvasTexture;
  woodDeckBump: THREE.CanvasTexture;
  lampPool: THREE.CanvasTexture;
  carShadow: THREE.CanvasTexture;
  underglow: THREE.CanvasTexture;
  skidMark: THREE.CanvasTexture;
  makeSign: (title: string, subtitle: string, accentHex: string, bgHex?: string) => THREE.CanvasTexture;
  makeRoadGantry: (leftText: string, centerText: string, rightText: string) => THREE.CanvasTexture;
  makeCarPlacard: (name: string, category: string, priceText: string, accentHex: string) => THREE.CanvasTexture;
  dispose: () => void;
}

// Fast deterministic PRNG so every texture looks crisp and consistent across runs
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createProceduralTextures(maxAniso: number): ProceduralTextures {
  const textures: THREE.CanvasTexture[] = [];
  const aniso = Math.min(16, maxAniso);

  const finalize = (
    canvas: HTMLCanvasElement,
    repeatX = 1,
    repeatY = 1,
    isColor = true
  ) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = aniso;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    textures.push(tex);
    return tex;
  };

  // Convert a grayscale height canvas into a tangent-space normal map canvas
  const heightToNormalCanvas = (src: HTMLCanvasElement, strength = 2.0): HTMLCanvasElement => {
    const w = src.width;
    const h = src.height;
    const sCtx = src.getContext('2d')!;
    const srcData = sCtx.getImageData(0, 0, w, h).data;

    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const oCtx = out.getContext('2d')!;
    const img = oCtx.createImageData(w, h);
    const dst = img.data;

    const sample = (x: number, y: number) => {
      const cx = (x + w) % w;
      const cy = (y + h) % h;
      return srcData[(cy * w + cx) * 4] / 255;
    };

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
        const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
        const nz = 1.0;
        const inv = 1.0 / Math.sqrt(dx * dx + dy * dy + nz * nz);
        const i = (y * w + x) * 4;
        dst[i] = Math.max(0, Math.min(255, Math.round((-dx * inv * 0.5 + 0.5) * 255)));
        dst[i + 1] = Math.max(0, Math.min(255, Math.round((-dy * inv * 0.5 + 0.5) * 255)));
        dst[i + 2] = Math.max(0, Math.min(255, Math.round((nz * inv * 0.5 + 0.5) * 255)));
        dst[i + 3] = 255;
      }
    }
    oCtx.putImageData(img, 0, 0);
    return out;
  };

  // Helper to paint richly detailed modern asphalt surface
  const paintAsphaltBase = (ctx: CanvasRenderingContext2D, w: number, h: number, seed: number) => {
    const rand = mulberry32(seed);
    ctx.fillStyle = '#252932';
    ctx.fillRect(0, 0, w, h);

    // Subtle patched/repaved asphalt tonal variation
    for (let i = 0; i < 10; i++) {
      const px = rand() * w * 0.8;
      const py = rand() * h * 0.8;
      const pw = 80 + rand() * 190;
      const ph = 70 + rand() * 180;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(18,21,27,0.22)' : 'rgba(54,60,72,0.16)';
      ctx.fillRect(px, py, pw, ph);
    }

    // Polished rubber tire tracks in each lane (darker + smoother in roughness map!)
    const addTrack = (cx: number, width: number, alpha: number) => {
      const g = ctx.createLinearGradient(cx - width, 0, cx + width, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, `rgba(12,14,19,${alpha})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - width, 0, width * 2, h);
    };
    addTrack(w * 0.21, w * 0.065, 0.42);
    addTrack(w * 0.34, w * 0.065, 0.34);
    addTrack(w * 0.66, w * 0.065, 0.34);
    addTrack(w * 0.79, w * 0.065, 0.42);

    // Fine crisp mineral aggregate speckles
    for (let i = 0; i < 42000; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const s = 26 + Math.floor(rand() * 46);
      const sz = rand() > 0.82 ? 2 : 1;
      ctx.fillStyle = `rgb(${s},${s + 2},${s + 6})`;
      ctx.fillRect(x, y, sz, sz);
    }

    // Realistic hairline sealed tar seams
    ctx.strokeStyle = 'rgba(10,12,16,0.52)';
    ctx.lineWidth = 1.6;
    for (const startX of [0.11, 0.89]) {
      ctx.beginPath();
      ctx.moveTo(w * startX, 0);
      for (let y = 32; y <= h; y += 32) {
        ctx.lineTo(w * startX + Math.sin(y * 0.065 + startX * 9) * 10, y);
      }
      ctx.stroke();
    }
    // Cross expansion joint
    ctx.strokeStyle = 'rgba(14,16,20,0.34)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();
  };

  // 1. City 2-lane asphalt (512 high-detail crisp paint)
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 512;
  roadCanvas.height = 512;
  const rctx = roadCanvas.getContext('2d')!;
  paintAsphaltBase(rctx, 512, 512, 101);
  // Concrete curb strips + subtle gutter dirt
  rctx.fillStyle = '#474e5c';
  rctx.fillRect(0, 0, 14, 512);
  rctx.fillRect(498, 0, 14, 512);
  rctx.fillStyle = 'rgba(15,17,22,0.45)';
  rctx.fillRect(14, 0, 10, 512);
  rctx.fillRect(488, 0, 10, 512);
  // Crisp reflective edge lines
  rctx.fillStyle = '#E8EDF4';
  rctx.fillRect(22, 0, 9, 512);
  rctx.fillRect(481, 0, 9, 512);
  // Double amber center line
  rctx.fillStyle = '#F59E0B';
  rctx.fillRect(245, 0, 7, 512);
  rctx.fillRect(260, 0, 7, 512);
  // Dashed lane lines
  rctx.fillStyle = 'rgba(235,240,246,0.82)';
  for (let y = 16; y < 512; y += 128) {
    rctx.fillRect(136, y, 6, 56);
    rctx.fillRect(370, y, 6, 56);
  }
  const asphaltV = finalize(roadCanvas, 1, 18, true);

  const roadHCanvas = document.createElement('canvas');
  roadHCanvas.width = 512;
  roadHCanvas.height = 512;
  const rh = roadHCanvas.getContext('2d')!;
  rh.translate(256, 256);
  rh.rotate(Math.PI / 2);
  rh.drawImage(roadCanvas, -256, -256);
  const asphaltH = finalize(roadHCanvas, 18, 1, true);

  // 2. Wide 4-lane interstate highway asphalt with rumble shoulders
  const hwyCanvas = document.createElement('canvas');
  hwyCanvas.width = 512;
  hwyCanvas.height = 512;
  const hx = hwyCanvas.getContext('2d')!;
  paintAsphaltBase(hx, 512, 512, 202);
  hx.fillStyle = '#4B5563';
  hx.fillRect(0, 0, 22, 512);
  hx.fillRect(490, 0, 22, 512);
  // Shoulder rumble ticks
  hx.fillStyle = 'rgba(15,18,24,0.38)';
  for (let y = 0; y < 512; y += 16) {
    hx.fillRect(6, y, 12, 5);
    hx.fillRect(494, y, 12, 5);
  }
  hx.fillStyle = '#F1F5F9';
  hx.fillRect(22, 0, 10, 512);
  hx.fillRect(480, 0, 10, 512);
  hx.fillStyle = '#F59E0B';
  hx.fillRect(244, 0, 8, 512);
  hx.fillRect(260, 0, 8, 512);
  hx.fillStyle = 'rgba(241,245,249,0.88)';
  for (let y = 18; y < 512; y += 128) {
    hx.fillRect(136, y, 7, 58);
    hx.fillRect(369, y, 7, 58);
  }
  const highwayV = finalize(hwyCanvas, 1, 56, true);

  const hwyHCanvas = document.createElement('canvas');
  hwyHCanvas.width = 512;
  hwyHCanvas.height = 512;
  const hxh = hwyHCanvas.getContext('2d')!;
  hxh.translate(256, 256);
  hxh.rotate(Math.PI / 2);
  hxh.drawImage(hwyCanvas, -256, -256);
  const highwayH = finalize(hwyHCanvas, 56, 1, true);

  // Asphalt bump + normal + roughness maps (linear NoColorSpace!)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 512;
  const rgCtx = roughCanvas.getContext('2d')!;
  rgCtx.fillStyle = '#C8C8C8';
  rgCtx.fillRect(0, 0, 512, 512);

  // Glossy micro-sheen variation (polished tire tracks & subtle damp dark spots!)
  const rRand = mulberry32(303);
  for (const cx of [110, 175, 336, 402]) {
    const g = rgCtx.createLinearGradient(cx - 28, 0, cx + 28, 0);
    g.addColorStop(0, 'rgba(200,200,200,0)');
    g.addColorStop(0.5, 'rgba(110,110,110,0.68)');
    g.addColorStop(1, 'rgba(200,200,200,0)');
    rgCtx.fillStyle = g;
    rgCtx.fillRect(cx - 28, 0, 56, 512);
  }
  for (let i = 0; i < 6; i++) {
    const px = rRand() * 512;
    const py = rRand() * 512;
    const rad = 28 + rRand() * 52;
    const pg = rgCtx.createRadialGradient(px, py, 2, px, py, rad);
    pg.addColorStop(0, 'rgba(72,72,72,0.5)');
    pg.addColorStop(1, 'rgba(200,200,200,0)');
    rgCtx.fillStyle = pg;
    rgCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 32000; i++) {
    const x = rRand() * 512;
    const y = rRand() * 512;
    const b = 78 + Math.floor(rRand() * 105);
    bctx.fillStyle = `rgb(${b},${b},${b})`;
    bctx.fillRect(x, y, 2, 2);

    const rg = 152 + Math.floor(rRand() * 88);
    rgCtx.fillStyle = `rgba(${rg},${rg},${rg},0.35)`;
    rgCtx.fillRect(x, y, 2, 2);
  }
  const asphaltNormalCanvas = heightToNormalCanvas(bumpCanvas, 1.8);
  const asphaltNormal = finalize(asphaltNormalCanvas, 2, 24, false);
  const asphaltBump = finalize(bumpCanvas, 2, 24, false);
  const asphaltRoughness = finalize(roughCanvas, 2, 24, false);

  // Crosswalk zebra stripes
  const cwCanvas = document.createElement('canvas');
  cwCanvas.width = 256;
  cwCanvas.height = 256;
  const cwCtx = cwCanvas.getContext('2d')!;
  cwCtx.fillStyle = '#252932';
  cwCtx.fillRect(0, 0, 256, 256);
  cwCtx.fillStyle = '#EDF1F6';
  for (let x = 18; x < 244; x += 36) {
    cwCtx.fillRect(x, 12, 20, 232);
  }
  const crosswalk = finalize(cwCanvas, 1, 1, true);

  // Race Circuit red/white apex curbing with wear
  const curbCanvas = document.createElement('canvas');
  curbCanvas.width = 256;
  curbCanvas.height = 64;
  const crx = curbCanvas.getContext('2d')!;
  for (let x = 0; x < 256; x += 32) {
    crx.fillStyle = (x / 32) % 2 === 0 ? '#DC2626' : '#F1F5F9';
    crx.fillRect(x, 0, 32, 64);
    crx.fillStyle = 'rgba(0,0,0,0.12)';
    crx.fillRect(x, 0, 3, 64);
  }
  const rumbleStrip = finalize(curbCanvas, 32, 1, true);

  // Rich organic multi-frequency terrain texture + bump + roughness
  const terrCanvas = document.createElement('canvas');
  terrCanvas.width = 512;
  terrCanvas.height = 512;
  const tctx = terrCanvas.getContext('2d')!;
  const tRand = mulberry32(404);
  tctx.fillStyle = '#DCDCDC';
  tctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 120; i++) {
    const cx = tRand() * 512;
    const cy = tRand() * 512;
    const r = 18 + tRand() * 44;
    const v = 188 + Math.floor(tRand() * 58);
    const gg = tctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    gg.addColorStop(0, `rgba(${v},${v},${v},0.35)`);
    gg.addColorStop(1, 'rgba(220,220,220,0)');
    tctx.fillStyle = gg;
    tctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  for (let i = 0; i < 36000; i++) {
    const x = tRand() * 512;
    const y = tRand() * 512;
    const v = 162 + Math.floor(tRand() * 88);
    tctx.fillStyle = `rgba(${v},${v},${v},0.48)`;
    tctx.fillRect(x, y, 3, 3);
  }
  const terrainNoise = finalize(terrCanvas, 90, 90, true);

  const tBumpCanvas = document.createElement('canvas');
  tBumpCanvas.width = 512;
  tBumpCanvas.height = 512;
  const tbCtx = tBumpCanvas.getContext('2d')!;
  tbCtx.fillStyle = '#808080';
  tbCtx.fillRect(0, 0, 512, 512);
  const tRoughCanvas = document.createElement('canvas');
  tRoughCanvas.width = 256;
  tRoughCanvas.height = 256;
  const trCtx = tRoughCanvas.getContext('2d')!;
  trCtx.fillStyle = '#E6E6E6';
  trCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 24000; i++) {
    const v = 78 + Math.floor(tRand() * 100);
    tbCtx.fillStyle = `rgb(${v},${v},${v})`;
    tbCtx.fillRect(tRand() * 512, tRand() * 512, 3, 3);
    if (i < 8000) {
      const rv = 195 + Math.floor(tRand() * 55);
      trCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      trCtx.fillRect(tRand() * 256, tRand() * 256, 3, 3);
    }
  }
  const terrainBump = finalize(tBumpCanvas, 90, 90, false);
  const terrainRoughness = finalize(tRoughCanvas, 90, 90, false);

  // Concrete paver sidewalk with crisp relief joints
  const sideCanvas = document.createElement('canvas');
  sideCanvas.width = 512;
  sideCanvas.height = 512;
  const sctx = sideCanvas.getContext('2d')!;
  const sbCanvas = document.createElement('canvas');
  sbCanvas.width = 512;
  sbCanvas.height = 512;
  const sbCtx = sbCanvas.getContext('2d')!;
  const sRand = mulberry32(505);
  sctx.fillStyle = '#B8BEC8';
  sctx.fillRect(0, 0, 512, 512);
  sbCtx.fillStyle = '#C8C8C8';
  sbCtx.fillRect(0, 0, 512, 512);
  // Individual subtle tile tone differences
  for (let y = 0; y < 512; y += 64) {
    for (let x = 0; x < 512; x += 64) {
      const shift = Math.floor((sRand() - 0.5) * 20);
      sctx.fillStyle = `rgb(${182 + shift},${188 + shift},${197 + shift})`;
      sctx.fillRect(x + 2, y + 2, 60, 60);
    }
  }
  for (let i = 0; i < 6000; i++) {
    const v = 160 + Math.floor(sRand() * 44);
    sctx.fillStyle = `rgba(${v},${v + 2},${v + 4},0.45)`;
    sctx.fillRect(sRand() * 512, sRand() * 512, 3, 3);
  }
  sctx.strokeStyle = '#7E8796';
  sctx.lineWidth = 4;
  sbCtx.strokeStyle = '#2A2A2A';
  sbCtx.lineWidth = 5;
  for (let i = 0; i <= 512; i += 64) {
    sctx.beginPath();
    sctx.moveTo(i, 0);
    sctx.lineTo(i, 512);
    sctx.moveTo(0, i);
    sctx.lineTo(512, i);
    sctx.stroke();

    sbCtx.beginPath();
    sbCtx.moveTo(i, 0);
    sbCtx.lineTo(i, 512);
    sbCtx.moveTo(0, i);
    sbCtx.lineTo(512, i);
    sbCtx.stroke();
  }
  const sidewalk = finalize(sideCanvas, 8, 8, true);
  const sidewalkBump = finalize(sbCanvas, 8, 8, false);

  // Dealership glossy marble/porcelain tile floor + roughness map
  const makeShowroomTile = (c1: string, c2: string, grout: string, seed: number) => {
    const rand = mulberry32(seed);
    const sfCanvas = document.createElement('canvas');
    sfCanvas.width = 512;
    sfCanvas.height = 512;
    const sf = sfCanvas.getContext('2d')!;
    sf.fillStyle = c1;
    sf.fillRect(0, 0, 512, 512);
    sf.fillStyle = c2;
    for (let y = 0; y < 512; y += 64) {
      for (let x = 0; x < 512; x += 64) {
        if (((x + y) / 64) % 2 === 0) sf.fillRect(x, y, 64, 64);
      }
    }
    // Delicate marble veins
    sf.strokeStyle = 'rgba(255,255,255,0.06)';
    sf.lineWidth = 1.5;
    for (let i = 0; i < 24; i++) {
      sf.beginPath();
      let vx = rand() * 512;
      let vy = rand() * 512;
      sf.moveTo(vx, vy);
      for (let s = 0; s < 5; s++) {
        vx += (rand() - 0.5) * 70;
        vy += (rand() - 0.5) * 70;
        sf.lineTo(vx, vy);
      }
      sf.stroke();
    }
    sf.strokeStyle = grout;
    sf.lineWidth = 2;
    for (let i = 0; i <= 512; i += 64) {
      sf.beginPath();
      sf.moveTo(i, 0);
      sf.lineTo(i, 512);
      sf.moveTo(0, i);
      sf.lineTo(512, i);
      sf.stroke();
    }
    return finalize(sfCanvas, 5, 4, true);
  };

  const srRoughCanvas = document.createElement('canvas');
  srRoughCanvas.width = 512;
  srRoughCanvas.height = 512;
  const srr = srRoughCanvas.getContext('2d')!;
  srr.fillStyle = '#242424'; // ultra glossy mirror tile!
  srr.fillRect(0, 0, 512, 512);
  srr.strokeStyle = '#C8C8C8'; // matte grout joints!
  srr.lineWidth = 3;
  for (let i = 0; i <= 512; i += 64) {
    srr.beginPath();
    srr.moveTo(i, 0);
    srr.lineTo(i, 512);
    srr.moveTo(0, i);
    srr.lineTo(512, i);
    srr.stroke();
  }
  const showroomRough = finalize(srRoughCanvas, 5, 4, false);
  const showroomDark = makeShowroomTile('#181E27', '#202834', 'rgba(255,255,255,0.09)', 601);
  const showroomWarm = makeShowroomTile('#27201A', '#312821', 'rgba(255,220,180,0.09)', 602);
  const showroomWhite = makeShowroomTile('#DCE3EC', '#ECEFF4', 'rgba(30,41,59,0.14)', 603);

  // Detailed parking plaza asphalt with numbered bays
  const parkCanvas = document.createElement('canvas');
  parkCanvas.width = 512;
  parkCanvas.height = 512;
  const pctx = parkCanvas.getContext('2d')!;
  paintAsphaltBase(pctx, 512, 512, 707);
  pctx.strokeStyle = '#ECEFF4';
  pctx.lineWidth = 5;
  for (let x = 28; x < 490; x += 74) {
    pctx.strokeRect(x, 14, 74, 128);
    pctx.strokeRect(x, 370, 74, 128);
  }
  pctx.fillStyle = '#EAB308';
  for (let x = 24; x < 490; x += 56) {
    pctx.fillRect(x, 252, 32, 8);
  }
  pctx.fillStyle = 'rgba(255,255,255,0.68)';
  pctx.font = 'bold 22px sans-serif';
  pctx.textAlign = 'center';
  for (let i = 0; i < 6; i++) {
    pctx.fillText(`0${i + 1}`, 65 + i * 74, 128);
    pctx.fillText(`0${i + 7}`, 65 + i * 74, 404);
  }
  const parkingLot = finalize(parkCanvas, 1, 1, true);

  // Next-gen PBR architectural building facades:
  // Albedo + Night Emissive + SEPARATE Roughness (mirror glass vs matte walls!) + Relief Bump
  const makeFacadeSet = (
    wallBase: string,
    spandrel: string,
    windowDay1: string,
    windowDay2: string,
    windowLit: string,
    style: 'glass' | 'euro' | 'modern',
    seed: number
  ) => {
    const rand = mulberry32(seed);
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;

    const e = document.createElement('canvas');
    e.width = 512;
    e.height = 512;
    const ectx = e.getContext('2d')!;
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, 512, 512);

    const r = document.createElement('canvas');
    r.width = 512;
    r.height = 512;
    const rctx = r.getContext('2d')!;
    rctx.fillStyle = style === 'glass' ? '#585858' : '#C8C8C8'; // metal/stone wall roughness
    rctx.fillRect(0, 0, 512, 512);

    const b = document.createElement('canvas');
    b.width = 512;
    b.height = 512;
    const bctx = b.getContext('2d')!;
    bctx.fillStyle = '#C6C6C6'; // raised frames & walls
    bctx.fillRect(0, 0, 512, 512);

    ctx.fillStyle = wallBase;
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 4800; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
      ctx.fillRect(rand() * 512, rand() * 512, 3, 3);
    }

    const rows = style === 'euro' ? 8 : 12;
    const rowH = Math.floor(462 / rows);
    for (let row = 0; row < rows; row++) {
      const y = row * rowH + 10;
      ctx.fillStyle = spandrel;
      ctx.fillRect(0, y - 6, 512, style === 'euro' ? 9 : 6);
      bctx.fillStyle = '#EEEEEE';
      bctx.fillRect(0, y - 6, 512, style === 'euro' ? 9 : 6);

      const cols = style === 'euro' ? 6 : 8;
      const colW = Math.floor(512 / cols);
      for (let col = 0; col < cols; col++) {
        const x = col * colW + (style === 'euro' ? 14 : 9);
        const w = colW - (style === 'euro' ? 28 : 18);
        const h = rowH - (style === 'euro' ? 20 : 11);
        const lit = rand() > 0.38;
        const hasBlind = rand() > 0.55;

        // Recessed window well in bump map + mirror glossy glass in roughness map!
        bctx.fillStyle = '#2E2E2E';
        bctx.fillRect(x, y, w, h);
        rctx.fillStyle = '#121212'; // mirror glass reflects sky & sun!
        rctx.fillRect(x, y, w, h);

        // Realistic interior depth gradient
        const wg = ctx.createLinearGradient(x, y, x, y + h);
        wg.addColorStop(0, lit ? windowDay1 : windowDay2);
        wg.addColorStop(0.55, lit ? '#334B67' : '#1E2D40');
        wg.addColorStop(1, '#101824');
        ctx.fillStyle = wg;
        ctx.fillRect(x, y, w, h);

        // Subtle interior ceiling band & Venetian blinds hint
        if (hasBlind) {
          ctx.fillStyle = 'rgba(220,232,245,0.22)';
          ctx.fillRect(x + 2, y + 2, w - 4, h * (0.25 + rand() * 0.2));
        }

        // Sharp sky reflection diagonal gleam
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + w * 0.65, y);
        ctx.lineTo(x, y + h * 0.58);
        ctx.closePath();
        ctx.fill();

        // Thin vertical window mullion
        ctx.fillStyle = spandrel;
        ctx.fillRect(x + w * 0.5 - 1, y, 2, h);
        ctx.strokeStyle = spandrel;
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, w, h);

        if (lit) {
          const eg = ectx.createLinearGradient(x, y, x, y + h);
          eg.addColorStop(0, windowLit);
          eg.addColorStop(1, 'rgba(180,120,60,0.55)');
          ectx.fillStyle = eg;
          ectx.fillRect(x + 2, y + 2, w - 4, h - 4);
          if (hasBlind) {
            ectx.fillStyle = 'rgba(0,0,0,0.45)';
            ectx.fillRect(x + 2, y + 2, w - 4, h * 0.34);
          }
        }
      }
    }

    // Ground floor glossy glass retail lobby
    ctx.fillStyle = spandrel;
    ctx.fillRect(0, 462, 512, 50);
    for (let x = 14; x < 500; x += 96) {
      ctx.fillStyle = '#182436';
      ctx.fillRect(x, 470, 74, 38);
      ctx.fillStyle = 'rgba(140,200,255,0.18)';
      ctx.fillRect(x + 2, 472, 28, 34);
      rctx.fillStyle = '#101010';
      rctx.fillRect(x, 470, 74, 38);
      bctx.fillStyle = '#202020';
      bctx.fillRect(x, 470, 74, 38);
      ectx.fillStyle = '#FFE4B0';
      ectx.fillRect(x + 4, 474, 66, 30);
    }

    return {
      map: finalize(c, 1, 1, true),
      emissive: finalize(e, 1, 1, true),
      rough: finalize(r, 1, 1, false),
      bump: finalize(b, 1, 1, false),
    };
  };

  const glassSet = makeFacadeSet('#1E2A3A', '#141D28', '#8CC8F5', '#2E4968', '#FFE7BA', 'glass', 801);
  const warmSet = makeFacadeSet('#C2AA91', '#89715A', '#9FC7E6', '#334252', '#FFD791', 'modern', 802);
  const euroSet = makeFacadeSet('#E0D4C3', '#B09D85', '#9EC1DB', '#364250', '#FFE1A3', 'euro', 803);
  const slateSet = makeFacadeSet('#465160', '#313944', '#A8D4F5', '#2B3B4D', '#D1E8FF', 'modern', 804);

  // Diagonal Woven Carbon Fiber (albedo + bump) for supercar aero parts
  const cfCanvas = document.createElement('canvas');
  cfCanvas.width = 128;
  cfCanvas.height = 128;
  const cfCtx = cfCanvas.getContext('2d')!;
  const cfbCanvas = document.createElement('canvas');
  cfbCanvas.width = 128;
  cfbCanvas.height = 128;
  const cfbCtx = cfbCanvas.getContext('2d')!;
  cfCtx.fillStyle = '#12151A';
  cfCtx.fillRect(0, 0, 128, 128);
  cfbCtx.fillStyle = '#606060';
  cfbCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      const bright = ((x + y) / 8) % 2 === 0;
      cfCtx.fillStyle = bright ? '#2B313B' : '#161A20';
      cfCtx.fillRect(x, y, 7, 4);
      cfCtx.fillStyle = bright ? '#161A20' : '#262B35';
      cfCtx.fillRect(x, y + 4, 7, 4);
      cfbCtx.fillStyle = bright ? '#D0D0D0' : '#505050';
      cfbCtx.fillRect(x, y, 7, 4);
      cfbCtx.fillStyle = bright ? '#505050' : '#B8B8B8';
      cfbCtx.fillRect(x, y + 4, 7, 4);
    }
  }
  const carbonWeave = finalize(cfCanvas, 4, 4, true);
  const carbonBump = finalize(cfbCanvas, 4, 4, false);

  // Tire tread groove pattern
  const ttCanvas = document.createElement('canvas');
  ttCanvas.width = 128;
  ttCanvas.height = 128;
  const ttCtx = ttCanvas.getContext('2d')!;
  const ttbCanvas = document.createElement('canvas');
  ttbCanvas.width = 128;
  ttbCanvas.height = 128;
  const ttbCtx = ttbCanvas.getContext('2d')!;
  ttCtx.fillStyle = '#15181C';
  ttCtx.fillRect(0, 0, 128, 128);
  ttbCtx.fillStyle = '#C8C8C8';
  ttbCtx.fillRect(0, 0, 128, 128);
  ttCtx.fillStyle = '#090B0D';
  ttbCtx.fillStyle = '#181818';
  for (let x of [28, 64, 100]) {
    ttCtx.fillRect(x - 3, 0, 6, 128);
    ttbCtx.fillRect(x - 3, 0, 6, 128);
  }
  ttCtx.strokeStyle = '#0B0D10';
  ttCtx.lineWidth = 4;
  ttbCtx.strokeStyle = '#202020';
  ttbCtx.lineWidth = 4;
  for (let y = 0; y < 128; y += 16) {
    ttCtx.beginPath();
    ttCtx.moveTo(0, y);
    ttCtx.lineTo(64, y + 10);
    ttCtx.lineTo(128, y);
    ttCtx.stroke();
    ttbCtx.beginPath();
    ttbCtx.moveTo(0, y);
    ttbCtx.lineTo(64, y + 10);
    ttbCtx.lineTo(128, y);
    ttbCtx.stroke();
  }
  const tireTread = finalize(ttCanvas, 6, 1, true);
  const tireBump = finalize(ttbCanvas, 6, 1, false);

  // Stratified Red Rock Sandstone Cliffs (for desert mesas!)
  const rkCanvas = document.createElement('canvas');
  rkCanvas.width = 256;
  rkCanvas.height = 256;
  const rkCtx = rkCanvas.getContext('2d')!;
  const rkbCanvas = document.createElement('canvas');
  rkbCanvas.width = 256;
  rkbCanvas.height = 256;
  const rkbCtx = rkbCanvas.getContext('2d')!;
  const rkRand = mulberry32(909);
  const strataPalette = ['#9E5032', '#B5633A', '#87422A', '#C97B4C', '#914B32', '#B86A42'];
  for (let y = 0; y < 256; y += 8) {
    const col = strataPalette[Math.floor(rkRand() * strataPalette.length)];
    rkCtx.fillStyle = col;
    rkCtx.fillRect(0, y, 256, 8);
    const bv = 80 + Math.floor(rkRand() * 110);
    rkbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    rkbCtx.fillRect(0, y, 256, 8);
  }
  for (let i = 0; i < 6500; i++) {
    const shade = rkRand() > 0.5 ? 'rgba(255,220,180,0.08)' : 'rgba(30,15,8,0.12)';
    rkCtx.fillStyle = shade;
    rkCtx.fillRect(rkRand() * 256, rkRand() * 256, 6, 2);
  }
  const rockStrata = finalize(rkCanvas, 2, 1, true);
  const rockStrataBump = finalize(rkbCanvas, 2, 1, false);

  // Coastal Boardwalk weathered timber planks
  const wdCanvas = document.createElement('canvas');
  wdCanvas.width = 256;
  wdCanvas.height = 256;
  const wdCtx = wdCanvas.getContext('2d')!;
  const wdbCanvas = document.createElement('canvas');
  wdbCanvas.width = 256;
  wdbCanvas.height = 256;
  const wdbCtx = wdbCanvas.getContext('2d')!;
  const wRand = mulberry32(1010);
  for (let x = 0; x < 256; x += 16) {
    const shift = Math.floor((wRand() - 0.5) * 26);
    wdCtx.fillStyle = `rgb(${124 + shift},${90 + shift},${60 + shift})`;
    wdCtx.fillRect(x, 0, 15, 256);
    wdCtx.fillStyle = '#3B281A';
    wdCtx.fillRect(x + 15, 0, 1, 256);
    wdbCtx.fillStyle = `rgb(${180 + shift},${180 + shift},${180 + shift})`;
    wdbCtx.fillRect(x, 0, 14, 256);
    wdbCtx.fillStyle = '#202020';
    wdbCtx.fillRect(x + 14, 0, 2, 256);
  }
  const woodDeck = finalize(wdCanvas, 18, 2, true);
  const woodDeckBump = finalize(wdbCanvas, 18, 2, false);

  // Dynamic Signage CanvasTexture helpers
  const makeSign = (title: string, subtitle: string, accentHex: string, bgHex = '#111827') => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 140;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 140);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 512, 12);
    ctx.fillRect(0, 128, 512, 12);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title.toUpperCase(), 256, 58);

    ctx.fillStyle = accentHex;
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(subtitle.toUpperCase(), 256, 102);

    const tex = finalize(c, 1, 1, true);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  };

  const makeRoadGantry = (leftText: string, centerText: string, rightText: string) => {
    const c = document.createElement('canvas');
    c.width = 768;
    c.height = 192;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0F5C3E';
    ctx.fillRect(0, 0, 768, 192);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 748, 172);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(leftText, 136, 78);
    ctx.fillText(centerText, 384, 78);
    ctx.fillText(rightText, 632, 78);

    ctx.fillStyle = '#FCD34D';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText('←', 136, 136);
    ctx.fillText('↑', 384, 136);
    ctx.fillText('→', 632, 136);

    const tex = finalize(c, 1, 1, true);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  };

  const makeCarPlacard = (name: string, category: string, priceText: string, accentHex: string) => {
    const c = document.createElement('canvas');
    c.width = 384;
    c.height = 180;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0F1520';
    ctx.fillRect(0, 0, 384, 180);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 372, 168);

    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(category.toUpperCase(), 192, 42);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 38px sans-serif';
    ctx.fillText(name, 192, 92);

    ctx.fillStyle = '#34D399';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(priceText, 192, 142);

    const tex = finalize(c, 1, 1, true);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  };

  // Soft warm streetlamp ground light pool for sunset & night realism
  const lpCanvas = document.createElement('canvas');
  lpCanvas.width = 128;
  lpCanvas.height = 128;
  const lpCtx = lpCanvas.getContext('2d')!;
  const lpGrad = lpCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  lpGrad.addColorStop(0, 'rgba(255,214,138,0.85)');
  lpGrad.addColorStop(0.45, 'rgba(255,190,100,0.32)');
  lpGrad.addColorStop(1, 'rgba(255,170,70,0)');
  lpCtx.fillStyle = lpGrad;
  lpCtx.fillRect(0, 0, 128, 128);
  const lampPool = finalize(lpCanvas, 1, 1, true);
  lampPool.wrapS = THREE.ClampToEdgeWrapping;
  lampPool.wrapT = THREE.ClampToEdgeWrapping;

  // Soft radial contact shadow directly under cars
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 256;
  shCanvas.height = 256;
  const shCtx = shCanvas.getContext('2d')!;
  const shGrad = shCtx.createRadialGradient(128, 128, 22, 128, 128, 122);
  shGrad.addColorStop(0, 'rgba(0,0,0,0.86)');
  shGrad.addColorStop(0.55, 'rgba(0,0,0,0.48)');
  shGrad.addColorStop(0.82, 'rgba(0,0,0,0.12)');
  shGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 256, 256);
  const carShadow = finalize(shCanvas, 1, 1, true);
  carShadow.wrapS = THREE.ClampToEdgeWrapping;
  carShadow.wrapT = THREE.ClampToEdgeWrapping;

  // Radial neon underglow
  const ugCanvas = document.createElement('canvas');
  ugCanvas.width = 256;
  ugCanvas.height = 256;
  const ugCtx = ugCanvas.getContext('2d')!;
  const ugGrad = ugCtx.createRadialGradient(128, 128, 14, 128, 128, 122);
  ugGrad.addColorStop(0, 'rgba(255,255,255,0.95)');
  ugGrad.addColorStop(0.5, 'rgba(255,255,255,0.48)');
  ugGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ugCtx.fillStyle = ugGrad;
  ugCtx.fillRect(0, 0, 256, 256);
  const underglow = finalize(ugCanvas, 1, 1, true);
  underglow.wrapS = THREE.ClampToEdgeWrapping;
  underglow.wrapT = THREE.ClampToEdgeWrapping;

  // Soft tire skid mark
  const skCanvas = document.createElement('canvas');
  skCanvas.width = 64;
  skCanvas.height = 64;
  const skCtx = skCanvas.getContext('2d')!;
  const skGrad = skCtx.createLinearGradient(0, 0, 64, 0);
  skGrad.addColorStop(0, 'rgba(10,10,12,0)');
  skGrad.addColorStop(0.25, 'rgba(10,10,12,0.68)');
  skGrad.addColorStop(0.75, 'rgba(10,10,12,0.68)');
  skGrad.addColorStop(1, 'rgba(10,10,12,0)');
  skCtx.fillStyle = skGrad;
  skCtx.fillRect(0, 0, 64, 64);
  const skidMark = finalize(skCanvas, 1, 1, true);
  skidMark.wrapS = THREE.ClampToEdgeWrapping;
  skidMark.wrapT = THREE.ClampToEdgeWrapping;

  return {
    asphaltV,
    asphaltH,
    highwayV,
    highwayH,
    asphaltNormal,
    asphaltBump,
    asphaltRoughness,
    crosswalk,
    rumbleStrip,
    terrainNoise,
    terrainBump,
    terrainRoughness,
    parkingLot,
    sidewalk,
    sidewalkBump,
    showroomDark,
    showroomWarm,
    showroomWhite,
    showroomRough,
    buildingGlass: glassSet.map,
    buildingGlassEmissive: glassSet.emissive,
    buildingGlassRough: glassSet.rough,
    buildingGlassBump: glassSet.bump,
    buildingWarm: warmSet.map,
    buildingWarmEmissive: warmSet.emissive,
    buildingWarmRough: warmSet.rough,
    buildingWarmBump: warmSet.bump,
    buildingEuro: euroSet.map,
    buildingEuroEmissive: euroSet.emissive,
    buildingEuroRough: euroSet.rough,
    buildingEuroBump: euroSet.bump,
    buildingSlate: slateSet.map,
    buildingSlateEmissive: slateSet.emissive,
    buildingSlateRough: slateSet.rough,
    buildingSlateBump: slateSet.bump,
    carbonWeave,
    carbonBump,
    tireTread,
    tireBump,
    rockStrata,
    rockStrataBump,
    woodDeck,
    woodDeckBump,
    lampPool,
    carShadow,
    underglow,
    skidMark,
    makeSign,
    makeRoadGantry,
    makeCarPlacard,
    dispose: () => textures.forEach((t) => t.dispose()),
  };
}
