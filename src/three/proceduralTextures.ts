import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  metalnessMap?: THREE.CanvasTexture;
  dispose: () => void;
}

// Deterministic hash noise for repeatable procedural PBR textures (zero flicker, zero 404)
function hash2D(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function tileableValueNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const wrap = (val: number) => ((val % freq) + freq) % freq;
  const a = hash2D(wrap(ix), wrap(iy), seed);
  const b = hash2D(wrap(ix + 1), wrap(iy), seed);
  const c = hash2D(wrap(ix), wrap(iy + 1), seed);
  const d = hash2D(wrap(ix + 1), wrap(iy + 1), seed);

  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function heightToNormalCanvas(heightField: Float32Array, size: number, strength: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heightField[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // 3x3 Sobel filter for crisp tangent-space normal maps
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;

      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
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

/**
 * Generates procedural brushed anodized titanium / nanotech armor PBR maps
 * (albedo, roughness, normal, metalness) with micro-panel seams.
 */
export function createBrushedMetalPbr(maxAnisotropy: number, repeat = 2): PbrTextureSet {
  const size = 256;
  const height = new Float32Array(size * size);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = size;
  metalCanvas.height = size;
  const mCtx = metalCanvas.getContext('2d')!;
  const mImg = mCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    // Fine horizontal brushed grain
    const streak = hash2D(0, y * 1.7, 11) * 0.14 + Math.sin(v * Math.PI * 64) * 0.03;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = tileableValueNoise(u, v, 6, 3) * 0.18;
      const brush = tileableValueNoise(u * 0.25, v * 1.0, 24, 9) * 0.12 + streak;

      // Subtle beveled armor panel seams
      const seamX = Math.min(u, 1 - u, Math.abs(u - 0.5));
      const seamY = Math.min(v, 1 - v, Math.abs(v - 0.5));
      const inSeam = seamX < 0.014 || seamY < 0.014 ? 1 : 0;
      const bevel = seamX < 0.026 || seamY < 0.026 ? 0.65 : 1.0;

      const h = inSeam ? 0.12 : (0.55 + macro + brush * 0.4) * bevel;
      height[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const base = inSeam ? 78 : Math.round(170 + macro * 65 + brush * 52);
      aImg.data[idx] = Math.min(255, base);
      aImg.data[idx + 1] = Math.min(255, Math.round(base * 1.02));
      aImg.data[idx + 2] = Math.min(255, Math.round(base * 1.08));
      aImg.data[idx + 3] = 255;

      // Smooth brushed metal (low roughness 0.18–0.34), matte seams (0.72)
      const rVal = inSeam ? 186 : Math.round(48 + macro * 54 + (1 - bevel) * 45 + Math.abs(streak) * 110);
      rImg.data[idx] = rVal;
      rImg.data[idx + 1] = rVal;
      rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;

      // High metalness on panels, dielectric inside seams
      const mVal = inSeam ? 95 : 238;
      mImg.data[idx] = mVal;
      mImg.data[idx + 1] = mVal;
      mImg.data[idx + 2] = mVal;
      mImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  mCtx.putImageData(mImg, 0, 0);
  const normalCanvas = heightToNormalCanvas(height, size, 2.6);

  const map = configureTexture(albedoCanvas, true, maxAnisotropy, repeat, repeat);
  const roughnessMap = configureTexture(roughCanvas, false, maxAnisotropy, repeat, repeat);
  const normalMap = configureTexture(normalCanvas, false, maxAnisotropy, repeat, repeat);
  const metalnessMap = configureTexture(metalCanvas, false, maxAnisotropy, repeat, repeat);

  return {
    map,
    roughnessMap,
    normalMap,
    metalnessMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      normalMap.dispose();
      metalnessMap.dispose();
    },
  };
}

/**
 * Generates procedural etched obsidian hexagonal tile floor PBR maps
 * designed to layer smoothly over a real-time planar reflector.
 */
export function createHexFloorPbr(maxAnisotropy: number, repeat = 10): PbrTextureSet {
  const size = 256;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hCtx = heightCanvas.getContext('2d')!;

  // Base glossy dark tiles
  aCtx.fillStyle = '#18224a';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#262626';
  rCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#d4d4d4';
  hCtx.fillRect(0, 0, size, size);

  // Subtle surface patina variation per pixel
  for (let i = 0; i < 650; i++) {
    const px = hash2D(i, 1, 21) * size;
    const py = hash2D(i, 2, 22) * size;
    const rad = 4 + hash2D(i, 3, 23) * 14;
    const grd = rCtx.createRadialGradient(px, py, 0, px, py, rad);
    grd.addColorStop(0, i % 2 === 0 ? 'rgba(92,92,92,0.12)' : 'rgba(18,18,18,0.14)');
    grd.addColorStop(1, 'rgba(38,38,38,0)');
    rCtx.fillStyle = grd;
    rCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }

  // Tileable crisp hex lattice + subtle micro circuit ticks
  const drawHex = (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) => {
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };

  const hexR = 32;
  const dx = hexR * 1.5;
  const dy = hexR * Math.sqrt(3);

  for (let row = -1; row <= Math.ceil(size / dy) + 1; row++) {
    for (let col = -1; col <= Math.ceil(size / dx) + 1; col++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);

      // Grout seams are rougher & recessed
      aCtx.strokeStyle = 'rgba(92, 225, 230, 0.24)';
      aCtx.lineWidth = 2.0;
      drawHex(aCtx, cx, cy, hexR - 1.5);
      aCtx.stroke();

      aCtx.strokeStyle = 'rgba(5, 10, 30, 0.85)';
      aCtx.lineWidth = 3.2;
      drawHex(aCtx, cx, cy, hexR);
      aCtx.stroke();

      rCtx.strokeStyle = '#bcbcbc';
      rCtx.lineWidth = 4.2;
      drawHex(rCtx, cx, cy, hexR);
      rCtx.stroke();

      hCtx.strokeStyle = '#242424';
      hCtx.lineWidth = 4.4;
      drawHex(hCtx, cx, cy, hexR);
      hCtx.stroke();

      // Occasional glowing junction dots
      if ((Math.abs(row) + Math.abs(col)) % 2 === 0) {
        aCtx.fillStyle = 'rgba(245, 185, 66, 0.36)';
        aCtx.beginPath();
        aCtx.arc(cx, cy, 2.2, 0, Math.PI * 2);
        aCtx.fill();
      }
    }
  }

  const hData = hCtx.getImageData(0, 0, size, size).data;
  const heightField = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    heightField[i] = hData[i * 4] / 255;
  }
  const normalCanvas = heightToNormalCanvas(heightField, size, 3.2);

  const map = configureTexture(albedoCanvas, true, maxAnisotropy, repeat, repeat);
  const roughnessMap = configureTexture(roughCanvas, false, maxAnisotropy, repeat, repeat);
  const normalMap = configureTexture(normalCanvas, false, maxAnisotropy, repeat, repeat);

  return {
    map,
    roughnessMap,
    normalMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      normalMap.dispose();
    },
  };
}

/**
 * Generates an HDR-ready radial arc-reactor emission texture.
 */
export function createArcReactorEmissiveMap(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  const radial = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.48);
  radial.addColorStop(0, '#ffffff');
  radial.addColorStop(0.28, '#5ce1e6');
  radial.addColorStop(0.68, '#1a3f68');
  radial.addColorStop(1, '#000000');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.38, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#f5b942';
  ctx.lineWidth = 5;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * size * 0.24, cy + Math.sin(a) * size * 0.24);
    ctx.lineTo(cx + Math.cos(a) * size * 0.44, cy + Math.sin(a) * size * 0.44);
    ctx.stroke();
  }

  return configureTexture(canvas, true, maxAnisotropy, 1, 1);
}

/**
 * Generates a soft circular bokeh sprite for volumetric dust motes.
 */
export function createDustSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(215,248,255,0.7)');
  g.addColorStop(0.65, 'rgba(92,225,230,0.18)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export type MandalaVariant = 'outer' | 'middle' | 'inner' | 'floor';

function drawArcaneGlyph(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  seed: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(seed * 0.785398); // deterministic orientation along circle tangent
  const s = size * 0.45;
  ctx.beginPath();
  // Original angular geometric rune strokes (inspired by sacred geometry & arcane sigils)
  const pattern = seed % 6;
  if (pattern === 0) {
    ctx.moveTo(-s * 0.6, -s);
    ctx.lineTo(s * 0.6, -s);
    ctx.moveTo(0, -s);
    ctx.lineTo(0, s);
    ctx.moveTo(-s * 0.5, s * 0.2);
    ctx.lineTo(s * 0.6, -s * 0.5);
  } else if (pattern === 1) {
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.65, 0);
    ctx.lineTo(0, s);
    ctx.lineTo(-s * 0.65, 0);
    ctx.closePath();
    ctx.moveTo(-s * 0.35, -s * 0.2);
    ctx.lineTo(s * 0.35, s * 0.2);
  } else if (pattern === 2) {
    ctx.moveTo(-s * 0.55, -s);
    ctx.lineTo(-s * 0.55, s);
    ctx.moveTo(-s * 0.55, -s * 0.7);
    ctx.lineTo(s * 0.55, -s * 0.15);
    ctx.lineTo(-s * 0.55, s * 0.45);
    ctx.moveTo(s * 0.1, s * 0.1);
    ctx.lineTo(s * 0.6, s * 0.9);
  } else if (pattern === 3) {
    ctx.moveTo(-s * 0.6, s);
    ctx.lineTo(0, -s);
    ctx.lineTo(s * 0.6, s);
    ctx.moveTo(-s * 0.7, 0);
    ctx.lineTo(s * 0.7, 0);
    ctx.moveTo(0, -s * 0.3);
    ctx.lineTo(0, s * 0.8);
  } else if (pattern === 4) {
    ctx.moveTo(-s * 0.5, -s);
    ctx.lineTo(s * 0.5, -s);
    ctx.lineTo(-s * 0.5, 0);
    ctx.lineTo(s * 0.5, s);
    ctx.lineTo(-s * 0.5, s);
  } else {
    ctx.arc(0, -s * 0.2, s * 0.42, 0, Math.PI * 2);
    ctx.moveTo(0, -s * 0.95);
    ctx.lineTo(0, s * 0.95);
    ctx.moveTo(-s * 0.6, s * 0.6);
    ctx.lineTo(s * 0.6, s * 0.6);
  }
  ctx.stroke();
  ctx.restore();
}

function drawPolygonPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  sides: number,
  rotation: number
) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rotation + (i / sides) * Math.PI * 2;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/**
 * Generates crisp high-resolution procedural Eldritch Mandala / sacred geometry
 * spell circle textures (pure alpha-masked white/gold luminance so material color
 * and HDR intensity can tint dynamically per theme).
 */
export function createEldritchMandalaTexture(
  variant: MandalaVariant,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.47;

  ctx.clearRect(0, 0, size, size);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const strokeGlow = (width: number, alpha: number, draw: () => void) => {
    ctx.save();
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.35})`;
    ctx.lineWidth = width * 2.9;
    ctx.beginPath();
    draw();
    ctx.stroke();

    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = width;
    ctx.beginPath();
    draw();
    ctx.stroke();
    ctx.restore();
  };

  if (variant === 'outer') {
    // Double outer bezel circles
    strokeGlow(4.5, 0.96, () => ctx.arc(cx, cy, R * 0.98, 0, Math.PI * 2));
    strokeGlow(2.2, 0.72, () => ctx.arc(cx, cy, R * 0.94, 0, Math.PI * 2));
    strokeGlow(3.2, 0.9, () => ctx.arc(cx, cy, R * 0.80, 0, Math.PI * 2));
    strokeGlow(1.8, 0.6, () => ctx.arc(cx, cy, R * 0.77, 0, Math.PI * 2));

    // 72 precision degree ticks
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const major = i % 6 === 0;
      const r0 = R * (major ? 0.915 : 0.935);
      const r1 = R * (major ? 0.985 : 0.968);
      strokeGlow(major ? 2.6 : 1.2, major ? 0.92 : 0.45, () => {
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      });
    }

    // 24 procedural arcane glyph runes evenly spaced inside the outer band
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = 3.0;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const gx = cx + Math.cos(a) * R * 0.87;
      const gy = cy + Math.sin(a) * R * 0.87;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(a + Math.PI / 2);
      drawArcaneGlyph(ctx, 0, 0, R * 0.09, i);
      ctx.restore();
    }

    // 12 outer cardinal seal medallions
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const mx = cx + Math.cos(a) * R * 0.80;
      const my = cy + Math.sin(a) * R * 0.80;
      strokeGlow(2.0, 0.85, () => ctx.arc(mx, my, R * 0.032, 0, Math.PI * 2));
    }

    // Subtle segmented energy arcs
    ctx.setLineDash([28, 18]);
    strokeGlow(2.2, 0.65, () => ctx.arc(cx, cy, R * 0.72, 0, Math.PI * 2));
    ctx.setLineDash([]);
  } else if (variant === 'middle') {
    // Classic Sanctum interlocking twin squares (octagram) + sacred geometry
    strokeGlow(4.0, 0.95, () => ctx.arc(cx, cy, R * 0.95, 0, Math.PI * 2));
    strokeGlow(2.0, 0.65, () => ctx.arc(cx, cy, R * 0.90, 0, Math.PI * 2));

    // Twin rotated squares forming an 8-pointed arcane star
    for (const rot of [0, Math.PI / 4]) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.lineWidth = 9.0;
      drawPolygonPath(ctx, cx, cy, R * 0.89, 4, rot);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.lineWidth = 3.6;
      drawPolygonPath(ctx, cx, cy, R * 0.89, 4, rot);
      ctx.stroke();
      ctx.restore();
    }

    // Inscribed circle inside the octagram
    strokeGlow(3.0, 0.88, () => ctx.arc(cx, cy, R * 0.63, 0, Math.PI * 2));

    // Interlocking 6-pointed hexagram
    for (const rot of [Math.PI / 6, Math.PI / 2]) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 7.0;
      drawPolygonPath(ctx, cx, cy, R * 0.63, 3, rot);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = 2.6;
      drawPolygonPath(ctx, cx, cy, R * 0.63, 3, rot);
      ctx.stroke();
      ctx.restore();
    }

    // 8 diamond accent nodes on octagram vertices
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const vx = cx + Math.cos(a) * R * 0.89;
      const vy = cy + Math.sin(a) * R * 0.89;
      strokeGlow(2.0, 0.95, () => ctx.arc(vx, vy, R * 0.04, 0, Math.PI * 2));
      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.beginPath();
      ctx.arc(vx, vy, R * 0.015, 0, Math.PI * 2);
      ctx.fill();
    }

    // Connecting radial alignment struts
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      strokeGlow(1.4, 0.55, () => {
        ctx.moveTo(cx + Math.cos(a) * R * 0.63, cy + Math.sin(a) * R * 0.63);
        ctx.lineTo(cx + Math.cos(a) * R * 0.95, cy + Math.sin(a) * R * 0.95);
      });
    }
  } else if (variant === 'inner') {
    // Inner focal spell seal with crisp concentric rune band
    strokeGlow(4.2, 0.95, () => ctx.arc(cx, cy, R * 0.92, 0, Math.PI * 2));
    strokeGlow(2.2, 0.72, () => ctx.arc(cx, cy, R * 0.74, 0, Math.PI * 2));
    strokeGlow(2.8, 0.85, () => ctx.arc(cx, cy, R * 0.42, 0, Math.PI * 2));

    // Sacred curved vesica/eyelid window arcs (classic Sanctum window motif)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const x1 = cx + Math.cos(a) * R * 0.92;
      const y1 = cy + Math.sin(a) * R * 0.92;
      const x2 = cx + Math.cos(a + Math.PI / 2) * R * 0.92;
      const y2 = cy + Math.sin(a + Math.PI / 2) * R * 0.92;
      strokeGlow(2.2, 0.8, () => {
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo(cx, cy, x2, y2);
      });
    }

    // 16 mini runes between R*0.74 and R*0.92
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 2.6;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * R * 0.83, cy + Math.sin(a) * R * 0.83);
      ctx.rotate(a + Math.PI / 2);
      drawArcaneGlyph(ctx, 0, 0, R * 0.082, i + 3);
      ctx.restore();
    }

    // Subtle soft central glow
    const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.44);
    cg.addColorStop(0, 'rgba(255, 255, 255, 0.6)');
    cg.addColorStop(0.55, 'rgba(255, 255, 255, 0.14)');
    cg.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.44, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Large Sanctum floor seal reflected cleanly off obsidian mirror
    strokeGlow(4.0, 0.92, () => ctx.arc(cx, cy, R * 0.98, 0, Math.PI * 2));
    strokeGlow(2.0, 0.62, () => ctx.arc(cx, cy, R * 0.94, 0, Math.PI * 2));
    strokeGlow(2.8, 0.78, () => ctx.arc(cx, cy, R * 0.76, 0, Math.PI * 2));
    strokeGlow(2.0, 0.56, () => ctx.arc(cx, cy, R * 0.54, 0, Math.PI * 2));
    strokeGlow(2.6, 0.74, () => ctx.arc(cx, cy, R * 0.32, 0, Math.PI * 2));

    // 12 radial sanctum spokes
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      strokeGlow(1.6, 0.55, () => {
        ctx.moveTo(cx + Math.cos(a) * R * 0.32, cy + Math.sin(a) * R * 0.32);
        ctx.lineTo(cx + Math.cos(a) * R * 0.98, cy + Math.sin(a) * R * 0.98);
      });
    }

    // Dual rotated hexagons
    for (const rot of [0, Math.PI / 6]) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.lineWidth = 2.6;
      drawPolygonPath(ctx, cx, cy, R * 0.76, 6, rot);
      ctx.stroke();
      ctx.restore();
    }

    // Twin rotated squares inside middle ring
    for (const rot of [0, Math.PI / 4]) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 2.2;
      drawPolygonPath(ctx, cx, cy, R * 0.54, 4, rot);
      ctx.stroke();
      ctx.restore();
    }

    // 32 floor rune inscriptions
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * R * 0.85, cy + Math.sin(a) * R * 0.85);
      ctx.rotate(a + Math.PI / 2);
      drawArcaneGlyph(ctx, 0, 0, R * 0.068, i);
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}
