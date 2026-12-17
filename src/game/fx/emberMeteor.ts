import { clamp, noise2, rand, TAU } from './pixelfx/math.js';
import { mix, rgb, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Meteoros de Brasa y Lluvia de Cometas. El meteoro cae hacia abajo-izquierda (la estela sale hacia arriba-derecha), con
 * el origen en la roca: núcleo blanco, corteza de lava que gira y una cola larga de fuego, chispas y humo. El cometa
 * (`comet`) es más grande, con la cola más larga y azulada. Función pura del reloj `time` (s).
 */

const FIRE = [rgb(0x5a, 0x14, 0x10), rgb(0xc2, 0x2a, 0x12), rgb(0xff, 0x6a, 0x1a), rgb(0xff, 0xb3, 0x2e), rgb(0xff, 0xe9, 0x8a)];
const NORM = Math.hypot(0.4, 1);
const DIR = { x: 0.4 / NORM, y: -1 / NORM };

export interface MeteorOptions {
  /** Radio de la roca. */
  size: number;
  /** Lluvia de Cometas: más grande y con la cola más larga. */
  comet: boolean;
  seed: number;
}

export function drawEmberMeteor(p: Painter, time: number, o: MeteorOptions) {
  const R = o.size;
  const tail = R * (o.comet ? 9 : 6.5);
  const glow = fromPixi(o.comet ? 0xffb347 : 0xff7a2e);
  const smoke = fromPixi(0x3a2a2a);
  const icy = fromPixi(0x7fd8ff);
  const nx = -DIR.y;
  const ny = DIR.x;
  p.glow(0, 0, R * 2.6, glow, 0.5);
  // Cola: llamas turbulentas que se ensanchan, enfrían y se deshacen en humo.
  p.shade(-tail * 0.5, -tail - 6, tail * 0.5, R * 1.4, (x, y, out) => {
    const along = x * DIR.x + y * DIR.y;
    if (along < -R * 0.4 || along > tail) return;
    const across = Math.abs(x * nx + y * ny);
    const f = Math.max(0, along) / tail;
    const width = R * (1.05 - f * 0.55) + 1;
    const flow = noise2(x * 0.16 + time * 5, y * 0.16 + time * 11, o.seed) - 0.5;
    const dens = 1 - across / width + flow * (0.5 + f) - f * 0.85;
    if (dens < 0.08) {
      if (f > 0.35 && f < 0.95 && across < width * 1.1 && noise2(x * 0.3, y * 0.3 + time * 3, o.seed + 5) > 0.68) {
        out.c = smoke;
        out.a = 0.4 * (1 - f);
      }
      return;
    }
    const heat = clamp(dens * 1.3 - f * 0.3);
    const i = Math.min(FIRE.length - 1, Math.floor(heat * FIRE.length));
    out.c = heat > 0.9 ? WHITE : o.comet && f > 0.4 ? mix(FIRE[i], icy, (f - 0.4) * 0.8) : FIRE[i];
    out.a = clamp(dens * 4);
    out.l = FIRE[Math.min(FIRE.length - 1, i + 1)];
    out.k = heat * 0.2;
  });
  // Chispas que se desprenden de la cola.
  for (let i = 0; i < 10; i++) {
    const s = (rand(o.seed, i, 1) + time * (0.8 + rand(o.seed, i, 2) * 0.6)) % 1;
    const d = s * tail * 0.9;
    const off = (rand(o.seed, i, 3) - 0.5) * R * 1.6;
    p.dot(DIR.x * d + nx * off, DIR.y * d + ny * off, i % 3 === 0 ? WHITE : FIRE[4], 1 - s);
  }
  // Roca: corteza oscura de lava que gira, con borde incandescente y núcleo blanco.
  const spin = time * 6;
  for (let i = 0; i < 9; i++) {
    const a = spin + (i / 9) * TAU;
    const rr = R * (0.8 + 0.25 * Math.sin(i * 2.4));
    p.circle(Math.cos(a) * rr * 0.35, Math.sin(a) * rr * 0.35, R * 0.7, i % 2 ? fromPixi(0x4a2a1e) : fromPixi(0x3a2016));
  }
  p.circle(0, 0, R * 0.62, FIRE[2]);
  p.circle(-R * 0.1, -R * 0.1, R * 0.42, FIRE[3]);
  p.circle(-R * 0.15, -R * 0.15, R * 0.22, WHITE);
}
