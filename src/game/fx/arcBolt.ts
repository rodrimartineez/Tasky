import { rand, smooth } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Arco eléctrico entre dos puntos (Arco Voltaico y sus saltos): el origen es el inicio y el final está en (`dx`, `dy`).
 * Tronco quebrado que parpadea entre dos formas, con halo, núcleo blanco y chispas en los extremos. Función pura de `u` (0–1).
 */

export interface ArcBoltOptions {
  dx: number;
  dy: number;
  color: number;
  seed: number;
}

export function drawArcBolt(p: Painter, u: number, o: ArcBoltOptions) {
  const { dx, dy, seed } = o;
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.6);
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const segments = Math.max(3, Math.round(len / 9));
  const flicker = Math.floor(u * 5) % 2;
  p.fade = 1 - smooth(0.55, 1, u);

  let px = 0;
  let py = 0;
  for (let i = 1; i <= segments; i++) {
    const s = i / segments;
    const jag = i === segments ? 0 : (rand(seed, i, flicker) - 0.5) * 11;
    const x = dx * s + nx * jag;
    const y = dy * s + ny * jag;
    p.glowLine(px, py, x, y, 7, base, 0.45);
    p.beam(px, py, x, y, 3, mix(base, 0, 0.3));
    p.beam(px, py, x, y, 1.8, hot);
    p.beam(px, py, x, y, 0.8, WHITE);
    if (rand(seed, i, 9) < 0.3) p.line(x, y, x + (rand(seed, i, 10) - 0.5) * 12, y + (rand(seed, i, 11) - 0.5) * 12, hot);
    px = x;
    py = y;
  }
  p.glow(0, 0, 11, base, 0.6 * (1 - u));
  p.glow(dx, dy, 14, base, 0.8 * (1 - u));
  p.circle(dx, dy, 2.2 * (1 - u) + 0.5, WHITE);
}
