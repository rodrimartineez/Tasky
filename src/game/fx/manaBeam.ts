import { clamp, rand } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Columna de la Corriente Ascendente y la Tornado Celeste, con el origen en su centro: un hilo de viento que ondula y se
 * afila en los extremos, rachas que se enroscan a su alrededor, un halo tenue, destellos que suben y, en la evolución
 * (turquesa intenso), una tercera racha y más destellos. Ligera y calada: nada de bloque macizo. Función pura de `time` (s).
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
  const base = fromPixi(evolved ? 0x4fe0d0 : 0xbff6ee);
  const hot = mix(base, WHITE, 0.6);
  p.fade = o.fade;
  const wave = Math.min(hw, 18);

  const taper = (y: number) => Math.pow(Math.sin(Math.PI * clamp((y + hh) / (2 * hh))), 0.6);
  p.glowLine(0, -hh * 0.9, 0, hh * 0.9, wave * 1.3, base, 0.16);

  // Hilo central: ondula y se afila en las puntas.
  for (let y = -hh; y <= hh; y++) {
    const t = taper(y);
    const sway = Math.sin(time * 3.5 + y * 0.05) * wave * 0.25 * t;
    const half = 0.6 + (evolved ? 1.9 : 1.5) * t;
    for (let x = Math.floor(-half); x <= Math.ceil(half); x++) {
      const edge = Math.abs(x) > half - 0.6;
      p.dot(sway + x, y, edge ? base : Math.abs(x) < 0.7 ? WHITE : hot, t * (edge ? 0.7 : 1));
    }
  }
  // Cintas que se enroscan en torno al hilo (delante y detrás).
  const ribbons = evolved ? 3 : 2;
  for (let k = 0; k < ribbons; k++) {
    const ph = (k / ribbons) * Math.PI * 2;
    for (let y = -hh * 0.92; y <= hh * 0.92; y += 1) {
      const t = taper(y);
      const a = time * 2.6 + y * 0.07 + ph;
      const front = Math.cos(a);
      p.dot(Math.sin(a) * wave * 0.95 * t, y, front > 0 ? hot : base, t * (front > 0 ? 0.95 : 0.45));
    }
  }
  // Destellos en cruz que suben, con un poco de estela.
  const sparks = evolved ? 9 : 5;
  for (let i = 0; i < sparks; i++) {
    const rise = (time * 0.55 + i / sparks + rand(seed, i) * 0.1) % 1;
    const x = Math.sin(time * 2.4 + i * 1.9) * wave * 0.9;
    const y = hh * 0.9 - rise * hh * 1.8;
    const a = Math.sin(Math.PI * rise);
    p.dot(x, y, WHITE, a);
    p.dot(x - 1, y, hot, a * 0.8);
    p.dot(x + 1, y, hot, a * 0.8);
    p.dot(x, y - 1, hot, a * 0.8);
    p.dot(x, y + 1, hot, a * 0.8);
    p.dot(x, y + 3, base, a * 0.5);
    p.glow(x, y, 6, base, 0.45 * a);
  }
  // Brillo en el centro, donde está el jugador.
  p.glow(0, 0, wave * 2.2, base, 0.3);
}
