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

/** Segundos que dura un ciclo completo: el dibujo es periódico, así que se puede precalcular en pocos fotogramas. */
export const HOLE_LOOP = 3;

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

  // Brazos en espiral logarítmica que salen del núcleo y giran hacia fuera; entre ellos casi no hay nada.
  const twist = 4.4;
  const spin = time * (TAU / HOLE_LOOP);
  p.shade(-E, -E, E, E, (x, y, out) => {
    const d = Math.hypot(x, y);
    if (d > r || d < core) return;
    const q = d / r;
    const phase = Math.atan2(y, x) * arms - twist * Math.log(1 + d / 4) - spin - angle * arms;
    const arm = Math.pow(0.5 + 0.5 * Math.cos(phase), 4);
    const grain = noise2(x * 0.4, y * 0.4, seed);
    const k = arm * (0.45 + 0.8 * Math.pow(1 - q, 0.7)) * (0.8 + grain * 0.4);
    if (k < 0.16) {
      out.c = deep;
      out.a = 0.1 * (1 - q);
      return;
    }
    out.c = k > 0.75 ? hot : k > 0.42 ? base : mix(base, fromPixi(VOID), 0.4);
    out.a = clamp(k * 1.3);
    out.l = base;
    out.k = k * 0.25;
  });

  // Borde exterior: tramos tenues que giran.
  const dashes = 12;
  for (let i = 0; i < dashes; i++) {
    const a = (i / dashes) * TAU + time * (TAU / HOLE_LOOP);
    p.line(Math.cos(a) * r, Math.sin(a) * r, Math.cos(a + 0.12) * r, Math.sin(a + 0.12) * r, i % 3 ? base : WHITE, 0.55);
  }

  // Estrellas que fluyen por los brazos, del centro hacia fuera.
  const motes = 10 + arms * 5;
  for (let i = 0; i < motes; i++) {
    const f = (time / HOLE_LOOP + i / motes + rand(seed, i) * 0.2) % 1;
    const d = core + (r - core) * f;
    const a = ((i % arms) * TAU + twist * Math.log(1 + d / 4) + spin + angle * arms) / arms;
    const c = i % 3 === 0 ? WHITE : i % 3 === 1 ? accent : hot;
    p.dot(Math.cos(a) * d, Math.sin(a) * d, c, 1 - f * 0.5);
    p.dot(Math.cos(a - 0.1) * d * 0.97, Math.sin(a - 0.1) * d * 0.97, c, 0.45 * (1 - f));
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
