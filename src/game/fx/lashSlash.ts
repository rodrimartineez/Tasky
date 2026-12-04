import { clamp, ease, rand, smooth } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Latigazo, mirando a la derecha y centrado en el tajo (`reach` de largo): la cuerda se estira con una onda, deja
 * imágenes fantasma, restalla en la punta con un fogonazo en cruz y suelta chispas. Función pura de `u` (0–1).
 */

export interface LashOptions {
  reach: number;
  /** Colores del cuerpo, el brillo y la punta (0xRRGGBB). */
  body: number;
  hot: number;
  tip: number;
  seed: number;
}

/** Duración de un latigazo, en segundos (solo para escalar el vuelo de las chispas). */
const SECONDS = 0.25;
const CRACK_AT = 0.34;

export function drawLashSlash(p: Painter, u: number, o: LashOptions) {
  const { reach, seed } = o;
  const body = fromPixi(o.body);
  const hot = fromPixi(o.hot);
  const tip = fromPixi(o.tip);
  const sweepAt = (k: number) => ease.outCubic(clamp(k * 2.8));
  p.fade = 1 - smooth(0.62, 1, u);

  const points = Math.max(14, Math.round(reach / 3));
  const pathAt = (sw: number, k: number) => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i <= points; i++) {
      const s = i / points;
      xs.push(-reach / 2 + s * reach * sw);
      ys.push(-(1 - sw) * 12 * Math.sin(Math.PI * s) + Math.sin(s * Math.PI * 2.5 - k * 18) * 5 * s * (1 - k));
    }
    return { xs, ys };
  };

  // Imágenes fantasma: dónde estaba la cuerda hace un instante (punteadas, cada vez más tenues).
  for (let g = 3; g >= 1; g--) {
    const k = u - g * 0.045;
    if (k <= 0) continue;
    const { xs, ys } = pathAt(sweepAt(k), k);
    const prev = p.fade;
    p.fade = prev * (0.62 - g * 0.14);
    for (let i = 1; i <= points; i++) p.beam(xs[i - 1], ys[i - 1], xs[i], ys[i], 4 - g * 0.8, hot);
    p.fade = prev;
  }

  const sweep = sweepAt(u);
  const { xs, ys } = pathAt(sweep, u);
  // Halo de luz, contorno oscuro y cuerda: gruesa en el mango y fina en la punta.
  for (let i = 1; i <= points; i += 2) p.glowLine(xs[i - 1], ys[i - 1], xs[Math.min(points, i + 1)], ys[Math.min(points, i + 1)], 9, hot, 0.4);
  for (let i = 1; i <= points; i++) {
    const s = i / points;
    const w = 6.4 - 3.6 * s;
    p.beam(xs[i - 1], ys[i - 1], xs[i], ys[i], w + 1.6, mix(body, 0, 0.5));
    p.beam(xs[i - 1], ys[i - 1], xs[i], ys[i], w, s > 0.75 ? tip : s > 0.3 ? hot : body);
    if (s > 0.15) p.beam(xs[i - 1], ys[i - 1], xs[i], ys[i], Math.max(1, w * 0.4), WHITE, 0.95);
  }

  // Restallido en la punta.
  const tx = xs[points];
  const ty = ys[points];
  const crack = sweep > 0.92 ? clamp(1 - (u - CRACK_AT) / 0.34) : 0;
  if (crack > 0) {
    const r = 4 + 7 * (1 - crack);
    p.line(tx - r, ty, tx + r, ty, WHITE);
    p.line(tx, ty - r, tx, ty + r, WHITE);
    p.line(tx - r * 0.6, ty - r * 0.6, tx + r * 0.6, ty + r * 0.6, tip, crack);
    p.line(tx - r * 0.6, ty + r * 0.6, tx + r * 0.6, ty - r * 0.6, tip, crack);
    p.ring(tx, ty, 3 + 10 * (1 - crack), 1.2, hot, crack);
    p.glow(tx, ty, 18, tip, 0.8 * crack);
    // Chispas: salen hacia delante, caen con la gravedad y se apagan.
    const tau = Math.max(0, u - CRACK_AT) * SECONDS;
    for (let i = 0; i < 9; i++) {
      const a = (rand(seed, i) - 0.5) * 2.2;
      const v = 50 + 90 * rand(seed, i, 1);
      const x = tx + Math.cos(a) * v * tau;
      const y = ty + Math.sin(a) * v * tau + 140 * tau * tau;
      p.dot(x, y, i % 2 ? tip : hot, crack);
      p.dot(x - Math.cos(a) * 2, y - Math.sin(a) * 2 - 0.5, hot, crack * 0.6);
    }
  }
  // Giro del mango: un pequeño destello al soltar el latigazo.
  if (u < 0.2) p.glow(-reach / 2, ys[0], 12, hot, 0.6 * (1 - u / 0.2));
}
