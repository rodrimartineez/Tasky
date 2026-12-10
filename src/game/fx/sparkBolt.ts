import { mix, WHITE } from './pixelfx/color.js';
import { rand } from './pixelfx/math.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Proyectil de la Varita Arcana (orbe) y de la Varita Celeste (estrella), mirando a la derecha y con el origen en su
 * centro: núcleo que late, halo, destellos que orbitan y una estela corta hacia atrás. `phase` (0–1) es un ciclo
 * completo, así que se precalcula en pocos fotogramas en bucle.
 */

export interface SparkBoltOptions {
  color: number;
  /** Estrella de cuatro puntas (Varita Celeste) en vez de orbe. */
  star: boolean;
  seed: number;
}

export function drawSparkBolt(p: Painter, phase: number, o: SparkBoltOptions) {
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.6);
  const a = phase * Math.PI * 2;
  const pulse = 1 + 0.15 * Math.sin(a * 2);
  for (let i = 1; i <= 7; i++) p.dot(-i * 2.2, Math.sin(a + i) * 0.8, i < 3 ? hot : base, 1 - i / 8);
  p.glow(0, 0, 11 * pulse, base, 0.6);
  if (o.star) {
    const L = 8 * pulse;
    p.line(-L, 0, L, 0, hot);
    p.line(0, -L, 0, L, hot);
    p.line(-L * 0.55, -L * 0.55, L * 0.55, L * 0.55, base);
    p.line(-L * 0.55, L * 0.55, L * 0.55, -L * 0.55, base);
    p.circle(0, 0, 3, hot);
  } else {
    p.circle(0, 0, 4.2 * pulse, base);
    p.circle(0, 0, 3 * pulse, hot);
  }
  p.circle(0, 0, 1.6, WHITE);
  for (let i = 0; i < 3; i++) {
    const t = a + (i / 3) * Math.PI * 2 + rand(o.seed, i) * 0.5;
    p.dot(Math.cos(t) * 6.5, Math.sin(t) * 6.5, i === 0 ? WHITE : hot);
  }
}
