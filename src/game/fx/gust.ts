import { clamp, noise2 } from './pixelfx/math.js';
import { mix } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Ráfaga del Viento Sacro (turquesa) y del Vendaval Carmesí (carmesí y rosa), mirando a la derecha con el origen en el
 * jugador: tres estelas de aire macizas y continuas que se curvan hacia delante, afinadas en el inicio y en la punta
 * (no se cortan de golpe), con borde claro y vetas finas por dentro. Función pura de `u` (0–1).
 */

export interface GustOptions {
  reach: number;
  crimson: boolean;
  seed: number;
}

/** Tres estelas: desplazamiento, longitud relativa, anchura relativa y curvatura. */
const SWOOSHES = [
  { off: 0, len: 1, wide: 1, bend: 0.12 },
  { off: -0.26, len: 0.78, wide: 0.6, bend: -0.22 },
  { off: 0.24, len: 0.68, wide: 0.55, bend: 0.3 },
];

export function drawGust(p: Painter, u: number, o: GustOptions) {
  const body = fromPixi(o.crimson ? 0xd01e5a : 0x14a8a0);
  const edge = fromPixi(o.crimson ? 0xff8cc0 : 0x6ff6ff);
  const streak = fromPixi(o.crimson ? 0xffd0e4 : 0xd8fffa);
  const R = o.reach;
  const front = 1 - Math.pow(1 - clamp(u * 2.4), 2);
  const E = Math.ceil(R * 0.7) + 6;
  p.fade = Math.pow(1 - u, 0.5);
  p.shade(0, -E, Math.ceil(R) + 4, E, (x, y, out) => {
    let best = 0;
    for (let j = 0; j < SWOOSHES.length; j++) {
      const s = SWOOSHES[j];
      const len = R * s.len * front;
      if (x < 0 || x > len) continue;
      const f = x / len;
      // Afinada por los dos extremos: el inicio y la punta se estrechan poco a poco.
      const half = R * 0.2 * s.wide * Math.pow(Math.sin(Math.PI * Math.pow(f, 0.8)), 0.9);
      const cy = R * s.off * (0.4 + f) + R * s.bend * f * f;
      const d = Math.abs(y - cy);
      if (d > half) continue;
      const q = d / Math.max(0.5, half);
      const vein = noise2(x * 0.06 - u * 4, (y - cy) * 0.9, o.seed + j);
      const k = (1 - q) * (0.35 + 0.65 * Math.sin(Math.PI * f));
      if (k < best) continue;
      best = k;
      out.c = q > 0.8 ? edge : vein > 0.62 ? streak : k > 0.55 ? mix(body, edge, 0.35) : body;
      out.a = 1;
    }
  });
}
