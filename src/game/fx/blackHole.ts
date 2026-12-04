import { clamp, noise2, rand, TAU } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Vórtice de la Singularidad, visto desde arriba y con el origen en su centro: disco de acreción con brazos en espiral
 * punteados que giran, materia que cae al centro, borde de luz y un núcleo negro. Función pura del reloj `time` (s).
 */

export interface BlackHoleOptions {
  radius: number;
  color: number;
  /** Color de las motas y el borde de los tramos de sobremejora (0xRRGGBB). */
  accent: number;
  arms: number;
  /** Giro base (rad), opacidad (0–1) y colapso final (0–1: la implosión). */
  angle: number;
  fade: number;
  collapse: number;
  seed: number;
}

const VOID = 0x07040d;

export function drawBlackHole(p: Painter, time: number, o: BlackHoleOptions) {
  const { arms, angle, seed } = o;
  const r = o.radius * (1 - 0.55 * o.collapse);
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.6);
  const deep = mix(base, fromPixi(VOID), 0.7);
  const accent = fromPixi(o.accent);
  p.fade = o.fade;
  const core = r * 0.26;
  const E = Math.ceil(r + 2);

  // Disco: brazos en espiral que giran (más rápido hacia dentro) sobre un velo oscuro.
  p.shade(-E, -E, E, E, (x, y, out) => {
    const d = Math.hypot(x, y);
    if (d > r || d < core) return;
    const q = d / r;
    const a = Math.atan2(y, x) + angle - time * (1.2 + 2.6 * (1 - q));
    const arm = Math.pow(0.5 + 0.5 * Math.cos(a * arms - q * 6), 2.2);
    const grain = noise2(x * 0.4, y * 0.4, seed);
    const k = arm * (0.45 + 0.65 * (1 - q)) * (0.85 + grain * 0.4);
    if (k < 0.18) {
      out.c = deep;
      out.a = 0.35 * (1 - q * 0.5);
      return;
    }
    out.c = k > 0.8 ? hot : k > 0.5 ? base : mix(base, fromPixi(VOID), 0.4);
    out.a = clamp(k * 1.2);
    out.l = base;
    out.k = k * 0.25;
  });

  // Borde exterior: tramos que giran.
  const dashes = 18;
  for (let i = 0; i < dashes; i++) {
    const a = (i / dashes) * TAU + time * 0.8;
    p.line(Math.cos(a) * r, Math.sin(a) * r, Math.cos(a + 0.12) * r, Math.sin(a + 0.12) * r, i % 3 ? base : WHITE, 0.9);
  }

  // Materia que cae al centro, con rastro.
  const motes = 8 + arms * 4;
  for (let i = 0; i < motes; i++) {
    const f = 1 - ((i / motes + time * 0.6 + rand(seed, i) * 0.3) % 1);
    const a = angle + (i % arms) * (TAU / arms) + (1 - f) * 3.2 + rand(seed, i, 1);
    const x = Math.cos(a) * r * f;
    const y = Math.sin(a) * r * f;
    if (r * f < core) continue;
    const c = i % 3 === 0 ? WHITE : i % 3 === 1 ? accent : hot;
    p.dot(x, y, c, 0.5 + f * 0.5);
    const b = a - 0.16;
    p.dot(Math.cos(b) * r * f * 1.04, Math.sin(b) * r * f * 1.04, c, 0.4 * f);
  }

  // Horizonte de sucesos: núcleo negro con un anillo de luz fino y su halo.
  p.glowRing(0, 0, core, 8, base, 0.5);
  p.circle(0, 0, core, fromPixi(VOID));
  p.ring(0, 0, core + 1.4, 1.4, hot);
  p.ring(0, 0, core + 3, 1, base, 0.6);
  p.glow(0, 0, r * 1.1, base, 0.18);
  if (o.collapse > 0) {
    p.glow(0, 0, r * 1.4, WHITE, 0.7 * o.collapse);
    p.ring(0, 0, r * (1 + o.collapse * 0.4), 2, WHITE, 1 - o.collapse * 0.5);
  }
}
