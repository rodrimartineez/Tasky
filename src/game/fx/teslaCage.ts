import { clamp, rand, TAU } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Jaula Tesla y Jaula de Tormenta, con el origen en el centro del anillo: una línea de voltaje cerrada en círculo de radio
 * `radius`, como la traza de un osciloscopio doblada sobre sí misma: casi siempre un temblor suave y, de pronto, picos
 * afilados en sitios que cambian varias veces por segundo. Con un halo eléctrico, chispas y `n` puntos de descarga (el
 * primero en el ángulo `angle`) que se sobrecargan al final (`charge` 0–1). Función pura del reloj `time` (s).
 */

export interface CageOptions {
  radius: number;
  n: number;
  angle: number;
  color: number;
  /** Opacidad general. */
  fade: number;
  /** Sobrecarga previa a la descarga final (0–1). */
  charge: number;
  /** Jaula de Tormenta: más picos, y blancos y azules. */
  storm: boolean;
  seed: number;
}

/** Posición local de cada punto de descarga (la misma cuenta que usa la simulación). */
export const cageNodes = (radius: number, n: number, angle: number) =>
  Array.from({ length: n }, (_, i) => [Math.cos(angle + (i / n) * TAU) * radius, Math.sin(angle + (i / n) * TAU) * radius] as const);

/** Pico de voltio: sube afilado, cae por debajo de la línea y vuelve (`u` −1…1 respecto a su centro). */
const bolt = (u: number) => (Math.abs(u) > 1 ? 0 : u < -0.2 ? (u + 1) / 0.8 : u < 0.2 ? 1 - ((u + 0.2) / 0.4) * 1.7 : (-0.7 * (1 - u)) / 0.8);

export function drawCage(p: Painter, time: number, o: CageOptions) {
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.7);
  const cold = fromPixi(o.storm ? 0x7fd8ff : 0xfff3a0);
  const R = o.radius;
  const tick = Math.floor(time * 16);
  const spikes = (o.storm ? 8 : 5) + Math.round(o.charge * 4);
  const height = Math.min(16, 7 + R * 0.08) * (1 + o.charge * 0.6);
  const steps = Math.max(48, Math.round((R * TAU) / 2.4));
  p.fade = o.fade;
  // Halo del anillo y suelo cargado en su interior.
  p.glow(0, 0, R * 1.15, base, 0.1 + o.charge * 0.2);
  p.ring(0, 0, R, 9, base, 0.12 + o.charge * 0.12);
  for (let layer = 0; layer < (o.storm ? 3 : 2); layer++) {
    // Cada traza repinta sus picos a su ritmo: unos duran un fotograma y otros dos.
    const t = (tick + layer * 5) >> (layer === 0 ? 0 : 1);
    const centres = Array.from({ length: spikes }, (_, k) => ({
      at: o.angle + rand(o.seed + layer, k, t) * TAU,
      width: 0.06 + rand(o.seed + layer, k, t, 1) * 0.08,
      power: (0.55 + rand(o.seed + layer, k, t, 2) * 0.45) * (rand(o.seed + layer, k, t, 3) < 0.35 ? -0.6 : 1),
    }));
    const amp = layer === 0 ? 1 : 0.6;
    let px = 0;
    let py = 0;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * TAU;
      let d = (rand(o.seed + layer, i, t, 9) - 0.5) * 2.2 * (1 + o.charge);
      for (const c of centres) {
        const diff = Math.atan2(Math.sin(a - c.at), Math.cos(a - c.at));
        d += bolt(diff / c.width) * c.power * height * amp;
      }
      const r = R + d + (layer === 2 ? 2 : 0);
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i > 0) {
        if (layer === 0) p.glowLine(px, py, x, y, 5, base, 0.35 + o.charge * 0.25);
        p.line(px, py, x, y, layer === 0 ? WHITE : layer === 1 ? cold : base, layer === 0 ? 1 : 0.75);
      }
      px = x;
      py = y;
    }
  }
  // Chispas que saltan del anillo.
  for (let k = 0; k < 6; k++) {
    const a = rand(o.seed, k, tick >> 1, 4) * TAU;
    const r = R + (rand(o.seed, k, tick >> 1, 5) - 0.5) * 10;
    p.dot(Math.cos(a) * r, Math.sin(a) * r, k % 2 ? WHITE : hot, 0.9);
  }
  // Puntos de descarga: orbes de energía sobre el anillo.
  for (const [x, y] of cageNodes(R, o.n, o.angle)) {
    const orb = 2.4 + o.charge * 2.4 + Math.sin(time * 14 + x) * 0.5;
    p.glow(x, y, 9 + o.charge * 8, base, 0.7);
    p.circle(x, y, orb, (d: number) => (d < 0.5 ? WHITE : hot), 1);
  }
  if (o.charge > 0.2) p.glow(0, 0, R * 1.1, base, clamp(o.charge) * 0.35);
}
