import { ellipse, type PixelCanvas, type Ramp } from '../beast/pixel';
import type { HiSet } from './types';

/** Iconos a 128 px del ataque de cada bestia (w_beast_*): un símbolo grande del elemento, sin caja, con brillo y aura. */

type Pt = readonly [number, number];
type Path = (c: CanvasRenderingContext2D) => void;

// Rampas (de oscuro a claro).
const FLAME: Ramp = ['#7a1a10', '#d0451a', '#ff8a2a', '#ffd05a'];
const CORE: Ramp = ['#ff9a2a', '#ffc13a', '#fff0a0', '#ffffe8'];
const WATER: Ramp = ['#0c2a6a', '#1c5cc0', '#38a0f0', '#a8e8ff'];
const BOLT: Ramp = ['#9a5a08', '#e8a010', '#ffe030', '#fffbb0'];
const CRYSTAL: Ramp = ['#2a2250', '#5a58a8', '#98a0e0', '#e8f0ff'];
const ROCK: Ramp = ['#2a1e1c', '#503a34', '#7a5a4c', '#a8846a'];
const LEAF: Ramp = ['#0e3a1a', '#1e7a30', '#48b840', '#b0f070'];
const WIND: Ramp = ['#1a5a62', '#3aa0a8', '#88e0d8', '#eaffff'];

const TAU = Math.PI * 2;
const poly = (pts: readonly Pt[]): Path => (c) => {
  c.moveTo(...pts[0]);
  for (const q of pts.slice(1)) c.lineTo(...q);
  c.closePath();
};
const blob = (pc: PixelCanvas, path: Path, ramp: Ramp, cx: number, cy: number, r: number, o: { flat?: boolean; noInnerLine?: boolean; lightX?: number; lightY?: number } = {}) =>
  pc.part(path, ramp, { cx, cy, r, ...o });
/** Destello en cruz. */
function sparkle(pc: PixelCanvas, x: number, y: number, s: number, hex = '#ffffff') {
  pc.dot(x - s, y, hex, s * 2 + 1, 1);
  pc.dot(x, y - s, hex, 1, s * 2 + 1);
}
/** Motas de aura. */
function motes(pc: PixelCanvas, pts: readonly Pt[], hex: string, s = 2) {
  for (const [x, y] of pts) pc.dot(x, y, hex, s, s);
}
/** Lengua de llama con la base en (x, y) y la punta ladeada `lean`. */
const flame = (x: number, y: number, h: number, w: number, lean: number): Path => (c) => {
  c.moveTo(x - w, y);
  c.bezierCurveTo(x - w * 1.3, y - h * 0.5, x + lean * 0.3, y - h * 0.55, x + lean, y - h);
  c.bezierCurveTo(x + w * 0.5, y - h * 0.55, x + w * 1.3, y - h * 0.45, x + w, y);
  c.quadraticCurveTo(x, y + w * 0.8, x - w, y);
  c.closePath();
};
/** Hoja desde (x, y) hacia el ángulo `ang`. */
const leaf = (x: number, y: number, ang: number, len: number, w: number): Path => (c) => {
  const [dx, dy] = [Math.cos(ang), Math.sin(ang)];
  const [mx, my] = [x + dx * len * 0.5, y + dy * len * 0.5];
  c.moveTo(x, y);
  c.quadraticCurveTo(mx - dy * w * 1.4, my + dx * w * 1.4, x + dx * len, y + dy * len);
  c.quadraticCurveTo(mx + dy * w * 1.4, my - dx * w * 1.4, x, y);
  c.closePath();
};
/** Brazo de espiral de centro (48, 48): círculos que crecen de `r0` a `r1` mientras se alejan. */
const spiral = (a0: number, turns: number, r0: number, r1: number): Path => (c) => {
  const n = 60;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const a = a0 + u * turns * TAU;
    const d = 4 + u * 36;
    const r = r0 + (r1 - r0) * u;
    const x = 48 + Math.cos(a) * d;
    const y = 48 + Math.sin(a) * d * 0.92;
    c.moveTo(x + r, y);
    c.arc(x, y, r, 0, TAU);
  }
};

export const HI_BEAST: HiSet = {
  // Fuego: llamarada de tres lenguas con corazón blanco y brasas.
  w_beast_fire: {
    draw(pc) {
      motes(pc, [[18, 40], [76, 30], [12, 62], [82, 58], [26, 14], [64, 10]], '#ff8a2a');
      motes(pc, [[22, 26], [72, 46], [34, 8], [58, 22]], '#ffe070', 3);
      blob(pc, flame(26, 82, 46, 15, -9), FLAME, 24, 66, 28, { noInnerLine: true });
      blob(pc, flame(70, 82, 52, 16, 10), FLAME, 68, 64, 30, { noInnerLine: true });
      blob(pc, flame(48, 88, 80, 27, 5), FLAME, 46, 62, 48, { noInnerLine: true });
      blob(pc, flame(48, 84, 56, 17, 3), ['#e0481a', '#ff9a2a', '#ffd05a'], 46, 64, 32, { noInnerLine: true });
      blob(pc, flame(48, 82, 32, 10, 2), CORE, 47, 70, 18, { noInnerLine: true });
      pc.dot(44, 56, '#ffffff', 3, 8);
      sparkle(pc, 78, 20, 3, '#fff0a0');
    },
  },
  // Agua: gota enorme con reflejos y una ola rizada en la base.
  w_beast_water: {
    draw(pc) {
      motes(pc, [[14, 36], [82, 28], [10, 70], [84, 62]], '#a8e8ff');
      blob(pc, (c) => {
        c.moveTo(48, 4);
        c.bezierCurveTo(52, 24, 76, 40, 76, 60);
        c.bezierCurveTo(76, 76, 63, 88, 48, 88);
        c.bezierCurveTo(33, 88, 20, 76, 20, 60);
        c.bezierCurveTo(20, 40, 44, 24, 48, 4);
        c.closePath();
      }, WATER, 36, 44, 44);
      blob(pc, (c) => {
        c.moveTo(22, 70);
        c.bezierCurveTo(30, 62, 38, 76, 48, 68);
        c.bezierCurveTo(58, 60, 66, 74, 75, 66);
        c.bezierCurveTo(72, 82, 62, 88, 48, 88);
        c.bezierCurveTo(34, 88, 24, 82, 22, 70);
        c.closePath();
      }, ['#1c5cc0', '#38a0f0', '#a8e8ff'], 50, 74, 24, { noInnerLine: true });
      pc.line([[30, 62], [30, 52], [36, 42], [42, 34]], '#ffffff');
      pc.dot(31, 46, '#ffffff', 3, 4);
      pc.dot(60, 50, '#eaffff', 3, 3);
      blob(pc, (c) => c.arc(82, 14, 5, 0, TAU), WATER, 81, 12, 6);
      blob(pc, (c) => c.arc(14, 16, 4, 0, TAU), WATER, 13, 14, 5);
      sparkle(pc, 70, 30, 3, '#ffffff');
    },
  },
  // Rayo: relámpago grande con arcos eléctricos y halo celeste.
  w_beast_electric: {
    draw(pc) {
      motes(pc, [[12, 30], [84, 24], [10, 64], [86, 68], [30, 8], [70, 86], [20, 86]], '#80e0ff');
      pc.line([[8, 46], [18, 40], [14, 52], [26, 48]], '#80e0ff');
      pc.line([[88, 44], [78, 52], [84, 56], [74, 62]], '#80e0ff');
      blob(pc, poly([[58, 2], [20, 52], [42, 52], [30, 94], [78, 38], [54, 38], [72, 2]]), BOLT, 40, 40, 56, { noInnerLine: true, lightX: -0.2 });
      blob(pc, poly([[60, 14], [34, 48], [52, 48], [44, 78], [66, 42], [48, 42], [62, 14]]), ['#ffe030', '#fffbb0', '#ffffff'], 52, 46, 34, { noInnerLine: true });
      sparkle(pc, 24, 18, 3, '#ffffff');
      sparkle(pc, 76, 72, 3, '#ffffff');
    },
  },
  // Roca: racimo de cristales de roca facetados sobre un lecho de piedra.
  w_beast_stone: {
    draw(pc) {
      motes(pc, [[14, 30], [82, 24], [10, 56], [86, 50], [30, 6], [66, 8]], '#c0b4ff');
      // Cristal izquierdo y derecho, más pequeños.
      blob(pc, poly([[14, 78], [12, 48], [24, 30], [34, 50], [34, 78]]), CRYSTAL, 20, 44, 30);
      blob(pc, poly([[62, 78], [62, 54], [74, 38], [86, 56], [84, 78]]), CRYSTAL, 70, 50, 28);
      // Cristal central: caras clara y oscura.
      blob(pc, poly([[32, 82], [30, 36], [48, 4], [48, 82]]), CRYSTAL, 38, 30, 44, { lightX: -0.3 });
      blob(pc, poly([[48, 82], [48, 4], [66, 36], [64, 82]]), ['#1a1640', '#3a3a88', '#6a70c0'], 58, 40, 40, { noInnerLine: true });
      pc.line([[48, 6], [48, 80]], '#2a2250');
      pc.line([[36, 40], [38, 22], [44, 12]], '#ffffff');
      pc.dot(34, 56, '#e8f0ff', 3, 6);
      // Lecho de roca.
      blob(pc, (c) => {
        c.moveTo(6, 90);
        c.quadraticCurveTo(12, 70, 30, 76);
        c.quadraticCurveTo(48, 66, 66, 76);
        c.quadraticCurveTo(86, 70, 92, 90);
        c.closePath();
      }, ROCK, 36, 76, 40);
      sparkle(pc, 56, 18, 3, '#ffffff');
      sparkle(pc, 22, 36, 2, '#ffffff');
    },
  },
  // Planta: brote con dos hojas grandes nervadas y un capullo, rodeado de luz.
  w_beast_plant: {
    draw(pc) {
      motes(pc, [[14, 24], [82, 16], [8, 56], [88, 50], [48, 4]], '#d0ff90');
      motes(pc, [[22, 8], [72, 30], [20, 84]], '#b0f070', 3);
      // Tallo.
      blob(pc, (c) => {
        c.moveTo(44, 90);
        c.quadraticCurveTo(46, 60, 48, 44);
        c.lineTo(52, 44);
        c.quadraticCurveTo(52, 62, 54, 90);
        c.closePath();
      }, LEAF, 44, 70, 20);
      blob(pc, leaf(48, 60, -2.6, 50, 14), LEAF, 24, 38, 34, { noInnerLine: true });
      blob(pc, leaf(50, 52, -0.55, 54, 15), LEAF, 74, 28, 36, { noInnerLine: true });
      blob(pc, leaf(49, 46, -1.57, 36, 8), LEAF, 48, 28, 20);
      pc.line([[48, 60], [36, 50], [22, 42]], '#d0ff90');
      pc.line([[50, 52], [64, 44], [78, 30]], '#d0ff90');
      pc.line([[49, 46], [49, 14]], '#d0ff90', 0.8);
      blob(pc, (c) => c.arc(49, 12, 5, 0, TAU), ['#d03a6a', '#ff7aa0', '#ffd0e0'], 47, 10, 6);
      sparkle(pc, 20, 22, 3, '#ffffff');
      sparkle(pc, 80, 60, 3, '#ffffff');
    },
  },
  // Viento: remolino de dos brazos con destellos y ráfagas.
  w_beast_wind: {
    draw(pc) {
      motes(pc, [[12, 24], [84, 20], [8, 66], [88, 70], [48, 6], [48, 90]], '#eaffff');
      blob(pc, spiral(0, 1.15, 5, 2), WIND, 48, 40, 40, { noInnerLine: true });
      blob(pc, spiral(Math.PI, 1.15, 5, 2), WIND, 48, 56, 40, { noInnerLine: true });
      blob(pc, ellipse(48, 48, 6, 6), ['#88e0d8', '#eaffff', '#ffffff'], 46, 46, 6, { noInnerLine: true });
      pc.line([[10, 40], [20, 36], [28, 38]], '#eaffff');
      pc.line([[86, 56], [76, 60], [68, 58]], '#eaffff');
      pc.line([[30, 84], [44, 88], [58, 84]], '#88e0d8');
      pc.line([[38, 10], [52, 8], [64, 12]], '#88e0d8');
      sparkle(pc, 76, 24, 3, '#ffffff');
      sparkle(pc, 18, 72, 3, '#ffffff');
    },
  },
};
