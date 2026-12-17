import { ellipse, tri, tube, type PixelCanvas, type Ramp } from '../beast/pixel';
import type { FoeArt } from './types';

/** Enemigos del mundo de fuego (content/worlds.ts), dibujados a 128 px: ceniza, magma, obsidiana y brasas. */

type Pt = readonly [number, number];
type Path = (c: CanvasRenderingContext2D) => void;

// Rampas (de oscuro a claro).
/** Llama: rojo sangre → naranja → amarillo. */
const FLAME: Ramp = ['#7a1a10', '#d0451a', '#ff8a2a', '#ffd05a'];
/** Corazón de la llama / magma incandescente. */
const CORE: Ramp = ['#ff8a2a', '#ffc13a', '#fff0a0', '#ffffe0'];
/** Magma líquido. */
const MAGMA: Ramp = ['#8a1c0c', '#e0481a', '#ff9a2a', '#ffe27a'];
/** Ceniza y carbón. */
const ASH: Ramp = ['#241c26', '#43394a', '#756879', '#a99ca4'];
/** Roca volcánica chamuscada. */
const ROCK: Ramp = ['#1a1014', '#33201f', '#573330', '#855043'];
/** Obsidiana: negro violáceo con filos. */
const OBSIDIAN: Ramp = ['#0d0916', '#221733', '#3f2e5e', '#6c5c98'];
/** Piel de sapo requemada. */
const TOAD: Ramp = ['#3a1612', '#7a2e1c', '#b8501f', '#e88a3a'];
/** Plumaje del fénix: brasa dorada. */
const PLUME: Ramp = ['#8a2410', '#d8501a', '#ff9a2a', '#ffd86a'];
/** Hueso / cráneo quemado. */
const BONE: Ramp = ['#4a3a38', '#8a7468', '#c4ae98', '#ece0c8'];
/** Pico y garras. */
const GOLD: Ramp = ['#8a5a10', '#d89a1c', '#ffc93a', '#fff0a0'];

const CRACK = '#ffb43a';
const HOT = '#fff0a0';

const TAU = Math.PI * 2;
const poly = (pts: readonly Pt[]): Path => (c) => {
  c.moveTo(...pts[0]);
  for (const q of pts.slice(1)) c.lineTo(...q);
  c.closePath();
};
/** Fase en radianes del ciclo de andar (0 en reposo). */
const phase = (walk: number | undefined) => (walk ?? 0) * TAU;

/** Gota de llama con la base en (x, y) y la punta ladeada `lean`. */
const flame = (x: number, y: number, h: number, w: number, lean: number): Path => (c) => {
  c.moveTo(x - w, y);
  c.quadraticCurveTo(x - w * 1.1, y - h * 0.55, x + lean, y - h);
  c.quadraticCurveTo(x + w * 1.1, y - h * 0.5, x + w, y);
  c.quadraticCurveTo(x, y + w * 0.6, x - w, y);
  c.closePath();
};

/** Pluma/hoja desde (x, y) hacia el ángulo `ang` (rad), de largo `len` y ancho `w`. */
const feather = (x: number, y: number, ang: number, len: number, w: number): Path => (c) => {
  const [dx, dy] = [Math.cos(ang), Math.sin(ang)];
  const [mx, my] = [x + dx * len * 0.55, y + dy * len * 0.55];
  c.moveTo(x, y);
  c.quadraticCurveTo(mx - dy * w, my + dx * w, x + dx * len, y + dy * len);
  c.quadraticCurveTo(mx + dy * w, my - dx * w, x, y);
  c.closePath();
};

/** Llama con corazón claro; `k` la escala (parpadeo). Sin línea interior para que arda de una pieza. */
function fire(pc: PixelCanvas, x: number, y: number, h: number, w: number, lean = 0, k = 1) {
  pc.part(flame(x, y, h * k, w, lean), FLAME, { cx: x, cy: y - h * 0.3, r: h * 0.6, lightX: 0, lightY: 0.7, noInnerLine: true });
  pc.part(flame(x, y - 1, h * k * 0.6, w * 0.55, lean * 0.6), CORE, { cx: x, cy: y - h * 0.2, r: h * 0.4, lightX: 0, lightY: 0.8, noInnerLine: true });
}

/** Parpadeo de las llamas según el tiempo y la fase de andar. */
const flick = (t: number, walk: number | undefined, seed: number) => 1 + Math.sin(t * 11 + seed + phase(walk) * 2) * 0.14;

/** Ojo encendido: óvalo amarillo con pupila; `dx` mira a un lado. */
function eye(pc: PixelCanvas, x: number, y: number, r = 3, rot = 0) {
  pc.part(ellipse(x, y, r, r * 0.75, rot), ['#fff0a0'], { cx: x, cy: y, r, flat: true, noInnerLine: true });
  pc.dot(x + r * 0.2, y - r * 0.35, '#c2301a', Math.max(1, r * 0.55), Math.max(1.4, r * 0.8));
}

/** Pata con rodilla: del hombro (x0, y0) a un pie que oscila y se levanta con la fase `off`. */
function leg(pc: PixelCanvas, ph: number, off: number, x0: number, y0: number, r0: number, r1: number, ramp: Ramp, stride = 6) {
  const fx = x0 + Math.sin(ph + off) * stride;
  const fy = 86 - Math.max(0, Math.cos(ph + off)) * 4;
  pc.part(tube(x0, y0, (x0 + fx) / 2 + 2, (y0 + fy) / 2, fx, fy - r1, r0, r1, 10), ramp, { cx: x0, cy: y0, r: 10 });
  pc.part(ellipse(fx + 2, fy - 1.5, r1 + 2, 2.6), ramp, { cx: fx, cy: fy - 2, r: 5 });
}

/** Chispa de ceniza: pavesa viva que corre y se hincha para estallar. */
function cinder(pc: PixelCanvas, walk: number | undefined, t: number) {
  const ph = phase(walk);
  const hop = walk === undefined ? 0 : -Math.abs(Math.sin(ph)) * 3;
  const y = 63 + hop;
  const k = flick(t, walk, 0);
  // Llamas de la cresta, detrás del cuerpo.
  fire(pc, 36, y - 12, 12, 6, -3, k);
  fire(pc, 47, y - 15, 17, 7, 1, 2 - k);
  fire(pc, 57, y - 11, 11, 5, 4, k);
  // Patitas de carbón.
  for (const [off, x] of [[0, 38], [Math.PI, 54]] as const) {
    const lift = walk === undefined ? 0 : Math.max(0, Math.sin(ph + off)) * 3;
    pc.part(tube(x, y + 14, x + 1, 80, x + 1, 85 - lift, 3.2, 2.4, 6), ASH, { cx: x, cy: 80, r: 6 });
    pc.part(ellipse(x + 3, 85 - lift, 4.5, 2), ASH, { cx: x, cy: 85, r: 4 });
  }
  // Núcleo de brasa y corteza de ceniza.
  pc.part(ellipse(46, y, 22, 19), MAGMA, { cx: 46, cy: y, r: 22, lightX: 0, lightY: 0.3 });
  pc.part(ellipse(38, y - 6, 15, 12, -0.3), ASH, { cx: 36, cy: y - 10, r: 15 });
  pc.part(ellipse(52, y - 13, 8, 5, 0.3), ASH, { cx: 50, cy: y - 14, r: 8 });
  pc.part(ellipse(31, y + 8, 6, 5), ASH, { cx: 30, cy: y + 7, r: 6 });
  pc.line([[44, y - 3], [48, y + 4], [45, y + 11]], CRACK);
  pc.line([[58, y + 2], [54, y + 8]], HOT);
  // Cara: ojos hacia la derecha y boquita hambrienta.
  eye(pc, 52, y + 1, 3.6, 0.2);
  eye(pc, 62, y + 2, 3, 0.2);
  pc.line([[53, y + 11], [57, y + 13], [62, y + 11]], '#5a1408');
  // Chispas que saltan.
  for (let i = 0; i < 3; i++) {
    const u = (t * 0.9 + i / 3 + (walk ?? 0) * 0.5) % 1;
    pc.dot(34 + i * 12 + Math.sin(u * 7 + i) * 3, y - 24 - u * 14, i === 1 ? HOT : CRACK, 1.5, 1.5);
  }
}

/** Babosa de lava: larga, baja y lenta, con corteza en el lomo y un rastro que gotea. */
function lavaslug(pc: PixelCanvas, walk: number | undefined, t: number) {
  const ph = phase(walk);
  const n = 9;
  const seg = (i: number) => {
    const u = i / (n - 1);
    const r = 6 + 5.5 * Math.sin(u * Math.PI * 0.8 + 0.25);
    const wave = walk === undefined ? Math.sin(t * 2 - i * 0.7) * 0.6 : Math.sin(ph - i * 0.75) * 2.2;
    return { x: 14 + i * 6.4, y: 86 - r - wave, r, u };
  };
  const segs = Array.from({ length: n }, (_, i) => seg(i));
  // Charco que deja detrás, con gotas.
  pc.part(ellipse(10, 85, 13, 2.6), MAGMA, { cx: 10, cy: 84, r: 13, lightX: 0, lightY: 0 });
  pc.part(ellipse(2, 86, 4, 1.6), MAGMA, { cx: 2, cy: 85, r: 4, lightX: 0, lightY: 0 });
  // Cuerpo fundido.
  pc.part((c) => segs.forEach(({ x, y, r }) => (c.moveTo(x + r, y), c.arc(x, y, r, 0, TAU))), MAGMA, { cx: 40, cy: 72, r: 34, lightX: -0.2, lightY: 0.2 });
  // Placas de corteza sobre el lomo.
  segs.slice(1, -1).forEach(({ x, y, r }, i) => {
    const lift = r * 0.38;
    pc.part(ellipse(x + 1, y - lift, r * 0.7, r * 0.55), i % 2 ? ASH : ROCK, { cx: x - 2, cy: y - lift - 3, r: r * 0.8 });
  });
  // Cabeza y ojos sobre tallos.
  const h = segs[n - 1];
  pc.part(ellipse(h.x + 4, h.y + 1, 11, 9), MAGMA, { cx: h.x + 2, cy: h.y - 3, r: 12, lightX: -0.2, lightY: 0.1 });
  for (const [dx, dy] of [[0, 0], [8, 2]] as const) {
    const ex = h.x + 2 + dx;
    pc.part(tube(ex, h.y - 6, ex + 1, h.y - 12, ex + 2, h.y - 15 - dy * 0.3, 2.2, 1.8, 6), MAGMA, { cx: ex, cy: h.y - 10, r: 5 });
    eye(pc, ex + 2.5, h.y - 16 - dy * 0.3, 3, 0.1);
  }
  pc.line([[h.x + 8, h.y + 5], [h.x + 12, h.y + 5]], '#5a1408');
  // Gotas que caen del rastro.
  const d = (t * 0.8) % 1;
  pc.dot(8, 78 + d * 6, CRACK, 1.5, 2);
  pc.dot(20, 72 + ((d + 0.5) % 1) * 7, HOT, 1.5, 2);
}

/** Escupebrasas: sapo de piel quemada con la garganta al rojo y una bola de brasa lista para lanzar. */
function spitter(pc: PixelCanvas, walk: number | undefined, t: number) {
  const ph = phase(walk);
  const hop = walk === undefined ? Math.sin(t * 2.4) * 0.6 : -Math.abs(Math.sin(ph)) * 4;
  const y = 66 + hop;
  const pulse = 0.5 + 0.5 * Math.sin(t * 6);
  const stretch = walk === undefined ? 0 : Math.max(0, Math.sin(ph)) * 3;
  // Pata trasera (grande, plegada) y delantera lejana.
  pc.part(ellipse(26, 77 - stretch, 15, 10, -0.2), TOAD, { cx: 22, cy: 72, r: 14 });
  pc.part(ellipse(22 - stretch, 85, 11 + stretch, 2.8), TOAD, { cx: 22, cy: 84, r: 10 });
  // Cuerpo y cabeza anchos.
  pc.part(ellipse(42, y + 2, 28, 18), TOAD, { cx: 36, cy: y - 8, r: 30 });
  pc.part(ellipse(64, y - 6, 18, 14), TOAD, { cx: 58, cy: y - 14, r: 18 });
  // Verrugas de brasa en el lomo.
  for (const [wx, wy, wr] of [[28, y - 12, 4], [38, y - 15, 4.5], [48, y - 14, 3.6], [20, y - 4, 3.4]] as const) {
    pc.part(ellipse(wx, wy, wr, wr * 0.8), MAGMA, { cx: wx - 1, cy: wy - 1, r: wr, lightX: 0, lightY: 0.2 });
  }
  // Saco de la garganta, hinchado y brillante.
  pc.part(ellipse(66, y + 8, 12 + pulse * 2, 8 + pulse * 1.5), MAGMA, { cx: 64, cy: y + 6, r: 13, lightX: 0, lightY: 0.4 });
  // Boca abierta hacia arriba y a la derecha, con el interior encendido.
  pc.part(poly([[66, y - 2], [86, y - 6], [84, y + 3], [68, y + 5]]), ['#3a0a06', '#8a1c0c'], { cx: 76, cy: y, r: 10, lightX: 0, lightY: 0.5 });
  pc.part(tri(78, y - 4, 80, y + 1, 82, y - 4), ASH, { cx: 80, cy: y - 2, r: 3, noInnerLine: true });
  // Ojos saltones sobre la cabeza.
  for (const ex of [58, 69]) {
    pc.part(ellipse(ex, y - 17, 6, 5.2), TOAD, { cx: ex - 1, cy: y - 19, r: 6 });
    eye(pc, ex + 1, y - 17, 3.2);
  }
  // Pata delantera y bola de brasa a punto de salir.
  pc.part(tube(62, y + 8, 66, y + 14, 66 + stretch, 84, 4.5, 3.4, 8), TOAD, { cx: 62, cy: y + 12, r: 8 });
  pc.part(ellipse(69 + stretch, 85, 7, 2.6), TOAD, { cx: 68, cy: 84, r: 6 });
  const bx = 84;
  const by = y - 14 - pulse * 2;
  fire(pc, bx, by + 6, 10, 4.5, -1, flick(t, walk, 2));
  pc.part(ellipse(bx, by + 2, 5.5, 5.5), MAGMA, { cx: bx - 1, cy: by, r: 6, lightX: 0, lightY: 0.3 });
  pc.dot(bx - 1.5, by, HOT, 2, 2);
}

/** Sabueso de magma: lobo agazapado de roca agrietada, melena de fuego y fauces candentes, listo para saltar. */
function hound(pc: PixelCanvas, walk: number | undefined, t: number) {
  const ph = phase(walk);
  const bob = walk === undefined ? Math.sin(t * 3) * 0.5 : -Math.abs(Math.sin(ph)) * 2;
  const y = 54 + bob;
  const k = flick(t, walk, 1);
  // Cola y melena de fuego detrás.
  pc.part(tube(20, y - 2, 10, y - 8, 4, y - 22, 4.5, 2, 12), ROCK, { cx: 14, cy: y - 8, r: 14 });
  fire(pc, 4, y - 19, 22, 5.5, -3, k);
  fire(pc, 34, y - 9, 20, 5, -4, 2 - k);
  fire(pc, 44, y - 11, 26, 6, -2, k);
  fire(pc, 55, y - 6, 20, 5, 1, 2 - k);
  // Patas lejanas, más oscuras (antes del cuerpo).
  leg(pc, ph, Math.PI, 28, y + 8, 5, 3.2, ASH);
  leg(pc, ph, 0, 58, y + 8, 5, 3.2, ASH);
  // Cuerpo de roca con grietas de magma.
  pc.part(ellipse(42, y + 2, 26, 14), ROCK, { cx: 36, cy: y - 6, r: 28 });
  pc.part(ellipse(58, y + 3, 14, 13), ROCK, { cx: 54, cy: y - 4, r: 16 });
  pc.line([[26, y - 6], [32, y - 1], [30, y + 6], [38, y + 9]], CRACK);
  pc.line([[44, y - 11], [47, y - 4], [52, y]], CRACK);
  pc.line([[60, y - 5], [63, y + 3]], HOT);
  // Patas cercanas.
  leg(pc, ph, 0, 26, y + 8, 6, 3.6, ROCK);
  leg(pc, ph, Math.PI, 56, y + 8, 6, 3.6, ROCK);
  // Cabeza: cráneo, hocico y mandíbula con luz de magma por dentro.
  pc.part(poly([[66, y - 9], [78, y - 6], [92, y - 1], [90, y + 4], [74, y + 6], [64, y + 3]]), ['#1a0a08', '#8a1c0c', '#ff7a1c'], { cx: 80, cy: y + 2, r: 12, lightX: 0, lightY: 0.6 });
  pc.part(ellipse(72, y - 3, 11, 10), ROCK, { cx: 68, cy: y - 8, r: 12 });
  pc.part(poly([[70, y - 6], [88, y - 3], [91, y], [84, y + 1], [72, y + 2]]), ROCK, { cx: 80, cy: y - 3, r: 12 });
  // Colmillos y orejas de llama.
  pc.part(tri(80, y + 1, 82, y + 6, 84, y + 1), BONE, { cx: 82, cy: y + 2, r: 3, noInnerLine: true });
  pc.part(tri(87, y, 88, y + 5, 90, y), BONE, { cx: 88, cy: y + 2, r: 3, noInnerLine: true });
  fire(pc, 67, y - 10, 12, 3.6, -2, k);
  fire(pc, 74, y - 12, 10, 3, 1, 2 - k);
  eye(pc, 77, y - 4, 2.6, 0.5);
  pc.dot(90, y - 2, HOT, 1.5, 1.5);
}

/** Gólem de obsidiana: lento y macizo, de cristal negro con las grietas al rojo. */
function obsidian(pc: PixelCanvas, walk: number | undefined, t: number) {
  const ph = phase(walk);
  const bob = walk === undefined ? 0 : -Math.abs(Math.sin(ph)) * 1.5;
  const y = bob;
  const glow = 0.5 + 0.5 * Math.sin(t * 4);
  // Brazo y pierna lejanos.
  const arm = (off: number) => Math.sin(ph + off) * 4;
  pc.part(poly([[20, 32 + y], [32, 30 + y], [30, 60 + y + arm(0) * 0.5], [14, 58 + y + arm(0) * 0.5]]), OBSIDIAN, { cx: 22, cy: 40, r: 18 });
  pc.part(poly([[10, 56 + y + arm(0) * 0.5], [30, 58 + y + arm(0) * 0.5], [32, 76 + y + arm(0)], [14, 78 + y + arm(0)]]), OBSIDIAN, { cx: 20, cy: 62, r: 14 });
  const legFar = Math.max(0, Math.sin(ph + Math.PI)) * 3;
  pc.part(poly([[40, 56], [60, 56], [62, 84 - legFar], [38, 84 - legFar]]), ROCK, { cx: 48, cy: 66, r: 16 });
  pc.part(poly([[36, 84 - legFar], [66, 84 - legFar], [68, 86], [34, 86]]), ROCK, { cx: 50, cy: 84, r: 10 });
  // Torso en facetas, inclinado hacia delante.
  pc.part(poly([[24, 34 + y], [40, 20 + y], [64, 24 + y], [76, 40 + y], [66, 62 + y], [36, 64 + y], [24, 50 + y]]), OBSIDIAN, { cx: 44, cy: 38 + y, r: 32 });
  // Hombreras con cristales.
  pc.part(tri(28, 34 + y, 30, 12 + y, 42, 26 + y), OBSIDIAN, { cx: 32, cy: 24 + y, r: 12 });
  pc.part(tri(56, 26 + y, 62, 8 + y, 70, 30 + y), OBSIDIAN, { cx: 62, cy: 20 + y, r: 12 });
  // Grietas de magma en el pecho y núcleo que late.
  pc.line([[40, 28 + y], [44, 38 + y], [40, 48 + y], [46, 58 + y]], CRACK);
  pc.line([[44, 38 + y], [56, 42 + y], [64, 38 + y]], CRACK);
  pc.line([[56, 42 + y], [58, 52 + y]], HOT);
  pc.part(ellipse(50, 44 + y, 5 + glow * 1.2, 5 + glow * 1.2, Math.PI / 4), CORE, { cx: 50, cy: 44 + y, r: 6, lightX: 0, lightY: 0, noInnerLine: true });
  // Cabeza angular con ojos de brasa.
  pc.part(poly([[54, 8 + y], [70, 8 + y], [78, 18 + y], [68, 28 + y], [54, 24 + y]]), OBSIDIAN, { cx: 62, cy: 14 + y, r: 14 });
  pc.part(poly([[66, 14 + y], [76, 17 + y], [72, 20 + y], [64, 18 + y]]), ['#ff9a2a', '#fff0a0'], { cx: 70, cy: 17 + y, r: 5, noInnerLine: true });
  // Pierna cercana y brazo cercano (fuera de fase).
  const legNear = Math.max(0, Math.sin(ph)) * 3;
  pc.part(poly([[32, 58], [56, 56], [60, 84 - legNear], [32, 84 - legNear]]), OBSIDIAN, { cx: 42, cy: 66, r: 18 });
  pc.part(poly([[28, 84 - legNear], [64, 84 - legNear], [66, 86], [26, 86]]), OBSIDIAN, { cx: 46, cy: 84, r: 12 });
  pc.line([[44, 62], [46, 72], [42, 80]], CRACK);
  const a1 = arm(Math.PI);
  pc.part(poly([[62, 34 + y], [78, 38 + y], [80, 58 + y + a1 * 0.5], [66, 60 + y + a1 * 0.5]]), OBSIDIAN, { cx: 68, cy: 42, r: 18 });
  pc.part(poly([[62, 58 + y + a1 * 0.5], [84, 56 + y + a1 * 0.5], [86, 76 + y + a1], [66, 78 + y + a1]]), OBSIDIAN, { cx: 72, cy: 62, r: 14 });
  pc.line([[70, 44 + y], [74, 54 + y + a1 * 0.5]], CRACK);
  pc.line([[72, 62 + y + a1 * 0.5], [78, 72 + y + a1]], HOT);
}

/** Señor de la Pira: nigromante de fuego, con cráneo astado, capa de llamas, báculo-brasero y una mano que arroja un muro de fuego. */
function pyrelord(pc: PixelCanvas, walk: number | undefined, t: number) {
  const ph = phase(walk);
  const bob = walk === undefined ? Math.sin(t * 2) * 0.8 : -Math.abs(Math.sin(ph)) * 2;
  const y = bob;
  const k = flick(t, walk, 3);
  const sway = Math.sin(ph) * 3;
  // Llamas de fondo y capa hecha jirones.
  for (const [x, h, l] of [[10, 22, -4], [18, 32, -3], [26, 26, -2]] as const) fire(pc, x, 70 + y, h, 6, l, flick(t, walk, x));
  pc.part(poly([[30, 24 + y], [20 - sway, 56 + y], [8 - sway, 86], [18 - sway, 80], [24 - sway, 88], [34 - sway, 80], [44, 86], [56, 40 + y]]), ['#2a0a10', '#5a1418', '#9a2a1c'], { cx: 30, cy: 40, r: 40, lightX: 0, lightY: -0.2 });
  // Falda de la túnica y botas.
  pc.part(poly([[30, 54 + y], [66, 54 + y], [72, 86], [26, 86]]), ASH, { cx: 46, cy: 66, r: 28 });
  pc.line([[32, 84], [38, 78], [44, 86], [52, 78], [60, 86], [68, 80]], '#ff7a1c');
  pc.part(tri(30, 84, 34, 70 + y, 40, 84), ROCK, { cx: 34, cy: 80, r: 8, noInnerLine: true });
  // Brazo lejano levantado: lanza una bola de fuego a la izquierda.
  pc.part(tube(34, 38 + y, 24, 30 + y, 18, 22 + y, 5, 3.6, 8), OBSIDIAN, { cx: 26, cy: 30, r: 12 });
  fire(pc, 14, 20 + y, 20, 7, -2, k);
  pc.part(ellipse(14, 17 + y, 5, 5), MAGMA, { cx: 13, cy: 15 + y, r: 6, lightX: 0, lightY: 0.3, noInnerLine: true });
  // Torso acorazado con brasero en el pecho.
  pc.part(poly([[34, 30 + y], [44, 24 + y], [60, 28 + y], [66, 40 + y], [62, 58 + y], [36, 58 + y], [30, 44 + y]]), OBSIDIAN, { cx: 46, cy: 40 + y, r: 26 });
  pc.part(ellipse(48, 44 + y, 7, 8), MAGMA, { cx: 47, cy: 42 + y, r: 8, lightX: 0, lightY: 0.3 });
  pc.dot(46, 41 + y, HOT, 2, 3);
  pc.line([[36, 36 + y], [40, 44 + y], [38, 54 + y]], CRACK);
  pc.line([[58, 34 + y], [56, 44 + y]], CRACK);
  // Hombreras de pinchos.
  pc.part(ellipse(34, 30 + y, 8, 6), OBSIDIAN, { cx: 32, cy: 28 + y, r: 8 });
  pc.part(tri(28, 28 + y, 26, 16 + y, 36, 26 + y), OBSIDIAN, { cx: 30, cy: 24 + y, r: 8, noInnerLine: true });
  pc.part(ellipse(62, 30 + y, 8, 6), OBSIDIAN, { cx: 60, cy: 28 + y, r: 8 });
  pc.part(tri(60, 26 + y, 66, 12 + y, 70, 28 + y), OBSIDIAN, { cx: 65, cy: 22 + y, r: 8, noInnerLine: true });
  // Báculo-brasero y brazo cercano que lo sujeta.
  pc.part(tube(78, 86, 78, 56, 77, 20 + y, 2.4, 2.4, 14), ROCK, { cx: 78, cy: 50, r: 30 });
  pc.part(poly([[70, 20 + y], [86, 20 + y], [82, 30 + y], [74, 30 + y]]), OBSIDIAN, { cx: 78, cy: 24 + y, r: 8 });
  fire(pc, 78, 22 + y, 24, 8, 2, flick(t, walk, 7));
  fire(pc, 71, 21 + y, 14, 4, -3, flick(t, walk, 9));
  pc.part(tube(62, 34 + y, 72, 40 + y, 78, 42 + y, 5, 4, 8), OBSIDIAN, { cx: 68, cy: 38, r: 10 });
  // Cabeza: cráneo con cuernos y corona de llamas.
  pc.part(tube(40, 18 + y, 34, 8 + y, 36, -2 + y, 3.4, 1.4, 8), BONE, { cx: 36, cy: 8 + y, r: 12 });
  pc.part(tube(58, 18 + y, 64, 8 + y, 62, -2 + y, 3.4, 1.4, 8), BONE, { cx: 62, cy: 8 + y, r: 12 });
  fire(pc, 44, 8 + y, 14, 4, -1, k);
  fire(pc, 52, 6 + y, 18, 4.5, 1, 2 - k);
  pc.part(ellipse(50, 22 + y, 11, 11), BONE, { cx: 46, cy: 17 + y, r: 12 });
  pc.part(poly([[44, 28 + y], [56, 28 + y], [54, 36 + y], [46, 36 + y]]), BONE, { cx: 50, cy: 30 + y, r: 8 });
  pc.line([[47, 31 + y], [47, 35 + y]], '#4a3a38');
  pc.line([[51, 31 + y], [51, 35 + y]], '#4a3a38');
  pc.part(ellipse(46, 21 + y, 3.6, 3.2, -0.3), ['#1a0a08'], { cx: 46, cy: 21 + y, r: 4, flat: true });
  pc.part(ellipse(56, 21 + y, 3.4, 3.2, 0.3), ['#1a0a08'], { cx: 56, cy: 21 + y, r: 4, flat: true });
  pc.dot(45.5, 20.5 + y, HOT, 2, 2);
  pc.dot(55.5, 20.5 + y, HOT, 2, 2);
  pc.dot(50, 26 + y, '#2a1410', 2, 2);
  // Chispas.
  for (let i = 0; i < 4; i++) {
    const u = (t * 0.7 + i / 4) % 1;
    pc.dot(6 + i * 20 + Math.sin(u * 6 + i) * 3, 56 - u * 44, i % 2 ? HOT : CRACK, 1.5, 1.5);
  }
}

/** Fénix Ceniciento: ave de ceniza y brasa con alas de plumas de fuego y una cola de llamas. */
function phoenix(pc: PixelCanvas, walk: number | undefined, t: number) {
  const ph = phase(walk);
  const flap = walk === undefined ? 0.85 + Math.sin(t * 3) * 0.1 : Math.sin(ph);
  const bob = walk === undefined ? Math.sin(t * 2) * 1.2 : Math.cos(ph) * 2;
  const y = bob;
  const k = flick(t, walk, 5);
  const sx = 46;
  const sy = 46 + y;
  // Ángulo base del ala: arriba (-1.9 rad) con flap=1, abajo (1.7 rad) con flap=-1.
  const base = -1.9 + ((1 - flap) / 2) * 3.6;
  const wing = (a0: number, ramp: Ramp, scale: number, ox: number) => {
    for (let i = 0; i < 7; i++) {
      const ang = a0 + i * 0.17;
      const len = (24 + Math.sin((i / 6) * Math.PI) * 10 + i * 0.6) * scale;
      pc.part(feather(sx + ox, sy, ang, len, 4.6 * scale), ramp, { cx: sx + ox + Math.cos(ang) * len * 0.3, cy: sy + Math.sin(ang) * len * 0.3, r: len * 0.7, lightX: -0.2, lightY: 0.6 });
    }
  };
  // Cola de plumas-llama que ondea.
  for (let i = 0; i < 4; i++) {
    const ang = Math.PI - 0.55 + i * 0.3 + Math.sin(t * 5 + i) * 0.06;
    pc.part(feather(34, 54 + y, ang, 38 - i * 2, 4.2), i % 2 ? PLUME : FLAME, { cx: 20, cy: 60 + y, r: 22, lightX: -0.2, lightY: 0.7 });
  }
  // Ala lejana (más oscura, algo más corta y desfasada).
  wing(base + 0.1, FLAME, 0.82, -4);
  // Cuerpo, cuello y cabeza.
  pc.part(ellipse(46, 52 + y, 17, 10, -0.15), PLUME, { cx: 40, cy: 46 + y, r: 18 });
  pc.part(tube(54, 48 + y, 62, 44 + y, 66, 38 + y, 6.5, 5, 8), PLUME, { cx: 60, cy: 42 + y, r: 10 });
  pc.part(ellipse(48, 56 + y, 11, 5, -0.1), ['#d8501a', '#ff9a2a', '#ffd86a', '#fff0a0'], { cx: 46, cy: 55 + y, r: 11, lightX: 0, lightY: 0.3 });
  pc.part(ellipse(68, 38 + y, 8, 7.2), PLUME, { cx: 65, cy: 35 + y, r: 9 });
  // Cresta de llamas y pico dorado.
  fire(pc, 66, 34 + y, 14, 3.4, -3, k);
  fire(pc, 70, 34 + y, 18, 3.8, -5, 2 - k);
  fire(pc, 62, 35 + y, 12, 3, -4, k);
  pc.part(poly([[73, 36 + y], [86, 41 + y], [74, 44 + y]]), GOLD, { cx: 78, cy: 40 + y, r: 8 });
  pc.line([[74, 41 + y], [83, 41.5 + y]], '#8a5a10');
  eye(pc, 70.5, 37 + y, 2.4);
  pc.dot(72, 37 + y, '#2a0a06', 1, 1.5);
  // Garras recogidas.
  pc.part(tube(44, 58 + y, 42, 63 + y, 38, 68 + y, 2.4, 1.6, 6), GOLD, { cx: 42, cy: 62 + y, r: 6 });
  pc.part(tube(50, 58 + y, 49, 64 + y, 46, 69 + y, 2.4, 1.6, 6), GOLD, { cx: 48, cy: 62 + y, r: 6 });
  // Ala cercana, delante, con una hilera de plumas menores.
  wing(base, PLUME, 1, 0);
  wing(base + 0.04, ['#8a2410', '#d8501a', '#ff9a2a', '#ffe27a'], 0.55, 2);
  // Brasas que caen.
  for (let i = 0; i < 4; i++) {
    const u = (t * 0.8 + i / 4) % 1;
    pc.dot(18 + i * 10 + Math.sin(u * 8 + i) * 2, 62 + u * 22, i % 2 ? HOT : CRACK, 1.5, 1.5);
  }
}

/** Magmarca: el volcán hecho criatura; cráter humeante, ríos de lava, cara de roca y puños de basalto. */
function magmarca(pc: PixelCanvas, walk: number | undefined, t: number) {
  const ph = phase(walk);
  const step = (off: number) => Math.max(0, Math.sin(ph + off)) * 3;
  const bob = walk === undefined ? Math.sin(t * 1.6) * 0.6 : -Math.abs(Math.sin(ph)) * 1.5;
  const y = bob;
  const k = flick(t, walk, 11);
  const glow = 0.5 + 0.5 * Math.sin(t * 5);
  // Penacho de erupción sobre el cráter.
  for (const [x, h, w, l] of [[36, 20, 6, -5], [43, 30, 7, -2], [50, 38, 8, 1], [57, 28, 7, 3], [64, 18, 5, 6]] as const) {
    fire(pc, x, 24 + y, h, w, l, flick(t, walk, x));
  }
  // Rocas lanzadas por la erupción.
  for (const [rx, ry, rr] of [[22, 6, 3.4], [78, 10, 3], [70, 0, 2.4]] as const) {
    const u = (t * 0.6 + rx / 90) % 1;
    pc.part(ellipse(rx + Math.sin(u * 6) * 2, ry + Math.cos(u * 6) * 2 + y, rr, rr * 0.85), ROCK, { cx: rx, cy: ry, r: rr + 2 });
    pc.dot(rx - 1, ry - 1 + y, CRACK, 1, 1);
  }
  // Patas de basalto (la más lejana, detrás de la montaña).
  pc.part(poly([[26, 66], [44, 66], [46, 84 - step(Math.PI)], [24, 84 - step(Math.PI)]]), ROCK, { cx: 34, cy: 74, r: 14 });
  pc.part(poly([[22, 84 - step(Math.PI)], [48, 84 - step(Math.PI)], [50, 86], [20, 86]]), ROCK, { cx: 34, cy: 85, r: 12 });
  // Brazo lejano apoyado a la izquierda.
  pc.part(tube(22, 40 + y, 10, 56 + y, 12, 72 + y, 8, 7, 10), ROCK, { cx: 14, cy: 56, r: 18 });
  pc.part(ellipse(12, 76 + y, 9, 8), ROCK, { cx: 9, cy: 72 + y, r: 10 });
  // Montaña: el cuerpo, de roca dentada.
  pc.part(poly([[6, 80 + y], [14, 58 + y], [20, 44 + y], [28, 32 + y], [38, 24 + y], [60, 24 + y], [70, 32 + y], [78, 48 + y], [86, 66 + y], [90, 80 + y], [70, 84 + y], [26, 84 + y]]), ROCK, { cx: 40, cy: 44 + y, r: 52 });
  // Franjas de roca más clara que dan volumen.
  pc.part(poly([[20, 44 + y], [28, 32 + y], [38, 24 + y], [44, 40 + y], [30, 62 + y]]), ['#33201f', '#573330', '#855043', '#a8715a'], { cx: 30, cy: 38 + y, r: 20, noInnerLine: true });
  // Ríos de lava por las laderas.
  pc.part(tube(40, 26 + y, 32, 44 + y, 24, 66 + y, 3, 4.6, 14), MAGMA, { cx: 32, cy: 44 + y, r: 22, lightX: 0, lightY: 0.3 });
  pc.part(tube(54, 26 + y, 62, 36 + y, 68, 48 + y, 2.6, 3.4, 12), MAGMA, { cx: 62, cy: 36 + y, r: 16, lightX: 0, lightY: 0.3 });
  pc.line([[18, 70 + y], [26, 62 + y], [22, 50 + y]], CRACK);
  pc.line([[76, 62 + y], [70, 70 + y], [76, 78 + y]], CRACK);
  // Cráter: borde y lago de lava.
  pc.part(ellipse(49, 24 + y, 17, 6), ASH, { cx: 44, cy: 21 + y, r: 18 });
  pc.part(ellipse(49, 24 + y, 13.5, 3.6), CORE, { cx: 49, cy: 24 + y, r: 12, lightX: 0, lightY: 0.4, noInnerLine: true });
  // Cara: ceño de roca, ojos de magma y fauces con colmillos.
  pc.part(poly([[52, 38 + y], [76, 38 + y], [74, 44 + y], [52, 42 + y]]), ROCK, { cx: 64, cy: 38 + y, r: 12 });
  pc.part(ellipse(58, 47 + y, 5, 4.4, 0.35), CORE, { cx: 58, cy: 47 + y, r: 5, flat: true, noInnerLine: true });
  pc.part(ellipse(70, 48 + y, 4.6, 4.2, 0.35), CORE, { cx: 70, cy: 48 + y, r: 5, flat: true, noInnerLine: true });
  pc.dot(59, 47 + y, '#c2301a', 2, 3);
  pc.dot(71, 48 + y, '#c2301a', 2, 3);
  pc.part(poly([[52, 58 + y], [80, 56 + y], [82, 66 + y], [74, 74 + y], [58, 74 + y], [52, 66 + y]]), ['#1a0606', '#8a1c0c', '#e0481a'], { cx: 66, cy: 70 + y, r: 14, lightX: 0, lightY: 0.6 });
  for (const tx of [56, 62, 68, 74]) pc.part(tri(tx, 58 + y, tx + 2.5, 64 + y + (tx % 2), tx + 5, 57.5 + y), BONE, { cx: tx + 2, cy: 60 + y, r: 4, noInnerLine: true });
  for (const tx of [58, 66, 73]) pc.part(tri(tx, 74 + y, tx + 2.5, 68 + y, tx + 5, 74 + y), BONE, { cx: tx + 2, cy: 72 + y, r: 4, noInnerLine: true });
  pc.part(ellipse(66, 68 + y, 6 + glow * 2, 2.6), CORE, { cx: 66, cy: 68 + y, r: 6, lightX: 0, lightY: 0, noInnerLine: true });
  // Grietas de magma.
  pc.line([[40, 56 + y], [46, 62 + y], [42, 72 + y], [48, 80 + y]], CRACK);
  pc.line([[30, 40 + y], [36, 48 + y]], HOT);
  // Pata cercana y brazo cercano con puño de basalto.
  pc.part(poly([[52, 66], [74, 66], [76, 84 - step(0)], [52, 84 - step(0)]]), ['#1a1014', '#33201f', '#573330', '#855043'], { cx: 62, cy: 74, r: 14 });
  pc.part(poly([[48, 84 - step(0)], [78, 84 - step(0)], [80, 86], [46, 86]]), ROCK, { cx: 62, cy: 85, r: 12 });
  pc.line([[64, 70], [62, 78]], CRACK);
  pc.part(tube(80, 44 + y, 90, 58 + y, 88, 70 + y, 8, 7.5, 10), ROCK, { cx: 86, cy: 54, r: 18 });
  pc.part(ellipse(88, 75 + y, 10, 9), ROCK, { cx: 85, cy: 71 + y, r: 11 });
  pc.line([[84, 72 + y], [88, 76 + y], [86, 80 + y]], CRACK);
  fire(pc, 88, 66 + y, 12, 3.4, 2, k);
}

export const FIRE_FOES: Record<string, FoeArt> = {
  f_cinder: { draw: cinder, height: 20 },
  f_lavaslug: { draw: lavaslug, height: 18 },
  f_spitter: { draw: spitter, height: 22 },
  f_hound: { draw: hound, height: 30 },
  f_obsidian: { draw: obsidian, height: 32 },
  f_pyrelord: { draw: pyrelord, height: 54 },
  f_phoenix: { draw: phoenix, height: 54 },
  f_magmarca: { draw: magmarca, height: 54 },
};
