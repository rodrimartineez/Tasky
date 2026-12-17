import { ellipse, tube, type PixelCanvas, type PartOptions, type Ramp } from '../beast/pixel';
import type { FoeArt } from './types';

type Path = (c: CanvasRenderingContext2D) => void;
const TAU = Math.PI * 2;

/** Rampas (oscuro → claro). */
const DROP: Ramp = ['#1a4f9a', '#2f84d6', '#5cb4f0', '#9ce0ff', '#e0faff']; // agua clara
const CRAB: Ramp = ['#5a1428', '#a82f42', '#dc5a52', '#ff9170', '#ffd2a8']; // caparazón rojo
const CRAB_DK: Ramp = ['#3c0e1e', '#7a2236', '#a82f42', '#d4584c']; // patas y pinza lejana
const PUFF: Ramp = ['#8a4a14', '#cf8a20', '#f2b83a', '#ffe07a', '#fff6c4']; // pez globo amarillo
const PUFF_BELLY: Ramp = ['#d8a860', '#f4d890', '#fff0c0', '#fffbe6']; // panza crema
const SPIKE: Ramp = ['#7a4a22', '#c08a48', '#f0d090', '#fff2cc']; // espinas
const SHARK: Ramp = ['#1c2c46', '#36506e', '#5d7f9e', '#8fb0c8', '#c4dcea']; // lomo de tiburón
const SHARK_BELLY: Ramp = ['#8aa6bc', '#bcd2e0', '#e6f2f8', '#ffffff']; // vientre claro
const MAW: Ramp = ['#3a0a1c', '#6c1430', '#a02444']; // interior de la boca
const TEETH: Ramp = ['#c8d4dc', '#f0f6fa', '#ffffff']; // dientes
const SHELL: Ramp = ['#143c34', '#256a50', '#3f9a68', '#7ccc90', '#c4eeb0']; // caparazón verde
const SHELL_RIM: Ramp = ['#7a5a24', '#b48a3c', '#e0b862', '#f6e0a0']; // borde ámbar
const SKIN: Ramp = ['#2a5a30', '#468a4a', '#6cb862', '#a4e08a']; // piel de tortuga
const CORAL: Ramp = ['#7a2a30', '#c0504a', '#f08068', '#ffc0a0']; // coral de la concha
const KRAKEN: Ramp = ['#1e0e44', '#40208a', '#6a3cb8', '#9a6ce0', '#d4b8ff']; // kraken morado
const KRAKEN_DK: Ramp = ['#140832', '#2c1668', '#4a2a98', '#6a44c0']; // tentáculos traseros
const SUCKER: Ramp = ['#e8c8f0', '#f8e4fa', '#ffffff']; // ventosas
const BEAK: Ramp = ['#5a3a10', '#a87a24', '#e0b448', '#ffe488']; // pico
const HYDRA: Ramp = ['#0c3236', '#16605c', '#28987e', '#5cc8a0', '#b4f0d4']; // hidra verdemar
const HYDRA_BELLY: Ramp = ['#7ab498', '#a8d8b8', '#d4f4d8', '#f0fff0']; // papada
const CREST: Ramp = ['#7a1c3c', '#c03c56', '#f0706a', '#ffb090']; // cresta roja
const LEV: Ramp = ['#0a1c4a', '#16398a', '#2a68c4', '#5a9cec', '#a8d4ff']; // Leviaria, azul profundo
const LEV_BELLY: Ramp = ['#7a9ed0', '#b0cef0', '#dcecff', '#ffffff']; // vientre
const GOLD: Ramp = ['#6a4410', '#b88420', '#f0c040', '#ffe888', '#fffbd0']; // corona dorada
const FOAM: Ramp = ['#5a9cd0', '#9cd0f0', '#d4f0ff', '#ffffff']; // espuma
const PEARL: Ramp = ['#9ab8d8', '#d8ecff', '#ffffff']; // perlas
const GLOW = '#8ff4ff';
const PUPIL = '#10182c';

const P = (pc: PixelCanvas, path: Path, ramp: Ramp, cx: number, cy: number, r: number, o: Partial<PartOptions> = {}) =>
  pc.part(path, ramp, { cx, cy, r, ...o });

/** Seno de un ciclo de andar (`k` repeticiones por ciclo, `off` desfase); 0 en reposo. */
const wave = (walk: number | undefined, k = 1, off = 0) => (walk === undefined ? 0 : Math.sin((walk * k + off) * TAU));

/** Escala un trazado desde un punto (por defecto, el suelo). */
const scaled =
  (sx: number, sy: number, path: Path, ox = 48, oy = 86): Path =>
  (c) => {
    c.translate(ox, oy);
    c.scale(sx, sy);
    c.translate(-ox, -oy);
    path(c);
  };

/** Elipse como subtrazado (para unir varias formas en una sola parte). */
const blob =
  (cx: number, cy: number, rx: number, ry: number, rot = 0): Path =>
  (c) => {
    c.moveTo(cx + rx, cy);
    c.ellipse(cx, cy, rx, ry, rot, 0, TAU);
  };

/** Varios trazados en una sola parte. */
const union =
  (...ps: Path[]): Path =>
  (c) =>
    ps.forEach((p) => p(c));

/** Triángulo recto de lados rectos (púas, dientes, aletas). */
const spike =
  (ax: number, ay: number, bx: number, by: number, cx: number, cy: number): Path =>
  (c) => {
    c.moveTo(ax, ay);
    c.lineTo(bx, by);
    c.lineTo(cx, cy);
    c.closePath();
  };

/** Ojo con brillo; `look` lo desplaza hacia donde mira. */
const eye = (pc: PixelCanvas, x: number, y: number, s = 1, look = 0, white = '#eef8ff') => {
  P(pc, ellipse(x, y, 2.8 * s, 3.2 * s), [white], x, y, 3 * s, { flat: true });
  pc.dot(x - 0.6 * s + look, y - 1.5 * s, PUPIL, 2.6 * s, 3.2 * s);
  pc.dot(x - 0.2 * s + look, y - 1.2 * s, '#ffffff', 1, 1);
};

/** Punto de una curva cuadrática (para colocar ventosas y adornos). */
const quad = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, u: number) =>
  [(1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * cx + u * u * x1, (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * cy + u * u * y1] as const;

/** Gota: cuerpo en lágrima que se achata al andar. `bud` es el bultito que sugiere que se parte. */
const dropPath: Path = (c) => {
  c.moveTo(48, 28);
  c.bezierCurveTo(52, 44, 73, 54, 73, 70);
  c.bezierCurveTo(73, 82, 62, 88, 48, 88);
  c.bezierCurveTo(34, 88, 23, 82, 23, 70);
  c.bezierCurveTo(23, 54, 44, 44, 48, 28);
  c.closePath();
};

const drawDrop = (pc: PixelCanvas, walk: number | undefined, t: number, k: number, bud: boolean) => {
  // dos botes por ciclo: u recorre 0→1 en cada uno (0 y 1 = en el suelo)
  const u = walk === undefined ? 0 : (walk * 2) % 1;
  const air = walk === undefined ? 0 : Math.sin(u * Math.PI);
  // aplastada al caer y al despegar (gelatina), estirada en el aire
  const sq = walk === undefined ? 0.06 + Math.sin(t * 3) * 0.05 : Math.max(0, 1 - Math.min(u, 1 - u) / 0.2);
  const sx = k * (1 - 0.1 * air + 0.15 * sq);
  const sy = k * (1 + 0.2 * air - 0.2 * sq);
  const lift = air * 14 * k;
  const X = (x: number) => 48 + (x - 48) * sx;
  const Y = (y: number) => 86 - (86 - y) * sy - lift;
  const wob = walk === undefined ? 0 : Math.sin(u * Math.PI * 3) * (1 - u) * 0.8;
  const shape = bud ? union(dropPath, blob(78 + wob * 3, 76 - air * 3, 8, 8)) : dropPath;
  const body: Path = (c) => (c.translate(0, -lift), scaled(sx, sy, shape)(c));
  P(pc, body, DROP, X(48), Y(66), 28 * k);
  // salpicadura al caer: gotitas que saltan a los lados
  if (walk !== undefined && sq > 0.25) {
    const s = (sq - 0.25) * 10 * k;
    [-1, 1].forEach((d) => {
      P(pc, blob(48 + d * (26 + s) * k, 82 - s * 0.8, 3.2 * k, 3.2 * k), DROP, 48 + d * 26 * k, 82, 3 * k, { noInnerLine: true });
    });
  }
  // brillo que se desliza con el bote
  const g = walk === undefined ? Math.sin(t * 2) * 1.2 : (air - 0.5) * 5;
  pc.dot(X(35) + g * k, Y(60), '#ffffff', 5 * k, 2.5 * k);
  pc.dot(X(32) + g * k, Y(65), '#ffffff', 2.5 * k, 2.5 * k);
  // cara: parpadea y mira hacia arriba al saltar
  const blink = walk === undefined ? t % 3.2 < 0.14 : u > 0.9;
  const look = 0.4 + air * 0.6;
  [[45, 72], [59, 71]].forEach(([x, y]) => {
    if (blink) pc.line([[X(x) - 2.4 * k, Y(y)], [X(x) + 2.4 * k, Y(y)]], '#10182c');
    else eye(pc, X(x), Y(y) - air * 1.5 * k, 1.1 * k, look);
  });
  // boca: sonrisa que se abre al caer
  pc.line([[X(50), Y(80)], [X(54), Y(82 + sq * 2)], [X(58), Y(80)]], '#1a4f9a');
};

/** Cangrejo: caparazón ancho, pinza grande al frente y patas que se levantan una a una. */
const claw = (pc: PixelCanvas, x: number, y: number, k: number, open: number, ramp: Ramp) => {
  P(pc, blob(x, y, 9 * k, 7 * k), ramp, x, y, 9 * k);
  P(pc, spike(x + 3 * k, y - 4 * k, x + 18 * k, y - 6 * k - open, x + 7 * k, y + 1 * k), ramp, x + 10 * k, y - 4 * k, 8 * k);
  P(pc, spike(x + 3 * k, y + 4 * k, x + 17 * k, y + 5 * k + open, x + 7 * k, y - 1 * k), ramp, x + 10 * k, y + 4 * k, 8 * k);
};

const drawCrab = (pc: PixelCanvas, walk: number | undefined, t: number) => {
  const lift = wave(walk, 2) * 1.2;
  const snap = walk === undefined ? Math.max(0, Math.sin(t * 3)) * 2 : 3 + wave(walk, 2) * 2.5;
  // pinza lejana, detrás
  pc.part(tube(58, 56, 64, 44, 66, 38, 2.6, 2.2), CRAB_DK, { cx: 62, cy: 46, r: 8 });
  claw(pc, 70, 32, 0.75, snap * 0.7, CRAB_DK);
  // patas: cuatro, alternas
  const dxs = [-9, -4, 5, 10];
  dxs.forEach((dx, i) => {
    const x = 32 + i * 9;
    const ph = wave(walk, 1, i * 0.25);
    const up = Math.max(0, ph) * 4;
    pc.part(tube(x, 74, x + dx, 70, x + dx * 1.3 + ph * 2, 86 - up, 2.6, 1.5), CRAB_DK, { cx: x + dx, cy: 76, r: 9 });
  });
  // pedúnculos de los ojos
  pc.part(tube(54, 58, 55, 50, 56, 44 + lift, 1.6, 1.4, 6), CRAB_DK, { cx: 55, cy: 50, r: 6 });
  pc.part(tube(62, 58, 63, 51, 64, 45 + lift, 1.6, 1.4, 6), CRAB_DK, { cx: 63, cy: 51, r: 6 });
  // caparazón
  P(pc, ellipse(46, 68, 26, 14), CRAB, 46, 62, 28);
  P(pc, ellipse(46, 78, 22, 4), CRAB_DK, 46, 78, 12, { noInnerLine: true });
  [[36, 62], [46, 58], [56, 62], [41, 68], [52, 68]].forEach(([x, y]) => pc.dot(x, y, '#ffb090', 2, 1.5));
  eye(pc, 56, 42 + lift, 1.3, 0.5);
  eye(pc, 64, 43 + lift, 1.3, 0.5);
  // brazo y pinza grande, al frente
  pc.part(tube(66, 66, 76, 66, 80, 54 - lift, 4, 3.4), CRAB, { cx: 74, cy: 62, r: 10 });
  claw(pc, 86, 42 - lift, 1.5, snap * 1.4, CRAB);
};

/** Pez globo: redondo, con púas alrededor que crecen y laten antes de dispararlas. */
const drawPuffer = (pc: PixelCanvas, walk: number | undefined, t: number) => {
  const bob = wave(walk, 1) * 2;
  const cy = 62 + bob;
  const swing = wave(walk, 2) * 4;
  const len = 7 + Math.sin(t * 5) * 1.5 + (walk === undefined ? 0 : 1);
  // púas: detrás del cuerpo, repartidas por todo el contorno
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + 0.2;
    const r0 = 21;
    const w = 0.2;
    const ax = 48 + Math.cos(a - w) * r0;
    const ay = cy + Math.sin(a - w) * r0;
    const bx = 48 + Math.cos(a + w) * r0;
    const by = cy + Math.sin(a + w) * r0;
    const tx = 48 + Math.cos(a) * (r0 + len);
    const ty = cy + Math.sin(a) * (r0 + len);
    P(pc, spike(ax, ay, tx, ty, bx, by), SPIKE, tx, ty, 8);
  }
  // cola
  P(pc, spike(26, cy + 1, 4, cy - 16 + swing, 6, cy + 18 + swing), PUFF, 12, cy, 16);
  // cuerpo y panza
  P(pc, ellipse(48, cy, 25, 24), PUFF, 48, cy, 28);
  P(pc, ellipse(52, cy + 12, 17, 9), PUFF_BELLY, 52, cy + 14, 14, { noInnerLine: true });
  // aleta lateral que aletea
  P(pc, ellipse(44, cy + 4, 8, 4, -0.5 + swing * 0.06), PUFF, 44, cy + 4, 8);
  // manchas del lomo
  [[40, cy - 14], [50, cy - 17], [58, cy - 12]].forEach(([x, y]) => pc.dot(x, y, '#cf8a20', 3, 2));
  eye(pc, 62, cy - 6, 1.7, 0.7);
  P(pc, blob(74, cy + 3, 3.4, 2.4), CRAB, 74, cy + 3, 4);
};

/** Tiburón: la aleta dorsal enorme (lo que se ve bajo el agua), mandíbula con dientes y cola que bate. */
const drawShark = (pc: PixelCanvas, walk: number | undefined, t: number) => {
  const sw = wave(walk, 1) * 6;
  const bob = wave(walk, 2) * 1;
  const open = walk === undefined ? 1 + Math.max(0, Math.sin(t * 2)) * 2 : 3 + wave(walk, 2) * 2;
  // cola: pedúnculo y lóbulos
  P(pc, tube(18, 62, 8, 62 + sw * 0.5, 0, 60 + sw, 10, 4), SHARK, 8, 62, 14);
  P(pc, spike(2, 60 + sw, -14, 32 + sw, 12, 56 + sw * 0.5), SHARK, -2, 46 + sw, 18);
  P(pc, spike(2, 62 + sw, -8, 84 + sw * 0.4, 12, 66 + sw * 0.5), SHARK, -2, 74, 14);
  // aleta pectoral lejana
  P(pc, spike(50, 72, 38, 90, 62, 76), SHARK, 50, 80, 12);
  // aleta dorsal grande
  P(pc, spike(34, 52 + bob, 46, 12 + bob, 62, 52 + bob), SHARK, 46, 38, 24);
  // cuerpo
  P(pc, ellipse(48, 64 + bob, 40, 17), SHARK, 44, 56, 44);
  P(pc, ellipse(54, 74 + bob, 32, 8), SHARK_BELLY, 54, 76, 24, { noInnerLine: true });
  // branquias
  [60, 64, 68].forEach((x) => pc.line([[x, 56 + bob], [x - 2, 66 + bob]], '#1c2c46'));
  // boca abierta: interior, mandíbula inferior, dientes
  P(pc, spike(66, 66, 98, 64, 78, 76 + open), MAW, 82, 68, 14);
  P(pc, ellipse(82, 76 + open * 0.8, 14, 5, 0.12), SHARK_BELLY, 82, 76, 10);
  for (let i = 0; i < 5; i++) {
    const x = 72 + i * 5.2;
    P(pc, spike(x, 66, x + 2, 71, x + 4, 65.5), TEETH, x + 2, 68, 3, { noInnerLine: true });
    P(pc, spike(x + 1, 76 + open, x + 3, 71 + open, x + 5, 75.5 + open), TEETH, x + 3, 74, 3, { noInnerLine: true });
  }
  eye(pc, 76, 56 + bob, 1.3, 0.6, '#fff2c0');
  pc.line([[71, 52 + bob], [80, 54 + bob]], '#1c2c46');
  // aleta pectoral cercana
  P(pc, spike(54, 74, 42, 94 + bob, 68, 78), SHARK, 52, 82, 14);
};

/** Tortuga de coral: caparazón abombado con placas y coral, borde ámbar y cabeza al frente. */
const drawTurtle = (pc: PixelCanvas, walk: number | undefined, t: number) => {
  const step = (i: number) => Math.max(0, wave(walk, 1, i * 0.5)) * 3;
  // patas traseras y delanteras (la lejana, detrás)
  P(pc, ellipse(24, 82 - step(1), 7, 5), SKIN, 24, 80, 8);
  P(pc, ellipse(66, 82 - step(0), 7, 5), SKIN, 66, 80, 8);
  // cola
  P(pc, spike(12, 76, 0, 80, 14, 82), SKIN, 8, 79, 6);
  // cabeza
  P(pc, tube(70, 68, 80, 68 + wave(walk, 2) * 1.2, 90, 62, 7, 6), SKIN, 84, 64, 12);
  P(pc, ellipse(92, 61, 8.5, 7), SKIN, 92, 59, 10);
  P(pc, blob(98, 64, 4, 2.4), SKIN, 98, 64, 4, { noInnerLine: true });
  eye(pc, 95, 58, 1.2, 0.5, '#fff6d0');
  pc.line([[89, 53], [98, 56]], '#1a3a20');
  // caparazón: cúpula y borde
  P(pc, ellipse(44, 80, 36, 8), SHELL_RIM, 44, 80, 26);
  P(pc, (c) => c.ellipse(44, 74, 33, 36, 0, Math.PI, TAU), SHELL, 36, 56, 40);
  // placas
  const seam = '#143c34';
  pc.line([[44, 40], [44, 72]], seam);
  pc.line([[26, 48], [34, 60], [34, 74]], seam);
  pc.line([[62, 48], [54, 60], [54, 74]], seam);
  pc.line([[16, 66], [34, 62]], seam);
  pc.line([[72, 66], [54, 62]], seam);
  pc.line([[34, 46], [44, 52], [54, 46]], seam);
  // coral que crece en el lomo
  const sway = wave(walk, 1) * 1.2 + Math.sin(t * 2) * 0.5;
  P(pc, tube(34, 46, 30 + sway, 36, 28 + sway, 26, 2.8, 1.6), CORAL, 30, 36, 10);
  P(pc, tube(31, 36, 38 + sway, 32, 40 + sway, 24, 2.2, 1.4, 8), CORAL, 36, 32, 8);
  P(pc, tube(52, 44, 56 + sway, 34, 62 + sway, 28, 2.8, 1.4), CORAL, 56, 36, 10);
  pc.dot(27 + sway, 24, '#ffe0c8', 2, 2);
  pc.dot(40 + sway, 22, '#ffe0c8', 2, 2);
  pc.dot(62 + sway, 26, '#ffe0c8', 2, 2);
  // pata delantera cercana
  P(pc, ellipse(58, 83 - step(1), 8, 5.5), SKIN, 58, 82, 9);
  P(pc, ellipse(32, 83 - step(0), 8, 5.5), SKIN, 32, 82, 9);
};

/** Dibuja un tentáculo (cuadrática) con ventosas en la cara interior. */
const tentacle = (pc: PixelCanvas, p: readonly number[], ramp: Ramp, r0: number, r1: number, suckers = false) => {
  const [x0, y0, cx, cy, x1, y1] = p;
  P(pc, tube(x0, y0, cx, cy, x1, y1, r0, r1, 18), ramp, cx, cy, Math.hypot(x1 - x0, y1 - y0) * 0.6);
  if (!suckers) return;
  for (let u = 0.2; u < 0.95; u += 0.14) {
    const [x, y] = quad(x0, y0, cx, cy, x1, y1, u);
    const r = r0 + (r1 - r0) * u;
    pc.dot(x - 0.5, y + r * 0.35, SUCKER[1], Math.max(1.4, r * 0.55), Math.max(1.4, r * 0.55));
  }
};

/** Kraken: mantón alto, dos brazos alzados para golpear y varios tentáculos y burbujas. */
const drawKraken = (pc: PixelCanvas, walk: number | undefined, t: number) => {
  const w = (i: number) => wave(walk, 1, i * 0.18);
  const idle = Math.sin(t * 2) * 1.2;
  // brazos alzados con la punta enroscada
  const aL = w(0) * 5 + idle;
  const aR = w(3) * 5 - idle;
  tentacle(pc, [18, 62, -22, 50 + aL, -12, 12 + aL], KRAKEN_DK, 9, 3.6, true);
  tentacle(pc, [-12, 12 + aL, -8, 0 + aL, 2, 6 + aL], KRAKEN_DK, 3.6, 1.8);
  tentacle(pc, [74, 56, 112, 50 + aR, 100, 12 + aR], KRAKEN_DK, 9, 3.6, true);
  tentacle(pc, [100, 12 + aR, 96, 0 + aR, 86, 6 + aR], KRAKEN_DK, 3.6, 1.8);
  // tentáculos traseros en el suelo
  tentacle(pc, [26, 68, 4 + w(1) * 4, 80, 2, 86], KRAKEN_DK, 8, 2.4);
  tentacle(pc, [66, 68, 90 + w(2) * 4, 80, 96, 86], KRAKEN_DK, 8, 2.4);
  // mantón y cabeza
  const head = union(blob(38, 32, 26, 31, -0.28), blob(52, 50, 27, 22));
  P(pc, head, KRAKEN, 36, 30, 48);
  // lunares del mantón
  [[28, 22, 3], [40, 14, 2.4], [44, 28, 3], [22, 38, 2.2], [34, 36, 2.6]].forEach(([x, y, r]) => P(pc, blob(x, y, r, r), KRAKEN_DK, x, y, r, { noInnerLine: true }));
  pc.dot(30, 12, '#d4b8ff', 5, 2);
  pc.dot(26, 17, '#d4b8ff', 2.5, 2);
  // ojos enormes con cejas de furia
  eye(pc, 44, 46, 2.3, 0.8, '#ffe8a0');
  eye(pc, 62, 45, 2.7, 0.9, '#ffe8a0');
  pc.line([[36, 38], [46, 42], [50, 44]], '#1e0e44');
  pc.line([[54, 36], [64, 38], [72, 44]], '#1e0e44');
  // pico
  P(pc, spike(68, 56, 84, 62, 68, 70), BEAK, 74, 62, 10);
  // tentáculos delanteros
  tentacle(pc, [34, 64, 10 + w(4) * 5, 76, 14, 86], KRAKEN, 9, 3.6, true);
  tentacle(pc, [50, 70, 46 + w(5) * 5, 82, 56, 88], KRAKEN, 9, 3.4, true);
  tentacle(pc, [66, 66, 92 + w(6) * 5, 74, 82, 87], KRAKEN, 9, 3.6, true);
  // burbujas que atrapan
  [[88, 38 + idle * 2, 5], [100, 56 - idle, 3.4], [-6, 56 + idle, 4]].forEach(([x, y, r]) => {
    P(pc, blob(x, y, r, r), DROP, x, y, r, { noInnerLine: true });
    pc.dot(x - r * 0.4, y - r * 0.5, '#ffffff', 1.6, 1.4);
  });
};

/** Cabeza de hidra mirando a la derecha: cresta, cráneo, hocico, mandíbula abierta con colmillos y ojo amarillo. */
const hydraHead = (pc: PixelCanvas, x: number, y: number, s: number, open: number) => {
  P(pc, spike(x - 3 * s, y - 6 * s, x - 16 * s, y - 15 * s, x - 6 * s, y + 3 * s), CREST, x - 9 * s, y - 6 * s, 10 * s);
  P(pc, spike(x - 6 * s, y - 2 * s, x - 20 * s, y - 2 * s, x - 6 * s, y + 6 * s), CREST, x - 12 * s, y, 8 * s);
  P(pc, ellipse(x + 9 * s, y + 6 * s + open * s, 9 * s, 3.4 * s, 0.1 + open * 0.02), HYDRA_BELLY, x + 9 * s, y + 6 * s, 8 * s);
  P(pc, ellipse(x + 10 * s, y + 3.5 * s + open * 0.5 * s, 8 * s, 2.8 * s + open * 0.4 * s), MAW, x + 10 * s, y + 4 * s, 6 * s, { flat: true });
  P(pc, union(blob(x, y, 10 * s, 8 * s), blob(x + 10 * s, y + 1.5 * s, 9 * s, 4.8 * s)), HYDRA, x, y - 3 * s, 14 * s);
  P(pc, spike(x + 12 * s, y + 5 * s, x + 14 * s, y + 5 * s + (4 + open * 0.6) * s, x + 15 * s, y + 5 * s), TEETH, x + 13 * s, y + 7 * s, 3 * s, { noInnerLine: true });
  P(pc, spike(x + 6 * s, y + 5 * s, x + 8 * s, y + 5 * s + (4 + open * 0.6) * s, x + 9 * s, y + 5 * s), TEETH, x + 8 * s, y + 7 * s, 3 * s, { noInnerLine: true });
  eye(pc, x + 3 * s, y - 2.5 * s, 1.1 * s, 0.6, '#ffe14a');
  pc.dot(x + 17 * s, y, '#0c3236', 1.4 * s, 1.4 * s);
};

/** Hidra: cuerpo enroscado de lago, con tres cabezas que se mecen en cuellos largos. */
const drawHydra = (pc: PixelCanvas, walk: number | undefined, t: number) => {
  const sw = (i: number) => (walk === undefined ? Math.sin(t * 1.6 + i * 2) * 1.5 : wave(walk, 1, i * 0.33) * 5);
  const op = (i: number) => (walk === undefined ? 1 + Math.max(0, Math.sin(t * 2 + i)) * 2 : 3 + wave(walk, 2, i * 0.3) * 2);
  // cola enroscada
  P(pc, tube(10, 80, -16, 76, -10, 56, 9, 2.4), HYDRA, -6, 72, 16);
  // cuello central, el más alto
  const neckB = (y1: number) => tube(46, 70, 36 + sw(1), 44, 52 + sw(1) * 0.5, y1, 9, 6.4, 20);
  P(pc, neckB(20), HYDRA, 44, 50, 26);
  hydraHead(pc, 54 + sw(1) * 0.5, 16, 1.5, op(1));
  // cuello izquierdo
  P(pc, tube(26, 72, 0 + sw(0), 56, 14 + sw(0), 30, 8.5, 6, 20), HYDRA, 16, 52, 24);
  hydraHead(pc, 20 + sw(0), 30, 1.3, op(0));
  // cuello derecho
  P(pc, tube(64, 72, 98 + sw(2), 56, 82 + sw(2), 36, 8.5, 6, 20), HYDRA, 80, 54, 24);
  hydraHead(pc, 80 + sw(2), 38, 1.3, op(2));
  // cuerpo
  P(pc, ellipse(44, 74, 38, 14), HYDRA, 38, 66, 40);
  P(pc, ellipse(48, 82, 28, 5), HYDRA_BELLY, 48, 84, 18, { noInnerLine: true });
  // escamas
  for (let i = 0; i < 5; i++) pc.dot(18 + i * 10, 68 + (i % 2) * 5, '#5cc8a0', 3, 2);
  // aletas en la espalda
  P(pc, spike(20, 64, 14, 52, 32, 62), CREST, 22, 60, 10);
  P(pc, spike(56, 63, 60, 50, 70, 64), CREST, 62, 58, 10);
};

/** Leviaria: cetáceo-reina inmenso, con corona de coral dorado, fauces, aletas y luces en los flancos. */
const drawLeviaria = (pc: PixelCanvas, walk: number | undefined, t: number) => {
  const sw = wave(walk, 1) * 6 + (walk === undefined ? Math.sin(t * 1.8) * 2 : 0);
  const open = walk === undefined ? 3 + Math.max(0, Math.sin(t * 1.5)) * 3 : 5 + wave(walk, 2) * 3;
  // espuma del lago a sus pies
  P(pc, ellipse(44, 86, 62, 6), FOAM, 44, 84, 40, { noInnerLine: true });
  // cola alzada con aletas
  P(pc, tube(12, 76, -22, 70, -18 + sw, 30 + sw * 0.3, 15, 5, 22), LEV, -14, 60, 34);
  P(pc, spike(-18 + sw, 32 + sw * 0.3, -44 + sw, 12 + sw * 0.3, -26 + sw, 44), LEV, -30 + sw, 28, 18);
  P(pc, spike(-18 + sw, 32 + sw * 0.3, 8 + sw, 8 + sw * 0.3, -10 + sw, 44), LEV, -6 + sw, 26, 18);
  // aleta pectoral lejana
  P(pc, ellipse(66, 78, 20, 6, 0.5), LEV, 66, 78, 16);
  // aleta dorsal-vela
  P(pc, spike(20, 44, 10, 10, 46, 38), LEV, 24, 32, 22);
  pc.line([[20, 40], [18, 24]], '#16398a');
  pc.line([[28, 40], [24, 28]], '#16398a');
  // cuerpo y cabeza
  P(pc, union(blob(40, 60, 46, 26), blob(80, 58, 24, 23)), LEV, 38, 46, 64);
  P(pc, ellipse(50, 78, 42, 10), LEV_BELLY, 50, 80, 30, { noInnerLine: true });
  // pliegues del vientre
  for (let i = 0; i < 4; i++) pc.line([[24 + i * 10, 72], [30 + i * 10, 82]], '#7a9ed0');
  // fauces
  P(pc, ellipse(92, 69 + open * 0.3, 17, 5 + open * 0.6, 0.1), MAW, 92, 69, 12, { flat: true });
  P(pc, ellipse(88, 74 + open, 19, 6.5, 0.1), LEV, 88, 74, 14);
  for (let i = 0; i < 6; i++) {
    const x = 78 + i * 4.6;
    P(pc, spike(x, 66, x + 2, 66 + 5, x + 4, 66), TEETH, x + 2, 68, 3, { noInnerLine: true });
    P(pc, spike(x + 1, 72 + open, x + 3, 72 + open - 5, x + 5, 72 + open), TEETH, x + 3, 70, 3, { noInnerLine: true });
  }
  // ojo reina, brillante
  P(pc, blob(84, 50, 7, 7.5), GOLD, 84, 50, 8);
  eye(pc, 84, 50, 2.1, 0.6, GLOW);
  pc.line([[74, 41], [86, 44], [94, 50]], '#0a1c4a');
  // corona de coral dorado
  const spires: [number, number, number][] = [[58, 12, 6], [66, 4, 8], [76, -6, 9], [86, 2, 8], [94, 12, 6]];
  spires.forEach(([x, h, w]) => {
    P(pc, spike(x - w * 0.5, 40, x, h, x + w * 0.5, 40), GOLD, x, 28, 14);
    P(pc, blob(x, h, 2.2, 2.2), PEARL, x, h, 3, { noInnerLine: true });
  });
  P(pc, ellipse(76, 40, 22, 3.6), GOLD, 76, 40, 16);
  // luces de los flancos
  const glow = 0.5 + Math.sin(t * 3) * 0.5;
  [[30, 56], [42, 50], [54, 56], [38, 66], [62, 62], [70, 74]].forEach(([x, y], i) => pc.dot(x, y, (i % 2 === 0) === glow > 0.5 ? GLOW : '#4a9cd8', 2.4, 2.4));
  // aleta pectoral cercana
  P(pc, ellipse(56, 82, 22, 7, 0.4), LEV, 56, 80, 18);
};

export const WATER_FOES: Record<string, FoeArt> = {
  wa_droplet: { draw: (pc, walk, t) => drawDrop(pc, walk, t, 1, true), height: 20 },
  wa_dropling: { draw: (pc, walk, t) => drawDrop(pc, walk, t, 0.62, false), height: 12 },
  wa_crab: { draw: drawCrab, height: 20 },
  wa_puffer: { draw: drawPuffer, height: 22 },
  wa_shark: { draw: drawShark, height: 30 },
  wa_turtle: { draw: drawTurtle, height: 30 },
  wa_kraken: { draw: drawKraken, height: 54 },
  wa_hydra: { draw: drawHydra, height: 54 },
  wa_leviaria: { draw: drawLeviaria, height: 54 },
};
