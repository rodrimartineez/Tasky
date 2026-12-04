import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Bala de la Munición Espantosa (`slug: false`, anaranjada) y posta de la Lluvia de Plomo (`slug: true`, más pequeña y
 * fría), mirando a la derecha con el origen en su centro: punta incandescente, estela de humo que se enfría y chispas.
 * `phase` (0–1) es un ciclo corto, apto para precalcular en bucle.
 */

export interface BulletOptions {
  color: number;
  slug: boolean;
}

export function drawBullet(p: Painter, phase: number, o: BulletOptions) {
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.6);
  const smoke = mix(base, 0xff303040, 0.7);
  const a = phase * Math.PI * 2;
  const s = o.slug ? 0.75 : 1;
  // Estela que se enfría hacia atrás.
  for (let i = 1; i <= 8; i++) {
    const k = i / 8;
    p.dot(-i * 1.8 * s, Math.sin(a + i * 1.1) * 0.5 * k, k < 0.35 ? hot : k < 0.65 ? base : smoke, 1 - k);
  }
  p.glow(0, 0, 8 * s, base, 0.45);
  p.line(-2 * s, 0, 3 * s, 0, base);
  p.line(-1 * s, -1, 2 * s, -1, base);
  p.line(-1 * s, 1, 2 * s, 1, base);
  p.dot(3 * s, 0, hot);
  p.dot(4 * s, 0, WHITE);
  if (!o.slug) p.dot(-3 + Math.cos(a) * 1.5, Math.sin(a) * 2.5, hot, 0.8);
}
