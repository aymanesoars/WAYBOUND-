import * as THREE from 'three';

export interface ProceduralTextureSet {
  terrainBump: THREE.CanvasTexture;
  terrainDetail: THREE.CanvasTexture;
  stoneMap: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  particleGlow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  anisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Seeded pseudo-random helper for repeatable procedural textures. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Terrain micro-relief bump (fine grass & earth grain)
  const [tbCanvas, tbCtx] = makeCanvas(512);
  const randT = mulberry32(1042);
  tbCtx.fillStyle = '#808080';
  tbCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 12000; i++) {
    const x = randT() * 512;
    const y = randT() * 512;
    const r = 1 + randT() * 2.2;
    const v = Math.floor(108 + randT() * 56);
    tbCtx.fillStyle = `rgb(${v},${v},${v})`;
    tbCtx.fillRect(x, y, r, r);
  }
  const terrainBump = finalizeTexture(tbCanvas, 18, 18, false, aniso);

  // 2. Terrain subtle painterly albedo grain (multiplied lightly over vertex colors)
  const [tdCanvas, tdCtx] = makeCanvas(512);
  tdCtx.fillStyle = '#f3f2eb';
  tdCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9500; i++) {
    const x = randT() * 512;
    const y = randT() * 512;
    const w = 1.5 + randT() * 3.5;
    const h = 1.5 + randT() * 3.0;
    const tint = randT() > 0.5 ? 'rgba(255,253,238,0.12)' : 'rgba(54,68,42,0.11)';
    tdCtx.fillStyle = tint;
    tdCtx.fillRect(x, y, w, h);
  }
  const terrainDetail = finalizeTexture(tdCanvas, 18, 18, true, aniso);

  // 3. Weathered carved stone masonry albedo & bump
  const [smCanvas, smCtx] = makeCanvas(256);
  const [sbCanvas, sbCtx] = makeCanvas(256);
  const randS = mulberry32(2099);
  smCtx.fillStyle = '#a3a095';
  smCtx.fillRect(0, 0, 256, 256);
  sbCtx.fillStyle = '#686868';
  sbCtx.fillRect(0, 0, 256, 256);
  const rows = 4;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 2 + (r % 2);
    const colW = 256 / cols;
    const offset = r % 2 === 1 ? colW * 0.35 : 0;
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const base = Math.floor(158 + (randS() - 0.5) * 28);
      smCtx.fillStyle = `rgb(${base + 6},${base + 2},${base - 6})`;
      smCtx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);
      const bv = Math.floor(175 + (randS() - 0.5) * 35);
      sbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      sbCtx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);
    }
  }
  for (let i = 0; i < 1600; i++) {
    const x = randS() * 256;
    const y = randS() * 256;
    const s = 1 + randS() * 2.5;
    smCtx.fillStyle = randS() > 0.65 ? 'rgba(92,118,74,0.14)' : 'rgba(60,55,48,0.09)';
    smCtx.fillRect(x, y, s, s);
    const g = Math.floor(110 + randS() * 80);
    sbCtx.fillStyle = `rgba(${g},${g},${g},0.3)`;
    sbCtx.fillRect(x, y, s, s);
  }
  const stoneMap = finalizeTexture(smCanvas, 1, 1, true, aniso);
  const stoneBump = finalizeTexture(sbCanvas, 1, 1, false, aniso);

  // 4. Warm aged oak wood grain albedo & bump
  const [wmCanvas, wmCtx] = makeCanvas(256);
  const [wbCanvas, wbCtx] = makeCanvas(256);
  const randW = mulberry32(3141);
  wmCtx.fillStyle = '#8b6543';
  wmCtx.fillRect(0, 0, 256, 256);
  wbCtx.fillStyle = '#808080';
  wbCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const shade = Math.floor((randW() - 0.5) * 28);
    wmCtx.fillStyle = `rgb(${139 + shade},${101 + Math.floor(shade * 0.75)},${67 + Math.floor(shade * 0.5)})`;
    wmCtx.fillRect(0, y, 256, 2);
    const b = 128 + shade * 2;
    wbCtx.fillStyle = `rgb(${b},${b},${b})`;
    wbCtx.fillRect(0, y, 256, 2);
  }
  for (let p = 0; p < 4; p++) {
    const py = p * 64;
    wmCtx.fillStyle = 'rgba(42,27,16,0.55)';
    wmCtx.fillRect(0, py, 256, 3);
    wbCtx.fillStyle = '#242424';
    wbCtx.fillRect(0, py, 256, 3);
  }
  const woodMap = finalizeTexture(wmCanvas, 1, 1, true, aniso);
  const woodBump = finalizeTexture(wbCanvas, 1, 1, false, aniso);

  // 5. Soft radial contact shadow
  const [csCanvas, csCtx] = makeCanvas(128);
  const csGrad = csCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  csGrad.addColorStop(0, 'rgba(10, 18, 12, 0.58)');
  csGrad.addColorStop(0.55, 'rgba(10, 18, 12, 0.24)');
  csGrad.addColorStop(1, 'rgba(10, 18, 12, 0.0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(csCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 6. Soft radial glow sprite for motes / Wayshard sparkles
  const [pgCanvas, pgCtx] = makeCanvas(64);
  const pgGrad = pgCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  pgGrad.addColorStop(0, 'rgba(255, 252, 232, 1)');
  pgGrad.addColorStop(0.38, 'rgba(255, 224, 148, 0.72)');
  pgGrad.addColorStop(1, 'rgba(255, 210, 110, 0)');
  pgCtx.fillStyle = pgGrad;
  pgCtx.fillRect(0, 0, 64, 64);
  const particleGlow = new THREE.CanvasTexture(pgCanvas);
  particleGlow.colorSpace = THREE.SRGBColorSpace;

  return {
    terrainBump,
    terrainDetail,
    stoneMap,
    stoneBump,
    woodMap,
    woodBump,
    contactShadow,
    particleGlow,
    dispose: () => {
      terrainBump.dispose();
      terrainDetail.dispose();
      stoneMap.dispose();
      stoneBump.dispose();
      woodMap.dispose();
      woodBump.dispose();
      contactShadow.dispose();
      particleGlow.dispose();
    },
  };
}
