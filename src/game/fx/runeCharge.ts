import { mix, WHITE } from './pixelfx/color.js';
import { rand } from './pixelfx/math.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Estela de runas del Ariete Rúnico y de los bloques de la Prensa, mirando a la derecha y con el origen en su centro:
 * halo, chevrones de runa que se apagan hacia atrás, líneas de velocidad y brasas. `phase` (0–1) es un ciclo.
 */

export interface RuneChargeOptions {
  radius: number;
  color: number;
}

export function drawRuneCharge(p: Painter, phase: number, o: RuneChargeOptions) {
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.6);
  const r = o.radius;
  p.glow(0, 0, r * 1.5, base, 0.35);
  // Chevrones de runa que se desplazan hacia atrás y se apagan.
  for (let i = 0; i < 4; i++) {
    const f = (phase + i / 4) % 1;
    const x = -r * 0.6 - f * r * 2;
    const h = r * (0.9 - f * 0.4);
    const a = 1 - f;
    p.line(x, -h, x + h * 0.7, 0, f < 0.5 ? hot : base, a);
    p.line(x, h, x + h * 0.7, 0, f < 0.5 ? hot : base, a);
    p.dot(x + h * 0.7, 0, WHITE, a);
  }
  // Líneas de velocidad.
  for (let i = 0; i < 5; i++) {
    const y = (rand(i, 5) - 0.5) * r * 1.8;
    const len = r * (0.8 + rand(i, 6) * 1.4);
    const sx = -r * 0.8 - ((phase * 2 + rand(i, 7)) % 1) * r * 0.8;
    p.line(sx, y, sx - len, y, base, 0.5);
  }
}
