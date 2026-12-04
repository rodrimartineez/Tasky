import { clamp, noise2 } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Ráfaga del Viento Sacro (turquesa) y del Vendaval Carmesí (carmesí y rosa), mirando a la derecha con el origen en el
 * jugador: una masa de aire en abanico surcada por vetas finas alargadas que corren hacia delante, más densas en el
 * frente, con motas de polvo. Función pura de `u` (0–1).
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
  const R = o.reach;
  const front = R * (1 - Math.pow(1 - clamp(u * 2.4), 2));
  const E = Math.ceil(R) + 4;
  p.fade = Math.pow(1 - u, 0.6);
  p.shade(0, -E, E, E, (x, y, out) => {
    if (x > front || x < 0) return;
    const spread = 0.15 * R + x * 0.6;
    const q = Math.abs(y) / spread;
    if (q > 1) return;
    const f = x / Math.max(1, front);
    // Vetas largas: ruido muy estirado a lo largo del viento que se desplaza hacia delante.
    const v = noise2(x * 0.045 - u * 5, y * 0.55, o.seed);
    const k = Math.pow(clamp((v - 0.45) * 3), 1.2) * (1 - q * q) * (0.35 + 0.65 * f);
    if (k < 0.12) return;
    out.c = k > 0.7 ? WHITE : k > 0.4 ? streak : mix(body, edge, 0.4);
    out.a = clamp(k * 1.1);
  });
  // Motas que se lleva el viento.
  for (let i = 0; i < 10; i++) {
    const s = (noise2(i, 1, o.seed) * 0.8 + u * 0.7) % 1;
    const y = (noise2(i, 2, o.seed) - 0.5) * (0.3 * R + front * s);
    p.dot(front * s, y, i % 3 ? streak : edge, 0.8 * (1 - s));
  }
}
