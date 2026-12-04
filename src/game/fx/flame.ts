import { clamp, noise2, rand } from './pixelfx/math.js';
import { mix, rgb, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Llama de hechizo con la base en el origen y la punta hacia arriba: lengua que ondula y parpadea, del blanco amarillento
 * del núcleo al rojo del borde, con chispas que suben. `phase` (0–1) es un ciclo completo (se repite sin salto), así que
 * sirve para precalcular unos pocos fotogramas en bucle.
 */

export interface FlameOptions {
  /** Altura de la llama en píxeles. */
  height: number;
  color: number;
  seed: number;
}

const TAU = Math.PI * 2;

export function drawFlame(p: Painter, phase: number, o: FlameOptions) {
  const { height: H, seed } = o;
  const base = fromPixi(o.color);
  const hot = mix(base, rgb(255, 240, 170), 0.7);
  const deep = mix(base, rgb(120, 15, 10), 0.65);
  const half = Math.ceil(H * 0.55) + 2;
  const a = phase * TAU;

  p.shade(-half, -Math.ceil(H) - 2, half, 2, (x, y, out) => {
    const h = -y / H;
    if (h < -0.05 || h > 1) return;
    // Ancho a cada altura: panza abajo que se afila en una punta que se bambolea.
    const sway = Math.sin(a + h * 3.4) * H * 0.09 * h + Math.sin(a * 2 + seed) * H * 0.03 * h;
    const width = H * 0.34 * Math.pow(1 - h, 0.7) * (0.8 + 0.3 * Math.sin(a * 2 + h * 5));
    const dx = Math.abs(x - sway);
    const flicker = (noise2(x * 0.3 + Math.cos(a) * 2, y * 0.3 + Math.sin(a) * 2, seed) - 0.5) * 0.35;
    const q = dx / (width + 0.001) + flicker;
    if (q > 1) return;
    const heat = (1 - q) * (1 - h * 0.65);
    out.c = heat > 0.62 ? WHITE : heat > 0.42 ? hot : heat > 0.2 ? base : deep;
    out.a = clamp(0.4 + heat * 1.6);
    if (heat > 0.25) {
      out.l = base;
      out.k = 0.18 * heat;
    }
  });
  // Chispas que se desprenden de la punta.
  for (let i = 0; i < 3; i++) {
    const t = (phase + i / 3) % 1;
    p.dot((rand(seed, i) - 0.5) * H * 0.4 + Math.sin(a + i) * 2, -H * (0.5 + 0.55 * t), i % 2 ? hot : base, 1 - t);
  }
  p.glow(0, -H * 0.35, H * 0.75, base, 0.3);
}
