import { clamp } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Tajo de combo del Tajo Vendaval, con el origen en el centro del golpe: un arco cuya punta avanza mientras la
 * cola se apaga, con filo blanco, centelleos y una estrella de impacto al empezar. `heat` (0–1) lo vuelve de viento claro
 * a turquesa intenso según el combo. Función pura de `u` (0–1).
 */

export interface SwordSweepOptions {
  radius: number;
  angle: number;
  heat: number;
}

export function drawSwordSweep(p: Painter, u: number, o: SwordSweepOptions) {
  const hot = o.heat > 0.5;
  const body = fromPixi(hot ? 0x1fb8a8 : 0x8fe8e0);
  const edge = fromPixi(hot ? 0xb8fff4 : 0xf2fffd);
  const sweep = 1 - Math.pow(1 - clamp(u * 3), 3);
  const R = o.radius;
  const half = 1.15;
  const cx = -Math.cos(o.angle) * R * 0.35;
  const cy = -Math.sin(o.angle) * R * 0.35;
  p.fade = Math.pow(1 - u, 0.8);
  const steps = Math.max(16, Math.round(R * 1.8));
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    if (f > sweep) break;
    const a = o.angle - half + 2 * half * f;
    const tail = clamp(1 - (sweep - f) * 1.6);
    const thick = (2 + 5 * Math.sin(Math.PI * f)) * (1 + o.heat * 0.4);
    const c = Math.cos(a);
    const s = Math.sin(a);
    for (let d = 0; d <= thick; d++) {
      const k = d / thick;
      p.dot(cx + c * (R - d), cy + s * (R - d), k < 0.2 ? WHITE : k < 0.5 ? edge : mix(body, edge, 0.25), tail * (1 - k * 0.6));
    }
    if (i % 5 === 0) p.glow(cx + c * R, cy + s * R, 4 + thick * 0.4, body, 0.35 * tail);
  }
  // Estrella de impacto en el centro.
  if (u < 0.35) {
    const k = 1 - u / 0.35;
    const L = R * 0.35 * k + 2;
    p.line(-L, 0, L, 0, WHITE, k);
    p.line(0, -L, 0, L, WHITE, k);
    p.glow(0, 0, L, edge, 0.4 * k);
  }
}
