import { ellipse, tube, type PixelCanvas, type Ramp } from '../beast/pixel';
import type { HiSet } from './types';

/** Iconos a 128 px de las pasivas (p_*) y las mejoras de ADN (u_*): objetos sueltos, sin caja ni marco. */

type Pt = readonly [number, number];
type Path = (c: CanvasRenderingContext2D) => void;

// Rampas (de oscuro a claro).
const STEEL: Ramp = ['#262b42', '#566283', '#98a7c8', '#eaf2ff'];
const GOLD: Ramp = ['#6e3f0c', '#c0801a', '#ffc93a', '#fff4ae'];
const WOOD: Ramp = ['#2a160e', '#5a3520', '#8c5c36', '#bf8a56'];
const RED: Ramp = ['#50081c', '#a01a38', '#e84860', '#ffa0ac'];
const GREEN: Ramp = ['#12361a', '#26762f', '#56b946', '#b8f080'];
const PURPLE: Ramp = ['#24104a', '#522892', '#9456dc', '#d8aaff'];
const BLUE: Ramp = ['#0e2456', '#2858ac', '#48a0ea', '#ace4ff'];
const BONE: Ramp = ['#463634', '#887266', '#c6b09a', '#f2e8d0'];
const CREAM: Ramp = ['#7a5a3a', '#c09a64', '#ecd29a', '#fff4d0'];
const FIRE: Ramp = ['#7a1a10', '#d0451a', '#ff8a2a', '#ffe070'];
const GLASS: Ramp = ['#3a6a9a', '#7ab8e0', '#bce8ff', '#f0ffff'];
const STONE: Ramp = ['#2c2a38', '#585468', '#8e8aa0', '#c4c0d4'];

const TAU = Math.PI * 2;
const poly = (pts: readonly Pt[]): Path => (c) => {
  c.moveTo(...pts[0]);
  for (const q of pts.slice(1)) c.lineTo(...q);
  c.closePath();
};
/** Anillo de radios r1 (fuera) y r2 (hueco). */
const ring = (cx: number, cy: number, r1: number, r2: number, ry1 = r1, ry2 = r2): Path => (c) => {
  c.ellipse(cx, cy, r1, ry1, 0, 0, TAU);
  c.moveTo(cx + r2, cy);
  c.ellipse(cx, cy, r2, ry2, 0, 0, TAU, true);
};
/** Hoja/pluma desde (x, y) hacia el ángulo `ang`, de largo `len` y ancho `w`. */
const leaf = (x: number, y: number, ang: number, len: number, w: number): Path => (c) => {
  const [dx, dy] = [Math.cos(ang), Math.sin(ang)];
  const [mx, my] = [x + dx * len * 0.5, y + dy * len * 0.5];
  c.moveTo(x, y);
  c.quadraticCurveTo(mx - dy * w * 1.3, my + dx * w * 1.3, x + dx * len, y + dy * len);
  c.quadraticCurveTo(mx + dy * w * 1.3, my - dx * w * 1.3, x, y);
  c.closePath();
};
/** Corazón grande centrado en (x, y), de ancho `w`. */
const heartPath = (x: number, y: number, w: number): Path => (c) => {
  const h = w * 0.95;
  c.moveTo(x, y + h * 0.5);
  c.bezierCurveTo(x - w * 0.75, y + h * 0.05, x - w * 0.6, y - h * 0.55, x - w * 0.25, y - h * 0.5);
  c.bezierCurveTo(x - w * 0.1, y - h * 0.48, x, y - h * 0.38, x, y - h * 0.25);
  c.bezierCurveTo(x, y - h * 0.38, x + w * 0.1, y - h * 0.48, x + w * 0.25, y - h * 0.5);
  c.bezierCurveTo(x + w * 0.6, y - h * 0.55, x + w * 0.75, y + h * 0.05, x, y + h * 0.5);
  c.closePath();
};
/** Engranaje de `n` dientes con hueco central. */
const gear = (cx: number, cy: number, ro: number, ri: number, hole: number, n = 8): Path => (c) => {
  for (let i = 0; i < n * 4; i++) {
    const a = (i / (n * 4)) * TAU;
    const r = i % 4 < 2 ? ro : ri;
    const p: Pt = [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    if (i === 0) c.moveTo(...p);
    else c.lineTo(...p);
  }
  c.closePath();
  c.moveTo(cx + hole, cy);
  c.arc(cx, cy, hole, 0, TAU, true);
};

const blob = (pc: PixelCanvas, path: Path, ramp: Ramp, cx: number, cy: number, r: number, o: { flat?: boolean; noInnerLine?: boolean; lightX?: number; lightY?: number } = {}) =>
  pc.part(path, ramp, { cx, cy, r, ...o });
/** Destello en cruz. */
function sparkle(pc: PixelCanvas, x: number, y: number, s: number, hex = '#ffffff') {
  pc.dot(x - s, y, hex, s * 2 + 1, 1);
  pc.dot(x, y - s, hex, 1, s * 2 + 1);
}
/** Motas de aura alrededor de un punto. */
function motes(pc: PixelCanvas, pts: readonly Pt[], hex: string) {
  for (const [x, y] of pts) pc.dot(x, y, hex, 2, 2);
}

/** Sortija: aro con engaste arriba (lo dibuja `gem`). */
function drawRing(pc: PixelCanvas, band: Ramp, gem: (pc: PixelCanvas) => void) {
  blob(pc, ring(48, 58, 27, 17, 25, 15), band, 40, 46, 30);
  blob(pc, poly([[34, 36], [62, 36], [68, 48], [48, 46], [28, 48]]), band, 48, 40, 16);
  pc.dot(26, 56, '#ffffff', 2, 8);
  gem(pc);
}

/** Medalla: cinta en V y disco con emblema. */
function drawMedal(pc: PixelCanvas, ribbon: Ramp, disc: Ramp, emblem: (pc: PixelCanvas) => void) {
  blob(pc, poly([[26, 8], [46, 8], [60, 46], [44, 50]]), ribbon, 36, 24, 26);
  blob(pc, poly([[70, 8], [50, 8], [36, 46], [52, 50]]), ribbon, 60, 24, 26);
  blob(pc, ellipse(48, 62, 25, 25), disc, 48, 62, 28);
  blob(pc, ring(48, 62, 20, 17), GOLD, 48, 62, 22, { noInnerLine: true });
  emblem(pc);
}

export const HI_PASSIVES: HiSet = {
  // Piedra de afilar: bloque de piedra con una hoja siendo afilada y chispas.
  p_whetstone: {
    draw(pc) {
      blob(pc, poly([[14, 62], [30, 50], [84, 50], [68, 62]]), STONE, 40, 54, 40);
      blob(pc, poly([[68, 62], [84, 50], [84, 72], [68, 84]]), ['#1c1a28', '#3a3848', '#585468'], 76, 68, 24, { noInnerLine: true });
      blob(pc, poly([[14, 62], [68, 62], [68, 84], [14, 84]]), STONE, 28, 66, 44);
      pc.line([[20, 70], [30, 76]], '#8e8aa0');
      pc.line([[44, 68], [52, 74]], '#8e8aa0');
      blob(pc, poly([[14, 54], [86, 12], [66, 50], [44, 54]]), STEEL, 40, 30, 44);
      pc.line([[18, 53], [84, 14]], '#ffffff');
      blob(pc, tube(8, 56, 12, 58, 26, 54, 6, 6, 6), WOOD, 14, 54, 10);
      for (const [x, y] of [[58, 46], [68, 40], [76, 44], [62, 34]] as const) sparkle(pc, x, y, 2, '#ffe070');
      pc.dot(64, 46, '#ffffff', 2, 2);
    },
  },
  // Reloj de arena: cristal con arena dorada cayendo entre dos tapas.
  p_hourglass: {
    draw(pc) {
      blob(pc, poly([[34, 20], [62, 20], [62, 24], [52, 48], [62, 72], [62, 76], [34, 76], [34, 72], [44, 48], [34, 24]]), GLASS, 40, 40, 36);
      blob(pc, poly([[38, 26], [58, 26], [50, 42], [46, 42]]), GOLD, 46, 34, 14, { noInnerLine: true });
      blob(pc, poly([[47, 52], [49, 52], [58, 72], [38, 72]]), GOLD, 46, 64, 16, { noInnerLine: true });
      pc.dot(47, 44, '#fff4ae', 2, 9);
      blob(pc, poly([[26, 12], [70, 12], [70, 20], [26, 20]]), WOOD, 40, 14, 28);
      blob(pc, poly([[26, 76], [70, 76], [70, 84], [26, 84]]), WOOD, 40, 78, 28);
      pc.dot(40, 28, '#ffffff', 2, 8);
    },
  },
  // Lente ancha: lupa de aro dorado, cristal luminoso y mango de madera.
  p_lens: {
    draw(pc) {
      blob(pc, tube(60, 62, 66, 68, 78, 82, 5, 6), WOOD, 70, 72, 14);
      blob(pc, ellipse(44, 40, 27, 27), GOLD, 36, 30, 30);
      blob(pc, ellipse(44, 40, 21, 21), GLASS, 36, 30, 22, { noInnerLine: true });
      pc.line([[30, 36], [34, 28], [42, 24]], '#ffffff');
      pc.dot(31, 41, '#ffffff', 2, 2);
      sparkle(pc, 56, 28, 3, '#ffffff');
    },
  },
  // Corazón de roble: corazón rojo con corteza y hojas brotando.
  p_heart: {
    draw(pc) {
      blob(pc, heartPath(48, 52, 56), RED, 38, 40, 34);
      pc.line([[30, 50], [36, 58], [44, 62]], '#50081c');
      pc.line([[58, 44], [54, 52], [58, 60]], '#50081c');
      blob(pc, leaf(52, 22, -0.5, 24, 6), GREEN, 60, 18, 14);
      blob(pc, leaf(44, 22, -2.4, 22, 5), GREEN, 36, 14, 12);
      pc.dot(34, 36, '#ffd0d8', 3, 4);
      pc.dot(30, 42, '#ffd0d8', 2, 2);
    },
  },
  // Hierba vital: manojo de hojas con una flor roja.
  p_herb: {
    draw(pc) {
      blob(pc, leaf(48, 84, -1.1, 54, 10), GREEN, 36, 48, 28);
      blob(pc, leaf(48, 84, -2.05, 54, 10), GREEN, 60, 48, 28);
      blob(pc, leaf(48, 84, -1.57, 66, 10), GREEN, 48, 40, 34);
      pc.line([[48, 82], [48, 28]], '#b8f080');
      pc.line([[46, 78], [34, 52]], '#b8f080');
      pc.line([[50, 78], [62, 52]], '#b8f080');
      blob(pc, ellipse(48, 16, 6, 6), RED, 46, 14, 7);
      pc.dot(47, 15, '#ffe070', 2, 2);
      sparkle(pc, 70, 30, 2, '#e8ffb0');
      sparkle(pc, 26, 36, 2, '#e8ffb0');
    },
  },
  // Piedra imán: herradura roja de puntas plateadas con chispas de atracción.
  p_lodestone: {
    draw(pc) {
      blob(pc, tube(26, 70, 48, -8, 70, 70, 9, 9, 28), RED, 34, 30, 30);
      blob(pc, poly([[17, 58], [35, 58], [35, 78], [17, 78]]), STEEL, 24, 64, 12);
      blob(pc, poly([[61, 58], [79, 58], [79, 78], [61, 78]]), STEEL, 68, 64, 12);
      for (const [x, y] of [[44, 82], [52, 86], [48, 76], [40, 88]] as const) pc.dot(x, y, '#98a7c8', 3, 2);
      sparkle(pc, 48, 10, 3, '#ffe070');
    },
  },
  // Tomo de sabiduría: libro violeta con gema y esquineros dorados.
  p_tome: {
    draw(pc) {
      blob(pc, poly([[30, 16], [74, 16], [74, 80], [30, 80]]), CREAM, 40, 30, 50);
      blob(pc, poly([[22, 12], [68, 12], [68, 76], [22, 76]]), PURPLE, 34, 24, 52);
      blob(pc, poly([[22, 12], [30, 12], [30, 76], [22, 76]]), GOLD, 26, 40, 14, { noInnerLine: true });
      for (const [x, y] of [[36, 16], [36, 70], [62, 16], [62, 70]] as const) blob(pc, ellipse(x, y, 4, 4), GOLD, x, y, 5, { noInnerLine: true });
      blob(pc, poly([[46, 30], [58, 44], [46, 58], [34, 44]]), GOLD, 44, 38, 16);
      blob(pc, poly([[46, 36], [53, 44], [46, 52], [39, 44]]), BLUE, 44, 41, 9, { noInnerLine: true });
      sparkle(pc, 74, 14, 3, '#d8aaff');
      sparkle(pc, 18, 82, 2, '#d8aaff');
    },
  },
  // Coraza de escamas: escudo de escamas verdes solapadas.
  p_scales: {
    draw(pc) {
      blob(pc, poly([[20, 10], [76, 10], [76, 48], [64, 70], [48, 86], [32, 70], [20, 48]]), GOLD, 34, 24, 60);
      const widths = [5, 5, 4, 4, 3, 2, 1];
      widths.forEach((n, i) => {
        const y = 22 + i * 9;
        for (let k = 0; k < n; k++) {
          const x = 48 + (k - (n - 1) / 2) * 11;
          blob(pc, poly([[x - 6, y - 7], [x + 6, y - 7], [x + 6, y + 2], [x, y + 9], [x - 6, y + 2]]), GREEN, x - 2, y - 4, 10);
          pc.dot(x - 3, y - 4, '#e8ffb0', 3, 2);
        }
      });
      sparkle(pc, 74, 14, 3, '#e8ffb0');
    },
  },
  // Pluma de halcón: pluma ladeada, listada, con el cálamo claro.
  p_feather: {
    draw(pc) {
      blob(pc, leaf(20, 84, -0.85, 86, 20), WOOD, 44, 50, 40);
      blob(pc, leaf(20, 84, -0.85, 86, 6), CREAM, 44, 50, 30, { noInnerLine: true });
      for (const [x, y] of [[40, 56], [50, 46], [60, 36], [68, 28]] as const) {
        pc.dot(x - 4, y + 3, '#2a160e', 5, 2);
        pc.dot(x + 3, y - 3, '#2a160e', 5, 2);
      }
      pc.line([[20, 84], [74, 22]], '#fff4d0');
      sparkle(pc, 76, 44, 3, '#fff4d0');
    },
  },
  // Vela eterna: vela de cera sobre un platillo, con una llama que no se apaga.
  p_candle: {
    draw(pc) {
      motes(pc, [[26, 40], [70, 34], [30, 20], [66, 12]], '#ffe070');
      blob(pc, poly([[40, 8], [50, 26], [48, 40], [36, 40], [32, 26]]), FIRE, 40, 28, 22, { noInnerLine: true });
      blob(pc, poly([[40, 20], [45, 30], [43, 38], [37, 38], [35, 30]]), ['#ffe070', '#fff4ae', '#ffffff'], 40, 32, 10, { noInnerLine: true });
      blob(pc, poly([[32, 42], [56, 42], [56, 78], [32, 78]]), CREAM, 38, 52, 26);
      blob(pc, poly([[56, 52], [62, 52], [62, 66], [58, 62], [56, 66]]), CREAM, 58, 56, 10, { noInnerLine: true });
      pc.dot(47, 41, '#2a160e', 2, 3);
      blob(pc, ellipse(44, 80, 24, 7), GOLD, 36, 76, 26);
      blob(pc, ellipse(44, 78, 14, 3), GOLD.slice(2), 44, 78, 6, { flat: true, noInnerLine: true });
    },
  },
  // Cuerno gemelo: dos cuernos de hueso con anillos, enfrentados.
  p_horn: {
    draw(pc) {
      blob(pc, tube(70, 82, 82, 40, 52, 14, 11, 2, 22), BONE, 66, 40, 40);
      blob(pc, tube(26, 82, 14, 40, 44, 14, 11, 2, 22), BONE, 24, 40, 40);
      for (const t of [0.25, 0.45, 0.65]) {
        const x = (1 - t) * (1 - t) * 70 + 2 * (1 - t) * t * 82 + t * t * 52;
        const y = (1 - t) * (1 - t) * 82 + 2 * (1 - t) * t * 40 + t * t * 14;
        pc.dot(x - 7, y - 1, '#887266', 14, 2);
        pc.dot(96 - x - 7, y - 1, '#887266', 14, 2);
      }
      sparkle(pc, 48, 44, 3, '#fff4d0');
    },
  },
  // Corazón volátil: corazón agrietado con la luz a punto de estallar.
  p_volatile: {
    draw(pc) {
      const star: Pt[] = [];
      for (let i = 0; i < 16; i++) star.push([48 + Math.cos((i / 16) * TAU) * (i % 2 ? 22 : 44), 50 + Math.sin((i / 16) * TAU) * (i % 2 ? 22 : 44)]);
      blob(pc, poly(star), FIRE, 48, 50, 44, { noInnerLine: true });
      blob(pc, heartPath(48, 52, 50), RED, 38, 42, 30);
      pc.line([[48, 32], [44, 44], [52, 52], [46, 66]], '#ffe070');
      pc.line([[48, 32], [44, 44], [52, 52], [46, 66]], '#ffffff', 0.5);
      pc.dot(32, 42, '#ffd0d8', 3, 4);
    },
  },
  // Tótem maldito: calavera con ojos violetas y aura oscura.
  p_skull: {
    draw(pc) {
      motes(pc, [[20, 24], [76, 18], [14, 58], [82, 52], [28, 82], [70, 84]], '#9456dc');
      blob(pc, poly([[34, 62], [62, 62], [62, 80], [34, 80]]), BONE, 40, 66, 24);
      blob(pc, ellipse(48, 42, 28, 26), BONE, 38, 30, 34);
      blob(pc, ellipse(37, 44, 7, 8), PURPLE.slice(0, 2), 37, 44, 8, { flat: true });
      blob(pc, ellipse(59, 44, 7, 8), PURPLE.slice(0, 2), 59, 44, 8, { flat: true });
      pc.dot(36, 43, '#d8aaff', 3, 3);
      pc.dot(58, 43, '#d8aaff', 3, 3);
      blob(pc, poly([[45, 56], [51, 56], [48, 50]]), PURPLE.slice(0, 1), 48, 54, 4, { flat: true });
      for (const x of [38, 44, 50, 56]) pc.dot(x, 68, '#463634', 1, 10);
      pc.dot(38, 24, '#ffffff', 5, 2);
    },
  },
  // Pastel de Miel: porción de pastel en capas con miel dorada goteando.
  p_tiramisu: {
    draw(pc) {
      blob(pc, poly([[16, 42], [30, 30], [80, 30], [64, 42]]), CREAM, 40, 34, 36);
      blob(pc, poly([[64, 42], [80, 30], [80, 62], [64, 76]]), WOOD, 72, 52, 28);
      blob(pc, poly([[16, 42], [64, 42], [64, 76], [16, 76]]), CREAM, 30, 54, 44);
      blob(pc, poly([[16, 52], [64, 52], [64, 58], [16, 58]]), WOOD, 40, 55, 30, { noInnerLine: true });
      blob(pc, poly([[16, 64], [64, 64], [64, 69], [16, 69]]), WOOD, 40, 66, 30, { noInnerLine: true });
      blob(pc, poly([[16, 40], [64, 40], [64, 46], [58, 46], [58, 56], [53, 56], [53, 46], [38, 46], [38, 60], [32, 60], [32, 46], [22, 46], [22, 52], [16, 52]]), GOLD, 36, 42, 36, { noInnerLine: true });
      blob(pc, poly([[26, 30], [74, 30], [78, 32], [60, 36], [30, 36]]), GOLD, 46, 32, 30, { noInnerLine: true });
      pc.dot(34, 33, '#fff4ae', 6, 2);
      blob(pc, ellipse(68, 20, 5, 4), GOLD, 66, 18, 6);
      pc.dot(64, 14, '#fff4ae', 6, 1);
      sparkle(pc, 22, 20, 2, '#ffe070');
    },
  },
  // Sortija lunar: plata con una luna creciente azul.
  p_silverring: {
    draw(pc) {
      drawRing(pc, STEEL, (p) => {
        blob(p, ellipse(48, 30, 12, 12), BLUE.slice(0, 2), 48, 30, 12, { flat: true, noInnerLine: true });
        blob(p, (c) => {
          c.moveTo(52, 20);
          c.quadraticCurveTo(38, 30, 52, 42);
          c.quadraticCurveTo(44, 30, 52, 20);
        }, ['#bce8ff', '#ffffff'], 46, 30, 8, { noInnerLine: true });
        sparkle(p, 70, 22, 3, '#ace4ff');
        sparkle(p, 24, 28, 2, '#ace4ff');
      });
    },
  },
  // Sortija solar: oro con un sol de rayos.
  p_goldring: {
    draw(pc) {
      drawRing(pc, GOLD, (p) => {
        const rays: Pt[] = [];
        for (let i = 0; i < 16; i++) rays.push([48 + Math.cos((i / 16) * TAU) * (i % 2 ? 8 : 15), 28 + Math.sin((i / 16) * TAU) * (i % 2 ? 8 : 15)]);
        blob(p, poly(rays), FIRE, 48, 28, 15, { noInnerLine: true });
        blob(p, ellipse(48, 28, 8, 8), ['#ff8a2a', '#ffe070', '#ffffff'], 45, 25, 8, { noInnerLine: true });
        sparkle(p, 72, 20, 3, '#ffe070');
        sparkle(p, 22, 24, 2, '#ffe070');
      });
    },
  },
  // Medalla del ocaso: cinta violeta y un sol que se pone en el horizonte.
  p_medalleft: {
    draw(pc) {
      drawMedal(pc, PURPLE, ['#7a2a1a', '#d0451a', '#ff8a2a', '#ffd86a'], (p) => {
        blob(p, (c) => c.arc(48, 66, 14, Math.PI, TAU), FIRE, 44, 58, 16, { noInnerLine: true });
        p.dot(30, 66, '#24104a', 36, 2);
        p.dot(34, 70, '#24104a', 28, 2);
        p.dot(38, 74, '#24104a', 20, 2);
        p.dot(46, 50, '#ffe070', 4, 2);
        p.dot(30, 54, '#ffe070', 2, 2);
        p.dot(66, 54, '#ffe070', 2, 2);
      });
    },
  },
  // Medalla de la aurora: cinta celeste y un sol naciente con rayos.
  p_medalright: {
    draw(pc) {
      drawMedal(pc, BLUE, ['#a04a70', '#e07890', '#ffb0b8', '#fff0e0'], (p) => {
        blob(p, (c) => c.arc(48, 68, 12, Math.PI, TAU), ['#ffb43a', '#ffe070', '#ffffff'], 44, 62, 14, { noInnerLine: true });
        for (const [x, y, w, h] of [[47, 44, 2, 6], [34, 50, 5, 2], [58, 50, 5, 2], [38, 42, 2, 5], [56, 42, 2, 5]] as const) p.dot(x, y, '#fff4ae', w, h);
        p.dot(30, 68, '#2858ac', 36, 2);
      });
    },
  },
  // Caja de engranajes: cofre de latón con un engranaje en el frente.
  p_puzzlebox: {
    draw(pc) {
      blob(pc, poly([[14, 34], [30, 20], [82, 20], [66, 34]]), GOLD, 36, 26, 40);
      blob(pc, poly([[66, 34], [82, 20], [82, 66], [66, 80]]), ['#4a2a08', '#8c5a12', '#c0801a'], 74, 56, 30);
      blob(pc, poly([[14, 34], [66, 34], [66, 80], [14, 80]]), GOLD, 28, 44, 52);
      blob(pc, gear(40, 57, 17, 12, 5, 8), STEEL, 34, 50, 18);
      pc.dot(37, 53, '#262b42', 6, 6);
      for (const [x, y] of [[18, 38], [62, 38], [18, 76], [62, 76]] as const) pc.dot(x, y, '#fff4ae', 3, 3);
      blob(pc, gear(66, 18, 9, 6, 3, 6), STEEL, 62, 14, 9);
      sparkle(pc, 22, 14, 2, '#ffe070');
    },
  },
  // Agilidad: bota de cuero con alas.
  p_boots: {
    draw(pc) {
      blob(pc, leaf(46, 40, 2.9, 30, 8), ['#8a98b8', '#dce6ff', '#ffffff'], 24, 34, 18, { noInnerLine: true });
      blob(pc, leaf(44, 48, 2.6, 26, 7), ['#8a98b8', '#dce6ff', '#ffffff'], 24, 44, 16, { noInnerLine: true });
      blob(pc, poly([[34, 14], [60, 14], [60, 50], [76, 56], [86, 66], [86, 78], [34, 78]]), WOOD, 42, 32, 46);
      blob(pc, poly([[32, 12], [62, 12], [62, 22], [32, 22]]), CREAM, 42, 16, 22);
      blob(pc, poly([[34, 72], [86, 72], [86, 82], [34, 82]]), ['#1a0e08', '#3a2416'], 56, 76, 24, { flat: true });
      for (const y of [34, 42, 50]) pc.dot(44, y, '#fff4d0', 12, 2);
      sparkle(pc, 74, 38, 3, '#ffffff');
    },
  },
  // Piel dura: escudo de bronce con remaches.
  u_armor: {
    draw(pc) {
      blob(pc, poly([[22, 14], [74, 14], [74, 50], [60, 72], [48, 84], [36, 72], [22, 50]]), STEEL, 34, 28, 54);
      blob(pc, poly([[30, 22], [66, 22], [66, 48], [56, 66], [48, 74], [40, 66], [30, 48]]), GOLD, 40, 34, 40);
      blob(pc, poly([[44, 26], [52, 26], [52, 44], [62, 44], [62, 52], [52, 52], [52, 68], [44, 68], [44, 52], [34, 52], [34, 44], [44, 44]]), STEEL, 42, 40, 26, { noInnerLine: true });
      for (const [x, y] of [[26, 18], [70, 18], [26, 44], [70, 44]] as const) pc.dot(x, y, '#ffffff', 3, 3);
      sparkle(pc, 66, 28, 3, '#ffffff');
    },
  },
  // Ferocidad: tres zarpazos rojos con un estallido de golpe crítico.
  u_crit: {
    draw(pc) {
      const burst: Pt[] = [];
      for (let i = 0; i < 20; i++) burst.push([48 + Math.cos((i / 20) * TAU) * (i % 2 ? 14 : 36), 48 + Math.sin((i / 20) * TAU) * (i % 2 ? 14 : 36)]);
      blob(pc, poly(burst), ['#7a1a10', '#d0451a', '#ff8a2a'], 48, 48, 36, { noInnerLine: true });
      for (const o of [-18, 0, 18]) {
        blob(pc, poly([[30 + o, 10], [38 + o, 14], [62 + o, 86], [56 + o, 84]]), ['#8a0a1c', '#e02840', '#ffe8e0'], 44 + o, 40, 50, { noInnerLine: true });
        pc.line([[34 + o, 14], [58 + o, 84]], '#ffffff', 0.8);
      }
      sparkle(pc, 78, 20, 3, '#ffe070');
      sparkle(pc, 18, 76, 3, '#ffe070');
    },
  },
  // Vínculo: dos eslabones dorados entrelazados que sostienen un corazón.
  u_fury: {
    draw(pc) {
      blob(pc, ring(34, 50, 22, 14, 18, 10), GOLD, 26, 40, 24);
      blob(pc, ring(62, 50, 22, 14, 18, 10), STEEL, 56, 40, 24);
      blob(pc, (c) => {
        c.arc(34, 50, 22, -0.6, 0.6);
        c.arc(34, 50, 14, 0.6, -0.6, true);
        c.closePath();
      }, GOLD, 34, 48, 22, { noInnerLine: true });
      blob(pc, heartPath(48, 18, 20), RED, 44, 12, 12);
      sparkle(pc, 48, 82, 3, '#ffe070');
      sparkle(pc, 12, 20, 2, '#ffe070');
      sparkle(pc, 84, 20, 2, '#ace4ff');
    },
  },
  // Segundo aliento: cruz ansada dorada con un halo de vida.
  u_revive: {
    draw(pc) {
      motes(pc, [[18, 30], [78, 26], [16, 64], [80, 60], [26, 84], [70, 86]], '#b8f080');
      blob(pc, ring(48, 28, 16, 8, 18, 10), GOLD, 40, 20, 22);
      blob(pc, poly([[43, 40], [53, 40], [53, 86], [43, 86]]), GOLD, 46, 56, 34);
      blob(pc, poly([[26, 48], [70, 48], [70, 58], [26, 58]]), GOLD, 36, 52, 30);
      pc.dot(44, 40, '#fff4ae', 2, 40);
      sparkle(pc, 48, 10, 3, '#ffffff');
      sparkle(pc, 72, 40, 2, '#e8ffb0');
      sparkle(pc, 24, 40, 2, '#e8ffb0');
    },
  },
  // Frenesí: daga-colmillo veloz con estela fantasma y arcos cinéticos celestes.
  u_haste: {
    draw(pc) {
      // Arcos cinéticos envolventes (velocidad de ataque).
      blob(pc, (c) => {
        c.moveTo(14, 52);
        c.quadraticCurveTo(20, 16, 62, 12);
        c.quadraticCurveTo(30, 26, 24, 54);
        c.closePath();
      }, BLUE, 28, 28, 36, { noInnerLine: true });
      blob(pc, (c) => {
        c.moveTo(82, 42);
        c.quadraticCurveTo(76, 78, 34, 84);
        c.quadraticCurveTo(66, 70, 72, 40);
        c.closePath();
      }, BLUE, 66, 64, 36, { noInnerLine: true });
      // Líneas de velocidad en las estelas.
      pc.line([[16, 40], [26, 24], [46, 15]], '#ace4ff');
      pc.line([[12, 32], [22, 18]], '#ffffff');
      pc.line([[80, 52], [68, 70], [48, 80]], '#ace4ff');
      pc.line([[84, 62], [72, 76]], '#ffffff');
      // Estela fantasma desplazada detrás de la hoja principal.
      blob(pc, poly([[24, 58], [66, 14], [52, 44], [34, 56]]), GLASS, 42, 34, 38, { noInnerLine: true });
      blob(pc, poly([[28, 66], [76, 18], [60, 48], [38, 62]]), BLUE, 50, 42, 34, { noInnerLine: true });
      // Hoja curva principal (daga-colmillo afilada).
      blob(pc, poly([[32, 62], [82, 14], [64, 50], [40, 68]]), STEEL, 54, 36, 44);
      pc.line([[35, 60], [80, 16]], '#ffffff');
      pc.line([[42, 66], [62, 48]], '#ace4ff');
      // Guarda dorada, empuñadura oscura y pomo.
      blob(pc, poly([[24, 50], [46, 72], [41, 77], [19, 55]]), GOLD, 30, 60, 20);
      blob(pc, tube(31, 65, 25, 71, 18, 78, 5, 5, 4), ['#182038', '#2c3d68', '#4a689e'], 24, 71, 12);
      blob(pc, ellipse(17, 79, 6, 6), GOLD, 15, 77, 8);
      pc.dot(15, 77, '#fff4ae', 2, 2);
      // Destellos y motas de energía rápida.
      motes(pc, [[48, 12], [84, 30], [74, 62], [48, 84], [12, 60]], '#ace4ff');
      sparkle(pc, 82, 14, 4, '#ffe070');
      sparkle(pc, 76, 22, 2, '#ffffff');
      sparkle(pc, 22, 26, 3, '#ffe070');
      sparkle(pc, 66, 76, 2, '#ffffff');
    },
  },
};
