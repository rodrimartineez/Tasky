import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Hoja de las Hojas Cortantes (`big: false`) y de la Tormenta de Hojas (`big: true`, más pequeña y brillante), mirando a
 * la derecha con el origen en su centro: hoja afilada con nervio y borde dentado que aletea al girar, estela de motas
 * verdes y un filo claro en la punta. `phase` (0–1) es un ciclo corto, apto para precalcular en bucle.
 */

export interface LeafOptions {
  color: number;
  big: boolean;
}

export function drawLeaf(p: Painter, phase: number, o: LeafOptions) {
  const base = fromPixi(o.color);
  const dark = mix(base, 0xff10301a, 0.45);
  const light = mix(base, WHITE, 0.45);
  const a = phase * Math.PI * 2;
  const s = o.big ? 0.8 : 1;
  // Aleteo: la hoja se ve de canto y de cara al girar sobre su nervio.
  const open = 0.35 + 0.65 * Math.abs(Math.cos(a));
  // Estela de motas que caen hacia atrás.
  for (let i = 1; i <= 6; i++) {
    const k = i / 6;
    p.dot(-6 * s - i * 1.6, Math.sin(a * 2 + i) * 1.2 + k * 1.5, i % 2 ? light : base, (1 - k) * 0.8);
  }
  p.glow(0, 0, 8 * s, base, o.big ? 0.45 : 0.3);
  // Silueta: punta delante, más ancha en el centro.
  for (let x = -6; x <= 6; x++) {
    const u = (x + 6) / 12;
    const half = Math.sin(Math.PI * u) * 3.2 * s * open;
    const tooth = x % 2 === 0 ? 0.6 : 0;
    p.line(x * s, -half - tooth * open, x * s, half, (v: number) => (v < 0.35 ? light : v > 0.75 ? dark : base));
  }
  // Nervio central y rabillo.
  p.line(-7 * s, 0, 6 * s, 0, dark);
  p.line(-8.5 * s, 0.8, -7 * s, 0, dark);
  p.dot(6.5 * s, 0, WHITE);
  p.dot(5.5 * s, -0.6 * open, light);
}
