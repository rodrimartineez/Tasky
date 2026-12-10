import { mix, WHITE } from './pixelfx/color.js';
import { rand } from './pixelfx/math.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Aura de los libros de la Grimorio Orbital (dorada) y de los Grimorio Eclipsado (violeta, con runas extra), con el origen en el
 * libro: halo, anillo de runas que gira, motas de luz que suben y destellos. `phase` (0–1) es un ciclo completo.
 */

export interface HolyBookOptions {
  color: number;
  /** Grimorio Eclipsado: segundo anillo de runas girando al revés y más motas. */
  rite: boolean;
}

export function drawHolyBook(p: Painter, phase: number, o: HolyBookOptions) {
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.6);
  const a = phase * Math.PI * 2;
  p.glow(0, 0, 15, base, o.rite ? 0.5 : 0.38);
  const runes = o.rite ? 8 : 6;
  for (let i = 0; i < runes; i++) {
    const t = a + (i / runes) * Math.PI * 2;
    const x = Math.cos(t) * 11;
    const y = Math.sin(t) * 11;
    p.line(x - 1, y, x + 1, y, i % 2 ? hot : base);
    p.dot(x, y - 1, hot);
    p.dot(x, y + 1, base, 0.7);
  }
  if (o.rite) {
    for (let i = 0; i < 6; i++) {
      const t = -a + (i / 6) * Math.PI * 2;
      p.dot(Math.cos(t) * 15, Math.sin(t) * 15, i % 2 ? WHITE : hot, 0.8);
    }
  }
  const motes = o.rite ? 6 : 4;
  for (let i = 0; i < motes; i++) {
    const rise = (phase + i / motes) % 1;
    const x = (rand(i, 3) - 0.5) * 16 + Math.sin(a + i) * 1.5;
    const y = 8 - rise * 20;
    p.dot(x, y, i % 2 ? WHITE : hot, Math.sin(Math.PI * rise));
  }
}
