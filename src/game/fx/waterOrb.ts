import { mix, WHITE } from './pixelfx/color.js';
import { rand } from './pixelfx/math.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Esfera de las Esferas de Agua (`geyser: false`) y del Géiser Orbital (`geyser: true`, más grande, con un aro de espuma
 * y vapor), con el origen en su centro: bola de agua translúcida que se deforma al girar, con su reflejo, un borde
 * oscuro, gotas que salpican y motas que suben. `phase` (0–1) es un ciclo completo.
 */

export interface WaterOrbOptions {
  color: number;
  geyser: boolean;
}

export function drawWaterOrb(p: Painter, phase: number, o: WaterOrbOptions) {
  const base = fromPixi(o.color);
  const deep = mix(base, 0xff40200a, 0.55);
  const foam = mix(base, WHITE, 0.7);
  const a = phase * Math.PI * 2;
  const r = o.geyser ? 7.5 : 6;
  p.glow(0, 0, r + 8, base, o.geyser ? 0.5 : 0.38);
  // Cuerpo: se estira y encoge un poco (agua que tiembla).
  const wob = Math.sin(a * 2) * 0.6;
  p.circle(0, 0, r + 0.6 + wob * 0.3, deep);
  p.circle(-0.4, -0.4, r - 0.4 + wob * 0.2, (d: number) => (d > 0.8 ? deep : d > 0.45 ? base : mix(base, WHITE, 0.25)));
  // Oleaje interior: una franja más clara que gira.
  for (let i = -3; i <= 3; i++) {
    const y = Math.sin(a + i * 0.7) * 1.2 + 1.5;
    p.dot(i * 1.3, y, foam, 0.55);
  }
  // Reflejo.
  p.dot(-r * 0.45, -r * 0.5, WHITE);
  p.dot(-r * 0.45 + 1, -r * 0.5, foam);
  p.dot(-r * 0.45, -r * 0.5 + 1, foam, 0.8);
  // Gotas que salpican alrededor.
  const drops = o.geyser ? 6 : 4;
  for (let i = 0; i < drops; i++) {
    const t = (phase + i / drops) % 1;
    const ang = rand(i, 7) * Math.PI * 2;
    const d = r + 1 + t * 7;
    p.dot(Math.cos(ang) * d, Math.sin(ang) * d - t * 3, i % 2 ? foam : base, 1 - t);
  }
  if (o.geyser) {
    // Aro de espuma que gira y vapor que sube.
    for (let i = 0; i < 10; i++) {
      const t = a + (i / 10) * Math.PI * 2;
      p.dot(Math.cos(t) * (r + 4), Math.sin(t) * (r + 4) * 0.8, i % 2 ? WHITE : foam, 0.85);
    }
    for (let i = 0; i < 4; i++) {
      const rise = (phase + i / 4) % 1;
      p.dot((rand(i, 3) - 0.5) * 10, -r - rise * 10, foam, Math.sin(Math.PI * rise) * 0.7);
    }
  }
}
