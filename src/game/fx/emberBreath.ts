import { clamp, noise2, rand } from './pixelfx/math.js';
import { mix, rgb, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Aliento de Brasa y Aliento del Volcán, mirando a la derecha con el origen en la boca de la bestia: un chorro de fuego
 * en cono con núcleo blanco, llamas turbulentas que corren hacia fuera, chispas y, en el extremo, humo. El Volcán es
 * lava: más largo y ancho, de rojo oscuro a amarillo y con goterones incandescentes. Función pura del reloj `time` (s).
 */

export interface BreathOptions {
  reach: number;
  /** Mitad del ángulo del cono (rad). */
  half: number;
  volcano: boolean;
  /** Opacidad general (0–1: se enciende y se apaga). */
  fade: number;
  seed: number;
}

const FIRE = [rgb(0x5a, 0x14, 0x10), rgb(0xc2, 0x2a, 0x12), rgb(0xff, 0x6a, 0x1a), rgb(0xff, 0xb3, 0x2e), rgb(0xff, 0xe9, 0x8a)];
const LAVA = [rgb(0x2a, 0x0c, 0x18), rgb(0x8a, 0x16, 0x1a), rgb(0xe0, 0x3a, 0x12), rgb(0xff, 0x8a, 0x1a), rgb(0xff, 0xd8, 0x5a)];

export function drawBreath(p: Painter, time: number, o: BreathOptions) {
  const R = o.reach;
  const ramp = o.volcano ? LAVA : FIRE;
  const glow = fromPixi(o.volcano ? 0xff5a1f : 0xff8a2a);
  const smoke = fromPixi(0x3a2a2a);
  const tan = Math.tan(o.half);
  const E = Math.ceil(R * tan) + 12;
  p.fade = o.fade;
  p.glow(8, 0, 22, glow, 0.8);
  p.glow(R * 0.45, 0, R * 0.55, glow, 0.22);
  p.shade(-6, -E, R + 14, E, (x, y, out) => {
    if (x < -4) return;
    const f = Math.max(0, x) / R;
    // Posición en el cono: 0 en el eje, 1 en el borde; el borde se come a bocados con ruido que corre hacia fuera.
    const q = Math.abs(y) / (2 + Math.max(0, x) * tan);
    const flow = noise2(x * 0.09 - time * (o.volcano ? 6 : 9), y * 0.13 + o.seed, o.seed) - 0.5;
    const flow2 = noise2(x * 0.2 - time * 13, y * 0.22, o.seed + 7) - 0.5;
    const dens = (1 - Math.pow(q, 1.6)) * (1 - Math.pow(f, 1.5)) + flow * (0.5 + f) * 0.9 + flow2 * 0.25;
    if (dens < 0.1) {
      // Humo oscuro y ralo en la punta.
      if (f > 0.55 && f < 1.1 && q < 0.9 && dens > -0.1 && noise2(x * 0.3, y * 0.3 - time * 2, o.seed + 3) > 0.62) {
        out.c = smoke;
        out.a = 0.45 * (1 - f * 0.5);
      }
      return;
    }
    const heat = clamp(dens * 1.25 - f * 0.25);
    const i = Math.min(ramp.length - 1, Math.floor(heat * ramp.length));
    out.c = heat > 0.93 ? WHITE : ramp[i];
    out.a = clamp(dens * 5);
    out.l = ramp[Math.min(ramp.length - 1, i + 1)];
    out.k = heat * 0.2;
  });
  // Chispas y goterones que salen despedidos del chorro.
  const n = o.volcano ? 20 : 16;
  for (let i = 0; i < n; i++) {
    const s = (rand(o.seed, i, 1) * 0.9 + time * (0.7 + rand(o.seed, i, 5) * 0.5)) % 1;
    const x = s * R * 1.05;
    const y = (rand(o.seed, i, 2) - 0.5) * 2 * (2 + x * tan) * 0.8;
    const hot = i % 3 === 0 ? WHITE : ramp[4];
    p.dot(x, y, hot, 1 - s);
    if (o.volcano && i % 4 === 0) p.dot(x, y + s * 5, ramp[3], 1 - s);
    else p.dot(x + 1, y, mix(ramp[3], ramp[2], s), (1 - s) * 0.8);
  }
}

/** Lengua de lava que brota del suelo en el extremo del Aliento del Volcán (`u` 0–1: sube, estalla y se apaga). */
export function drawLavaTongue(p: Painter, u: number, o: { height: number; seed: number }) {
  const h = o.height * Math.sin(Math.min(1, u * 1.6) * Math.PI * 0.5);
  const out = 1 - clamp((u - 0.55) / 0.45);
  p.fade = out;
  p.glow(0, -h * 0.4, o.height * 0.9, fromPixi(0xff5a1f), 0.5);
  p.shade(-10, -o.height - 8, 10, 6, (x, y, c) => {
    if (y > 2) return;
    const t = -y / Math.max(1, h);
    if (t > 1) return;
    const w = (1 - t) * (5 + Math.sin(u * 9 + y * 0.3) * 1.2) + 0.6;
    const wob = (noise2(y * 0.15 - u * 8, o.seed, o.seed) - 0.5) * 4;
    if (Math.abs(x - wob) > w) return;
    const core = Math.abs(x - wob) < w * 0.45;
    c.c = t > 0.8 ? LAVA[4] : core ? LAVA[3] : LAVA[2];
    c.a = 1;
    c.l = LAVA[3];
    c.k = 0.2;
  });
  for (let i = 0; i < 8; i++) {
    const a = rand(o.seed, i) * 3.1 - 1.55;
    const d = u * o.height * (0.5 + rand(o.seed, i, 2));
    p.dot(Math.sin(a) * d, -h - Math.cos(a) * d * 0.7 + d * d * 0.02, i % 2 ? LAVA[4] : LAVA[3], 1 - u);
  }
}
