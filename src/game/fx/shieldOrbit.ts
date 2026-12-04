import { clamp, TAU } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Escudo del Laurel (hojas verdes) y del Sudario Carmesí (espinas rojas), con el origen en el jugador: una hoja o espina
 * por carga que orbita (las vacías, tenues; la próxima brilla al acercarse a recuperarse) y, mientras quede alguna carga,
 * una burbuja con un reflejo que la recorre. Función pura de `time` (s).
 */

export interface ShieldOrbitOptions {
  /** Cargas actuales (puede ser fraccionario) y huecos totales. */
  charges: number;
  slots: number;
  /** Progreso (0–1) de la próxima carga. */
  next: number;
  shroud: boolean;
}

export function drawShieldOrbit(p: Painter, time: number, o: ShieldOrbitOptions) {
  const base = fromPixi(o.shroud ? 0xff5a6a : 0x9fe8a0);
  const hot = mix(base, WHITE, 0.6);
  if (o.charges >= 1) {
    const R = 17 + Math.sin(time * 4) * 0.6;
    p.ring(0, 0, R, R - 1, base, 0.35 + 0.08 * Math.min(3, o.charges));
    const a = time * 1.6;
    for (let i = 0; i < 9; i++) p.dot(Math.cos(a - i * 0.07) * R, Math.sin(a - i * 0.07) * R, i < 3 ? WHITE : hot, 1 - i / 9);
    p.glow(0, 0, R, base, 0.12);
  }
  for (let i = 0; i < o.slots; i++) {
    const a = time * 1.8 + (i / o.slots) * TAU;
    const full = i < o.charges;
    const alpha = full ? 1 : i === Math.floor(o.charges) ? 0.2 + 0.6 * clamp(o.next) : 0.14;
    const x = Math.cos(a) * 14;
    const y = Math.sin(a) * 11;
    const tx = -Math.sin(a);
    const ty = Math.cos(a);
    p.fade = alpha;
    if (o.shroud) {
      // Espina: punta afilada que apunta hacia fuera.
      const nx = Math.cos(a);
      const ny = Math.sin(a);
      p.line(x - tx * 2, y - ty * 2, x + nx * 4, y + ny * 4, hot);
      p.line(x + tx * 2, y + ty * 2, x + nx * 4, y + ny * 4, base);
      p.dot(x, y, base);
    } else {
      // Hoja: lente alargada con nervio.
      for (let k = -3; k <= 3; k++) {
        const w = Math.round(1.6 * (1 - Math.abs(k) / 4));
        for (let j = -w; j <= w; j++) p.dot(x + tx * k - ty * j, y + ty * k + tx * j, j === 0 ? hot : base);
      }
    }
    p.glow(x, y, 5, base, 0.35);
  }
}
