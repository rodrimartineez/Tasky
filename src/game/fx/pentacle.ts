import { clamp, TAU } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Sello del Pentáculo, con el origen en el jugador: un círculo mágico con pentagrama y runas que se expande hasta el radio
 * del arma, brilla al llegar y se desvanece. Función pura de `u` (0–1).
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
  p.fade = clamp((1 - u) * 1.6);
  const turn = u * 1.4;
  p.glowRing(0, 0, r, 6, base, 0.35);
  p.ring(0, 0, r, r - 1.5, base);
  p.ring(0, 0, r * 0.93, r * 0.93 - 1, hot);
  // Pentagrama: cinco puntas unidas de dos en dos.
  const pt = (i: number) => [Math.cos(-Math.PI / 2 + turn + (i * TAU) / 5) * r * 0.93, Math.sin(-Math.PI / 2 + turn + (i * TAU) / 5) * r * 0.93] as const;
  for (let i = 0; i < 5; i++) {
    const [x1, y1] = pt(i);
    const [x2, y2] = pt((i + 2) % 5);
    p.line(x1, y1, x2, y2, i % 2 ? hot : base);
  }
  // Runas entre los dos aros.
  const runes = 20;
  for (let i = 0; i < runes; i++) {
    const a = -turn * 1.5 + (i / runes) * TAU;
    const rr = r * 0.97;
    p.dot(Math.cos(a) * rr, Math.sin(a) * rr, i % 3 ? base : WHITE);
  }
  p.glow(0, 0, r * 0.35 * (1 - u), WHITE, 0.5);
}
