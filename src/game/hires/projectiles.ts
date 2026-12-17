import { ellipse, tri, type PixelCanvas, type Ramp } from '../beast/pixel';
import type { HiArt, HiSet } from './types';

/**
 * Proyectiles (x_*) y partículas de mundo (wp_*) a 128 px. Los alargados se dibujan dentro de la banda central que
 * conserva la proporción del sprite antiguo, y miran a la DERECHA. Las partículas son claras: el render las tiñe.
 */

type Pt = readonly [number, number];
type Path = (c: CanvasRenderingContext2D) => void;

// Rampas (de oscuro a claro).
/** Latón / oro. */
const GOLD: Ramp = ['#7a4a0c', '#c98a1a', '#ffc93a', '#fff2a8'];
/** Llama: rojo → naranja → amarillo. */
const FIRE: Ramp = ['#7a1a10', '#d0451a', '#ff8a2a', '#ffd05a'];
/** Núcleo incandescente. */
const HOT: Ramp = ['#ff8a2a', '#ffc13a', '#fff0a0', '#ffffe8'];
/** Acero. */
const STEEL: Ramp = ['#38425a', '#66728e', '#b4c0d6', '#f4f8ff'];
/** Azul de agua / luz. */
const BLUE: Ramp = ['#1c3f8f', '#2f6fd6', '#6bc5ff', '#e8f8ff'];
/** Arcano violeta. */
const ARCANE: Ramp = ['#2e1a5e', '#6a44c9', '#b58cff', '#f1e6ff'];
/** Rosa intenso. */
const PINK: Ramp = ['#5a1038', '#b8307a', '#ff6ab0', '#ffd6ec'];
/** Cian. */
const CYAN: Ramp = ['#17606e', '#2fa8b0', '#7ee8e0', '#eaffff'];
/** Veneno verde. */
const POISON: Ramp = ['#173f26', '#2c9a56', '#5ee08a', '#d2ffb0'];
/** Peste: rojo carmesí. */
const RED: Ramp = ['#4a0e1c', '#9b2335', '#e5484d', '#ffb4a8'];
/** Madera. */
const WOOD: Ramp = ['#2e1a0c', '#5e3a1c', '#9a6434', '#d4a066'];
/** Ceniza y carbón. */
const ASH: Ramp = ['#1c1822', '#3a3444', '#6c6478', '#a49cb0'];
/** Marfil de los dados. */
const IVORY: Ramp = ['#9a94a8', '#cfc9d8', '#f4f0f8'];
const IVORY_D: Ramp = ['#6c667c', '#9a94a8', '#cfc9d8'];
/** Partículas: grises claros que el render tiñe. */
const SOFT: Ramp = ['#a8a4bc', '#d4d0e4', '#f2f0fa', '#ffffff'];

const TAU = Math.PI * 2;
const poly = (pts: readonly Pt[]): Path => (c) => {
  c.moveTo(...pts[0]);
  for (const p of pts.slice(1)) c.lineTo(...p);
  c.closePath();
};
/** Estrella de n puntas con radios alternos y un `wobble` irregular opcional. */
const star = (cx: number, cy: number, ro: number, ri: number, n: number, rot = 0, wobble = 0): Path => (c) => {
  for (let i = 0; i < n * 2; i++) {
    const r = (i % 2 ? ri : ro) * (1 + (wobble ? Math.sin(i * 2.7) * wobble : 0));
    const a = rot + (i * Math.PI) / n;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i) c.lineTo(x, y);
    else c.moveTo(x, y);
  }
  c.closePath();
};
/** Anillo (círculo con agujero). */
const ring = (cx: number, cy: number, ro: number, ri: number): Path => (c) => {
  c.ellipse(cx, cy, ro, ro, 0, 0, TAU);
  c.moveTo(cx + ri, cy);
  c.ellipse(cx, cy, ri, ri, 0, 0, -TAU, true);
};
/** Nube: unión de círculos [x, y, r]. */
const blob = (cs: readonly (readonly [number, number, number])[]): Path => (c) => {
  for (const [x, y, r] of cs) {
    c.moveTo(x + r, y);
    c.arc(x, y, r, 0, TAU);
  }
};
/** Lente entre dos puntas con panza `b` a cada lado. */
const lens = (x0: number, y0: number, x1: number, y1: number, b: number): Path => (c) => {
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  const d = Math.hypot(x1 - x0, y1 - y0) || 1;
  const nx = (-(y1 - y0) / d) * b;
  const ny = ((x1 - x0) / d) * b;
  c.moveTo(x0, y0);
  c.quadraticCurveTo(mx + nx, my + ny, x1, y1);
  c.quadraticCurveTo(mx - nx, my - ny, x0, y0);
  c.closePath();
};
/** Media luna que mira a la derecha: puntas atrás (x = 10) y vértice delantero en `tip`; `half` = semialtura. */
const crescent = (half: number, tip = 92, inner = 100): Path => (c) => {
  c.moveTo(8, 48 - half);
  c.quadraticCurveTo(tip - 6, 48 - half, tip, 48);
  c.quadraticCurveTo(tip - 6, 48 + half, 8, 48 + half);
  c.quadraticCurveTo(inner, 48, 8, 48 - half);
  c.closePath();
};

const solid = (pc: PixelCanvas, path: Path, ramp: Ramp, cx: number, cy: number, r: number) => pc.part(path, ramp, { cx, cy, r });
const flat = (pc: PixelCanvas, path: Path, hex: string) => pc.part(path, [hex], { cx: 48, cy: 48, r: 10, flat: true, noInnerLine: true });
const dots = (pc: PixelCanvas, hex: string, pts: readonly Pt[], s = 1.5) => pts.forEach(([x, y]) => pc.dot(x, y, hex, s, s));

/** Llama en lágrima: punta arriba, panza abajo. Se usa para bolas de fuego y lenguas. */
const flame = (cx: number, cy: number, w: number, h: number, lean = 0): Path => (c) => {
  c.moveTo(cx + lean, cy - h);
  c.bezierCurveTo(cx + w * 0.5, cy - h * 0.45, cx + w * 1.1, cy + h * 0.1, cx + w * 0.7, cy + h * 0.6);
  c.bezierCurveTo(cx + w * 0.4, cy + h * 1.0, cx - w * 0.4, cy + h * 1.0, cx - w * 0.7, cy + h * 0.6);
  c.bezierCurveTo(cx - w * 1.1, cy + h * 0.1, cx - w * 0.5, cy - h * 0.45, cx + lean, cy - h);
  c.closePath();
};

// ─── Proyectiles alargados ───────────────────────────────────────────────

const bullet = (pc: PixelCanvas) => {
  solid(pc, (c) => c.roundRect(6, 36, 40, 24, 4), ['#6a3e0c', '#a8701c', '#d9a53a'], 26, 48, 14);
  solid(pc, poly([[44, 36], [64, 35], [84, 42], [92, 48], [84, 54], [64, 61], [44, 60]]), GOLD, 66, 44, 20);
  pc.line([[50, 41], [76, 42]], '#fffbd0');
  pc.line([[10, 40], [40, 40]], '#f0cc70', 0.9);
  pc.dot(44, 38, '#6a3e0c', 2, 20);
};

const slug = (pc: PixelCanvas) => {
  solid(pc, tri(4, 48, 38, 28, 38, 68), FIRE, 26, 44, 20);
  solid(pc, ellipse(56, 48, 36, 25), HOT, 50, 40, 30);
  solid(pc, ellipse(62, 47, 20, 10), ['#fff0a0', '#ffffe8'], 58, 44, 12);
  dots(pc, '#ffffff', [[70, 42]], 3);
};

const needle = (body: Ramp, glow: string, wing: string) => (pc: PixelCanvas) => {
  solid(pc, poly([[94, 48], [58, 38], [26, 34], [8, 42], [8, 54], [26, 62], [58, 58]]), body, 56, 42, 34);
  flat(pc, poly([[8, 42], [22, 44], [22, 52], [8, 54]]), wing);
  pc.line([[26, 46], [84, 47]], glow);
  dots(pc, '#ffffff', [[84, 45]], 2);
};

const thorn = (pc: PixelCanvas) => {
  solid(pc, poly([[94, 48], [66, 36], [34, 30], [6, 36], [18, 48], [6, 60], [34, 66], [66, 60]]), ['#3a0f2a', '#8a2a5a', '#ff4f9a', '#ffd0e8'], 56, 40, 36);
  pc.line([[24, 44], [86, 47]], '#ffffff');
  pc.line([[40, 38], [70, 42]], '#ffb6da');
  dots(pc, '#3a0f2a', [[20, 47], [30, 52]], 3);
};

const arrow = (pc: PixelCanvas) => {
  solid(pc, (c) => c.roundRect(12, 44, 58, 8, 2), WOOD, 40, 44, 14);
  solid(pc, poly([[94, 48], [66, 30], [58, 48], [66, 66]]), STEEL, 70, 38, 22);
  pc.line([[64, 40], [88, 47]], '#ffffff');
  solid(pc, poly([[4, 28], [26, 28], [38, 48], [26, 68], [4, 68], [14, 48]]), RED, 18, 40, 28);
  flat(pc, poly([[12, 38], [24, 38], [30, 48], [24, 58], [12, 58], [18, 48]]), '#ffe0d8');
  pc.line([[6, 32], [24, 32]], '#ffb4a8');
};

/** Tajo en media luna. `core` y `edge` son los colores del filo; `layers` suma medias lunas interiores. */
const slash = (ramp: Ramp, core: string, edge: string, layers = 1) => (pc: PixelCanvas) => {
  solid(pc, crescent(11, 92, 104), ramp, 56, 42, 22);
  for (let i = 1; i <= layers; i++) flat(pc, crescent(11 - i * 3, 92 - i * 6, 104 - i * 5), i === layers ? core : edge);
};

const spark = (pc: PixelCanvas) => {
  solid(pc, star(48, 48, 44, 15, 8, 0.2, 0.18), GOLD, 42, 42, 40);
  solid(pc, ellipse(48, 48, 15, 15), HOT, 44, 44, 14);
  dots(pc, '#fff7c0', [[46, 38], [76, 18], [18, 72], [80, 74], [14, 24]], 2.5);
  dots(pc, '#ff9f3a', [[8, 52], [86, 40]], 2.5);
};

const orb = (pc: PixelCanvas) => {
  solid(pc, ellipse(48, 48, 38, 38), ARCANE, 38, 36, 40);
  pc.line([[24, 54], [34, 66], [52, 72], [68, 62]], '#4a2e94');
  pc.line([[28, 36], [40, 24], [58, 24]], '#f1e6ff');
  solid(pc, ellipse(36, 34, 10, 7, -0.6), ['#d6c0ff', '#ffffff'], 36, 34, 8);
  dots(pc, '#ffffff', [[60, 56], [66, 40]], 3);
  dots(pc, '#e0d0ff', [[10, 20], [84, 74], [80, 14]], 2.5);
};

const eclipse = (pc: PixelCanvas) => {
  solid(pc, star(48, 48, 46, 30, 14, 0.1), PINK, 40, 40, 44);
  flat(pc, ring(48, 48, 33, 27), '#ffe8f6');
  solid(pc, ellipse(48, 48, 28, 28), ['#07050e', '#1c1236', '#3a2468'], 40, 40, 30);
  solid(pc, ellipse(40, 38, 13, 9, -0.6), ['#2c1c50', '#4c3484'], 40, 38, 10);
  dots(pc, '#ffffff', [[60, 62], [30, 60]], 2);
};

const constellation = (pc: PixelCanvas) => {
  const pts: Pt[] = [[48, 6], [86, 40], [70, 86], [26, 86], [10, 40]];
  const edge: Pt[] = [...pts, pts[0]];
  pc.line(edge, '#7ee8e0');
  pc.line([pts[0], [48, 48], pts[2]], '#5ac4cc');
  pc.line([pts[1], [48, 48], pts[3]], '#5ac4cc');
  solid(pc, star(48, 48, 28, 8, 4, Math.PI / 4), CYAN, 42, 42, 28);
  solid(pc, ellipse(48, 48, 10, 10), ['#eaffff', '#ffffff'], 46, 46, 8);
  for (const [x, y] of pts) solid(pc, ellipse(x, y, 7, 7), ['#7ee8e0', '#eaffff', '#ffffff'], x, y, 7);
  dots(pc, '#b58cff', [[26, 20], [72, 64]], 3);
};

const mana = (pc: PixelCanvas) => {
  solid(pc, ellipse(48, 48, 40, 40), ['#2a1a6a', '#5a44c9', '#7ee8e0', '#eaffff'], 40, 38, 42);
  solid(pc, ellipse(48, 48, 22, 22), ['#7ee8e0', '#eaffff', '#ffffff'], 42, 42, 20);
  flat(pc, ring(48, 48, 12, 6), '#b58cff');
  dots(pc, '#ffffff', [[36, 32]], 4);
};

const cataract = (pc: PixelCanvas) => {
  solid(pc, star(48, 48, 46, 31, 10, -0.3), FIRE, 40, 40, 46);
  solid(pc, ellipse(48, 48, 28, 28), HOT, 40, 38, 28);
  solid(pc, ellipse(48, 48, 14, 14), ['#fff6c0', '#ffffff'], 44, 44, 12);
  dots(pc, '#ffffff', [[32, 32], [64, 58]], 3);
};

const flare = (pc: PixelCanvas) => {
  solid(pc, flame(48, 50, 36, 42, 4), FIRE, 40, 40, 44);
  solid(pc, flame(48, 58, 24, 28, 2), HOT, 42, 52, 28);
  solid(pc, ellipse(48, 62, 10, 10), ['#fff6c0', '#ffffff'], 46, 60, 10);
};

const ashflame = (pc: PixelCanvas) => {
  solid(pc, flame(48, 50, 38, 44, 5), ['#240812', '#7a1a24', '#d0451a', '#ff8a2a'], 40, 40, 46);
  solid(pc, flame(48, 58, 22, 26, 2), ['#ff8a2a', '#ffc13a', '#fff0a0'], 42, 52, 26);
  dots(pc, '#6c6478', [[16, 28], [80, 22], [74, 78], [12, 66]], 3);
  dots(pc, '#a49cb0', [[22, 14], [86, 40]], 2);
};

const victory = (pc: PixelCanvas) => {
  solid(pc, ring(48, 48, 42, 26), BLUE, 36, 34, 48);
  flat(pc, (c) => c.arc(48, 48, 40, Math.PI * 0.95, Math.PI * 1.55), '#ffffff');
  flat(pc, ring(48, 48, 44, 42), '#e8f8ff');
  dots(pc, '#ffffff', [[12, 20], [80, 14], [82, 76]], 3);
};

const finisher = (pc: PixelCanvas) => {
  solid(pc, poly([[48, 2], [68, 42], [48, 94], [28, 42]]), BLUE, 40, 36, 44);
  solid(pc, poly([[48, 12], [59, 44], [48, 82], [37, 44]]), ['#bfe9ff', '#ffffff'], 44, 40, 30);
  pc.line([[48, 6], [48, 90]], '#ffffff');
};

// ─── Dados ──────────────────────────────────────────────────────────────

/** Puntos de cada cara de un dado en coordenadas de cara (−1…1). */
const PIPS: Pt[][] = [
  [[0, 0]],
  [[-0.5, -0.5], [0.5, 0.5]],
  [[-0.5, -0.5], [0, 0], [0.5, 0.5]],
  [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]],
  [[-0.5, -0.5], [0.5, -0.5], [0, 0], [-0.5, 0.5], [0.5, 0.5]],
  [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0], [0.5, 0], [-0.5, 0.5], [0.5, 0.5]],
];

/** Cubo con pips dibujado en 3D girado `yaw`, `pitch` y `roll` (radianes). `s` = semilado en unidades de diseño. */
const dieCube = (yaw: number, pitch: number, roll: number, s: number, ink: string, body: Ramp = IVORY, shade: Ramp = IVORY_D) => (pc: PixelCanvas) => {
  type V = readonly [number, number, number];
  const rot = (v: V): V => {
    const [x, y, z] = v;
    const x1 = x * Math.cos(yaw) + z * Math.sin(yaw);
    const z1 = -x * Math.sin(yaw) + z * Math.cos(yaw);
    const y2 = y * Math.cos(pitch) - z1 * Math.sin(pitch);
    const z2 = y * Math.sin(pitch) + z1 * Math.cos(pitch);
    return [x1 * Math.cos(roll) - y2 * Math.sin(roll), x1 * Math.sin(roll) + y2 * Math.cos(roll), z2];
  };
  const proj = (v: V): Pt => {
    const r = rot(v);
    return [48 + r[0] * s, 48 + r[1] * s];
  };
  // Cada cara: normal, ejes u/v y número de pips.
  const faces: { n: V; u: V; v: V; k: number }[] = [
    { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], k: 0 },
    { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0], k: 5 },
    { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0], k: 1 },
    { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], k: 4 },
    { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], k: 2 },
    { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1], k: 3 },
  ];
  const vis = faces
    .map((f) => ({ f, depth: rot(f.n)[2], light: -rot(f.n)[1] * 0.7 - rot(f.n)[0] * 0.4 + rot(f.n)[2] * 0.3 }))
    .filter((e) => e.depth > 0.02)
    .sort((a, b) => a.depth - b.depth);
  for (const { f, light } of vis) {
    const at = (a: number, b: number): Pt => proj([f.n[0] + f.u[0] * a + f.v[0] * b, f.n[1] + f.u[1] * a + f.v[1] * b, f.n[2] + f.u[2] * a + f.v[2] * b]);
    const corners = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
    const cx = corners.reduce((t, p) => t + p[0], 0) / 4;
    const cy = corners.reduce((t, p) => t + p[1], 0) / 4;
    solid(pc, poly(corners), light > 0.15 ? body : shade, cx - 4, cy - 4, s * 0.9);
    for (const [a, b] of PIPS[f.k]) {
      const ring: Pt[] = Array.from({ length: 10 }, (_, i) => at(a * 1.1 + Math.cos((i / 10) * TAU) * 0.2, b * 1.1 + Math.sin((i / 10) * TAU) * 0.2));
      flat(pc, poly(ring), ink);
    }
  }
};

/** Cara frontal de un dado con n pips (resultado al caer). */
const dieFace = (n: number) => (pc: PixelCanvas) => {
  solid(pc, (c) => c.roundRect(10, 10, 76, 76, 14), IVORY, 34, 30, 60);
  for (const [a, b] of PIPS[n - 1]) solid(pc, ellipse(48 + a * 44 * 0.62, 48 + b * 44 * 0.62, 8, 8), ['#7a1a24', '#d0302f', '#ff6a5a'], 46 + a * 27, 46 + b * 27, 8);
};

const goldDie = (pc: PixelCanvas) => {
  solid(pc, (c) => c.roundRect(8, 8, 80, 80, 14), GOLD, 30, 28, 70);
  flat(pc, (c) => c.roundRect(14, 14, 68, 6, 3), '#fff7c0');
  for (const [x, y] of [[28, 28], [48, 48], [68, 68]] as const) solid(pc, ellipse(x, y, 9, 9), ['#4a2a06', '#8a5a10'], x, y, 9);
};

// ─── Criaturas y objetos lanzados ───────────────────────────────────────

interface FishLook {
  back: Ramp;
  belly: Ramp;
  fin: Ramp;
  stripe: string;
}
const fish = (look: FishLook, grand = false) => (pc: PixelCanvas) => {
  const k = grand ? 1 : 0.85;
  const yb = 48;
  // Aleta caudal y dorsal
  solid(pc, poly([[4, yb - 30 * k], [30, yb - 4], [30, yb + 4], [4, yb + 30 * k], [14, yb]]), look.fin, 14, yb - 10, 30);
  solid(pc, poly([[42, yb - 14 * k], [56, yb - 34 * k], [74, yb - 12 * k]]), look.fin, 54, yb - 26, 20);
  if (grand) solid(pc, poly([[40, yb + 14], [50, yb + 30], [64, yb + 14]]), look.fin, 50, yb + 22, 14);
  // Cuerpo
  solid(pc, ellipse(58, yb, 36, 19 * k), look.back, 46, yb - 16, 44);
  solid(pc, ellipse(60, yb + 7 * k, 30, 9 * k), look.belly, 48, yb + 2, 30);
  pc.line([[40, yb - 12 * k], [58, yb - 15 * k], [78, yb - 9 * k]], look.stripe);
  if (grand) for (const [x, y] of [[44, 44], [52, 52], [60, 44], [68, 52], [36, 52]] as const) pc.dot(x, y, look.stripe, 2, 2);
  // Cabeza: ojo y boca
  solid(pc, ellipse(80, yb - 4 * k, 5, 5), ['#0b0a14', '#ffffff'], 80, yb - 6, 5);
  pc.dot(81, yb - 5 * k, '#0b0a14', 3, 3);
  pc.dot(78, yb + 6 * k, '#120a1c', 8, 1.5);
};

const tornado = (pc: PixelCanvas) => {
  const rings: [number, number, number][] = [[48, 14, 36], [48, 30, 30], [48, 46, 23], [48, 62, 17], [48, 76, 11], [48, 88, 6]];
  solid(pc, poly([[12, 14], [84, 14], [58, 66], [54, 90], [42, 90], [38, 66]]), ['#17606e', '#2fa8b0', '#7ee8e0'], 40, 30, 50);
  rings.forEach(([x, y, rx], i) => solid(pc, ellipse(x + (i % 2 ? 3 : -3), y, rx, 8 - i * 0.6), CYAN, x - rx * 0.4, y - 4, rx));
  rings.forEach(([x, y, rx], i) => pc.line([[x - rx * 0.9, y + 1], [x, y + 5], [x + rx * 0.9, y + 1]], i % 2 ? '#ffffff' : '#bfeeee'));
  dots(pc, '#ffffff', [[10, 12], [80, 26], [76, 52]], 2.5);
};

const ram = (pc: PixelCanvas) => {
  solid(pc, (c) => c.roundRect(6, 30, 56, 36, 6), WOOD, 24, 32, 36);
  for (const x of [20, 44]) solid(pc, (c) => c.roundRect(x, 26, 9, 44, 2), STEEL, x + 4, 40, 16);
  pc.line([[10, 38], [58, 38]], '#d4a066');
  solid(pc, poly([[58, 22], [78, 26], [94, 48], [78, 70], [58, 74]]), STEEL, 74, 38, 30);
  pc.line([[66, 32], [82, 42]], '#ffffff');
  dots(pc, '#5a6580', [[66, 48], [66, 60]], 3);
};

const press = (pc: PixelCanvas) => {
  solid(pc, ellipse(48, 48, 44, 32), STEEL, 36, 30, 46);
  flat(pc, ring(48, 48, 32, 25), '#38425a');
  solid(pc, ellipse(48, 48, 24, 17), ['#17606e', '#2fa8b0', '#7ee8e0'], 42, 42, 22);
  solid(pc, ellipse(48, 48, 9, 7), ['#eaffff', '#ffffff'], 46, 46, 8);
  for (const [x, y] of [[14, 40], [14, 56], [82, 40], [82, 56], [34, 22], [62, 22], [34, 74], [62, 74]] as const) pc.dot(x - 1, y - 1, '#e8f0ff', 3, 3);
};

const flametongue = (pc: PixelCanvas) => {
  solid(pc, flame(48, 52, 34, 42, 6), ['#5a0a10', '#c0301a', '#ff7a2a', '#ffd05a'], 40, 40, 46);
  solid(pc, flame(48, 60, 22, 30, 4), HOT, 42, 50, 28);
  solid(pc, flame(48, 68, 11, 16, 2), ['#fff6c0', '#ffffff'], 46, 62, 14);
  solid(pc, flame(18, 70, 8, 16, -2), FIRE, 16, 64, 12);
  solid(pc, flame(80, 66, 8, 14, 3), FIRE, 78, 60, 12);
};

const grain = (pc: PixelCanvas) => {
  solid(pc, ellipse(48, 48, 40, 28, -0.3), ASH, 36, 38, 40);
  flat(pc, ellipse(38, 40, 14, 7, -0.3), '#c0b8cc');
};

const magma = (pc: PixelCanvas) => {
  solid(pc, blob([[44, 50, 30], [66, 42, 22], [28, 38, 18]]), FIRE, 36, 34, 46);
  solid(pc, ellipse(46, 50, 20, 14), HOT, 40, 44, 20);
  flat(pc, ellipse(70, 60, 8, 5), '#7a1a10');
  dots(pc, '#ffffff', [[40, 38]], 4);
};

const bubble = (pc: PixelCanvas) => {
  solid(pc, ring(48, 48, 42, 33), ['#2f6fd6', '#6bc5ff', '#c6ecff'], 36, 34, 46);
  flat(pc, (c) => c.arc(48, 48, 28, Math.PI * 1.05, Math.PI * 1.45), '#ffffff');
  dots(pc, '#ffffff', [[66, 66]], 4);
};

const flask = (pc: PixelCanvas) => {
  solid(pc, (c) => c.roundRect(36, 10, 24, 12, 3), WOOD, 44, 12, 14);
  solid(pc, (c) => c.roundRect(38, 20, 20, 24, 3), ['#6aa0b8', '#bfe4f4', '#f0fbff'], 44, 28, 24);
  solid(pc, ellipse(48, 64, 32, 28), ['#6aa0b8', '#bfe4f4', '#f0fbff'], 38, 52, 40);
  solid(pc, (c) => c.ellipse(48, 68, 26, 22, 0, 0, Math.PI), POISON, 40, 62, 26);
  flat(pc, ellipse(48, 52, 22, 3), '#d2ffb0');
  dots(pc, '#ffffff', [[28, 56], [28, 64]], 3);
  dots(pc, '#d2ffb0', [[56, 66], [42, 74]], 3);
};

const cloudOf = (ramp: Ramp, spots: string, pits: string) => (pc: PixelCanvas) => {
  solid(pc, blob([[26, 58, 18], [46, 40, 24], [70, 52, 20], [50, 66, 22], [78, 68, 12], [20, 70, 12]]), ramp, 38, 34, 50);
  for (const [x, y, r] of [[44, 38, 8], [64, 56, 6], [30, 62, 5]] as const) flat(pc, ellipse(x, y, r, r), spots);
  dots(pc, pits, [[56, 70], [34, 50], [74, 40]], 3);
  dots(pc, '#ffffff', [[40, 26]], 3);
};

// ─── Partículas de mundo ────────────────────────────────────────────────

const ember = (pc: PixelCanvas) => {
  solid(pc, ellipse(48, 48, 24, 24), SOFT, 40, 40, 26);
};
const smoke = (pc: PixelCanvas) => {
  solid(pc, blob([[34, 52, 20], [56, 44, 22], [48, 62, 16]]), ['#8d89a6', '#bdb9d0', '#e8e6f4'], 40, 36, 34);
};
const wpBubble = (pc: PixelCanvas) => {
  solid(pc, ring(48, 48, 36, 28), ['#a8a4bc', '#d4d0e4', '#f2f0fa'], 38, 38, 38);
  dots(pc, '#ffffff', [[34, 30]], 6);
};
const glint = (pc: PixelCanvas) => {
  solid(pc, star(48, 48, 44, 8, 4, Math.PI / 4), SOFT, 44, 44, 40);
  solid(pc, ellipse(48, 48, 9, 9), ['#ffffff'], 48, 48, 8);
};
const wpSpark = (pc: PixelCanvas) => {
  solid(pc, poly([[56, 4], [26, 50], [46, 50], [32, 92], [70, 38], [50, 38]]), SOFT, 44, 40, 40);
};
const leaf = (pc: PixelCanvas) => {
  solid(pc, lens(8, 62, 90, 30, 16), SOFT, 44, 40, 44);
  pc.line([[14, 58], [82, 34]], '#9a96b0');
};
const petal = (pc: PixelCanvas) => {
  solid(pc, (c) => {
    c.moveTo(8, 56);
    c.bezierCurveTo(14, 20, 62, 14, 90, 44);
    c.bezierCurveTo(70, 84, 22, 84, 8, 56);
  }, SOFT, 40, 40, 44);
};
const firefly = (pc: PixelCanvas) => {
  solid(pc, ellipse(26, 40, 14, 9, -0.6), ['#bdb9d0', '#f2f0fa'], 26, 40, 12);
  solid(pc, ellipse(70, 40, 14, 9, 0.6), ['#bdb9d0', '#f2f0fa'], 70, 40, 12);
  solid(pc, ellipse(48, 54, 16, 16), SOFT, 42, 48, 18);
};
const streak = (pc: PixelCanvas) => {
  solid(pc, poly([[4, 48], [56, 43], [92, 48], [56, 53]]), ['#bdb9d0', '#f2f0fa', '#ffffff'], 70, 46, 30);
};
const feather = (pc: PixelCanvas) => {
  solid(pc, lens(6, 48, 92, 48, 18), SOFT, 44, 40, 46);
  pc.line([[6, 48], [92, 48]], '#8d89a6');
  for (const x of [28, 46, 64]) pc.line([[x, 48], [x + 12, 36]], '#bdb9d0');
};
const wisp = (pc: PixelCanvas) => {
  solid(pc, (c) => {
    c.moveTo(4, 56);
    c.bezierCurveTo(22, 70, 36, 30, 60, 38);
    c.bezierCurveTo(78, 42, 88, 52, 94, 48);
    c.bezierCurveTo(88, 76, 52, 84, 36, 64);
    c.bezierCurveTo(24, 58, 14, 62, 4, 56);
  }, SOFT, 50, 46, 44);
};

const art = (draw: (pc: PixelCanvas) => void): HiArt => ({ draw });

export const HI_PROJECTILES: HiSet = {
  x_bullet: art(bullet),
  x_slug: art(slug),
  x_stinger: art(needle(['#7a3a08', '#d98a1a', '#ffd23a'], '#fff7c0', '#2a1a10')),
  x_hivesting: art(needle(['#5a1042', '#c0307a', '#ff9ac8'], '#ffffff', '#ffd23a')),
  x_thorn: art(thorn),
  x_arrow: art(arrow),
  x_slash: art(slash(STEEL, '#ffffff', '#b4c0d6', 2)),
  x_vento: art(slash(CYAN, '#ffffff', '#bff6f2', 2)),
  x_galewhip: art(slash(RED, '#ffe0d8', '#ff8a7a', 2)),
  x_galedance: art(slash(['#5a0a1c', '#c0302f', '#ff7a3a', '#ffd05a'], '#ffffff', '#ffc13a', 3)),
  x_spark: art(spark),
  x_orb: art(orb),
  x_eclipse: art(eclipse),
  x_constellation: art(constellation),
  x_mana: art(mana),
  x_cataract: art(cataract),
  x_flare: art(flare),
  x_ashflame: art(ashflame),
  x_victory: art(victory),
  x_finisher: art(finisher),
  x_die: art(dieCube(0.7, 0.62, 0.05, 27, '#1c1230')),
  x_die2: art(dieCube(2.2, 0.8, 0.5, 27, '#1c1230')),
  x_die3: art(dieCube(3.9, 0.45, -0.5, 27, '#1c1230')),
  x_dieface1: art(dieFace(1)),
  x_dieface2: art(dieFace(2)),
  x_dieface3: art(dieFace(3)),
  x_dieface4: art(dieFace(4)),
  x_dieface5: art(dieFace(5)),
  x_dieface6: art(dieFace(6)),
  x_golddie: art(goldDie),
  x_tuna: art(fish({ back: ['#12306a', '#2f6fd6', '#4f94ee'], belly: ['#8ad0ff', '#e8f8ff'], fin: ['#12306a', '#2f6fd6'], stripe: '#9ad8ff' })),
  x_goldtuna: art(fish({ back: ['#8a1c2c', '#d03a3a', '#f0a23a'], belly: ['#ffd23a', '#fff2a8'], fin: ['#8a1c2c', '#e5484d'], stripe: '#fff2a8' })),
  x_bigtuna: art(fish({ back: ['#0c1f4a', '#1f4fb0', '#3f84e6'], belly: ['#7ec8ff', '#eaf8ff'], fin: ['#0c1f4a', '#2f6fd6'], stripe: '#bfe4ff' }, true)),
  x_tornado: art(tornado),
  x_ram: art(ram),
  x_press: art(press),
  x_flametongue: art(flametongue),
  x_grain: art(grain),
  x_magma: art(magma),
  x_bubble: art(bubble),
  x_flask: art(flask),
  x_cloud: art(cloudOf(POISON, '#3a9a5a', '#2c7a44')),
  x_plague: art(cloudOf(['#3a0a22', '#8a1c3a', '#d8405a', '#ff9ab0'], '#6a1030', '#ff6ab0')),
  wp_ember: art(ember),
  wp_smoke: art(smoke),
  wp_bubble: art(wpBubble),
  wp_glint: art(glint),
  wp_spark: art(wpSpark),
  wp_leaf: art(leaf),
  wp_petal: art(petal),
  wp_firefly: art(firefly),
  wp_streak: art(streak),
  wp_feather: art(feather),
  wp_wisp: art(wisp),
};
