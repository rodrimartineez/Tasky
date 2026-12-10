import { clamp, ease, noise2, rand, smooth, TAU } from './pixelfx/math.js';
import { mix, rgb, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Círculo Infernal: corona de fuego que se expande desde el lanzador, con lenguas hacia fuera, borde interior al rojo
 * blanco, arcos de calor que giran, brasas que salen despedidas y una onda de luz. Origen en el centro. `u` (0–1).
 */

export interface FlameRingOptions {
  /** Radio actual de la corona y grosor máximo. */
  radius: number;
  thickness: number;
  color: number;
  seed: number;
  /** Tiempo (s) para las lenguas que ondulan. */
  time: number;
}

export function drawFlameRing(p: Painter, u: number, o: FlameRingOptions) {
  const { radius: r, thickness, seed, time } = o;
  const base = fromPixi(o.color);
  const hot = mix(base, rgb(255, 240, 170), 0.7);
  const ember = mix(base, rgb(120, 15, 10), 0.6);
  p.fade = 1 - smooth(0.7, 1, u);
  const width = thickness * (1 - u * 0.5);
  const E = Math.ceil(r + width * 1.6 + 6);

  p.shade(-E, -E, E, E, (x, y, out) => {
    const d = Math.hypot(x, y);
    const ang = Math.atan2(y, x);
    // Lenguas: el borde exterior se deshilacha en picos que ondulan y giran.
    const tongue = 0.5 + 0.5 * Math.sin(ang * 14 + time * 7 + noise2(ang * 3, time, seed) * 4);
    const outer = r + width * 0.6 * tongue;
    const f = (outer - d) / (width * 1.6);
    if (f < 0 || f > 1) return;
    const grain = noise2(x * 0.25, y * 0.25 - time * 2, seed) - 0.5;
    const heat = f * 0.85 + grain * 0.5 - u * 0.25;
    if (heat < 0.05) return;
    out.c = heat > 0.75 ? WHITE : heat > 0.55 ? hot : heat > 0.3 ? base : ember;
    out.a = clamp(0.3 + heat * 1.5);
    out.l = base;
    out.k = 0.25 * heat;
  });

  // Arcos de calor que giran por dentro de la corona.
  for (let k = 0; k < 3; k++) {
    const a0 = time * (1.6 + k * 0.5) + k * 2.1;
    for (let i = 0; i < 14; i++) {
      const a = a0 + i * 0.07;
      const rr = r - width * (0.5 + 0.3 * k);
      p.dot(Math.cos(a) * rr, Math.sin(a) * rr, i < 4 ? WHITE : hot, (1 - i / 14) * 0.9);
    }
  }
  // Onda de luz y brasas despedidas hacia fuera.
  p.glowRing(0, 0, r, width * 2.2, base, 0.5 * (1 - u));
  const tau = u * 0.7;
  for (let i = 0; i < 18; i++) {
    const a = rand(seed, i) * TAU;
    const v = 18 + 40 * rand(seed, i, 1);
    const d = r + v * tau * ease.outQuad(clamp(tau));
    p.dot(Math.cos(a) * d, Math.sin(a) * d - 30 * tau * tau, i % 3 ? hot : WHITE, 1 - u);
  }
}
