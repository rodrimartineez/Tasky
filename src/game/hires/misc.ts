import { ellipse, type PixelCanvas, type Ramp } from '../beast/pixel';
import type { HiArt, HiSet } from './types';

/**
 * Sprites a 128 px: destellos de impacto (fx_*_hit_*), objetos y recogidas (i_*), santuario (o_shrine_*), cifras de
 * daño (n0…n9, blancas: el render las tiñe), el huevo de esbirros (e_egg) y la Muerte (e_reaper, mira a la derecha).
 */

type Pt = readonly [number, number];
type Path = (c: CanvasRenderingContext2D) => void;

// Rampas (de oscuro a claro).
const FIRE: Ramp = ['#7a1a10', '#d0451a', '#ff8a2a', '#ffd05a'];
const HOT: Ramp = ['#ff8a2a', '#ffc13a', '#fff0a0', '#ffffe8'];
const GOLD: Ramp = ['#7a4a0c', '#c98a1a', '#ffc93a', '#fff2a8'];
const ELEC: Ramp = ['#c98a1a', '#ffd23a', '#fff27a', '#ffffff'];
const ARCANE: Ramp = ['#2e1a5e', '#6a44c9', '#b58cff', '#f1e6ff'];
const POISON: Ramp = ['#173f26', '#2c9a56', '#5ee08a', '#d2ffb0'];
const STEEL: Ramp = ['#38425a', '#66728e', '#b4c0d6', '#f4f8ff'];
const WOOD: Ramp = ['#2e1a0c', '#5e3a1c', '#9a6434', '#d4a066'];
const BONE: Ramp = ['#5a4a42', '#9a8672', '#d6c6a8', '#f6ecd6'];
const SHADOW: Ramp = ['#07050e', '#150f26', '#2a1e48', '#4a3a78'];
const STONE: Ramp = ['#3a3850', '#66647e', '#9c9ab4', '#d4d2e4'];

const TAU = Math.PI * 2;
const poly = (pts: readonly Pt[]): Path => (c) => {
  c.moveTo(...pts[0]);
  for (const p of pts.slice(1)) c.lineTo(...p);
  c.closePath();
};
const star = (cx: number, cy: number, ro: number, ri: number, n: number, rot = 0, wobble = 0): Path => (c) => {
  for (let i = 0; i < n * 2; i++) {
    const r = (i % 2 ? ri : ro) * (1 + (wobble ? Math.sin(i * 2.7) * wobble : 0));
    const a = rot + (i * Math.PI) / n;
    if (i) c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    else c.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  c.closePath();
};
const ring = (cx: number, cy: number, ro: number, ri: number): Path => (c) => {
  c.ellipse(cx, cy, ro, ro, 0, 0, TAU);
  c.moveTo(cx + ri, cy);
  c.ellipse(cx, cy, ri, ri, 0, 0, -TAU, true);
};
const blob = (cs: readonly (readonly [number, number, number])[]): Path => (c) => {
  for (const [x, y, r] of cs) {
    c.moveTo(x + r, y);
    c.arc(x, y, r, 0, TAU);
  }
};
const solid = (pc: PixelCanvas, path: Path, ramp: Ramp, cx: number, cy: number, r: number) => pc.part(path, ramp, { cx, cy, r });
const flat = (pc: PixelCanvas, path: Path, hex: string) => pc.part(path, [hex], { cx: 48, cy: 48, r: 10, flat: true, noInnerLine: true });
const dots = (pc: PixelCanvas, hex: string, pts: readonly Pt[], s = 1.5) => pts.forEach(([x, y]) => pc.dot(x, y, hex, s, s));

// ─── Destellos de impacto ───────────────────────────────────────────────

/** Rayos en punta desde el centro: n rayos entre los radios r0 y r1, de anchura w. */
const rays = (n: number, r0: number, r1: number, w: number, rot = 0, wobble = 0.25): Path => (c) => {
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * TAU;
    const len = r1 * (1 + Math.sin(i * 3.1) * wobble);
    const px = -Math.sin(a) * w;
    const py = Math.cos(a) * w;
    c.moveTo(48 + Math.cos(a) * r0 + px, 48 + Math.sin(a) * r0 + py);
    c.lineTo(48 + Math.cos(a) * len, 48 + Math.sin(a) * len);
    c.lineTo(48 + Math.cos(a) * r0 - px, 48 + Math.sin(a) * r0 - py);
    c.closePath();
  }
};
/** Esquirlas sueltas alrededor: n puntitos a distancia r (con variación). */
const scatter = (pc: PixelCanvas, hex: string, n: number, r: number, size: number, rot = 0) => {
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * TAU + Math.sin(i * 5.3) * 0.25;
    const d = r * (0.75 + 0.3 * Math.abs(Math.sin(i * 2.3)));
    pc.dot(48 + Math.cos(a) * d - size / 2, 48 + Math.sin(a) * d - size / 2, hex, size, size);
  }
};
/** Rayo en zigzag desde el centro hacia el ángulo a. */
const bolt = (a: number, len: number, w: number): Path => (c) => {
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  const pts: Pt[] = [];
  for (let i = 0; i <= 4; i++) {
    const off = i % 2 ? w : -w;
    pts.push([48 + dx * len * (i / 4) - dy * off * (i ? 1 : 0), 48 + dy * len * (i / 4) + dx * off * (i ? 1 : 0)]);
  }
  c.moveTo(...pts[0]);
  for (const p of pts.slice(1)) c.lineTo(...p);
  for (const p of pts.slice(0, -1).reverse()) c.lineTo(p[0] + dy * 2.2, p[1] - dx * 2.2);
  c.closePath();
};

type HitFrame = (pc: PixelCanvas) => void;

/** Tres fotogramas por familia: chispa inicial, estallido máximo y restos que se deshacen. */
const HIT: Record<string, HitFrame[]> = {
  fire: [
    (pc) => {
      solid(pc, star(48, 48, 26, 14, 8, 0.2, 0.2), FIRE, 42, 42, 26);
      solid(pc, ellipse(48, 48, 14, 14), HOT, 44, 44, 14);
    },
    (pc) => {
      solid(pc, star(48, 48, 46, 24, 10, 0.1, 0.22), FIRE, 40, 40, 46);
      solid(pc, star(48, 48, 28, 16, 8, 0.4, 0.15), HOT, 42, 42, 28);
      solid(pc, ellipse(48, 48, 13, 13), ['#fff6c0', '#ffffff'], 45, 45, 12);
    },
    (pc) => {
      solid(pc, ring(48, 48, 36, 30), ['#7a1a10', '#d0451a', '#ff8a2a'], 40, 40, 36);
      solid(pc, blob([[14, 30, 6], [80, 26, 7], [74, 76, 6], [22, 74, 7], [48, 8, 5]]), FIRE, 48, 48, 40);
      scatter(pc, '#ffc13a', 8, 40, 3);
    },
  ],
  lightning: [
    (pc) => {
      flat(pc, rays(6, 4, 30, 4, 0.3), '#ffe14a');
      solid(pc, ellipse(48, 48, 11, 11), ELEC, 44, 44, 11);
    },
    (pc) => {
      for (let i = 0; i < 7; i++) solid(pc, bolt((i / 7) * TAU + 0.2, 44, 5), ELEC, 48, 48, 40);
      solid(pc, star(48, 48, 22, 10, 6, 0.3), ELEC, 44, 44, 22);
      solid(pc, ellipse(48, 48, 10, 10), ['#ffffff'], 48, 48, 10);
    },
    (pc) => {
      flat(pc, rays(8, 24, 42, 2.4, 0.5, 0.2), '#ffe14a');
      scatter(pc, '#ffffff', 8, 34, 3);
      scatter(pc, '#ffd23a', 6, 22, 2.5, 0.4);
    },
  ],
  arcane: [
    (pc) => {
      solid(pc, star(48, 48, 26, 8, 4, Math.PI / 4), ARCANE, 42, 42, 26);
      solid(pc, ellipse(48, 48, 12, 12), ['#d6c0ff', '#ffffff'], 44, 44, 12);
    },
    (pc) => {
      solid(pc, star(48, 48, 46, 12, 4, Math.PI / 4), ARCANE, 40, 40, 46);
      solid(pc, ring(48, 48, 30, 24), ARCANE, 40, 40, 34);
      solid(pc, star(48, 48, 22, 8, 4), ['#b58cff', '#f1e6ff', '#ffffff'], 44, 44, 22);
      solid(pc, ellipse(48, 48, 11, 11), ['#ffffff'], 48, 48, 10);
    },
    (pc) => {
      flat(pc, ring(48, 48, 40, 36), '#8a60e0');
      flat(pc, star(48, 48, 14, 4, 4, Math.PI / 4), '#d6c0ff');
      scatter(pc, '#f1e6ff', 8, 38, 3);
      scatter(pc, '#b58cff', 6, 24, 2.5, 0.5);
    },
  ],
  poison: [
    (pc) => {
      solid(pc, blob([[48, 50, 16], [36, 42, 10], [60, 42, 9]]), POISON, 42, 42, 24);
      dots(pc, '#d2ffb0', [[42, 40]], 4);
    },
    (pc) => {
      solid(pc, star(48, 48, 44, 26, 9, 0.2, 0.2), POISON, 40, 40, 44);
      solid(pc, blob([[48, 50, 20], [30, 36, 10], [66, 38, 10], [40, 66, 9]]), ['#2c9a56', '#5ee08a', '#d2ffb0'], 40, 40, 26);
      dots(pc, '#ffffff', [[38, 36], [60, 58]], 4);
    },
    (pc) => {
      solid(pc, blob([[16, 40, 7], [80, 34, 8], [70, 74, 7], [26, 76, 8], [50, 12, 6], [48, 84, 5]]), POISON, 48, 48, 40);
      flat(pc, ring(48, 48, 30, 26), '#5ee08a');
      scatter(pc, '#d2ffb0', 6, 28, 3);
    },
  ],
  steel: [
    (pc) => {
      solid(pc, star(48, 48, 28, 6, 4, 0.5), STEEL, 42, 42, 28);
      solid(pc, ellipse(48, 48, 9, 9), ['#ffffff'], 48, 48, 9);
    },
    (pc) => {
      solid(pc, star(48, 48, 46, 7, 4, 0.5), STEEL, 40, 40, 46);
      solid(pc, star(48, 48, 34, 6, 4, -0.35), ['#b4c0d6', '#f4f8ff', '#ffffff'], 42, 42, 34);
      solid(pc, ellipse(48, 48, 12, 12), ['#ffffff'], 48, 48, 12);
      scatter(pc, '#ffffff', 6, 34, 3);
    },
    (pc) => {
      flat(pc, rays(6, 26, 44, 2.2, 0.3, 0.15), '#d8e4ff');
      scatter(pc, '#ffffff', 8, 36, 3);
      scatter(pc, '#b4c0d6', 6, 24, 2.5, 0.5);
    },
  ],
};

// ─── Objetos y recogidas ────────────────────────────────────────────────

/** Gema de experiencia: facetada, alargada. `deep`, `mid` y `light` son sus tres tonos. */
const gem = (ramp: Ramp, deep: string, light: string) => (pc: PixelCanvas) => {
  solid(pc, poly([[48, 4], [74, 22], [78, 54], [48, 94], [18, 54], [22, 22]]), ramp, 36, 30, 52);
  flat(pc, poly([[48, 4], [74, 22], [48, 30], [22, 22]]), light);
  flat(pc, poly([[22, 22], [48, 30], [48, 94], [18, 54]]), ramp[2]);
  flat(pc, poly([[74, 22], [78, 54], [48, 94], [48, 30]]), deep);
  flat(pc, poly([[22, 22], [48, 30], [34, 52]]), light);
  flat(pc, poly([[74, 22], [48, 30], [62, 56], [78, 54]]), ramp[1]);
  pc.line([[48, 30], [48, 90]], ramp[1]);
  pc.line([[34, 52], [48, 90]], ramp[3], 0.8);
  dots(pc, '#ffffff', [[32, 26], [40, 20]], 3);
};

const heart = (pc: PixelCanvas) => {
  solid(pc, (c) => {
    c.moveTo(48, 90);
    c.bezierCurveTo(4, 56, 2, 24, 24, 14);
    c.bezierCurveTo(38, 8, 46, 18, 48, 28);
    c.bezierCurveTo(50, 18, 58, 8, 72, 14);
    c.bezierCurveTo(94, 24, 92, 56, 48, 90);
  }, ['#5a1020', '#b81e36', '#ff4a5e', '#ff9aa8'], 34, 30, 54);
  solid(pc, ellipse(30, 30, 10, 7, -0.7), ['#ffc2cf', '#ffffff'], 30, 30, 8);
  dots(pc, '#ffd0d8', [[22, 44]], 3);
};

const chest = (open: boolean) => (pc: PixelCanvas) => {
  if (open) {
    // Tapa levantada hacia atrás: se ve su cara interior, unida a la caja por las bisagras
    const lid = (c: CanvasRenderingContext2D | Path2D) => {
      c.moveTo(10, 56);
      c.lineTo(20, 8);
      c.lineTo(76, 8);
      c.lineTo(86, 56);
      c.closePath();
    };
    solid(pc, lid, WOOD, 36, 14, 40);
    flat(pc, poly([[18, 52], [25, 14], [71, 14], [78, 52]]), '#3a2010');
    flat(pc, poly([[22, 50], [28, 18], [68, 18], [74, 50]]), '#5a3418');
    for (const x of [24, 66]) flat(pc, poly([[x, 52], [x + 2, 14], [x + 7, 14], [x + 8, 52]]), '#c98a1a');
    // Resplandor dorado saliendo de la caja
    solid(pc, ellipse(48, 54, 30, 9), ['#ff8a2a', '#ffc13a', '#fff2a8'], 40, 48, 30);
    dots(pc, '#ffffff', [[34, 40], [60, 36], [48, 30], [70, 46]], 4);
    // Boca de la caja con el tesoro
    solid(pc, (c) => c.roundRect(14, 50, 68, 14, 4), ['#1a0c04', '#3a2010', '#5e3a1c'], 40, 54, 30);
    solid(pc, (c) => c.roundRect(20, 46, 56, 14, 5), GOLD, 36, 48, 28);
    dots(pc, '#ffffff', [[32, 50], [56, 48]], 3);
    // Cuerpo (frente)
    solid(pc, (c) => c.roundRect(10, 60, 76, 30, 5), WOOD, 28, 64, 56);
    flat(pc, (c) => c.rect(14, 62, 68, 3), '#d4a066');
    for (const x of [16, 70]) solid(pc, (c) => c.roundRect(x, 58, 10, 32, 2), GOLD, x + 4, 66, 24);
    solid(pc, (c) => c.roundRect(40, 58, 16, 18, 3), GOLD, 46, 62, 14);
    flat(pc, ellipse(48, 65, 3, 3), '#2e1a0c');
    flat(pc, (c) => c.rect(47, 66, 2, 6), '#2e1a0c');
    return;
  }
  // Cuerpo
  solid(pc, (c) => c.roundRect(10, 52, 76, 36, 5), WOOD, 28, 56, 56);
  flat(pc, (c) => c.rect(14, 54, 68, 3), '#d4a066');
  for (const x of [16, 70]) solid(pc, (c) => c.roundRect(x, 50, 10, 40, 2), GOLD, x + 4, 60, 24);
  // Tapa
  solid(pc, (c) => {
    c.moveTo(10, 52);
    c.lineTo(10, 40);
    c.bezierCurveTo(10, 14, 86, 14, 86, 40);
    c.lineTo(86, 52);
    c.closePath();
  }, WOOD, 32, 24, 52);
  for (const x of [16, 70]) solid(pc, (c) => c.roundRect(x, 24, 10, 30, 2), GOLD, x + 4, 34, 22);
  pc.line([[24, 30], [40, 24], [60, 24]], '#d4a066');
  // Cerradura
  solid(pc, (c) => c.roundRect(40, 46, 16, 18, 3), GOLD, 46, 50, 14);
  flat(pc, ellipse(48, 53, 3, 3), '#2e1a0c');
  flat(pc, (c) => c.rect(47, 54, 2, 6), '#2e1a0c');
};

const magnet = (pc: PixelCanvas) => {
  solid(pc, (c) => {
    c.moveTo(14, 22);
    c.lineTo(14, 54);
    c.arc(48, 54, 34, Math.PI, 0, true);
    c.lineTo(82, 22);
    c.lineTo(62, 22);
    c.lineTo(62, 54);
    c.arc(48, 54, 14, 0, Math.PI, false);
    c.lineTo(34, 22);
    c.closePath();
  }, ['#5a1020', '#b81e36', '#ff4a5e', '#ffa0a8'], 28, 40, 50);
  solid(pc, (c) => c.roundRect(14, 8, 20, 18, 2), STEEL, 20, 12, 18);
  solid(pc, (c) => c.roundRect(62, 8, 20, 18, 2), STEEL, 68, 12, 18);
  pc.line([[22, 36], [22, 56], [34, 76]], '#ffd0d4');
  dots(pc, '#7ee8e0', [[40, 6], [56, 2], [48, 12]], 3);
};

const purge = (pc: PixelCanvas) => {
  solid(pc, (c) => c.roundRect(36, 8, 24, 12, 3), WOOD, 44, 10, 14);
  solid(pc, (c) => c.roundRect(38, 18, 20, 26, 3), ['#6a3aa8', '#b58cff', '#e6d4ff'], 44, 24, 24);
  solid(pc, ellipse(48, 64, 34, 28), ['#2e1a5e', '#6a44c9', '#b58cff', '#e6d4ff'], 36, 52, 42);
  solid(pc, star(48, 66, 14, 5, 4, Math.PI / 4), ['#ff9ac8', '#ffffff'], 46, 64, 14);
  dots(pc, '#ffffff', [[28, 56]], 4);
  dots(pc, '#e6d4ff', [[76, 24], [18, 24], [80, 50]], 3);
};

const shrine = (frame: 0 | 1) => (pc: PixelCanvas) => {
  const lift = frame ? -5 : 2;
  // Base escalonada de piedra
  solid(pc, (c) => c.roundRect(10, 76, 76, 16, 3), STONE, 30, 78, 50);
  solid(pc, (c) => c.roundRect(18, 62, 60, 18, 3), STONE, 36, 64, 40);
  solid(pc, (c) => c.roundRect(26, 46, 44, 20, 3), STONE, 40, 48, 30);
  flat(pc, ring(48, 56, 9, 5), '#6a44c9');
  flat(pc, (c) => c.rect(46, 52, 4, 8), '#b58cff');
  pc.line([[16, 84], [80, 84]], '#38364c');
  dots(pc, '#6a44c9', [[20, 70], [74, 70], [32, 84], [62, 84]], 3);
  // Resplandor y cristal flotante
  flat(pc, ring(48, 30 + lift, 20 + frame * 4, 17 + frame * 4), '#8a60e0');
  solid(pc, poly([[48, 4 + lift], [64, 28 + lift], [48, 54 + lift], [32, 28 + lift]]), ARCANE, 40, 16 + lift, 30);
  flat(pc, poly([[48, 4 + lift], [48, 54 + lift], [32, 28 + lift]]), '#b58cff');
  flat(pc, poly([[48, 10 + lift], [54, 28 + lift], [48, 44 + lift], [43, 28 + lift]]), '#f1e6ff');
  dots(pc, '#ffffff', [[42, 20 + lift]], 3);
  dots(pc, frame ? '#f1e6ff' : '#b58cff', frame ? [[22, 10], [74, 16], [14, 38], [82, 42]] : [[26, 18], [70, 12], [18, 44]], 3);
};

// ─── Cifras del daño ────────────────────────────────────────────────────

/** Fuente de 5×7 celdas, una fila por cadena. */
const FONT: Record<string, string[]> = {
  n0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  n1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  n2: ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  n3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  n4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  n5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  n6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  n7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  n8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  n9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
};
const digit = (rows: string[]) => (pc: PixelCanvas) => {
  const cell = 12;
  const x0 = 48 - (5 * cell) / 2;
  const y0 = 48 - (7 * cell) / 2;
  const path: Path = (c) =>
    rows.forEach((row, j) => [...row].forEach((v, i) => v === '1' && c.rect(x0 + i * cell - 0.2, y0 + j * cell - 0.2, cell + 0.4, cell + 0.4)));
  pc.part(path, ['#ffffff'], { cx: 48, cy: 48, r: 40, flat: true, noInnerLine: true });
};

// ─── Huevo y Muerte ─────────────────────────────────────────────────────

const egg = (pc: PixelCanvas) => {
  solid(pc, (c) => {
    c.moveTo(48, 4);
    c.bezierCurveTo(78, 4, 90, 54, 84, 72);
    c.bezierCurveTo(78, 92, 18, 92, 12, 72);
    c.bezierCurveTo(6, 54, 18, 4, 48, 4);
  }, ['#4a3a2a', '#9a8668', '#d6c6a0', '#f6ecd0'], 34, 30, 58);
  // Moteado verdoso y grieta con un ojo asomando
  dots(pc, '#4a6a30', [[30, 30], [62, 24], [70, 56], [22, 62], [44, 76], [60, 74]], 5);
  dots(pc, '#6a8a3a', [[40, 18], [74, 40], [30, 48]], 3);
  pc.line([[54, 8], [46, 24], [56, 38], [44, 52], [54, 64]], '#2a1a14');
  flat(pc, poly([[46, 26], [56, 38], [44, 52], [50, 40]]), '#d0302f');
  dots(pc, '#ffd23a', [[50, 38]], 3);
  dots(pc, '#ffffff', [[28, 22]], 4);
};

const reaper = (pc: PixelCanvas) => {
  // Almas atrapadas en la bruma, abajo a la izquierda
  for (const [x, y, h] of [[10, 66, 10], [20, 80, 7]] as const) {
    solid(pc, (c) => {
      c.moveTo(x, y - h);
      c.bezierCurveTo(x + 6, y - 2, x + 5, y + 5, x, y + 5);
      c.bezierCurveTo(x - 5, y + 5, x - 6, y - 2, x, y - h);
    }, ['#17606e', '#7ee8e0', '#eaffff'], x - 1, y - 2, h);
  }
  // Túnica rasgada, ondeando hacia atrás
  solid(pc, (c) => {
    c.moveTo(28, 40);
    c.bezierCurveTo(24, 58, 12, 74, 0, 88);
    c.lineTo(12, 82);
    c.lineTo(16, 94);
    c.lineTo(28, 86);
    c.lineTo(34, 96);
    c.lineTo(44, 88);
    c.lineTo(52, 96);
    c.lineTo(60, 88);
    c.lineTo(70, 95);
    c.lineTo(76, 86);
    c.bezierCurveTo(78, 70, 76, 58, 74, 44);
    c.bezierCurveTo(66, 32, 42, 30, 28, 40);
    c.closePath();
  }, SHADOW, 40, 44, 56);
  pc.line([[40, 52], [34, 80], [28, 90]], '#4a3a78');
  pc.line([[56, 56], [52, 86]], '#000000');
  pc.line([[66, 56], [70, 82]], '#4a3a78');
  // Rostro de calavera dentro de la capucha, de perfil hacia la derecha
  solid(pc, ellipse(60, 30, 14, 17), ['#000000', '#07050e'], 60, 30, 10);
  flat(pc, ellipse(58, 28, 8, 7), '#7a1a10');
  solid(pc, (c) => {
    c.moveTo(52, 20);
    c.bezierCurveTo(60, 14, 70, 20, 70, 30);
    c.lineTo(70, 36);
    c.lineTo(66, 44);
    c.lineTo(54, 44);
    c.lineTo(52, 34);
    c.closePath();
  }, BONE, 56, 24, 18);
  // Ojos furiosos en ranura, brillando
  flat(pc, poly([[52, 25], [62, 28], [52, 32]]), '#07050e');
  flat(pc, poly([[64, 28], [70, 26], [70, 32], [64, 32]]), '#07050e');
  pc.dot(55, 28, '#ff3a2a', 5, 3);
  pc.dot(65, 29, '#ff3a2a', 4, 3);
  pc.dot(56, 28, '#ffe080', 2, 1.5);
  pc.dot(66, 29, '#ffe080', 1.5, 1.5);
  pc.dot(63, 34, '#07050e', 3, 3);
  // Mandíbula con dientes
  flat(pc, (c) => c.rect(56, 40, 14, 4), '#07050e');
  for (let i = 0; i < 4; i++) pc.dot(57 + i * 3.4, 38, '#f6ecd6', 2, 6);
  // Capucha puntiaguda, con la cara al aire a la derecha
  solid(pc, (c) => {
    c.moveTo(6, 56);
    c.bezierCurveTo(6, 26, 26, 2, 50, 2);
    c.bezierCurveTo(70, 2, 80, 22, 76, 44);
    c.lineTo(60, 52);
    c.lineTo(28, 52);
    c.closePath();
    c.moveTo(74, 30);
    c.ellipse(60, 30, 14, 17, 0, 0, -TAU, true);
  }, SHADOW, 30, 16, 44);
  pc.line([[16, 34], [24, 18], [40, 8]], '#6a56a0');
  // Guadaña: mango y hoja grande y afilada
  solid(pc, (c) => c.roundRect(78, 8, 5, 86, 2), WOOD, 79, 40, 30);
  solid(pc, (c) => {
    c.moveTo(80, 6);
    c.bezierCurveTo(98, 0, 100, 24, 93, 50);
    c.lineTo(87, 32);
    c.bezierCurveTo(86, 22, 84, 18, 80, 20);
    c.closePath();
  }, STEEL, 86, 12, 30);
  pc.line([[84, 6], [94, 10], [95, 30]], '#ffffff');
  // Manos de hueso sujetando el mango
  for (const y of [58, 72]) {
    solid(pc, ellipse(80, y, 7, 5), BONE, 77, y - 2, 8);
    for (let i = 0; i < 3; i++) pc.dot(73, y - 4 + i * 3, '#9a8672', 3, 1.5);
  }
  solid(pc, poly([[60, 52], [74, 56], [74, 64], [62, 62]]), SHADOW, 66, 54, 12);
};

const art = (draw: (pc: PixelCanvas) => void, size?: number): HiArt => ({ draw, ...(size && { w: size, h: size }) });

export const HI_MISC: HiSet = {
  ...Object.fromEntries(Object.entries(HIT).flatMap(([fam, frames]) => frames.map((f, i) => [`fx_${fam}_hit_${i}`, art(f)]))),
  i_xp1: art(gem(['#12306a', '#2f6fd6', '#6bc5ff', '#e8f8ff'], '#1c3f8f', '#c6ecff')),
  i_xp2: art(gem(['#12502c', '#2c9a56', '#5ee08a', '#d2ffb0'], '#1d6b3f', '#b8f4c8')),
  i_xp3: art(gem(['#5a1020', '#b8283a', '#ff6a5a', '#ffd0c0'], '#7a1a24', '#ffb4a8')),
  i_heart: art(heart),
  i_chest: art(chest(false)),
  i_chest_open: art(chest(true)),
  i_magnet: art(magnet),
  i_purge: art(purge),
  o_shrine_0: art(shrine(0)),
  o_shrine_1: art(shrine(1)),
  ...Object.fromEntries(Object.entries(FONT).map(([k, rows]) => [k, art(digit(rows))])),
  e_egg: { draw: egg, w: 10, h: 12 },
  e_reaper: art(reaper, 48),
};
