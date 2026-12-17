import { ellipse, tube, type PixelCanvas, type Ramp } from '../beast/pixel';
import type { HiSet } from './types';

/** Iconos a 128 px de las evoluciones (content/evolutions.ts): más brillo, aura y detalle que su arma base. */

type Pt = readonly [number, number];
type Path = (c: CanvasRenderingContext2D) => void;

const TAU = Math.PI * 2;

// Rampas (de oscuro a claro).
/** Sangre carmesí del Látigo y la Danza del Vendaval. */
const CRIM: Ramp = ['#3a0612', '#8a1226', '#d8283e', '#ff7a86'];
/** Estrella dorada y blanca. */
const STAR: Ramp = ['#b8701a', '#ffc93a', '#fff0a0', '#ffffff'];
/** Estrella azulada de la constelación. */
const STAR_BLUE: Ramp = ['#3a56b8', '#7aa4ff', '#c8e0ff', '#ffffff'];
/** Miel y cera de la colmena. */
const HONEY: Ramp = ['#6a3008', '#c0701a', '#f0a820', '#ffe27a'];
/** Aguijón dorado. */
const STING: Ramp = ['#4a2a00', '#b88a10', '#ffd83a', '#fff8c0'];
/** Piedra rúnica azulada. */
const STONE: Ramp = ['#18243a', '#34506e', '#6c92b0', '#bfe0ee'];
/** Dado blanco. */
const IVORY: Ramp = ['#8e98b4', '#cdd5e6', '#f2f5ff', '#ffffff'];
/** Agua del géiser. */
const WATER: Ramp = ['#0a2866', '#1666c4', '#34aeee', '#b8f0ff'];
/** Roca del volcán. */
const ROCK: Ramp = ['#1a1014', '#35221f', '#5c3a32', '#8c5a48'];
/** Lava. */
const MAGMA: Ramp = ['#8a1c0c', '#e0481a', '#ff9a2a', '#ffe27a'];
/** Llama roja-naranja. */
const FLAME: Ramp = ['#7a1a10', '#d0451a', '#ff8a2a', '#ffd05a'];
/** Llama morada del aura. */
const PURPLE: Ramp = ['#26085a', '#6420b4', '#b058f0', '#f2ccff'];
/** Agua bendita. */
const HOLY: Ramp = ['#1a58a8', '#4aa8e8', '#a8e4ff', '#f4ffff'];
/** Oro sagrado. */
const GOLD: Ramp = ['#8a5a10', '#d89a1c', '#ffc93a', '#fff0a0'];
/** Prisma lila. */
const PRISM: Ramp = ['#4a2e8a', '#8a64d8', '#cdb0ff', '#fbf0ff'];
/** Nube de tormenta. */
const STORM: Ramp = ['#1a1a34', '#3a3a62', '#6a6a98', '#a8a8cc'];
/** Rayo lavanda. */
const BOLT: Ramp = ['#7a4ad0', '#c090ff', '#f0e0ff', '#ffffff'];
/** Polvo del suelo. */
const DUST: Ramp = ['#5a4a38', '#94805f', '#cdb98f', '#eee0b8'];
/** Hoja verde. */
const LEAF: Ramp = ['#10441a', '#26822c', '#58c43a', '#c4f074'];
/** Hoja otoñal. */
const AUTUMN: Ramp = ['#6a1c08', '#c0481a', '#f08a2a', '#ffd05a'];
/** Reloj: cristal azulado. */
const FACE: Ramp = ['#8aa4c0', '#cfe0ee', '#f2faff', '#ffffff'];
/** Tela escarlata. */
const CLOAK: Ramp = ['#3a0a16', '#801a2a', '#c8303e', '#ff7a7a'];
/** Acero. */
const STEEL: Ramp = ['#2a3040', '#58647c', '#9aa8c0', '#e8f0ff'];
/** Nube del huracán. */
const CLOUD: Ramp = ['#206878', '#58b8bc', '#a4ece6', '#f4ffff'];
/** Ánima. */
const GHOST: Ramp = ['#4a2a8a', '#8a5ad8', '#c9a0ff', '#f4e8ff'];
/** Disco de acreción. */
const ACCRETION: Ramp = ['#7a1a5a', '#d83a8a', '#ff8a5a', '#fff0b0'];
/** Gema de experiencia. */
const GEM: Ramp = ['#0a6a7a', '#20b8c8', '#7aecee', '#e4ffff'];
/** Madera. */
const WOOD: Ramp = ['#2a1608', '#5a3216', '#8a5a2a', '#c08a4a'];

const poly =
  (pts: readonly Pt[]): Path =>
  (c) => {
    c.moveTo(...pts[0]);
    for (const q of pts.slice(1)) c.lineTo(...q);
    c.closePath();
  };

/** `n + 1` puntos de una curva paramétrica. */
const sample = (n: number, f: (u: number) => Pt): Pt[] => Array.from({ length: n + 1 }, (_, i) => f(i / n));

/** Bézier cúbica. */
const bez = (a: Pt, b: Pt, c: Pt, d: Pt) => (u: number): Pt => {
  const v = 1 - u;
  return [v * v * v * a[0] + 3 * v * v * u * b[0] + 3 * v * u * u * c[0] + u * u * u * d[0], v * v * v * a[1] + 3 * v * v * u * b[1] + 3 * v * u * u * c[1] + u * u * u * d[1]];
};

/** Cinta de ancho variable `w(u)` siguiendo una línea quebrada: látigos, vientos, llamas. */
const ribbon =
  (pts: readonly Pt[], w: (u: number) => number): Path =>
  (c) => {
    const n = pts.length;
    const L: Pt[] = [];
    const R: Pt[] = [];
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(n - 1, i + 1)];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const [nx, ny] = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
      const k = w(i / (n - 1));
      L.push([p[0] + nx * k, p[1] + ny * k]);
      R.push([p[0] - nx * k, p[1] - ny * k]);
    });
    poly([...L, ...R.reverse()])(c);
  };

/** Estrella de `n` puntas (R exterior, r interior). */
const star = (cx: number, cy: number, R: number, r: number, n: number, rot = -Math.PI / 2): Path =>
  poly(
    Array.from({ length: n * 2 }, (_, i) => {
      const a = rot + (i * Math.PI) / n;
      const k = i % 2 ? r : R;
      return [cx + Math.cos(a) * k, cy + Math.sin(a) * k] as Pt;
    }),
  );

const disc = (x: number, y: number, r: number) => ellipse(x, y, r, r);

/** Anillo (óvalo con agujero). */
const ringPath =
  (cx: number, cy: number, rx: number, ry: number, rot: number, t: number): Path =>
  (c) => {
    c.ellipse(cx, cy, rx, ry, rot, 0, TAU);
    c.closePath();
    c.moveTo(cx + Math.cos(rot) * (rx - t), cy + Math.sin(rot) * (rx - t));
    c.ellipse(cx, cy, rx - t, ry - t, rot, 0, TAU, true);
    c.closePath();
  };

/** Esfera con brillo. */
function orb(pc: PixelCanvas, x: number, y: number, r: number, ramp: Ramp, shine = '#ffffff') {
  pc.part(disc(x, y, r), ramp, { cx: x, cy: y, r });
  pc.dot(x - r * 0.5, y - r * 0.55, shine, Math.max(1.5, r * 0.4), Math.max(1.2, r * 0.28));
}

/** Destello de cuatro puntas. */
function glint(pc: PixelCanvas, x: number, y: number, s: number, col = '#ffffff') {
  pc.part(star(x, y, s, s * 0.16, 4), [col], { cx: x, cy: y, r: s, flat: true, noInnerLine: true });
}

/** Cuadrado redondeado y girado (dados, bloques): sus vértices, para poder sombrearlo sin transformar el lienzo. */
function rrect(cx: number, cy: number, half: number, rot: number, rad: number): Pt[] {
  const pts: Pt[] = [];
  // Esquinas: arco de 5 puntos alrededor del centro de cada esquina.
  const corners: Pt[] = [[1, -1], [1, 1], [-1, 1], [-1, -1]];
  corners.forEach(([sx, sy], k) => {
    for (let i = 0; i <= 4; i++) {
      const a = -Math.PI / 2 + k * (Math.PI / 2) + (i * Math.PI) / 8;
      const lx = sx * (half - rad) + Math.cos(a) * rad;
      const ly = sy * (half - rad) + Math.sin(a) * rad;
      pts.push([cx + lx * Math.cos(rot) - ly * Math.sin(rot), cy + lx * Math.sin(rot) + ly * Math.cos(rot)]);
    }
  });
  return pts;
}

/** Punto en el sistema de un objeto girado `rot` alrededor de (cx, cy). */
const at = (cx: number, cy: number, rot: number, lx: number, ly: number): Pt => [cx + lx * Math.cos(rot) - ly * Math.sin(rot), cy + lx * Math.sin(rot) + ly * Math.cos(rot)];

/** Lengua de llama que sale de (x, y) hacia el ángulo `ang`, con una curva lateral `curl`. */
function tongue(pc: PixelCanvas, x: number, y: number, ang: number, len: number, w: number, curl: number, ramp: Ramp, light: Pt) {
  const [dx, dy] = [Math.cos(ang), Math.sin(ang)];
  const pts = sample(14, (u) => [x + dx * len * u - dy * curl * Math.sin(u * Math.PI) * len, y + dy * len * u + dx * curl * Math.sin(u * Math.PI) * len]);
  pc.part(ribbon(pts, (u) => w * Math.pow(1 - u, 0.8) * (0.55 + 0.45 * Math.min(1, u * 5))), ramp, { cx: light[0], cy: light[1], r: len * 0.9, noInnerLine: true });
}

// ── Látigo Carmesí ──────────────────────────────────────────────────────────────────────────────────────
function galewhip(pc: PixelCanvas) {
  const lash = (b: (u: number) => Pt, w0: number) => {
    const pts = sample(30, b);
    pc.part(ribbon(pts, (u) => w0 * (1 - u * 0.88)), CRIM, { cx: 50, cy: 40, r: 80, lightX: -0.2, lightY: -0.2 });
    pc.line(pts.slice(2, 24).map(([x, y]): Pt => [x - 0.8, y - 1]), '#ffa0aa', 0.9);
  };
  lash(bez([24, 72], [4, 34], [50, 18], [90, 12]), 7.5);
  lash(bez([24, 72], [44, 96], [74, 44], [92, 64]), 7);
  // Empuñadura con pomo de oro.
  pc.part(tube(10, 90, 15, 83, 26, 70, 4, 3.4, 8), WOOD, { cx: 16, cy: 80, r: 12 });
  pc.part(ellipse(26, 70, 4.6, 4.6), GOLD, { cx: 25, cy: 69, r: 5 });
  orb(pc, 8, 91, 3.2, GOLD);
  // Puntas de la mecha, gotas de sangre y destellos.
  glint(pc, 90, 12, 7, '#ffd8dc');
  glint(pc, 92, 64, 6, '#ffd8dc');
  for (const [x, y, r] of [[62, 24, 2.2], [74, 52, 1.8], [44, 58, 2.4], [18, 40, 2], [78, 76, 2]] as const) pc.part(ellipse(x, y, r * 0.8, r * 1.2), CRIM, { cx: x, cy: y, r: 3 });
  glint(pc, 36, 14, 4);
  glint(pc, 64, 66, 4);
}

// ── Varita Celeste ──────────────────────────────────────────────────────────────────────────────────────
function constellation(pc: PixelCanvas) {
  const sats: Pt[] = [[18, 24], [78, 18], [84, 64], [22, 76], [56, 86]];
  // Líneas de la constelación.
  const lines: Pt[][] = [[sats[0], [48, 48], sats[1]], [[48, 48], sats[2]], [[48, 48], sats[3]], [sats[3], sats[4], sats[2]]];
  for (const l of lines) pc.line(l, '#7ab4ff');
  // Brillo de nebulosa: puntos de colores.
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4;
    const d = 20 + ((i * 7) % 20);
    pc.dot(48 + Math.cos(a) * d, 48 + Math.sin(a) * d * 0.9, i % 3 ? '#8ab0ff' : '#c8a8ff', 1.2, 1.2);
  }
  sats.forEach(([x, y], i) => pc.part(star(x, y, 8 - (i % 2), 3, 5, -Math.PI / 2 + i), STAR_BLUE, { cx: x, cy: y, r: 8 }));
  pc.part(star(48, 48, 24, 10, 5), STAR, { cx: 48, cy: 48, r: 24 });
  pc.part(star(48, 48, 11, 5, 5, -Math.PI / 2 + Math.PI / 5), ['#fff6c0', '#ffffff'], { cx: 48, cy: 48, r: 10, noInnerLine: true });
  glint(pc, 48, 48, 14, '#ffffff');
  glint(pc, 30, 52, 4);
  glint(pc, 68, 36, 5, '#c8e0ff');
  glint(pc, 70, 82, 3, '#fff0a0');
}

// ── Colmena Estallante ──────────────────────────────────────────────────────────────────────────────────
function hive(pc: PixelCanvas) {
  // Ocho aguijones que salen en todas direcciones.
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 + Math.PI / 8;
    const [dx, dy] = [Math.cos(a), Math.sin(a)];
    const pts = sample(8, (u) => [48 + dx * (28 + u * 17), 50 + dy * (28 + u * 17)]);
    pc.part(ribbon(pts, (u) => 3.4 * (1 - u) + 0.4), STING, { cx: 48 + dx * 36, cy: 50 + dy * 36, r: 14, noInnerLine: true });
    pc.dot(48 + dx * 44 - 1, 50 + dy * 44 - 1, '#ffffff', 2, 2);
  }
  // Cuerpo de la colmena en capas.
  const tiers: [number, number, number, number][] = [[62, 21, 11, 0], [52, 18, 10, 1], [42, 14.5, 9, 2], [33, 10, 7, 3], [27, 5, 4, 4]];
  for (const [y, rx, ry] of tiers) {
    pc.part(ellipse(48, y, rx, ry), HONEY, { cx: 48, cy: y - 3, r: rx });
    pc.line([[48 - rx * 0.78, y + 1], [48 - rx * 0.2, y + ry * 0.6], [48 + rx * 0.5, y + ry * 0.4]], '#7a3a08');
  }
  // Celdas hexagonales y entrada.
  for (const [x, y] of [[36, 50], [60, 52], [42, 40], [55, 41], [30, 61], [66, 62], [48, 33]] as const) pc.part(star(x, y, 3.2, 3, 6, 0), ['#a85a14', '#ffd05a'], { cx: x, cy: y, r: 3, noInnerLine: true });
  pc.part(ellipse(48, 66, 6.5, 5), ['#1a0c04'], { cx: 48, cy: 66, r: 6, flat: true });
  // Abeja guardiana y destellos.
  pc.part(ellipse(70, 22, 4.2, 3), STING, { cx: 70, cy: 21, r: 4 });
  pc.dot(69, 20, '#1a0c04', 1.2, 4);
  pc.part(ellipse(68, 18, 2.5, 3.5, -0.5), ['#cfeaff'], { cx: 68, cy: 18, r: 3, flat: true });
  glint(pc, 24, 24, 5, '#fff0a0');
  glint(pc, 80, 74, 4, '#fff0a0');
}

// ── Prensa de Runas ─────────────────────────────────────────────────────────────────────────────────────
function press(pc: PixelCanvas) {
  const block = (x0: number, dir: 1 | -1) => {
    const x1 = x0 + dir * 34;
    // Cara frontal y canto superior.
    pc.part(poly([[x0, 26], [x1, 26], [x1, 74], [x0, 74]]), STONE, { cx: x0 + dir * 12, cy: 34, r: 40 });
    pc.part(poly([[x0, 26], [x1, 26], [x1 + dir * -6, 18], [x0 + dir * -4, 18]]), STONE, { cx: (x0 + x1) / 2, cy: 20, r: 22, lightY: -1 });
    // Runas encendidas.
    const m = x0 + dir * 17;
    pc.line([[m, 34], [m, 66]], '#7afff0');
    pc.line([[m - 8, 44], [m + 8, 38]], '#7afff0');
    pc.line([[m - 8, 58], [m + 8, 52]], '#7afff0');
    pc.line([[m - 4, 36], [m + 6, 46], [m - 5, 56]], '#e4ffff', 0.8);
  };
  block(4, 1);
  block(92, -1);
  // Onda del impacto y chispas.
  pc.part(star(48, 50, 17, 6, 8), ['#2ab8c0', '#8afff0', '#e4ffff', '#ffffff'], { cx: 48, cy: 50, r: 17 });
  glint(pc, 48, 50, 14);
  for (const [x, y] of [[48, 22], [40, 78], [58, 80], [46, 12], [52, 30]] as const) pc.dot(x, y, '#8afff0', 2, 2);
  glint(pc, 46, 20, 5, '#c8fff8');
  glint(pc, 52, 82, 4, '#c8fff8');
}

// ── Jackpot Voltaico ────────────────────────────────────────────────────────────────────────────────────
function pipsSix(pc: PixelCanvas, cx: number, cy: number, half: number, rot: number) {
  for (const sx of [-1, 1])
    for (const sy of [-1, 0, 1]) {
      const [x, y] = at(cx, cy, rot, sx * half * 0.42, sy * half * 0.52);
      pc.part(disc(x, y, half * 0.16), ['#0a0a14'], { cx: x, cy: y, r: half * 0.2, flat: true, noInnerLine: true });
      pc.dot(x - half * 0.08, y - half * 0.1, '#5a5a78', Math.max(1, half * 0.07), Math.max(1, half * 0.07));
    }
}
function die(pc: PixelCanvas, cx: number, cy: number, half: number, rot: number, ramp: Ramp) {
  // Sombra gruesa de lado (profundidad) y cara.
  pc.part(poly(rrect(cx + 2.6, cy + 3.4, half, rot, half * 0.28)), ['#4a5270'], { cx, cy, r: half, flat: true });
  pc.part(poly(rrect(cx, cy, half, rot, half * 0.28)), ramp, { cx, cy, r: half * 1.1 });
  pipsSix(pc, cx, cy, half, rot);
}
function jackpot(pc: PixelCanvas) {
  // Rayos finos que rodean a los dados.
  const zig = (a: Pt, b: Pt, k: number): Pt[] => sample(6, (u) => [a[0] + (b[0] - a[0]) * u + (u > 0 && u < 1 ? Math.sin(u * 19 + k) * 3 : 0), a[1] + (b[1] - a[1]) * u + (u > 0 && u < 1 ? Math.cos(u * 17 + k) * 3 : 0)]);
  const bolts: [Pt, Pt][] = [[[6, 8], [28, 34]], [[90, 6], [66, 32]], [[4, 56], [20, 62]], [[92, 66], [76, 62]], [[48, 4], [48, 22]], [[30, 92], [38, 78]], [[66, 92], [58, 78]]];
  bolts.forEach(([a, b], i) => {
    const z = zig(a, b, i);
    pc.line(z, '#38b8ff');
    pc.line(z.map(([x, y]): Pt => [x - 0.5, y - 0.5]), '#e4fbff', 0.95);
  });
  die(pc, 24, 68, 16, -0.28, IVORY);
  die(pc, 73, 66, 16, 0.3, IVORY);
  die(pc, 48, 34, 17, 0.05, IVORY);
  // Destellos de premio gordo.
  glint(pc, 14, 36, 7, '#ffe27a');
  glint(pc, 84, 32, 8, '#ffffff');
  glint(pc, 48, 14, 5, '#bff0ff');
  glint(pc, 90, 84, 5, '#ffe27a');
  glint(pc, 8, 82, 5, '#ffffff');
  glint(pc, 36, 82, 4, '#bff0ff');
  glint(pc, 62, 85, 3, '#ffe27a');
}

// ── Géiser Orbital ──────────────────────────────────────────────────────────────────────────────────────
function eclipse(pc: PixelCanvas) {
  // Charco y ondas en la base.
  pc.part(ellipse(48, 82, 34, 8), WATER, { cx: 44, cy: 78, r: 34, lightY: -0.2 });
  pc.part(ringPath(48, 82, 26, 5.5, 0, 1.6), HOLY, { cx: 48, cy: 80, r: 24, noInnerLine: true });
  // Columna de agua que ensancha hacia arriba.
  const col = sample(20, (u) => [48 + Math.sin(u * 5) * 1.8, 82 - u * 56]);
  pc.part(ribbon(col, (u) => 6 + u * 9 + Math.sin(u * 14) * 1.4), WATER, { cx: 42, cy: 50, r: 34, lightX: -0.9, lightY: 0 });
  pc.line(col.slice(2, 17).map(([x, y]): Pt => [x - 3.4, y]), '#d8f8ff');
  // Cúpula de espuma.
  for (const [x, y, r] of [[34, 28, 8], [46, 20, 10], [60, 24, 9], [70, 30, 6]] as const) orb(pc, x, y, r, HOLY);
  // Esferas orbitales que salen despedidas.
  orb(pc, 16, 54, 8, WATER);
  orb(pc, 82, 50, 8, WATER);
  orb(pc, 26, 14, 5, WATER);
  orb(pc, 76, 12, 4.5, WATER);
  // Gotas y destellos.
  for (const [x, y] of [[20, 30], [80, 24], [58, 8], [38, 8], [10, 72], [88, 74]] as const) pc.part(ellipse(x, y, 1.6, 2.4), HOLY, { cx: x, cy: y, r: 3 });
  glint(pc, 52, 40, 5, '#ffffff');
  glint(pc, 86, 62, 4, '#c8f4ff');
}

// ── Sendero Volcánico ───────────────────────────────────────────────────────────────────────────────────
function volcano(pc: PixelCanvas) {
  // Humo de ceniza detrás.
  for (const [x, y, r] of [[38, 12, 8], [52, 8, 9], [64, 14, 7]] as const) pc.part(disc(x, y, r), ['#1c1620', '#3a3040', '#6a5c6c'], { cx: x - 2, cy: y - 2, r });
  // Chorro de fuego sobre el cráter.
  for (const [x, ang, len, w] of [[40, -1.9, 22, 6], [48, -1.57, 28, 8], [56, -1.25, 22, 6]] as const) tongue(pc, x, 34, ang, len, w, ang < -1.6 ? 0.18 : -0.18, FLAME, [x, 24]);
  // Cono.
  pc.part(poly([[40, 34], [56, 34], [92, 86], [4, 86]]), ROCK, { cx: 38, cy: 44, r: 52 });
  pc.part(ellipse(48, 34, 9, 3.6), MAGMA, { cx: 48, cy: 34, r: 9, lightY: 0 });
  // Ríos de lava que bajan serpenteando.
  const river = (pts: Pt[], w: number) => pc.part(ribbon(pts, (u) => w * (0.5 + u * 0.7)), MAGMA, { cx: pts[0][0], cy: pts[0][1], r: 46, lightX: 0, lightY: -0.2, noInnerLine: true });
  river(sample(14, (u) => [48 + Math.sin(u * 7) * 6 + u * 2, 36 + u * 50]), 4.4);
  river(sample(12, (u) => [44 - u * 26 + Math.sin(u * 8) * 3, 38 + u * 44]), 3);
  river(sample(12, (u) => [52 + u * 28 + Math.sin(u * 8 + 1) * 3, 38 + u * 44]), 3);
  // Charco de lava al pie y brasas.
  pc.part(ellipse(48, 88, 24, 3.4), MAGMA, { cx: 48, cy: 87, r: 24, lightY: 0 });
  for (const [x, y] of [[30, 20], [68, 22], [74, 40], [22, 44], [48, 4]] as const) pc.dot(x, y, '#ffd05a', 2, 2);
  glint(pc, 48, 20, 6, '#fff0a0');
}

// ── Aura Devoradora ─────────────────────────────────────────────────────────────────────────────────────
function pyre(pc: PixelCanvas) {
  // Ocho llamas moradas que giran alrededor.
  for (let k = 0; k < 8; k++) {
    const a = (k * TAU) / 8;
    tongue(pc, 48 + Math.cos(a) * 20, 50 + Math.sin(a) * 20, a + 0.4, 28, 8.5, 0.28, PURPLE, [48 + Math.cos(a) * 36, 50 + Math.sin(a) * 36]);
  }
  // Núcleo incandescente con anillo.
  pc.part(disc(48, 50, 22), ['#1a0540', '#4a1090', '#8a3ad8'], { cx: 46, cy: 46, r: 22 });
  pc.part(ringPath(48, 50, 22, 22, 0, 2), ['#c88aff', '#f2ccff'], { cx: 40, cy: 40, r: 22, noInnerLine: true });
  orb(pc, 48, 50, 12, ['#7a2ad0', '#d080ff', '#fbe8ff', '#ffffff']);
  // Ojo devorador.
  pc.part(ellipse(48, 50, 8, 3.6), ['#ffffff'], { cx: 48, cy: 50, r: 8, flat: true, noInnerLine: true });
  pc.part(disc(48, 50, 3), ['#3a0a70'], { cx: 48, cy: 50, r: 3, flat: true, noInnerLine: true });
  // Corazones y destellos de curación.
  glint(pc, 14, 14, 5, '#f2ccff');
  glint(pc, 84, 82, 5, '#f2ccff');
  glint(pc, 82, 14, 4);
  for (const [x, y] of [[10, 70], [88, 40], [30, 90], [66, 6]] as const) pc.dot(x, y, '#e0a0ff', 2, 2);
}

// ── Marea Sagrada ───────────────────────────────────────────────────────────────────────────────────────
function plague(pc: PixelCanvas) {
  // Charcos de agua bendita que se funden.
  pc.part(ellipse(30, 70, 26, 11), HOLY, { cx: 24, cy: 64, r: 28 });
  pc.part(ellipse(66, 74, 26, 10), HOLY, { cx: 60, cy: 70, r: 28 });
  pc.part(ellipse(48, 62, 34, 14), HOLY, { cx: 38, cy: 54, r: 36 });
  for (const [rx, ry] of [[26, 9], [16, 5.5]] as const) pc.part(ringPath(48, 62, rx, ry, 0, 1.4), ['#a8e4ff', '#ffffff'], { cx: 48, cy: 60, r: rx, noInnerLine: true });
  // Olas que se alzan.
  for (const [x, w, h] of [[22, 7, 14], [76, 7, 12], [48, 6, 9]] as const) pc.part(ellipse(x, 62 - h / 2, w, h / 2 + 3), HOLY, { cx: x - 2, cy: 56 - h / 2, r: w + 4 });
  // Halo y cruz dorada que flota.
  pc.part(ringPath(48, 26, 17, 17, 0, 2.4), GOLD, { cx: 44, cy: 18, r: 20, noInnerLine: true });
  pc.part(poly([[45, 12], [51, 12], [51, 20], [59, 20], [59, 26], [51, 26], [51, 42], [45, 42], [45, 26], [37, 26], [37, 20], [45, 20]]), GOLD, { cx: 44, cy: 20, r: 20 });
  // Gotas ascendentes y destellos.
  for (const [x, y] of [[14, 36], [84, 38], [26, 18], [74, 14], [90, 54], [8, 52]] as const) pc.part(ellipse(x, y, 1.8, 2.8), HOLY, { cx: x, cy: y, r: 3 });
  glint(pc, 48, 26, 6, '#ffffff');
  glint(pc, 20, 84, 5, '#ffffff');
  glint(pc, 82, 86, 4, '#fff0a0');
}

// ── Bastión Prismático ──────────────────────────────────────────────────────────────────────────────────
function bastion(pc: PixelCanvas) {
  // Pulsos de luz.
  pc.part(ringPath(48, 48, 44, 44, 0, 1.2), ['#8a64d8', '#cdb0ff'], { cx: 40, cy: 40, r: 44, noInnerLine: true });
  // Diez prismas en órbita.
  for (let k = 0; k < 10; k++) {
    const a = (k * TAU) / 10 - Math.PI / 2;
    const [cx, cy] = [48 + Math.cos(a) * 31, 48 + Math.sin(a) * 31];
    const tip = at(cx, cy, a, 12, 0);
    const back = at(cx, cy, a, -12, 0);
    const l = at(cx, cy, a, 0, -6);
    const r = at(cx, cy, a, 0, 6);
    pc.part(poly([back, l, tip, r]), PRISM, { cx: cx - 3, cy: cy - 3, r: 14 });
    const m1 = at(cx, cy, a, -2, 0);
    pc.line([back, m1, tip], '#fbf0ff', 0.9);
    pc.line([l, m1, r], '#8a64d8', 0.9);
  }
  // Centro de luz con rayos.
  pc.part(star(48, 48, 15, 6, 8, 0), ['#6a44b8', '#cdb0ff', '#fbf0ff', '#ffffff'], { cx: 48, cy: 48, r: 15 });
  glint(pc, 48, 48, 12);
  glint(pc, 14, 16, 5);
  glint(pc, 82, 80, 5);
  glint(pc, 84, 14, 4, '#e0c8ff');
}

// ── Tormenta Eléctrica ──────────────────────────────────────────────────────────────────────────────────
function tempest(pc: PixelCanvas) {
  // Nube de tormenta.
  for (const [x, y, r] of [[22, 26, 12], [38, 18, 15], [58, 18, 15], [74, 26, 12], [48, 28, 16]] as const) pc.part(disc(x, y, r), STORM, { cx: x - 4, cy: y - 6, r: r + 4 });
  // Rayo principal en zigzag y dos ramas.
  pc.part(poly([[46, 30], [60, 30], [50, 52], [64, 52], [38, 90], [44, 62], [32, 62]]), BOLT, { cx: 46, cy: 50, r: 30, lightX: -0.2, lightY: -0.6 });
  pc.part(poly([[68, 34], [76, 34], [70, 48], [80, 48], [62, 74], [66, 54], [58, 54]]), BOLT, { cx: 68, cy: 50, r: 22 });
  pc.part(poly([[22, 34], [30, 34], [26, 46], [34, 46], [16, 70], [20, 52], [12, 52]]), BOLT, { cx: 24, cy: 50, r: 22 });
  glint(pc, 52, 56, 8);
  glint(pc, 14, 80, 5, '#e3b8ff');
  glint(pc, 84, 78, 5, '#e3b8ff');
  for (const [x, y] of [[8, 46], [90, 54], [56, 84]] as const) pc.dot(x, y, '#f0e0ff', 2, 2);
}

// ── Tornado Celeste ─────────────────────────────────────────────────────────────────────────────────────
function cataract(pc: PixelCanvas) {
  // Eje del embudo: se retuerce en S; grueso, alto y abierto en lo alto.
  const cx = (y: number) => 48 + Math.sin((y - 10) / 9.5) * 17 * Math.sin((Math.PI * (92 - y)) / 90) + (y - 50) * 0.06;
  const rx = (y: number) => 6 + Math.pow((86 - y) / 76, 1.25) * 36;
  const ys = sample(34, (u) => [0, 86 - u * 76] as Pt).map((p) => p[1]);
  // Ráfagas curvas alrededor (detrás).
  const gust = (pts: Pt[], w: number) => pc.part(ribbon(pts, (u) => w * Math.sin(u * Math.PI)), ['#8ac4f0', '#e4f6ff', '#ffffff'], { cx: 48, cy: 48, r: 60, lightX: 0, lightY: 0, noInnerLine: true });
  gust(sample(16, bez([6, 70], [0, 46], [8, 32], [30, 34])), 2.2);
  gust(sample(16, bez([92, 74], [100, 50], [92, 36], [72, 44])), 2.2);
  gust(sample(16, bez([4, 34], [10, 22], [22, 20], [30, 22])), 1.6);
  // Escombros por detrás del embudo.
  const orbit = (j: number, front: boolean) => {
    const y = 28 + j * 4.6;
    const a = j * 2.1 + (front ? 0 : Math.PI);
    const x = cx(y) + Math.cos(a) * (rx(y) + 6 + (j % 3) * 3);
    if (Math.sin(a) > 0 !== front) return;
    const rot = a * 1.3;
    const s = 2.8 + (j % 4) * 0.7;
    if (j % 3 === 0) pc.part(poly([at(x, y, rot, -s * 1.4, 0), at(x, y, rot, -s * 0.4, -s * 0.8), at(x, y, rot, s * 1.4, 0), at(x, y, rot, 0, s * 0.8)]), j % 2 ? LEAF : AUTUMN, { cx: x - 1, cy: y - 1, r: s * 2 });
    else pc.part(poly([at(x, y, rot, -s, -s * 0.6), at(x, y, rot, s, -s * 0.8), at(x, y, rot, s * 0.8, s * 0.7), at(x, y, rot, -s * 0.7, s * 0.8)]), ['#2a2018', '#6a5a46', '#b0a07c'], { cx: x - 1, cy: y - 1, r: s * 1.6 });
  };
  for (let j = 0; j < 13; j++) orbit(j, false);
  // Cuerpo del embudo: blanco-celeste brillante, con sombra azul solo a la derecha.
  const L: Pt[] = ys.map((y) => [cx(y) - rx(y), y]);
  const R: Pt[] = ys.map((y) => [cx(y) + rx(y), y]);
  pc.part(poly([...L, ...R.reverse()]), ['#3a7ac8', '#7ab8ec', '#cdeeff', '#ffffff'], { cx: 30, cy: 46, r: 40, lightX: 0, lightY: 0 });
  // Bandas de viento oscuras (contraste) y bandas de luz, en espiral.
  for (let i = 0; i < 9; i++) {
    const y = 82 - i * 7.9;
    const r = rx(y);
    const arc = (dy: number, ramp: Ramp, w: number) => {
      const pts = sample(16, (u) => {
        const a = 0.05 * Math.PI + u * 0.9 * Math.PI;
        return [cx(y) - Math.cos(a) * r, y + dy + Math.sin(a) * r * 0.22 - u * 5] as Pt;
      });
      pc.part(ribbon(pts, (u) => 0.4 + Math.sin(u * Math.PI) * w), ramp, { cx: cx(y), cy: y, r: r * 1.5, noInnerLine: true });
    };
    arc(3.4, ['#2e6cb4', '#4a90d8', '#7cb8ec'], 1 + i * 0.1);
    arc(0, ['#e4f6ff', '#ffffff', '#ffffff'], 2 + i * 0.25);
  }
  for (let j = 0; j < 13; j++) orbit(j, true);
  // Nube de tormenta con relámpagos.
  for (const [x, y, rx2, ry2] of [[16, 12, 12, 6], [31, 8, 16, 8], [50, 5, 18, 8], [67, 8, 16, 8], [80, 13, 12, 6], [24, 17, 14, 6], [72, 18, 14, 6], [48, 15, 26, 7]] as const)
    pc.part(ellipse(x, y, rx2, ry2), ['#1a2444', '#3a4e80', '#7a92c0', '#c0d4ee'], { cx: x - 5, cy: y - 6, r: rx2 + 4 });
  for (const [x, y, dx] of [[8, 20, -1], [82, 20, 1]] as const) {
    pc.part(poly([[x, y], [x + 8, y], [x + 3 + dx * 3, y + 14], [x + 11 + dx * 3, y + 14], [x - 3 + dx * 6, y + 38], [x + dx * 3, y + 20], [x - 7, y + 20]]), ['#c89a10', '#ffe040', '#fffbc0', '#ffffff'], { cx: x, cy: y + 10, r: 24, lightX: 0, lightY: 0, noInnerLine: true });
  }
  // Base de polvo: remolino que se levanta.
  for (const [x, y, rx2, ry2] of [[22, 86, 13, 5], [74, 86, 13, 5], [48, 89, 22, 5], [14, 80, 7, 4], [82, 81, 7, 4], [34, 82, 10, 5], [62, 82, 10, 5]] as const) pc.part(ellipse(x, y, rx2, ry2), DUST, { cx: x - 4, cy: y - 4, r: rx2 });
  pc.line([[10, 82], [24, 85], [38, 82]], '#fbf2d4', 1);
  pc.line([[58, 84], [72, 80], [86, 82]], '#fbf2d4', 1);
  glint(pc, 92, 4, 5, '#fff6c0');
  glint(pc, 6, 44, 5, '#ffffff');
  glint(pc, 60, 46, 4);
  glint(pc, 34, 58, 3);
}

// ── Banco de Peces ──────────────────────────────────────────────────────────────────────────────────────
const FISH_RAMPS: Ramp[] = [
  ['#0e3f8a', '#1f7fe0', '#52c0ff', '#d8f6ff'],
  ['#0a5a5a', '#18a8a0', '#5ae8d0', '#d8fff4'],
  ['#7a2a8a', '#c04ad8', '#f08aff', '#ffe8ff'],
  ['#8a4a0c', '#e8901a', '#ffd04a', '#fff6c0'],
  ['#8a1a3a', '#e03a68', '#ff8aa8', '#ffe0ea'],
];
/** Pez de perfil que mira a la dirección `a` (rad), de tamaño `k`. */
function fish(pc: PixelCanvas, x: number, y: number, a: number, k: number, ramp: Ramp) {
  const tail = [at(x, y, a, -7 * k, 0), at(x, y, a, -14 * k, -5.5 * k), at(x, y, a, -12 * k, 0), at(x, y, a, -14 * k, 5.5 * k)];
  pc.part(poly(tail), ramp, { cx: x, cy: y, r: 12 * k });
  pc.part(poly([at(x, y, a, -2 * k, -4 * k), at(x, y, a, -5 * k, -9 * k), at(x, y, a, 3 * k, -4.4 * k)]), ramp, { cx: x, cy: y - 3 * k, r: 8 * k });
  pc.part(ellipse(x, y, 9.5 * k, 5.4 * k, a), ramp, { cx: x - 2 * k, cy: y - 3 * k, r: 10 * k });
  const [ex, ey] = at(x, y, a, 5 * k, -1.2 * k);
  pc.dot(ex - 0.7, ey - 0.7, '#0a1a2a', Math.max(1.4, 1.8 * k), Math.max(1.4, 1.8 * k));
  const [sx, sy] = at(x, y, a, -1 * k, -3 * k);
  pc.dot(sx, sy, '#ffffff', Math.max(1.5, 3 * k), Math.max(1, 1.2 * k));
}
function miracle(pc: PixelCanvas) {
  // Remolino de agua detrás.
  for (let k = 0; k < 2; k++) {
    const pts = sample(26, (u) => {
      const r = 8 + u * 36;
      const a = k * Math.PI + u * 4.6;
      return [48 + Math.cos(a) * r, 48 + Math.sin(a) * r * 0.85] as Pt;
    });
    pc.part(ribbon(pts, (u) => 0.8 + Math.sin(u * Math.PI) * 3.2), ['#0e3f8a', '#1f7fe0', '#52c0ff'], { cx: 40, cy: 40, r: 60, lightX: 0, lightY: 0, noInnerLine: true });
  }
  // Peces brillantes girando en círculo, cada uno con su color.
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n - 1.2;
    const r = i % 2 ? 24 : 34;
    const [x, y] = [48 + Math.cos(a) * r, 48 + Math.sin(a) * r * 0.85];
    fish(pc, x, y, a + Math.PI / 2 + 0.3, i % 2 ? 0.8 : 0.95, FISH_RAMPS[i % 5]);
  }
  orb(pc, 48, 48, 6, ['#52c0ff', '#d8f6ff', '#ffffff']);
  glint(pc, 48, 48, 12, '#ffffff');
  for (const [x, y, r] of [[12, 14, 3], [86, 18, 4], [10, 84, 4], [84, 86, 3], [90, 52, 2.4]] as const) pc.part(disc(x, y, r), ['#3a8ad8', '#a8e4ff', '#ffffff'], { cx: x - 1, cy: y - 1, r });
  glint(pc, 24, 8, 5, '#d8f6ff');
  glint(pc, 76, 88, 5, '#fff6c0');
}

// ── Fin de los Tiempos ──────────────────────────────────────────────────────────────────────────────────
function eternal(pc: PixelCanvas) {
  // Esquirlas de hielo del tiempo detenido.
  for (const [x, y, a] of [[8, 14, -0.8], [88, 12, 0.8], [6, 80, 2.2], [90, 82, -2.2]] as const)
    pc.part(poly([at(x, y, a, 0, -10), at(x, y, a, 3.6, 0), at(x, y, a, 0, 5), at(x, y, a, -3.6, 0)]), GEM, { cx: x - 1, cy: y - 3, r: 10 });
  // Engranaje dorado.
  pc.part(star(48, 50, 44, 38, 24, 0), GOLD, { cx: 40, cy: 40, r: 50 });
  pc.part(disc(48, 50, 36), GOLD, { cx: 40, cy: 40, r: 46 });
  pc.part(disc(48, 50, 31), FACE, { cx: 40, cy: 42, r: 40, lightY: -0.7 });
  // Marcas de las horas.
  for (let h = 0; h < 12; h++) {
    const a = (h * TAU) / 12 - Math.PI / 2;
    const big = h % 3 === 0;
    pc.part(disc(48 + Math.cos(a) * 26, 50 + Math.sin(a) * 26, big ? 2.6 : 1.6), ['#2a3a58'], { cx: 48, cy: 50, r: 3, flat: true, noInnerLine: true });
  }
  // Manecillas y centro.
  pc.part(ribbon([[48, 50], [48, 28]], () => 2.2), ['#14203a', '#34486e'], { cx: 46, cy: 40, r: 12, noInnerLine: true });
  pc.part(ribbon([[48, 50], [64, 58]], () => 2.2), ['#14203a', '#34486e'], { cx: 54, cy: 52, r: 12, noInnerLine: true });
  pc.part(ribbon([[48, 50], [30, 66]], (u) => 1 - u * 0.4), ['#c02a3a', '#ff7a8a'], { cx: 40, cy: 58, r: 14, noInnerLine: true });
  orb(pc, 48, 50, 4.6, GOLD);
  // Reflejo de cristal y destellos.
  pc.line([[26, 36], [32, 28], [42, 22]], '#ffffff', 0.9);
  glint(pc, 20, 24, 6, '#bff0ff');
  glint(pc, 80, 74, 6, '#bff0ff');
  glint(pc, 82, 20, 4, '#fff0a0');
}

// ── Manto Escarlata ─────────────────────────────────────────────────────────────────────────────────────
function thornmail(pc: PixelCanvas) {
  // Capa con el bajo en picos.
  pc.part(poly([[28, 14], [68, 14], [84, 28], [90, 84], [76, 76], [64, 88], [52, 78], [40, 88], [28, 76], [14, 84], [8, 28]]), CLOAK, { cx: 34, cy: 28, r: 62 });
  pc.part(ellipse(48, 22, 14, 7), ['#1c0408', '#4a0e18'], { cx: 48, cy: 22, r: 14, lightY: 0.5 });
  // Pliegues.
  pc.line([[28, 34], [24, 60], [20, 78]], '#3a0a16');
  pc.line([[48, 40], [48, 66], [46, 80]], '#3a0a16');
  pc.line([[68, 34], [72, 60], [76, 76]], '#3a0a16');
  pc.line([[30, 36], [27, 58]], '#ff9a9a', 0.7);
  // Espinas de acero en los hombros.
  for (const [x, y, a] of [[10, 28, -2.4], [20, 18, -2], [86, 28, -0.75], [76, 18, -1.1]] as const) pc.part(poly([at(x, y, a, 0, -3.4), at(x, y, a, 14, 0), at(x, y, a, 0, 3.4)]), STEEL, { cx: x, cy: y - 2, r: 8 });
  // Broche y cuatro cargas.
  orb(pc, 48, 30, 5.6, GOLD);
  orb(pc, 48, 30, 2.6, ['#a01828', '#ff6a7a']);
  for (const [x, y] of [[30, 54], [66, 54], [38, 70], [58, 70]] as const) {
    pc.part(star(x, y, 7, 4, 6, 0), GOLD, { cx: x - 1, cy: y - 1, r: 7 });
    pc.part(disc(x, y, 3), ['#a01828', '#ff4a5a', '#ffc0c0'], { cx: x, cy: y, r: 3, noInnerLine: true });
  }
  glint(pc, 18, 50, 4, '#ffc0c0');
  glint(pc, 80, 50, 4, '#ffc0c0');
  glint(pc, 48, 8, 5, '#fff0a0');
}

// ── Danza del Vendaval ──────────────────────────────────────────────────────────────────────────────────
function galedance(pc: PixelCanvas) {
  // Tres brazos de ciclón carmesí que giran.
  for (let k = 0; k < 3; k++) {
    const pts = sample(28, (u) => {
      const r = 6 + u * 40;
      const a = (k * TAU) / 3 + u * 3.4 - 0.6;
      return [48 + Math.cos(a) * r, 50 + Math.sin(a) * r] as Pt;
    });
    pc.part(ribbon(pts, (u) => 1.6 + Math.sin(u * Math.PI * 0.9) * 7), CRIM, { cx: 36, cy: 36, r: 54, lightX: -0.6, lightY: -0.6, noInnerLine: true });
    pc.line(pts.slice(4, 24).map(([x, y]): Pt => [x - 0.8, y - 1.2]), '#ffb0b8', 0.9);
  }
  // Ojo luminoso del ciclón.
  orb(pc, 48, 50, 7, ['#8a1226', '#ff6a7a', '#ffe0e4', '#ffffff']);
  // Tajos blancos y carmesí delante.
  const slash = (a: Pt, b: Pt, c: Pt, w: number) => pc.part(ribbon(sample(14, bez(a, a, c, b)), (u) => w * Math.sin(u * Math.PI)), ['#ffd0d6', '#ffffff'], { cx: 48, cy: 50, r: 30, noInnerLine: true });
  slash([6, 74], [44, 54], [18, 56], 3);
  slash([92, 24], [58, 44], [82, 38], 3);
  // Pétalos de sangre y destellos.
  for (const [x, y, r] of [[14, 20, 2.4], [82, 80, 2.2], [88, 52, 1.8], [10, 50, 1.8], [60, 8, 2]] as const) pc.part(ellipse(x, y, r * 0.8, r * 1.3, 0.6), CRIM, { cx: x, cy: y, r: 3 });
  glint(pc, 24, 86, 5, '#ffd0d6');
  glint(pc, 76, 12, 5, '#ffd0d6');
}

// ── Ojo del Huracán ─────────────────────────────────────────────────────────────────────────────────────
function sole(pc: PixelCanvas) {
  // Cuatro brazos de nube en espiral.
  for (let k = 0; k < 4; k++) {
    const pts = sample(26, (u) => {
      const r = 11 + u * 30;
      const a = (k * TAU) / 4 + u * 2.7;
      return [48 + Math.cos(a) * r, 48 + Math.sin(a) * r] as Pt;
    });
    pc.part(ribbon(pts, (u) => 3 + Math.sin(u * Math.PI * 0.85) * 7), CLOUD, { cx: 34, cy: 34, r: 56, lightX: -0.6, lightY: -0.6, noInnerLine: true });
    pc.line(pts.slice(3, 22).map(([x, y]): Pt => [x - 1, y - 1]), '#ffffff', 0.9);
  }
  // Pared del ojo y centro sereno y luminoso.
  pc.part(disc(48, 48, 14), ['#0e4a5a', '#2a8a96', '#58c0c0'], { cx: 44, cy: 44, r: 14 });
  pc.part(disc(48, 48, 9), ['#ffe27a', '#fff6c0', '#ffffff'], { cx: 46, cy: 46, r: 9, noInnerLine: true });
  glint(pc, 48, 48, 12, '#ffffff');
  // Anillo protector y destellos.
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16;
    pc.dot(48 + Math.cos(a) * 45, 48 + Math.sin(a) * 45, '#c8fff8', 1.6, 1.6);
  }
  glint(pc, 12, 12, 5);
  glint(pc, 84, 84, 5);
}

// ── Círculo Infernal ────────────────────────────────────────────────────────────────────────────────────
function muspell(pc: PixelCanvas) {
  // Anillo de llamas.
  for (let k = 0; k < 12; k++) {
    const a = (k * TAU) / 12;
    tongue(pc, 48 + Math.cos(a) * 28, 50 + Math.sin(a) * 28, a + 0.25, 18, 6.4, 0.2, FLAME, [48 + Math.cos(a) * 38, 50 + Math.sin(a) * 38]);
  }
  // Círculo ritual con pentagrama.
  pc.part(disc(48, 50, 30), ['#1a0604', '#3a0e08', '#6a1c0c'], { cx: 42, cy: 42, r: 32 });
  pc.part(ringPath(48, 50, 28, 28, 0, 1.6), MAGMA, { cx: 40, cy: 42, r: 30, noInnerLine: true });
  const pent: Pt[] = Array.from({ length: 5 }, (_, i) => [48 + Math.cos((i * 2 * TAU) / 5 - Math.PI / 2) * 22, 50 + Math.sin((i * 2 * TAU) / 5 - Math.PI / 2) * 22] as Pt);
  pc.line([...pent, pent[0]], '#ff9a2a');
  pc.line([...pent, pent[0]].map(([x, y]): Pt => [x - 0.4, y - 0.4]), '#ffe27a', 0.9);
  orb(pc, 48, 50, 6, MAGMA);
  glint(pc, 48, 50, 10, '#fff0a0');
  glint(pc, 10, 12, 4, '#ffd05a');
  glint(pc, 88, 90, 4, '#ffd05a');
  for (const [x, y] of [[88, 12], [8, 86], [48, 2]] as const) pc.dot(x, y, '#ffd05a', 2, 2);
}

// ── Tempestad Láser ─────────────────────────────────────────────────────────────────────────────────────
function photonstorm(pc: PixelCanvas) {
  const colors: Ramp[] = [['#8a1428', '#ff3a4a', '#ffa0a8'], ['#8a4a0c', '#ff8a1c', '#ffd08a'], ['#8a7a0c', '#ffe02a', '#fff6a8'], ['#0c6a2a', '#2ae05a', '#a8ffc0'], ['#0c5a8a', '#2ab8ff', '#a8e4ff'], ['#4a1a8a', '#9a4aff', '#d8b8ff']];
  // Seis haces que cruzan el centro.
  colors.forEach((ramp, k) => {
    const a = (k * TAU) / 6 - Math.PI / 2;
    const tip: Pt = [48 + Math.cos(a) * 46, 50 + Math.sin(a) * 46];
    pc.part(ribbon([[48, 50], tip], (u) => 6 * (1 - u * 0.85)), ramp, { cx: 48 + Math.cos(a) * 24, cy: 50 + Math.sin(a) * 24, r: 70, lightX: 0, lightY: 0, noInnerLine: true });
    pc.line([[48, 50], tip], '#ffffff', 0.9);
  });
  // Estallido central blanco.
  pc.part(star(48, 50, 16, 8, 12, 0), ['#c8c8ff', '#ffffff'], { cx: 48, cy: 50, r: 16, noInnerLine: true });
  orb(pc, 48, 50, 8, ['#e8e8ff', '#ffffff']);
  glint(pc, 48, 50, 17);
  // Estrellas extra.
  glint(pc, 12, 18, 6, '#ffa0a8');
  glint(pc, 86, 24, 5, '#a8e4ff');
  glint(pc, 14, 80, 5, '#a8ffc0');
  glint(pc, 84, 82, 6, '#ffe02a');
}

// ── Legión de Ánimas ────────────────────────────────────────────────────────────────────────────────────
function ghost(pc: PixelCanvas, x: number, y: number, s: number, tilt: number) {
  // Cuerpo: cabeza redonda y cola ondulada que acaba en jirones.
  const tail = sample(14, (u) => [x + Math.sin(u * 4 + tilt) * 3 * s + tilt * u * 9 * s, y + 6 * s + u * 24 * s] as Pt);
  pc.part(ribbon(tail, (u) => (14 * s) * (1 - u * 0.9) * (1 + Math.sin(u * 9) * 0.12)), GHOST, { cx: x - 4 * s, cy: y - 4 * s, r: 24 * s, lightY: -0.7 });
  pc.part(ellipse(x, y, 14 * s, 13 * s), GHOST, { cx: x - 4 * s, cy: y - 5 * s, r: 18 * s });
  // Ojos y boca: huecos brillantes.
  for (const dx of [-5.2, 5.2]) {
    pc.part(ellipse(x + dx * s, y + 0.5 * s, 3 * s, 4 * s), ['#1a0a3a'], { cx: x, cy: y, r: 4 * s, flat: true, noInnerLine: true });
    pc.dot(x + dx * s - 0.5 * s, y - 1.5 * s, '#d8f0ff', Math.max(1, 1.4 * s), Math.max(1, 1.6 * s));
  }
  pc.part(ellipse(x, y + 8 * s, 2.4 * s, 3 * s), ['#1a0a3a'], { cx: x, cy: y, r: 3 * s, flat: true, noInnerLine: true });
}
function legion(pc: PixelCanvas) {
  ghost(pc, 22, 52, 0.68, -0.6);
  ghost(pc, 76, 52, 0.68, 0.6);
  ghost(pc, 48, 34, 1.05, 0.1);
  // Corona de luz y llamitas azules.
  for (const [x, y] of [[48, 10], [34, 14], [62, 14]] as const) pc.part(ellipse(x, y, 2.4, 3.6), ['#3a6ad8', '#7ab0ff', '#e0f0ff'], { cx: x, cy: y, r: 4, noInnerLine: true });
  glint(pc, 10, 22, 5, '#d8f0ff');
  glint(pc, 88, 24, 5, '#d8f0ff');
  glint(pc, 48, 84, 4, '#c9a0ff');
  for (const [x, y] of [[8, 88], [88, 86], [30, 90], [68, 90]] as const) pc.dot(x, y, '#c9a0ff', 2, 2);
}

// ── Tormenta de Hojas ───────────────────────────────────────────────────────────────────────────────────
function gunastrophe(pc: PixelCanvas) {
  const leaf = (x: number, y: number, rot: number, s: number, ramp: Ramp) => {
    pc.part(poly([at(x, y, rot, -s, 0), at(x, y, rot, -s * 0.3, -s * 0.62), at(x, y, rot, s * 0.5, -s * 0.5), at(x, y, rot, s, 0), at(x, y, rot, s * 0.5, s * 0.5), at(x, y, rot, -s * 0.3, s * 0.62)]), ramp, { cx: x - s * 0.3, cy: y - s * 0.4, r: s * 1.4 });
    pc.line([at(x, y, rot, -s * 1.15, 0), at(x, y, rot, s * 0.9, 0)], '#e8ffb0', 1);
  };
  // Estelas de viento.
  for (let k = 0; k < 3; k++) {
    const pts = sample(20, (u) => [48 + Math.cos(u * 4.2 + k * 2.1) * (8 + u * 36), 50 + Math.sin(u * 4.2 + k * 2.1) * (8 + u * 36)] as Pt);
    pc.line(pts, '#cdeeff', 0.7);
  }
  // Diez hojas en espiral que se abren.
  const L: [number, number, number, number, Ramp][] = [
    [48, 50, 0.4, 8, LEAF], [70, 34, -0.6, 8, LEAF], [26, 30, 0.9, 8, AUTUMN], [78, 68, 0.3, 8.5, AUTUMN], [24, 70, -0.9, 8.5, LEAF],
    [52, 16, 1.4, 7, LEAF], [50, 84, -1.3, 7, AUTUMN], [10, 50, 0.1, 6.5, AUTUMN], [88, 48, 2.9, 6.5, LEAF], [38, 56, -2.2, 5.5, LEAF],
  ];
  for (const [x, y, rot, s, ramp] of L) leaf(x, y, rot, s, ramp);
  glint(pc, 86, 14, 5, '#e8ffb0');
  glint(pc, 12, 86, 5, '#e8ffb0');
  glint(pc, 66, 52, 3);
}

// ── Juicio en Cadena ────────────────────────────────────────────────────────────────────────────────────
function judgement(pc: PixelCanvas) {
  // Eslabones de la cadena en diagonal: de frente y de canto.
  const link = (x: number, y: number, rot: number, edge: boolean) => {
    if (edge) pc.part(ellipse(x, y, 11, 4, rot), STEEL, { cx: x - 2, cy: y - 2, r: 12 });
    else pc.part(ringPath(x, y, 12, 7.4, rot, 3.8), STEEL, { cx: x - 3, cy: y - 3, r: 14 });
  };
  link(14, 78, -0.78, false);
  link(26, 66, -0.78, true);
  link(38, 54, -0.78, false);
  link(50, 42, -0.78, true);
  // Rayo que sale del último eslabón y se bifurca en dos ramas en zigzag.
  const bolt = (a: Pt, b: Pt, w: number, k: number) => {
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const len = Math.hypot(dx, dy);
    const [nx, ny] = [-dy / len, dx / len];
    const pts: Pt[] = sample(6, (u) => {
      const off = u > 0 && u < 1 ? (u * 6 % 2 < 1 ? 1 : -1) * 4.5 * k : 0;
      return [a[0] + dx * u + nx * off, a[1] + dy * u + ny * off];
    });
    pc.part(ribbon(pts, (u) => w * (1 - u * 0.7)), ['#a07810', '#ffd83a', '#fff6b0', '#ffffff'], { cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2, r: len * 0.7, lightX: 0, lightY: 0, noInnerLine: true });
  };
  bolt([54, 40], [86, 10], 6, 1);
  bolt([54, 40], [90, 56], 6, -1);
  bolt([54, 40], [64, 84], 5, 1);
  orb(pc, 54, 40, 6, ['#d8981c', '#ffe27a', '#ffffff']);
  glint(pc, 86, 10, 6, '#ffffff');
  glint(pc, 90, 56, 5, '#ffffff');
  glint(pc, 64, 84, 5, '#ffffff');
  glint(pc, 10, 40, 4, '#fff0a0');
  glint(pc, 86, 84, 4, '#fff0a0');
  for (const [x, y] of [[34, 36], [84, 22], [74, 80]] as const) pc.dot(x, y, '#fff0a0', 2, 2);
}

// ── Cataclismo Solar ────────────────────────────────────────────────────────────────────────────────────
function sunquake(pc: PixelCanvas) {
  // Columnas de luz en el borde de las ondas.
  for (const [x, top, w] of [[14, 24, 6], [82, 24, 6], [32, 14, 7], [64, 14, 7], [48, 6, 8]] as const) {
    pc.part(poly([[x - w, 70], [x - w * 0.5, top + 4], [x, top], [x + w * 0.5, top + 4], [x + w, 70]]), ['#d8781a', '#ffc93a', '#fff0a0', '#ffffff'], { cx: x - 2, cy: 44, r: 36, lightX: 0, lightY: 0, noInnerLine: true });
  }
  // Ondas de choque concéntricas sobre el suelo.
  pc.part(ellipse(48, 74, 44, 14), ['#4a2a18', '#7a4a2a', '#b07a48'], { cx: 40, cy: 68, r: 46 });
  pc.part(ringPath(48, 74, 44, 14, 0, 2.6), ['#d8781a', '#ffc93a', '#fff0a0'], { cx: 40, cy: 66, r: 44, noInnerLine: true });
  pc.part(ringPath(48, 74, 30, 9.4, 0, 2.2), ['#d8781a', '#ffc93a', '#fff0a0'], { cx: 40, cy: 70, r: 30, noInnerLine: true });
  // Grietas de luz y sol.
  pc.line([[48, 74], [34, 80], [24, 78]], '#fff0a0');
  pc.line([[48, 74], [62, 80], [74, 82]], '#fff0a0');
  pc.line([[48, 74], [50, 84], [44, 90]], '#fff0a0');
  pc.part(star(48, 70, 12, 6, 12, 0), ['#d8781a', '#ffc93a', '#fff0a0', '#ffffff'], { cx: 46, cy: 68, r: 12, noInnerLine: true });
  orb(pc, 48, 70, 7, ['#ffc93a', '#fff0a0', '#ffffff']);
  glint(pc, 48, 30, 7);
  glint(pc, 24, 40, 5, '#fff0a0');
  glint(pc, 72, 42, 5, '#fff0a0');
  for (const [x, y] of [[6, 60], [90, 62], [40, 8], [58, 6]] as const) pc.dot(x, y, '#ffe08a', 2, 2);
}

// ── Horizonte de Sucesos ────────────────────────────────────────────────────────────────────────────────
function eventhorizon(pc: PixelCanvas) {
  // Espiral de materia que cae.
  for (let k = 0; k < 3; k++) {
    const pts = sample(22, (u) => {
      const r = 46 - u * 28;
      const a = (k * TAU) / 3 + u * 3.6;
      return [48 + Math.cos(a) * r, 48 + Math.sin(a) * r] as Pt;
    });
    pc.part(ribbon(pts, (u) => 0.6 + Math.sin(u * Math.PI) * 2.2), ['#7a1a5a', '#d83a8a', '#ff8ac0'], { cx: 48, cy: 48, r: 60, lightX: 0, lightY: 0, noInnerLine: true });
  }
  // Disco de acreción inclinado: entero detrás del agujero y su mitad delantera por encima.
  pc.part(ringPath(48, 50, 42, 13, -0.3, 7), ACCRETION, { cx: 40, cy: 44, r: 60, lightX: 0, lightY: 0, noInnerLine: true });
  pc.part(disc(48, 48, 16), ['#ffd8f0'], { cx: 48, cy: 48, r: 16, flat: true });
  pc.part(disc(48, 48, 14.4), ['#03020a', '#0a0620', '#1a1040'], { cx: 52, cy: 52, r: 14, lightX: 0.6, lightY: 0.6, noInnerLine: true });
  const front = sample(20, (u) => at(48, 50, -0.3, -Math.cos(u * Math.PI) * 39.5, Math.sin(u * Math.PI) * 10.5));
  pc.part(ribbon(front, (u) => 1.5 + Math.sin(u * Math.PI) * 2.6), ACCRETION, { cx: 48, cy: 56, r: 50, lightX: 0, lightY: -0.5, noInnerLine: true });
  // Gemas de experiencia estiradas hacia el centro.
  for (const [x, y, a] of [[10, 22, 0.7], [86, 74, 3.8], [84, 18, 2.4], [14, 80, -0.7]] as const) {
    pc.part(poly([at(x, y, a, -4, 0), at(x, y, a, 2, -3), at(x, y, a, 7, 0), at(x, y, a, 2, 3)]), GEM, { cx: x - 1, cy: y - 1, r: 6 });
    pc.line([at(x, y, a, -5, 0), at(x, y, a, -12, 0)], '#7aecee', 0.9);
  }
  glint(pc, 48, 48, 8, '#ffe0f0');
  glint(pc, 24, 56, 4, '#ffe0f0');
  glint(pc, 74, 38, 4, '#ffe0f0');
}

export const HI_EVOLUTIONS: HiSet = {
  w_galewhip: { draw: galewhip },
  w_constellation: { draw: constellation },
  w_hive: { draw: hive },
  w_press: { draw: press },
  w_jackpot: { draw: jackpot },
  w_eclipse: { draw: eclipse },
  w_volcano: { draw: volcano },
  w_pyre: { draw: pyre },
  w_plague: { draw: plague },
  w_bastion: { draw: bastion },
  w_tempest: { draw: tempest },
  w_cataract: { draw: cataract },
  w_eternal: { draw: eternal },
  w_thornmail: { draw: thornmail },
  w_galedance: { draw: galedance },
  w_sole: { draw: sole },
  w_muspell: { draw: muspell },
  w_photonstorm: { draw: photonstorm },
  w_legion: { draw: legion },
  w_gunastrophe: { draw: gunastrophe },
  w_judgement: { draw: judgement },
  w_sunquake: { draw: sunquake },
  w_eventhorizon: { draw: eventhorizon },
  w_miracle: { draw: miracle },
};
