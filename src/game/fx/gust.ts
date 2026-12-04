import { clamp, rand } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Ráfaga del Viento Sacro (turquesa) y del Vendaval Carmesí (carmesí y rosa), mirando a la derecha con el origen en el
 * jugador: una media luna que barre hacia delante, con filo claro, rachas que se adelantan y remolinos que se apagan.
 * Función pura de `u` (0–1).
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
  const sweep = 1 - Math.pow(1 - clamp(u * 2.5), 2);
  p.fade = Math.pow(1 - u, 0.7);
  const R = o.reach * (0.45 + 0.55 * sweep);
  const span = 1.0;
  const steps = Math.max(12, Math.round(R * 1.4));
  // Media luna: borde exterior en R y borde interior más cerrado, con grosor que se afina en las puntas.
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const a = (f - 0.5) * 2 * span;
    const thick = Math.pow(Math.cos(a / span * 1.45), 1.2) * R * 0.32 * (1 - u * 0.5);
    const cx = Math.cos(a);
    const sy = Math.sin(a);
    for (let d = 0; d <= thick; d += 1) {
      const r = R - d;
      const k = d / Math.max(1, thick);
      p.dot(cx * r, sy * r * 0.85, k < 0.15 ? WHITE : k < 0.4 ? edge : mix(body, edge, 0.3), 0.35 + 0.65 * (1 - k));
    }
    p.dot(cx * (R + 1), sy * (R + 1) * 0.85, edge, 0.6);
  }
  p.glowLine(0, -R * 0.7, 0, R * 0.7, R * 0.5, body, 0.1);
  // Rachas que se adelantan y se estiran.
  for (let i = 0; i < 5; i++) {
    const lane = (i - 2) * R * 0.22;
    const push = R * (0.2 + 0.9 * sweep) - Math.abs(lane) * 0.4 + (i % 2) * 6;
    const len = R * (0.25 + 0.4 * u) * (i % 2 ? 0.7 : 1);
    p.line(push - len, lane, push, lane, streak, 0.75);
    p.dot(push, lane, WHITE);
  }
  // Remolinos que se quedan atrás.
  for (let i = 0; i < 6; i++) {
    const a = rand(o.seed, i) * 2 - 1;
    const r = R * (0.3 + rand(o.seed, i, 1) * 0.5);
    const t = u * 4 + i;
    p.dot(Math.cos(a) * r + Math.cos(t) * 2, Math.sin(a) * r * 0.85 + Math.sin(t) * 2, streak, 0.6 * (1 - u));
  }
}
