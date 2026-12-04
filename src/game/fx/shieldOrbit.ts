import { clamp, TAU } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Escudo del Laurel y del Sudario Carmesí, con el origen en el jugador: una carga por hueco orbitando (las vacías, tenues;
 * la próxima brilla al recuperarse) y una burbuja con el borde animado mientras quede alguna carga. Laurel: brotes con
 * dos hojas y burbuja de trazos que giran con un destello. Sudario: cristales rojos con púas y burbuja de espinas que
 * late. Función pura de `time` (s).
 */

export interface ShieldOrbitOptions {
  charges: number;
  slots: number;
  /** Progreso (0–1) de la próxima carga. */
  next: number;
  shroud: boolean;
}

export function drawShieldOrbit(p: Painter, time: number, o: ShieldOrbitOptions) {
  const base = fromPixi(o.shroud ? 0xff5a6a : 0x9fe8a0);
  const hot = mix(base, WHITE, 0.6);
  const dark = fromPixi(o.shroud ? 0x6a0f26 : 0x2f7a46);
  if (o.charges >= 1) {
    const R = 18 + Math.sin(time * 5) * 0.8;
    const a0 = o.shroud ? -time * 0.7 : time * 0.9;
    const n = o.shroud ? 56 : 72;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU;
      if (o.shroud) {
        // Espinas: zigzag que late hacia fuera.
        const r = R + (i % 2 ? 2 + Math.sin(time * 6 + i) : 0);
        p.dot(Math.cos(a) * r, Math.sin(a) * r, i % 2 ? hot : base, 0.85);
      }
    }
    if (!o.shroud) {
      // Laurel: aro continuo y visible, con tres tramos brillantes que giran por encima.
      p.ring(0, 0, R + 0.5, R - 1.5, mix(base, dark, 0.2));
      for (let k = 0; k < 3; k++) {
        const s0 = time * 1.1 + (k * TAU) / 3;
        for (let j = 0; j < 12; j++) p.dot(Math.cos(s0 + j * 0.05) * R, Math.sin(s0 + j * 0.05) * R, j % 4 === 0 ? WHITE : hot);
      }
    }
    const g = time * (o.shroud ? 2.4 : 1.7);
    for (let i = 0; i < 8; i++) p.dot(Math.cos(g - i * 0.09) * R, Math.sin(g - i * 0.09) * R, i < 2 ? WHITE : hot, 1 - i / 8);
  }
  for (let i = 0; i < o.slots; i++) {
    const a = time * 1.8 + (i / o.slots) * TAU;
    const alpha = i < o.charges ? 1 : i === Math.floor(o.charges) ? 0.2 + 0.6 * clamp(o.next) : 0.14;
    const x = Math.cos(a) * 14;
    const y = Math.sin(a) * 11;
    p.fade = alpha;
    p.glow(x, y, 6, base, 0.4);
    const spin = time * 3 + i;
    if (o.shroud) {
      // Cristal con cuatro púas que gira y un núcleo oscuro.
      for (let k = 0; k < 4; k++) {
        const t = spin + (k * TAU) / 4;
        p.line(x, y, x + Math.cos(t) * 3.6, y + Math.sin(t) * 3.6, k % 2 ? base : hot);
      }
      p.circle(x, y, 1.6, dark);
      p.dot(x, y, WHITE);
    } else {
      // Brote: dos hojas opuestas que giran en torno a una semilla luminosa.
      for (const s of [0, Math.PI]) {
        const t = spin + s;
        p.line(x, y, x + Math.cos(t) * 3.2, y + Math.sin(t) * 3.2, hot);
        p.dot(x + Math.cos(t) * 2.2 - Math.sin(t), y + Math.sin(t) * 2.2 + Math.cos(t), base);
        p.dot(x + Math.cos(t) * 2.2 + Math.sin(t), y + Math.sin(t) * 2.2 - Math.cos(t), base);
      }
      p.circle(x, y, 1.3, WHITE);
    }
  }
}
