import { MutableRefObject, useEffect, useRef } from 'react';
import { ThemeMode } from '../data/types';

export interface CoreScreenPos {
  x: number;
  y: number;
  ready: boolean;
}

export interface EmergenceState {
  active: boolean;
  progress: number; // 0..1
  originX: number;
  originY: number;
  currentX: number;
  currentY: number;
  targetX: number;
  targetY: number;
  currentScale: number;
}

interface EmergencePortalFXProps {
  theme: ThemeMode;
  motionPaused: boolean;
  emergenceStateRef: MutableRefObject<EmergenceState>;
  bgCoreScreenRef: MutableRefObject<CoreScreenPos>;
}

const SPARK_COUNT = 34;
const SPARK_SEEDS = Array.from({ length: SPARK_COUNT }, (_, i) => {
  const g = (i + 1) * 1.6180339;
  return {
    angle: (g * Math.PI * 2) % (Math.PI * 2),
    tOffset: (i / SPARK_COUNT) * 0.68,
    speed: 0.72 + ((i * 7) % 10) * 0.08,
    spread: 20 + ((i * 13) % 14) * 5.6,
    size: 1.0 + ((i * 5) % 4) * 0.45,
    isGold: i % 2 === 0,
  };
});

// 18 spiral converging light streams sucked into the background tesseract core
const IMPLOSION_STREAMS = Array.from({ length: 18 }, (_, i) => ({
  baseAngle: (i / 18) * Math.PI * 2 + ((i % 3) - 1) * 0.09,
  radiusScale: 0.78 + ((i * 11) % 7) * 0.075,
  swirl: (i % 2 === 0 ? 1 : -1) * (0.42 + (i % 4) * 0.14),
  delay: (i % 6) * 0.032,
  isGold: i % 2 === 0,
  width: 1.0 + (i % 3) * 0.55,
}));

// 12 radial photon beams converging INTO the docking hero Arc Reactor
const LOCKON_STREAMS = Array.from({ length: 12 }, (_, i) => ({
  angle: (i / 12) * Math.PI * 2,
  lenMul: 1.0 + (i % 3) * 0.18,
  delay: (i % 4) * 0.028,
  isGold: i % 3 === 0,
}));

function quadPoint(
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  t: number
): [number, number] {
  const inv = 1 - t;
  return [
    inv * inv * x0 + 2 * inv * t * cx + t * t * x1,
    inv * inv * y0 + 2 * inv * t * cy + t * t * y1,
  ];
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - clamp01(t), 3);
}

function easeInCubic(t: number): number {
  const x = clamp01(t);
  return x * x * x;
}

function drawEchoHex(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  stroke: string,
  lineWidth: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;

  ctx.strokeRect(-r, -r, r * 2, r * 2);

  ctx.rotate(Math.PI / 4 + rot * 0.6);
  const ir = r * 0.64;
  ctx.strokeRect(-ir, -ir, ir * 2, ir * 2);

  ctx.rotate(-(Math.PI / 4 + rot * 0.6));
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const b = a + Math.PI / 4 + rot * 0.6;
    ctx.moveTo(Math.cos(a) * r * Math.SQRT2, Math.sin(a) * r * Math.SQRT2);
    ctx.lineTo(Math.cos(b) * ir * Math.SQRT2, Math.sin(b) * ir * Math.SQRT2);
  }
  ctx.stroke();
  ctx.restore();
}

function drawSacredStar(
  ctx: CanvasRenderingContext2D,
  r: number,
  sides: number,
  stroke: string,
  lineWidth: number
) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  for (let offset = 0; offset < 2; offset++) {
    ctx.beginPath();
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2 + offset * (Math.PI / sides);
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
}

export function EmergencePortalFX({
  theme,
  motionPaused,
  emergenceStateRef,
  bgCoreScreenRef,
}: EmergencePortalFXProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const themeRef = useRef<ThemeMode>(theme);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    if (motionPaused) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let rafId = 0;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });

    const draw = (now: number) => {
      ctx.clearRect(0, 0, width, height);
      const em = emergenceStateRef.current;
      const core = bgCoreScreenRef.current;

      if (em.active && em.progress < 1) {
        const p = clamp01(em.progress);
        const isDark = themeRef.current === 'dark';

        const ox = core.ready ? core.x : em.originX;
        const oy = core.ready ? core.y : em.originY;
        const tx = em.currentX;
        const ty = em.currentY;
        const maxSpan = Math.min(width, height) * 0.56;

        const dist = Math.hypot(tx - ox, ty - oy);
        const midX = (ox + tx) * 0.5;
        const midY = (oy + ty) * 0.5 - Math.min(72, dist * 0.22);

        // Unified Filmic Obsidian Sanctum & Warm Alabaster Brass Palette
        const goldRgb = isDark ? '230, 173, 74' : '155, 108, 34';
        const cyanRgb = isDark ? '100, 219, 226' : '27, 85, 99';
        const softWhiteRgb = isDark ? '248, 236, 206' : '26, 34, 48';

        // 0. Incoming Spiral Light Convergence pulled INTO the background tesseract core (p: 0.0 -> 0.44)
        if (p < 0.48) {
          ctx.save();
          ctx.lineCap = 'round';
          for (const st of IMPLOSION_STREAMS) {
            const local = clamp01((p - st.delay) / 0.32);
            if (local <= 0 || local >= 1) continue;
            const headT = easeInCubic(local);
            const tailT = Math.max(0, headT - 0.34);
            const startR = maxSpan * st.radiusScale;
            const rgb = st.isGold ? goldRgb : cyanRgb;
            const alpha = Math.sin(local * Math.PI) * (isDark ? 0.68 : 0.42);

            const steps = 10;
            for (let k = 0; k < steps; k++) {
              const s0 = tailT + (headT - tailT) * (k / steps);
              const s1 = tailT + (headT - tailT) * ((k + 1) / steps);
              const r0 = startR * (1 - s0);
              const r1 = startR * (1 - s1);
              const a0 = st.baseAngle + st.swirl * (1 - s0) * 1.4;
              const a1 = st.baseAngle + st.swirl * (1 - s1) * 1.4;
              const segFade = (k + 1) / steps;
              ctx.strokeStyle = `rgba(${rgb}, ${(alpha * segFade).toFixed(3)})`;
              ctx.lineWidth = st.width * segFade + 0.35;
              ctx.beginPath();
              ctx.moveTo(ox + Math.cos(a0) * r0, oy + Math.sin(a0) * r0);
              ctx.lineTo(ox + Math.cos(a1) * r1, oy + Math.sin(a1) * r1);
              ctx.stroke();
            }

            // Crisp luminous comet photon head entering the core
            const headR = startR * (1 - headT);
            const headA = st.baseAngle + st.swirl * (1 - headT) * 1.4;
            const hx = ox + Math.cos(headA) * headR;
            const hy = oy + Math.sin(headA) * headR;
            ctx.fillStyle = `rgba(${softWhiteRgb}, ${(alpha * 1.15).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(hx, hy, st.width + 1.1, 0, Math.PI * 2);
            ctx.fill();
          }

          // Contracting sacred geometry star-lock collapsing right into the core before launch
          const lockT = clamp01(p / 0.36);
          const collapseR = maxSpan * 0.42 * (1 - easeOutCubic(lockT)) + 26;
          const starAlpha = Math.sin(lockT * Math.PI) * (isDark ? 0.44 : 0.28);
          if (starAlpha > 0.01) {
            ctx.save();
            ctx.translate(ox, oy);
            ctx.rotate(-now * 0.0018);
            drawSacredStar(ctx, collapseR, 4, `rgba(${goldRgb}, ${starAlpha.toFixed(3)})`, 1.15);
            ctx.rotate(now * 0.0036);
            drawSacredStar(ctx, collapseR * 0.72, 3, `rgba(${cyanRgb}, ${(starAlpha * 0.92).toFixed(3)})`, 1.0);
            ctx.restore();
          }
          ctx.restore();
        }

        // 1. Dimensional portal aperture + Anamorphic Cinematic Light Flare at core (ox, oy)
        const portalIn = easeOutCubic(p / 0.24);
        const portalOut = p < 0.56 ? 1 : 1 - easeOutCubic((p - 0.56) / 0.44);
        const portalAlpha = portalIn * portalOut;

        if (portalAlpha > 0.01) {
          const baseR = 26 + portalIn * 92 + Math.sin(p * Math.PI) * 18;
          const halo = ctx.createRadialGradient(ox, oy, 2, ox, oy, baseR * 1.5);
          halo.addColorStop(0, `rgba(${softWhiteRgb}, ${(portalAlpha * (isDark ? 0.34 : 0.16)).toFixed(3)})`);
          halo.addColorStop(0.32, `rgba(${goldRgb}, ${(portalAlpha * (isDark ? 0.24 : 0.14)).toFixed(3)})`);
          halo.addColorStop(0.68, `rgba(${cyanRgb}, ${(portalAlpha * (isDark ? 0.1 : 0.06)).toFixed(3)})`);
          halo.addColorStop(1, `rgba(${cyanRgb}, 0)`);
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(ox, oy, baseR * 1.5, 0, Math.PI * 2);
          ctx.fill();

          // Cinematic horizontal anamorphic lens flare streaking out on ejection (p: 0.12 -> 0.56)
          if (p > 0.1 && p < 0.58) {
            const fT = (p - 0.1) / 0.48;
            const flareAlpha = Math.sin(fT * Math.PI) * (isDark ? 0.55 : 0.32);
            const flareW = 140 + easeOutCubic(fT) * Math.min(width * 0.62, 520);
            const flareGrad = ctx.createLinearGradient(ox - flareW, oy, ox + flareW, oy);
            flareGrad.addColorStop(0, `rgba(${cyanRgb}, 0)`);
            flareGrad.addColorStop(0.32, `rgba(${cyanRgb}, ${(flareAlpha * 0.48).toFixed(3)})`);
            flareGrad.addColorStop(0.5, `rgba(${softWhiteRgb}, ${flareAlpha.toFixed(3)})`);
            flareGrad.addColorStop(0.68, `rgba(${goldRgb}, ${(flareAlpha * 0.52).toFixed(3)})`);
            flareGrad.addColorStop(1, `rgba(${goldRgb}, 0)`);
            ctx.fillStyle = flareGrad;
            ctx.fillRect(ox - flareW, oy - 2.2, flareW * 2, 4.4);

            // Softer wide ambient anamorphic bloom band
            ctx.fillStyle = flareGrad;
            ctx.globalAlpha = 0.26;
            ctx.fillRect(ox - flareW * 0.78, oy - 12, flareW * 1.56, 24);
            ctx.globalAlpha = 1;
          }

          // Outer Sanctum segmented portal ring + degree tick halo
          ctx.save();
          ctx.translate(ox, oy);
          ctx.rotate(-now * 0.0014);
          ctx.strokeStyle = `rgba(${goldRgb}, ${(portalAlpha * (isDark ? 0.66 : 0.44)).toFixed(3)})`;
          ctx.lineWidth = 1.65;
          for (let i = 0; i < 6; i++) {
            const a0 = (i / 6) * Math.PI * 2 + 0.11;
            const a1 = ((i + 1) / 6) * Math.PI * 2 - 0.11;
            ctx.beginPath();
            ctx.arc(0, 0, baseR, a0, a1);
            ctx.stroke();
          }

          // Crisp radial tick marks framing the Eldritch aperture
          ctx.strokeStyle = `rgba(${goldRgb}, ${(portalAlpha * (isDark ? 0.48 : 0.3)).toFixed(3)})`;
          ctx.lineWidth = 1;
          for (let i = 0; i < 24; i++) {
            const a = (i / 24) * Math.PI * 2;
            const r0 = baseR + 5;
            const r1 = baseR + (i % 4 === 0 ? 15 : 9);
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
            ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
            ctx.stroke();
          }

          // Inner counter-rotating cyan dimensional lock ring + star geometry
          ctx.rotate(now * 0.0031);
          ctx.strokeStyle = `rgba(${cyanRgb}, ${(portalAlpha * (isDark ? 0.58 : 0.38)).toFixed(3)})`;
          ctx.lineWidth = 1.15;
          ctx.setLineDash([7, 6]);
          ctx.beginPath();
          ctx.arc(0, 0, baseR * 0.72, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          drawSacredStar(ctx, baseR * 0.58, 3, `rgba(${goldRgb}, ${(portalAlpha * (isDark ? 0.32 : 0.2)).toFixed(3)})`, 0.9);

          // Expanding dual shockwave halos (gold outer + cyan inner)
          const shockT = clamp01(p / 0.58);
          const shockR = 18 + easeOutCubic(shockT) * 185;
          const shockAlpha = (1 - shockT) * (isDark ? 0.44 : 0.28);
          ctx.strokeStyle = `rgba(${goldRgb}, ${shockAlpha.toFixed(3)})`;
          ctx.lineWidth = 1.6 * (1 - shockT) + 0.4;
          ctx.beginPath();
          ctx.arc(0, 0, shockR, 0, Math.PI * 2);
          ctx.stroke();

          if (shockT > 0.1) {
            const s2 = clamp01((shockT - 0.1) / 0.9);
            ctx.strokeStyle = `rgba(${cyanRgb}, ${((1 - s2) * (isDark ? 0.38 : 0.24)).toFixed(3)})`;
            ctx.lineWidth = 1.2 * (1 - s2) + 0.35;
            ctx.beginPath();
            ctx.arc(0, 0, 12 + easeOutCubic(s2) * 145, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 2. Curved 4D quantum tether beam linking background core -> emerging Arc Reactor
        const tetherIn = clamp01((p - 0.12) / 0.18);
        const tetherOut = p < 0.62 ? 1 : 1 - easeOutCubic((p - 0.62) / 0.36);
        const tetherAlpha = tetherIn * tetherOut;

        if (tetherAlpha > 0.01 && dist > 8) {
          ctx.save();
          ctx.lineCap = 'round';
          const grad = ctx.createLinearGradient(ox, oy, tx, ty);
          grad.addColorStop(0, `rgba(${goldRgb}, ${(tetherAlpha * (isDark ? 0.24 : 0.12)).toFixed(3)})`);
          grad.addColorStop(0.5, `rgba(${cyanRgb}, ${(tetherAlpha * (isDark ? 0.22 : 0.12)).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${cyanRgb}, ${(tetherAlpha * (isDark ? 0.14 : 0.08)).toFixed(3)})`);

          ctx.strokeStyle = grad;
          ctx.lineWidth = 10 * tetherAlpha + 1;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.quadraticCurveTo(midX, midY, tx, ty);
          ctx.stroke();

          const coreGrad = ctx.createLinearGradient(ox, oy, tx, ty);
          coreGrad.addColorStop(0, `rgba(${goldRgb}, ${(tetherAlpha * (isDark ? 0.68 : 0.44)).toFixed(3)})`);
          coreGrad.addColorStop(0.55, `rgba(${softWhiteRgb}, ${(tetherAlpha * (isDark ? 0.6 : 0.34)).toFixed(3)})`);
          coreGrad.addColorStop(1, `rgba(${cyanRgb}, ${(tetherAlpha * (isDark ? 0.52 : 0.36)).toFixed(3)})`);

          ctx.strokeStyle = coreGrad;
          ctx.lineWidth = 1.7;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.quadraticCurveTo(midX, midY, tx, ty);
          ctx.stroke();

          // Double helical harmonic wave filaments flowing along tether
          for (let hIdx = 0; hIdx < 2; hIdx++) {
            const phase = hIdx * Math.PI;
            ctx.strokeStyle = `rgba(${hIdx === 0 ? goldRgb : cyanRgb}, ${(tetherAlpha * (isDark ? 0.42 : 0.24)).toFixed(3)})`;
            ctx.lineWidth = 1.05;
            ctx.beginPath();
            const steps = 34;
            for (let i = 0; i <= steps; i++) {
              const st = i / steps;
              const [bx, by] = quadPoint(ox, oy, midX, midY, tx, ty, st);
              const env = Math.sin(st * Math.PI);
              const wave = Math.sin(st * 18 - now * 0.013 + phase) * 12 * env * tetherAlpha;
              const dx = tx - ox;
              const dy = ty - oy;
              const len = Math.max(1, Math.hypot(dx, dy));
              const nx = -dy / len;
              const ny = dx / len;
              if (i === 0) ctx.moveTo(bx + nx * wave, by + ny * wave);
              else ctx.lineTo(bx + nx * wave, by + ny * wave);
            }
            ctx.stroke();
          }

          // Flowing pulse beads streaming from portal into reactor
          for (let b = 0; b < 6; b++) {
            const bt = (p * 3.0 + b * 0.166) % 1;
            const [bx, by] = quadPoint(ox, oy, midX, midY, tx, ty, bt);
            const beadFade = Math.sin(bt * Math.PI) * tetherAlpha;
            ctx.fillStyle = `rgba(${b % 2 === 0 ? softWhiteRgb : goldRgb}, ${(beadFade * (isDark ? 0.84 : 0.56)).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(bx, by, 2.3 + (b % 2) * 0.9, 0, Math.PI * 2);
            ctx.fill();
          }

          // Ghosted 4D hypercube echo slices trailing behind emerging Arc Reactor
          for (let e = 1; e <= 4; e++) {
            const trailT = Math.max(0.05, 1 - e * 0.2);
            const [ex, ey] = quadPoint(ox, oy, midX, midY, tx, ty, trailT);
            const echoAlpha = (1 - e * 0.22) * tetherAlpha * (isDark ? 0.28 : 0.18);
            const echoR = (16 + em.currentScale * 26) * (0.42 + trailT * 0.45);
            drawEchoHex(
              ctx,
              ex,
              ey,
              echoR,
              now * 0.0018 * (e % 2 === 0 ? 1 : -1) + e * 0.55,
              `rgba(${e % 2 === 0 ? goldRgb : cyanRgb}, ${echoAlpha.toFixed(3)})`,
              1.15
            );
          }

          ctx.restore();
        }

        // 3. Subtle golden/cyan spark embers ejected from portal aperture along trajectory
        const sparkEnvelope = p < 0.78 ? 1 : 1 - easeOutCubic((p - 0.78) / 0.22);
        for (const sp of SPARK_SEEDS) {
          const local = (p - sp.tOffset * 0.44) / 0.58;
          if (local <= 0 || local >= 1) continue;
          const fade = Math.sin(local * Math.PI) * sparkEnvelope;
          const travel = Math.min(1, local * sp.speed);
          const [sx, sy] = quadPoint(ox, oy, midX, midY, tx, ty, travel * 0.94);
          const radial = easeOutCubic(local) * sp.spread;
          const px = sx + Math.cos(sp.angle + local * 1.45) * radial;
          const py = sy + Math.sin(sp.angle + local * 1.45) * radial;
          const rgb = sp.isGold ? goldRgb : cyanRgb;
          ctx.fillStyle = `rgba(${rgb}, ${(fade * (isDark ? 0.62 : 0.36)).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, sp.size * (1 - local * 0.45), 0, Math.PI * 2);
          ctx.fill();
        }

        // 4. Soft neutral isolation scrim behind the emerging Arc Reactor so its colors stay razor-sharp
        const scrimIn = easeOutCubic(p / 0.16);
        const scrimOut = p < 0.72 ? 1 : 1 - easeOutCubic((p - 0.72) / 0.28);
        const scrimAlpha = scrimIn * scrimOut * (isDark ? 0.78 : 0.72);
        if (scrimAlpha > 0.01) {
          const scrimR = Math.max(96, 218 * Math.max(0.38, em.currentScale));
          const baseRgb = isDark ? '6, 9, 20' : '245, 242, 235';
          const scrim = ctx.createRadialGradient(tx, ty, scrimR * 0.12, tx, ty, scrimR);
          scrim.addColorStop(0, `rgba(${baseRgb}, ${scrimAlpha.toFixed(3)})`);
          scrim.addColorStop(0.58, `rgba(${baseRgb}, ${(scrimAlpha * 0.72).toFixed(3)})`);
          scrim.addColorStop(1, `rgba(${baseRgb}, 0)`);
          ctx.fillStyle = scrim;
          ctx.beginPath();
          ctx.arc(tx, ty, scrimR, 0, Math.PI * 2);
          ctx.fill();
        }

        // 5. Stunning Incoming Photon Beams & Precision HUD Reticle Locking INTO the Hero Arc Reactor (p: 0.46 -> 0.98)
        if (p > 0.44) {
          const lockRaw = clamp01((p - 0.44) / 0.54);
          const lockFade = Math.sin(lockRaw * Math.PI);
          const lockR = Math.max(90, 215 * Math.max(0.55, em.currentScale));

          ctx.save();
          ctx.translate(tx, ty);
          ctx.lineCap = 'round';

          // 12 radial light streaks converging cleanly INWARD into the Arc Reactor perimeter
          for (const ls of LOCKON_STREAMS) {
            const st = clamp01((lockRaw - ls.delay) / 0.58);
            if (st <= 0 || st >= 1) continue;
            const headD = lockR * (1.28 * ls.lenMul - easeInCubic(st) * 0.78);
            const tailD = Math.min(lockR * 1.48 * ls.lenMul, headD + lockR * 0.36 * (1 - st * 0.45));
            const alpha = Math.sin(st * Math.PI) * (isDark ? 0.68 : 0.44);
            const rgb = ls.isGold ? goldRgb : cyanRgb;

            const bx0 = Math.cos(ls.angle) * tailD;
            const by0 = Math.sin(ls.angle) * tailD;
            const bx1 = Math.cos(ls.angle) * headD;
            const by1 = Math.sin(ls.angle) * headD;
            const g = ctx.createLinearGradient(bx0, by0, bx1, by1);
            g.addColorStop(0, `rgba(${rgb}, 0)`);
            g.addColorStop(1, `rgba(${rgb}, ${alpha.toFixed(3)})`);
            ctx.strokeStyle = g;
            ctx.lineWidth = ls.isGold ? 2.1 : 1.45;
            ctx.beginPath();
            ctx.moveTo(bx0, by0);
            ctx.lineTo(bx1, by1);
            ctx.stroke();

            ctx.fillStyle = `rgba(${softWhiteRgb}, ${(alpha * 1.1).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(bx1, by1, ls.isGold ? 2.3 : 1.7, 0, Math.PI * 2);
            ctx.fill();
          }

          // Snapping precision corner crosshair brackets & segmented quadrant reticle
          const snapR = lockR * (1.22 - easeOutCubic(lockRaw) * 0.24);
          const brLen = 18;
          ctx.strokeStyle = `rgba(${goldRgb}, ${(lockFade * (isDark ? 0.66 : 0.42)).toFixed(3)})`;
          ctx.lineWidth = 1.6;
          for (let q = 0; q < 4; q++) {
            const a = q * (Math.PI / 2) + Math.PI / 4;
            ctx.save();
            ctx.rotate(a);
            ctx.beginPath();
            ctx.moveTo(snapR - brLen, -brLen * 0.28);
            ctx.lineTo(snapR, 0);
            ctx.lineTo(snapR - brLen, brLen * 0.28);
            ctx.stroke();
            ctx.restore();
          }

          ctx.save();
          ctx.rotate(lockRaw * Math.PI * 0.65);
          ctx.strokeStyle = `rgba(${cyanRgb}, ${(lockFade * (isDark ? 0.48 : 0.3)).toFixed(3)})`;
          ctx.lineWidth = 1.1;
          for (let q = 0; q < 4; q++) {
            const a0 = q * (Math.PI / 2) + 0.18;
            const a1 = a0 + 0.65;
            ctx.beginPath();
            ctx.arc(0, 0, snapR * 0.88, a0, a1);
            ctx.stroke();
          }
          ctx.restore();

          // Final crisp dual lock-in pulse ring radiating outward after p >= 0.74
          if (p >= 0.74) {
            const pulseT = clamp01((p - 0.74) / 0.26);
            const pr1 = lockR * (0.45 + easeOutCubic(pulseT) * 0.95);
            const pa1 = (1 - pulseT) * (isDark ? 0.56 : 0.34);
            ctx.strokeStyle = `rgba(${cyanRgb}, ${pa1.toFixed(3)})`;
            ctx.lineWidth = 2.0 * (1 - pulseT) + 0.4;
            ctx.beginPath();
            ctx.arc(0, 0, pr1, 0, Math.PI * 2);
            ctx.stroke();

            const pr2 = lockR * (0.32 + easeOutCubic(pulseT) * 0.78);
            ctx.strokeStyle = `rgba(${goldRgb}, ${(pa1 * 0.82).toFixed(3)})`;
            ctx.lineWidth = 1.3 * (1 - pulseT) + 0.35;
            ctx.beginPath();
            ctx.arc(0, 0, pr2, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [motionPaused, emergenceStateRef, bgCoreScreenRef]);

  if (motionPaused) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-[5] pointer-events-none select-none"
    />
  );
}
