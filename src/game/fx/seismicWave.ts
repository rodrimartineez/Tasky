import { clamp, ease, noise2, rand, smooth, TAU } from './pixelfx/math.js';
import { mix, rgb, WHITE } from './pixelfx/color.js';
import type { Painter } from './pixelfx/painter.js';

/**
 * Onda expansiva del Martillo Sísmico, vista desde arriba, con el motor de pixelfx: frente de luz con borde blanco,
 * banco de polvo punteado tras él, suelo aplastado con grietas incandescentes, piedras que saltan y destello del golpe.
 * Es una función pura del tiempo: el mismo `u` da siempre el mismo dibujo.
 */

export interface SeismicOptions {
  /** Radio final de la onda, en píxeles del juego. */
  reach: number;
  /** Color del elemento (0xRRGGBB, como en el resto del juego). */
  color: number;
  seed: number;
}

const DUST = rgb(0xb8, 0x9f, 0x80);
const DUST_LIT = rgb(0xe8, 0xd9, 0xb8);
const STONE_SHADE = rgb(0x6b, 0x58, 0x46);
const STONE_DARK = rgb(0x2e, 0x22, 0x20);

export function drawSeismicWave(p: Painter, u: number, o: SeismicOptions) {
  const { reach, seed } = o;
  const base = rgb((o.color >> 16) & 255, (o.color >> 8) & 255, o.color & 255);
  const hot = mix(base, WHITE, 0.55);
  const dark = mix(base, STONE_DARK, 0.8);
  const r = Math.max(4, reach * ease.outQuad(clamp(u)));
  const heat = Math.pow(clamp(1 - u / 0.85), 1.3);
  p.fade = 1 - smooth(0.72, 1, u);
  p.lightK = 1;

  // Suelo aplastado y polvo: un sombreador sobre toda la zona alcanzada.
  const lip = Math.max(1.5, 5 * (1 - u * 0.65));
  const dustWidth = 12 + 26 * (1 - u * 0.5);
  const E = Math.ceil(r + 2);
  p.shade(-E, -E, E, E, (x, y, out) => {
    // Frente irregular: el borde ondula como tierra levantada, no como un círculo perfecto.
    const wobble = (noise2(Math.atan2(y, x) * 4 + seed, u * 3, seed) - 0.5) * Math.min(4, r * 0.07);
    const f = r + wobble - Math.hypot(x, y);
    if (f < 0) return;
    if (f < lip) {
      const q = f / lip;
      out.c = q < 0.3 ? WHITE : q < 0.6 ? hot : q < 0.85 ? base : dark;
      out.l = base;
      out.k = 0.5;
      return;
    }
    const g = (f - lip) / dustWidth;
    if (g < 1) {
      const n = noise2(x * 0.25, y * 0.25, seed);
      const shade = g < 0.25 ? DUST_LIT : n > 0.55 ? DUST : STONE_SHADE;
      out.c = shade;
      out.a = clamp(Math.pow(1 - g, 0.6) * (0.75 + n * 0.8));
      return;
    }
    // Eco del frente, más atrás, y suelo oscurecido por el golpe (punteado).
    if (Math.abs(r * 0.72 - Math.hypot(x, y)) < 1) {
      out.c = base;
      out.a = 0.7 * (1 - u);
      return;
    }
    out.c = dark;
    out.a = 0.3;
  });

  // Grietas que parten del martillazo; arden mientras hay calor y se enfrían.
  const cracks = 9;
  for (let i = 0; i < cracks; i++) {
    const a = (i / cracks) * TAU + rand(seed, i) * 0.5;
    const len = Math.min(r - lip, reach * (0.55 + 0.4 * rand(seed, i, 1)));
    if (len < 6) continue;
    let px = Math.cos(a) * 5;
    let py = Math.sin(a) * 5;
    for (let s = 1; s * 7 <= len + 6; s++) {
      const dist = Math.min(len, 5 + s * 7);
      const jitter = (rand(seed, i, s + 10) - 0.5) * 8;
      const nx = Math.cos(a) * dist - Math.sin(a) * jitter;
      const ny = Math.sin(a) * dist + Math.cos(a) * jitter;
      const cool = s / (len / 7 + 1);
      p.line(px, py, nx, ny, (k) => (heat * (1 - cool) * (1 - k * 0.4) > 0.4 ? hot : heat * (1 - cool) > 0.15 ? base : dark));
      if (heat > 0.2) p.glowLine(px, py, nx, ny, 4, base, 0.22 * heat);
      if (s > 1 && rand(seed, i, s + 40) < 0.35) {
        const fa = a + (rand(seed, i, s + 70) < 0.5 ? -0.8 : 0.8);
        p.line(nx, ny, nx + Math.cos(fa) * 9, ny + Math.sin(fa) * 9, dark);
      }
      px = nx;
      py = ny;
    }
  }

  // Piedras lanzadas: salen con el frente, trazan un arco y se posan con sombra.
  const rocks = 8 + Math.round(reach / 9);
  for (let i = 0; i < rocks; i++) {
    const a = ((i + rand(seed, i, 90)) / rocks) * TAU;
    const landing = reach * (0.45 + 0.5 * rand(seed, i, 91));
    const flight = 0.3 + 0.4 * rand(seed, i, 92);
    const k = clamp(u / flight);
    const dist = Math.min(landing * ease.outCubic(k), r - 3);
    const lift = Math.sin(k * Math.PI) * (5 + 9 * rand(seed, i, 93));
    const x = Math.cos(a) * dist;
    const y = Math.sin(a) * dist;
    const size = 2 + Math.floor(rand(seed, i, 94) * 3);
    p.dot(x + 1, y + 1, STONE_DARK, 0.6);
    p.rect(x - size / 2, y - lift - size / 2, size, size, STONE_SHADE);
    p.dot(x - size / 2, y - lift - size / 2, DUST_LIT);
  }

  // Cráter del martillazo y destello inicial.
  p.circle(0, 0, 5, STONE_DARK);
  p.ring(0, 0, 6, 1.5, heat > 0.2 ? hot : base);
  const flash = clamp(1 - u / 0.28);
  if (flash > 0) {
    p.glow(0, 0, 30 + 26 * flash, base, 0.9 * flash);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + rand(seed, 7) * 0.4;
      const len = (i % 2 ? 14 : 24) * (0.5 + flash);
      p.glowLine(0, 0, Math.cos(a) * len, Math.sin(a) * len, 3, WHITE, 0.8 * flash);
    }
    p.circle(0, 0, 6 * flash, WHITE);
  }
  p.glowRing(0, 0, r, 10, base, 0.5 * (1 - u));
}
