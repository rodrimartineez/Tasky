import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Aguijón de ámbar (y, en la evolución, de la Colmena): dardo mirando a la derecha con el origen en su centro, punta
 * brillante, alas que vibran y una estela de motas. `phase` (0–1) es un ciclo de aleteo, apto para precalcular en bucle.
 */

export interface StingerOptions {
  color: number;
  /** Colmena: más brillo, motas doradas y alas dobles. */
  swarm: boolean;
}

export function drawStinger(p: Painter, phase: number, o: StingerOptions) {
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.6);
  const dark = mix(base, 0xff101010, 0.55);
  const a = phase * Math.PI * 2;
  p.glow(0, 0, o.swarm ? 10 : 8, base, o.swarm ? 0.5 : 0.35);
  // Estela de motas.
  for (let i = 1; i <= 6; i++) p.dot(-5 - i * 2, Math.sin(a * 2 + i * 1.3) * (0.6 + i * 0.15), i < 3 ? hot : base, 1 - i / 7);
  // Alas que vibran.
  const flap = 2.2 + Math.sin(a * 2) * 1.2;
  p.line(-2, 0, -5, -flap - 2, hot, 0.7);
  p.line(-2, 0, -5, flap + 2, hot, 0.7);
  if (o.swarm) {
    p.line(0, 0, -3, -flap - 4, base, 0.5);
    p.line(0, 0, -3, flap + 4, base, 0.5);
  }
  // Cuerpo: dardo afilado con bandas.
  p.line(-5, 0, 6, 0, base);
  p.line(-4, -1, 3, -1, base);
  p.line(-4, 1, 3, 1, base);
  p.dot(-2, 0, dark);
  p.dot(0, 0, dark);
  p.line(3, 0, 8, 0, hot);
  p.dot(9, 0, WHITE);
}
