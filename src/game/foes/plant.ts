import { ellipse, tube, type PixelCanvas, type Ramp } from '../beast/pixel';
import type { FoeArt } from './types';

/** Enemigos del mundo de planta (content/worlds.ts), dibujados a 128 px. */

type Path = (c: CanvasRenderingContext2D) => void;
type Pt = readonly [number, number];

// Rampas (del más oscuro al más claro).
/** Hoja y brote. */
const LEAF: Ramp = ['#14391d', '#256a2c', '#43993a', '#79c455', '#b7ea7c'];
/** Follaje de fondo, más oscuro. */
const DEEP: Ramp = ['#0b2415', '#16442a', '#256a35', '#3e9444'];
/** Corteza. */
const BARK: Ramp = ['#241410', '#432a1b', '#684427', '#8f6338', '#b8884f'];
/** Musgo. */
const MOSS: Ramp = ['#1a3518', '#305a27', '#4f8a38', '#82b94f'];
/** Tierra. */
const DIRT: Ramp = ['#241811', '#43301f', '#654a2c', '#876440'];
/** Caparazón del escarabajo (verde azulado). */
const SHELL: Ramp = ['#0b3030', '#176052', '#2a9470', '#63cf98', '#a8f0c4'];
/** Larva (verde lima pálido). */
const GRUB: Ramp = ['#3a5a1c', '#6f9a30', '#a6cf4c', '#d2ec7a', '#eefaa8'];
/** Vaina espinosa. */
const POD: Ramp = ['#2a3a12', '#52701c', '#83a633', '#b4d052', '#dcea88'];
/** Esporas y hongos tóxicos (púrpura). */
const SPORE: Ramp = ['#2a1740', '#4f2e7a', '#7b4fa8', '#a97bd0', '#d4b0f2'];
/** Boca y fauces de la carnívora (rojo carne). */
const MAW: Ramp = ['#43091f', '#7a1634', '#b02a49', '#dc5668', '#f6949c'];
/** Sombrero de la Madre Espora. */
const CAP: Ramp = ['#34152e', '#6a2650', '#a03e6a', '#d05f80', '#f08fa0'];
/** Pie de seta y dientes (crema). */
const CREAM: Ramp = ['#5c4a32', '#917c54', '#c4b07c', '#e8dcaa', '#fbf5d4'];
/** Bellota. */
const ACORN: Ramp = ['#3c200c', '#6c3c14', '#a4621e', '#d8923a', '#f6c468'];
/** Brillo vivo (runas, huevos, señuelo). */
const GLOW: Ramp = ['#5a7a10', '#9bd13a', '#d4f45e', '#f6ffb0'];
const OUT_EYE = '#ffe45c';
const PUPIL = '#2a0e00';

const ph = (walk: number | undefined, k = 1, off = 0) => (walk === undefined ? 0 : Math.sin((walk * k + off) * Math.PI * 2));
const all =
  (...p: Path[]): Path =>
  (c) =>
    p.forEach((f) => f(c));
const part = (pc: PixelCanvas, path: Path, ramp: Ramp, cx: number, cy: number, r: number, flat = false) =>
  pc.part(path, ramp, { cx, cy, r, flat });

/** Hoja alargada desde (x, y) con ángulo `ang` (rad), largo `len` y ancho `w`. */
const leaf =
  (x: number, y: number, len: number, ang: number, w: number): Path =>
  (c) => {
    const ex = x + Math.cos(ang) * len;
    const ey = y + Math.sin(ang) * len;
    const nx = -Math.sin(ang) * w * 1.6;
    const ny = Math.cos(ang) * w * 1.6;
    const mx = (x + ex) / 2;
    const my = (y + ey) / 2;
    c.moveTo(x, y);
    c.quadraticCurveTo(mx - nx, my - ny, ex, ey);
    c.quadraticCurveTo(mx + nx, my + ny, x, y);
  };

/** Espina o diente: triángulo con base en (x, y) y punta a `len` en el ángulo `ang`. */
const spike =
  (x: number, y: number, len: number, ang: number, w: number): Path =>
  (c) => {
    const nx = -Math.sin(ang) * w;
    const ny = Math.cos(ang) * w;
    c.moveTo(x - nx, y - ny);
    c.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    c.lineTo(x + nx, y + ny);
    c.closePath();
  };

/** Rama o extremidad que pasa por los puntos (cada tramo curvado hacia el punto medio). */
const limb = (pts: readonly Pt[], r0: number, r1: number): Path =>
  all(
    ...pts.slice(1).map((p, i) => {
      const a = pts[i];
      const n = pts.length - 1;
      const ra = r0 + ((r1 - r0) * i) / n;
      const rb = r0 + ((r1 - r0) * (i + 1)) / n;
      return tube(a[0], a[1], (a[0] + p[0]) / 2, (a[1] + p[1]) / 2, p[0], p[1], ra, rb, 8);
    }),
  );

/** Ojo brillante con pupila. */
const eye = (pc: PixelCanvas, x: number, y: number, w = 2.4, h = 2.8, col = OUT_EYE) => {
  part(pc, ellipse(x, y, w, h), [col], x, y, w, true);
  pc.dot(x + w * 0.1, y - h * 0.3, PUPIL, Math.max(1, w * 0.7), Math.max(1, h * 0.9));
  pc.dot(x - w * 0.5, y - h * 0.6, '#ffffff');
};

/** Nube de esporas: motas púrpura que suben y se disuelven (la fase sale de t y walk). */
const spores = (pc: PixelCanvas, x: number, y: number, spread: number, rise: number, t: number, walk: number | undefined, n = 6) => {
  const base = t * 0.7 + (walk ?? 0);
  for (let i = 0; i < n; i++) {
    const u = (base + i / n) % 1;
    const px = x + Math.sin(i * 2.3 + u * 4) * spread * (0.4 + u);
    const py = y - u * rise;
    const r = 2.6 - u * 1.4;
    if (r > 0.9) part(pc, ellipse(px, py, r, r), SPORE, px, py, r);
    else pc.dot(px, py, '#c9a2ec');
  }
};

/** Mechón de hierba delante (anclaje al suelo). */
const tuft = (pc: PixelCanvas, x: number, y = 86) => {
  part(pc, all(leaf(x, y, 9, -2.1, 1.6), leaf(x, y, 11, -1.57, 1.6), leaf(x, y, 9, -1.0, 1.6)), LEAF, x, y - 6, 8);
};

/** Brote: enterrado y quieto, salta y muerde al pasar cerca. */
const sprout: FoeArt = {
  height: 18,
  draw(pc, walk) {
    const s = ph(walk);
    const hop = walk === undefined ? 0 : -Math.abs(s) * 7;
    // Raicillas que cuelgan al saltar.
    if (walk !== undefined && hop < -1) {
      pc.line([[44, 80], [40, 86 + hop * 0.2]], '#5a3a1e');
      pc.line([[50, 80], [54, 86 + hop * 0.2]], '#5a3a1e');
    }
    part(pc, ellipse(46, 84, 27, 7), DIRT, 46, 84, 27);
    part(pc, all(ellipse(24, 82, 5, 3), ellipse(68, 83, 4, 2.5), ellipse(35, 80, 4, 2.5)), DIRT, 46, 82, 27);
    // Tallo y cabeza (un bulbo con boca).
    part(pc, tube(44, 82, 44, 70, 48, 60 + hop, 5.5, 4.5), LEAF, 46, 70, 8);
    part(pc, leaf(45, 62 + hop, 18, -2.5, 5), LEAF, 38, 56, 8);
    part(pc, leaf(48, 58 + hop, 17, -1.1, 4.5), LEAF, 52, 48, 8);
    part(pc, ellipse(50, 52 + hop, 14, 12), LEAF, 50, 52 + hop, 14);
    // Boca abierta con dientitos.
    const open = 4 + (walk === undefined ? 0 : Math.abs(s) * 2.5);
    part(pc, ellipse(60, 54 + hop, 7, open), MAW, 60, 54 + hop, 7);
    pc.dot(56, 51 + hop, '#fbf5d4', 1.4, 2);
    pc.dot(62, 50.5 + hop, '#fbf5d4', 1.4, 2);
    pc.dot(58, 57.5 + hop, '#fbf5d4', 1.4, 1.6);
    eye(pc, 52, 46 + hop, 2, 2.4);
    tuft(pc, 22);
    tuft(pc, 68);
  },
};

/** Escarabajo hoja: carga en línea recta; el caparazón se parte en dos larvas al morir. */
const beetle: FoeArt = {
  height: 20,
  draw(pc, walk) {
    const s = ph(walk, 2);
    // Patas (seis): tres a cada lado, alternas.
    const legs: Pt[] = [[30, 0], [44, 0.33], [58, 0.66]];
    for (const [lx, o] of legs) {
      const sw = ph(walk, 1, o) * 5;
      const up = walk === undefined ? 0 : Math.max(0, ph(walk, 1, o + 0.25)) * 3;
      part(pc, limb([[lx, 74], [lx - 6 + sw * 0.4, 80 - up], [lx - 9 + sw, 86 - up * 0.7]], 2.4, 1.5), DEEP, lx, 80, 8);
    }
    // Cuerpo: caparazón en dos élitros con venas y una hojita en el lomo.
    const lift = walk === undefined ? 0 : -Math.abs(s) * 1.5;
    part(pc, ellipse(44, 66 + lift, 28, 17), SHELL, 44, 66 + lift, 28);
    pc.line([[44, 50 + lift], [46, 66 + lift], [44, 82 + lift]], '#0b3030');
    pc.line([[30, 60 + lift], [38, 62 + lift]], '#a8f0c4');
    pc.line([[24, 68 + lift], [34, 69 + lift]], '#63cf98');
    pc.line([[50, 58 + lift], [60, 61 + lift]], '#a8f0c4');
    part(pc, all(leaf(34, 52 + lift, 14, -2.4, 3.5), leaf(36, 52 + lift, 14, -1.3, 3.5)), LEAF, 34, 44, 9);
    // Cabeza con cuerno de hoja y mandíbulas.
    part(pc, ellipse(75, 68 + lift, 11, 10), DEEP, 75, 68 + lift, 11);
    part(pc, tube(78, 62 + lift, 86, 56 + lift, 90, 48 + lift, 3.6, 1.4), SHELL, 84, 56, 6);
    part(pc, all(spike(82, 74 + lift, 9, 0.5, 2), spike(80, 77 + lift, 9, 1.1, 2)), BARK, 84, 76, 6);
    eye(pc, 77, 65 + lift, 2.1, 2.5);
    // Antena.
    pc.line([[74, 60 + lift], [70, 52 + lift], [74, 46 + lift]], '#a8f0c4');
  },
};

/** Larva: la cría pequeña en que se divide el escarabajo. */
const larva: FoeArt = {
  height: 12,
  draw(pc, walk) {
    const xs = [20, 33, 46, 59];
    xs.forEach((x, i) => {
      const y = 76 - Math.max(0, ph(walk, 1, -i * 0.12)) * 4 - (i === 3 ? 0 : 0);
      for (const dx of [-3, 3]) pc.dot(x + dx, 85 - (walk === undefined ? 0 : Math.max(0, ph(walk, 1, -i * 0.12 + dx * 0.05)) * 1.5), '#6f9a30', 2, 3);
      part(pc, ellipse(x, y, 8 + (i === 1 ? 1 : 0), 9), GRUB, x, y, 9);
      pc.line([[x - 2, y - 7], [x - 2, y + 6]], '#6f9a30', 0.9);
    });
    const hy = 76 - Math.max(0, ph(walk, 1, -0.36)) * 4;
    part(pc, ellipse(72, hy, 10, 10), GRUB, 72, hy, 10);
    eye(pc, 76, hy - 2, 2.2, 2.6);
    pc.dot(80, hy + 4, '#43091f', 3, 1.4);
    pc.line([[70, hy - 9], [68, hy - 16]], '#6f9a30');
    pc.line([[75, hy - 9], [79, hy - 15]], '#6f9a30');
    pc.dot(67, hy - 18, '#d2ec7a', 2, 2);
    pc.dot(78.5, hy - 17, '#d2ec7a', 2, 2);
  },
};

/** Vaina espinosa: deja nubes de esporas venenosas. */
const pod: FoeArt = {
  height: 22,
  draw(pc, walk, t) {
    const s = ph(walk);
    const bob = walk === undefined ? Math.sin(t * 3) * 0.6 : -Math.abs(s) * 2.5;
    // Patas de raíz cortas.
    for (const [fx, o] of [[36, 0], [58, 0.5]] as const) {
      const up = walk === undefined ? 0 : Math.max(0, ph(walk, 1, o)) * 4;
      part(pc, limb([[fx, 76], [fx + 1, 82 - up], [fx + (o ? 5 : -4), 86 - up * 0.6]], 3.4, 2.2), BARK, fx, 80, 8);
    }
    // Cuerpo: vaina redonda con espinas alrededor.
    const cy = 60 + bob;
    for (let i = 0; i < 12; i++) {
      const a = -Math.PI + 0.15 + (Math.PI * 1.12 * i) / 11;
      const x = 46 + Math.cos(a) * 20;
      const y = cy + Math.sin(a) * 20;
      part(pc, spike(x, y, 9, a, 2.6), BARK, x, y, 6);
    }
    part(pc, ellipse(46, cy, 23, 22), POD, 46, cy, 23);
    pc.line([[46, cy - 20], [40, cy], [46, cy + 21]], '#52701c');
    pc.line([[46, cy - 20], [54, cy], [46, cy + 21]], '#52701c');
    // Boca de la vaina arriba, rebosante de esporas.
    part(pc, ellipse(46, cy - 20, 12, 4.5), SPORE, 46, cy - 20, 12);
    part(pc, all(ellipse(40, cy - 23, 4, 3), ellipse(50, cy - 24, 5, 3.5)), SPORE, 46, cy - 24, 8);
    // Cara: ojos entornados.
    eye(pc, 52, cy - 3, 2.6, 2.2, '#d4f45e');
    eye(pc, 62, cy - 1, 2.2, 2, '#d4f45e');
    pc.dot(49, cy - 6.5, '#2a3a12', 7, 1.4);
    pc.dot(59, cy - 4.5, '#2a3a12', 7, 1.4);
    spores(pc, 46, cy - 26, 14, 24, t, walk);
  },
};

/** Ent joven: hace brotar raíces bajo el jugador. */
const treant: FoeArt = {
  height: 30,
  draw(pc, walk, t) {
    const s = ph(walk);
    const sway = walk === undefined ? Math.sin(t * 2) * 0.8 : s * 1.2;
    // Raíces curvas en el suelo (lo que invoca).
    part(pc, all(limb([[56, 84], [66, 88], [76, 83], [80, 78]], 2.8, 1.2), limb([[34, 85], [22, 88], [14, 84]], 2.6, 1.2)), BARK, 50, 86, 30);
    // Piernas de raíz que se alternan.
    for (const [fx, o] of [[34, 0], [58, 0.5]] as const) {
      const up = walk === undefined ? 0 : Math.max(0, ph(walk, 1, o)) * 4;
      const dx = walk === undefined ? 0 : ph(walk, 1, o + 0.25) * 3;
      part(pc, limb([[46 + sway * 0.4, 62], [fx + dx * 0.5, 74 - up * 0.4], [fx + dx, 85 - up]], 8, 4.5), BARK, fx, 76, 12);
    }
    // Brazo trasero, ramas con hojas.
    part(pc, limb([[38 + sway, 44], [26 + sway, 52], [20, 64]], 4.2, 2.4), BARK, 28, 52, 9);
    // Tronco.
    part(pc, limb([[46 + sway * 0.4, 66], [46 + sway * 0.7, 54], [46 + sway, 38]], 14, 11), BARK, 44 + sway, 52, 18);
    pc.line([[40 + sway, 42], [41 + sway, 56], [39 + sway, 66]], '#241410');
    pc.line([[52 + sway, 46], [51 + sway, 58]], '#241410');
    pc.line([[43 + sway, 40], [44 + sway, 50]], '#b8884f');
    // Musgo en el hombro.
    part(pc, ellipse(38 + sway, 42, 8, 4.5), MOSS, 38, 42, 8);
    // Cara hundida en la madera.
    part(pc, ellipse(52 + sway, 46, 8, 7), ['#1a0d08', '#241410'], 52, 46, 8, true);
    eye(pc, 50 + sway, 44, 1.9, 2.2, '#9bd13a');
    eye(pc, 57 + sway, 44.5, 1.9, 2.2, '#9bd13a');
    pc.dot(52 + sway, 50, '#43091f', 5, 1.4);
    // Brazo delantero tendido hacia el suelo: abre las raíces.
    part(pc, limb([[56 + sway, 44], [70 + sway, 50], [78, 62 + Math.max(0, s) * 2]], 4.4, 2.6), BARK, 68, 52, 10);
    part(pc, all(spike(78, 62, 7, 1.2, 1.2), spike(78, 62, 7, 0.5, 1.2), spike(78, 62, 7, 1.8, 1.2)), BARK, 78, 66, 6);
    // Copa de hojas.
    const cx = 46 + sway * 1.3;
    part(pc, all(ellipse(cx - 8, 28, 13, 9), ellipse(cx + 9, 27, 12, 9), ellipse(cx, 20, 14, 10)), DEEP, cx, 24, 20);
    part(pc, all(ellipse(cx - 6, 25, 10, 7), ellipse(cx + 8, 22, 9, 7), ellipse(cx, 15, 10, 7)), LEAF, cx - 2, 18, 16);
    part(pc, all(leaf(cx - 16, 26, 10, 2.6, 2.6), leaf(cx + 16, 24, 10, 0.4, 2.6), leaf(cx - 4, 8, 9, -1.9, 2.4), leaf(cx + 6, 8, 9, -1.1, 2.4)), LEAF, cx, 16, 18);
    part(pc, leaf(20, 62, 10, 2.4, 2.4), LEAF, 18, 66, 6);
  },
};

/** Planta carnívora: plantada, atrae al jugador con un señuelo y muerde fuerte. */
const flytrap: FoeArt = {
  height: 30,
  draw(pc, walk, t) {
    const s = ph(walk);
    const open = 0.5 + (walk === undefined ? Math.sin(t * 2) * 0.05 : s * 0.12);
    const sway = walk === undefined ? 0 : s * 2;
    // Hojas del suelo.
    part(pc, all(leaf(34, 86, 26, -2.9, 5), leaf(34, 86, 24, -0.2, 4.5), leaf(30, 86, 22, -2.4, 4.5)), DEEP, 30, 80, 20);
    part(pc, all(leaf(36, 86, 20, -0.7, 3.8), leaf(32, 86, 18, -2.0, 3.8)), LEAF, 34, 80, 14);
    // Tallo que se curva hacia delante.
    part(pc, limb([[32, 86], [30, 68], [38 + sway, 54], [48 + sway, 48]], 6.5, 4.5), LEAF, 34, 66, 14);
    // Señuelo: bulbo luminoso colgando de un hilo.
    const ly = 22 + (walk === undefined ? Math.sin(t * 3) * 1.5 : s * 2);
    pc.line([[44 + sway, 48], [48, 28], [64, 18], [76, ly - 4]], '#43993a');
    part(pc, ellipse(77, ly + 3, 6, 7), GLOW, 77, ly + 3, 7);
    pc.dot(74.5, ly, '#ffffff', 1.6, 1.6);
    // Fauces: dos lóbulos que giran sobre la bisagra, con dientes.
    const hx = 46 + sway;
    const hy = 52;
    for (const dir of [1, -1]) {
      const a = dir * open;
      const jx = hx + Math.cos(a) * 17;
      const jy = hy + Math.sin(a) * 17;
      part(pc, ellipse(jx, jy + dir * 2, 19, 11, a), MAW, jx, jy, 19);
      part(pc, ellipse(jx, jy - dir * 1, 18, 8, a), LEAF, jx, jy + dir * 4, 18);
      // Nervio y dientes (dirigidos hacia la boca).
      pc.line([[hx + 5, hy + dir * 2], [hx + Math.cos(a) * 30, hy + Math.sin(a) * 30]], '#14391d');
      for (let i = 0; i < 5; i++) {
        const u = 8 + i * 6;
        const tx = hx + Math.cos(a) * u - Math.sin(a) * dir * -6.5;
        const ty = hy + Math.sin(a) * u + Math.cos(a) * dir * -6.5 * -1;
        part(pc, spike(tx, ty - dir * 6, 7, -dir * Math.PI * 0.5, 1.8), CREAM, tx, ty, 5);
      }
    }
    // Ojos pequeños en la bisagra.
    eye(pc, hx + 6, hy - 14, 1.8, 2.1, '#ff6a6a');
  },
};

/** Guardián del Bosque (jefe de nivel): gigante de corteza con casco de bellota, astas, raíces y bellotas. */
const warden: FoeArt = {
  height: 54,
  draw(pc, walk, t) {
    const s = ph(walk);
    const sway = walk === undefined ? Math.sin(t * 1.6) * 0.8 : s * 1.2;
    const rise = walk === undefined ? Math.sin(t * 1.6) * 0.5 : -Math.abs(s) * 1.8;
    // Raíces que reptan por el suelo (invoca raíces).
    part(pc, all(limb([[56, 84], [70, 88], [84, 85], [90, 80]], 3.6, 1.2), limb([[34, 85], [20, 89], [8, 85]], 3.4, 1.2), limb([[46, 86], [40, 91], [30, 90]], 2.6, 1.2)), BARK, 50, 87, 40);
    // Capa de musgo y hojas colgando por la espalda.
    part(pc, all(leaf(36, 34, 36, 2.1, 7), leaf(32, 38, 38, 2.5, 6), leaf(40, 36, 34, 1.9, 6)), DEEP, 28, 52, 26);
    part(pc, all(leaf(36, 34, 30, 2.3, 5), leaf(30, 40, 30, 2.6, 4)), MOSS, 26, 48, 20);
    // Brazo trasero.
    part(pc, limb([[32, 38], [20, 50], [16, 66]], 6.5, 4.4), BARK, 22, 50, 16);
    part(pc, all(spike(16, 66, 8, 1.5, 2), spike(16, 66, 8, 2.1, 2), spike(16, 66, 8, 0.9, 2)), BARK, 16, 68, 6);
    // Piernas de raíz.
    for (const [fx, o] of [[32, 0], [62, 0.5]] as const) {
      const up = walk === undefined ? 0 : Math.max(0, ph(walk, 1, o)) * 4;
      const dx = walk === undefined ? 0 : ph(walk, 1, o + 0.25) * 3;
      part(pc, limb([[48, 62 + rise], [fx + dx * 0.4, 74 - up * 0.4], [fx + dx, 85 - up]], 11, 6.5), BARK, fx, 74, 16);
      part(pc, all(spike(fx + dx - 6, 85 - up, 9, Math.PI * 0.95, 2.4), spike(fx + dx + 6, 85 - up, 9, 0.05, 2.4)), BARK, fx + dx, 85, 8);
    }
    // Torso de tablones con runa viva.
    const tx = 48 + sway;
    part(pc, ellipse(tx, 50 + rise, 22, 27), BARK, tx - 2, 42 + rise, 28);
    for (const px of [-10, 0, 10]) pc.line([[tx + px, 28 + rise], [tx + px * 1.2, 50 + rise], [tx + px, 72 + rise]], '#241410');
    pc.line([[tx - 14, 38 + rise], [tx - 9, 38 + rise]], '#b8884f');
    pc.line([[tx - 3, 34 + rise], [tx + 2, 34 + rise]], '#b8884f');
    part(pc, ellipse(tx + 4, 52 + rise, 7, 8), GLOW, tx + 4, 52 + rise, 8);
    pc.line([[tx + 4, 46 + rise], [tx + 4, 58 + rise]], '#5a7a10');
    pc.line([[tx, 52 + rise], [tx + 8, 52 + rise]], '#5a7a10');
    part(pc, ellipse(tx - 6, 70 + rise, 14, 6), MOSS, tx - 6, 70 + rise, 14);
    // Hombreras de musgo y corteza.
    part(pc, ellipse(tx - 17, 34 + rise, 11, 8), MOSS, tx - 17, 34 + rise, 11);
    part(pc, ellipse(tx + 18, 34 + rise, 11, 8), MOSS, tx + 18, 34 + rise, 11);
    part(pc, all(leaf(tx + 14, 29 + rise, 10, -1.5, 2.6), leaf(tx - 22, 30 + rise, 10, -2.4, 2.6)), LEAF, tx, 26, 10);
    // Brazo delantero sosteniendo una bellota enorme.
    part(pc, limb([[tx + 18, 36 + rise], [tx + 30, 48 + rise], [tx + 32, 58 + rise]], 7, 5.2), BARK, tx + 26, 48, 16);
    part(pc, ellipse(tx + 36, 68 + rise + (walk === undefined ? 0 : s), 12, 14), ACORN, tx + 33, 62 + rise, 15);
    part(pc, ellipse(tx + 36, 59 + rise + (walk === undefined ? 0 : s), 13, 7), BARK, tx + 33, 56 + rise, 13);
    pc.dot(tx + 33, 55 + rise, '#b8884f', 2, 1.4);
    pc.dot(tx + 39, 57 + rise, '#b8884f', 2, 1.4);
    pc.dot(tx + 30, 58 + rise, '#241410', 2, 1.4);
    part(pc, spike(tx + 36, 80 + rise, 5, Math.PI * 0.5, 2), ACORN, tx + 36, 82, 4);
    part(pc, all(spike(tx + 28, 58 + rise, 6, 0.9, 2), spike(tx + 28, 60 + rise, 6, 1.5, 2), spike(tx + 44, 58 + rise, 6, 1.5, 2)), BARK, tx + 36, 60, 8);
    // Cabeza: rostro hundido bajo el casco de bellota.
    const hx = tx + 3;
    const hy = 22 + rise;
    part(pc, ellipse(hx, hy, 13, 12), BARK, hx - 3, hy - 4, 14);
    part(pc, ellipse(hx + 3, hy + 2, 9, 7), ['#140a08', '#241410'], hx, hy, 9, true);
    eye(pc, hx, hy, 2.3, 2.5, '#9bd13a');
    eye(pc, hx + 8, hy + 0.5, 2.3, 2.5, '#9bd13a');
    for (let i = 0; i < 4; i++) pc.dot(hx - 1 + i * 3, hy + 7.5, '#d8c890', 1.4, 2);
    // Barba de musgo.
    part(pc, all(leaf(hx - 2, hy + 8, 12, 1.9, 3), leaf(hx + 4, hy + 9, 13, 1.5, 3), leaf(hx + 9, hy + 8, 10, 1.1, 2.6)), MOSS, hx + 3, hy + 14, 10);
    // Casco de bellota.
    part(pc, ellipse(hx - 1, hy - 10, 17, 9), ACORN, hx - 6, hy - 14, 17);
    for (let i = 0; i < 6; i++) {
      pc.dot(hx - 12 + i * 4.6, hy - 10 + (i % 2) * 3, '#6c3c14', 2, 1.6);
      pc.dot(hx - 10 + i * 4.6, hy - 14 + (i % 2) * 2, '#a4621e', 1.6, 1.4);
    }
    part(pc, ellipse(hx - 1, hy - 17, 4, 3), BARK, hx - 1, hy - 18, 4);
    pc.dot(hx - 2, hy - 22, '#8f6338', 2, 4);
    // Astas de ramas con hojas en las puntas.
    part(pc, limb([[hx - 9, hy - 14], [hx - 16, hy - 24], [hx - 22, hy - 36]], 2.8, 1.4), BARK, hx - 16, hy - 24, 12);
    part(pc, limb([[hx - 15, hy - 22], [hx - 26, hy - 24], [hx - 32, hy - 32]], 2.2, 1.2), BARK, hx - 24, hy - 24, 10);
    part(pc, limb([[hx + 8, hy - 14], [hx + 16, hy - 24], [hx + 20, hy - 36]], 2.8, 1.4), BARK, hx + 14, hy - 24, 12);
    part(pc, limb([[hx + 16, hy - 24], [hx + 28, hy - 26], [hx + 34, hy - 34]], 2.2, 1.2), BARK, hx + 26, hy - 26, 10);
    part(pc, all(leaf(hx - 22, hy - 36, 9, -1.9, 2.6), leaf(hx - 32, hy - 32, 8, -2.3, 2.4), leaf(hx + 20, hy - 36, 9, -1.2, 2.6), leaf(hx + 34, hy - 34, 8, -0.8, 2.4)), LEAF, hx, hy - 36, 14);
  },
};

/** Madre Espora (jefe de hito): seta gigante infectada, con sombrero de gotas, charcos y esporas. */
const sporemother: FoeArt = {
  height: 54,
  draw(pc, walk, t) {
    const s = ph(walk);
    const breath = walk === undefined ? Math.sin(t * 2) : s;
    const bob = breath * 1.2;
    // Charco tóxico y micelio en el suelo.
    part(pc, all(ellipse(48, 85, 42, 5.5), ellipse(18, 83, 10, 3)), SPORE, 40, 84, 44);
    part(pc, all(limb([[40, 86], [24, 88], [8, 84]], 3, 1), limb([[56, 86], [72, 89], [90, 84]], 3, 1)), CREAM, 48, 87, 40);
    // Setitas hijas.
    for (const [mx, my, mr] of [[12, 80, 5], [86, 81, 6], [76, 85, 3.5]] as const) {
      part(pc, tube(mx, 86, mx, 84, mx, my + 1, 2.2, 2), CREAM, mx, my, 5);
      part(pc, ellipse(mx, my, mr, mr * 0.65), CAP, mx, my - 1, mr + 1);
    }
    // Brazo trasero (hifas).
    part(pc, limb([[38, 64 + bob], [24, 66], [14, 56 + Math.max(0, breath) * 2]], 5, 3), CREAM, 24, 62, 14);
    // Pie: tallo hinchado con anillo.
    part(pc, limb([[46, 86], [46, 70 + bob], [46, 50 + bob]], 14, 11), CREAM, 42, 66, 20);
    part(pc, ellipse(46, 56 + bob, 17, 4.5), CREAM, 44, 54 + bob, 17);
    pc.line([[40, 66], [38, 80]], '#917c54');
    pc.line([[54, 62], [55, 78]], '#917c54');
    // Cara en el tallo.
    eye(pc, 47, 66 + bob, 2.4, 2.8, '#d4b0f2');
    eye(pc, 57, 65 + bob, 2.4, 2.8, '#d4b0f2');
    part(pc, ellipse(52, 73 + bob, 5.5, 3.2), ['#2a1740', '#43091f'], 52, 73 + bob, 5, true);
    pc.dot(49, 71 + bob, '#fbf5d4', 1.4, 1.4);
    pc.dot(54, 71 + bob, '#fbf5d4', 1.4, 1.4);
    // Pústulas supurando.
    part(pc, all(ellipse(40, 76, 3, 3), ellipse(60, 80, 2.4, 2.4)), SPORE, 50, 78, 8);
    // Brazo delantero que lanza esporas.
    part(pc, limb([[56, 64 + bob], [70, 66], [80, 58 - Math.max(0, breath) * 3]], 5.4, 3.2), CREAM, 68, 62, 14);
    part(pc, ellipse(82, 56 - Math.max(0, breath) * 3, 5, 4), SPORE, 82, 55, 6);
    // Laminillas bajo el sombrero.
    part(pc, ellipse(46, 48 + bob, 38, 7), ['#34152e', '#6a2650', '#a03e6a'], 46, 46, 38);
    for (let i = -7; i <= 7; i++) pc.line([[46 + i * 5, 46 + bob], [46 + i * 5.4, 53 + bob - Math.abs(i) * 0.12]], '#34152e');
    // Sombrero enorme con manchas.
    part(pc, ellipse(46, 32 + bob, 41, 22), CAP, 34, 22 + bob, 44);
    part(pc, ellipse(46, 40 + bob, 38, 8), ['#6a2650', '#a03e6a'], 46, 40 + bob, 20, true);
    for (const [px, py, pr] of [[24, 28, 6], [42, 18, 7], [62, 24, 6.5], [72, 38, 4], [16, 40, 3.6], [50, 36, 4], [34, 38, 3]] as const) {
      part(pc, ellipse(px, py + bob, pr, pr * 0.8), CREAM, px - 1, py - 1 + bob, pr);
    }
    // Brotes de setas en el sombrero y gotas de esporas.
    part(pc, all(tube(30, 14 + bob, 30, 10 + bob, 30, 6 + bob, 2, 1.8)), CREAM, 30, 8, 4);
    part(pc, ellipse(30, 6 + bob, 6, 3.6), SPORE, 29, 4 + bob, 6);
    part(pc, tube(68, 20 + bob, 69, 14 + bob, 69, 10 + bob, 2, 1.8), CREAM, 69, 12, 4);
    part(pc, ellipse(69, 10 + bob, 5, 3), SPORE, 68, 8 + bob, 5);
    for (const [gx, gy] of [[20, 46], [34, 54], [58, 54], [72, 50]] as const) {
      const d = walk === undefined ? 0 : Math.max(0, ph(walk, 1, gx / 40)) * 3;
      pc.dot(gx, gy + bob + d, '#a97bd0', 2, 3);
    }
    spores(pc, 46, 6, 24, 22, t, walk, 8);
  },
};

/** Silvaterra, el Árbol Madre (jefe del mundo): tronco ancestral con rostro, copa inmensa, huevos y espinas. */
const silvaterra: FoeArt = {
  height: 54,
  draw(pc, walk, t) {
    const s = ph(walk);
    const sway = walk === undefined ? Math.sin(t * 1.4) * 1.2 : s * 1.6;
    const pulse = walk === undefined ? Math.sin(t * 3) : s;
    // Raíces gruesas que se abren por el suelo.
    part(pc, all(limb([[56, 78], [72, 86], [88, 84], [94, 78]], 6, 1.6), limb([[40, 78], [24, 87], [8, 85]], 6, 1.6), limb([[50, 82], [58, 90], [74, 92]], 4, 1.2), limb([[44, 82], [34, 91], [20, 92]], 4, 1.2)), BARK, 50, 86, 44);
    // Copa de fondo: follaje oscuro muy amplio.
    part(pc, all(ellipse(48 + sway, 14, 40, 17), ellipse(18 + sway, 26, 15, 13), ellipse(78 + sway, 24, 15, 13), ellipse(48 + sway, 30, 30, 12)), DEEP, 36, 8, 46);
    // Ramas-brazo: una al fondo y otra delantera con espinas.
    part(pc, limb([[38, 48], [22, 38], [10, 24]], 6, 2.6), BARK, 24, 38, 18);
    part(pc, limb([[22, 38], [12, 42], [6, 38]], 3, 1.4), BARK, 14, 40, 8);
    part(pc, limb([[58, 48], [76, 42], [90, 28]], 6, 2.6), BARK, 74, 40, 18);
    // Tronco ancestral.
    const tx = 46 + sway * 0.6;
    part(pc, limb([[46, 74], [46, 56], [tx, 38]], 17, 14), BARK, 44, 66, 44);
    part(pc, ellipse(46, 80, 26, 7), BARK, 44, 72, 28);
    for (const [x0, y0, x1, y1] of [[34, 40, 30, 82], [42, 36, 40, 66], [58, 40, 62, 74], [66, 56, 70, 84]] as const) pc.line([[x0 + sway * 0.4, y0], [x1, y1]], '#241410');
    for (const [x0, y0, x1, y1] of [[36, 50, 36, 62], [48, 38, 48, 50], [62, 56, 62, 64]] as const) pc.line([[x0, y0], [x1, y1]], '#b8884f');
    part(pc, ellipse(30, 74, 10, 4), MOSS, 28, 73, 10);
    part(pc, ellipse(60, 44, 9, 4), MOSS, 58, 43, 9);
    // Rostro tallado: ojos brillantes, hueco de la boca con dientes de espina.
    const fx = tx + 6;
    part(pc, ellipse(fx, 56, 15, 13), ['#140a08', '#241410'], fx, 56, 15, true);
    pc.dot(fx - 11, 47, '#684427', 7, 2);
    pc.dot(fx + 2, 45, '#684427', 8, 2);
    part(pc, ellipse(fx - 5, 52, 3.4, 3), GLOW, fx - 5, 52, 3.4);
    part(pc, ellipse(fx + 6, 52, 3.4, 3), GLOW, fx + 6, 52, 3.4);
    pc.dot(fx - 4.5, 51, PUPIL, 2, 3);
    pc.dot(fx + 6.5, 51, PUPIL, 2, 3);
    pc.dot(fx - 7, 50, '#ffffff');
    pc.dot(fx + 4, 50, '#ffffff');
    part(pc, ellipse(fx + 1, 62, 8, 4.5 + pulse * 0.4), ['#2a0610'], fx + 1, 62, 8, true);
    for (let i = 0; i < 4; i++) {
      pc.dot(fx - 5 + i * 3.2, 58.5, '#e8dcaa', 1.5, 2.4);
      pc.dot(fx - 4 + i * 3.2, 64.5, '#e8dcaa', 1.5, 2.2);
    }
    // Espinas del anillo en los brazos y el tronco.
    part(pc, all(spike(14, 34, 7, -2.4, 2.2), spike(10, 28, 7, -2.6, 2.2), spike(80, 38, 7, -0.8, 2.2), spike(86, 32, 7, -0.6, 2.2)), CREAM, 48, 34, 40);
    part(pc, all(spike(24, 66, 8, Math.PI, 2.6), spike(26, 76, 8, Math.PI, 2.6), spike(70, 68, 8, 0, 2.6), spike(68, 78, 8, 0.1, 2.6)), CREAM, 48, 72, 30);
    // Brazo delantero largo y bajo, hacia donde mira.
    part(pc, limb([[62, 62], [78, 66], [92, 74]], 5.6, 2.2), BARK, 78, 66, 16);
    part(pc, all(spike(90, 74, 6, -0.4, 1.6), spike(90, 74, 6, 0.4, 1.6)), BARK, 92, 74, 6);
    // Copa delantera: tres capas de hojas con luz arriba-izquierda.
    const c = sway;
    part(pc, all(ellipse(46 + c, 18, 34, 14), ellipse(20 + c, 30, 13, 10), ellipse(76 + c, 28, 14, 10), ellipse(46 + c, 32, 24, 9)), LEAF, 30 + c, 10, 42);
    part(pc, all(ellipse(40 + c, 12, 22, 8), ellipse(18 + c, 26, 8, 6), ellipse(66 + c, 20, 14, 7)), MOSS, 30 + c, 6, 28);
    for (const [lx, ly, la] of [[12, 22, -2.8], [26, 4, -2.2], [48, -2, -1.6], [70, 2, -0.9], [86, 18, -0.2], [90, 32, 0.4], [6, 34, 2.9], [30, 40, 2.3], [62, 40, 0.8]] as const) {
      part(pc, leaf(lx + c, ly + 8, 11, la, 2.8), LEAF, lx + c, ly, 10);
    }
    // Huevos luminosos y frutos entre las ramas (semillas que eclosionan).
    for (const [ex, ey, er] of [[26, 24, 4.4], [50, 28, 5], [70, 18, 4.4], [84, 34, 3.8], [14, 36, 3.6]] as const) {
      const glow = 0.5 + 0.5 * Math.sin((walk ?? t) * 6 + ex);
      part(pc, ellipse(ex + c, ey, er, er * 1.25), glow > 0.5 ? GLOW : ['#7a6a14', '#c4a830', '#e8d060'], ex + c, ey, er * 1.3);
      pc.dot(ex + c - er * 0.4, ey - er * 0.7, '#ffffff');
    }
    // Hojas sueltas cayendo.
    for (let i = 0; i < 3; i++) {
      const u = ((walk ?? t * 0.5) + i / 3) % 1;
      pc.dot(14 + i * 34 + Math.sin(u * 7 + i) * 5, 36 + u * 40, '#79c455', 2, 1.4);
    }
  },
};

export const PLANT_FOES: Record<string, FoeArt> = {
  pl_sprout: sprout,
  pl_beetle: beetle,
  pl_larva: larva,
  pl_pod: pod,
  pl_treant: treant,
  pl_flytrap: flytrap,
  pl_warden: warden,
  pl_sporemother: sporemother,
  pl_silvaterra: silvaterra,
};
