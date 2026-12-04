import { clamp, ease, rand, smooth, TAU } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Rayo del cielo, con el origen en el punto de impacto: un tronco quebrado con ramas que parpadea, un fogonazo en
 * el suelo con onda y arcos que corren por él, chispas y una marca chamuscada. Función pura de `u` (0–1).
 */

export interface LightningOptions {
  /** Altura del rayo sobre el punto de impacto y desvío horizontal de su punta, en píxeles. */
  height: number;
  topDx: number;
  color: number;
  seed: number;
  /** Radio de la onda del suelo. */
  reach: number;
}

const SEGMENTS = 13;
const SECONDS = 0.3;

export function drawLightningStrike(p: Painter, u: number, o: LightningOptions) {
  const { height, topDx, seed, reach } = o;
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.6);
  p.fade = 1 - smooth(0.7, 1, u);

  // El rayo parpadea entre dos formas y se apaga en el último tercio.
  const flicker = Math.floor(u * 7) % 2;
  const alive = u < 0.62 && !(u > 0.34 && u < 0.4);
  const spine: [number, number][] = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    const s = i / SEGMENTS;
    const jag = i === 0 || i === SEGMENTS ? 0 : (rand(seed, i, flicker) - 0.5) * 16 * Math.sin(s * Math.PI * 0.9 + 0.2);
    spine.push([topDx * (1 - s) + jag, -height * (1 - s)]);
  }
  if (alive) {
    for (let i = 1; i <= SEGMENTS; i++) {
      const [x0, y0] = spine[i - 1];
      const [x1, y1] = spine[i];
      p.glowLine(x0, y0, x1, y1, 9, base, 0.5);
      p.beam(x0, y0, x1, y1, 4, mix(base, 0, 0.25));
      p.beam(x0, y0, x1, y1, 2.4, hot);
      p.beam(x0, y0, x1, y1, 1, WHITE);
    }
    // Ramas: salen del tronco hacia un lado y se afinan.
    for (let b = 0; b < 3; b++) {
      const at = 3 + Math.floor(rand(seed, b, 40) * (SEGMENTS - 5));
      const dir = rand(seed, b, 41) < 0.5 ? -1 : 1;
      let [x, y] = spine[at];
      for (let k = 0; k < 4; k++) {
        const nx = x + dir * (4 + rand(seed, b, k + 50) * 6);
        const ny = y + 4 + rand(seed, b, k + 60) * 7;
        p.line(x, y, nx, ny, k < 2 ? hot : base);
        x = nx;
        y = ny;
      }
    }
  }

  // Impacto: fogonazo, onda del suelo, arcos y chispas.
  const flash = clamp(1 - u / 0.3);
  if (flash > 0) {
    p.glow(0, 0, 26 + 22 * flash, base, 0.95 * flash);
    p.circle(0, 0, 2 + 5 * flash, WHITE);
  }
  p.glow(0, 0, 18, base, 0.55 * (1 - u));
  const wave = ease.outCubic(clamp(u / 0.5));
  if (wave < 1) p.ring(0, 0, 3 + reach * wave, 1.4, hot, 1 - wave);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + rand(seed, i, 70);
    const len = (7 + 10 * rand(seed, i, 71)) * ease.outQuad(clamp(u / 0.35));
    let x = 0;
    let y = 0;
    for (let k = 1; k <= 3; k++) {
      const jx = Math.cos(a) * len * (k / 3) + (rand(seed, i, k + 80) - 0.5) * 3;
      const jy = Math.sin(a) * len * (k / 3) + (rand(seed, i, k + 90) - 0.5) * 3;
      p.line(x, y, jx, jy, k === 1 ? WHITE : hot, 1 - u);
      x = jx;
      y = jy;
    }
  }
  const tau = u * SECONDS;
  for (let i = 0; i < 12; i++) {
    const a = -Math.PI / 2 + (rand(seed, i, 100) - 0.5) * 2.6;
    const v = 60 + 110 * rand(seed, i, 101);
    p.dot(Math.cos(a) * v * tau, Math.sin(a) * v * tau + 200 * tau * tau, i % 3 ? hot : WHITE, 1 - u);
  }
  // Marca chamuscada.
  p.circle(0, 0, 4 + reach * 0.15, mix(base, 0, 0.85), 0.55 * smooth(0.05, 0.25, u));
}
