import { clamp, noise2, rand } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Ráfaga del Viento Cortante (turquesa, ondulante, con remolinos en el frente) y de la Danza del Vendaval (carmesí y rosa, vetas
 * rectas), mirando a la derecha con el origen en el jugador: una masa de aire en abanico surcada por vetas finas que
 * corren hacia delante. El frente no se corta: se deshace en motas dispersas. Función pura de `u` (0–1).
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
  const sacred = !o.crimson;
  p.fade = Math.pow(1 - u, 0.6);
  p.shade(0, -E, E, E, (x, y, out) => {
    if (x < 0 || x > front + 6) return;
    // Viento Cortante: el aire ondula en remolinos; el Vendaval corre recto.
    const yy = sacred ? y + Math.sin(x * 0.13 - u * 9) * (2 + x * 0.05) : y;
    const spread = (sacred ? 0.2 : 0.15) * R + x * (sacred ? 0.75 : 0.6);
    const q = Math.abs(yy) / spread;
    if (q > 1) return;
    const f = x / Math.max(1, front);
    // El frente se deshace: cuanto más cerca de la punta, menos píxeles sobreviven (disperso, sin corte recto).
    const span = R * (sacred ? 0.22 : 0.35);
    const gone = clamp((x - (front - span)) / (span + 6));
    if (gone > 0 && noise2(x * 0.7, y * 0.7, o.seed + 9) < gone * 1.15) return;
    const v = noise2(x * (sacred ? 0.03 : 0.045) - u * 5, yy * (sacred ? 0.4 : 0.55), o.seed);
    const k = Math.pow(clamp((v - (sacred ? 0.28 : 0.45)) * (sacred ? 4 : 3)), sacred ? 0.8 : 1.2) * (1 - q * q) * (0.35 + 0.65 * Math.min(1, f));
    if (k < 0.12) {
      // Viento Cortante: velo de aire entre las vetas, para que se lea como una masa y no como puntos.
      if (sacred) {
        out.c = body;
        out.a = 0.5 * (1 - q) * (0.4 + 0.6 * Math.min(1, f));
      }
      return;
    }
    out.c = k > 0.7 ? WHITE : k > 0.4 ? streak : mix(body, edge, 0.4);
    out.a = sacred ? 1 : clamp(k * 1.1);
  });
  // Motas que se lleva el viento, más allá del frente.
  for (let i = 0; i < 14; i++) {
    const s = (rand(o.seed, i, 1) * 0.8 + u * 0.7) % 1;
    const y = (rand(o.seed, i, 2) - 0.5) * (0.4 * R + front * s);
    p.dot(Math.min(R + 4, front * (0.6 + 0.5 * s)), y, i % 3 ? streak : edge, 0.8 * (1 - s));
  }
  // Viento Cortante: dos remolinos pequeños que se enroscan en el frente.
  if (sacred) {
    for (const side of [-1, 1]) {
      const cx = front * 0.92;
      const cy = side * (0.18 * R + front * 0.35);
      for (let i = 0; i < 14; i++) {
        const a = i * 0.55 + u * 8 * side;
        const r = 1 + i * 0.4;
        p.dot(cx + Math.cos(a) * r, cy + Math.sin(a) * r, i < 3 ? WHITE : streak, (1 - i / 15) * 0.9);
      }
    }
  }
}
