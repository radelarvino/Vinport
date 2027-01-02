import { useEffect, useRef } from 'react';
import { ThemeMode } from '../data/types';

interface AmbientFieldCanvasProps {
  theme: ThemeMode;
  motionPaused: boolean;
}

type Rgb = [number, number, number];

interface LibraStar {
  id: string;
  x: number;
  y: number;
  mag: number;
  tint: 'cyan' | 'gold' | 'ice' | 'rose';
  reticle?: boolean;
  binary?: boolean;
  secondary?: boolean;
}

interface OrbitPlanet {
  radiusFactor: number; // fraction of viewport min/max span relative to astrolabe R
  eccentricity: number; // ellipse vertical compression (0.28..0.46)
  tilt: number;         // orbital plane inclination in radians
  speed: number;        // rad/s (Keplerian: inner faster, outer slower)
  phase: number;
  size: number;
  tint: 'cyan' | 'gold' | 'ice' | 'rose';
  ringed?: boolean;
  moon?: { orbitR: number; speed: number; size: number };
  tailLen: number;
}

// Astronomically faithful Libra ("The Scales") constellation geometry
const LIBRA_STARS: LibraStar[] = [
  { id: 'beta', x: 0.0, y: -0.53, mag: 1.28, tint: 'cyan', reticle: true },
  { id: 'alpha', x: -0.45, y: -0.04, mag: 1.2, tint: 'gold', reticle: true, binary: true },
  { id: 'gamma', x: 0.43, y: -0.07, mag: 1.1, tint: 'ice', reticle: true },
  { id: 'iota', x: 0.14, y: 0.24, mag: 0.84, tint: 'cyan' },
  { id: 'sigma', x: -0.32, y: 0.54, mag: 1.06, tint: 'rose', reticle: true },
  { id: 'upsilon', x: 0.29, y: 0.47, mag: 0.88, tint: 'gold' },
  { id: 'tau', x: 0.41, y: 0.63, mag: 0.72, tint: 'ice' },
  { id: 'delta', x: -0.22, y: -0.34, mag: 0.56, tint: 'ice', secondary: true },
  { id: 'theta', x: 0.28, y: 0.14, mag: 0.56, tint: 'gold', secondary: true },
  { id: 'lambda', x: 0.18, y: -0.33, mag: 0.54, tint: 'cyan', secondary: true },
];

const STAR_IDX = new Map(LIBRA_STARS.map((s, i) => [s.id, i]));

const LIBRA_EDGES: { from: string; to: string; kind: 'primary' | 'mesh' | 'strut' }[] = [
  { from: 'alpha', to: 'beta', kind: 'primary' },
  { from: 'beta', to: 'gamma', kind: 'primary' },
  { from: 'alpha', to: 'gamma', kind: 'primary' },
  { from: 'alpha', to: 'sigma', kind: 'primary' },
  { from: 'gamma', to: 'iota', kind: 'primary' },
  { from: 'iota', to: 'upsilon', kind: 'primary' },
  { from: 'upsilon', to: 'tau', kind: 'primary' },
  { from: 'alpha', to: 'iota', kind: 'mesh' },
  { from: 'sigma', to: 'upsilon', kind: 'mesh' },
  { from: 'beta', to: 'iota', kind: 'mesh' },
  { from: 'delta', to: 'alpha', kind: 'strut' },
  { from: 'delta', to: 'beta', kind: 'strut' },
  { from: 'lambda', to: 'beta', kind: 'strut' },
  { from: 'lambda', to: 'gamma', kind: 'strut' },
  { from: 'theta', to: 'gamma', kind: 'strut' },
  { from: 'theta', to: 'upsilon', kind: 'strut' },
];

const PULSE_PATHS: { from: string; to: string; speed: number; offset: number }[] = [
  { from: 'alpha', to: 'beta', speed: 0.27, offset: 0.0 },
  { from: 'beta', to: 'gamma', speed: 0.24, offset: 0.33 },
  { from: 'gamma', to: 'iota', speed: 0.31, offset: 0.62 },
  { from: 'iota', to: 'upsilon', speed: 0.29, offset: 0.14 },
  { from: 'upsilon', to: 'tau', speed: 0.34, offset: 0.48 },
  { from: 'alpha', to: 'sigma', speed: 0.22, offset: 0.21 },
  { from: 'alpha', to: 'gamma', speed: 0.19, offset: 0.72 },
  { from: 'gamma', to: 'alpha', speed: 0.21, offset: 0.18 },
];

// 6 autonomous planets orbiting the central Mark LXXXV Libra core (Keplerian speeds)
const ORBIT_PLANETS: OrbitPlanet[] = [
  { radiusFactor: 1.08, eccentricity: 0.34, tilt: 0.18, speed: 0.42, phase: 0.4, size: 3.1, tint: 'ice', tailLen: 0.55 },
  { radiusFactor: 1.28, eccentricity: 0.38, tilt: -0.22, speed: 0.29, phase: 2.1, size: 4.3, tint: 'gold', tailLen: 0.5 },
  { radiusFactor: 1.52, eccentricity: 0.36, tilt: 0.12, speed: 0.21, phase: 4.0, size: 5.0, tint: 'cyan', moon: { orbitR: 13, speed: 1.65, size: 1.65 }, tailLen: 0.46 },
  { radiusFactor: 1.78, eccentricity: 0.41, tilt: -0.15, speed: 0.15, phase: 1.2, size: 3.9, tint: 'rose', tailLen: 0.44 },
  { radiusFactor: 2.12, eccentricity: 0.35, tilt: 0.24, speed: 0.095, phase: 5.2, size: 6.8, tint: 'gold', ringed: true, tailLen: 0.4 },
  { radiusFactor: 2.48, eccentricity: 0.42, tilt: -0.18, speed: 0.068, phase: 3.0, size: 4.9, tint: 'ice', tailLen: 0.36 },
];

// Deterministic asteroid / nanotech belt orbiting autonomously between inner and outer giants
const ASTEROID_BELT = Array.from({ length: 48 }, (_, i) => ({
  angle0: ((i * 2.39996) % (Math.PI * 2)),
  radiusJitter: 1.9 + ((i * 13) % 11) * 0.014,
  speed: 0.08 + ((i * 7) % 9) * 0.0055,
  size: 0.75 + ((i * 5) % 5) * 0.22,
  phase: i * 0.73,
  tint: i % 3,
}));

// Deep background fixed-frame starfield (autonomous slow twinkle & gentle drift, zero scroll tie)
const STARFIELD = Array.from({ length: 64 }, (_, i) => ({
  baseX: ((i * 73.17 + 11) % 100) / 100,
  baseY: ((i * 41.89 + 23) % 100) / 100,
  depth: 0.28 + ((i * 19) % 11) / 14,
  driftSpeed: 0.032 + ((i * 13) % 9) * 0.009,
  phase: i * 1.17,
  radius: 0.7 + ((i * 7) % 6) * 0.22,
}));

// Deterministic bounded holographic micro-sparks inside astrolabe
const INNER_SPARKS = Array.from({ length: 32 }, (_, idx) => {
  const golden = (idx + 1) * 1.6180339;
  return {
    angle0: (golden * Math.PI * 2) % (Math.PI * 2),
    radiusRatio: 0.2 + ((idx * 17) % 72) / 100,
    speed: (idx % 2 === 0 ? 1 : -1) * (0.09 + ((idx * 7) % 10) * 0.018),
    size: 0.8 + ((idx * 11) % 8) * 0.18,
    phase: idx * 0.91,
    hue: idx % 3,
  };
});

const HEX_VERTS: [number, number][] = Array.from({ length: 6 }, (_, i) => {
  const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
  return [Math.cos(a), Math.sin(a)];
});

type Vec4 = [number, number, number, number];

const TESSERACT_VERTS: Vec4[] = Array.from({ length: 16 }, (_, i) => [
  i & 1 ? 1 : -1,
  i & 2 ? 1 : -1,
  i & 4 ? 1 : -1,
  i & 8 ? 1 : -1,
]);

const TESSERACT_EDGES: [number, number][] = [];
for (let i = 0; i < 16; i++) {
  for (let j = i + 1; j < 16; j++) {
    const diff = i ^ j;
    if (diff !== 0 && (diff & (diff - 1)) === 0) {
      TESSERACT_EDGES.push([i, j]);
    }
  }
}

interface DriftingTesseract {
  baseX: number;
  baseY: number;
  ampX: number;
  ampY: number;
  freqX: number;
  freqY: number;
  phaseX: number;
  phaseY: number;
  sizeRatio: number; // fraction of min(w, h)
  rotXW: number;
  rotYW: number;
  rotZW: number;
  rotXZ: number;
  phaseRot: number;
  primaryTint: LibraStar['tint'];
  secondaryTint: LibraStar['tint'];
  alphaScale: number;
}

// 5 autonomous 4D tesseracts drifting smoothly across the entire viewport background
const DRIFTING_TESSERACTS: DriftingTesseract[] = [
  {
    baseX: 0.22,
    baseY: 0.28,
    ampX: 0.16,
    ampY: 0.18,
    freqX: 0.19,
    freqY: 0.14,
    phaseX: 0.3,
    phaseY: 1.1,
    sizeRatio: 0.13,
    rotXW: 0.42,
    rotYW: 0.29,
    rotZW: 0.17,
    rotXZ: 0.13,
    phaseRot: 0.0,
    primaryTint: 'cyan',
    secondaryTint: 'gold',
    alphaScale: 0.85,
  },
  {
    baseX: 0.78,
    baseY: 0.32,
    ampX: 0.15,
    ampY: 0.2,
    freqX: 0.15,
    freqY: 0.21,
    phaseX: 2.2,
    phaseY: 0.5,
    sizeRatio: 0.11,
    rotXW: -0.35,
    rotYW: 0.38,
    rotZW: 0.21,
    rotXZ: -0.16,
    phaseRot: 1.7,
    primaryTint: 'gold',
    secondaryTint: 'cyan',
    alphaScale: 0.78,
  },
  {
    baseX: 0.5,
    baseY: 0.72,
    ampX: 0.28,
    ampY: 0.16,
    freqX: 0.13,
    freqY: 0.18,
    phaseX: 4.1,
    phaseY: 2.4,
    sizeRatio: 0.15,
    rotXW: 0.31,
    rotYW: -0.26,
    rotZW: 0.24,
    rotXZ: 0.11,
    phaseRot: 3.1,
    primaryTint: 'ice',
    secondaryTint: 'rose',
    alphaScale: 0.72,
  },
  {
    baseX: 0.18,
    baseY: 0.76,
    ampX: 0.12,
    ampY: 0.15,
    freqX: 0.23,
    freqY: 0.16,
    phaseX: 1.5,
    phaseY: 3.8,
    sizeRatio: 0.085,
    rotXW: -0.48,
    rotYW: -0.31,
    rotZW: 0.19,
    rotXZ: 0.22,
    phaseRot: 4.4,
    primaryTint: 'rose',
    secondaryTint: 'cyan',
    alphaScale: 0.8,
  },
  {
    baseX: 0.84,
    baseY: 0.74,
    ampX: 0.12,
    ampY: 0.17,
    freqX: 0.17,
    freqY: 0.24,
    phaseX: 5.0,
    phaseY: 1.9,
    sizeRatio: 0.095,
    rotXW: 0.44,
    rotYW: 0.22,
    rotZW: -0.28,
    rotXZ: 0.15,
    phaseRot: 2.6,
    primaryTint: 'cyan',
    secondaryTint: 'rose',
    alphaScale: 0.76,
  },
];

function rotateBg4D(v: Vec4, axw: number, ayw: number, azw: number, axz: number): Vec4 {
  let [x, y, z, w] = v;
  const cxw = Math.cos(axw);
  const sxw = Math.sin(axw);
  [x, w] = [x * cxw - w * sxw, x * sxw + w * cxw];

  const cyw = Math.cos(ayw);
  const syw = Math.sin(ayw);
  [y, w] = [y * cyw - w * syw, y * syw + w * cyw];

  const czw = Math.cos(azw);
  const szw = Math.sin(azw);
  [z, w] = [z * czw - w * szw, z * szw + w * czw];

  const cxz = Math.cos(axz);
  const sxz = Math.sin(axz);
  [x, z] = [x * cxz - z * sxz, x * sxz + z * cxz];

  return [x, y, z, w];
}

function rgba(rgb: Rgb, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a.toFixed(3)})`;
}

function drawPolygon(ctx: CanvasRenderingContext2D, verts: [number, number][], radius: number) {
  ctx.beginPath();
  for (let i = 0; i < verts.length; i++) {
    const x = verts[i][0] * radius;
    const y = verts[i][1] * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function AmbientFieldCanvas({ theme, motionPaused }: AmbientFieldCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef({
    theme,
    time: 0,
    tabVisible: true,
  });

  useEffect(() => {
    stateRef.current.theme = theme;
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || motionPaused) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const resize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onVisibility = () => {
      stateRef.current.tabVisible = !document.hidden;
      lastTime = performance.now();
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const s = stateRef.current;
      if (s.tabVisible) {
        s.time += dt;

        const w = window.innerWidth;
        const h = window.innerHeight;
        const isDark = s.theme === 'dark';
        const t = s.time;

        // Shared Mark LXXXV nanotech palette harmonized for both dark and warm light mode
        const cCyan: Rgb = isDark ? [92, 225, 230] : [31, 78, 95];
        const cGold: Rgb = isDark ? [245, 185, 66] : [158, 110, 36];
        const cIce: Rgb = isDark ? [148, 226, 255] : [43, 76, 126];
        const cRose: Rgb = isDark ? [255, 95, 162] : [163, 74, 108];

        const tintMap: Record<LibraStar['tint'], Rgb> = {
          cyan: cCyan,
          gold: cGold,
          ice: cIce,
          rose: cRose,
        };

        ctx.clearRect(0, 0, w, h);

        // 1. Autonomous drifting atmospheric nebula fields (zero scroll dependence)
        const orb1X = w * (0.24 + Math.sin(t * 0.1) * 0.08);
        const orb1Y = h * (0.3 + Math.cos(t * 0.08) * 0.09);
        const g1 = ctx.createRadialGradient(orb1X, orb1Y, 0, orb1X, orb1Y, Math.max(w, h) * 0.45);
        g1.addColorStop(0, rgba(cCyan, isDark ? 0.08 : 0.05));
        g1.addColorStop(1, rgba(cCyan, 0));
        ctx.fillStyle = g1;
        ctx.fillRect(0, 0, w, h);

        const orb2X = w * (0.76 - Math.cos(t * 0.09) * 0.08);
        const orb2Y = h * (0.68 + Math.sin(t * 0.11) * 0.08);
        const g2 = ctx.createRadialGradient(orb2X, orb2Y, 0, orb2X, orb2Y, Math.max(w, h) * 0.44);
        g2.addColorStop(0, rgba(cGold, isDark ? 0.068 : 0.042));
        g2.addColorStop(0.52, rgba(cRose, isDark ? 0.036 : 0.018));
        g2.addColorStop(1, rgba(cGold, 0));
        ctx.fillStyle = g2;
        ctx.fillRect(0, 0, w, h);

        // 2. Twin phase-locked harmonic equilibrium wave ribbons (pure time-driven)
        const waves = [
          { yBase: 0.34, amp: 34, freq: 2.0, speed: 0.28, phase: 0, col: cCyan, a: isDark ? 0.06 : 0.038 },
          { yBase: 0.34, amp: 34, freq: 2.0, speed: 0.28, phase: Math.PI, col: cGold, a: isDark ? 0.04 : 0.028 },
          { yBase: 0.76, amp: 28, freq: 2.5, speed: -0.21, phase: 0.7, col: cIce, a: isDark ? 0.048 : 0.03 },
        ];
        const steps = 48;
        for (const wc of waves) {
          ctx.strokeStyle = rgba(wc.col, wc.a);
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const x = u * w;
            const y =
              h * wc.yBase +
              Math.sin(u * Math.PI * wc.freq + t * wc.speed + wc.phase) * wc.amp +
              Math.cos(u * Math.PI * wc.freq * 1.6 - t * 0.17) * (wc.amp * 0.22);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }

        // 3. Autonomous deep starfield & calm constellation links (zero scroll tie)
        const starNodes = STARFIELD.map((n) => {
          const x = ((n.baseX + Math.sin(t * n.driftSpeed + n.phase) * 0.026 + 1) % 1) * w;
          const y = ((n.baseY + Math.cos(t * n.driftSpeed * 0.8 + n.phase) * 0.024 + 1) % 1) * h;
          const twinkle = 0.6 + 0.4 * Math.sin(t * (0.95 + n.depth * 0.9) + n.phase * 2.1);
          return { x, y, depth: n.depth, radius: n.radius, twinkle };
        });

        const maxLinkDist = Math.min(w, h) * (w < 640 ? 0.15 : 0.125);
        ctx.lineWidth = 0.5;
        for (let i = 0; i < starNodes.length; i++) {
          for (let j = i + 1; j < starNodes.length; j++) {
            const d = Math.hypot(starNodes[i].x - starNodes[j].x, starNodes[i].y - starNodes[j].y);
            if (d < maxLinkDist) {
              const fade = 1 - d / maxLinkDist;
              ctx.strokeStyle = rgba(cIce, fade * (isDark ? 0.068 : 0.036));
              ctx.beginPath();
              ctx.moveTo(starNodes[i].x, starNodes[i].y);
              ctx.lineTo(starNodes[j].x, starNodes[j].y);
              ctx.stroke();
            }
          }
        }
        for (const n of starNodes) {
          ctx.fillStyle = rgba(cCyan, n.twinkle * (isDark ? 0.25 : 0.11) * n.depth);
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
          ctx.fill();
        }

        // 3B. Drifting & rotating 4D wireframe tesseracts gliding across the background
        const bgMinDim = Math.min(w, h);
        const d4Bg = 3.8;
        const d3Bg = 5.4;
        ctx.lineCap = 'round';
        for (const ts of DRIFTING_TESSERACTS) {
          const tx =
            w * (ts.baseX + Math.sin(t * ts.freqX + ts.phaseX) * ts.ampX + Math.cos(t * ts.freqX * 0.53 + ts.phaseY) * (ts.ampX * 0.25));
          const ty =
            h * (ts.baseY + Math.cos(t * ts.freqY + ts.phaseY) * ts.ampY + Math.sin(t * ts.freqY * 0.61 + ts.phaseX) * (ts.ampY * 0.22));
          const radius = Math.max(44, bgMinDim * ts.sizeRatio);

          const axw = t * ts.rotXW + ts.phaseRot;
          const ayw = t * ts.rotYW + ts.phaseRot * 0.7;
          const azw = t * ts.rotZW + ts.phaseRot * 1.3;
          const axz = t * ts.rotXZ + ts.phaseRot * 0.5;

          const colA = tintMap[ts.primaryTint];
          const colB = tintMap[ts.secondaryTint];
          const baseAlpha = (isDark ? 0.34 : 0.22) * ts.alphaScale;

          const pts = TESSERACT_VERTS.map((v) => {
            const r = rotateBg4D(v, axw, ayw, azw, axz);
            const wScale = d4Bg / (d4Bg - r[3]);
            const x3 = r[0] * wScale;
            const y3 = r[1] * wScale;
            const z3 = r[2] * wScale;
            const zScale = d3Bg / (d3Bg - z3);
            const depth = Math.max(0, Math.min(1, (r[3] + 1.9) / 3.8));
            return {
              x: tx + x3 * zScale * radius * 0.48,
              y: ty + y3 * zScale * radius * 0.48,
              depth,
            };
          });

          // Soft ambient aura around each drifting tesseract
          const aura = ctx.createRadialGradient(tx, ty, 0, tx, ty, radius * 1.15);
          aura.addColorStop(0, rgba(colA, baseAlpha * 0.22));
          aura.addColorStop(0.55, rgba(colB, baseAlpha * 0.08));
          aura.addColorStop(1, rgba(colA, 0));
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(tx, ty, radius * 1.15, 0, Math.PI * 2);
          ctx.fill();

          // 32 projected 4D edges
          for (let e = 0; e < TESSERACT_EDGES.length; e++) {
            const [i, j] = TESSERACT_EDGES[e];
            const pA = pts[i];
            const pB = pts[j];
            const avgDepth = (pA.depth + pB.depth) * 0.5;
            const edgeAlpha = baseAlpha * (0.42 + avgDepth * 0.78);
            const grad = ctx.createLinearGradient(pA.x, pA.y, pB.x, pB.y);
            grad.addColorStop(0, rgba(pA.depth > 0.5 ? colA : colB, edgeAlpha));
            grad.addColorStop(1, rgba(pB.depth > 0.5 ? colA : colB, edgeAlpha));
            ctx.strokeStyle = grad;
            ctx.lineWidth = 0.7 + avgDepth * 1.1;
            ctx.beginPath();
            ctx.moveTo(pA.x, pA.y);
            ctx.lineTo(pB.x, pB.y);
            ctx.stroke();
          }

          // 16 subtle vertex nodes
          for (const p of pts) {
            ctx.fillStyle = rgba(p.depth > 0.55 ? colA : colB, baseAlpha * (0.45 + p.depth * 0.75));
            ctx.beginPath();
            ctx.arc(p.x, p.y, 1.0 + p.depth * 1.35, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Fixed celestial center with calm autonomous breathing drift (strictly independent of scroll)
        const cx = w * 0.5 + Math.sin(t * 0.11) * 14;
        const cy = h * 0.5 + Math.cos(t * 0.085) * 10;
        const baseScale = Math.min(w, h) * (w < 640 ? 0.4 : 0.36);
        const R = baseScale * 0.92;
        const master = isDark ? 0.78 : 0.68;

        ctx.save();
        ctx.translate(cx, cy);

        // Helper to draw back or front half of planetary orbits for authentic 3D solar-system layering
        const planetStates = ORBIT_PLANETS.map((p) => {
          const rx = R * p.radiusFactor;
          const ry = rx * p.eccentricity;
          const angle = t * p.speed + p.phase;
          const depthZ = Math.sin(angle); // -1 = far behind core, +1 = near in front
          const scale = 0.85 + (depthZ + 1) * 0.14;
          const col = tintMap[p.tint];
          return { p, rx, ry, angle, depthZ, scale, col };
        });

        // 4A. Full-viewport Solar System Orbital Rings & Asteroid Belt
        for (const ps of planetStates) {
          ctx.save();
          ctx.rotate(ps.p.tilt);
          ctx.strokeStyle = rgba(ps.col, master * (isDark ? 0.14 : 0.1));
          ctx.lineWidth = 0.8;
          ctx.setLineDash([4, 9]);
          ctx.beginPath();
          ctx.ellipse(0, 0, ps.rx, ps.ry, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        // Asteroid / nanotech dust belt orbiting calmly on inclined plane
        ctx.save();
        ctx.rotate(0.16);
        for (const ast of ASTEROID_BELT) {
          const a = ast.angle0 + t * ast.speed;
          const rx = R * ast.radiusJitter;
          const ry = rx * 0.36;
          const ax = Math.cos(a) * rx;
          const ay = Math.sin(a) * ry;
          const depthFade = 0.45 + 0.55 * ((Math.sin(a) + 1) * 0.5);
          const col = ast.tint === 0 ? cGold : ast.tint === 1 ? cCyan : cIce;
          ctx.fillStyle = rgba(col, master * depthFade * 0.34);
          ctx.beginPath();
          ctx.arc(ax, ay, ast.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Render helper for a planet + comet wake + rings/moon
        const drawPlanet = (ps: (typeof planetStates)[number]) => {
          const { p, rx, ry, angle, depthZ, scale, col } = ps;
          const alphaDepth = 0.58 + (depthZ + 1) * 0.24;

          ctx.save();
          ctx.rotate(p.tilt);

          // Sweeping orbital wake trail behind planet
          const trailSegs = 14;
          for (let j = 0; j < trailSegs; j++) {
            const frac = 1 - j / trailSegs;
            const a0 = angle - j * (p.tailLen / trailSegs);
            const a1 = angle - (j + 1) * (p.tailLen / trailSegs);
            ctx.strokeStyle = rgba(col, master * alphaDepth * frac * frac * 0.58);
            ctx.lineWidth = (0.8 + frac * 1.9) * scale;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a0) * rx, Math.sin(a0) * ry);
            ctx.lineTo(Math.cos(a1) * rx, Math.sin(a1) * ry);
            ctx.stroke();
          }

          const px = Math.cos(angle) * rx;
          const py = Math.sin(angle) * ry;
          const pr = p.size * scale;

          // Atmospheric energy glow halo
          const halo = ctx.createRadialGradient(px, py, 0, px, py, pr * 3.8);
          halo.addColorStop(0, rgba(col, master * alphaDepth * 0.56));
          halo.addColorStop(0.45, rgba(col, master * alphaDepth * 0.16));
          halo.addColorStop(1, rgba(col, 0));
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(px, py, pr * 3.8, 0, Math.PI * 2);
          ctx.fill();

          // Saturn-class tilted holographic ring system
          if (p.ringed) {
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(-0.42);
            ctx.strokeStyle = rgba(cCyan, master * alphaDepth * 0.65);
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.ellipse(0, 0, pr * 2.35, pr * 0.62, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = rgba(cGold, master * alphaDepth * 0.45);
            ctx.lineWidth = 0.75;
            ctx.beginPath();
            ctx.ellipse(0, 0, pr * 1.85, pr * 0.48, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // Planet holographic body sphere
          const bodyGrad = ctx.createRadialGradient(px - pr * 0.3, py - pr * 0.3, pr * 0.1, px, py, pr);
          bodyGrad.addColorStop(0, rgba(isDark ? [246, 252, 255] : col, Math.min(0.98, master * alphaDepth * 1.2)));
          bodyGrad.addColorStop(0.65, rgba(col, master * alphaDepth * 0.92));
          bodyGrad.addColorStop(1, rgba(isDark ? [12, 24, 62] : [20, 36, 52], master * alphaDepth * 0.85));
          ctx.fillStyle = bodyGrad;
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fill();

          // Orbiting moon around Terra-class planet
          if (p.moon) {
            const ma = t * p.moon.speed + p.phase;
            const mr = p.moon.orbitR * scale;
            ctx.strokeStyle = rgba(cIce, master * alphaDepth * 0.25);
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            ctx.arc(px, py, mr, 0, Math.PI * 2);
            ctx.stroke();
            const mx = px + Math.cos(ma) * mr;
            const my = py + Math.sin(ma) * mr * 0.62;
            ctx.fillStyle = rgba(isDark ? [240, 248, 255] : cIce, master * alphaDepth * 0.9);
            ctx.beginPath();
            ctx.arc(mx, my, p.moon.size * scale, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.restore();
        };

        // Far-side planets (behind the central Libra core)
        for (const ps of planetStates) {
          if (ps.depthZ < 0) drawPlanet(ps);
        }

        // 4B. CENTRAL SUN / CORE: Revolutionary Mark LXXXV Libra Holographic Assembly
        const coreGlow = ctx.createRadialGradient(0, 0, R * 0.05, 0, 0, R * 1.12);
        coreGlow.addColorStop(0, rgba(cCyan, master * (isDark ? 0.12 : 0.06)));
        coreGlow.addColorStop(0.45, rgba(cGold, master * (isDark ? 0.06 : 0.032)));
        coreGlow.addColorStop(0.82, rgba(cIce, master * (isDark ? 0.025 : 0.014)));
        coreGlow.addColorStop(1, rgba(cCyan, 0));
        ctx.fillStyle = coreGlow;
        ctx.beginPath();
        ctx.arc(0, 0, R * 1.12, 0, Math.PI * 2);
        ctx.fill();

        // Hexagonal nanotech backdrop clipped softly inside outer astrolabe
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.9, 0, Math.PI * 2);
        ctx.clip();
        const hexStep = R * 0.18;
        ctx.strokeStyle = rgba(cCyan, master * (isDark ? 0.055 : 0.032));
        ctx.lineWidth = 0.6;
        const rows = Math.ceil((R * 1.8) / (hexStep * 1.5));
        const cols = Math.ceil((R * 1.8) / (hexStep * Math.sqrt(3)));
        for (let row = -rows; row <= rows; row++) {
          for (let col = -cols; col <= cols; col++) {
            const hx = col * hexStep * Math.sqrt(3) + (row % 2 === 0 ? 0 : (hexStep * Math.sqrt(3)) / 2);
            const hy = row * hexStep * 1.5;
            if (hx * hx + hy * hy > (R * 0.9) ** 2) continue;
            ctx.beginPath();
            for (let k = 0; k < 6; k++) {
              const a = (k / 6) * Math.PI * 2;
              const px = hx + Math.cos(a) * (hexStep * 0.48);
              const py = hy + Math.sin(a) * (hexStep * 0.48);
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.stroke();
          }
        }
        ctx.restore();

        // Outer Vernier precision azimuth dial (120 degree micro-ticks)
        ctx.save();
        ctx.rotate(t * 0.04);
        ctx.strokeStyle = rgba(cCyan, master * 0.2);
        ctx.lineWidth = 0.85;
        ctx.setLineDash([7, 11]);
        ctx.beginPath();
        ctx.arc(0, 0, R, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        for (let i = 0; i < 120; i++) {
          const ang = (i / 120) * Math.PI * 2;
          const isMajor = i % 10 === 0;
          const isMid = i % 5 === 0 && !isMajor;
          const r0 = R * (isMajor ? 0.915 : isMid ? 0.945 : 0.968);
          const r1 = R * 1.0;
          ctx.strokeStyle = rgba(
            isMajor ? cGold : isMid ? cCyan : cIce,
            master * (isMajor ? 0.48 : isMid ? 0.28 : 0.14)
          );
          ctx.lineWidth = isMajor ? 1.4 : isMid ? 0.95 : 0.6;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
          ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
          ctx.stroke();
        }
        ctx.restore();

        // Mark LXXXV chamfered armor collar arcs
        ctx.save();
        ctx.rotate(-t * 0.075);
        for (let k = 0; k < 4; k++) {
          const a0 = k * (Math.PI / 2) + 0.18;
          const a1 = a0 + 0.68;
          ctx.strokeStyle = rgba(k % 2 === 0 ? cGold : cCyan, master * 0.38);
          ctx.lineWidth = 3.2;
          ctx.lineCap = 'butt';
          ctx.beginPath();
          ctx.arc(0, 0, R * 0.875, a0, a1);
          ctx.stroke();

          ctx.strokeStyle = rgba(k % 2 === 0 ? cCyan : cGold, master * 0.22);
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.arc(0, 0, R * 0.845, a0 - 0.06, a1 + 0.06);
          ctx.stroke();
        }
        ctx.restore();

        // Twin sweeping radar sectors with soft fading trails
        for (let sweepIdx = 0; sweepIdx < 2; sweepIdx++) {
          const baseAng = t * (sweepIdx === 0 ? 0.52 : -0.34) + sweepIdx * Math.PI;
          const col = sweepIdx === 0 ? cCyan : cGold;
          const rSweep = R * (sweepIdx === 0 ? 0.9 : 0.72);
          const trailSteps = 10;
          for (let j = 0; j < trailSteps; j++) {
            const frac = 1 - j / trailSteps;
            const dA = 0.042;
            const start = sweepIdx === 0 ? baseAng - (j + 1) * dA : baseAng + j * dA;
            const end = start + dA;
            ctx.strokeStyle = rgba(col, master * frac * frac * 0.34);
            ctx.lineWidth = sweepIdx === 0 ? 2.2 : 1.6;
            ctx.beginPath();
            ctx.arc(0, 0, rSweep, start, end);
            ctx.stroke();
          }
        }

        // Arc-Reactor 36-segment turbine coil ring
        ctx.save();
        ctx.rotate(t * 0.055);
        const coilCount = 36;
        const rCoilIn = R * 0.755;
        const rCoilOut = R * 0.81;
        for (let i = 0; i < coilCount; i++) {
          const a = (i / coilCount) * Math.PI * 2;
          const wave = 0.5 + 0.5 * Math.sin(i * 0.52 - t * 2.4);
          const col = i % 3 === 0 ? cGold : cCyan;
          ctx.strokeStyle = rgba(col, master * (0.12 + wave * 0.44));
          ctx.lineWidth = 2.0 + wave * 1.4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * rCoilIn, Math.sin(a) * rCoilIn);
          ctx.lineTo(Math.cos(a) * rCoilOut, Math.sin(a) * rCoilOut);
          ctx.stroke();
        }
        ctx.restore();

        // 64-bar symmetric polar harmonic equalizer ring
        ctx.save();
        ctx.rotate(-t * 0.025);
        const eqBars = 64;
        const rEqBase = R * 0.66;
        ctx.lineCap = 'round';
        for (let i = 0; i < eqBars; i++) {
          const ang = (i / eqBars) * Math.PI * 2;
          const symAng = Math.abs(Math.sin(ang));
          const amp =
            0.25 +
            0.42 * (0.5 + 0.5 * Math.sin(symAng * 12 - t * 2.6)) +
            0.33 * (0.5 + 0.5 * Math.cos(symAng * 22 + t * 1.9));
          const len = R * (0.018 + amp * 0.056);
          const cBar = i % 8 === 0 ? cGold : i % 4 === 0 ? cRose : cCyan;
          ctx.strokeStyle = rgba(cBar, master * (0.14 + amp * 0.34));
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * rEqBase, Math.sin(ang) * rEqBase);
          ctx.lineTo(Math.cos(ang) * (rEqBase + len), Math.sin(ang) * (rEqBase + len));
          ctx.stroke();
        }
        ctx.restore();

        // Double counter-rotating hexagonal nanotech lattice
        ctx.save();
        ctx.rotate(t * 0.09);
        drawPolygon(ctx, HEX_VERTS, R * 0.56);
        ctx.strokeStyle = rgba(cCyan, master * 0.16);
        ctx.lineWidth = 0.95;
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.rotate(-t * 0.12 + Math.PI / 6);
        drawPolygon(ctx, HEX_VERTS, R * 0.42);
        ctx.strokeStyle = rgba(cGold, master * 0.22);
        ctx.lineWidth = 0.95;
        ctx.setLineDash([5, 6]);
        ctx.stroke();
        ctx.setLineDash([]);
        for (const [vx, vy] of HEX_VERTS) {
          ctx.fillStyle = rgba(cGold, master * 0.48);
          ctx.beginPath();
          ctx.arc(vx * R * 0.42, vy * R * 0.42, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // 3 inner pseudo-3D gyroscopic gimbal tracks with comet pulses
        const gyros: { rx: number; ry: number; tilt: number; speed: number; col: Rgb; phase: number }[] = [
          { rx: R * 0.95, ry: R * 0.28, tilt: 0.28, speed: 0.62, col: cCyan, phase: 0 },
          { rx: R * 0.84, ry: R * 0.24, tilt: -0.36, speed: -0.49, col: cGold, phase: 2.1 },
          { rx: R * 0.72, ry: R * 0.21, tilt: 1.05, speed: 0.74, col: cRose, phase: 4.2 },
        ];
        for (const g of gyros) {
          ctx.save();
          ctx.rotate(g.tilt + Math.sin(t * 0.13 + g.phase) * 0.08);
          ctx.strokeStyle = rgba(g.col, master * 0.15);
          ctx.lineWidth = 0.85;
          ctx.setLineDash([4, 7]);
          ctx.beginPath();
          ctx.ellipse(0, 0, g.rx, g.ry, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          const headA = t * g.speed + g.phase;
          const tailCount = 12;
          for (let j = 0; j < tailCount; j++) {
            const frac = 1 - j / tailCount;
            const a0 = headA - Math.sign(g.speed) * j * 0.055;
            const a1 = headA - Math.sign(g.speed) * (j + 1) * 0.055;
            ctx.strokeStyle = rgba(g.col, master * frac * frac * 0.72);
            ctx.lineWidth = 1.2 + frac * 1.8;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a0) * g.rx, Math.sin(a0) * g.ry);
            ctx.lineTo(Math.cos(a1) * g.rx, Math.sin(a1) * g.ry);
            ctx.stroke();
          }
          ctx.fillStyle = rgba(isDark ? [255, 255, 255] : g.col, master * 0.92);
          ctx.beginPath();
          ctx.arc(Math.cos(headA) * g.rx, Math.sin(headA) * g.ry, 2.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Articulated Mark LXXXV Balance Scales Engine (pure autonomous equilibrium wave)
        const beamTilt = Math.sin(t * 0.44) * 0.058;
        const beamHalf = R * 0.56;
        const pivotY = -R * 0.21;
        const dropLen = R * 0.35;
        const panRx = R * 0.145;
        const panRy = R * 0.036;

        ctx.strokeStyle = rgba(cGold, master * 0.26);
        ctx.lineWidth = 0.9;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(0, -R * 0.74);
        ctx.lineTo(0, R * 0.68);
        ctx.stroke();
        ctx.setLineDash([]);
        for (let k = -4; k <= 4; k++) {
          if (k === 0) continue;
          const ty = k * R * 0.11;
          ctx.strokeStyle = rgba(cCyan, master * 0.2);
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(-4, ty);
          ctx.lineTo(4, ty);
          ctx.stroke();
        }

        const lx = -Math.cos(beamTilt) * beamHalf;
        const ly = pivotY - Math.sin(beamTilt) * beamHalf;
        const rx = Math.cos(beamTilt) * beamHalf;
        const ry = pivotY + Math.sin(beamTilt) * beamHalf;
        const nx = Math.sin(beamTilt);
        const ny = -Math.cos(beamTilt);
        const trussH = R * 0.042;

        const bGrad = ctx.createLinearGradient(lx, ly, rx, ry);
        bGrad.addColorStop(0, rgba(cGold, master * 0.68));
        bGrad.addColorStop(0.5, rgba(cCyan, master * 0.82));
        bGrad.addColorStop(1, rgba(cGold, master * 0.68));
        ctx.strokeStyle = bGrad;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(rx, ry);
        ctx.stroke();

        const apexX = nx * trussH * 1.9;
        const apexY = pivotY + ny * trussH * 1.9;
        ctx.strokeStyle = rgba(cIce, master * 0.36);
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(lx * 0.86, ly + (pivotY - ly) * 0.14);
        ctx.lineTo(apexX, apexY);
        ctx.lineTo(rx * 0.86, ry + (pivotY - ry) * 0.14);
        ctx.stroke();

        ctx.strokeStyle = rgba(cGold, master * 0.22);
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.quadraticCurveTo(0, pivotY + trussH * 1.5, rx, ry);
        ctx.stroke();

        // Central Tri-Core Arc Reactor Fulcrum
        ctx.save();
        ctx.translate(0, pivotY);
        ctx.rotate(t * 0.38);
        ctx.strokeStyle = rgba(cGold, master * 0.62);
        ctx.lineWidth = 1.3;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.068, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.rotate(-t * 0.72);
        drawPolygon(ctx, HEX_VERTS, R * 0.044);
        ctx.strokeStyle = rgba(cCyan, master * 0.72);
        ctx.lineWidth = 1.1;
        ctx.stroke();

        ctx.rotate(t * 0.5);
        ctx.beginPath();
        const triR = R * 0.025;
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2 + Math.PI / 2;
          const px = Math.cos(a) * triR;
          const py = Math.sin(a) * triR;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = rgba(isDark ? [255, 255, 255] : cCyan, master * 0.85);
        ctx.lineWidth = 1.25;
        ctx.stroke();
        ctx.restore();

        // Gravity-locked holographic disc scale pans
        const pans: { px: number; py: number; col: Rgb; alt: Rgb; phase: number }[] = [
          { px: lx, py: ly, col: cGold, alt: cCyan, phase: 0 },
          { px: rx, py: ry, col: cCyan, alt: cGold, phase: Math.PI },
        ];
        for (const p of pans) {
          const panY = p.py + dropLen;
          ctx.strokeStyle = rgba(p.col, master * 0.34);
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(p.px, p.py);
          ctx.lineTo(p.px - panRx * 0.94, panY);
          ctx.moveTo(p.px, p.py);
          ctx.lineTo(p.px + panRx * 0.94, panY);
          ctx.moveTo(p.px, p.py);
          ctx.lineTo(p.px, panY - panRy * 0.6);
          ctx.stroke();

          ctx.strokeStyle = rgba(p.alt, master * 0.25);
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.ellipse(p.px, p.py + dropLen * 0.48, panRx * 0.42, panRy * 0.42, 0, 0, Math.PI * 2);
          ctx.stroke();

          const discGlow = ctx.createRadialGradient(p.px, panY, 0, p.px, panY, panRx * 1.15);
          discGlow.addColorStop(0, rgba(p.col, master * 0.26));
          discGlow.addColorStop(1, rgba(p.col, 0));
          ctx.fillStyle = discGlow;
          ctx.beginPath();
          ctx.ellipse(p.px, panY, panRx * 1.15, panRy * 2.2, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = rgba(p.col, master * 0.68);
          ctx.lineWidth = 1.45;
          ctx.beginPath();
          ctx.ellipse(p.px, panY, panRx, panRy, 0, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = rgba(p.alt, master * 0.45);
          ctx.lineWidth = 0.9;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.ellipse(p.px, panY + 5, panRx * 0.72, panRy * 0.72, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          const hoverY = panY - R * 0.055 + Math.sin(t * 2.1 + p.phase) * 3.5;
          ctx.save();
          ctx.translate(p.px, hoverY);
          ctx.rotate(Math.PI / 4 + Math.sin(t * 1.4 + p.phase) * 0.14);
          ctx.strokeStyle = rgba(isDark ? [245, 250, 255] : p.col, master * 0.78);
          ctx.lineWidth = 1.05;
          ctx.strokeRect(-4.5, -4.5, 9, 9);
          ctx.fillStyle = rgba(p.col, master * 0.62);
          ctx.fillRect(-1.8, -1.8, 3.6, 3.6);
          ctx.restore();

          ctx.fillStyle = rgba(p.col, master * 0.85);
          ctx.beginPath();
          ctx.arc(p.px, p.py, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }

        // Harmonic balance data arcs
        for (const sign of [-1, 1]) {
          const sx = sign === -1 ? lx : rx;
          const sy = sign === -1 ? ly + dropLen : ry + dropLen;
          ctx.strokeStyle = rgba(sign === -1 ? cGold : cCyan, master * 0.18);
          ctx.lineWidth = 0.85;
          ctx.setLineDash([3, 6]);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(sx * 0.4, R * 0.34, 0, pivotY);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Sculpted Libra glyph (♎)
        ctx.save();
        ctx.translate(0, R * 0.45);
        const gw = R * 0.17;
        ctx.lineCap = 'round';
        for (const [offsetY, col, lw, a] of [
          [1.5, cGold, 2.6, master * 0.22],
          [0, cCyan, 1.55, master * 0.56],
        ] as [number, Rgb, number, number][]) {
          ctx.strokeStyle = rgba(col, a);
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.moveTo(-gw, gw * 0.34 + offsetY);
          ctx.lineTo(gw, gw * 0.34 + offsetY);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(-gw, offsetY);
          ctx.lineTo(-gw * 0.42, offsetY);
          ctx.arc(0, offsetY, gw * 0.42, Math.PI, 0, false);
          ctx.lineTo(gw, offsetY);
          ctx.stroke();
        }
        ctx.restore();

        // Libra Constellation Vectors, Binary α Star, Reticles & Fiber-Optic Pulses
        const starPts = LIBRA_STARS.map((st, idx) => {
          const bx = Math.sin(t * 0.3 + idx * 1.45) * (st.secondary ? 2.2 : 3.2);
          const by = Math.cos(t * 0.25 + idx * 1.12) * (st.secondary ? 2.2 : 3.2);
          return {
            ...st,
            px: st.x * baseScale + bx,
            py: st.y * baseScale + by,
          };
        });

        ctx.lineCap = 'round';
        for (const edge of LIBRA_EDGES) {
          const a = starPts[STAR_IDX.get(edge.from)!];
          const b = starPts[STAR_IDX.get(edge.to)!];

          if (edge.kind === 'primary') {
            const halo = ctx.createLinearGradient(a.px, a.py, b.px, b.py);
            halo.addColorStop(0, rgba(tintMap[a.tint], master * 0.22));
            halo.addColorStop(1, rgba(tintMap[b.tint], master * 0.22));
            ctx.strokeStyle = halo;
            ctx.lineWidth = 4.2;
            ctx.beginPath();
            ctx.moveTo(a.px, a.py);
            ctx.lineTo(b.px, b.py);
            ctx.stroke();
          }

          const lineGrad = ctx.createLinearGradient(a.px, a.py, b.px, b.py);
          const op = edge.kind === 'primary' ? 0.68 : edge.kind === 'mesh' ? 0.24 : 0.16;
          lineGrad.addColorStop(0, rgba(tintMap[a.tint], master * op));
          lineGrad.addColorStop(1, rgba(tintMap[b.tint], master * op));
          ctx.strokeStyle = lineGrad;
          ctx.lineWidth = edge.kind === 'primary' ? 1.45 : 0.7;
          if (edge.kind !== 'primary') ctx.setLineDash(edge.kind === 'mesh' ? [5, 6] : [2, 6]);
          ctx.beginPath();
          ctx.moveTo(a.px, a.py);
          ctx.lineTo(b.px, b.py);
          ctx.stroke();
          if (edge.kind !== 'primary') ctx.setLineDash([]);
        }

        for (const path of PULSE_PATHS) {
          const a = starPts[STAR_IDX.get(path.from)!];
          const b = starPts[STAR_IDX.get(path.to)!];
          const prog = (t * path.speed + path.offset) % 1;
          const tail = Math.max(0, prog - 0.18);
          const hx = a.px + (b.px - a.px) * prog;
          const hy = a.py + (b.py - a.py) * prog;
          const tx = a.px + (b.px - a.px) * tail;
          const ty = a.py + (b.py - a.py) * tail;
          const col = tintMap[b.tint];

          const pg = ctx.createLinearGradient(tx, ty, hx, hy);
          pg.addColorStop(0, rgba(col, 0));
          pg.addColorStop(1, rgba(col, master * 0.92));
          ctx.strokeStyle = pg;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(hx, hy);
          ctx.stroke();

          ctx.fillStyle = rgba(isDark ? [255, 255, 255] : col, master * 0.92);
          ctx.beginPath();
          ctx.arc(hx, hy, 2.0, 0, Math.PI * 2);
          ctx.fill();
        }

        for (let i = 0; i < starPts.length; i++) {
          const st = starPts[i];
          const col = tintMap[st.tint];
          const pulse = 0.78 + 0.22 * Math.sin(t * 1.65 + i * 1.2);

          const auraR = (st.secondary ? 7 : 12 + st.mag * 11) * pulse;
          const aura = ctx.createRadialGradient(st.px, st.py, 0, st.px, st.py, auraR);
          aura.addColorStop(0, rgba(col, master * (st.secondary ? 0.34 : 0.62)));
          aura.addColorStop(1, rgba(col, 0));
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(st.px, st.py, auraR, 0, Math.PI * 2);
          ctx.fill();

          if (st.reticle) {
            ctx.save();
            ctx.translate(st.px, st.py);
            ctx.rotate(t * (i % 2 === 0 ? 0.42 : -0.34) + i);
            const rr = 10 + st.mag * 4.5;
            ctx.strokeStyle = rgba(col, master * 0.54);
            ctx.lineWidth = 0.9;
            ctx.setLineDash([4, 5]);
            ctx.beginPath();
            ctx.arc(0, 0, rr, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.strokeStyle = rgba(isDark ? [242, 248, 255] : col, master * 0.46);
            ctx.lineWidth = 0.85;
            for (let k = 0; k < 4; k++) {
              const ca = (k * Math.PI) / 2;
              ctx.beginPath();
              ctx.moveTo(Math.cos(ca) * (rr + 1.5), Math.sin(ca) * (rr + 1.5));
              ctx.lineTo(Math.cos(ca) * (rr + 5.0), Math.sin(ca) * (rr + 5.0));
              ctx.stroke();
            }
            ctx.restore();
          }

          ctx.fillStyle = rgba(
            isDark ? [245, 250, 255] : col,
            Math.min(0.96, master * (st.secondary ? 0.72 : 1.15))
          );
          ctx.beginPath();
          ctx.arc(st.px, st.py, st.secondary ? 1.5 : 2.3 + st.mag * 1.25, 0, Math.PI * 2);
          ctx.fill();

          if (st.binary) {
            const ba = t * 0.85;
            ctx.fillStyle = rgba(cCyan, master * 0.85);
            ctx.beginPath();
            ctx.arc(st.px + Math.cos(ba) * 6.5, st.py + Math.sin(ba) * 4.5, 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        for (const sp of INNER_SPARKS) {
          const a = sp.angle0 + t * sp.speed;
          const rr = R * (sp.radiusRatio + Math.sin(t * 0.9 + sp.phase) * 0.03);
          const flicker = 0.4 + 0.6 * Math.sin(t * 1.9 + sp.phase * 1.7);
          const col = sp.hue === 0 ? cCyan : sp.hue === 1 ? cGold : cIce;
          ctx.fillStyle = rgba(col, master * flicker * 0.48);
          ctx.beginPath();
          ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, sp.size, 0, Math.PI * 2);
          ctx.fill();
        }

        // Near-side planets (passing in front of the central Libra core)
        for (const ps of planetStates) {
          if (ps.depthZ >= 0) drawPlanet(ps);
        }

        ctx.restore();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [motionPaused]);

  if (motionPaused) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none select-none"
    />
  );
}
