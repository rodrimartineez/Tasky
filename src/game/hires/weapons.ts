import { ellipse, tube, type PixelCanvas, type Ramp } from '../beast/pixel';
import type { HiSet } from './types';

/** Iconos de las armas base a 128 px (espacio de diseño 96×96, centrados en 48,48). */

type Pt = readonly [number, number];
type Path = (c: CanvasRenderingContext2D) => void;

// Rampas (de oscuro a claro).
const WOOD: Ramp = ['#3a2112', '#6b4224', '#9a6a3a', '#c99a5a'];
const LEATHER: Ramp = ['#2e1a10', '#5c3418', '#8f5a2a', '#c48a4a'];
const GOLD: Ramp = ['#7a4a0c', '#c88a1a', '#ffc83a', '#fff2a0'];
const STEEL: Ramp = ['#2a3040', '#58627a', '#9aa6c0', '#e4ecfa'];
const AMBER: Ramp = ['#7a2c06', '#c8620e', '#f5a623', '#ffe08a'];
const ARCANE: Ramp = ['#2e1466', '#5a2cb8', '#9a66f0', '#e6d4ff'];
const WATER: Ramp = ['#0e3f8a', '#1f7fe0', '#52c0ff', '#c8f1ff'];
const FLAME: Ramp = ['#7a1405', '#d8400d', '#ff8c1a', '#ffe08a'];
const ELEC: Ramp = ['#1f3aa8', '#3f86ff', '#9ad4ff', '#ffffff'];
const BOLT: Ramp = ['#c88a0a', '#ffc81a', '#ffe85a', '#fffbd0'];
const ICE: Ramp = ['#2a5a9a', '#5aa0e0', '#a8dcff', '#f0fbff'];
const LEAF: Ramp = ['#0e4a2a', '#1f8a3e', '#4ccf56', '#c4f59a'];
const WIND: Ramp = ['#7aa0cc', '#b4d0ec', '#e2f0fc', '#ffffff'];
const GALE: Ramp = ['#1a6a7a', '#34b0b8', '#7ae6e0', '#e8fffa'];
const GHOST: Ramp = ['#2a6a8a', '#6ab8d8', '#b4eaf5', '#f4ffff'];
const VOID: Ramp = ['#08040f', '#1a0c30', '#3a1a6a', '#6a3aa8'];
const SWIRL: Ramp = ['#5a1a9a', '#a02ad0', '#e05aff', '#ffc8ff'];
const ROCK: Ramp = ['#2a2630', '#4a4552', '#7a7686', '#aaa6b6'];
const GLASS: Ramp = ['#5a88aa', '#90c0de', '#cbe9f9', '#ffffff'];

const TAU = Math.PI * 2;
const poly = (pts: readonly Pt[]): Path => (c) => {
  c.moveTo(...pts[0]);
  for (const q of pts.slice(1)) c.lineTo(...q);
  c.closePath();
};
const flat = (c: string): Ramp => [c];
const circ = (x: number, y: number, r: number) => ellipse(x, y, r, r);

/** Brillo de cuatro puntas hecho de píxeles sueltos. */
function sparkle(pc: PixelCanvas, x: number, y: number, s: number, col = '#ffffff') {
  pc.dot(x - s, y, col, s * 2 + 1, 1);
  pc.dot(x, y - s, col, 1, s * 2 + 1);
  pc.dot(x - 1, y - 1, '#ffffff', 3, 3);
}

/** Burbuja con brillo. */
function bubble(pc: PixelCanvas, x: number, y: number, r: number) {
  pc.part(circ(x, y, r), ['#3f9ad8', '#8ad4ff', '#d8f4ff'], { cx: x, cy: y, r });
  pc.dot(x - r * 0.45, y - r * 0.5, '#ffffff', Math.max(1, r * 0.4), Math.max(1, r * 0.4));
}

/** Hoja/cuchilla desde (x, y) hacia el ángulo `ang`, de largo `len` y ancho `w`. */
const blade = (x: number, y: number, ang: number, len: number, w: number): Path => (c) => {
  const [dx, dy] = [Math.cos(ang), Math.sin(ang)];
  const [mx, my] = [x + dx * len * 0.5, y + dy * len * 0.5];
  c.moveTo(x, y);
  c.quadraticCurveTo(mx - dy * w, my + dx * w, x + dx * len, y + dy * len);
  c.quadraticCurveTo(mx + dy * w * 0.7, my - dx * w * 0.7, x, y);
  c.closePath();
};

/** Gota de llama con la base en (x, y), alto h, inclinada `rot` rad. */
const flame = (x: number, y: number, h: number, rot = 0): Path => (c) => {
  const w = h * 0.36;
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.moveTo(0, -h);
  c.bezierCurveTo(w * 0.8, -h * 0.65, w * 1.4, -h * 0.3, w * 0.7, -h * 0.08);
  c.bezierCurveTo(w * 0.5, h * 0.06, -w * 0.5, h * 0.06, -w * 0.7, -h * 0.08);
  c.bezierCurveTo(-w * 1.4, -h * 0.3, -w * 0.8, -h * 0.65, 0, -h);
  c.closePath();
  c.restore();
};

/** Anillo (corona) centrado en (x, y). */
const ring = (x: number, y: number, ro: number, ri: number): Path => (c) => {
  c.moveTo(x + ro, y);
  c.arc(x, y, ro, 0, TAU);
  c.moveTo(x + ri, y);
  c.arc(x, y, ri, 0, TAU, true);
};

/** Espiral de círculos (r de r0 a r1) desde el centro hacia fuera. */
const spiral = (cx: number, cy: number, a0: number, turns: number, rIn: number, rOut: number, t0: number, t1: number, sq = 1, steps = 160): Path => (c) => {
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const a = a0 + u * turns * TAU;
    const d = rIn + (rOut - rIn) * u;
    const r = t0 + (t1 - t0) * u;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d * sq;
    c.moveTo(x + r, y);
    c.arc(x, y, Math.max(0.4, r), 0, TAU);
  }
};

// ───────── Dados Voltaicos ─────────

/** Un dado en perspectiva 3/4: cara superior, izquierda y derecha, con sus puntos negros. */
function die(pc: PixelCanvas, cx: number, cy: number, s: number, top: number, left: number, right: number) {
  const k = 0.87;
  const T: Pt = [cx, cy - s];
  const R: Pt = [cx + k * s, cy - s / 2];
  const B: Pt = [cx, cy];
  const L: Pt = [cx - k * s, cy - s / 2];
  const BOT: Pt = [cx, cy + s];
  const LB: Pt = [cx - k * s, cy + s / 2];
  const RB: Pt = [cx + k * s, cy + s / 2];
  const TOPR: Ramp = ['#d4dbe8', '#e8edf5', '#f8fafd', '#ffffff'];
  const LEFTR: Ramp = ['#8e9ab4', '#a9b4cb', '#c6cfe0', '#dee4ef'];
  const RIGHTR: Ramp = ['#6c7898', '#8490ae', '#a0abc4', '#b8c2d6'];
  const PIP = '#16121f';
  const pips: Record<number, Pt[]> = {
    1: [[0.5, 0.5]],
    2: [[0.27, 0.27], [0.73, 0.73]],
    3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
    4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
    5: [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
    6: [[0.28, 0.25], [0.28, 0.5], [0.28, 0.75], [0.72, 0.25], [0.72, 0.5], [0.72, 0.75]],
  };
  const face = (o: Pt, u: Pt, v: Pt, n: number) => {
    pips[n].forEach(([a, b]) =>
      pc.part(
        (c) => {
          c.save();
          c.transform(u[0], u[1], v[0], v[1], o[0], o[1]);
          c.moveTo(a + 0.11, b);
          c.arc(a, b, 0.11, 0, TAU);
          c.restore();
        },
        flat(PIP),
        { cx: cx, cy: cy, r: s, flat: true, noInnerLine: true },
      ),
    );
  };
  const sub = (p: Pt, q: Pt): Pt => [p[0] - q[0], p[1] - q[1]];
  pc.part(poly([L, B, BOT, LB]), LEFTR, { cx: cx - s * 0.3, cy: cy, r: s * 2.4, lightX: -0.2, lightY: -0.6 });
  pc.part(poly([B, R, RB, BOT]), RIGHTR, { cx: cx + s * 0.3, cy: cy, r: s * 2.4, lightX: -0.5, lightY: -0.6 });
  pc.part(poly([T, R, B, L]), TOPR, { cx: cx, cy: cy - s / 2, r: s * 2.6, lightX: -0.2, lightY: -0.4 });
  face(T, sub(R, T), sub(L, T), top);
  face(L, sub(B, L), sub(LB, L), left);
  face(B, sub(R, B), sub(BOT, B), right);
  // Brillo en las aristas de arriba.
  pc.line([L, T, R], '#ffffff');
  pc.line([B, BOT], '#c6cfe0');
}

function drawDice(pc: PixelCanvas) {
  const BOLT_C = '#ffe45a';
  // Rayos finos amarillo-blanco alrededor, detrás de los dados.
  pc.line([[14, 34], [20, 30], [17, 24], [24, 18]], BOLT_C);
  pc.line([[82, 60], [76, 66], [80, 72], [72, 80]], BOLT_C);
  pc.line([[78, 14], [72, 20], [76, 26], [68, 30]], BOLT_C);
  pc.line([[14, 62], [20, 66], [16, 72]], BOLT_C);
  die(pc, 61, 38, 17, 6, 2, 3);
  die(pc, 36, 62, 21, 5, 3, 4);
  sparkle(pc, 12, 46, 3, '#fff6b0');
  sparkle(pc, 84, 44, 2, '#fff6b0');
  sparkle(pc, 50, 14, 2, '#fff6b0');
}

// ───────── Peces ─────────

interface FishPal {
  body: Ramp;
  fin: Ramp;
  belly: string;
  stripe?: string;
}
interface FishPose {
  x: number;
  y: number;
  a: number;
  s: number;
  flip?: boolean;
}

/** Atún de perfil (mira a la derecha en su espacio local, 58 de largo), colocado y girado según `f`. */
function fish(pc: PixelCanvas, f: FishPose, pal: FishPal) {
  // El trazado se transforma dentro de save/restore para que el degradado de la parte no se mueva con él.
  const xf = (build: Path): Path => (c) => {
    c.save();
    c.translate(f.x, f.y);
    c.rotate(f.a);
    c.scale(f.s * (f.flip ? -1 : 1), f.s);
    build(c);
    c.restore();
  };
  const o = { cx: f.x, cy: f.y, r: 38 * f.s, lightX: -0.2, lightY: -0.35 };
  const loc = (lx: number, ly: number): Pt => {
    const sx = f.s * (f.flip ? -1 : 1);
    const [px, py] = [lx * sx, ly * f.s];
    return [f.x + px * Math.cos(f.a) - py * Math.sin(f.a), f.y + px * Math.sin(f.a) + py * Math.cos(f.a)];
  };
  // Cola en horquilla.
  pc.part(
    xf((c) => {
      c.moveTo(-14, 0);
      c.lineTo(-33, -13);
      c.quadraticCurveTo(-27, 0, -33, 13);
      c.closePath();
    }),
    pal.fin,
    o,
  );
  // Aleta dorsal.
  pc.part(
    xf((c) => {
      c.moveTo(-8, -9);
      c.quadraticCurveTo(0, -26, 12, -10);
      c.closePath();
    }),
    pal.fin,
    o,
  );
  // Cuerpo fusiforme.
  pc.part(
    xf((c) => {
      c.moveTo(25, 0);
      c.bezierCurveTo(15, -14, -8, -14, -20, -3);
      c.lineTo(-20, 3);
      c.bezierCurveTo(-8, 14, 15, 14, 25, 0);
    }),
    pal.body,
    o,
  );
  // Vientre claro y aleta pectoral.
  pc.part(xf(ellipse(4, 6, 14, 3.4)), flat(pal.belly), { ...o, flat: true, noInnerLine: true });
  pc.part(xf(ellipse(5, 6, 7, 2.6, 0.6)), pal.fin, o);
  if (pal.stripe) {
    for (const lx of [-10, -3, 4]) {
      const [x0, y0] = loc(lx, -10);
      const [x1, y1] = loc(lx + 1, -2);
      pc.line([[x0, y0], [x1, y1]], pal.stripe);
    }
  }
  // Ojo.
  pc.part(xf(ellipse(15, -3, 2.9, 2.9)), flat('#ffffff'), { ...o, flat: true });
  pc.part(xf(ellipse(15.8, -3, 1.5, 1.5)), flat('#10101c'), { ...o, flat: true, noInnerLine: true });
}

const BLUE_FISH: FishPal = { body: ['#14306a', '#2a64b8', '#5aa0e8', '#b4dcff'], fin: ['#0e2450', '#1f4a9a', '#3a7ad8', '#7ab4f0'], belly: '#e4f4ff', stripe: '#0e2450' };
const TEAL_FISH: FishPal = { body: ['#0e4a54', '#1f8a90', '#46c8c0', '#b0f0e4'], fin: ['#0a3a44', '#16707a', '#2ea8a4', '#78dcd0'], belly: '#e6fff6', stripe: '#0a3a44' };
const JUMP_FISH: FishPal = { body: ['#3a1a6a', '#6a3ab8', '#a074ee', '#e0ccff'], fin: ['#2a1050', '#4e2a98', '#8a58d8', '#c0a0f4'], belly: '#f4eaff', stripe: '#2a1050' };
const RAIN_FISH: FishPal = { body: ['#0e5a7a', '#1a9ac8', '#52d4f0', '#c8f8ff'], fin: ['#0a4460', '#157aa8', '#3ab4dc', '#90e4f8'], belly: '#f0ffff', stripe: '#0a4460' };
const BIG_FISH: FishPal = { body: ['#16348a', '#2a5cc0', '#5a98ec', '#b8dcff'], fin: ['#122c70', '#2250b0', '#4a84dc', '#8cbcf4'], belly: '#dcecff', stripe: '#081238' };
const GOLD_FISH: FishPal = { body: ['#c86a08', '#f0a018', '#ffd03a', '#fff6b0'], fin: ['#d88a1a', '#ffbc2a', '#ffe060', '#fffad0'], belly: '#fffbe0', stripe: '#7a3c06' };

/** Salpicadura de agua: corona de gotas sobre un charco. */
function splash(pc: PixelCanvas, x: number, y: number, w: number) {
  pc.part(ellipse(x, y + 3, w, w * 0.28), WATER, { cx: x, cy: y, r: w });
  pc.part(ellipse(x, y, w * 0.72, w * 0.2), ['#52c0ff', '#a8e4ff', '#e8faff'], { cx: x, cy: y, r: w * 0.7 });
  const drops: Pt[] = [[-0.9, -0.55], [-0.5, -1.05], [0.5, -1.05], [0.9, -0.55]];
  for (const [dx, dy] of drops) pc.part(ellipse(x + dx * w, y + dy * w * 0.7, w * 0.1, w * 0.15), WATER, { cx: x + dx * w, cy: y + dy * w * 0.7, r: w * 0.15 });
}

// ───────── Conjunto ─────────

export const HI_WEAPONS: HiSet = {
  // Látigo: cuero trenzado con mango y chasquido.
  w_whip: {
    draw(pc) {
      pc.part(tube(14, 82, 22, 74, 30, 66, 6.5, 5.5), WOOD, { cx: 22, cy: 74, r: 9 });
      for (const [x, y] of [[17, 78], [22, 73], [27, 68]] as Pt[]) pc.part(circ(x, y, 3.4), GOLD, { cx: x, cy: y, r: 4 });
      pc.part(tube(30, 66, 62, 84, 74, 50, 3.6, 2.8, 22), LEATHER, { cx: 56, cy: 70, r: 20 });
      pc.part(tube(74, 50, 86, 20, 56, 20, 2.8, 1.2, 22), LEATHER, { cx: 74, cy: 30, r: 18 });
      pc.line([[54, 20], [46, 14]], '#c48a4a');
      // Chasquido en la punta.
      sparkle(pc, 48, 18, 6, '#fff2a0');
      sparkle(pc, 38, 28, 3, '#ffffff');
      sparkle(pc, 56, 8, 2, '#ffe08a');
    },
  },
  // Varita Arcana: orbe violeta rebotando.
  w_spark: {
    draw(pc) {
      pc.part(tube(14, 84, 30, 68, 50, 48, 4.4, 3.6), WOOD, { cx: 32, cy: 66, r: 14 });
      pc.part(tube(40, 58, 42, 56, 46, 52, 4.8, 4.8, 4), GOLD, { cx: 43, cy: 55, r: 6 });
      pc.part(tube(18, 80, 19, 79, 22, 76, 5, 5, 4), GOLD, { cx: 20, cy: 78, r: 6 });
      pc.part(circ(62, 34, 17), ARCANE, { cx: 62, cy: 34, r: 17 });
      pc.part(ellipse(55, 27, 6, 4, -0.7), flat('#f4ecff'), { cx: 55, cy: 27, r: 5, flat: true, noInnerLine: true });
      // Orbes pequeños del rebote.
      pc.part(circ(82, 60, 5), ARCANE, { cx: 82, cy: 60, r: 5 });
      pc.part(circ(86, 18, 3.4), ARCANE, { cx: 86, cy: 18, r: 3.4 });
      sparkle(pc, 80, 12, 4, '#d8c0ff');
      sparkle(pc, 40, 20, 3, '#e6d4ff');
      sparkle(pc, 76, 42, 2, '#ffffff');
    },
  },
  // Aguijones de Ámbar: púas clavadas en el suelo.
  w_stinger: {
    draw(pc) {
      pc.part(ellipse(48, 82, 36, 7), ROCK, { cx: 48, cy: 82, r: 30 });
      const spike = (x: number, h: number, w: number, lean: number) => (c: CanvasRenderingContext2D) => {
        c.moveTo(x - w, 82);
        c.quadraticCurveTo(x - w * 0.5 + lean * 0.4, 82 - h * 0.55, x + lean, 82 - h);
        c.quadraticCurveTo(x + w * 0.5 + lean * 0.4, 82 - h * 0.55, x + w, 82);
        c.closePath();
      };
      pc.part(spike(26, 38, 8, -5), AMBER, { cx: 26, cy: 64, r: 14 });
      pc.part(spike(70, 44, 9, 5), AMBER, { cx: 70, cy: 60, r: 16 });
      pc.part(spike(48, 66, 13, 0), AMBER, { cx: 48, cy: 50, r: 22 });
      pc.line([[44, 74], [43, 46], [47, 24]], '#fff2b8', 0.9);
      pc.line([[22, 74], [22, 56]], '#ffe08a');
      pc.line([[66, 76], [67, 52]], '#ffe08a');
      // Estallido de ámbar.
      sparkle(pc, 48, 12, 4, '#ffe08a');
      sparkle(pc, 18, 40, 2, '#ffe08a');
      sparkle(pc, 80, 32, 3, '#ffd05a');
    },
  },
  // Ariete Rúnico: tronco con cabeza de carnero de hierro y runas.
  w_ram: {
    draw(pc) {
      // Tronco con bandas de hierro y runas que brillan.
      pc.part(tube(4, 86, 22, 78, 48, 62, 9.5, 8.5, 22), WOOD, { cx: 24, cy: 70, r: 28 });
      pc.line([[6, 80], [30, 68], [46, 58]], '#c99a5a', 0.95);
      for (const [x, y] of [[11, 82], [40, 66]] as Pt[]) pc.part(tube(x - 3, y - 8, x, y, x + 3, y + 8, 2.8, 2.8, 4), STEEL, { cx: x, cy: y, r: 12 });
      const RUNE = '#7af0ff';
      pc.line([[18, 74], [21, 79], [17, 82]], RUNE);
      pc.line([[26, 68], [27, 77]], RUNE);
      pc.line([[32, 68], [35, 72], [31, 76]], RUNE);
      // Cuernos enroscados grandes.
      const horn = (cx: number, endA: number, dir: number) =>
        pc.part(spiral(cx, 46, endA - dir * 1.15 * TAU, dir * 1.15, 2, 12, 1.8, 5.5, 1, 140), ['#3a4258', '#6c7690', '#a8b4cc', '#eef4ff'], { cx, cy: 40, r: 16 });
      horn(44, -0.2, 1);
      horn(84, Math.PI + 0.2, -1);
      // Cabeza de carnero de hierro, de frente.
      pc.part(ellipse(64, 52, 13, 15), STEEL, { cx: 62, cy: 46, r: 20 });
      pc.part(ellipse(64, 68, 8, 9), ['#4a546c', '#8c98b4', '#c8d4ea', '#f0f6ff'], { cx: 62, cy: 64, r: 10 });
      pc.part(poly([[52, 44], [64, 48], [76, 44], [76, 48], [64, 52], [52, 48]]), ['#2a3040', '#58627a'], { cx: 64, cy: 46, r: 14 });
      pc.part(ellipse(58, 51, 3, 2), flat(RUNE), { cx: 58, cy: 51, r: 3, flat: true, noInnerLine: true });
      pc.part(ellipse(70, 51, 3, 2), flat(RUNE), { cx: 70, cy: 51, r: 3, flat: true, noInnerLine: true });
      pc.dot(61, 70, '#1a1626', 2, 3);
      pc.dot(67, 70, '#1a1626', 2, 3);
      pc.line([[64, 36], [64, 43]], RUNE);
      sparkle(pc, 88, 80, 2, '#bff8ff');
      sparkle(pc, 16, 30, 2, '#bff8ff');
    },
  },
  // Dados Voltaicos: dos dados de verdad con rayos finos.
  w_dice: { draw: drawDice },
  // Esferas de Agua: una grande y varias orbitando.
  w_orb: {
    draw(pc) {
      pc.part(ring(48, 48, 40, 38.6), ['#1f7fe0', '#52c0ff'], { cx: 48, cy: 48, r: 40 });
      pc.part(circ(46, 50, 21), WATER, { cx: 46, cy: 50, r: 21 });
      pc.part(ellipse(38, 40, 8, 5, -0.6), flat('#f0fbff'), { cx: 38, cy: 40, r: 6, flat: true, noInnerLine: true });
      pc.dot(54, 62, '#8ad8ff', 6, 2);
      pc.part(circ(20, 24, 10), WATER, { cx: 20, cy: 24, r: 10 });
      pc.dot(16, 19, '#ffffff', 4, 3);
      pc.part(circ(78, 22, 8), WATER, { cx: 78, cy: 22, r: 8 });
      pc.dot(75, 18, '#ffffff', 3, 2);
      pc.part(circ(76, 76, 7), WATER, { cx: 76, cy: 76, r: 7 });
      pc.dot(73, 72, '#ffffff', 3, 2);
      pc.part(circ(16, 70, 5), WATER, { cx: 16, cy: 70, r: 5 });
    },
  },
  // Mecha Detonante: barril de pólvora con mecha encendida.
  w_powder: {
    draw(pc) {
      pc.part(
        (c) => {
          c.moveTo(24, 36);
          c.quadraticCurveTo(14, 58, 24, 84);
          c.lineTo(68, 84);
          c.quadraticCurveTo(78, 58, 68, 36);
          c.closePath();
        },
        WOOD,
        { cx: 44, cy: 60, r: 30 },
      );
      pc.part(ellipse(46, 36, 22, 6), ['#6b4224', '#9a6a3a', '#c99a5a'], { cx: 46, cy: 36, r: 20 });
      for (const [y, w] of [[46, 22], [74, 22]] as Pt[]) pc.part(ellipse(46, y, w + 1, 4), STEEL, { cx: 46, cy: y, r: 22 });
      pc.line([[30, 40], [26, 80]], '#c99a5a');
      pc.line([[54, 40], [54, 80]], '#6b4224');
      // Mecha y llama.
      pc.part(tube(46, 34, 50, 22, 62, 20, 1.8, 1.6, 8), flat('#d8c8a0'), { cx: 52, cy: 24, r: 8 });
      pc.part(flame(64, 20, 20, 0.4), FLAME, { cx: 64, cy: 14, r: 18, lightX: 0, lightY: 0.2 });
      pc.part(flame(64, 20, 10, 0.4), ['#ffe08a', '#fff6c8'], { cx: 64, cy: 16, r: 5 });
      sparkle(pc, 76, 8, 3, '#ffd05a');
      sparkle(pc, 52, 8, 2, '#ffb43a');
      // Reguero de pólvora.
      pc.part(ellipse(70, 88, 18, 3), flat('#3a3040'), { cx: 70, cy: 88, r: 10, flat: true });
      pc.dot(60, 86, '#ffb43a', 3, 2);
      pc.dot(80, 87, '#ffd05a', 2, 2);
    },
  },
  // Aura: anillo de brasas con llamas hacia fuera.
  w_ember: {
    draw(pc) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + 0.2;
        const [x, y] = [48 + Math.cos(a) * 28, 48 + Math.sin(a) * 28];
        const h = 18 + (i % 2) * 8;
        pc.part(flame(x, y, h, a + Math.PI / 2), FLAME, { cx: x + Math.cos(a) * h * 0.4, cy: y + Math.sin(a) * h * 0.4, r: h * 0.7, lightX: 0, lightY: 0.3 });
      }
      pc.part(ring(48, 48, 32, 20), FLAME, { cx: 48, cy: 48, r: 36, lightX: 0, lightY: 0 });
      pc.part(circ(48, 48, 14), ['#ff8c1a', '#ffc13a', '#fff0a0', '#ffffe0'], { cx: 48, cy: 48, r: 14, lightX: 0, lightY: 0 });
      pc.part(circ(48, 48, 6), flat('#ffffff'), { cx: 48, cy: 48, r: 7, flat: true, noInnerLine: true });
      sparkle(pc, 12, 14, 2, '#ffd05a');
      sparkle(pc, 84, 84, 3, '#ffd05a');
    },
  },
  // Agua Bendita: frasco de cristal con agua sagrada y cruz dorada.
  w_cloud: {
    draw(pc) {
      pc.part(circ(48, 60, 26), GLASS, { cx: 48, cy: 60, r: 26 });
      pc.part(
        (c) => {
          c.moveTo(38, 52);
          c.lineTo(36, 28);
          c.lineTo(60, 28);
          c.lineTo(58, 52);
          c.closePath();
        },
        GLASS,
        { cx: 48, cy: 40, r: 14 },
      );
      pc.part(
        (c) => {
          c.arc(48, 60, 22, 0, TAU);
          c.clip();
          c.beginPath();
          c.moveTo(20, 56);
          c.quadraticCurveTo(34, 50, 48, 56);
          c.quadraticCurveTo(62, 62, 78, 54);
          c.lineTo(78, 90);
          c.lineTo(20, 90);
          c.closePath();
        },
        ['#1f6ad0', '#4aa0f0', '#8ad4ff', '#d0f4ff'],
        { cx: 48, cy: 66, r: 24 },
      );
      pc.part(ellipse(48, 28, 13, 4.5), GOLD, { cx: 48, cy: 28, r: 12 });
      pc.part(tube(48, 14, 48, 18, 48, 24, 7, 7, 3), ['#7a4a22', '#a8703a', '#d8a060'], { cx: 48, cy: 19, r: 9 });
      // Cruz dorada.
      pc.part(poly([[45, 54], [51, 54], [51, 60], [57, 60], [57, 66], [51, 66], [51, 78], [45, 78], [45, 66], [39, 66], [39, 60], [45, 60]]), GOLD, { cx: 48, cy: 66, r: 12 });
      pc.dot(32, 52, '#ffffff', 3, 8);
      sparkle(pc, 18, 30, 4, '#fff6b0');
      sparkle(pc, 80, 40, 3, '#fff6b0');
      sparkle(pc, 70, 14, 2, '#ffffff');
    },
  },
  // Égida Espejo: escudo circular pulido con destellos.
  w_aegis: {
    draw(pc) {
      pc.part(circ(48, 48, 39), GOLD, { cx: 48, cy: 48, r: 39 });
      pc.part(circ(48, 48, 31), ['#2a4a7a', '#5a8ac0', '#a8d4f4', '#f0fbff'], { cx: 48, cy: 48, r: 31 });
      // Destellos diagonales del espejo.
      for (const [off, w] of [[-12, 7], [4, 3.5]] as Pt[]) {
        pc.part(
          (c) => {
            c.arc(48, 48, 29, 0, TAU);
            c.clip();
            c.beginPath();
            c.moveTo(20 + off, 90);
            c.lineTo(20 + off + w, 90);
            c.lineTo(66 + off + w, 6);
            c.lineTo(66 + off, 6);
            c.closePath();
          },
          flat('#ffffff'),
          { cx: 48, cy: 48, r: 20, flat: true, noInnerLine: true },
        );
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        pc.part(circ(48 + Math.cos(a) * 35, 48 + Math.sin(a) * 35, 2.2), ['#7a4a0c', '#ffc83a', '#fff6c0'], { cx: 48, cy: 48, r: 4 });
      }
      pc.part(poly([[48, 38], [56, 48], [48, 58], [40, 48]]), ['#7a0a28', '#c81a4a', '#ff5a7a', '#ffc0d0'], { cx: 48, cy: 48, r: 10 });
      sparkle(pc, 82, 14, 4, '#ffffff');
    },
  },
  // Anillo de Rayos: rayo central dentro de un anillo eléctrico.
  w_storm: {
    draw(pc) {
      pc.part(ring(48, 48, 40, 34), ELEC, { cx: 48, cy: 48, r: 40 });
      for (const [x, y] of [[48, 7], [89, 48], [48, 89], [7, 48]] as Pt[]) pc.part(circ(x, y, 3.4), ELEC, { cx: x, cy: y, r: 4 });
      pc.part(poly([[56, 12], [28, 50], [45, 50], [36, 86], [70, 40], [52, 40], [64, 12]]), BOLT, { cx: 48, cy: 46, r: 30 });
      pc.line([[58, 16], [34, 48]], '#ffffff');
      pc.line([[46, 54], [40, 80]], '#fffbd0');
      sparkle(pc, 18, 22, 3, '#9ad4ff');
      sparkle(pc, 80, 76, 3, '#9ad4ff');
    },
  },
  // Corriente Ascendente: espiral de viento blanca que sube.
  w_mana: {
    draw(pc) {
      // Cinta de aire: círculos a lo largo de una curva cúbica, finos en los extremos y anchos en el medio.
      const ribbon = (p: [number, number][], rmax: number): Path => (c) => {
        const n = 90;
        for (let i = 0; i <= n; i++) {
          const u = i / n;
          const m = 1 - u;
          const x = m ** 3 * p[0][0] + 3 * m * m * u * p[1][0] + 3 * m * u * u * p[2][0] + u ** 3 * p[3][0];
          const y = m ** 3 * p[0][1] + 3 * m * m * u * p[1][1] + 3 * m * u * u * p[2][1] + u ** 3 * p[3][1];
          const r = Math.max(0.5, rmax * Math.sin(Math.PI * u) ** 0.8);
          c.moveTo(x + r, y);
          c.arc(x, y, r, 0, TAU);
        }
      };
      const BACK: Ramp = ['#6a8ab8', '#9ab8dc', '#c4d8f0'];
      pc.part(ribbon([[8, 62], [30, 40], [8, 26], [34, 12]], 3), BACK, { cx: 20, cy: 36, r: 24 });
      pc.part(ribbon([[24, 90], [96, 80], [-4, 48], [56, 30]], 5.5), WIND, { cx: 44, cy: 60, r: 40 });
      pc.part(ribbon([[56, 90], [100, 58], [34, 44], [46, 10]], 4.6), WIND, { cx: 60, cy: 50, r: 40 });
      // Remolinos en las puntas.
      pc.part(spiral(60, 24, 0.5, 1.2, 1, 8, 0.8, 2.4, 1, 60), WIND, { cx: 60, cy: 24, r: 10 });
      pc.part(spiral(44, 10, 3.5, -1.1, 1, 6, 0.8, 2, 1, 50), WIND, { cx: 44, cy: 10, r: 8 });
      // Partículas que suben.
      for (const [x, y, w] of [[82, 62, 2], [88, 44, 1], [76, 28, 2], [14, 78, 2], [10, 52, 1], [74, 82, 1]] as [number, number, number][]) pc.dot(x, y, '#ffffff', w + 1, w + 1);
      sparkle(pc, 82, 18, 3, '#ffffff');
      sparkle(pc, 18, 20, 2, '#e2f0fc');
    },
  },
  // Reloj de Escarcha: reloj helado con cristales.
  w_clock: {
    draw(pc) {
      for (const [a, l] of [[-1.57, 20], [-0.7, 15], [-2.44, 15], [0, 14], [3.14, 14]] as Pt[]) {
        pc.part(blade(48 + Math.cos(a) * 30, 48 + Math.sin(a) * 30, a, l, 4), ICE, { cx: 48 + Math.cos(a) * 36, cy: 48 + Math.sin(a) * 36, r: 12 });
      }
      pc.part(circ(48, 50, 33), ICE, { cx: 48, cy: 50, r: 33 });
      pc.part(circ(48, 50, 26), ['#c8e8fa', '#e4f4ff', '#f8fdff'], { cx: 48, cy: 50, r: 26 });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        const big = i % 3 === 0;
        pc.dot(48 + Math.cos(a) * 22 - 1, 50 + Math.sin(a) * 22 - 1, '#2a5a9a', big ? 3 : 2, big ? 3 : 2);
      }
      pc.part(tube(48, 50, 48, 40, 48, 32, 2.4, 1.6, 4), flat('#1a3a6a'), { cx: 48, cy: 42, r: 8, flat: true });
      pc.part(tube(48, 50, 56, 54, 64, 54, 2.2, 1.6, 4), flat('#1a3a6a'), { cx: 56, cy: 52, r: 8, flat: true });
      pc.part(circ(48, 50, 3.2), GOLD, { cx: 48, cy: 50, r: 3 });
      pc.dot(32, 32, '#ffffff', 6, 2);
      sparkle(pc, 82, 14, 3, '#ffffff');
      sparkle(pc, 12, 78, 3, '#a8dcff');
    },
  },
  // Laurel: corona de hojas con cinta dorada.
  w_laurel: {
    draw(pc) {
      // Dos ramas de hojas siguiendo la circunferencia, abiertas por arriba.
      for (const side of [-1, 1]) {
        for (let k = 0; k < 9; k++) {
          const t = k / 8;
          const dir = side < 0 ? 1 : -1;
          const al = Math.PI / 2 + dir * t * Math.PI * 0.92;
          const out = k % 2 ? 1 : -1;
          const x = 48 + Math.cos(al) * (31 + out * 3);
          const y = 46 + Math.sin(al) * (31 + out * 3);
          const tang = al + dir * (Math.PI / 2);
          pc.part(ellipse(x, y, 10, 4.8, tang + out * 0.5 * dir), LEAF, { cx: x, cy: y, r: 9 });
        }
      }
      pc.part(poly([[40, 78], [48, 84], [56, 78], [62, 92], [54, 87], [48, 94], [42, 87], [34, 92]]), GOLD, { cx: 48, cy: 84, r: 12 });
      pc.part(circ(48, 79, 4.4), GOLD, { cx: 48, cy: 79, r: 5 });
      sparkle(pc, 48, 22, 4, '#fff6b0');
    },
  },
  // Viento Cortante: tres tajos de viento hacia delante.
  w_vento: {
    draw(pc) {
      const slash = (x: number, y: number, len: number, bow: number, th: number): Path => (c) => {
        c.moveTo(x, y);
        c.quadraticCurveTo(x + len * 0.5, y - bow - th, x + len, y - bow * 0.2);
        c.quadraticCurveTo(x + len * 0.5, y - bow + th * 0.2, x, y);
        c.closePath();
      };
      pc.part(slash(10, 78, 54, 26, 18), GALE, { cx: 36, cy: 64, r: 30 });
      pc.part(slash(14, 52, 70, 34, 24), GALE, { cx: 50, cy: 40, r: 36 });
      pc.part(slash(8, 30, 52, 20, 16), GALE, { cx: 30, cy: 22, r: 26 });
      pc.line([[16, 70], [40, 56], [60, 64]], '#ffffff', 0.9);
      pc.line([[22, 44], [52, 28], [80, 42]], '#ffffff', 0.9);
      sparkle(pc, 86, 60, 3, '#ffffff');
      sparkle(pc, 70, 84, 2, '#bff8f0');
    },
  },
  // Tajo Vendaval: combo de tajos cruzados con un remolino.
  w_victory: {
    draw(pc) {
      pc.part(spiral(48, 48, 0.5, 1.4, 8, 38, 5.5, 1.4, 1, 240), GALE, { cx: 48, cy: 48, r: 44 });
      pc.part(blade(10, 86, -0.8, 100, 12), ['#8a96b4', '#c8d4ec', '#f0f6ff', '#ffffff'], { cx: 48, cy: 48, r: 40 });
      pc.part(blade(86, 86, -2.34, 100, 12), ['#8a96b4', '#c8d4ec', '#f0f6ff', '#ffffff'], { cx: 48, cy: 48, r: 40 });
      pc.part(circ(48, 48, 6), GALE, { cx: 48, cy: 48, r: 6 });
      sparkle(pc, 48, 48, 5, '#ffffff');
      sparkle(pc, 14, 16, 2, '#bff8f0');
      sparkle(pc, 84, 12, 3, '#bff8f0');
    },
  },
  // Llamas Rúnicas: abanico de llamaradas sobre una runa.
  w_misspell: {
    draw(pc) {
      pc.part(poly([[48, 80], [62, 88], [48, 96], [34, 88]]), ARCANE, { cx: 48, cy: 88, r: 14 });
      pc.dot(47, 83, '#e6d4ff', 2, 10);
      const fan = (list: [number, number][], ramp: Ramp) => {
        for (const [rot, h] of list) pc.part(flame(48, 82, h, rot), ramp, { cx: 48, cy: 82, r: h * 0.62, lightX: 0, lightY: -0.2 });
      };
      fan([[-1.0, 44], [1.0, 44], [-0.5, 62], [0.5, 62], [0, 74]], FLAME);
      fan([[-0.5, 38], [0.5, 38], [0, 52]], ['#ff8c1a', '#ffb43a', '#ffd86a', '#fff6c0']);
      sparkle(pc, 12, 40, 2, '#ffd05a');
      sparkle(pc, 86, 34, 3, '#ffd05a');
    },
  },
  // Láser Pulsante: cuatro haces de colores cruzando.
  w_phaser: {
    draw(pc) {
      const beams: [y: number, c: Ramp, x0: number, x1: number][] = [
        [22, ['#a01a2a', '#ff3a4a', '#ff8a96', '#ffe0e4'], 8, 82],
        [40, ['#a07a0a', '#ffc81a', '#ffe66a', '#fffbd0'], 18, 90],
        [58, ['#0a7a4a', '#1ae08a', '#78ffc0', '#e0fff0'], 6, 78],
        [76, ['#6a1a9a', '#b04aff', '#d896ff', '#f6e4ff'], 14, 86],
      ];
      for (const [y, ramp, x0, x1] of beams) {
        pc.part(tube(x0, y, (x0 + x1) / 2, y, x1, y, 6, 6, 18), ramp, { cx: 48, cy: y - 3, r: 24, lightY: -0.9 });
        pc.dot(x0 + 6, y - 2, '#ffffff', x1 - x0 - 12, 2);
      }
      pc.part(circ(48, 49, 9), ['#6a8ac0', '#c8e0ff', '#ffffff'], { cx: 48, cy: 49, r: 9 });
      sparkle(pc, 48, 49, 8, '#ffffff');
    },
  },
  // Almas en Pena: ánima que flota con cola ondulada.
  w_wraith: {
    draw(pc) {
      pc.part(
        (c) => {
          c.moveTo(24, 50);
          c.bezierCurveTo(22, 14, 74, 14, 72, 50);
          c.lineTo(72, 78);
          c.quadraticCurveTo(66, 70, 62, 82);
          c.quadraticCurveTo(56, 70, 50, 86);
          c.quadraticCurveTo(44, 70, 38, 82);
          c.quadraticCurveTo(32, 70, 24, 78);
          c.closePath();
        },
        GHOST,
        { cx: 44, cy: 40, r: 32 },
      );
      pc.part(ellipse(38, 44, 5.5, 8, 0.1), flat('#10202e'), { cx: 38, cy: 44, r: 8, flat: true });
      pc.part(ellipse(58, 44, 5.5, 8, -0.1), flat('#10202e'), { cx: 58, cy: 44, r: 8, flat: true });
      pc.part(ellipse(48, 62, 4, 6), flat('#10202e'), { cx: 48, cy: 62, r: 6, flat: true });
      pc.dot(37, 41, '#9aeaff', 2, 3);
      pc.dot(57, 41, '#9aeaff', 2, 3);
      pc.part(tube(80, 16, 84, 22, 82, 30, 2.4, 1.4, 6), GHOST, { cx: 82, cy: 22, r: 8 });
      pc.part(circ(82, 14, 4), GHOST, { cx: 82, cy: 14, r: 4 });
      sparkle(pc, 14, 20, 3, '#b4eaf5');
      sparkle(pc, 84, 62, 2, '#ffffff');
    },
  },
  // Hojas Cortantes: abanico de hojas afiladas como cuchillas.
  w_ammo: {
    draw(pc) {
      const EDGE = '#f4fff0';
      const leaf = (ang: number, len: number, w: number, ox = 0) => {
        const x = 20 + ox;
        const y = 80;
        pc.part(blade(x, y, ang, len, w), LEAF, { cx: x + Math.cos(ang) * len * 0.5, cy: y + Math.sin(ang) * len * 0.5, r: len * 0.4 });
        // Nervio central oscuro y filo brillante en el borde de arriba.
        const [ex, ey] = [x + Math.cos(ang) * len, y + Math.sin(ang) * len];
        pc.line([[x + 2, y - 1], [(x + ex) / 2, (y + ey) / 2], [ex - 3, ey + 2]], '#0e4a2a', 0.85);
        pc.line([[x + Math.cos(ang) * len * 0.15 + Math.sin(ang) * w * 0.4, y + Math.sin(ang) * len * 0.15 - Math.cos(ang) * w * 0.4], [(x + ex) / 2 + Math.sin(ang) * w * 0.5, (y + ey) / 2 - Math.cos(ang) * w * 0.5], [ex, ey]], EDGE, 0.95);
      };
      leaf(-1.25, 66, 15);
      leaf(-0.2, 70, 15);
      leaf(-0.72, 76, 18);
      pc.part(circ(20, 80, 5), ['#4a2c10', '#7a4a1e', '#a8703a'], { cx: 20, cy: 80, r: 5 });
      sparkle(pc, 78, 22, 4, '#ffffff');
      sparkle(pc, 84, 62, 3, '#e8ffd8');
      sparkle(pc, 46, 12, 2, '#ffffff');
    },
  },
  // Arco Voltaico: rayo que salta entre tres nodos.
  w_chain: {
    draw(pc) {
      const seg = (pts: readonly Pt[], r: number) => {
        for (let i = 1; i < pts.length; i++) {
          const [a, b] = [pts[i - 1], pts[i]];
          pc.part(tube(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, b[0], b[1], r, r, 6), ELEC, { cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2, r: 12 });
        }
      };
      seg([[24, 68], [36, 56], [32, 50], [48, 42], [46, 36], [62, 28], [72, 26]], 2.2);
      seg([[46, 42], [58, 54], [56, 60], [68, 68]], 1.6);
      pc.line([[26, 66], [36, 55], [32, 50], [48, 41], [46, 36], [62, 27]], '#ffffff', 0.95);
      for (const [x, y, r] of [[18, 74, 10], [78, 22, 10], [76, 74, 8]] as [number, number, number][]) {
        pc.part(circ(x, y, r), ['#1f3aa8', '#3f86ff', '#9ad4ff', '#e8f6ff'], { cx: x, cy: y, r });
        pc.part(circ(x, y, r * 0.45), flat('#ffffff'), { cx: x, cy: y, r, flat: true, noInnerLine: true });
      }
      sparkle(pc, 30, 24, 3, '#9ad4ff');
      sparkle(pc, 60, 82, 2, '#9ad4ff');
    },
  },
  // Martillo Sísmico: martillo clavado en el suelo con grietas.
  w_quake: {
    draw(pc) {
      pc.part(ellipse(46, 84, 40, 7), ['#1a1014', '#33201f', '#573330'], { cx: 46, cy: 84, r: 30 });
      pc.line([[8, 84], [22, 79], [18, 75], [32, 78]], '#ffb43a');
      pc.line([[90, 84], [74, 79], [78, 74], [64, 78]], '#ffb43a');
      // Onda expansiva sobre el suelo.
      pc.part(
        (c) => {
          c.ellipse(46, 84, 46, 12, 0, 0, TAU);
          c.moveTo(46 + 43, 84);
          c.ellipse(46, 84, 43, 10, 0, 0, TAU, true);
        },
        flat('#ffb43a'),
        { cx: 46, cy: 84, r: 44, flat: true, noInnerLine: true },
      );
      // Martillo ladeado: el trazado se gira dentro de save/restore.
      const tilted = (build: Path): Path => (c) => {
        c.save();
        c.translate(36, 68);
        c.rotate(0.5);
        build(c);
        c.restore();
      };
      pc.part(tilted((c) => c.rect(-3.4, -54, 6.8, 46)), WOOD, { cx: 44, cy: 42, r: 26 });
      pc.part(tilted((c) => (c.rect(-5, -22, 10, 3), c.rect(-5, -36, 10, 3))), LEATHER, { cx: 40, cy: 52, r: 20 });
      pc.part(tilted(poly([[-20, -13], [20, -13], [22, 13], [-22, 13]])), STEEL, { cx: 36, cy: 66, r: 28 });
      pc.part(tilted((c) => (c.rect(-22, -13, 6, 26), c.rect(16, -13, 6, 26))), ['#2a3040', '#58627a'], { cx: 36, cy: 66, r: 28 });
      pc.line([[22, 62], [44, 56]], '#ffffff');
      for (const [x, y, r] of [[80, 68, 4], [88, 56, 3], [10, 66, 4], [6, 54, 3]] as [number, number, number][]) pc.part(circ(x, y, r), ROCK, { cx: x, cy: y, r });
      sparkle(pc, 66, 28, 3, '#ffe08a');
    },
  },
  // Singularidad: esfera oscura con un vórtice de energía.
  w_vortex: {
    draw(pc) {
      pc.part(spiral(48, 48, 0, 1.15, 14, 40, 6, 1, 1, 200), SWIRL, { cx: 48, cy: 48, r: 44 });
      pc.part(spiral(48, 48, Math.PI, 1.15, 14, 40, 6, 1, 1, 200), SWIRL, { cx: 48, cy: 48, r: 44 });
      pc.part(circ(48, 48, 17), VOID, { cx: 48, cy: 48, r: 17 });
      pc.part(ring(48, 48, 18, 15), ['#a02ad0', '#e05aff', '#ffc8ff'], { cx: 48, cy: 48, r: 18 });
      pc.part(circ(48, 48, 13), flat('#05020a'), { cx: 48, cy: 48, r: 13, flat: true, noInnerLine: true });
      pc.dot(40, 40, '#6a3aa8', 3, 2);
      sparkle(pc, 12, 14, 2, '#e05aff');
      sparkle(pc, 84, 84, 3, '#ffc8ff');
      sparkle(pc, 82, 14, 2, '#e05aff');
    },
  },
  // Pez Veloz: atún lanzado hacia arriba a la derecha con líneas de velocidad.
  w_tuna1: {
    draw(pc) {
      pc.line([[8, 66], [30, 60]], '#8ad4ff');
      pc.line([[6, 54], [24, 50]], '#cbe9f9');
      pc.line([[10, 78], [28, 72]], '#cbe9f9');
      fish(pc, { x: 52, y: 46, a: -0.38, s: 1.2 }, BLUE_FISH);
      bubble(pc, 78, 74, 5);
      bubble(pc, 86, 64, 3);
      bubble(pc, 70, 84, 3);
    },
  },
  // Remolino de Peces: un pez dentro de un remolino de agua.
  w_tuna2: {
    draw(pc) {
      pc.part(spiral(48, 52, 0.3, 1.3, 10, 38, 5, 1.4, 0.8, 200), WATER, { cx: 48, cy: 48, r: 40 });
      pc.part(spiral(48, 52, 0.3 + Math.PI, 1.3, 10, 38, 5, 1.4, 0.8, 200), WATER, { cx: 48, cy: 48, r: 40 });
      fish(pc, { x: 48, y: 50, a: 0.2, s: 0.8 }, TEAL_FISH);
      bubble(pc, 82, 20, 4);
      bubble(pc, 14, 78, 3);
    },
  },
  // Pez Saltarín: pez saliendo del agua en vertical con una salpicadura.
  w_tuna3: {
    draw(pc) {
      splash(pc, 48, 82, 28);
      fish(pc, { x: 46, y: 40, a: -1.3, s: 1.15 }, JUMP_FISH);
      bubble(pc, 24, 64, 5);
      bubble(pc, 74, 56, 4);
      bubble(pc, 80, 36, 3);
      sparkle(pc, 22, 22, 2, '#e0ccff');
    },
  },
  // Lluvia de Peces: tres peces cayendo en diagonal sobre un charco de burbujas.
  w_tuna4: {
    draw(pc) {
      fish(pc, { x: 24, y: 24, a: 0.9, s: 0.62 }, RAIN_FISH);
      fish(pc, { x: 58, y: 36, a: 0.9, s: 0.7 }, RAIN_FISH);
      fish(pc, { x: 34, y: 62, a: 0.9, s: 0.66 }, RAIN_FISH);
      pc.part(ellipse(70, 84, 22, 6), WATER, { cx: 70, cy: 84, r: 20 });
      bubble(pc, 62, 80, 5);
      bubble(pc, 76, 78, 4);
      bubble(pc, 84, 84, 3);
      bubble(pc, 80, 66, 3);
      pc.line([[10, 10], [14, 18]], '#cbe9f9');
      pc.line([[44, 10], [48, 18]], '#cbe9f9');
      pc.line([[76, 14], [80, 22]], '#cbe9f9');
    },
  },
  // Pez Colosal: pez gigante dando una voltereta sobre un gran charco.
  w_tuna5: {
    draw(pc) {
      splash(pc, 48, 84, 38);
      fish(pc, { x: 48, y: 42, a: 0.55, s: 1.42 }, BIG_FISH);
      bubble(pc, 14, 62, 4);
      bubble(pc, 86, 70, 5);
      sparkle(pc, 16, 20, 3, '#cbe9f9');
      sparkle(pc, 84, 14, 3, '#ffffff');
    },
  },
  // Pez Dorado: pez dorado cruzando en horizontal arrollándolo todo.
  w_tuna6: {
    draw(pc) {
      pc.line([[6, 36], [32, 36]], '#ffe08a');
      pc.line([[10, 48], [28, 48]], '#fff6b8');
      pc.line([[4, 60], [30, 60]], '#ffe08a');
      pc.line([[10, 70], [26, 70]], '#fff6b8');
      fish(pc, { x: 54, y: 50, a: 0, s: 1.3 }, GOLD_FISH);
      sparkle(pc, 80, 20, 4, '#fff6b8');
      sparkle(pc, 20, 22, 3, '#ffe08a');
      sparkle(pc, 84, 82, 3, '#ffe08a');
    },
  },
};
