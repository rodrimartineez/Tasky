import { clamp, ease, noise2, rand, smooth, TAU } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Remate de la Espada de la Victoria: columna de luz dorada que cae del cielo sobre el objetivo, con el origen en el
 * punto de impacto. Nada de rectángulos: la columna baja como un haz de bordes irregulares que se deshilachan, con un
 * filo de espada brillante en la punta; al tocar el suelo estalla en un fogonazo con onda, runas, rayos cortos y motas
 * que suben, y se apaga estrechándose. Función pura de `u` (0–1 de su vida).
 */

export interface HolyPillarOptions {
  /** Altura de la columna sobre el impacto y su semiancho, en píxeles. */
  height: number;
  half: number;
  color: number;
  seed: number;
}

export function drawHolyPillar(p: Painter, u: number, o: HolyPillarOptions) {
  const { height: H, seed } = o;
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.6);
  const deep = mix(base, fromPixi(0xff8a1e), 0.45);
  p.fade = 1 - smooth(0.65, 1, u);

  // Caída: la punta baja del cielo en el primer quinto de la vida; luego la columna se ensancha y se estrecha al apagarse.
  const drop = ease.outCubic(clamp(u / 0.2));
  const tip = -H + H * drop;
  const landed = u >= 0.2;
  const width = o.half * (landed ? 1 + 0.5 * Math.sin(clamp((u - 0.2) / 0.25) * Math.PI) : 0.7) * (1 - smooth(0.55, 1, u) * 0.8);
  const tick = Math.floor(u * 24);

  // Halo ancho y cuerpo con bordes que se deshilachan (ruido por fila y por fotograma).
  p.glowLine(0, -H, 0, tip, width * 2.4, base, 0.35);
  for (let y = Math.floor(-H); y <= tip; y++) {
    const s = (y + H) / H;
    const taper = 0.55 + 0.45 * s;
    const left = width * taper * (0.7 + 0.5 * noise2(y * 0.21, tick, seed));
    const right = width * taper * (0.7 + 0.5 * noise2(y * 0.21, tick, seed + 7));
    p.rect(-left, y, left + right, 1, deep, 0.55);
    const cl = left * 0.55 * (0.8 + 0.4 * noise2(y * 0.4, tick, seed + 3));
    const cr = right * 0.55 * (0.8 + 0.4 * noise2(y * 0.4, tick, seed + 5));
    p.rect(-cl, y, cl + cr, 1, hot, 0.9);
    const core = Math.max(0.5, width * 0.18 * (0.7 + 0.6 * noise2(y * 0.6, tick, seed + 9)));
    p.rect(-core, y, core * 2, 1, WHITE);
  }
  // Hebras de luz que se enroscan por fuera de la columna.
  for (let k = 0; k < 2; k++) {
    let px = 0;
    let py = -H;
    for (let y = -H; y <= tip; y += 3) {
      const x = Math.sin(y * 0.09 + u * 18 + k * Math.PI) * width * 1.2;
      if (y > -H) p.line(px, py, x, y, k ? hot : WHITE, 0.6);
      px = x;
      py = y;
    }
  }
  // Filo de espada en la punta mientras cae.
  if (!landed) {
    const w = width * 1.3;
    p.glow(0, tip, w * 2.5, hot, 0.9);
    p.beam(-w, tip - 6, 0, tip + 6, 1.4, WHITE);
    p.beam(w, tip - 6, 0, tip + 6, 1.4, WHITE);
    return;
  }

  // Impacto: fogonazo, onda elíptica, sello de runas, rayos cortos y motas que suben.
  const t = (u - 0.2) / 0.8;
  const flash = clamp(1 - t / 0.25);
  if (flash > 0) {
    p.glow(0, 0, 20 + 26 * flash, base, 0.95 * flash);
    p.circle(0, 0, 2 + 6 * flash, WHITE);
  }
  p.glow(0, 0, 14 + width, base, 0.5 * (1 - t));
  const wave = ease.outCubic(clamp(t / 0.6));
  if (wave < 1) {
    const R = 6 + H * 0.45 * wave;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU;
      p.dot(Math.cos(a) * R, Math.sin(a) * R * 0.4, i % 2 ? hot : WHITE, 1 - wave);
    }
  }
  // Runas que giran en el suelo.
  const runeR = 10 + width;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + t * 3;
    const x = Math.cos(a) * runeR;
    const y = Math.sin(a) * runeR * 0.4;
    p.line(x - 1.5, y, x + 1.5, y, hot, 0.8 * (1 - t));
    p.line(x, y - 1.5, x, y + 1.5, hot, 0.8 * (1 - t));
  }
  // Rayos cortos que saltan del impacto.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + rand(seed, i, 70);
    const len = (6 + 10 * rand(seed, i, 71)) * ease.outQuad(clamp(t / 0.3));
    let x = 0;
    let y = 0;
    for (let k = 1; k <= 3; k++) {
      const jx = Math.cos(a) * len * (k / 3) + (rand(seed, i, k + 80) - 0.5) * 3;
      const jy = (Math.sin(a) * len * (k / 3)) * 0.5 + (rand(seed, i, k + 90) - 0.5) * 2;
      p.line(x, y, jx, jy, k === 1 ? WHITE : hot, 1 - t);
      x = jx;
      y = jy;
    }
  }
  // Motas que suben a lo largo de la columna.
  for (let i = 0; i < 10; i++) {
    const x = (rand(seed, i, 100) - 0.5) * width * 3;
    const y = -((rand(seed, i, 101) * 0.6 + t) % 1) * H * 0.8;
    p.dot(x, y, i % 3 ? hot : WHITE, 1 - t);
  }
}
