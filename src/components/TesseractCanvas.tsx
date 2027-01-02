import { MutableRefObject, useEffect, useRef, useState } from 'react';
import { ThemeMode } from '../data/types';
import type { CoreScreenPos, EmergenceState } from './EmergencePortalFX';

type Vec4 = [number, number, number, number];

interface TesseractCanvasProps {
  theme: ThemeMode;
  motionPaused: boolean;
  activeCell: number; // 1..8
  hoveredCell: number | null;
  ariaLabel: string;
  fallbackLabel: string;
  onCoreClick?: () => void;
  className?: string;
  bgCoreScreenRef?: MutableRefObject<CoreScreenPos>;
  emergenceStateRef?: MutableRefObject<EmergenceState>;
  emergenceReplayKey?: number;
  holdEmergence?: boolean;
}

const EMERGENCE_DURATION = 2.85;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - clamp01(t), 3);
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

// 16 vertices of a 4D hypercube
const VERTICES: Vec4[] = [];
for (let i = 0; i < 16; i++) {
  VERTICES.push([
    i & 1 ? 1 : -1,
    i & 2 ? 1 : -1,
    i & 4 ? 1 : -1,
    i & 8 ? 1 : -1,
  ]);
}

// 32 edges connecting vertices that differ in exactly 1 bit
const EDGES: [number, number][] = [];
for (let i = 0; i < 16; i++) {
  for (let j = i + 1; j < 16; j++) {
    const diff = i ^ j;
    if (diff !== 0 && (diff & (diff - 1)) === 0) {
      EDGES.push([i, j]);
    }
  }
}

interface CellSpec {
  axis: 0 | 1 | 2 | 3;
  sign: -1 | 1;
}

const CELL_SPECS: CellSpec[] = [
  { axis: 3, sign: 1 },
  { axis: 3, sign: -1 },
  { axis: 0, sign: 1 },
  { axis: 0, sign: -1 },
  { axis: 1, sign: 1 },
  { axis: 1, sign: -1 },
  { axis: 2, sign: 1 },
  { axis: 2, sign: -1 },
];

function getCellFaces(axis: 0 | 1 | 2 | 3, sign: -1 | 1): number[][] {
  const freeAxes = ([0, 1, 2, 3] as const).filter((a) => a !== axis);
  const faces: number[][] = [];
  for (let fi = 0; fi < freeAxes.length; fi++) {
    const fixedFree = freeAxes[fi];
    const others = freeAxes.filter((a) => a !== fixedFree);
    for (const s2 of [-1, 1] as const) {
      const corners: [number, number][] = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ];
      const indices = corners.map(([c0, c1]) => {
        const v: Vec4 = [0, 0, 0, 0];
        v[axis] = sign;
        v[fixedFree] = s2;
        v[others[0]] = c0;
        v[others[1]] = c1;
        let idx = 0;
        if (v[0] > 0) idx |= 1;
        if (v[1] > 0) idx |= 2;
        if (v[2] > 0) idx |= 4;
        if (v[3] > 0) idx |= 8;
        return idx;
      });
      faces.push(indices);
    }
  }
  return faces;
}

const CELL_FACES = CELL_SPECS.map((spec) => getCellFaces(spec.axis, spec.sign));

// Multi-plane autonomous 4D rotation (XW, YW, ZW, XZ, YZ) — zero mouse-axis distortion
function rotate4D(
  v: Vec4,
  angleXW: number,
  angleYW: number,
  angleZW: number,
  angleXZ: number,
  angleYZ: number
): Vec4 {
  let [x, y, z, w] = v;

  const cosXW = Math.cos(angleXW);
  const sinXW = Math.sin(angleXW);
  [x, w] = [x * cosXW - w * sinXW, x * sinXW + w * cosXW];

  const cosYW = Math.cos(angleYW);
  const sinYW = Math.sin(angleYW);
  [y, w] = [y * cosYW - w * sinYW, y * sinYW + w * cosYW];

  const cosZW = Math.cos(angleZW);
  const sinZW = Math.sin(angleZW);
  [z, w] = [z * cosZW - w * sinZW, z * sinZW + w * cosZW];

  const cosXZ = Math.cos(angleXZ);
  const sinXZ = Math.sin(angleXZ);
  [x, z] = [x * cosXZ - z * sinXZ, x * sinXZ + z * cosXZ];

  const cosYZ = Math.cos(angleYZ);
  const sinYZ = Math.sin(angleYZ);
  [y, z] = [y * cosYZ - z * sinYZ, y * sinYZ + z * cosYZ];

  return [x, y, z, w];
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mixRgb(
  from: [number, number, number],
  to: [number, number, number],
  t: number,
  alpha: number
): string {
  const clamped = Math.max(0, Math.min(1, t));
  const r = Math.round(lerp(from[0], to[0], clamped));
  const g = Math.round(lerp(from[1], to[1], clamped));
  const b = Math.round(lerp(from[2], to[2], clamped));
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

// Deterministic internal bokeh micro-particles (no random flicker, bounded strictly inside HUD)
const BOKEH_PARTICLES = Array.from({ length: 24 }, (_, idx) => {
  const seed = (idx + 1) * 1.6180339;
  return {
    angleOffset: (seed * Math.PI * 2) % (Math.PI * 2),
    radiusRatio: 0.24 + ((idx * 17) % 62) / 100,
    speed: 0.14 + ((idx * 7) % 12) * 0.025,
    size: 0.9 + ((idx * 11) % 10) * 0.18,
    phase: idx * 0.87,
    hueGroup: idx % 3,
  };
});

export function TesseractCanvas({
  theme,
  motionPaused,
  activeCell,
  hoveredCell,
  ariaLabel,
  fallbackLabel,
  onCoreClick,
  className = '',
  bgCoreScreenRef,
  emergenceStateRef,
  emergenceReplayKey = 0,
  holdEmergence = false,
}: TesseractCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const motionRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgCoreScreenRefHolder = useRef(bgCoreScreenRef);
  const emergenceStateRefHolder = useRef(emergenceStateRef);
  const prevHoldRef = useRef(holdEmergence);
  const [canvasFailed, setCanvasFailed] = useState(false);

  useEffect(() => {
    bgCoreScreenRefHolder.current = bgCoreScreenRef;
  }, [bgCoreScreenRef]);

  useEffect(() => {
    emergenceStateRefHolder.current = emergenceStateRef;
  }, [emergenceStateRef]);

  const stateRef = useRef({
    time: 0,
    angleXW: 0.42,
    angleYW: 0.28,
    angleZW: 0.12,
    hudAngle: 0,
    pulsePhase: 0,
    clickRipple: 0,
    inView: true,
    tabVisible: true,
    theme,
    highlightCell: activeCell,
    emergenceElapsed: 0,
    emergenceActive: !holdEmergence,
    holdEmergence,
    lockFired: false,
  });

  useEffect(() => {
    stateRef.current.theme = theme;
  }, [theme]);

  useEffect(() => {
    const wasHeld = prevHoldRef.current;
    prevHoldRef.current = holdEmergence;
    stateRef.current.holdEmergence = holdEmergence;
    if (holdEmergence) {
      stateRef.current.emergenceElapsed = 0;
      stateRef.current.emergenceActive = false;
      stateRef.current.lockFired = false;
      if (motionRef.current) {
        motionRef.current.style.opacity = '0';
      }
      if (emergenceStateRefHolder.current?.current) {
        emergenceStateRefHolder.current.current.active = false;
        emergenceStateRefHolder.current.current.progress = 0;
      }
    } else if (wasHeld && !motionPaused) {
      stateRef.current.emergenceElapsed = 0;
      stateRef.current.emergenceActive = true;
      stateRef.current.lockFired = false;
      stateRef.current.clickRipple = 0;
    }
  }, [holdEmergence, motionPaused]);

  useEffect(() => {
    if (emergenceReplayKey > 0 && !motionPaused && !holdEmergence) {
      stateRef.current.emergenceElapsed = 0;
      stateRef.current.emergenceActive = true;
      stateRef.current.lockFired = false;
      stateRef.current.clickRipple = 0;
    }
  }, [emergenceReplayKey, motionPaused, holdEmergence]);

  useEffect(() => {
    const prev = stateRef.current.highlightCell;
    const next = hoveredCell ?? activeCell;
    stateRef.current.highlightCell = next;
    if (prev !== next) {
      stateRef.current.clickRipple = Math.max(stateRef.current.clickRipple, 0.55);
    }
  }, [activeCell, hoveredCell]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas || motionPaused || canvasFailed) {
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setCanvasFailed(true);
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const size = Math.max(220, Math.floor(Math.min(rect.width, rect.height)));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(size * dpr);
      canvas.height = Math.floor(size * dpr);
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        stateRef.current.inView = entry ? entry.isIntersecting : true;
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(container);

    const handleVisibility = () => {
      stateRef.current.tabVisible = !document.hidden;
      lastTime = performance.now();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    // Dark mode: Unified Obsidian Sanctum (Amber-Gold + Solar Champagne + Arc Ice-Cyan)
    const farDark: [number, number, number] = [230, 173, 74];
    const midDark: [number, number, number] = [168, 228, 236];
    const nearDark: [number, number, number] = [100, 219, 226];
    const accentDark: [number, number, number] = [244, 209, 139];

    // Eye-friendly Light mode: Warm Alabaster & Antique Brass + Deep Slate-Teal
    const farLight: [number, number, number] = [155, 108, 34];
    const midLight: [number, number, number] = [44, 79, 110];
    const nearLight: [number, number, number] = [27, 85, 99];
    const accentLight: [number, number, number] = [122, 85, 40];

    const hexPts: [number, number][] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      hexPts.push([Math.cos(a), Math.sin(a)]);
    }

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const s = stateRef.current;
      if (s.inView && s.tabVisible) {
        if (s.holdEmergence) {
          if (motionRef.current) motionRef.current.style.opacity = '0';
          rafId = requestAnimationFrame(drawFrame);
          return;
        }
        s.time += dt;

        // Advance 4D emergence timeline from background tesseract core
        let emP = 1;
        if (s.emergenceActive) {
          s.emergenceElapsed += dt;
          emP = clamp01(s.emergenceElapsed / EMERGENCE_DURATION);
          if (emP >= 0.78 && !s.lockFired) {
            s.lockFired = true;
            s.clickRipple = Math.max(s.clickRipple, 0.9);
          }
          if (emP >= 1) {
            s.emergenceActive = false;
            emP = 1;
          }
        }

        // Progressive mechanical/holographic unfold envelopes
        const coreFactor = easeOutCubic(emP / 0.26);
        const tesseractFactor = easeOutCubic((emP - 0.08) / 0.48);
        const coilFactor = easeOutCubic((emP - 0.3) / 0.42);
        const hudFactor = easeOutCubic((emP - 0.45) / 0.45);
        const spinSurge = Math.pow(1 - emP, 2) * 3.8;

        // Lively autonomous Lissajous 4D orbital motion & gentle drift (+ emergence spin surge)
        s.angleXW += dt * (0.52 + spinSurge * 0.95);
        s.angleYW += dt * (0.36 + spinSurge * 0.78);
        s.angleZW += dt * (0.24 + spinSurge * 0.62);
        s.hudAngle += dt * (0.24 + spinSurge * 0.48);
        s.pulsePhase += dt * 2.4;
        if (s.clickRipple > 0) {
          s.clickRipple = Math.max(0, s.clickRipple - dt * 1.15);
        }

        // Sync flying transform of the Arc Reactor from background core -> hero anchor slot
        const motionEl = motionRef.current;
        const anchorRect = container.getBoundingClientRect();
        const targetX = anchorRect.left + anchorRect.width * 0.5;
        const targetY = anchorRect.top + anchorRect.height * 0.5;
        const liveCore = bgCoreScreenRefHolder.current?.current;
        const originX = liveCore?.ready ? liveCore.x : window.innerWidth * 0.5;
        const originY = liveCore?.ready ? liveCore.y : window.innerHeight * 0.44;
        const emTarget = emergenceStateRefHolder.current?.current;

        if (s.emergenceActive && emP < 1 && motionEl) {
          const flightRaw = clamp01((emP - 0.14) / 0.66);
          const flightT = easeInOutCubic(flightRaw);
          const dist = Math.hypot(targetX - originX, targetY - originY);
          const arcLift = -Math.sin(flightT * Math.PI) * Math.min(72, dist * 0.22);
          const currentX = lerp(originX, targetX, flightT);
          const currentY = lerp(originY, targetY, flightT) + arcLift;
          const dx = currentX - targetX;
          const dy = currentY - targetY;

          // Scale bursts subtly outward from the core with gentle overshoot before docking
          const scaleT = clamp01((emP - 0.04) / 0.78);
          const currentScale = 0.14 + easeOutBack(scaleT) * 0.86;
          const appearOpacity = easeOutCubic(emP / 0.16);

          motionEl.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${currentScale.toFixed(4)})`;
          motionEl.style.opacity = appearOpacity.toFixed(3);
          motionEl.style.willChange = 'transform, opacity';

          if (emTarget) {
            emTarget.active = true;
            emTarget.progress = emP;
            emTarget.originX = originX;
            emTarget.originY = originY;
            emTarget.targetX = targetX;
            emTarget.targetY = targetY;
            emTarget.currentX = currentX;
            emTarget.currentY = currentY;
            emTarget.currentScale = currentScale;
          }
        } else if (motionEl) {
          motionEl.style.transform = '';
          motionEl.style.opacity = '1';
          motionEl.style.willChange = '';
          if (emTarget && emTarget.active) {
            emTarget.active = false;
            emTarget.progress = 1;
          }
        }

        const width = anchorRect.width || 440;
        const height = anchorRect.height || 440;
        const minDim = Math.min(width, height);
        const cx = width / 2;
        const cy = height / 2;

        // Generous internal safety margin so every ring, wave, trail, particle, drift, and 4D vertex stays strictly unclipped
        const hudRadius = minDim * 0.4;
        const cubeTargetMaxR = hudRadius * 0.64 * (0.25 + 0.75 * tesseractFactor);

        const isDark = s.theme === 'dark';
        const farColor = isDark ? farDark : farLight;
        const midColor = isDark ? midDark : midLight;
        const nearColor = isDark ? nearDark : nearLight;
        const accentColor = isDark ? accentDark : accentLight;
        const pulse = 0.5 + 0.5 * Math.sin(s.pulsePhase);

        ctx.clearRect(0, 0, width, height);

        // 1. Animated Volumetric Emissive Bloom + Soft Rotating God-Ray Cones
        const bloomR = minDim * 0.47;
        const flareBoost = s.emergenceActive ? Math.pow(1 - emP, 1.8) * 0.14 : 0;
        const glow = ctx.createRadialGradient(cx, cy, hudRadius * 0.03, cx, cy, bloomR);
        if (isDark) {
          glow.addColorStop(0, `rgba(240, 250, 252, ${(0.24 + pulse * 0.08 + flareBoost).toFixed(3)})`);
          glow.addColorStop(0.24, `rgba(100, 219, 226, ${(0.16 + pulse * 0.04 + flareBoost * 0.5).toFixed(3)})`);
          glow.addColorStop(0.56, `rgba(230, 173, 74, ${(0.075 + pulse * 0.025).toFixed(3)})`);
          glow.addColorStop(0.84, 'rgba(166, 111, 52, 0.022)');
          glow.addColorStop(1, 'rgba(6, 9, 20, 0)');
        } else {
          glow.addColorStop(0, `rgba(27, 85, 99, ${(0.17 + pulse * 0.04 + flareBoost * 0.4).toFixed(3)})`);
          glow.addColorStop(0.38, 'rgba(44, 79, 110, 0.075)');
          glow.addColorStop(0.68, 'rgba(155, 108, 34, 0.045)');
          glow.addColorStop(1, 'rgba(245, 242, 235, 0)');
        }
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy, bloomR, 0, Math.PI * 2);
        ctx.fill();

        // 1B. Delicate counter-rotating volumetric light rays radiating from core
        ctx.save();
        ctx.translate(cx, cy);
        const rayCount = 8;
        const rayAlphaBase = (isDark ? 0.055 : 0.03) * (0.78 + pulse * 0.32 + flareBoost * 3.0);
        for (let rIdx = 0; rIdx < rayCount; rIdx++) {
          const isWarm = rIdx % 2 === 0;
          const dir = isWarm ? 1 : -1;
          const ang = (rIdx / rayCount) * Math.PI * 2 + s.time * 0.14 * dir;
          const spread = isWarm ? 0.16 : 0.11;
          const rayLen = bloomR * (isWarm ? 0.94 : 0.82);
          const rayGrad = ctx.createLinearGradient(0, 0, Math.cos(ang) * rayLen, Math.sin(ang) * rayLen);
          const rgb = isWarm ? farColor : nearColor;
          rayGrad.addColorStop(0, mixRgb(rgb, rgb, 1, rayAlphaBase * 1.45));
          rayGrad.addColorStop(0.5, mixRgb(rgb, rgb, 1, rayAlphaBase * 0.55));
          rayGrad.addColorStop(1, mixRgb(rgb, rgb, 1, 0));
          ctx.fillStyle = rayGrad;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, rayLen, ang - spread, ang + spread);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // 1C. Incoming light streaks converging INTO the Arc Reactor core + lock-on sacred geometry flash during emergence
        if (s.emergenceActive && emP < 1) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.lineCap = 'round';

          // Inward photon streaks feeding the core housing (emP: 0.0 -> 0.72)
          if (emP < 0.76) {
            const feedT = clamp01(emP / 0.76);
            for (let k = 0; k < 12; k++) {
              const delay = (k % 4) * 0.06;
              const st = clamp01((feedT - delay) / 0.62);
              if (st <= 0 || st >= 1) continue;
              const ang = (k / 12) * Math.PI * 2 + feedT * 0.65;
              const rHead = hudRadius * (0.98 - Math.pow(st, 2.2) * 0.84);
              const rTail = Math.min(hudRadius * 1.05, rHead + hudRadius * 0.28 * (1 - st * 0.35));
              const alpha = Math.sin(st * Math.PI) * (isDark ? 0.78 : 0.48);
              const rgb = k % 2 === 0 ? farColor : nearColor;
              const g = ctx.createLinearGradient(
                Math.cos(ang) * rTail,
                Math.sin(ang) * rTail,
                Math.cos(ang) * rHead,
                Math.sin(ang) * rHead
              );
              g.addColorStop(0, mixRgb(rgb, rgb, 1, 0));
              g.addColorStop(1, mixRgb(rgb, midColor, 0.55, alpha));
              ctx.strokeStyle = g;
              ctx.lineWidth = k % 3 === 0 ? 2.2 : 1.45;
              ctx.beginPath();
              ctx.moveTo(Math.cos(ang) * rTail, Math.sin(ang) * rTail);
              ctx.lineTo(Math.cos(ang) * rHead, Math.sin(ang) * rHead);
              ctx.stroke();
            }
          }

          // Crisp rotating dual-hex lock flash snapping around the core on arrival (emP: 0.52 -> 0.98)
          if (emP > 0.52) {
            const lk = clamp01((emP - 0.52) / 0.46);
            const lkFade = Math.sin(lk * Math.PI);
            const lkR = hudRadius * (0.86 - easeOutCubic(lk) * 0.38);
            ctx.rotate(lk * Math.PI * 0.5);
            ctx.strokeStyle = mixRgb(farColor, midColor, lk, lkFade * (isDark ? 0.68 : 0.42));
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            hexPts.forEach(([hx, hy], idx) => {
              if (idx === 0) ctx.moveTo(hx * lkR, hy * lkR);
              else ctx.lineTo(hx * lkR, hy * lkR);
            });
            ctx.closePath();
            ctx.stroke();

            ctx.rotate(Math.PI / 6 - lk * Math.PI);
            const lkR2 = lkR * 0.78;
            ctx.strokeStyle = mixRgb(nearColor, nearColor, 1, lkFade * (isDark ? 0.58 : 0.36));
            ctx.lineWidth = 1.15;
            ctx.beginPath();
            hexPts.forEach(([hx, hy], idx) => {
              if (idx === 0) ctx.moveTo(hx * lkR2, hy * lkR2);
              else ctx.lineTo(hx * lkR2, hy * lkR2);
            });
            ctx.closePath();
            ctx.stroke();
          }
          ctx.restore();
        }

        // 2. Ambient orbiting depth bokeh particles inside HUD envelope
        for (const bp of BOKEH_PARTICLES) {
          const ang = bp.angleOffset + s.time * bp.speed * (bp.hueGroup === 1 ? -1 : 1);
          const wobble = Math.sin(s.time * 1.1 + bp.phase) * hudRadius * 0.035;
          const r = hudRadius * bp.radiusRatio + wobble;
          const px = cx + Math.cos(ang) * r;
          const py = cy + Math.sin(ang) * r;
          const alpha = (0.25 + 0.5 * (0.5 + 0.5 * Math.sin(s.time * 1.8 + bp.phase))) * (isDark ? 0.55 : 0.32);
          const col = bp.hueGroup === 0 ? nearColor : bp.hueGroup === 1 ? farColor : accentColor;
          ctx.fillStyle = mixRgb(col, col, 1, alpha);
          ctx.beginPath();
          ctx.arc(px, py, bp.size, 0, Math.PI * 2);
          ctx.fill();
        }

        // 3. Expanding harmonic shockwave rings on click or active-cell transition
        if (s.clickRipple > 0) {
          const ripProgress = 1 - s.clickRipple;
          const ripR1 = hudRadius * 0.12 + ripProgress * hudRadius * 0.84;
          ctx.strokeStyle = mixRgb(nearColor, midColor, ripProgress, s.clickRipple * (isDark ? 0.62 : 0.42));
          ctx.lineWidth = 2.2 * s.clickRipple + 0.5;
          ctx.beginPath();
          ctx.arc(cx, cy, ripR1, 0, Math.PI * 2);
          ctx.stroke();

          if (ripProgress > 0.12) {
            const ripR2 = hudRadius * 0.08 + (ripProgress - 0.12) * hudRadius * 0.72;
            ctx.strokeStyle = mixRgb(farColor, farColor, 1, s.clickRipple * (isDark ? 0.4 : 0.28));
            ctx.lineWidth = 1.2 * s.clickRipple + 0.4;
            ctx.beginPath();
            ctx.arc(cx, cy, ripR2, 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        // 4. Mark LXXXV Advanced Motion Graphics HUD (progressive radial deploy during emergence)
        ctx.save();
        ctx.translate(cx, cy);
        ctx.globalAlpha = hudFactor;
        ctx.scale(0.68 + 0.32 * hudFactor, 0.68 + 0.32 * hudFactor);

        // Dual sweeping holographic radar sectors (opposing frequencies)
        const drawSweep = (baseAngle: number, spanCount: number, rMax: number, color: [number, number, number], maxAlpha: number) => {
          for (let step = 0; step < spanCount; step++) {
            const a0 = baseAngle - step * 0.085;
            const a1 = baseAngle - (step + 1) * 0.085;
            const alpha = (1 - step / spanCount) * maxAlpha;
            ctx.fillStyle = mixRgb(color, color, 1, alpha);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.arc(0, 0, rMax, a1, a0);
            ctx.closePath();
            ctx.fill();
          }
          ctx.strokeStyle = mixRgb(color, color, 1, maxAlpha * 4.2);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(baseAngle) * rMax, Math.sin(baseAngle) * rMax);
          ctx.stroke();
        };

        drawSweep(s.hudAngle * 1.35, 9, hudRadius * 0.9, nearColor, isDark ? 0.062 : 0.042);
        drawSweep(-s.hudAngle * 0.85 + Math.PI, 6, hudRadius * 0.76, farColor, isDark ? 0.038 : 0.028);

        // Polar harmonic waveform equalizer ring (64 oscillating radial telemetry bars)
        const barCount = 64;
        const waveBaseR = hudRadius * 0.815;
        ctx.lineWidth = 1.25;
        for (let i = 0; i < barCount; i++) {
          const a = (i / barCount) * Math.PI * 2 + s.hudAngle * 0.25;
          const harm =
            Math.sin(i * 0.45 + s.time * 2.4) * 0.5 +
            Math.cos(i * 0.9 - s.time * 1.7) * 0.32 +
            Math.sin(i * 0.2 + s.time * 1.1) * 0.18;
          const len = hudRadius * (0.014 + Math.abs(harm) * 0.032);
          const isGold = i % 8 === 0;
          ctx.strokeStyle = isGold
            ? mixRgb(farColor, farColor, 1, isDark ? 0.58 : 0.42)
            : mixRgb(nearColor, midColor, Math.abs(harm), isDark ? 0.32 : 0.22);
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * (waveBaseR - len * 0.4), Math.sin(a) * (waveBaseR - len * 0.4));
          ctx.lineTo(Math.cos(a) * (waveBaseR + len), Math.sin(a) * (waveBaseR + len));
          ctx.stroke();
        }

        // Outer calibration ring (96 micro-ticks)
        ctx.save();
        ctx.rotate(s.hudAngle * 0.3);
        ctx.strokeStyle = mixRgb(nearColor, nearColor, 1, isDark ? 0.16 : 0.13);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, hudRadius * 0.99, 0, Math.PI * 2);
        ctx.stroke();

        for (let i = 0; i < 96; i++) {
          const a = (i / 96) * Math.PI * 2;
          const isCardinal = i % 24 === 0;
          const isMajor = i % 8 === 0;
          const rIn = hudRadius * (isCardinal ? 0.905 : isMajor ? 0.935 : 0.962);
          const rOut = hudRadius * (isCardinal ? 1.0 : isMajor ? 0.99 : 0.982);
          ctx.strokeStyle = isCardinal
            ? mixRgb(farColor, farColor, 1, isDark ? 0.8 : 0.65)
            : isMajor
              ? mixRgb(nearColor, nearColor, 1, isDark ? 0.48 : 0.34)
              : mixRgb(midColor, midColor, 1, isDark ? 0.16 : 0.12);
          ctx.lineWidth = isCardinal ? 1.8 : isMajor ? 1.25 : 0.8;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
          ctx.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
          ctx.stroke();
        }
        ctx.restore();

        // Counter-rotating segmented Mark 85 Gold Harmonic Arcs + inner dual brackets
        ctx.save();
        ctx.rotate(-s.hudAngle * 0.72);
        const goldArcs: [number, number][] = [
          [0.08, 0.82],
          [1.62, 2.38],
          [3.18, 3.92],
          [4.75, 5.42],
        ];
        ctx.strokeStyle = mixRgb(farColor, farColor, 1, isDark ? 0.56 : 0.44);
        ctx.lineWidth = 2.1;
        for (const [start, end] of goldArcs) {
          ctx.beginPath();
          ctx.arc(0, 0, hudRadius * 0.89, start, end);
          ctx.stroke();
        }
        ctx.strokeStyle = mixRgb(nearColor, nearColor, 1, isDark ? 0.28 : 0.22);
        ctx.lineWidth = 1;
        for (const [start, end] of goldArcs) {
          ctx.beginPath();
          ctx.arc(0, 0, hudRadius * 0.922, start + 0.12, end - 0.12);
          ctx.stroke();
        }
        ctx.restore();

        ctx.restore();

        // Inner Arc-Reactor Coil Ring & Double Hex Lattice (deploys ahead of outer HUD)
        ctx.save();
        ctx.translate(cx, cy);
        ctx.globalAlpha = coilFactor;
        const coilDeployScale = 0.5 + 0.5 * coilFactor;
        ctx.scale(coilDeployScale, coilDeployScale);

        ctx.save();
        ctx.rotate(s.hudAngle * 0.58);
        const totalCoils = 12;
        const activeCoil = (s.highlightCell - 1) % totalCoils;
        for (let i = 0; i < totalCoils; i++) {
          const a0 = (i / totalCoils) * Math.PI * 2 + 0.06;
          const a1 = ((i + 1) / totalCoils) * Math.PI * 2 - 0.06;
          const isLit = i === activeCoil || i === (activeCoil + 6) % totalCoils;
          ctx.strokeStyle = isLit
            ? mixRgb(farColor, farColor, 1, isDark ? 0.92 : 0.82)
            : mixRgb(nearColor, nearColor, 1, isDark ? 0.28 : 0.22);
          ctx.lineWidth = isLit ? 3.8 : 2.1;
          ctx.beginPath();
          ctx.arc(0, 0, hudRadius * 0.755, a0, a1);
          ctx.stroke();
        }
        ctx.restore();

        // Counter-rotating Nanotech Double Hexagonal Lattice
        ctx.save();
        ctx.rotate(-s.hudAngle * 0.42);
        const hexR = hudRadius * 0.625;
        ctx.strokeStyle = mixRgb(nearColor, nearColor, 1, isDark ? 0.14 : 0.1);
        ctx.lineWidth = 1;
        ctx.beginPath();
        hexPts.forEach(([hx, hy], idx) => {
          if (idx === 0) ctx.moveTo(hx * hexR, hy * hexR);
          else ctx.lineTo(hx * hexR, hy * hexR);
        });
        ctx.closePath();
        ctx.stroke();

        ctx.rotate(Math.PI / 6 + s.hudAngle * 0.78);
        const hexInnerR = hudRadius * 0.49;
        ctx.strokeStyle = mixRgb(farColor, farColor, 1, isDark ? 0.13 : 0.09);
        ctx.setLineDash([5, 6]);
        ctx.beginPath();
        hexPts.forEach(([hx, hy], idx) => {
          if (idx === 0) ctx.moveTo(hx * hexInnerR, hy * hexInnerR);
          else ctx.lineTo(hx * hexInnerR, hy * hexInnerR);
        });
        ctx.closePath();
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        ctx.restore();

        // 5. Three Autonomous 3D Gyroscopic Orbital Tracks + Tapered Comet Spline Trails
        ctx.save();
        ctx.globalAlpha = hudFactor;
        const orbits = [
          {
            rx: hudRadius * 0.92,
            ry: hudRadius * 0.28,
            tilt: 0.42 + s.hudAngle * 0.22,
            color: mixRgb(nearColor, nearColor, 1, isDark ? 0.22 : 0.16),
            nodeColor: nearColor,
            speed: 1.05,
            dash: [7, 6],
          },
          {
            rx: hudRadius * 0.86,
            ry: hudRadius * 0.23,
            tilt: -0.68 - s.hudAngle * 0.28,
            color: mixRgb(farColor, farColor, 1, isDark ? 0.21 : 0.16),
            nodeColor: farColor,
            speed: -1.3,
            dash: [4, 7],
          },
          {
            rx: hudRadius * 0.78,
            ry: hudRadius * 0.37,
            tilt: 1.52 - s.hudAngle * 0.16,
            color: mixRgb(accentColor, accentColor, 1, isDark ? 0.16 : 0.13),
            nodeColor: accentColor,
            speed: 0.78,
            dash: [3, 9],
          },
        ];

        for (const o of orbits) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(o.tilt);
          ctx.strokeStyle = o.color;
          ctx.lineWidth = 1;
          ctx.setLineDash(o.dash);
          ctx.beginPath();
          ctx.ellipse(0, 0, o.rx, o.ry, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          // Tapered luminous comet tail following satellite node
          const satAngle = s.time * o.speed * 0.85;
          const tailSteps = 12;
          const dir = o.speed > 0 ? -1 : 1;
          for (let k = 0; k < tailSteps; k++) {
            const a0 = satAngle + dir * (k * 0.065);
            const a1 = satAngle + dir * ((k + 1) * 0.065);
            const fade = 1 - k / tailSteps;
            ctx.strokeStyle = mixRgb(o.nodeColor, midColor, fade, fade * (isDark ? 0.72 : 0.48));
            ctx.lineWidth = fade * 2.6 + 0.3;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a0) * o.rx, Math.sin(a0) * o.ry);
            ctx.lineTo(Math.cos(a1) * o.rx, Math.sin(a1) * o.ry);
            ctx.stroke();
          }

          // Luminous orbital satellite node
          const sx = Math.cos(satAngle) * o.rx;
          const sy = Math.sin(satAngle) * o.ry;
          ctx.fillStyle = mixRgb(o.nodeColor, o.nodeColor, 1, isDark ? 0.3 : 0.2);
          ctx.beginPath();
          ctx.arc(sx, sy, 5.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = mixRgb(o.nodeColor, o.nodeColor, 1, isDark ? 0.96 : 0.88);
          ctx.beginPath();
          ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        ctx.restore();

        // 6. Central Mark LXXXV Arc Reactor Energy Housing (ignites first from the background core)
        ctx.save();
        ctx.translate(cx, cy);
        ctx.globalAlpha = coreFactor;
        const coreR = hudRadius * (0.145 + pulse * 0.016) * (0.45 + 0.55 * coreFactor);
        const coreGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, coreR * 2.5);
        if (isDark) {
          coreGrad.addColorStop(0, 'rgba(244, 254, 255, 0.96)');
          coreGrad.addColorStop(0.28, 'rgba(92, 225, 230, 0.7)');
          coreGrad.addColorStop(0.6, 'rgba(245, 185, 66, 0.14)');
          coreGrad.addColorStop(1, 'rgba(92, 225, 230, 0)');
        } else {
          coreGrad.addColorStop(0, 'rgba(252, 251, 248, 0.94)');
          coreGrad.addColorStop(0.32, 'rgba(42, 123, 136, 0.36)');
          coreGrad.addColorStop(0.68, 'rgba(158, 110, 36, 0.12)');
          coreGrad.addColorStop(1, 'rgba(42, 123, 136, 0)');
        }
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(0, 0, coreR * 2.5, 0, Math.PI * 2);
        ctx.fill();

        // Outer spinning nanotech hex core housing
        ctx.save();
        ctx.rotate(s.hudAngle * 0.8);
        ctx.strokeStyle = mixRgb(farColor, farColor, 1, isDark ? 0.58 : 0.48);
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        hexPts.forEach(([hx, hy], idx) => {
          const r = coreR * 1.48;
          if (idx === 0) ctx.moveTo(hx * r, hy * r);
          else ctx.lineTo(hx * r, hy * r);
        });
        ctx.closePath();
        ctx.stroke();
        ctx.restore();

        // Iconic Mark 85 inverted plasma triangle
        ctx.strokeStyle = isDark ? 'rgba(235, 254, 255, 0.9)' : 'rgba(31, 42, 60, 0.62)';
        ctx.fillStyle = isDark ? 'rgba(92, 225, 230, 0.16)' : 'rgba(42, 123, 136, 0.16)';
        ctx.lineWidth = 1.55;
        ctx.beginPath();
        for (let k = 0; k < 3; k++) {
          const ang = (k / 3) * Math.PI * 2 + Math.PI / 2;
          const px = Math.cos(ang) * coreR * 1.08;
          const py = Math.sin(ang) * coreR * 1.08;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isDark ? '#F2FEFF' : '#1F2A3C';
        ctx.beginPath();
        ctx.arc(0, 0, coreR * 0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 7. Mathematically Bounded Autonomous 4D Tesseract Projection (W-axis unfolds from singularity)
        const d4 = lerp(2.2, 4.6, tesseractFactor);
        const d3 = lerp(4.0, 6.2, tesseractFactor);
        ctx.save();
        ctx.globalAlpha = Math.max(0.05, tesseractFactor);

        const rawProjected = VERTICES.map((v) => {
          const r = rotate4D(
            v,
            s.angleXW,
            s.angleYW,
            s.angleZW,
            0.35 + Math.sin(s.time * 0.18) * 0.24,
            0.25 + Math.cos(s.time * 0.14) * 0.2
          );
          const wScale = d4 / (d4 - r[3]);
          const x3 = r[0] * wScale;
          const y3 = r[1] * wScale;
          const z3 = r[2] * wScale;

          const zScale = d3 / (d3 - z3);
          const rx = x3 * zScale;
          const ry = y3 * zScale;
          const depthT = Math.max(0, Math.min(1, (r[3] + 1.85) / 3.7));
          return { rx, ry, rad: Math.hypot(rx, ry), depthT };
        });

        let maxRawR = 0.001;
        for (const p of rawProjected) {
          if (p.rad > maxRawR) maxRawR = p.rad;
        }
        const nominalScale = cubeTargetMaxR / 2.45;
        const fitScale = Math.min(nominalScale, cubeTargetMaxR / maxRawR);
        const cubeDriftX = Math.sin(s.time * 0.68) * (hudRadius * 0.065) + Math.cos(s.time * 0.37) * (hudRadius * 0.025);
        const cubeDriftY = Math.cos(s.time * 0.54) * (hudRadius * 0.055) + Math.sin(s.time * 0.89) * (hudRadius * 0.02);

        const projected = rawProjected.map((p) => ({
          x: cx + cubeDriftX + p.rx * fitScale,
          y: cy + cubeDriftY + p.ry * fitScale,
          depthT: p.depthT,
        }));

        // Active / hovered cell holographic face planes
        const cellIdx = Math.max(0, Math.min(7, s.highlightCell - 1));
        const faces = CELL_FACES[cellIdx];
        const faceHighlightSet = new Set<string>();

        for (const face of faces) {
          ctx.beginPath();
          ctx.moveTo(projected[face[0]].x, projected[face[0]].y);
          for (let k = 1; k < face.length; k++) {
            ctx.lineTo(projected[face[k]].x, projected[face[k]].y);
          }
          ctx.closePath();
          ctx.fillStyle = isDark
            ? 'rgba(92, 225, 230, 0.07)'
            : 'rgba(31, 78, 95, 0.055)';
          ctx.fill();

          for (let k = 0; k < face.length; k++) {
            const a = face[k];
            const b = face[(k + 1) % face.length];
            faceHighlightSet.add(a < b ? `${a}-${b}` : `${b}-${a}`);
          }
        }

        // Depth-sorted luminous edges with traveling data packets
        const sortedEdges = EDGES.map(([a, b], idx) => {
          const avgW = (projected[a].depthT + projected[b].depthT) * 0.5;
          const key = a < b ? `${a}-${b}` : `${b}-${a}`;
          return { a, b, idx, avgW, highlighted: faceHighlightSet.has(key) };
        }).sort((e1, e2) => e1.avgW - e2.avgW);

        ctx.lineCap = 'round';
        for (const edge of sortedEdges) {
          const pA = projected[edge.a];
          const pB = projected[edge.b];

          if (edge.highlighted || edge.avgW > 0.62) {
            ctx.strokeStyle = edge.highlighted
              ? mixRgb(nearColor, midColor, edge.avgW, isDark ? 0.22 : 0.11)
              : mixRgb(farColor, nearColor, edge.avgW, isDark ? 0.14 : 0.08);
            ctx.lineWidth = lerp(2.8, 5.2, edge.avgW);
            ctx.beginPath();
            ctx.moveTo(pA.x, pA.y);
            ctx.lineTo(pB.x, pB.y);
            ctx.stroke();
          }

          const grad = ctx.createLinearGradient(pA.x, pA.y, pB.x, pB.y);
          const alphaBase = lerp(0.32, isDark ? 0.96 : 0.86, edge.avgW);
          const alpha = edge.highlighted ? Math.min(1, alphaBase + 0.14) : alphaBase;
          grad.addColorStop(0, mixRgb(farColor, nearColor, pA.depthT, alpha));
          grad.addColorStop(1, mixRgb(farColor, nearColor, pB.depthT, alpha));

          ctx.strokeStyle = grad;
          ctx.lineWidth = lerp(0.95, 2.25, edge.avgW) + (edge.highlighted ? 0.55 : 0);
          ctx.beginPath();
          ctx.moveTo(pA.x, pA.y);
          ctx.lineTo(pB.x, pB.y);
          ctx.stroke();

          // Traveling nanotech energy pulse packets along active-cell & front-facing edges
          if (edge.highlighted || edge.idx % 5 === 0) {
            const flowT = (s.pulsePhase * 0.28 + edge.idx * 0.19) % 1;
            const px = lerp(pA.x, pB.x, flowT);
            const py = lerp(pA.y, pB.y, flowT);
            ctx.fillStyle = isDark ? 'rgba(235, 254, 255, 0.92)' : 'rgba(31, 42, 60, 0.72)';
            ctx.beginPath();
            ctx.arc(px, py, edge.highlighted ? 2.0 : 1.4, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 16 Luminous holographic nodes
        const sortedVerts = projected
          .map((p) => p)
          .sort((v1, v2) => v1.depthT - v2.depthT);

        for (const p of sortedVerts) {
          const radius = lerp(2.0, 4.1, p.depthT);
          ctx.fillStyle = mixRgb(farColor, nearColor, p.depthT, isDark ? 0.24 : 0.14);
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius * 2.15, 0, Math.PI * 2);
          ctx.fill();

          if (p.depthT > 0.65) {
            ctx.strokeStyle = isDark ? 'rgba(235, 254, 255, 0.55)' : 'rgba(31, 42, 60, 0.3)';
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.arc(p.x, p.y, radius * 1.45, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.fillStyle = mixRgb(farColor, nearColor, p.depthT, isDark ? 0.98 : 0.9);
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius * 0.35, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [motionPaused, canvasFailed]);

  const showStaticSvg = motionPaused || canvasFailed;

  const handleClick = () => {
    stateRef.current.clickRipple = 1;
    onCoreClick?.();
  };

  return (
    <div
      ref={containerRef}
      onClick={handleClick}
      className={`relative flex items-center justify-center w-full aspect-square max-w-[440px] mx-auto select-none overflow-visible ${
        onCoreClick ? 'cursor-pointer' : ''
      } ${className}`}
      role={onCoreClick ? 'button' : 'img'}
      tabIndex={onCoreClick ? 0 : undefined}
      onKeyDown={(e) => {
        if (onCoreClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          handleClick();
        }
      }}
      aria-label={showStaticSvg ? fallbackLabel : ariaLabel}
    >
      {/* Inner motion wrapper moves bloom + masked canvas together so emergence flight never clips */}
      <div
        ref={motionRef}
        className="relative w-full h-full flex items-center justify-center"
        style={showStaticSvg ? undefined : { opacity: 0 }}
      >
        {/* Seamless atmospheric bloom fading organically into the page gradient */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[26%] rounded-full blur-3xl opacity-85"
          style={{
            background:
              theme === 'dark'
                ? 'radial-gradient(circle, rgba(100,219,226,0.22) 0%, rgba(230,173,74,0.11) 38%, rgba(166,111,52,0.045) 58%, transparent 74%)'
                : 'radial-gradient(circle, rgba(27,85,99,0.14) 0%, rgba(155,108,34,0.075) 42%, rgba(122,85,40,0.03) 62%, transparent 76%)',
          }}
        />
        <div
          className="relative z-10 w-full h-full flex items-center justify-center"
          style={{
            maskImage: 'radial-gradient(circle, black 68%, transparent 100%)',
            WebkitMaskImage: 'radial-gradient(circle, black 68%, transparent 100%)',
          }}
        >
          {showStaticSvg ? (
            <StaticArcTesseractSvg theme={theme} activeCell={hoveredCell ?? activeCell} />
          ) : (
            <canvas ref={canvasRef} className="block w-full h-full bg-transparent" />
          )}
        </div>
      </div>
    </div>
  );
}

function StaticArcTesseractSvg({ theme, activeCell }: { theme: ThemeMode; activeCell: number }) {
  const isDark = theme === 'dark';
  const farStroke = isDark ? '#E6AD4A' : '#9B6C22';
  const nearStroke = isDark ? '#64DBE2' : '#1B5563';
  const bridgeStroke = isDark ? 'rgba(238,240,250,0.42)' : 'rgba(31,42,60,0.3)';

  return (
    <svg viewBox="0 0 420 420" fill="none" className="w-full h-full max-w-[420px]">
      <defs>
        <radialGradient id="arcStaticGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={isDark ? '#5CE1E6' : '#2A7B88'} stopOpacity={isDark ? '0.26' : '0.16'} />
          <stop offset="48%" stopColor={isDark ? '#F5B942' : '#9E6E24'} stopOpacity={isDark ? '0.09' : '0.06'} />
          <stop offset="100%" stopColor={isDark ? '#0A1240' : '#F4F2EC'} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="210" cy="210" r="192" fill="url(#arcStaticGlow)" />
      <circle cx="210" cy="210" r="168" stroke={nearStroke} strokeOpacity="0.28" strokeDasharray="4 6" />
      <circle cx="210" cy="210" r="154" stroke={farStroke} strokeOpacity="0.5" strokeWidth="1.8" strokeDasharray="56 32" />
      <circle cx="210" cy="210" r="134" stroke={nearStroke} strokeOpacity="0.28" strokeWidth="2.8" strokeDasharray="24 9" />
      <polygon
        points="210,104 302,157 302,263 210,316 118,263 118,157"
        stroke={nearStroke}
        strokeOpacity="0.16"
        strokeWidth="1"
      />
      <g stroke={farStroke} strokeWidth={activeCell === 2 ? 2.4 : 1.65} strokeOpacity="0.88">
        <polygon points="134,142 266,124 290,254 158,272" />
        <polygon points="150,168 250,154 270,264 170,278" strokeOpacity="0.5" />
        <line x1="134" y1="142" x2="150" y2="168" />
        <line x1="266" y1="124" x2="250" y2="154" />
        <line x1="290" y1="254" x2="270" y2="264" />
        <line x1="158" y1="272" x2="170" y2="278" />
      </g>
      <g stroke={nearStroke} strokeWidth={activeCell === 1 ? 2.5 : 2}>
        <polygon
          points="168,166 244,156 258,232 182,242"
          fill={isDark ? 'rgba(92,225,230,0.08)' : 'rgba(31,78,95,0.05)'}
        />
        <polygon points="180,186 234,178 244,240 190,248" strokeOpacity="0.78" />
        <line x1="168" y1="166" x2="180" y2="186" />
        <line x1="244" y1="156" x2="234" y2="178" />
        <line x1="258" y1="232" x2="244" y2="240" />
        <line x1="182" y1="242" x2="190" y2="248" />
      </g>
      <g stroke={bridgeStroke} strokeWidth="1.2">
        <line x1="134" y1="142" x2="168" y2="166" />
        <line x1="266" y1="124" x2="244" y2="156" />
        <line x1="290" y1="254" x2="258" y2="232" />
        <line x1="158" y1="272" x2="182" y2="242" />
      </g>
      <polygon
        points="210,186 231,198 231,222 210,234 189,222 189,198"
        stroke={farStroke}
        strokeOpacity="0.58"
        strokeWidth="1.2"
      />
      <polygon
        points="210,228 192,196 228,196"
        stroke={isDark ? '#EBFBFF' : '#1F2A3C'}
        strokeWidth="1.7"
        fill={isDark ? 'rgba(92,225,230,0.24)' : 'rgba(42,123,136,0.16)'}
      />
      <circle cx="210" cy="208" r="3.2" fill={isDark ? '#F2FEFF' : '#1F2A3C'} />
    </svg>
  );
}
