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

/** Aura de fuego de la furia, con el origen en el centro del jugador (`phase` 0–1, un ciclo): una cáscara de fuego que envuelve toda su silueta, más larga por arriba, hueca por dentro, con brasas que suben. */
export function drawFury(p: Painter, phase: number, o: { seed: number }) {
  const ph = phase * TAU;
  const red = fromPixi(0xff3a1a);
  const orange = fromPixi(0xff8a2e);
  const yellow = fromPixi(0xffd25a);
  p.glow(0, -2, 22, red, 0.3);
  p.shade(-30, -32, 30, 28, (x, y, out) => {
    const dx = x / 13;
    const dy = (y + 2) / 17;
    const d = Math.hypot(dx, dy);
    // El fuego se estira hacia arriba y se agita con ruido que hierve en bucle.
    const up = dy < 0 ? 1 + 0.9 * -dy : 1;
    const n = noise2(x * 0.22 + Math.cos(ph) * 1.6, y * 0.22 + Math.sin(ph) * 1.6, o.seed);
    const m = noise2(x * 0.5 + Math.sin(ph) * 2, y * 0.5 - Math.cos(ph) * 2, o.seed + 4);
    const outer = 0.98 + 0.55 * n * up + 0.1 * m;
    const inner = 0.7 + 0.1 * m;
    if (d < inner) {
      // Relleno: calor que arde tenue por dentro, más intenso hacia el borde (el personaje se ve a través).
      out.c = d > inner * 0.6 ? orange : red;
      out.a = 0.18 + 0.3 * (d / inner);
      return;
    }
    if (d > outer) return;
    const t = (d - inner) / (outer - inner);
    out.c = t < 0.35 ? yellow : t < 0.7 ? orange : red;
    out.a = Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.05)), 0.6) * 0.95;
    out.l = orange;
    out.k = 0.2;
  });
  // Brasas que suben por los lados.
  for (let i = 0; i < 12; i++) {
    const s = (phase + rand(o.seed, i)) % 1;
    const side = i % 2 ? 1 : -1;
    p.dot(side * (9 + rand(o.seed, i, 3) * 6) + Math.sin(s * 8 + i) * 2, 6 - s * 36, i % 3 ? orange : yellow, Math.sin(Math.PI * s));
  }
}
