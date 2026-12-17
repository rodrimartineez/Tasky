import { clamp, noise2, rand, TAU } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Jaula Tesla y Jaula de Tormenta, con el origen en el centro de la jaula: `n` pilones de bobina sobre un círculo de
 * radio `radius` (el primero en el ángulo `angle`), unidos por vallas de rayos que serpentean y chisporrotean, y un
 * suelo cuadriculado con carga que se enciende dentro. Al final (`charge` 0–1) los pilones se sobrecargan para la
 * descarga. Función pura del reloj `time` (s).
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
  /** Jaula de Tormenta: rayos blancos y azules. */
  storm: boolean;
  seed: number;
}

/** Posición local de cada pilón (la misma cuenta que usa la simulación). */
export const cageNodes = (radius: number, n: number, angle: number) =>
  Array.from({ length: n }, (_, i) => [Math.cos(angle + (i / n) * TAU) * radius, Math.sin(angle + (i / n) * TAU) * radius] as const);

export function drawCage(p: Painter, time: number, o: CageOptions) {
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.7);
  const cold = fromPixi(o.storm ? 0x7fd8ff : 0xfff3a0);
  const dark = fromPixi(0x1c1830);
  const metal = fromPixi(0x6a7390);
  const nodes = cageNodes(o.radius, o.n, o.angle);
  const tick = Math.floor(time * 18);
  p.fade = o.fade;
  // Suelo cargado: cuadrícula tenue dentro de la jaula, más viva con la sobrecarga.
  const R = o.radius + 4;
  const cos = Math.cos(Math.PI / o.n);
  p.shade(-R, -R, R, R, (x, y, out) => {
    const r = Math.hypot(x, y);
    if (r > o.radius * cos) return;
    const grid = (Math.floor(x / 6) + Math.floor(y / 6)) & 1;
    const wave = Math.sin(r * 0.3 - time * 5) * 0.5 + 0.5;
    const a = 0.1 + 0.1 * wave + o.charge * 0.18;
    if (grid && noise2(x * 0.3, y * 0.3 + time * 2, o.seed) > 0.4) {
      out.c = base;
      out.a = a;
    }
  });
  // Vallas de rayos entre pilones consecutivos.
  for (let i = 0; i < o.n; i++) {
    const [ax, ay] = nodes[i];
    const [bx, by] = nodes[(i + 1) % o.n];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const steps = Math.max(6, Math.round(len / 5));
    for (let strand = 0; strand < 3; strand++) {
      let px = ax;
      let py = ay - 9;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const amp = Math.sin(t * Math.PI) * (strand === 0 ? 2.5 : 4.5) * (1 + o.charge);
        const jitter = (rand(o.seed + strand, i, s, tick) - 0.5) * 2 * amp;
        const nx = ax + dx * t + (-dy / len) * jitter;
        const ny = ay + dy * t + (dx / len) * jitter - 9 + Math.sin(t * Math.PI) * 1.5;
        p.line(px, py, nx, ny, strand === 0 ? WHITE : strand === 1 ? cold : base, strand === 0 ? 1 : 0.8);
        px = nx;
        py = ny;
      }
    }
    p.glowLine(ax, ay - 9, bx, by - 9, 7, base, 0.32 + o.charge * 0.3);
    // Chispas que saltan de la valla.
    for (let k = 0; k < 3; k++) {
      const t = rand(o.seed, i, k, tick >> 1);
      p.dot(ax + dx * t, ay + dy * t - 9 - rand(o.seed, i, k, 9) * 7, WHITE, 0.9);
    }
  }
  // Pilones, de atrás hacia delante.
  const order = nodes.map((_, i) => i).sort((a, b) => nodes[a][1] - nodes[b][1]);
  for (const i of order) {
    const [x, y] = nodes[i];
    p.circle(x, y + 1, 5, dark, 0.45);
    p.rect(x - 3, y - 2, 6, 3, metal);
    p.rect(x - 2, y - 8, 4, 6, dark);
    for (let k = 0; k < 3; k++) p.rect(x - 2, y - 7 + k * 2, 4, 1, k === (tick + i) % 3 ? hot : metal);
    const orb = 2.2 + o.charge * 2.2 + Math.sin(time * 14 + i) * 0.5;
    p.glow(x, y - 11, 9 + o.charge * 8, base, 0.7);
    p.circle(x, y - 11, orb, (d: number) => (d < 0.5 ? WHITE : hot), 1);
    p.dot(x - 3, y - 11, base, 0.8);
    p.dot(x + 3, y - 11, base, 0.8);
  }
  if (o.charge > 0.2) p.glow(0, -6, o.radius * 1.1, base, clamp(o.charge) * 0.4);
}
