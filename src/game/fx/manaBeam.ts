import { clamp, noise2, rand } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Columna de luz de la Canción de Maná y el Himno Estelar, con el origen en su centro: haz que se afila en los
 * extremos y ondula, con hilos de energía que suben, bordes brillantes y notas que ascienden; la evolución, dorada,
 * trenza dos hebras y recibe polvo que fluye hacia el centro. Función pura del reloj `time` (s).
 */

export interface ManaBeamOptions {
  /** Mitad del ancho y mitad del alto, en píxeles. */
  halfWidth: number;
  halfHeight: number;
  evolved: boolean;
  /** Opacidad (0–1). */
  fade: number;
  seed: number;
}

export function drawManaBeam(p: Painter, time: number, o: ManaBeamOptions) {
  const { halfWidth: hw, halfHeight: hh, evolved, seed } = o;
  const base = fromPixi(evolved ? 0xffc86b : 0x8fb8ff);
  const hot = mix(base, WHITE, 0.6);
  p.fade = o.fade;
  const W = Math.ceil(hw * 1.25) + 2;

  p.shade(-W, -hh, W, hh, (x, y, out) => {
    const t = (y + hh) / (2 * hh);
    const taper = Math.pow(Math.sin(Math.PI * clamp(t)), 0.45);
    const half = hw * (evolved ? 1.05 : 1) * taper * (1 + Math.sin(time * 9 + y * 0.1) * 0.13);
    const dx = Math.abs(x);
    if (dx > half) return;
    const q = dx / (half + 0.001);
    // Hilos que suben por dentro del haz.
    const flow = noise2(x * 0.45, y * 0.06 + time * 3, seed);
    const heat = (1 - q * 0.8) * (0.55 + flow * 0.8);
    if (q > 0.88) {
      out.c = hot;
      out.a = 0.9 * taper;
    } else {
      out.c = heat > 0.85 ? WHITE : heat > 0.55 ? hot : base;
      out.a = clamp((0.25 + heat * 0.9) * Math.min(1, taper * 1.4));
    }
    out.l = base;
    out.k = 0.18 * heat * taper;
  });

  if (evolved) {
    // Dos hebras trenzadas a lo largo del haz y polvo dorado que fluye hacia el centro.
    for (let y = -hh * 0.85; y < hh * 0.85; y += 2) {
      const t = (y + hh) / (2 * hh);
      const half = hw * Math.pow(Math.sin(Math.PI * t), 0.45);
      for (const side of [-1, 1]) p.dot(Math.sin(time * 6 + y * 0.09) * half * 0.7 * side, y, WHITE, 0.8);
    }
    for (let i = 0; i < 14; i++) {
      const phase = (time * 0.9 + i / 14) % 1;
      const side = i % 2 ? 1 : -1;
      const x = side * hw * 2.4 * (1 - phase);
      const y = Math.sin(i * 12.9) * hh * 0.8;
      p.line(x, y, x + side * (-3 - phase * 2), y, hot, Math.sin(Math.PI * phase));
    }
  }
  // Notas que suben por el haz.
  const notes = evolved ? 7 : 4;
  for (let i = 0; i < notes; i++) {
    const rise = (time * 0.6 + i / notes + rand(seed, i) * 0.1) % 1;
    const x = Math.sin(time * 3 + i * 1.7) * hw * 0.55;
    const y = hh * 0.85 - rise * hh * 1.7;
    p.rect(x - 1, y - 1, 2, 2, WHITE, Math.sin(Math.PI * rise));
    p.glow(x, y, 6, base, 0.5 * Math.sin(Math.PI * rise));
  }
}
