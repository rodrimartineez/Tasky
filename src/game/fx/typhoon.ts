import { clamp, noise2, rand, TAU } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Ojo del Tifón y Corazón del Tifón, con el origen en el centro de la cúpula: un muro de viento que gira en espiral,
 * rachas que se enroscan hacia el centro, hojas y polvo arrastrados, un borde brillante y, al cerrarse (`closing` 0–1),
 * un núcleo blanco que se concentra antes de implosionar. Función pura del reloj `time` (s).
 */

export interface EyeOptions {
  radius: number;
  color: number;
  fade: number;
  /** Cierre de la cúpula (0 = abierta, 1 = a punto de implosionar). */
  closing: number;
  /** Huracán: cúpula más oscura con rayos de luz. */
  hurricane: boolean;
  seed: number;
}

export function drawEye(p: Painter, time: number, o: EyeOptions) {
  const R = o.radius;
  const base = fromPixi(o.color);
  const streak = mix(base, WHITE, 0.6);
  const deep = mix(base, fromPixi(o.hurricane ? 0x4a5a8a : 0x7aa0c0), 0.6);
  p.fade = o.fade;
  p.glow(0, 0, R * 1.05, base, 0.18 + o.closing * 0.3);
  const E = Math.ceil(R) + 4;
  p.shade(-E, -E, E, E, (x, y, out) => {
    const d = Math.hypot(x, y);
    if (d > R + 1.5) return;
    const a = Math.atan2(y, x);
    // Rachas en espiral que giran y se cierran hacia el centro.
    const swirl = a * 3 + d * 0.09 * (1 + o.closing * 2) - time * 5;
    const v = noise2(Math.cos(swirl) * 2.2 + 5, Math.sin(swirl) * 2.2 + d * 0.06, o.seed);
    const wall = clamp((d - R * 0.72) / (R * 0.28));
    if (d > R - 1.6) {
      out.c = d > R - 0.6 ? streak : WHITE;
      out.a = 0.55 + 0.45 * noise2(a * 5 + time * 3, 0, o.seed + 4);
      out.l = base;
      out.k = 0.25;
      return;
    }
    if (v > 0.66 - wall * 0.12) {
      out.c = v > 0.8 ? streak : base;
      out.a = 0.35 + wall * 0.5;
      return;
    }
    if (wall > 0.2 && v > 0.5) {
      out.c = deep;
      out.a = 0.3 * wall;
      return;
    }
    // Interior: velo de aire que se vuelve blanco al cerrarse.
    out.c = mix(base, WHITE, 0.4 + o.closing * 0.5);
    out.a = (0.05 + o.closing * 0.22) * (1 - d / R * 0.5);
  });
  // Hojas y polvo que lleva el viento.
  for (let i = 0; i < 12; i++) {
    const ph = (rand(o.seed, i) + time * (0.35 + rand(o.seed, i, 2) * 0.3)) % 1;
    const a = rand(o.seed, i, 3) * TAU + time * 3.2 * (1 + o.closing);
    const r = R * (0.25 + 0.7 * ph);
    p.dot(Math.cos(a) * r, Math.sin(a) * r * 0.9 - (1 - ph) * 3, i % 3 === 0 ? fromPixi(0x9ad66a) : streak, 0.9);
  }
  if (o.closing > 0.3) p.glow(0, 0, R * 0.5 * o.closing, WHITE, 0.55 * o.closing);
}

/** Remolino pequeño del Corazón del Tifón: embudo de viento visto de lado, con anillos que giran y polvo en la base. */
export function drawTwister(p: Painter, time: number, o: { height: number; color: number; fade: number; seed: number }) {
  const base = fromPixi(o.color);
  const streak = mix(base, WHITE, 0.65);
  const deep = mix(base, fromPixi(0x6a86b0), 0.6);
  const H = o.height;
  p.fade = o.fade;
  p.glow(0, -H * 0.5, H * 0.8, base, 0.2);
  p.shade(-H * 0.5, -H - 4, H * 0.5, 8, (x, y, out) => {
    if (y > 5) return;
    const t = clamp(-y / H);
    if (t > 1) return;
    const w = 2.5 + t * H * 0.3 + Math.sin(y * 0.4 - time * 6) * 0.8;
    const sway = Math.sin(time * 3 + t * 4) * 2.5 * t;
    const dx = x - sway;
    if (Math.abs(dx) > w) return;
    const band = Math.sin(y * 0.9 - time * 14 + dx * 0.45);
    out.c = band > 0.55 ? streak : band > -0.2 ? base : deep;
    out.a = 0.85;
  });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + time * 8;
    p.dot(Math.cos(a) * (6 + (i % 3)), 2 + Math.sin(a) * 2.5, i % 2 ? streak : deep, 0.8);
  }
}
