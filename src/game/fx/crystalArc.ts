import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Arco de cristal de la Égida Espejo y de los prismas del Bastión Prismático, con el origen en el jugador: una banda de
 * cristal con borde oscuro y arista blanca, facetas, un destello que la recorre, halo y estrellitas en las puntas.
 * Función pura de `time` (s); `arc` es la anchura angular y `prism` añade un segundo filo de color en el Bastión.
 */

export interface CrystalArcOptions {
  radius: number;
  /** Ángulo central y anchura angular (rad). */
  angle: number;
  arc: number;
  color: number;
  fade: number;
  prism: boolean;
  seed: number;
}

export function drawCrystalArc(p: Painter, time: number, o: CrystalArcOptions) {
  const { radius: R, angle, arc } = o;
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.65);
  const dark = mix(base, 0xff30180f, 0.75);
  p.fade = o.fade;
  const steps = Math.max(8, Math.round(R * arc * 1.6));
  const at = (f: number, r: number) => {
    const a = angle + (f - 0.5) * arc;
    return [Math.cos(a) * r, Math.sin(a) * r] as const;
  };
  const [mx, my] = at(0.5, R);
  p.glow(mx, my, R * arc * 0.55, base, 0.22);
  // Onda de brillo que va y viene de un extremo a otro, sin saltos.
  const shine = Math.abs(((time * 0.6 + o.seed * 0.1) % 2) - 1);
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const taper = Math.pow(Math.sin(Math.PI * (0.08 + 0.84 * f)), 0.5);
    const gl = Math.max(0, 1 - Math.abs(f - shine) * 4);
    const [x, y] = at(f, R);
    p.dot(...at(f, R + 2 * taper), dark);
    p.dot(...at(f, R - 2 * taper), dark);
    p.dot(x, y, gl > 0.5 ? WHITE : base);
    p.dot(...at(f, R + taper), i % 4 < 2 ? base : mix(base, WHITE, 0.3));
    p.dot(...at(f, R - taper), hot, 0.9);
    if (gl > 0.2) p.glow(x, y, 4, WHITE, gl * 0.4);
    if (o.prism) {
      const [px, py] = at(f, R + 3.5);
      p.dot(px, py, mix(base, WHITE, 0.45 + 0.4 * Math.sin(time * 4 + f * 9)), 0.8);
    }
  }
  // Estrellitas que laten en las puntas.
  for (const f of [0.02, 0.98]) {
    const [x, y] = at(f, R);
    const L = 3 + Math.sin(time * 8 + f * 5) * 1.2;
    p.line(x - L, y, x + L, y, hot);
    p.line(x, y - L, x, y + L, hot);
    p.dot(x, y, WHITE);
  }
}
