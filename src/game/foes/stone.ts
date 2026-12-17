import { ellipse, tri, tube, type PixelCanvas, type Ramp } from '../beast/pixel';
import type { FoeArt } from './types';

/**
 * Enemigos del mundo de piedra (content/worlds.ts), dibujados a 128 px: cantera, cuarzo y cueva. Mirando a la derecha,
 * pies en y ≈ 86, `walk` (0–1) anima el ciclo (rodar, cavar, volar, pisar) y `t` hace latir cristales y ojos.
 */

type Pt = readonly [number, number];
type Path = (c: CanvasRenderingContext2D) => void;

// Rampas (oscuro → claro)
/** Granito gris azulado. */
const GRANITE: Ramp = ['#26232d', '#454050', '#6a6577', '#9892a6', '#c6c1d2'];
/** Granito cálido, más viejo (coloso). */
const WARM: Ramp = ['#2b2628', '#4f4547', '#7a6d6a', '#a89a92', '#d2c6bc'];
/** Roca de cueva casi negra. */
const CAVE: Ramp = ['#14121a', '#26232f', '#3d394a', '#5a5568'];
/** Tierra de topo. */
const EARTH: Ramp = ['#2e1f16', '#52382a', '#7a5640', '#a37a58', '#caa07a'];
/** Cuarzo violeta. */
const QUARTZ: Ramp = ['#2e2466', '#5a46a8', '#8f7ae0', '#c4b4ff', '#f4eeff'];
/** Cuarzo rosa (núcleo y vetas). */
const ROSE: Ramp = ['#5a2060', '#9a3c98', '#d070c8', '#f6a8ee', '#ffe2fb'];
/** Ámbar brillante (cascos, grietas de calor, ojos). */
const AMBER: Ramp = ['#7a3a10', '#c06a1c', '#f0a030', '#ffd870', '#fff2b8'];
/** Hocico y manos de topo. */
const SNOUT: Ramp = ['#7a3a42', '#b05a64', '#e08a90', '#ffb8b8'];
/** Musgo. */
const MOSS: Ramp = ['#1f3a1c', '#356a2c', '#5a9c3c', '#8cc858'];

const GLOW = '#ffe27a';
const GLOW_HOT = '#fff6c8';
const DARK = '#14101a';
const BONE = '#e8e2d4';

const TAU = Math.PI * 2;

/** Polígono cerrado. */
const poly =
  (pts: readonly Pt[]): Path =>
  (c) => {
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
  };

/** Puntos de una roca irregular: un radio por vértice, girada `rot` y estirada (sx, sy). */
const rockPts = (cx: number, cy: number, radii: readonly number[], rot = 0, sx = 1, sy = 1): Pt[] =>
  radii.map((r, i) => {
    const a = (i / radii.length) * TAU + rot;
    return [cx + Math.cos(a) * r * sx, cy + Math.sin(a) * r * sy] as const;
  });

const rock = (cx: number, cy: number, radii: readonly number[], rot = 0, sx = 1, sy = 1): Path => poly(rockPts(cx, cy, radii, rot, sx, sy));

/** Cristal de seis caras: base en (x, y), alto h, ladeado `lean`. */
const shard = (x: number, y: number, w: number, h: number, lean = 0): Path =>
  poly([[x - w / 2, y], [x - w / 2 + lean * 0.5, y - h * 0.72], [x + lean, y - h], [x + w / 2 + lean * 0.5, y - h * 0.72], [x + w / 2, y]]);

/** Mismo punto girado `a` alrededor de (cx, cy). */
const turn = (cx: number, cy: number, dx: number, dy: number, a: number): Pt => [
  cx + dx * Math.cos(a) - dy * Math.sin(a),
  cy + dx * Math.sin(a) + dy * Math.cos(a),
];

/** Opciones de sombreado de una parte. */
const lit = (cx: number, cy: number, r: number, extra: { lightX?: number; lightY?: number; flat?: boolean; noInnerLine?: boolean } = {}) => ({ cx, cy, r, ...extra });

/** Ojo brillante con pupila: dos píxeles de luz. */
const glowEye = (pc: PixelCanvas, x: number, y: number, w = 3, hex = GLOW) => {
  pc.dot(x - w / 2, y - 1, hex, w, 2);
  pc.dot(x - w / 2 + 0.5, y - 1, GLOW_HOT, 1, 1);
};

/** Pintas de musgo sobre la roca. */
const mossPatch = (pc: PixelCanvas, x: number, y: number, rx: number, ry: number) =>
  pc.part(ellipse(x, y, rx, ry), MOSS, lit(x, y, rx, { noInnerLine: true }));

// ---------------------------------------------------------------------------------------------------------------
// Guijarro: piedra redonda con cara que rueda sin parar (girar el dibujo entero = rodar).
// ---------------------------------------------------------------------------------------------------------------
const PEBBLE_R = [20, 17.5, 21, 18.5, 20.5, 17, 21, 18, 20.5, 18.5];

function drawPebble(pc: PixelCanvas, walk: number | undefined) {
  const a = walk === undefined ? 0.35 : walk * TAU * 0.25;
  const cx = 46;
  const cy = 66;
  // Estela de polvo detrás cuando rueda
  if (walk !== undefined) {
    pc.dot(12, 81, EARTH[3], 4, 1.5);
    pc.dot(8, 76, EARTH[2], 3, 1.5);
    pc.dot(15, 85, EARTH[2], 5, 1.5);
  }
  pc.part(rock(cx, cy, PEBBLE_R, a), GRANITE, lit(cx, cy, 21));
  // Grietas y cuarzo giran con la piedra
  const crack = [[-12, -6], [-6, -2], [-8, 4], [-2, 9]].map(([dx, dy]) => turn(cx, cy, dx, dy, a));
  pc.line(crack, GRANITE[0]);
  pc.line([[6, -13], [10, -8], [8, -3]].map(([dx, dy]) => turn(cx, cy, dx, dy, a)), GRANITE[1]);
  const q = [[-5, -16], [-2, -22], [2, -16]].map(([dx, dy]) => turn(cx, cy, dx, dy, a + 0.2));
  pc.part(poly(q), QUARTZ, lit(q[1][0], q[1][1], 5, { noInnerLine: true }));
  // Cara: se queda mirando al frente, con ceño de bicho que embiste
  pc.part(ellipse(56, 62, 4, 4.4), ['#d8d2c8', '#f2ede2'], lit(56, 62, 4, { flat: true, noInnerLine: true }));
  pc.part(ellipse(67, 63, 3.6, 4.2), ['#d8d2c8', '#f2ede2'], lit(67, 63, 4, { flat: true, noInnerLine: true }));
  pc.dot(57.5, 62, DARK, 2.4, 3);
  pc.dot(68, 63, DARK, 2.4, 3);
  pc.line([[51, 57], [60, 60]], GRANITE[0]);
  pc.line([[71, 58], [63, 61]], GRANITE[0]);
  pc.dot(54, 72, GRANITE[0], 10, 1);
}

// ---------------------------------------------------------------------------------------------------------------
// Topo minero: garras enormes para cavar, casco con lámpara y tierra en la espalda.
// ---------------------------------------------------------------------------------------------------------------
function drawMole(pc: PixelCanvas, walk: number | undefined) {
  const s = walk === undefined ? 0 : Math.sin(walk * TAU);
  const c = walk === undefined ? 0 : Math.cos(walk * TAU);
  const bob = walk === undefined ? 0 : Math.abs(s) * 1.5;
  // Cola y patas traseras
  pc.part(tube(24, 74 - bob, 17, 72, 13, 65, 2.4, 0.8), SNOUT, lit(18, 70, 6, { noInnerLine: true }));
  pc.part(ellipse(30 - c * 3, 83, 6, 4), EARTH, lit(30, 82, 6));
  pc.part(ellipse(40 + c * 3, 83.5, 6, 3.5), EARTH, lit(40, 82, 6));
  // Brazo lejano
  pc.part(tube(58, 72 - bob, 64 - s * 3, 78, 72 - s * 4, 82, 5, 4), EARTH, lit(64, 76, 8));
  // Cuerpo
  pc.part(ellipse(44, 68 - bob, 23, 16), EARTH, lit(44, 66, 24));
  pc.part(ellipse(40, 76 - bob, 14, 7), ['#7a5640', '#a37a58', '#caa07a'], lit(40, 74, 14, { noInnerLine: true }));
  // Tierra y cantos sobre el lomo
  pc.part(ellipse(30, 55 - bob, 6, 3.5), EARTH, lit(30, 54, 6));
  pc.part(rock(44, 53 - bob, [4, 3, 4, 3, 4, 3]), GRANITE, lit(44, 53, 4));
  // Hocico largo y rosado
  pc.part(ellipse(64, 66 - bob, 11, 9.5), EARTH, lit(64, 64, 11));
  pc.part(tri(68, 60 - bob, 88, 69 - bob, 68, 75 - bob), SNOUT, lit(76, 67, 10));
  pc.dot(85, 67 - bob, '#3a1a22', 3, 3);
  pc.dot(86, 67 - bob, '#ffd0d0', 1, 1);
  pc.line([[75, 70 - bob], [88, 74 - bob]], EARTH[0]);
  pc.line([[74, 66 - bob], [90, 62 - bob]], EARTH[0]);
  // Casco con lámpara
  pc.part(ellipse(58, 57 - bob, 12, 7), AMBER, lit(56, 54, 12));
  pc.part(ellipse(58, 61 - bob, 14, 2), AMBER, lit(58, 60, 14, { noInnerLine: true }));
  pc.part(ellipse(69, 56 - bob, 3.4, 3), ['#fff0a0', '#fffae0'], lit(69, 56, 3, { flat: true }));
  pc.dot(73, 54 - bob, GLOW_HOT, 3, 1);
  pc.dot(74, 57 - bob, GLOW, 3, 1);
  // Ojo diminuto
  pc.dot(66, 64 - bob, DARK, 2, 2);
  pc.dot(66, 64 - bob, '#fff', 1, 1);
  // Brazo cercano con garras de pala
  const hx = 74 + s * 5;
  const hy = 82 - Math.max(0, c) * 3;
  pc.part(tube(55, 72 - bob, 66 + s * 3, 80, hx, hy, 6.5, 5), EARTH, lit(66, 77, 9));
  pc.part(ellipse(hx + 1, hy, 6, 5), SNOUT, lit(hx, hy - 1, 6));
  for (const k of [-1, 0, 1]) {
    const bx = hx + 4 + k * 0.5;
    const by = hy + k * 4.2;
    pc.part(poly([[bx - 2, by - 2], [bx + 11, by + k * 1.5 + 1], [bx - 2, by + 2.2]]), GRANITE, lit(bx + 3, by, 6, { noInnerLine: true }));
  }
  // Terrones al cavar
  if (walk !== undefined) {
    pc.dot(hx + 6, hy + 7 - Math.abs(s) * 4, EARTH[3], 2, 2);
    pc.dot(hx + 11, hy + 3, EARTH[2], 2, 2);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Murciélago de cuarzo: alas de membrana con cristales, orejas grandes y colmillos; aletea y ataca en picado.
// ---------------------------------------------------------------------------------------------------------------
function drawBat(pc: PixelCanvas, walk: number | undefined, t: number) {
  const f = walk === undefined ? 0.2 : Math.sin(walk * TAU);
  const dy = walk === undefined ? 0 : -Math.abs(f) * 1.5 + 2;
  const S: Pt = [47, 54];
  const wing = (tx: number, ty: number, ramp: Ramp) => {
    const B: Pt = [S[0] + (tx > S[0] ? 9 : -9), S[1] + 14];
    const q = (k: number): Pt => [tx + (B[0] - tx) * k - (tx > S[0] ? 6 : -6) * 0.5, ty + (B[1] - ty) * k + 5];
    const pts: Pt[] = [S, [tx, ty], q(0.34), [q(0.34)[0] + (tx > S[0] ? -2 : 2), q(0.34)[1] + 5], q(0.68), [q(0.68)[0] + (tx > S[0] ? -1 : 1), q(0.68)[1] + 5], B];
    pc.part(poly(pts.map(([x, y]) => [x, y + dy] as const)), ramp, lit((S[0] + tx) / 2, (S[1] + ty) / 2 + dy, 24, { lightY: -0.8 }));
    // Hueso del ala con cristales en el borde
    pc.line([[S[0], S[1] + dy], [tx, ty + dy]], QUARTZ[3]);
    for (const u of [0.5, 0.78]) {
      const px = S[0] + (tx - S[0]) * u;
      const py = S[1] + (ty - S[1]) * u + dy;
      pc.part(shard(px, py + 1, 3.4, 8, tx > S[0] ? 1 : -1), QUARTZ, lit(px, py - 3, 4, { noInnerLine: true }));
    }
  };
  const tipY = 40 - f * 24;
  wing(26, tipY + 4, ['#1e1a38', '#34305c', '#4c4682']);
  // Cuerpo, patas colgando y cola
  pc.part(ellipse(47, 60 + dy, 8.5, 11), CAVE, lit(47, 58 + dy, 11));
  pc.part(ellipse(48, 63 + dy, 5, 6), ['#3d394a', '#5a5568', '#7a7490'], lit(48, 62 + dy, 5, { noInnerLine: true }));
  pc.part(tri(44, 70 + dy, 47, 80 + dy, 49, 70 + dy), CAVE, lit(47, 74 + dy, 4));
  pc.part(tri(49, 70 + dy, 53, 79 + dy, 53, 69 + dy), CAVE, lit(52, 74 + dy, 4));
  // Cabeza, orejas y hocico
  pc.part(tri(52, 49 + dy, 54, 34 + dy, 59, 47 + dy), CAVE, lit(55, 42 + dy, 8));
  pc.part(tri(60, 47 + dy, 66, 34 + dy, 67, 50 + dy), CAVE, lit(64, 42 + dy, 8));
  pc.part(tri(54, 46 + dy, 56, 38 + dy, 58, 46 + dy), ROSE, lit(56, 42 + dy, 4, { noInnerLine: true }));
  pc.part(ellipse(60, 54 + dy, 10, 8.5), CAVE, lit(58, 51 + dy, 10));
  pc.part(ellipse(68, 58 + dy, 5.5, 4), ['#3d394a', '#5a5568', '#7a7490'], lit(67, 56 + dy, 5));
  // Colmillos de cuarzo
  pc.part(tri(65, 60 + dy, 66.5, 67 + dy, 68, 60 + dy), ['#d8d0f0', '#f4eeff'], lit(66.5, 63 + dy, 3, { flat: true, noInnerLine: true }));
  pc.part(tri(69, 60 + dy, 70.5, 66 + dy, 72, 60 + dy), ['#d8d0f0', '#f4eeff'], lit(70.5, 63 + dy, 3, { flat: true, noInnerLine: true }));
  // Ojos que centellean
  glowEye(pc, 60, 52 + dy, 3, t % 2 > 1.8 ? '#ff9ad8' : '#ff6ac8');
  glowEye(pc, 66, 53 + dy, 2.5, '#ff6ac8');
  wing(70, tipY - 2, ['#2a2450', '#4a4380', '#7a70b8']);
}

// ---------------------------------------------------------------------------------------------------------------
// Geoda viviente: roca cerrada con una boca abierta llena de cristales; también brotan cristales a su alrededor.
// ---------------------------------------------------------------------------------------------------------------
function drawGeode(pc: PixelCanvas, walk: number | undefined, t: number) {
  const s = walk === undefined ? 0 : Math.sin(walk * TAU);
  const pulse = 0.5 + 0.5 * Math.sin(t * 4);
  const dy = walk === undefined ? 0 : -Math.abs(s) * 1.5;
  // Cristales que ya ha plantado alrededor del suelo
  for (const [x, h, l] of [[14, 14, -2], [24, 20, -1], [82, 18, 2], [72, 12, 1]] as const) {
    pc.part(shard(x, 86, 6.5, h, l), QUARTZ, lit(x, 80 - h / 2, 8));
  }
  // Patas cortas de roca
  pc.part(rock(34 - s * 2.5, 82, [6, 5, 6.5, 5], 0.4, 1, 0.8), GRANITE, lit(34, 82, 6));
  pc.part(rock(64 + s * 2.5, 82, [6, 5, 6.5, 5], 0.9, 1, 0.8), GRANITE, lit(64, 82, 6));
  pc.part(rock(50 + s * 2.5, 83, [5, 4, 5.5, 4], 0.1, 1, 0.8), GRANITE, lit(50, 83, 5));
  // Cáscara
  const shell = rockPts(48, 62 + dy, [30, 27, 29, 26, 30, 27, 29, 26, 30, 27, 29, 26], 0.15, 1, 0.78);
  pc.part(poly(shell), GRANITE, lit(46, 54 + dy, 32));
  pc.line([[24, 70 + dy], [30, 76 + dy], [27, 82 + dy]], GRANITE[0]);
  pc.line([[76, 74 + dy], [70, 79 + dy]], GRANITE[0]);
  // Boca abierta de la geoda con cristales dentro
  pc.part(ellipse(46, 52 + dy, 20, 12, -0.12), ['#1c1440', '#2e2466', '#3a2f80'], lit(46, 50 + dy, 20, { noInnerLine: true }));
  const cry: readonly [number, number, number, number][] = [[32, 56, 5, 14], [38, 58, 6, 20], [46, 58, 7, 24], [54, 58, 6, 19], [60, 56, 5, 13]];
  cry.forEach(([x, y, w, h], i) => {
    const lean = (x - 46) * 0.25;
    pc.part(shard(x, y + dy, w, h + pulse * 2, lean), i === 2 ? ROSE : QUARTZ, lit(x, y - h / 2 + dy, h * 0.6, { noInnerLine: i % 2 === 1 }));
  });
  pc.dot(44, 40 + dy - pulse, '#ffffff', 1, 2);
  // Cara en la cáscara, a la derecha
  pc.part(poly([[62, 58 + dy], [74, 56 + dy], [76, 61 + dy], [64, 63 + dy]]), CAVE, lit(69, 59 + dy, 7, { noInnerLine: true }));
  glowEye(pc, 66, 59 + dy, 3, '#ff6ac8');
  glowEye(pc, 73, 58.5 + dy, 2.5, '#ff6ac8');
  pc.line([[62, 55 + dy], [68, 57 + dy]], GRANITE[0]);
  pc.line([[70, 54 + dy], [76, 56 + dy]], GRANITE[0]);
  // Veta de ámbar en la cáscara
  pc.line([[58, 72 + dy], [64, 70 + dy], [68, 74 + dy]], AMBER[2]);
}

// ---------------------------------------------------------------------------------------------------------------
// Gólem de roca: bloque macizo con brazos alzados (se prepara para pisotear) y grieta de calor en el pecho.
// ---------------------------------------------------------------------------------------------------------------
function drawGolem(pc: PixelCanvas, walk: number | undefined, t: number) {
  const s = walk === undefined ? 0 : Math.sin(walk * TAU);
  const lift = walk === undefined ? 0 : s * 5;
  const bob = walk === undefined ? 0 : Math.abs(s) * 1.5;
  // Pierna lejana
  pc.part(rock(37 + s * 3, 76, [10, 8.5, 10.5, 9, 10, 8.5], 0.3, 1, 1.1), GRANITE, lit(37, 74, 11));
  // Brazo lejano, alzado
  pc.part(tube(36, 50 - bob, 28, 38 - lift, 25, 26 - lift, 6, 7), GRANITE, lit(28, 38, 9));
  pc.part(rock(24, 22 - lift, [9.5, 8, 10, 8.5, 9.5, 8], 0.2), GRANITE, lit(22, 19 - lift, 10));
  // Torso
  pc.part(rock(48, 52 - bob, [22, 19, 23, 20, 22, 19, 23, 20, 22, 19], 0.2, 1.05, 0.95), GRANITE, lit(44, 46 - bob, 24));
  pc.line([[40, 44 - bob], [46, 50 - bob], [43, 56 - bob], [50, 62 - bob]], GRANITE[0]);
  pc.line([[52, 58 - bob], [58, 54 - bob]], AMBER[1]);
  pc.line([[46, 50 - bob], [52, 56 - bob], [49, 62 - bob]], t % 1 < 0.5 ? AMBER[3] : AMBER[2]);
  pc.line([[58, 54 - bob], [64, 56 - bob]], AMBER[1]);
  mossPatch(pc, 34, 40 - bob, 5, 2.4);
  // Cabeza hundida entre los hombros
  pc.part(rock(54, 33 - bob, [8.5, 7, 9, 7.5, 8.5, 7], 0.4, 1.15, 0.9), GRANITE, lit(52, 31 - bob, 9));
  pc.part(poly([[53, 33 - bob], [64, 31.5 - bob], [64, 35 - bob], [54, 36 - bob]]), CAVE, lit(58, 33, 6, { noInnerLine: true }));
  glowEye(pc, 60, 33.5 - bob, 4, AMBER[3]);
  // Pierna cercana
  pc.part(rock(58 - s * 3, 76, [11, 9, 11.5, 9.5, 11, 9], 0.8, 1, 1.1), GRANITE, lit(56, 73, 12));
  pc.line([[54 - s * 3, 70], [58 - s * 3, 76]], GRANITE[0]);
  pc.dot(50 - s * 3, 84, GRANITE[0], 18, 1);
  // Brazo cercano, alzado hacia delante
  pc.part(tube(62, 48 - bob, 72, 40 + lift, 74, 28 + lift, 6.5, 8), GRANITE, lit(70, 38, 10));
  pc.part(rock(76, 22 + lift, [11, 9, 11.5, 9.5, 11, 9, 11.5], 0.1), GRANITE, lit(73, 19 + lift, 12));
  pc.line([[72, 19 + lift], [78, 24 + lift], [75, 29 + lift]], GRANITE[0]);
  pc.dot(70, 17 + lift, GRANITE[4], 2, 1);
}

// ---------------------------------------------------------------------------------------------------------------
// Rey Gárgola: gárgola agazapada con alas de piedra, corona de cristales y garras (muros que encierran).
// ---------------------------------------------------------------------------------------------------------------
function drawGargoyle(pc: PixelCanvas, walk: number | undefined, t: number) {
  const s = walk === undefined ? 0 : Math.sin(walk * TAU);
  const bob = walk === undefined ? 0 : Math.abs(s) * 1.6;
  const flap = walk === undefined ? 0 : s * 3;
  // Ala trasera (lejana)
  const wingBack: Pt[] = [[40, 44], [18, 18 - flap], [8, 8 - flap], [16, 34], [6, 38 - flap / 2], [18, 50], [12, 58], [30, 60]];
  pc.part(poly(wingBack), CAVE, lit(22, 38, 30));
  pc.line([[40, 44], [16, 14 - flap]], GRANITE[2]);
  pc.line([[40, 46], [12, 36]], GRANITE[1]);
  // Cola con punta de cristal
  pc.part(tube(30, 72, 14, 78, 8, 64, 5, 2), GRANITE, lit(18, 72, 9));
  pc.part(shard(8, 68, 5, 11, -1), QUARTZ, lit(8, 62, 6, { noInnerLine: true }));
  // Pierna lejana
  pc.part(rock(36 + s * 2, 78, [8, 7, 8.5, 7, 8, 7], 0.3, 1, 1.15), GRANITE, lit(36, 76, 9));
  // Ala cercana
  const wingNear: Pt[] = [[44, 46], [32, 10 - flap], [22, 2 - flap], [34, 28], [22, 26 - flap / 2], [38, 42], [30, 54], [48, 56]];
  pc.part(poly(wingNear), GRANITE, lit(32, 32, 32));
  pc.line([[44, 46], [30, 8 - flap]], GRANITE[4]);
  pc.line([[44, 48], [26, 28]], GRANITE[3]);
  pc.line([[40, 42], [34, 30]], GRANITE[0]);
  // Cuerpo agazapado y musculoso
  pc.part(rock(50, 62 - bob, [20, 17, 21, 18, 20, 17, 21, 18, 20, 17], 0.5, 1, 0.95), GRANITE, lit(46, 54 - bob, 24));
  pc.part(ellipse(54, 68 - bob, 11, 8), GRANITE, lit(52, 65 - bob, 11, { noInnerLine: true }));
  pc.line([[42, 56 - bob], [48, 62 - bob], [44, 70 - bob]], GRANITE[0]);
  pc.line([[56, 58 - bob], [62, 62 - bob]], GRANITE[1]);
  // Pierna cercana
  pc.part(rock(56 - s * 2, 78, [10, 8.5, 10.5, 9, 10, 8.5], 0.6, 1, 1.1), GRANITE, lit(54, 75, 11));
  for (const k of [0, 1, 2]) pc.part(tri(52 - s * 2 + k * 5, 84, 54 - s * 2 + k * 5, 90, 57 - s * 2 + k * 5, 84), GRANITE, lit(54, 87, 3, { noInnerLine: true }));
  // Brazo con garras al frente
  pc.part(tube(62, 56 - bob, 74, 66 - bob, 76, 78 + s, 6, 5), GRANITE, lit(72, 66, 9));
  pc.part(ellipse(77, 80 + s, 6, 4.5), GRANITE, lit(76, 78, 6));
  for (const k of [0, 1, 2]) pc.part(tri(79 + k * 1.5, 77 + k * 3 + s, 88, 82 + k * 2 + s, 79 + k * 1.5, 80 + k * 3 + s), ['#6a6577', '#c6c1d2', '#ffffff'], lit(84, 80, 4, { flat: true, noInnerLine: true }));
  // Cabeza con cuernos y corona
  pc.part(tube(60, 40 - bob, 56, 30, 58, 22, 3, 1), GRANITE, lit(58, 30, 6));
  pc.part(rock(64, 46 - bob, [11, 9, 11.5, 9.5, 11, 9, 11.5, 9.5], 0.2, 1.1, 0.95), GRANITE, lit(61, 43 - bob, 12));
  pc.part(tube(54, 42 - bob, 48, 34, 49, 26, 3.2, 1), GRANITE, lit(49, 34, 7));
  pc.part(ellipse(72, 50 - bob, 6.5, 5), GRANITE, lit(70, 48 - bob, 6));
  pc.line([[67, 54 - bob], [76, 54 - bob]], GRANITE[0]);
  for (const x of [68, 71.5, 75]) pc.part(tri(x - 1.2, 54 - bob, x, 59 - bob, x + 1.2, 54 - bob), [BONE, '#ffffff'], lit(x, 56, 2, { flat: true, noInnerLine: true }));
  glowEye(pc, 64, 44 - bob, 4, '#ff7a4a');
  glowEye(pc, 71, 46 - bob, 3, '#ff7a4a');
  pc.line([[60, 40 - bob], [68, 43 - bob]], GRANITE[0]);
  // Corona de cristales
  for (const [x, h, l] of [[58, 12, -2], [63, 17, 0], [68, 13, 2]] as const) {
    pc.part(shard(x, 38 - bob, 4.5, h, l), AMBER, lit(x, 34 - bob, 7, { noInnerLine: x !== 63 }));
  }
  pc.dot(63, 23 - bob + Math.sin(t * 5), GLOW_HOT, 1, 1);
}

// ---------------------------------------------------------------------------------------------------------------
// Coloso de Granito: gigante de bloques con puños enormes, musgo, grietas de calor y rocas flotando a su alrededor.
// ---------------------------------------------------------------------------------------------------------------
function drawColossus(pc: PixelCanvas, walk: number | undefined, t: number) {
  const s = walk === undefined ? 0 : Math.sin(walk * TAU);
  const bob = walk === undefined ? 0 : Math.abs(s) * 1.5;
  const lift = walk === undefined ? 0 : s * 5;
  // Rocas flotantes (la jaula)
  for (let i = 0; i < 4; i++) {
    const a = t * 1.2 + (i * TAU) / 4;
    const x = 48 + Math.cos(a) * 44;
    const y = 36 + Math.sin(a) * 12 - 10;
    pc.part(rock(x, y, [4.5, 3.5, 5, 3.8, 4.5, 3.6], i), WARM, lit(x, y, 5));
  }
  // Pierna lejana
  pc.part(poly([[26, 62], [46, 62], [46, 86], [24 + s * 2, 86]]), WARM, lit(34, 70, 16));
  // Brazo lejano, colgando hacia el suelo
  pc.part(tube(18, 38 - bob, 8, 56, 8, 70, 10, 11), WARM, lit(10, 52, 18));
  pc.part(rock(8, 76, [13, 11, 14, 11.5, 13, 11], 0.3), WARM, lit(5, 72, 15));
  pc.line([[3, 70], [8, 76], [4, 82]], WARM[0]);
  // Torso: bloque ancho
  pc.part(poly([[22, 36 - bob], [38, 26 - bob], [64, 26 - bob], [80, 38 - bob], [76, 66 - bob], [60, 72 - bob], [36, 72 - bob], [20, 62 - bob]]), WARM, lit(46, 42 - bob, 36));
  // Placas de roca y grietas de calor
  pc.line([[30, 38 - bob], [40, 44 - bob], [36, 54 - bob], [44, 62 - bob]], WARM[0]);
  pc.line([[62, 34 - bob], [58, 44 - bob], [66, 52 - bob], [60, 64 - bob]], WARM[0]);
  pc.line([[44, 46 - bob], [50, 52 - bob], [47, 60 - bob], [54, 66 - bob]], AMBER[2]);
  pc.line([[58, 44 - bob], [66, 52 - bob]], AMBER[1]);
  pc.line([[26, 50 - bob], [30, 46 - bob]], WARM[4]);
  mossPatch(pc, 30, 36 - bob, 8, 3);
  mossPatch(pc, 66, 68 - bob, 6, 2.4);
  // Hombros de peñasco
  pc.part(rock(22, 36 - bob, [13, 11, 14, 11.5, 13, 11], 0.5), WARM, lit(19, 32 - bob, 14));
  pc.part(rock(78, 34 - bob, [14, 12, 14.5, 12, 14, 12], 0.2), WARM, lit(74, 30 - bob, 15));
  mossPatch(pc, 20, 28 - bob, 6, 2.2);
  // Cabeza pequeña con visor
  pc.part(poly([[40, 28 - bob], [44, 14 - bob], [62, 14 - bob], [66, 28 - bob]]), WARM, lit(52, 20 - bob, 14));
  pc.part(poly([[48, 20 - bob], [66, 18 - bob], [66, 23 - bob], [49, 24 - bob]]), CAVE, lit(58, 21, 8, { noInnerLine: true }));
  glowEye(pc, 61, 21.5 - bob, 5, AMBER[3]);
  glowEye(pc, 53, 22.5 - bob, 3, AMBER[2]);
  // Pierna cercana
  pc.part(poly([[48, 62], [72, 62], [74, 86], [48 - s * 2, 86]]), WARM, lit(58, 72, 18));
  pc.line([[52, 70], [58, 76], [54, 84]], WARM[0]);
  pc.dot(50, 86, WARM[0], 24, 1);
  // Brazo cercano, alzado para el puñetazo
  pc.part(tube(74, 40 - bob, 90, 42 + lift, 86, 22 + lift, 9, 11), WARM, lit(84, 38, 16));
  pc.part(rock(86, 12 + lift, [15, 12.5, 15.5, 13, 15, 12.5, 15.5], 0.4), WARM, lit(82, 8 + lift, 17));
  pc.line([[78, 8 + lift], [84, 14 + lift], [80, 20 + lift]], WARM[0]);
  pc.line([[88, 6 + lift], [92, 12 + lift]], WARM[0]);
  pc.dot(80, 4 + lift, WARM[4], 3, 1);
  mossPatch(pc, 90, 40 - bob, 5, 2);
}

// ---------------------------------------------------------------------------------------------------------------
// Gólmorak, el Coloso de Cuarzo: torre de cristal con corona de espigas, núcleo rosa que late, puños de cuarzo y
// esquirlas que orbitan (esquirlas, lluvia de rocas, puñetazos).
// ---------------------------------------------------------------------------------------------------------------
function drawGolmorak(pc: PixelCanvas, walk: number | undefined, t: number) {
  const s = walk === undefined ? 0 : Math.sin(walk * TAU);
  const bob = walk === undefined ? 0 : Math.abs(s) * 1.5;
  const lift = walk === undefined ? 0 : s * 5;
  const beat = 0.5 + 0.5 * Math.sin(t * 5);
  // Esquirlas que orbitan (detrás)
  for (let i = 0; i < 6; i++) {
    const a = t * 1.1 + (i * TAU) / 6;
    const x = 48 + Math.cos(a) * 54;
    const y = 34 + Math.sin(a) * 18 - 4;
    if (Math.sin(a) > 0) continue;
    pc.part(shard(x, y + 6, 5, 12, Math.cos(a) * 2), i % 2 ? QUARTZ : ROSE, lit(x, y, 7));
  }
  // Espigas de cristal en la espalda
  for (const [x, y, h, l] of [[26, 34, 30, -8], [18, 44, 24, -9], [34, 28, 34, -5], [14, 56, 18, -8]] as const) {
    pc.part(shard(x, y - bob, 8, h, l), QUARTZ, lit(x, y - h / 2 - bob, h * 0.6));
  }
  // Pierna lejana
  pc.part(poly([[26, 64], [46, 64], [46, 86], [24 + s * 2, 86]]), QUARTZ, lit(34, 72, 16));
  // Brazo lejano
  pc.part(tube(20, 38 - bob, 8, 54, 8, 68, 10, 11), QUARTZ, lit(10, 52, 18));
  pc.part(rock(8, 74, [13, 10, 14, 11, 13, 10], 0.3), QUARTZ, lit(5, 70, 15));
  for (const [x, l] of [[2, -2], [8, 0], [14, 2]] as const) pc.part(shard(x, 84, 5, 11, l), ROSE, lit(x, 78, 6, { noInnerLine: true }));
  // Torso de cristal facetado
  pc.part(poly([[22, 36 - bob], [38, 24 - bob], [62, 24 - bob], [78, 36 - bob], [74, 64 - bob], [58, 74 - bob], [38, 74 - bob], [22, 62 - bob]]), QUARTZ, lit(44, 40 - bob, 38));
  // Facetas
  pc.line([[38, 24 - bob], [34, 50 - bob], [38, 74 - bob]], QUARTZ[1]);
  pc.line([[62, 24 - bob], [64, 48 - bob], [58, 74 - bob]], QUARTZ[1]);
  pc.line([[40, 26 - bob], [46, 38 - bob]], QUARTZ[4]);
  pc.line([[24, 40 - bob], [30, 56 - bob]], QUARTZ[3]);
  // Núcleo de cuarzo rosa que late
  pc.part(poly([[50, 40 - bob], [58, 50 - bob], [50, 62 - bob], [42, 50 - bob]]), ROSE, lit(50, 48 - bob, 12 + beat * 2, { lightY: -0.2 }));
  pc.dot(46, 46 - bob, ROSE[4], 2, 3);
  pc.dot(50, 44 - bob - beat, '#ffffff', 1, 1);
  // Hombros con cristales
  pc.part(rock(22, 34 - bob, [13, 11, 14, 11.5, 13, 11], 0.5), QUARTZ, lit(19, 30 - bob, 14));
  pc.part(rock(78, 34 - bob, [14, 12, 14.5, 12, 14, 12], 0.2), QUARTZ, lit(74, 30 - bob, 15));
  for (const [x, y, h, l] of [[18, 28, 22, -3], [26, 26, 16, 2], [74, 26, 20, 1], [84, 30, 18, 4]] as const) {
    pc.part(shard(x, y - bob, 6, h, l), x < 50 ? ROSE : QUARTZ, lit(x, y - h / 2 - bob, h * 0.6, { noInnerLine: true }));
  }
  // Cabeza con corona de espigas
  pc.part(poly([[40, 26 - bob], [42, 12 - bob], [62, 12 - bob], [66, 26 - bob]]), QUARTZ, lit(52, 18 - bob, 14));
  for (const [x, h, l] of [[40, 22, -5], [46, 32, -2], [52, 38, 0], [58, 30, 2], [64, 20, 5]] as const) {
    pc.part(shard(x, 13 - bob, 6, h, l), x === 52 ? ROSE : QUARTZ, lit(x, 13 - h / 2 - bob, h * 0.6, { noInnerLine: x !== 52 }));
  }
  pc.part(poly([[48, 18 - bob], [66, 17 - bob], [66, 22 - bob], [49, 23 - bob]]), ['#14102a', '#241c48'], lit(58, 20, 8, { noInnerLine: true }));
  glowEye(pc, 61, 20 - bob, 5, ROSE[3]);
  glowEye(pc, 53, 21 - bob, 3, ROSE[2]);
  // Pierna cercana
  pc.part(poly([[48, 64], [72, 64], [74, 86], [48 - s * 2, 86]]), QUARTZ, lit(58, 74, 18));
  pc.line([[52, 70], [60, 76], [56, 84]], QUARTZ[1]);
  pc.dot(50, 86, QUARTZ[0], 24, 1);
  // Brazo cercano alzado con puño de cuarzo
  pc.part(tube(74, 40 - bob, 90, 42 + lift, 86, 22 + lift, 9, 11), QUARTZ, lit(84, 38, 16));
  pc.part(rock(86, 12 + lift, [15, 12.5, 15.5, 13, 15, 12.5, 15.5], 0.4), QUARTZ, lit(82, 8 + lift, 17));
  for (const [x, l] of [[78, -3], [84, -1], [90, 2], [96, 4]] as const) {
    pc.part(shard(x, 6 + lift, 5.5, 14, l), ROSE, lit(x, -1 + lift, 7, { noInnerLine: true }));
  }
  pc.dot(80, 10 + lift, QUARTZ[4], 3, 1);
  // Esquirlas que orbitan (delante)
  for (let i = 0; i < 6; i++) {
    const a = t * 1.1 + (i * TAU) / 6;
    if (Math.sin(a) <= 0) continue;
    const x = 48 + Math.cos(a) * 54;
    const y = 34 + Math.sin(a) * 18 - 4;
    pc.part(shard(x, y + 6, 5.5, 13, Math.cos(a) * 2), i % 2 ? QUARTZ : ROSE, lit(x, y, 8));
  }
}

export const STONE_FOES: Record<string, FoeArt> = {
  st_pebble: { height: 20, draw: (pc, walk) => drawPebble(pc, walk) },
  st_mole: { height: 20, draw: (pc, walk) => drawMole(pc, walk) },
  st_bat: { height: 22, draw: drawBat },
  st_geode: { height: 30, draw: drawGeode },
  st_golem: { height: 32, draw: drawGolem },
  st_gargoyle: { height: 54, draw: drawGargoyle },
  st_colossus: { height: 54, draw: drawColossus },
  st_golmorak: { height: 54, draw: drawGolmorak },
};
