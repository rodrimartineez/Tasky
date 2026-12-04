import { clamp, rand } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Ráfaga del Viento Sacro (turquesa) y del Vendaval Carmesí (carmesí y rosa), mirando a la derecha con el origen en el
 * jugador: un frente de viento en abanico hecho de cintas que serpentean hacia delante y se enroscan en remolinos en las
 * puntas, con motas de polvo arrastradas. Función pura de `u` (0–1).
 */

export interface GustOptions {
  reach: number;
  crimson: boolean;
  seed: number;
}

export function drawGust(p: Painter, u: number, o: GustOptions) {
  const body = fromPixi(o.crimson ? 0xff2d6e : 0x1fb8b0);
  const edge = fromPixi(o.crimson ? 0xff8cc0 : 0x6ff6ff);
  const streak = fromPixi(o.crimson ? 0xffd0e4 : 0xc8fff6);
  const sweep = 1 - Math.pow(1 - clamp(u * 2.2), 2);
  p.fade = Math.pow(1 - u, 0.6);
  const R = o.reach;
  const ribbons = 7;
  for (let k = 0; k < ribbons; k++) {
    const f = k / (ribbons - 1) - 0.5; // −0.5…0.5 a lo ancho del abanico
    const dir = f * 1.5;
    const len = R * (0.65 + 0.35 * (1 - Math.abs(f) * 1.2)) * sweep;
    const steps = Math.max(10, Math.round(len * 0.9));
    const phase = rand(o.seed, k) * 6.28;
    for (let i = 0; i <= steps; i++) {
      const s = i / steps;
      const d = s * len;
      // Serpentea y, en el último tramo, se enrosca hacia dentro.
      const curl = Math.pow(Math.max(0, s - 0.72) / 0.28, 1.5);
      const wave = Math.sin(s * 7 + phase + u * 6) * 3.5 * s;
      const ang = dir + (f < 0 ? 1 : -1) * curl * 2.4;
      const bx = Math.cos(dir) * d;
      const by = Math.sin(dir) * d + wave;
      const cx = bx + Math.cos(ang + 1.57) * curl * 7 * (f < 0 ? -1 : 1);
      const cy = by + Math.sin(ang + 1.57) * curl * 7 * (f < 0 ? -1 : 1);
      const tail = clamp(1 - (1 - s) * 0.2) * (0.35 + 0.65 * s);
      p.dot(cx, cy, s > 0.9 ? WHITE : s > 0.5 ? edge : body, tail);
      if (i % 3 === 0 && s > 0.3) p.dot(cx, cy + 1, streak, tail * 0.5);
    }
  }
  // Polvo y hojas arrastradas por el viento.
  for (let i = 0; i < 12; i++) {
    const s = (rand(o.seed, i, 1) * 0.7 + u * 0.5) % 1;
    const a = (rand(o.seed, i, 2) - 0.5) * 1.5;
    p.dot(Math.cos(a) * R * s * sweep, Math.sin(a) * R * s * sweep + Math.sin(u * 9 + i) * 2, i % 3 ? streak : mix(edge, WHITE, 0.5), 0.7 * (1 - s));
  }
}
