import { clamp, noise2, rand, TAU } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Columna de luz que sube sobre el jugador (evolución de un cofre, racha, furia, sobremejora…) y aura de la furia, con el
 * origen en los pies del jugador. Nada de rectángulos rectos: la columna tiene bordes irregulares que se deshilachan, se
 * afina al subir, lleva un núcleo blanco que crepita, motas que ascienden y un destello elíptico en la base.
 */

export interface SurgeOptions {
  color: number;
  /** 1–3: grosor y altura. */
  power: number;
  seed: number;
}

/** Altura de la columna para una potencia dada (px). */
export const surgeHeight = (power: number) => 70 + power * 14;

/** Columna de luz irregular (`u` 0–1 de su vida: se abre rápido y se apaga subiendo). */
export function drawSurge(p: Painter, u: number, o: SurgeOptions) {
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.6);
  const H = surgeHeight(o.power);
  const W = 4 + o.power * 3;
  const open = 1 - Math.pow(1 - clamp(u * 5), 2);
  const top = H * open;
  // La luz se apaga desde la base hacia arriba y se estrecha.
  const fade = Math.pow(1 - u, 1.3);
  p.fade = fade;
  const flick = Math.floor(u * 24);
  p.glow(0, -top * 0.45, W * 3, base, 0.18);
  for (let y = 0; y <= top; y++) {
    const f = y / H;
    const taper = Math.pow(1 - f, 0.55) * (0.55 + 0.45 * open);
    // Borde irregular: cada tramo tiene su propio ancho, que cambia con el tiempo.
    const n = noise2(y * 0.07, flick * 0.5, o.seed);
    const m = noise2(y * 0.12 + 9, flick * 0.7, o.seed + 3);
    const w = W * taper * (0.75 + 0.5 * n) + (rand(o.seed, y, flick) < 0.25 ? 1 : 0);
    const c = W * 0.32 * taper * (0.7 + 0.6 * m);
    const sway = (noise2(y * 0.05, flick * 0.4, o.seed + 7) - 0.5) * W * 0.9 * f;
    p.rect(sway - w * 1.4, -y, w * 2.8, 1, base, 0.4 * (1 - f * 0.5));
    p.rect(sway - w, -y, w * 2, 1, base, 1);
    p.rect(sway - c, -y, Math.max(1, c * 2), 1, hot);
    // Hilachas que se separan del borde.
    if (rand(o.seed, y, flick) < 0.08 * (1 - f)) {
      const side = rand(o.seed, y, flick + 77) < 0.5 ? -1 : 1;
      p.line(sway + side * w, -y, sway + side * (w + 2 + 5 * rand(o.seed, y, flick + 5)), -y - 3, hot, 0.8);
    }
  }
  // Motas que ascienden.
  for (let i = 0; i < 8 + o.power * 3; i++) {
    const s = (u * 1.6 + rand(o.seed, i)) % 1;
    const x = (rand(o.seed, i, 2) - 0.5) * W * 2.6 + Math.sin(s * 9 + i) * 2;
    p.dot(x, -s * H * open, i % 3 ? hot : WHITE, Math.sin(Math.PI * s));
  }
  // Destello elíptico en el suelo.
  const ring = 0.35 + 0.65 * open;
  p.shade(-Math.ceil(W * 3), -8, Math.ceil(W * 3), 8, (x, y, out) => {
    const d = Math.hypot(x / (W * 2.4 * ring), y / (5 * ring));
    if (d > 1 || d < 0.55) return;
    out.c = d > 0.85 ? hot : base;
    out.a = 0.85 * (1 - (d - 0.55) / 0.45);
  });
}

/** Colores del aura de furia de cada bestia: centro, medio y borde. */
const FURY_PALETTE: Record<string, [number, number, number]> = {
  fire: [0xff3a1a, 0xff8a2e, 0xffd25a],
  water: [0x1a5fd0, 0x3fa8ff, 0xc8f0ff],
  electric: [0x2a6aff, 0x7fe3ff, 0xfff27a],
  stone: [0x6a4a2a, 0xa8865a, 0xffc864],
  plant: [0x1e7a32, 0x4fc85a, 0xc8f06a],
  wind: [0x1e8a7a, 0x6fe8d8, 0xf2fffd],
};

/**
 * Aura de la furia, con el origen en el centro del jugador (`phase` 0–1, un ciclo), distinta para cada bestia: una
 * cáscara de su elemento que envuelve la silueta, hueca por dentro, y partículas propias: brasas que suben (fuego),
 * burbujas y gotas (agua), arcos que chisporrotean (eléctrico), rocas que orbitan (piedra), hojas en espiral (planta)
 * y rachas que giran (viento).
 */
export function drawFury(p: Painter, phase: number, o: { seed: number; element?: string }) {
  const element = o.element ?? 'fire';
  const [c0, c1, c2] = FURY_PALETTE[element] ?? FURY_PALETTE.fire;
  const ph = phase * TAU;
  const red = fromPixi(c0);
  const orange = fromPixi(c1);
  const yellow = fromPixi(c2);
  // Forma de la cáscara: el fuego sube, el agua ondula, la piedra pesa abajo, el viento gira.
  const stretch = element === 'fire' ? 0.9 : element === 'stone' ? 0.15 : element === 'wind' ? 0.3 : 0.5;
  const rough = element === 'stone' ? 0.25 : element === 'electric' ? 0.75 : 0.55;
  p.glow(0, -2, 22, red, 0.3);
  p.shade(-30, -32, 30, 28, (x, y, out) => {
    const dx = x / 13;
    const dy = (y + 2) / 17;
    const d = Math.hypot(dx, dy);
    const up = dy < 0 ? 1 + stretch * -dy : 1;
    const swirl = element === 'wind' ? Math.atan2(dy, dx) * 2 : 0;
    const n = noise2(x * 0.22 + Math.cos(ph + swirl) * 1.6, y * 0.22 + Math.sin(ph) * 1.6, o.seed);
    const m = noise2(x * 0.5 + Math.sin(ph) * 2, y * 0.5 - Math.cos(ph) * 2, o.seed + 4);
    const outer = 0.98 + rough * n * up + 0.1 * m;
    const inner = 0.7 + 0.1 * m;
    if (d < inner) {
      out.c = d > inner * 0.6 ? orange : red;
      out.a = 0.14 + 0.26 * (d / inner);
      return;
    }
    if (d > outer) return;
    const t = (d - inner) / (outer - inner);
    out.c = t < 0.35 ? yellow : t < 0.7 ? orange : red;
    out.a = Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.05)), 0.6) * 0.9;
    out.l = orange;
    out.k = 0.2;
  });
  switch (element) {
    case 'water':
      // Burbujas que suben y gotas que giran alrededor.
      for (let i = 0; i < 8; i++) {
        const s = (phase + rand(o.seed, i)) % 1;
        const x = (rand(o.seed, i, 3) - 0.5) * 26 + Math.sin(s * 6 + i) * 2;
        const y = 10 - s * 38;
        p.ring(x, y, 1.5 + (i % 3) * 0.6, 1, yellow, Math.sin(Math.PI * s));
      }
      for (let i = 0; i < 6; i++) {
        const a = ph + (i / 6) * TAU;
        p.dot(Math.cos(a) * 18, Math.sin(a) * 10 + 2, i % 2 ? WHITE : yellow, 0.9);
      }
      break;
    case 'electric':
      // Arcos que saltan de la silueta hacia fuera, cambiando de sitio en cada fotograma.
      for (let i = 0; i < 4; i++) {
        const a = rand(o.seed, i, Math.floor(phase * 8)) * TAU;
        let x = Math.cos(a) * 9;
        let y = Math.sin(a) * 11 - 2;
        for (let k = 1; k <= 4; k++) {
          const nx = Math.cos(a) * (9 + k * 4) + (rand(o.seed, i, k + Math.floor(phase * 8) * 9) - 0.5) * 6;
          const ny = Math.sin(a) * (11 + k * 4) - 2 + (rand(o.seed, i + 5, k) - 0.5) * 6;
          p.line(x, y, nx, ny, k < 3 ? WHITE : yellow);
          x = nx;
          y = ny;
        }
      }
      break;
    case 'stone':
      // Rocas que orbitan y polvo que cae.
      for (let i = 0; i < 5; i++) {
        const a = ph + (i / 5) * TAU;
        const x = Math.cos(a) * 19;
        const y = Math.sin(a) * 8 + 4;
        p.circle(x, y, 2.4, orange);
        p.dot(x - 0.6, y - 0.8, yellow);
        p.dot(x + 1, y + 1, red);
      }
      for (let i = 0; i < 6; i++) {
        const s = (phase + rand(o.seed, i)) % 1;
        p.dot((rand(o.seed, i, 3) - 0.5) * 22, -10 + s * 24, orange, 1 - s);
      }
      break;
    case 'plant':
      // Hojas que suben en espiral.
      for (let i = 0; i < 7; i++) {
        const s = (phase + i / 7) % 1;
        const a = s * TAU * 1.5 + i;
        const x = Math.cos(a) * (12 + s * 6);
        const y = 10 - s * 36;
        p.line(x - 1.5, y, x + 1.5, y - 1, orange, Math.sin(Math.PI * s));
        p.dot(x, y - 1, yellow, Math.sin(Math.PI * s));
      }
      break;
    case 'wind':
      // Rachas que giran en espiral alrededor de la silueta.
      for (let i = 0; i < 4; i++) {
        const a0 = ph * 1.5 + (i / 4) * TAU;
        for (let k = 0; k < 7; k++) {
          const a = a0 + k * 0.18;
          p.dot(Math.cos(a) * (16 + i), Math.sin(a) * (9 + i) - 2 - i * 2, k > 4 ? WHITE : yellow, (k + 1) / 8);
        }
      }
      break;
    default:
      // Brasas que suben por los lados.
      for (let i = 0; i < 12; i++) {
        const s = (phase + rand(o.seed, i)) % 1;
        const side = i % 2 ? 1 : -1;
        p.dot(side * (9 + rand(o.seed, i, 3) * 6) + Math.sin(s * 8 + i) * 2, 6 - s * 36, i % 3 ? orange : yellow, Math.sin(Math.PI * s));
      }
  }
}
