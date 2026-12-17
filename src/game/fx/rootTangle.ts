import { clamp, noise2, rand, TAU } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Raíces Voraces y Jardín Voraz, con el origen al pie del enemigo atrapado: tierra removida, raíces gruesas con espinas
 * que brotan del suelo y se enroscan hacia él, savia luminosa que sube por ellas mientras drena y, en el Jardín, la
 * flor de espinas con la que estallan al soltarlo (`bloom` 0–1). Función pura de `time` (s).
 */

export interface RootsOptions {
  radius: number;
  height: number;
  /** Cuánto han crecido (0–1) y opacidad general. */
  grow: number;
  fade: number;
  color: number;
  /** Floración final (0 = ninguna, 0–1 su avance). */
  bloom: number;
  seed: number;
}

export function drawRoots(p: Painter, time: number, o: RootsOptions) {
  const leaf = fromPixi(o.color);
  const bark = fromPixi(0x4a2f1c);
  const barkLit = fromPixi(0x7a5232);
  const sap = mix(leaf, WHITE, 0.55);
  const R = o.radius;
  const n = 6 + Math.round(R / 14);
  p.fade = o.fade;
  // Tierra removida alrededor.
  p.shade(-R - 6, -R * 0.5 - 4, R + 6, R * 0.5 + 6, (x, y, out) => {
    const d = (x * x) / ((R + 4) * (R + 4)) + (y * y) / ((R * 0.5 + 2) * (R * 0.5 + 2));
    if (d > 1) return;
    out.c = noise2(x * 0.3, y * 0.5, o.seed) > 0.55 ? fromPixi(0x3a2616) : fromPixi(0x2a1a0f);
    out.a = (1 - d) * 0.85 * o.grow;
  });
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + rand(o.seed, k) * 0.5;
    const rad = R * (0.7 + rand(o.seed, k, 2) * 0.4);
    const tall = o.height * (0.55 + rand(o.seed, k, 3) * 0.5) * o.grow;
    const sway = Math.sin(time * 2.2 + k * 1.7) * 2;
    const sx = Math.cos(a) * rad;
    const sy = Math.sin(a) * rad * 0.5;
    let px = sx;
    let py = sy;
    const steps = 12;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      // La raíz sube enroscándose hacia el centro, con ondulación y balanceo.
      const nx = sx * (1 - t * 0.85) + Math.sin(t * 7 + k * 2 + time * 1.5) * (3.5 + sway * 0.4) * t;
      const ny = sy - t * tall + Math.cos(t * 5 + k) * 1.5;
      const wid = 3.4 * (1 - t * 0.8) + 0.6;
      p.beam(px, py, nx, ny, wid + 1.6, bark);
      p.beam(px, py, nx, ny, wid, (_u: number, v: number) => (v < 0.35 ? barkLit : bark));
      // Espinas.
      if (s % 3 === 0) {
        const side = k % 2 ? 1 : -1;
        p.line(nx, ny, nx + side * 3, ny - 3, leaf);
        p.dot(nx + side * 3, ny - 3, sap);
      }
      // Savia que sube por la raíz.
      const pulse = (time * 1.6 + k * 0.37) % 1;
      if (Math.abs(t - pulse) < 0.1) p.dot(nx, ny, sap, 0.95);
      px = nx;
      py = ny;
    }
    p.circle(px, py, 1.6, leaf);
  }
  p.glow(0, -o.height * 0.35, R, leaf, 0.18 * o.grow);
  if (o.bloom > 0) {
    // Flor de espinas: pétalos que se abren y espinas que salen disparadas hacia fuera.
    const u = clamp(o.bloom);
    const out = R * (1.2 + u * 1.4);
    p.fade = o.fade * (1 - u * u * 0.6);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * TAU + 0.3;
      const r0 = out * 0.3;
      const r1 = out * (0.85 + (k % 2) * 0.25);
      p.beam(Math.cos(a) * r0, Math.sin(a) * r0 * 0.6 - 4, Math.cos(a) * r1, Math.sin(a) * r1 * 0.6 - 4, 2.4 * (1 - u * 0.5), (t: number) => mix(leaf, WHITE, t * 0.7));
      p.dot(Math.cos(a) * r1, Math.sin(a) * r1 * 0.6 - 4, WHITE);
    }
    p.ring(0, -4, out * 0.5, 2, fromPixi(0xff9ad0), 0.9);
    p.glow(0, -4, out, fromPixi(0xffc0e0), 0.4 * (1 - u));
  }
}
