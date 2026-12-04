import { clamp, TAU } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Onda del Pentáculo, con el origen en el jugador: un aro fino y sin relleno que se expande hasta el radio del arma y se desvanece. Función pura de `u` (0–1).
 */

export interface PentacleOptions {
  radius: number;
  color: number;
}

export function drawPentacle(p: Painter, u: number, o: PentacleOptions) {
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.6);
  const grow = 1 - Math.pow(1 - clamp(u * 2.2), 3);
  const r = o.radius * grow;
  p.fade = clamp((1 - u) * 1.4) * 0.7;
  // Solo una onda fina: aro doble sin relleno y unas motas que giran por el borde.
  p.ring(0, 0, r, r - 1.5, base, 0.8);
  p.ring(0, 0, r * 0.94, r * 0.94 - 1, hot, 0.45);
  const motes = 28;
  for (let i = 0; i < motes; i++) {
    const a = u * 1.2 + (i / motes) * TAU;
    p.dot(Math.cos(a) * r, Math.sin(a) * r, i % 3 ? base : WHITE, 0.9);
  }
}
