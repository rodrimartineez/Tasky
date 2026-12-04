import { clamp, TAU } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Golpe de un Dado del Destino al caer, con el origen en el punto de impacto: una onda fina y tantos rayos como puntos
 * tenga la cara que ha salido (el seis, dorado y con aro extra). Función pura de `u` (0–1).
 */

export interface DiceImpactOptions {
  radius: number;
  color: number;
  face: number;
}

export function drawDiceImpact(p: Painter, u: number, o: DiceImpactOptions) {
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.6);
  const r = o.radius * (0.35 + 0.65 * (1 - Math.pow(1 - clamp(u), 2)));
  p.fade = 1 - u;
  p.ring(0, 0, r, r - 1.5, base);
  if (o.face === 6) p.ring(0, 0, r * 0.7, r * 0.7 - 1, hot, 0.8);
  p.glow(0, 0, r * 0.6, base, 0.25);
  for (let i = 0; i < o.face; i++) {
    const a = (i / o.face) * TAU + 0.4;
    const from = r * 0.45;
    const to = r * (0.75 + 0.3 * u);
    p.line(Math.cos(a) * from, Math.sin(a) * from, Math.cos(a) * to, Math.sin(a) * to, i % 2 ? base : hot);
    p.dot(Math.cos(a) * to, Math.sin(a) * to, WHITE);
  }
}
