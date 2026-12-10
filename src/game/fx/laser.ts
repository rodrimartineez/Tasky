import { clamp, rand } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Haz del Láser Pulsante y de la Tempestad Láser, a lo largo del eje x con el origen en su extremo inicial: halo del color del
 * haz, núcleo blanco que se estrecha al apagarse, pulsos de luz que lo recorren y destellos en los extremos.
 * Función pura de `u` (0–1, avance de la vida del haz).
 */

export interface LaserOptions {
  length: number;
  /** Mitad del grosor del haz, en píxeles. */
  half: number;
  color: number;
  seed: number;
}

export function drawLaser(p: Painter, u: number, o: LaserOptions) {
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.6);
  const L = o.length;
  const open = clamp(u * 6);
  const h = Math.max(1.2, o.half * (1 - Math.pow(u, 1.6) * 0.85)) * (0.4 + 0.6 * open);
  p.fade = 1 - u * u;
  p.glowLine(0, 0, L, 0, h * 1.8, base, 0.3);
  p.beam(0, 0, L, 0, h * 1.2, base, 0.6);
  p.beam(0, 0, L, 0, Math.max(1, h * 0.6), hot);
  p.line(0, 0, L, 0, WHITE);
  // Pulsos que viajan por el haz.
  const pulses = Math.max(3, Math.round(L / 90));
  for (let i = 0; i < pulses; i++) {
    const x = ((u * 3 + i / pulses + rand(o.seed, i) * 0.05) % 1) * L;
    p.glow(x, 0, h * 1.6, WHITE, 0.55);
  }
  // Chispas que saltan del borde.
  for (let i = 0; i < 10; i++) {
    const x = rand(o.seed, i, 3) * L;
    const side = rand(o.seed, i, 4) < 0.5 ? -1 : 1;
    p.dot(x, side * (h + 1 + u * 6 * rand(o.seed, i, 5)), i % 2 ? WHITE : hot, 1 - u);
  }
  for (const x of [0, L]) {
    p.glow(x, 0, h * 2.2, base, 0.5);
    p.dot(x, 0, WHITE);
  }
}
