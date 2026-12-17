import { clamp, rand } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Racimo de pinchos de cristal que brota del suelo (Espinas de Cuarzo y Estrella de Cuarzo), con el origen al pie del
 * racimo: grietas y polvo al romper la tierra, tres cristales que suben de golpe con una cara clara, otra oscura, arista
 * blanca y un destello en la punta. `age` es el tiempo desde que brotó (s). Función pura de `age`.
 */

export interface QuartzOptions {
  height: number;
  color: number;
  /** Estrella de Cuarzo: cristal más claro y violáceo. */
  star: boolean;
  seed: number;
}

/** Segundos que tarda en alcanzar su altura completa. */
export const QUARTZ_RISE = 0.14;

export function drawQuartzSpike(p: Painter, age: number, o: QuartzOptions) {
  const base = fromPixi(o.color);
  const lit = mix(base, WHITE, o.star ? 0.7 : 0.55);
  const shade = mix(base, fromPixi(o.star ? 0x3a2a7a : 0x3a2a1a), 0.5);
  const edge = fromPixi(o.star ? 0x241a50 : 0x2e2012);
  const rise = clamp(age / QUARTZ_RISE);
  // Se pasa un poco de largo y se asienta.
  const grow = rise < 1 ? Math.sin(rise * Math.PI * 0.5) * 1.12 : 1;
  // Grietas del suelo y polvo.
  for (let i = 0; i < 6; i++) {
    const a = rand(o.seed, i) * 6.283;
    const r = 4 + rand(o.seed, i, 2) * o.height * 0.5;
    p.line(Math.cos(a) * 3, 2 + Math.sin(a) * 1.5, Math.cos(a) * r, 2 + Math.sin(a) * r * 0.5, edge, 0.8);
  }
  if (age < 0.3) for (let i = 0; i < 6; i++) p.dot((rand(o.seed, i, 7) - 0.5) * o.height * (0.6 + age * 3), 1 - age * 14 * rand(o.seed, i, 8), mix(base, WHITE, 0.25), 1 - age / 0.3);
  p.glow(0, -o.height * 0.4, o.height * 0.9, lit, 0.18 * grow);
  // Tres cristales: el central, alto; los laterales, inclinados y más bajos.
  const spikes = [
    { dx: 0, h: 1, w: 4.4 },
    { dx: -5, lean: -4.5, h: 0.62, w: 3.2 },
    { dx: 5.5, lean: 5, h: 0.7, w: 3.4 },
  ];
  for (const s of [spikes[1], spikes[2], spikes[0]]) {
    const H = o.height * s.h * grow;
    const lean = s.lean ?? 0;
    p.shade(s.dx - s.w - 1, -H - 1, s.dx + s.w + 1, 3, (x, y, out) => {
      if (y > 2) return;
      const t = clamp(-y / Math.max(1, H));
      const cx = s.dx + lean * t;
      const w = s.w * (1 - t * t * 0.95) + 0.2;
      const d = x - cx;
      if (Math.abs(d) > w + 1 || -y > H + 0.5) return;
      if (Math.abs(d) > w) {
        out.c = edge;
        return;
      }
      out.c = d < -w * 0.15 ? (t > 0.88 ? WHITE : lit) : shade;
      if (Math.abs(d + w * 0.15) < 0.7) out.c = WHITE;
      out.l = lit;
      out.k = t * 0.12;
    });
  }
}
