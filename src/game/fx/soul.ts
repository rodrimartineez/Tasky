import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Ánimas de las Almas en Pena y espectros de la Legión de Ánimas, con el origen en su centro. El ánima (`ghost: false`)
 * mira a la derecha y deja una cola ondulante a la izquierda; el espectro (`ghost: true`) es un fantasma erguido con
 * capucha, sábana ondulante y ojos brillantes. `phase` (0–1) es un ciclo completo: se precalcula en pocos fotogramas.
 */

export interface SoulOptions {
  color: number;
  ghost: boolean;
}

export function drawSoul(p: Painter, phase: number, o: SoulOptions) {
  const base = fromPixi(o.color);
  const pale = mix(base, WHITE, 0.82);
  const hot = mix(base, WHITE, 0.5);
  const a = phase * Math.PI * 2;
  if (!o.ghost) {
    p.glow(0, 0, 11, base, 0.45);
    for (let k = 6; k >= 1; k--) {
      const wob = Math.sin(a - k * 0.9) * (1 + k * 0.35);
      p.circle(-k * 2.6, wob, Math.max(0.8, 3.6 - k * 0.5), k < 3 ? hot : base);
    }
    p.circle(0, 0, 4.6, base);
    p.circle(0, -0.3, 3.5, pale);
    p.dot(1.5, -1, 0xff1b1d3c);
    p.dot(1.5, 1, 0xff1b1d3c);
    p.dot(3, 0, WHITE);
    return;
  }
  p.glow(0, 0, 14, base, 0.4);
  // Sábana con borde ondulante.
  for (let y = -2; y <= 8; y++) {
    const half = 5.5 - Math.max(0, y - 3) * 0.1;
    const sway = Math.sin(a + y * 0.5) * (y > 3 ? 1.2 : 0.3);
    p.line(-half + sway, y, half + sway, y, y > 6 ? hot : pale);
  }
  for (let x = -5; x <= 5; x++) p.dot(x, 8 + Math.sin(a * 2 + x * 1.3) * 1.5 + 1, base, 0.8);
  // Capucha y cara.
  p.circle(0, -4, 5.5, pale);
  p.circle(0, -4, 3.4, mix(base, 0xff101028, 0.7));
  p.dot(-1.7, -4.5, 0xfff6ff7f);
  p.dot(1.7, -4.5, 0xfff6ff7f);
  // Brazos que flotan.
  p.line(-5, 2, -8, 4 + Math.sin(a) * 1.5, hot);
  p.line(5, 2, 8, 4 + Math.sin(a + 1) * 1.5, hot);
}
