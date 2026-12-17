import { clamp, noise2, rand } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Gran Ola y Maremoto, mirando a la derecha con el origen en el centro de la cresta: una pared de agua con la cresta
 * curvada hacia delante, espuma blanca en el borde, vetas que corren por el cuerpo, cola que se deshace y gotas que salen
 * disparadas. El Maremoto es más oscuro y deja una estela de espuma. Función pura del reloj `time` (s).
 */

export interface TideOptions {
  /** Mitad de la anchura de la ola. */
  half: number;
  /** Largo del cuerpo de agua tras la cresta. */
  depth: number;
  color: number;
  /** Maremoto: espuma que se queda atrás. */
  foam: boolean;
  fade: number;
  seed: number;
}

export function drawTide(p: Painter, time: number, o: TideOptions) {
  const base = fromPixi(o.color);
  const deep = mix(base, fromPixi(0x0c3a7a), 0.55);
  const light = mix(base, WHITE, 0.55);
  const H = o.half;
  const D = o.depth + (o.foam ? 18 : 0);
  p.fade = o.fade;
  p.glow(4, 0, H * 0.9, base, 0.25);
  p.shade(-D - 6, -H - 8, 18, H + 8, (x, y, out) => {
    const q = y / H;
    const aq = Math.abs(q);
    if (aq > 1.08) return;
    // Cresta: curvada, el centro va más adelantado; el borde ondula.
    const crest = 9 - 15 * q * q + Math.sin(y * 0.35 - time * 9) * 1.6;
    const dd = crest - x;
    if (dd < -2.5) return;
    const body = o.depth * (1 - 0.55 * aq * aq);
    if (dd < 0) {
      // Rocío justo delante de la cresta.
      if (noise2(x * 0.8 + time * 10, y * 0.8, o.seed) > 0.55) {
        out.c = WHITE;
        out.a = 0.8;
      }
      return;
    }
    const spray = noise2(x * 0.5 + time * 6, y * 0.5, o.seed + 2);
    if (dd > body) {
      // Estela de espuma del Maremoto, salpicada.
      if (o.foam && dd < D * (1 - 0.3 * aq) && spray > 0.62 + (dd - body) / D) {
        out.c = spray > 0.8 ? WHITE : light;
        out.a = 0.7;
      }
      return;
    }
    const k = dd / body;
    const streak = noise2(dd * 0.22 - time * 3.5, y * 0.4, o.seed);
    if (dd < 2.2) out.c = WHITE;
    else if (dd < 5 && spray > 0.3) out.c = mix(WHITE, light, spray);
    else if (streak > 0.68) out.c = light;
    else out.c = mix(base, deep, clamp(k * 1.1 + (streak - 0.5) * 0.5));
    out.a = clamp(1.25 - k * 0.9);
    out.l = base;
    out.k = (1 - k) * 0.12;
  });
  // Gotas lanzadas hacia delante desde la cresta.
  for (let i = 0; i < 14; i++) {
    const s = (rand(o.seed, i, 1) + time * 1.3) % 1;
    const y = (rand(o.seed, i, 2) * 2 - 1) * H * 0.95;
    const q = y / H;
    p.dot(9 - 15 * q * q + s * 14, y - Math.sin(s * Math.PI) * 6, i % 2 ? WHITE : light, 1 - s);
  }
}
