import { clamp, ease, noise2, rand, smooth } from './pixelfx/math.js';
import { mix, rgb, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Explosión de fuego (Mecha Detonante y Llamas de Hechizografía), vista desde arriba y con el origen en el centro:
 * destello, bola de fuego turbulenta que pasa de blanco a rojo, onda de choque, chispas y humo que queda. `u` (0–1).
 */

export interface FireBurstOptions {
  radius: number;
  color: number;
  seed: number;
}

const SMOKE = rgb(0x3a, 0x30, 0x32);

export function drawFireBurst(p: Painter, u: number, o: FireBurstOptions) {
  const { radius, seed } = o;
  const base = fromPixi(o.color);
  const hot = mix(base, rgb(255, 235, 150), 0.7);
  const ember = mix(base, rgb(120, 20, 10), 0.6);
  const r = Math.max(3, radius * ease.outCubic(clamp(u * 1.5)));
  p.fade = 1 - smooth(0.7, 1, u);
  const E = Math.ceil(r * 1.3 + 3);

  p.shade(-E, -E, E, E, (x, y, out) => {
    const d = Math.hypot(x, y);
    const turbulence = (noise2(x * 0.22, y * 0.22 - u * 3, seed) - 0.5) * 0.5;
    const q = d / r + turbulence;
    if (q > 1) return;
    const heat = (1 - q) * (1 - u * 0.75) + 0.1 * (1 - u);
    out.c = heat > 0.78 ? WHITE : heat > 0.55 ? hot : heat > 0.3 ? base : heat > 0.12 ? ember : SMOKE;
    out.a = clamp(0.35 + heat * 1.4 - u * 0.3);
    if (heat > 0.3) {
      out.l = base;
      out.k = 0.3 * heat;
    }
  });

  // Onda de choque y destello inicial.
  const wave = ease.outQuad(clamp(u / 0.6));
  if (wave < 1) p.ring(0, 0, radius * 1.1 * wave + 2, 1.2, hot, 0.8 * (1 - wave));
  const flash = clamp(1 - u / 0.25);
  if (flash > 0) {
    p.glow(0, 0, radius * 1.4, base, 0.8 * flash);
    p.circle(0, 0, radius * 0.35 * flash, WHITE);
  }
  // Chispas que salen despedidas y humo que se queda.
  const tau = u * 0.45;
  for (let i = 0; i < 10; i++) {
    const a = rand(seed, i) * 6.283;
    const v = radius * (2 + 3 * rand(seed, i, 1));
    p.dot(Math.cos(a) * v * tau, Math.sin(a) * v * tau + 120 * tau * tau, i % 3 ? hot : WHITE, 1 - u);
  }
  if (u > 0.4) {
    for (let i = 0; i < 6; i++) {
      const a = rand(seed, i, 7) * 6.283;
      p.circle(Math.cos(a) * radius * 0.5, Math.sin(a) * radius * 0.4 - (u - 0.4) * 14, 2 + rand(seed, i, 8) * 2, SMOKE, 0.5 * (1 - u));
    }
  }
}
