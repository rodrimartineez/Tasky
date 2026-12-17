import { ellipse, PixelCanvas, tri, tube, type PartOptions, type Ramp } from '../beast/pixel';
import type { FoeArt } from './types';

/**
 * Enemigos del mundo eléctrico (content/worlds.ts), dibujados a 128 px en el espacio de diseño de 96×96, mirando a la
 * derecha y con los pies en y ≈ 86. `walk` (0–1) anima un ciclo de andar/volar/flotar; sin él, reposo.
 */

type Pt = readonly [number, number];
type Path = (c: CanvasRenderingContext2D) => void;

/** Lápiz que desplaza el dibujo en vertical (para lo que flota y se balancea). */
interface Pen {
  part(path: Path, ramp: Ramp, o: PartOptions): void;
  line(pts: readonly Pt[], hex: string): void;
  dot(x: number, y: number, hex: string, w?: number, h?: number): void;
}
const lift = (pc: PixelCanvas, dy: number): Pen => ({
  part: (path, ramp, o) => pc.part((c) => (c.translate(0, dy), path(c)), ramp, { ...o, cy: o.cy + dy }),
  line: (pts, hex) => pc.line(pts.map(([x, y]) => [x, y + dy] as const), hex),
  dot: (x, y, hex, w = 1, h = 1) => pc.dot(x, y + dy, hex, w, h),
});

// Rampas (de oscuro a claro).
/** Metal azulado de las carcasas. */
const STEEL: Ramp = ['#1c2036', '#343c60', '#56628f', '#8794c0', '#c2cdee'];
/** Armadura oscura de los jefes. */
const NAVY: Ramp = ['#10132a', '#212849', '#37416e', '#56639a', '#8493c8'];
/** Amarillo eléctrico: chispas, ojos, bobinas. */
const GOLD: Ramp = ['#7a4a00', '#c47f00', '#ffbf14', '#ffe04d', '#fff6b0'];
/** Violeta de tormenta. */
const VIO: Ramp = ['#241046', '#43217f', '#7040c0', '#a279ee', '#d5bbff'];
/** Cobre de las bobinas. */
const COPPER: Ramp = ['#3d1a0c', '#7a3418', '#bd5f28', '#e8934f', '#ffc794'];
/** Nubarrones. */
const CLOUD: Ramp = ['#1c1a33', '#34305a', '#524c88', '#7a74b4', '#a8a2d8'];
/** Blanco azulado: córneas y núcleos. */
const GLOW: Ramp = ['#c7d2f5', '#e6ecff', '#ffffff'];
const BOLT = '#ffe85a';
const BOLT_CORE = '#ffffff';
const INK = '#120a1c';

const W = (walk: number | undefined) => (walk === undefined ? 0 : Math.sin(walk * Math.PI * 2));
const rnd = (i: number, s: number) => {
  const v = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

const poly = (pts: readonly Pt[]): Path => (c) => {
  c.moveTo(pts[0][0], pts[0][1]);
  for (const [x, y] of pts.slice(1)) c.lineTo(x, y);
  c.closePath();
};

/** Estrella de n puntas (chispas). */
const star = (cx: number, cy: number, n: number, r0: number, r1: number, rot = 0): Path => (c) => {
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n;
    const r = i % 2 ? r0 : r1;
    c[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  c.closePath();
};

/** Engranaje de dientes planos. */
const gear = (cx: number, cy: number, n: number, r0: number, r1: number, rot = 0): Path => (c) => {
  const w = (Math.PI * 2) / n;
  for (let i = 0; i < n; i++) {
    const a = rot + i * w;
    for (const [k, r] of [[-0.5, r0], [-0.28, r1], [0.28, r1], [0.5, r0]] as const) {
      c[i || k > -0.5 ? 'lineTo' : 'moveTo'](cx + Math.cos(a + k * w) * r, cy + Math.sin(a + k * w) * r);
    }
  }
  c.closePath();
};

/** Anillo (o su mitad inferior si `half`), de grosor th. */
const ring = (cx: number, cy: number, rx: number, ry: number, th: number, half = false): Path => (c) => {
  c.ellipse(cx, cy, rx, ry, 0, 0, half ? Math.PI : Math.PI * 2);
  c.moveTo(cx + rx - th, cy);
  c.ellipse(cx, cy, rx - th, ry - th * 0.6, 0, half ? Math.PI : Math.PI * 2, 0, true);
};

/** Rayo quebrado de (x0,y0) a (x1,y1): trazo amarillo con el núcleo blanco. */
function zap(P: Pen, x0: number, y0: number, x1: number, y1: number, amp: number, n: number, seed: number) {
  const pts: Pt[] = [];
  const nx = -(y1 - y0) / Math.hypot(x1 - x0, y1 - y0);
  const ny = (x1 - x0) / Math.hypot(x1 - x0, y1 - y0);
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const o = i === 0 || i === n ? 0 : (rnd(i, seed) - 0.5) * 2 * amp;
    pts.push([x0 + (x1 - x0) * u + nx * o, y0 + (y1 - y0) * u + ny * o]);
  }
  P.line(pts.map(([x, y]) => [x + 0.7, y] as const), BOLT);
  P.line(pts, BOLT_CORE);
}

/** Ojo brillante: córnea, iris y pupila mirando a la derecha. */
function eye(P: Pen, x: number, y: number, rx: number, ry: number, iris: Ramp, look = 0.25) {
  P.part(ellipse(x, y, rx, ry), GLOW, { cx: x, cy: y, r: rx });
  P.part(ellipse(x + rx * look, y, rx * 0.62, ry * 0.8), iris, { cx: x + rx * look, cy: y, r: rx * 0.6, noInnerLine: true });
  P.part(ellipse(x + rx * (look + 0.12), y, rx * 0.22, ry * 0.55), [INK], { cx: x, cy: y, r: 2, flat: true, noInnerLine: true });
  P.dot(x + rx * look - rx * 0.35, y - ry * 0.45, '#ffffff', Math.max(1, rx * 0.25), Math.max(1, rx * 0.25));
}

/** Chispita: estrella viva que centellea y se desvanece en una cola de rayo. */
const spark: FoeArt = {
  height: 20,
  draw(pc, walk, t) {
    const s = W(walk);
    const P = lift(pc, s * 2);
    const y = 62;
    // Cola de rayo hacia el suelo (donde estaba)
    zap(P, 45, y + 10, 38, 85 - s * 2, 3, 5, 3);
    // Estrella: gira con la fase
    const rot = (walk ?? 0) * 0.9 + Math.sin(t * 5) * 0.05;
    P.part(star(48, y, 8, 10, 19, rot), GOLD, { cx: 48, cy: y, r: 19 });
    P.part(ellipse(48, y, 11.5, 11.5), GOLD, { cx: 48, cy: y, r: 11, lightY: -0.7 });
    P.part(ellipse(47, y - 1, 7, 7), ['#ffe04d', '#fff6b0', '#ffffff'], { cx: 47, cy: y - 2, r: 7, noInnerLine: true });
    // Cara
    P.part(ellipse(52, y - 2, 2, 3), [INK], { cx: 52, cy: y, r: 2, flat: true, noInnerLine: true });
    P.part(ellipse(59, y - 2, 2, 3), [INK], { cx: 59, cy: y, r: 2, flat: true, noInnerLine: true });
    P.line([[53, y + 5], [55, y + 6.5], [58, y + 5]], INK);
    P.dot(52.3, y - 3.8, '#ffffff');
    P.dot(59.3, y - 3.8, '#ffffff');
  },
};

/** Escarabajo bobina: caparazón con una bobina de cobre y antenas con chispa. */
const beetle: FoeArt = {
  height: 20,
  draw(pc, walk, t) {
    const w = walk === undefined ? 0 : walk * Math.PI * 2;
    // Patas: tres pares, cada una se levanta en su turno
    for (const [i, x] of [[0, 33], [1, 46], [2, 59]] as const) {
      for (const far of [true, false]) {
        const ph = w + i * 2.1 + (far ? Math.PI : 0);
        const up = walk === undefined ? 0 : Math.max(0, Math.sin(ph)) * 4;
        const fx = x + (far ? 3 : 0) + (walk === undefined ? 0 : Math.cos(ph) * 3) + (i - 1) * 3;
        const ramp = far ? ['#10132a', '#212849', '#37416e'] : STEEL;
        pc.part(tube(x, 72, x + (far ? 6 : -1) + (i - 1) * 3, 80 - up, fx, 86 - up, 2.6, 1.6), ramp, { cx: x, cy: 78, r: 8, noInnerLine: far });
      }
    }
    // Antenas con chispa
    for (const [x, y] of [[74, 50], [68, 47]] as const) {
      pc.part(tube(70, 62, 72, 52, x, y, 1.6, 1.1, 8), STEEL, { cx: 70, cy: 56, r: 6 });
      pc.dot(x - 1.5, y - 3, BOLT, 3, 3);
      pc.dot(x - 0.5, y - 2, BOLT_CORE);
    }
    // Cabeza y mandíbulas
    pc.part(ellipse(70, 70, 9, 8), STEEL, { cx: 70, cy: 68, r: 9 });
    pc.part(tri(76, 66, 87, 71, 77, 74), GOLD, { cx: 80, cy: 70, r: 6 });
    pc.part(tri(76, 74, 86, 78, 74, 78), GOLD, { cx: 79, cy: 76, r: 5 });
    pc.part(ellipse(73, 67, 2.8, 3), GOLD, { cx: 73, cy: 66, r: 3, lightY: -0.7 });
    pc.dot(73.5, 66.5, INK, 1.5, 2);
    pc.dot(72, 65, '#ffffff');
    // Caparazón
    pc.part(ellipse(45, 68, 24, 17), VIO, { cx: 45, cy: 66, r: 24 });
    pc.line([[45, 52], [44, 66], [46, 84]], '#241046');
    // Bobina de cobre sobre el lomo
    pc.part(ellipse(45, 54, 19, 5.5), COPPER, { cx: 45, cy: 53, r: 12 });
    for (const x of [32, 38.5, 45, 51.5, 58]) pc.part(ellipse(x, 54, 2.4, 6.4), COPPER, { cx: x, cy: 52, r: 4, noInnerLine: false });
    for (const x of [26, 64]) {
      pc.part(tri(x - 2.5, 56, x, 44, x + 2.5, 56), STEEL, { cx: x, cy: 50, r: 6 });
      pc.dot(x - 1.5, 42, BOLT, 3, 3);
    }
    zap(pc, 26, 43, 64, 43, 4, 8, Math.floor(t * 8));
  },
};

/** Orbe estático: esfera violeta cargada con electrodos que giran. */
const orb: FoeArt = {
  height: 22,
  draw(pc, walk, t) {
    const s = W(walk);
    const P = lift(pc, s * 2.5);
    const cx = 48;
    const cy = 56;
    const glow = 1 + Math.sin(t * 6) * 0.05;
    const r = 20 * glow;
    // Anillo de electrodos por detrás
    P.part(ring(cx, cy + 4, 30, 8, 3.5), STEEL, { cx, cy, r: 30 });
    // Descarga contenida y esfera
    P.part(ellipse(cx, cy, r, r), VIO, { cx, cy, r });
    P.part(ellipse(cx - 1, cy - 1, r * 0.66, r * 0.66), ['#43217f', '#7040c0', '#a279ee', '#d5bbff'], { cx, cy, r: r * 0.66, noInnerLine: true });
    for (const [i, a] of [[0, -2.3], [1, -0.7], [2, 2.2], [3, 0.8]] as const) {
      zap(P, cx + Math.cos(a) * 5, cy + Math.sin(a) * 5, cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2), 2.6, 4, i + 5);
    }
    // Ojo único
    eye(P, cx + 2, cy, 8, 7, GOLD);
    // Mitad delantera del anillo y los tornillos que giran
    P.part(ring(cx, cy + 4, 30, 8, 3.5, true), STEEL, { cx, cy: cy + 8, r: 30 });
    const a = (walk ?? 0) * Math.PI * 2;
    for (let i = 0; i < 3; i++) {
      const ang = a + (i * Math.PI * 2) / 3;
      const x = cx + Math.cos(ang) * 28;
      const y = cy + 4 + Math.sin(ang) * 7.5;
      const front = Math.sin(ang) > 0;
      P.part(ellipse(x, y, 3.4, 3.4), front ? GOLD : COPPER, { cx: x, cy: y, r: 3.4 });
    }
    // Puntas arriba y abajo
    P.part(tri(cx - 3, cy - r + 3, cx, cy - r - 9, cx + 3, cy - r + 3), STEEL, { cx, cy: cy - r - 4, r: 6 });
    P.dot(cx - 1.5, cy - r - 12, BOLT, 3, 3);
  },
};

/** Pluma alargada de raíz (x,y), ángulo `ang` (0 = derecha, π/2 = abajo), largo `len` y ancho `w`. */
const feather = (x: number, y: number, ang: number, len: number, w: number): Path => (c) => {
  const [dx, dy] = [Math.cos(ang), Math.sin(ang)];
  const [mx, my] = [x + dx * len * 0.55, y + dy * len * 0.55];
  c.moveTo(x, y);
  c.quadraticCurveTo(mx - dy * w, my + dx * w, x + dx * len, y + dy * len);
  c.quadraticCurveTo(mx + dy * w, my - dx * w, x, y);
  c.closePath();
};

/** Plumaje azul tormenta del halcón (lejano más oscuro). */
const STORM: Ramp = ['#10163a', '#1f2c70', '#3550b4', '#6485e0', '#a8c0ff'];
const STORM_FAR: Ramp = ['#0a0d24', '#141c4a', '#22358a', '#3550b4'];
/** Puntas de pluma amarillas. */
const TIP: Ramp = ['#c47f00', '#ffbf14', '#ffe04d', '#fff6b0'];

/** Halcón del trueno: rapaz de alas anchas con primarias de punta amarilla y un aleteo completo (arriba a abajo). */
const hawk: FoeArt = {
  height: 32,
  draw(pc, walk, t) {
    const ph = (walk ?? 0) * Math.PI * 2;
    const flap = walk === undefined ? 0.55 + Math.sin(t * 3) * 0.1 : Math.sin(ph);
    // El cuerpo sube en la bajada del ala y cae al subirla.
    const y = walk === undefined ? Math.sin(t * 2) : Math.cos(ph) * 2.5;
    const d = (1 - flap) / 2;
    const base = -2.15 + d * 3.7;
    const fold = 1 - 0.22 * Math.sin(d * Math.PI);
    const sx = 44;
    const sy = 46 + y;
    const wing = (a0: number, ramp: Ramp, tip: boolean, scale: number, ox: number, oy: number, far: boolean) => {
      for (let i = 0; i < 8; i++) {
        const ang = a0 + i * (0.2 + d * 0.04);
        const len = (36 + Math.sin((i / 7) * Math.PI) * 20 - i * 0.6) * scale * fold;
        const x0 = sx + ox;
        const y0 = sy + oy;
        pc.part(feather(x0, y0, ang, len, 6.6 * scale), ramp, { cx: x0 + Math.cos(ang) * len * 0.3, cy: y0 + Math.sin(ang) * len * 0.3, r: len * 0.7, lightX: -0.2, lightY: 0.6, noInnerLine: far });
        if (tip) pc.part(feather(x0 + Math.cos(ang) * len * 0.66, y0 + Math.sin(ang) * len * 0.66, ang, len * 0.38, 3.2 * scale), TIP, { cx: x0 + Math.cos(ang) * len * 0.8, cy: y0 + Math.sin(ang) * len * 0.8, r: len * 0.3, noInnerLine: true });
      }
    };
    // Cola en abanico con puntas de rayo
    for (let i = 0; i < 5; i++) {
      const ang = Math.PI - 0.5 + i * 0.25 + Math.sin(t * 4 + i) * 0.03 + flap * 0.05;
      pc.part(feather(34, 54 + y, ang, 30 - Math.abs(i - 2) * 2, 4), STORM, { cx: 22, cy: 58 + y, r: 18, lightX: -0.1, lightY: 0.7 });
      pc.part(feather(34 + Math.cos(ang) * 18, 54 + y + Math.sin(ang) * 18, ang, 12 - Math.abs(i - 2) * 2, 2.2), TIP, { cx: 20, cy: 58 + y, r: 8, noInnerLine: true });
    }
    // Ala lejana, más oscura y desfasada
    wing(base + 0.12, STORM_FAR, false, 0.82, -5, -1, true);
    // Garras visibles: muslo, caña y dedos con uñas curvas hacia delante
    for (const [x, o] of [[42, 0], [51, 1.5]] as const) {
      pc.part(tube(x, 58 + y, x + 1, 66 + y, x + 3, 72 + y + o, 3, 1.9, 6), TIP, { cx: x, cy: 64 + y, r: 8 });
      for (const [dx, dy] of [[9, 1], [7, 4.5], [-2, 4]] as const) {
        const ex = x + 3 + dx;
        const ey = 72 + y + o + dy;
        pc.part(tube(x + 3, 72 + y + o, x + 3 + dx * 0.5, 72 + y + o + dy * 0.4, ex, ey, 1.7, 1, 4), TIP, { cx: x + 5, cy: 72 + y, r: 5, noInnerLine: true });
        pc.part(tri(ex - 1, ey - 1.5, ex + (dx > 0 ? 3.5 : -3.5), ey + 2.5, ex + 0.5, ey + 1), ['#10163a', '#3b3f66', '#8794c0'], { cx: ex, cy: ey, r: 3, noInnerLine: true });
      }
    }
    // Cuerpo con volumen y pecho claro
    pc.part(ellipse(46, 53 + y, 21, 10.5, -0.22), STORM, { cx: 41, cy: 46 + y, r: 20 });
    pc.part(ellipse(54, 57 + y, 11, 7, -0.3), ['#3550b4', '#6485e0', '#a8c0ff', '#e6ecff'], { cx: 51, cy: 55 + y, r: 11, lightX: 0, lightY: 0.2, noInnerLine: true });
    for (const [x, yy] of [[50, 58], [55, 55], [47, 61]] as const) pc.line([[x, yy + y], [x + 2.5, yy + 2.5 + y], [x + 5, yy + y]], '#3550b4');
    // Cuello fino y cabeza plana de rapaz: cresta echada atrás, ceja marcada, mirada fiera y pico corto y ganchudo
    pc.part(tube(54, 48 + y, 59, 43 + y, 63, 39 + y, 5.8, 4.6, 8), STORM, { cx: 58, cy: 43 + y, r: 10 });
    for (const [x, h, k] of [[60, 12, 0], [63, 14, 1], [66, 10, 2]] as const) {
      pc.part(feather(x, 35 + y, Math.PI + 0.35 - k * 0.2, h, 2), TIP, { cx: x - 5, cy: 34 + y, r: 7, noInnerLine: true });
    }
    pc.part(ellipse(68, 39 + y, 9.6, 5.2, 0.12), STORM, { cx: 65, cy: 36 + y, r: 9 });
    pc.part(poly([[76, 37 + y], [82, 39.5 + y], [82.5, 45.5 + y], [79.5, 47 + y], [79, 43.5 + y], [75, 43.5 + y]]), TIP, { cx: 79, cy: 40 + y, r: 7 });
    pc.line([[75.5, 42.5 + y], [79, 42.8 + y]], '#8a5a00');
    pc.part(ellipse(70.5, 40.5 + y, 2.6, 2.2), TIP, { cx: 70, cy: 39.5 + y, r: 3, lightY: -0.7 });
    pc.dot(71.2, 40 + y, INK, 1.3, 2);
    pc.dot(70, 39.4 + y, '#ffffff');
    pc.part(poly([[60, 33.5 + y], [67, 35 + y], [75, 39 + y], [74, 40.5 + y], [67, 38 + y], [60, 36.5 + y]]), ['#0a0d24', '#1f2c70'], { cx: 68, cy: 37 + y, r: 6, flat: true, noInnerLine: true });
    // Ala cercana con cobertoras de otro tono
    wing(base, STORM, true, 1, 0, 0, false);
    wing(base + 0.04, VIO, false, 0.55, 2, 1, false);
    // Chispas que saltan de las puntas y alrededor
    const sd = Math.floor(t * 8);
    const ta = base + 7 * 0.17;
    const tl = 54 * fold;
    zap(pc, sx + Math.cos(base + 0.3) * tl, sy + Math.sin(base + 0.3) * tl, sx + Math.cos(base) * (tl + 7), sy + Math.sin(base) * (tl + 7) - 3, 2.5, 3, sd);
    zap(pc, sx + Math.cos(ta) * 22, sy + Math.sin(ta) * 22, sx + Math.cos(ta) * 28 + 4, sy + Math.sin(ta) * 28 - 4, 2, 3, sd + 4);
    for (let i = 0; i < 4; i++) {
      const u = (t * 0.9 + i / 4) % 1;
      pc.dot(14 + i * 16 + Math.sin(u * 7 + i) * 3, 56 + y + u * 24, i % 2 ? BOLT : BOLT_CORE, 1.5, 1.5);
    }
  },
};

/** Gólem tesla: coloso de metal con bobina en la cabeza y cañón en el brazo. */
const tesla: FoeArt = {
  height: 30,
  draw(pc, walk, t) {
    const w = walk === undefined ? 0 : Math.sin(walk * Math.PI * 2);
    const bob = Math.abs(w) * -1;
    const P = lift(pc, bob);
    // Piernas
    for (const [x, d, back] of [[34, 1, true], [52, -1, false]] as const) {
      const up = walk === undefined ? 0 : Math.max(0, d * w) * 3;
      P.part(poly([[x, 68], [x + 13, 68], [x + 14, 85 - up - bob], [x - 1, 85 - up - bob]]), back ? NAVY : STEEL, { cx: x + 4, cy: 74, r: 14, noInnerLine: back });
      P.part(poly([[x - 3, 80 - up - bob], [x + 16, 80 - up - bob], [x + 17, 86 - up - bob], [x - 4, 86 - up - bob]]), back ? NAVY : STEEL, { cx: x + 6, cy: 83, r: 10 });
    }
    // Brazo trasero
    P.part(tube(32, 48, 24, 58, 26, 72, 5, 4.2), NAVY, { cx: 28, cy: 58, r: 14, noInnerLine: true });
    // Torso
    P.part(poly([[28, 44], [66, 44], [62, 74], [32, 74]]), STEEL, { cx: 40, cy: 52, r: 30 });
    P.part(ellipse(47, 59, 6.5, 6.5), GOLD, { cx: 46, cy: 57, r: 6.5, lightY: -0.7 });
    P.part(ellipse(47, 59, 3, 3), ['#fffbd0', '#ffffff'], { cx: 47, cy: 59, r: 3, flat: true, noInnerLine: true });
    for (const y of [67, 71]) P.dot(36, y, '#10132a', 22, 1);
    // Cabeza con visor
    P.part(poly([[38, 28], [58, 28], [60, 44], [36, 44]]), STEEL, { cx: 44, cy: 33, r: 14 });
    P.part(poly([[48, 33], [60, 33], [60, 38], [48, 38]]), GOLD, { cx: 52, cy: 35, r: 6, noInnerLine: true });
    P.dot(54, 34, INK, 2, 3);
    // Bobina en la cabeza
    P.part(poly([[44, 28], [52, 28], [51, 12], [45, 12]]), COPPER, { cx: 46, cy: 20, r: 10 });
    for (const y of [15, 19, 23]) P.dot(44.5, y, COPPER[1], 7, 1.2);
    P.part(ellipse(48, 9, 8, 6), VIO, { cx: 46, cy: 6, r: 9 });
    P.part(ellipse(48, 9, 8, 2.6), STEEL, { cx: 48, cy: 8, r: 8, noInnerLine: true });
    zap(P, 40, 5, 33, 2, 3, 3, Math.floor(t * 8));
    zap(P, 56, 6, 63, 3, 3, 3, Math.floor(t * 8) + 4);
    // Hombrera y cañón
    P.part(tube(62, 52, 72, 52, 90, 52, 7, 5), STEEL, { cx: 70, cy: 48, r: 14 });
    for (const x of [72, 77, 82]) P.part(ellipse(x, 52, 1.8, 7), COPPER, { cx: x, cy: 49, r: 6 });
    P.part(ellipse(91, 52, 3.6, 4.4), GOLD, { cx: 90, cy: 50, r: 4.5, lightY: -0.7 });
    P.dot(90, 51, '#ffffff', 2, 2);
    P.part(ellipse(61, 46, 9, 9), STEEL, { cx: 58, cy: 43, r: 10 });
    P.part(ellipse(61, 46, 4, 4), GOLD, { cx: 60, cy: 45, r: 4, noInnerLine: true });
  },
};

/** Centinela Voltio (jefe de nivel): armadura flotante con prisma y esquirlas. */
const sentinel: FoeArt = {
  height: 54,
  draw(pc, walk, t) {
    const s = W(walk);
    const P = lift(pc, s * 2);
    // Halo de esquirlas de cristal tras la espalda
    for (const [i, a] of [[0, -2.6], [1, -2.15], [2, -1.7], [3, -1.25], [4, -0.8]] as const) {
      const len = 38 + (i % 2) * 6;
      const bx = 38;
      const by = 40;
      const tx = bx + Math.cos(a) * len;
      const ty = by + Math.sin(a) * len;
      P.part(poly([[bx - 4, by + 4], [tx, ty], [bx + 5, by + 4]]), i % 2 ? VIO : ['#241046', '#43217f', '#7040c0', '#a279ee'], { cx: tx, cy: ty + 10, r: 22 });
    }
    // Falda de anillos que se estrecha hacia abajo
    for (const [i, y, rx] of [[0, 62, 17], [1, 68, 13], [2, 74, 9], [3, 79, 5.5]] as const) {
      P.part(ellipse(44, y, rx, 4.2), i % 2 ? STEEL : NAVY, { cx: 42, cy: y - 2, r: rx });
    }
    P.part(tri(41, 80, 44, 88, 47, 80), GOLD, { cx: 44, cy: 83, r: 5, noInnerLine: true });
    zap(P, 44, 86, 44 + (s > 0 ? 5 : -5), 91, 1.5, 3, Math.floor(t * 6));
    // Brazo trasero
    P.part(tube(28, 44, 18, 54, 24, 66, 4.6, 3.8), NAVY, { cx: 22, cy: 54, r: 14, noInnerLine: true });
    // Torso acorazado
    P.part(poly([[27, 34], [61, 34], [58, 62], [30, 62]]), NAVY, { cx: 36, cy: 40, r: 32 });
    P.part(poly([[33, 38], [55, 38], [53, 58], [35, 58]]), STEEL, { cx: 40, cy: 42, r: 24 });
    // Prisma del pecho
    P.part(poly([[44, 38], [51, 49], [44, 61], [37, 49]]), VIO, { cx: 42, cy: 46, r: 12, lightY: -0.7 });
    P.part(poly([[44, 42], [48, 49], [44, 56], [40.5, 49]]), ['#a279ee', '#d5bbff', '#ffffff'], { cx: 43, cy: 47, r: 7, noInnerLine: true });
    // Hombreras
    P.part(ellipse(28, 38, 10, 9), STEEL, { cx: 25, cy: 34, r: 11 });
    P.part(ellipse(61, 38, 11, 10), STEEL, { cx: 58, cy: 34, r: 12 });
    for (const [x, y] of [[27, 36], [60, 36]] as const) P.part(star(x, y, 4, 1.5, 4, 0.78), GOLD, { cx: x, cy: y, r: 4, noInnerLine: true });
    // Cabeza con cuernos y visor
    P.part(poly([[33, 28], [31, 8], [38, 18], [44, 6], [50, 18], [57, 8], [55, 28]]), STEEL, { cx: 40, cy: 14, r: 20 });
    P.part(poly([[38, 22], [56, 22], [55, 30], [39, 30]]), ['#10132a', '#212849'], { cx: 46, cy: 26, r: 8, flat: true });
    P.part(poly([[46, 24], [56, 24], [55, 28.5], [47, 28.5]]), GOLD, { cx: 50, cy: 26, r: 6, noInnerLine: true });
    P.dot(52, 24.5, '#ffffff', 2, 2);
    // Brazo delantero que sostiene el prisma flotante
    P.part(tube(60, 42, 70, 46, 74, 48, 5, 4), STEEL, { cx: 66, cy: 42, r: 12 });
    const pw = 4 + 4 * Math.abs(Math.cos((walk ?? 0.1) * Math.PI * 2 + 0.5));
    const px = 82;
    const py = 44 + s * 2;
    P.part(poly([[px, py - 17], [px + pw, py], [px, py + 17], [px - pw, py]]), VIO, { cx: px - 2, cy: py - 5, r: 18, lightY: -0.7 });
    P.part(poly([[px, py - 11], [px + pw * 0.45, py], [px, py + 11], [px - pw * 0.45, py]]), ['#a279ee', '#d5bbff', '#ffffff'], { cx: px - 1, cy: py - 3, r: 10, noInnerLine: true });
    // Rayos refractados
    zap(P, px + 3, py - 2, 94, py - 14, 2, 4, Math.floor(t * 8));
    zap(P, px + 4, py, 96, py, 2, 4, Math.floor(t * 8) + 3);
    zap(P, px + 3, py + 2, 94, py + 15, 2, 4, Math.floor(t * 8) + 7);
  },
};

/** Mago de la Tormenta (jefe de hito): túnica de nube con sombrero puntiagudo y báculo. */
const stormmage: FoeArt = {
  height: 54,
  draw(pc, walk, t) {
    const s = W(walk);
    const P = lift(pc, s * 2.2);
    const sd = Math.floor(t * 8);
    // Capa tormentosa por detrás
    P.part(poly([[38, 40], [20, 56], [8, 76], [20, 74], [24, 84], [34, 78], [40, 80], [48, 56]]), ['#1c1a33', '#34305a', '#524c88'], { cx: 24, cy: 50, r: 30, noInnerLine: true });
    for (const [x, y, r] of [[16, 74, 7], [26, 80, 8], [38, 82, 7]] as const) P.part(ellipse(x, y, r, r * 0.8), CLOUD, { cx: x - 2, cy: y - 3, r });
    // Túnica que acaba en nube (flota, no tiene pies)
    P.part(poly([[38, 40], [60, 40], [66, 62], [74, 82], [30, 82], [34, 62]]), VIO, { cx: 42, cy: 50, r: 36 });
    for (const [x, y, r] of [[36, 82, 8], [48, 85, 9], [60, 83, 8], [70, 80, 6]] as const) P.part(ellipse(x, y, r, r * 0.75), CLOUD, { cx: x - 2, cy: y - 3, r });
    P.line([[47, 52], [43, 60], [49, 62], [44, 72], [51, 70]], BOLT);
    P.part(poly([[40, 56], [60, 56], [61, 60], [39, 60]]), GOLD, { cx: 48, cy: 58, r: 12, noInnerLine: true });
    // Báculo y su orbe
    P.part(tube(74, 22, 75, 56, 74, 86, 1.8, 1.8, 40), COPPER, { cx: 74, cy: 50, r: 22, noInnerLine: true });
    P.part(ellipse(74, 20, 8, 8), GOLD, { cx: 72, cy: 17, r: 8, lightY: -0.7 });
    P.part(ellipse(74, 20, 4, 4), ['#fffbd0', '#ffffff'], { cx: 74, cy: 20, r: 4, flat: true, noInnerLine: true });
    zap(P, 74, 20, 88, 10, 3, 4, sd);
    zap(P, 74, 20, 90, 26, 3, 4, sd + 2);
    zap(P, 74, 20, 66, 6, 3, 3, sd + 5);
    // Brazo y mano
    P.part(tube(54, 48, 62, 56, 72, 44, 5, 3.6), VIO, { cx: 58, cy: 48, r: 10 });
    P.part(ellipse(73, 43, 3.4, 3.4), STEEL, { cx: 72, cy: 42, r: 3.4 });
    // Barba de chispas y cara
    P.part(poly([[50, 40], [66, 40], [62, 52], [58, 49], [56, 58], [53, 49], [49, 52]]), GLOW, { cx: 56, cy: 42, r: 14, noInnerLine: true });
    P.part(ellipse(54, 35, 10, 8.5), ['#120a1c', '#241046', '#43217f'], { cx: 51, cy: 33, r: 10 });
    for (const x of [52, 59]) {
      P.part(ellipse(x, 36, 2.6, 2), GOLD, { cx: x, cy: 36, r: 2.6, flat: true, noInnerLine: true });
      P.dot(x + 0.6, 35.6, '#ffffff');
    }
    // Sombrero: ala ancha y punta torcida
    P.part(poly([[39, 30], [48, 6], [44, -8], [56, 4], [64, 30]]), VIO, { cx: 46, cy: 12, r: 26 });
    P.part(poly([[44, -8], [54, -11], [52, -2]]), VIO, { cx: 50, cy: -6, r: 6 });
    P.part(ellipse(52, 30, 19, 4.8, -0.06), VIO, { cx: 46, cy: 28, r: 20 });
    P.part(poly([[41, 27], [63, 27], [64, 30], [40, 30]]), GOLD, { cx: 52, cy: 28, r: 12, noInnerLine: true });
    P.part(star(51, 20, 4, 1.5, 4.5, 0.4), GOLD, { cx: 51, cy: 20, r: 5, noInnerLine: true });
  },
};

/** Voltarca (jefe del mundo): un ojo gigante dentro de un reloj de engranajes y nubarrones. */
const voltarca: FoeArt = {
  height: 54,
  draw(pc, walk, t) {
    const a = (walk ?? 0) * Math.PI * 2;
    const sd = Math.floor(t * 8);
    const cx = 48;
    const cy = 42;
    const bob = W(walk) * 1.6;
    const P = lift(pc, bob);
    // Patas-pilón arqueadas hasta el suelo
    for (const d of [-1, 1] as const) {
      P.part(tube(cx + d * 20, cy + 20, cx + d * 40, cy + 44, cx + d * 30, 84 - bob, 6.5, 4.2, 12), STEEL, { cx: cx + d * 30, cy: 64, r: 22, noInnerLine: d < 0 });
      P.part(ellipse(cx + d * 30, 85 - bob, 9, 3.4), NAVY, { cx: cx + d * 30, cy: 84, r: 9 });
      P.part(tube(cx + d * 33, cy + 26, cx + d * 37, cy + 38, cx + d * 33, cy + 32, 2, 2, 5), COPPER, { cx: cx + d * 34, cy: cy + 30, r: 6, noInnerLine: true });
    }
    // Nubarrones en corona
    const cloud: readonly (readonly [number, number, number])[] = [[-26, -26, 11], [-8, -38, 12], [14, -40, 12], [32, -28, 11], [38, -6, 10], [-38, -8, 10], [-36, 14, 9], [36, 16, 9]];
    for (const [dx, dy, r] of cloud) P.part(ellipse(cx + dx, cy + dy, r, r * 0.82), CLOUD, { cx: cx + dx - 3, cy: cy + dy - 4, r: r * 1.2 });
    // Rayos entre las nubes
    zap(P, cx - 30, cy - 34, cx - 20, cy - 52, 3, 4, sd);
    zap(P, cx + 22, cy - 40, cx + 34, cy - 56, 3, 4, sd + 3);
    zap(P, cx + 42, cy - 4, cx + 62, cy - 12, 3, 4, sd + 6);
    zap(P, cx - 42, cy - 2, cx - 62, cy - 10, 3, 4, sd + 9);
    // Engranaje grande y engranaje interior que gira al revés
    P.part(gear(cx, cy, 16, 28, 33, a * 0.5), STEEL, { cx, cy, r: 34 });
    P.part(ring(cx, cy, 28, 28, 3), NAVY, { cx, cy, r: 28, noInnerLine: true });
    P.part(gear(cx, cy, 12, 22, 26, -a * 0.7), COPPER, { cx, cy, r: 26 });
    for (let i = 0; i < 6; i++) P.dot(cx + Math.cos(a * 0.5 + (i * Math.PI) / 3) * 30.5 - 1, cy + Math.sin(a * 0.5 + (i * Math.PI) / 3) * 30.5 - 1, GOLD[3], 2, 2);
    // Ojo: córnea, iris tormentoso, pupila rasgada
    P.part(ellipse(cx, cy, 20, 17), GLOW, { cx: cx - 2, cy: cy - 4, r: 20 });
    P.part(ellipse(cx + 5, cy, 11.5, 11.5), VIO, { cx: cx + 3, cy: cy - 3, r: 12, noInnerLine: true });
    P.part(ellipse(cx + 5, cy, 8.4, 8.4), GOLD, { cx: cx + 3, cy: cy - 2, r: 9, lightY: -0.6, noInnerLine: true });
    for (let i = 0; i < 8; i++) {
      const g = a * 0.3 + (i * Math.PI) / 4;
      P.line([[cx + 5 + Math.cos(g) * 4, cy + Math.sin(g) * 4], [cx + 5 + Math.cos(g) * 8, cy + Math.sin(g) * 8]], '#8a5a00');
    }
    P.part(ellipse(cx + 6.5, cy, 2.6, 8), [INK], { cx: cx + 6, cy, r: 3, flat: true, noInnerLine: true });
    P.dot(cx + 1, cy - 6, '#ffffff', 3, 3);
    P.dot(cx + 9, cy + 3, '#ffffff', 1.5, 1.5);
    // Párpados pesados
    P.part(poly([[cx - 21, cy - 2], [cx - 14, cy - 14], [cx, cy - 18.5], [cx + 14, cy - 15], [cx + 21, cy - 2], [cx + 12, cy - 9], [cx, cy - 11], [cx - 12, cy - 8]]), NAVY, { cx, cy: cy - 14, r: 22 });
    P.line([[cx - 16, cy - 13], [cx - 8, cy - 17]], BOLT);
    // Antenas de bobina en la corona
    for (const [x, h] of [[cx - 10, 62], [cx + 10, 62]] as const) {
      P.part(poly([[x - 2, cy - 30], [x + 2, cy - 30], [x + 1.4, cy - h + 14], [x - 1.4, cy - h + 14]]), STEEL, { cx: x, cy: cy - 40, r: 10 });
      P.part(ellipse(x, cy - h + 12, 4, 4), GOLD, { cx: x - 1, cy: cy - h + 10, r: 4, lightY: -0.7 });
    }
    zap(P, cx - 10, cy - 50, cx + 10, cy - 50, 3, 5, sd + 2);
  },
};

export const ELECTRIC_FOES: Record<string, FoeArt> = {
  el_spark: spark,
  el_beetle: beetle,
  el_orb: orb,
  el_hawk: hawk,
  el_tesla: tesla,
  el_sentinel: sentinel,
  el_stormmage: stormmage,
  el_voltarca: voltarca,
};
