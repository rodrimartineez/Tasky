import { ellipse, tri, tube, type PixelCanvas, type Ramp } from '../beast/pixel';
import type { FoeArt } from './types';

/** Enemigos del mundo de viento (content/worlds.ts), dibujados a 128 px. */

// Rampas (oscuro → claro)
const CLOUD: Ramp = ['#8fa8cc', '#bcd0ea', '#e4effa', '#ffffff']; // nube y plumas blancas
const SKY: Ramp = ['#2f6aa8', '#4a9ad6', '#86c9ee', '#d2f1fc']; // celeste
const TEAL: Ramp = ['#0e5a68', '#1b8f9c', '#4cc7c3', '#a6f0df']; // turquesa
const NAVY: Ramp = ['#1d2c5c', '#2f4a8c', '#5a82c4', '#9cc0ea']; // armadura de tormenta
const SLATE: Ramp = ['#3a4a6a', '#5a6f94', '#8aa0c4', '#c0d2ea']; // alas lejanas y puntas
const GOLD: Ramp = ['#8c5a1a', '#c88a26', '#f0bd48', '#ffe9a2']; // oro (corona, garras)
const TAWNY: Ramp = ['#7a4a1c', '#b87a34', '#e0a95a', '#f6d79a']; // pelaje de león
const STEEL: Ramp = ['#56688a', '#8ea4c4', '#cfe0f2', '#ffffff']; // acero
const GLOW: Ramp = ['#2bb5c0', '#6fe6e0', '#c4fff4', '#ffffff']; // luz turquesa
const SKIN: Ramp = ['#7f9fc0', '#a9c6df', '#d3e6f2', '#f2faff']; // piel pálida
const BEAK: Ramp = ['#c4661a', '#f09a2c', '#ffc65a', '#ffe6a0']; // picos
const EYE = '#141428';
const STREAK = '#d6eefc'; // estelas de viento

type Path = (c: CanvasRenderingContext2D) => void;
const TAU = Math.PI * 2;
/** Fase del ciclo en radianes (0 en reposo). */
const ph = (w?: number) => (w ?? 0) * TAU;

const part = (pc: PixelCanvas, path: Path, ramp: Ramp, cx: number, cy: number, r: number, o: { flat?: boolean; noInnerLine?: boolean; lightX?: number; lightY?: number } = {}) =>
  pc.part(path, ramp, { cx, cy, r, ...o });

const poly = (pts: readonly (readonly [number, number])[]): Path => (c) => {
  c.moveTo(pts[0][0], pts[0][1]);
  for (const q of pts.slice(1)) c.lineTo(q[0], q[1]);
  c.closePath();
};

/** Pluma: hoja que sale de (x, y) con el ángulo `ang`, largo `len` y ancho `wd`. */
const leaf = (x: number, y: number, ang: number, len: number, wd: number): Path => (c) => {
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  const P = (u: number, v: number): [number, number] => [x + dx * len * u - dy * wd * v, y + dy * len * u + dx * wd * v];
  c.moveTo(x, y);
  c.bezierCurveTo(...P(0.25, 1), ...P(0.75, 0.8), ...P(1, 0));
  c.bezierCurveTo(...P(0.75, -0.8), ...P(0.25, -1), x, y);
};

/** Anillo (corona, halo): elipse con el hueco vaciado. */
const ring = (cx: number, cy: number, rx: number, ry: number, th: number): Path => (c) => {
  c.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  c.moveTo(cx + rx - th, cy);
  c.ellipse(cx, cy, rx - th, ry - th, 0, 0, TAU, true);
};

/** Ojo con iris luminoso y brillo; `fierce` lo achata. */
const eye = (pc: PixelCanvas, x: number, y: number, s: number, iris: Ramp = GLOW, fierce = 0) => {
  part(pc, ellipse(x, y, 2.6 * s, 3 * s * (1 - 0.3 * fierce)), [EYE], x, y, 3, { flat: true });
  part(pc, ellipse(x, y + 0.3, 1.8 * s, 2.2 * s * (1 - 0.3 * fierce)), iris, x, y, 2, { noInnerLine: true, lightX: 0, lightY: 0.8 });
  pc.dot(x - 1.2 * s, y - 1.6 * s, '#ffffff', 1.2, 1.2);
};

/** Embudo de nubes apilado (torbellino): bandas alternas que giran con la fase `a`. */
function funnel(pc: PixelCanvas, cx: number, top: number, bot: number, hwTop: number, hwBot: number, n: number, a: number, sway: number) {
  for (let i = n - 1; i >= 0; i--) {
    const u = i / (n - 1);
    const y = bot + (top - bot) * u;
    const hw = hwBot + (hwTop - hwBot) * u;
    const x = cx + Math.sin(a + i * 0.8) * sway * (1 - u * 0.6);
    const ramp = i % 2 ? CLOUD : SKY;
    part(pc, ellipse(x, y, hw, 5 + u * 2.5), ramp, x, y, hw);
  }
}

/** wi_puff — Nubecilla: nube regordeta que sopla; empuja sin hacer daño. */
const puff: FoeArt = {
  height: 20,
  draw(pc, w) {
    const a = ph(w);
    const b = Math.sin(a) * 2;
    for (const [x, y, rx, ry] of [[30, 66, 12, 10], [66, 64, 14, 12], [44, 52, 15, 13], [58, 54, 12, 11]] as const)
      part(pc, ellipse(x, y + b, rx, ry), CLOUD, x, y + b, rx);
    part(pc, ellipse(48, 66 + b, 28, 14), CLOUD, 48, 62 + b, 28);
    // cara mirando a la derecha
    eye(pc, 58, 62 + b, 0.9, SKY);
    eye(pc, 72, 62 + b, 0.9, SKY);
    pc.dot(55, 67 + b, '#ffb4c4', 4, 2);
    pc.dot(74, 67 + b, '#ffb4c4', 4, 2);
    part(pc, ellipse(68, 71 + b, 3, 2.4 + Math.sin(a * 2)), ['#5a2a3c'], 68, 71 + b, 3, { flat: true });
    // soplo
    const f = 0.6 + 0.4 * Math.sin(a * 2);
    pc.line([[74, 73 + b], [82, 71 + b], [90, 74 + b]], STREAK, f);
    pc.line([[76, 77 + b], [84, 77 + b], [92, 80 + b]], STREAK, f * 0.8);
  },
};

/** wi_gull — Gaviota picotazo: ave afilada en vuelo rasante. */
const gull: FoeArt = {
  height: 20,
  draw(pc, w) {
    const a = ph(w);
    const flap = Math.sin(a);
    const wing = (x: number, y: number, ang: number, ramp: Ramp, tipRamp: Ramp) => {
      part(pc, leaf(x, y, ang, 38, 9), ramp, x + Math.cos(ang) * 18, y + Math.sin(ang) * 18, 22);
      part(pc, leaf(x + Math.cos(ang) * 22, y + Math.sin(ang) * 22, ang, 18, 5), tipRamp, x + Math.cos(ang) * 30, y + Math.sin(ang) * 30, 8);
    };
    const ang = -0.35 - flap * 1.5;
    wing(52, 52, ang + 0.2, SLATE, ['#1c2438', '#2c3a52', '#44587a', '#6a82a8']); // ala lejana
    // estela
    pc.line([[2, 50], [18, 50]], STREAK);
    pc.line([[6, 58], [22, 58]], STREAK);
    part(pc, poly([[30, 54], [8, 48], [12, 56], [30, 62]]), CLOUD, 20, 54, 12);
    part(pc, ellipse(46, 56, 21, 9, -0.1), CLOUD, 44, 54, 20);
    part(pc, ellipse(66, 50, 8, 7), CLOUD, 65, 48, 8);
    part(pc, poly([[72, 48], [86, 53], [72, 55]]), BEAK, 78, 52, 6);
    wing(46, 52, ang, STEEL, ['#2c3a52', '#44587a', '#6a82a8', '#a0b6d4']);
    eye(pc, 68, 49, 0.55, GOLD, 1);
    pc.line([[63, 45], [71, 47]], EYE);
  },
};

/** wi_feather — Plumilla arquera: ave de plumas con un arco; la cuerda se tensa y suelta la pluma que vuelve. */
const feather: FoeArt = {
  height: 22,
  draw(pc, w) {
    const a = ph(w);
    const b = Math.sin(a) * 2;
    const draw = 0.5 + 0.5 * Math.sin(a); // tensión de la cuerda
    // cola larga de pluma y cresta
    part(pc, leaf(40, 66 + b, 2.5, 34, 7), TEAL, 28, 74 + b, 14);
    part(pc, leaf(46, 28 + b, -2.3, 22, 4), SKY, 38, 20 + b, 8);
    part(pc, leaf(48, 28 + b, -1.9, 24, 4), TEAL, 46, 14 + b, 8);
    part(pc, leaf(50, 28 + b, -1.5, 20, 4), SKY, 52, 14 + b, 8);
    // cuerpo, vientre y alita
    part(pc, ellipse(46, 54 + b, 13, 17), TEAL, 44, 50 + b, 17);
    part(pc, ellipse(51, 58 + b, 7, 11), CLOUD, 50, 54 + b, 11, { noInnerLine: true });
    part(pc, leaf(40, 48 + b, 2.6, 22, 6), SKY, 32, 54 + b, 10);
    // cabeza
    part(pc, ellipse(48, 34 + b, 11, 10), TEAL, 45, 30 + b, 11);
    part(pc, tri(57, 33 + b, 68, 37 + b, 57, 40 + b), BEAK, 61, 37 + b, 5);
    eye(pc, 53, 32 + b, 0.8, GOLD, 0.6);
    // arco de pluma
    part(pc, tube(72, 32 + b, 90, 54 + b, 72, 76 + b, 2.4, 1.2), GOLD, 82, 54 + b, 18);
    const sx = 72 - 6 * draw;
    pc.line([[72, 33 + b], [sx, 54 + b], [72, 75 + b]], '#ffffff');
    // pluma-flecha
    part(pc, leaf(sx, 54 + b, 0, 24, 3.2), CLOUD, sx + 12, 54 + b, 12);
    pc.dot(sx + 22, 53.6 + b, '#ffffff', 3, 1.2);
    pc.dot(58, 55 + b, '#2a5a68', 4, 3); // mano
  },
};

/** wi_cyclone — Ciclón vivo: torbellino con cara, restos girando alrededor. */
const cyclone: FoeArt = {
  height: 30,
  draw(pc, w, t) {
    const a = ph(w);
    funnel(pc, 48, 30, 82, 32, 3.5, 8, a, 5);
    // franjas oscuras que giran por el embudo
    for (let i = 0; i < 4; i++) {
      const y = 40 + i * 11;
      const hw = 26 - i * 6;
      const x = 48 + Math.sin(a + i * 0.8) * 4;
      pc.line([[x - hw * 0.7, y + 2], [x, y + 5], [x + hw * 0.7, y + 2]], '#4a8cc0', 0.9);
    }
    // cara en la parte alta
    eye(pc, 50, 36, 0.95, GLOW, 0.8);
    eye(pc, 66, 36, 0.95, GLOW, 0.8);
    pc.line([[44, 29], [54, 33]], EYE);
    pc.line([[72, 29], [62, 33]], EYE);
    part(pc, ellipse(58, 46, 5, 3 + Math.abs(Math.sin(t * 6)) * 0.8), ['#16324e'], 58, 46, 5, { flat: true });
    // restos y chispas de viento orbitando
    for (let k = 0; k < 6; k++) {
      const an = a * 2 + (k * TAU) / 6;
      const x = 48 + Math.cos(an) * (36 - k * 1.5);
      const y = 34 + k * 8 + Math.sin(an) * 3;
      if (k % 2) pc.dot(x, y, '#ffffff', 2, 2);
      else part(pc, leaf(x, y, an + 1.6, 7, 2), CLOUD, x, y, 3);
    }
  },
};

/** wi_griffin — Grifo: cabeza de águila, cuerpo de león y grandes alas; alza el vuelo y cae en picado. */
const griffin: FoeArt = {
  height: 30,
  draw(pc, w) {
    const a = ph(w);
    const flap = Math.sin(a);
    const wingFan = (x: number, y: number, base: number, ramp: Ramp, len: number) => {
      for (let i = 0; i < 5; i++) {
        const an = base - i * 0.28;
        part(pc, leaf(x, y, an, len - i * 3, 8), ramp, x + Math.cos(an) * len * 0.5, y + Math.sin(an) * len * 0.5, len * 0.5);
      }
    };
    const base = -1.55 - flap * 0.4;
    wingFan(46, 48, base - 0.15, SLATE, 40); // ala lejana
    // cola con mechón
    part(pc, tube(24, 58, 8, 62, 10, 44, 3, 2), TAWNY, 14, 56, 10);
    part(pc, ellipse(10, 42, 4, 6), SKY, 10, 42, 6);
    // patas traseras y delanteras
    const step = Math.sin(a) * 2.5;
    part(pc, ellipse(30, 66, 9, 11), TAWNY, 28, 62, 10);
    part(pc, tube(30, 70, 28 + step, 78, 32 + step, 84, 5, 3), TAWNY, 30, 76, 8);
    part(pc, ellipse(34 + step, 85, 7, 3), TAWNY, 34, 84, 6);
    part(pc, ellipse(44, 60, 25, 14), TAWNY, 40, 54, 26);
    part(pc, tube(56, 66, 60 - step, 76, 62 - step, 84, 5, 3), BEAK, 60, 76, 8);
    part(pc, ellipse(64 - step, 85, 7, 3), BEAK, 64, 84, 6);
    pc.dot(68 - step, 84, '#fff6cc', 2, 2);
    // pecho y cuello emplumados
    part(pc, ellipse(60, 54, 12, 14), CLOUD, 56, 48, 14);
    part(pc, ellipse(64, 42, 8, 10), CLOUD, 62, 38, 10);
    // cabeza de águila
    part(pc, leaf(66, 30, -2.6, 16, 4), SKY, 60, 28, 8);
    part(pc, ellipse(70, 34, 9, 8), CLOUD, 68, 31, 9);
    part(pc, poly([[76, 31], [92, 38], [88, 42], [77, 41]]), BEAK, 82, 37, 8);
    eye(pc, 71, 32, 0.65, GOLD, 1);
    pc.line([[66, 27], [75, 31]], EYE);
    wingFan(50, 50, base, STEEL, 46); // ala cercana
  },
};

/** wi_galelord — Señor del Vendaval: espíritu acorazado sobre un torbellino; barre con el brazo y cruza con ráfagas. */
const galelord: FoeArt = {
  height: 54,
  draw(pc, w, t) {
    const a = ph(w);
    const b = Math.sin(a) * 2;
    // capa de viento
    for (let i = 0; i < 4; i++) {
      const y = 30 + i * 9;
      pc.line([[30, y + b], [14 - i * 2, y + 8 + Math.sin(a + i) * 3], [-4 - i * 2, y + 6]], STREAK);
    }
    // brazo trasero alzado, con puño
    part(pc, tube(36, 36 + b, 18, 34 + b, 10, 16 + b, 6, 4), NAVY, 20, 28 + b, 14);
    part(pc, ellipse(9, 14 + b, 5.5, 5), STEEL, 9, 13 + b, 6);
    // torbellino inferior
    funnel(pc, 48, 54 + b, 84, 20, 3, 7, a, 5);
    // torso acorazado
    part(pc, ellipse(48, 44 + b, 16, 18), NAVY, 44, 38 + b, 18);
    part(pc, ellipse(52, 46 + b, 9, 12), SKY, 50, 42 + b, 12, { noInnerLine: true });
    for (const y of [40, 50, 60]) pc.line([[36, y + b], [48, y + 3 + b], [62, y + b]], '#14204a');
    part(pc, ellipse(52, 44 + b, 4, 5), GLOW, 52, 43 + b, 5, { noInnerLine: true });
    // hombreras de nube
    for (const [x, y, r] of [[32, 30, 9], [26, 36, 6], [66, 30, 9], [72, 35, 6]] as const) part(pc, ellipse(x, y + b, r, r * 0.85), CLOUD, x, y + b, r);
    // cabeza con yelmo y cuernos de pluma
    part(pc, leaf(50, 14 + b, -2.4, 30, 5), STEEL, 36, 4 + b, 14);
    part(pc, leaf(54, 14 + b, -1.75, 28, 5), CLOUD, 52, 0 + b, 14);
    part(pc, ellipse(54, 22 + b, 10, 10), STEEL, 50, 18 + b, 11);
    part(pc, ellipse(58, 24 + b, 7, 5.5), ['#10182e'], 58, 24 + b, 7, { flat: true });
    eye(pc, 58, 24 + b, 0.55, GLOW, 1);
    pc.dot(62, 23 + b, '#c4fff4', 3, 1.5);
    // mechón de crin al viento
    for (let i = 0; i < 3; i++) pc.line([[44, 18 + i * 3 + b], [32, 20 + i * 4 + Math.sin(a + i) * 2 + b], [22, 26 + i * 4 + b]], CLOUD[2]);
    // brazo delantero: barrido con arcos de viento
    part(pc, tube(64, 36 + b, 76, 38 + b, 86, 34 + b, 6, 4.5), NAVY, 76, 36 + b, 12);
    part(pc, ellipse(89, 33 + b, 6, 5.5), STEEL, 89, 32 + b, 6);
    const sw = 0.6 + 0.4 * Math.sin(a * 2 + t);
    part(pc, tube(86, 10 + b, 104, 34 + b, 86, 62 + b, 2.2, 0.6), CLOUD, 96, 34 + b, 28);
    pc.line([[84, 18 + b], [96, 34 + b], [84, 52 + b]], '#ffffff', sw);
  },
};

/** wi_zephyr — Caballero del Céfiro: armadura blanca y celeste, capa al viento y estoque en estocada. */
const zephyr: FoeArt = {
  height: 54,
  draw(pc, w, t) {
    const a = ph(w);
    const s = Math.sin(a);
    const lift = (d: number) => Math.max(0, d * Math.cos(a)) * 4;
    // espadas flotantes detrás
    for (const [x, y, ang] of [[14, 26, -0.9], [8, 46, -0.5]] as const) {
      const yy = y + Math.sin(t * 3 + x) * 2;
      part(pc, leaf(x, yy, ang, 22, 2.2), STEEL, x + 8, yy - 4, 8);
      pc.dot(x - 2, yy + 1, '#f0bd48', 3, 2);
    }
    // capa que ondea
    const fl = Math.sin(a + 1) * 3;
    part(pc, poly([[38, 28], [18 + fl, 40], [4, 62 + fl], [14, 82], [34, 70], [42, 54]]), TEAL, 22, 54, 24);
    part(pc, poly([[40, 34], [26 + fl, 48], [20, 68], [34, 66]]), CLOUD, 30, 52, 14, { noInnerLine: true });
    // escudo detrás del cuerpo
    part(pc, poly([[24, 40], [36, 40], [36, 60], [30, 68], [24, 60]]), STEEL, 30, 50, 14);
    pc.line([[30, 42], [30, 64]], '#4a9ad6');
    // piernas (andar)
    for (const d of [-1, 1] as const) {
      const fx = 48 + d * s * 7;
      const fy = 86 - lift(d);
      part(pc, tube(46 + d * 2, 64, 46 + d * 2 + d * s * 3, 74, fx, fy - 3, 6, 4.5), d < 0 ? SLATE : STEEL, 47, 72, 12);
      part(pc, ellipse(fx + 3, fy - 1, 8, 3.2), d < 0 ? NAVY : SKY, fx + 2, fy - 2, 8);
      part(pc, leaf(fx - 3, fy - 3, 2.7, 10, 2.5), CLOUD, fx - 6, fy - 2, 5); // ala en la bota
    }
    // faldón y torso
    part(pc, poly([[36, 60], [60, 60], [64, 74], [32, 74]]), NAVY, 48, 66, 16);
    part(pc, ellipse(48, 46, 14, 17), STEEL, 44, 40, 18);
    part(pc, ellipse(52, 46, 7, 11), CLOUD, 50, 42, 11, { noInnerLine: true });
    part(pc, ellipse(52, 44, 3, 4), GLOW, 52, 43, 4, { noInnerLine: true });
    pc.line([[36, 58], [60, 58]], '#1d2c5c');
    // hombreras
    part(pc, ellipse(34, 32, 8, 6), SKY, 32, 30, 8);
    part(pc, ellipse(62, 32, 8, 6), SKY, 60, 30, 8);
    // brazo con estoque en estocada
    part(pc, tube(60, 34, 70, 38, 78, 40, 5, 4), STEEL, 70, 38, 10);
    part(pc, poly([[80, 38], [100, 37], [112, 40], [100, 41], [80, 42]]), STEEL, 95, 40, 16);
    pc.line([[82, 40], [108, 39]], '#ffffff');
    part(pc, poly([[78, 34], [82, 34], [82, 46], [78, 46]]), GOLD, 80, 40, 6);
    part(pc, ellipse(77, 40, 4.5, 4), STEEL, 77, 39, 5);
    // yelmo con visera, alas y penacho
    part(pc, tube(46, 14, 30, 2, 18, 18 + s * 2, 4.5, 1.2), CLOUD, 32, 8, 12);
    part(pc, ellipse(50, 22, 10, 11), STEEL, 47, 18, 11);
    part(pc, leaf(47, 16, -2.2, 18, 4), SKY, 40, 8, 7);
    part(pc, leaf(53, 15, -1.7, 18, 4), CLOUD, 52, 6, 7);
    part(pc, poly([[52, 21], [62, 21], [62, 26], [52, 26]]), ['#10182e'], 57, 23, 6, { flat: true });
    pc.dot(58, 22, '#6fe6e0', 4, 2);
    pc.dot(58, 22, '#ffffff', 1, 1);
  },
};

/** wi_aeloria — Aeloria, la Tempestad Blanca: reina alada de plumas y nubes, con orbe de viento y halo. */
const aeloria: FoeArt = {
  height: 54,
  draw(pc, w, t) {
    const a = ph(w);
    const flap = Math.sin(a);
    const b = Math.sin(a) * 1.8;
    // halo de viento
    part(pc, ring(50, 24 + b, 22, 22, 3), GLOW, 44, 12 + b, 24);
    part(pc, ring(50, 24 + b, 16, 16, 1.6), TEAL, 44, 16 + b, 18, { noInnerLine: true });
    // alas: abanico lejano y cercano
    const fan = (x: number, y: number, from: number, to: number, n: number, len: number, ramp: Ramp, wd: number) => {
      for (let i = 0; i < n; i++) {
        const an = from + ((to - from) * i) / (n - 1);
        const l = len * (0.78 + 0.22 * Math.sin((i / (n - 1)) * Math.PI));
        part(pc, leaf(x, y, an, l, wd), ramp, x + Math.cos(an) * l * 0.5, y + Math.sin(an) * l * 0.5, l * 0.55);
      }
    };
    fan(52, 40 + b, -1.55 - flap * 0.1, -0.15, 6, 54, SLATE, 8);
    fan(42, 40 + b, -3.25, -1.7 - flap * 0.15, 8, 64, CLOUD, 9);
    // falda de nubes y remolino
    funnel(pc, 46, 56 + b, 84, 22, 4, 7, a, 5);
    part(pc, ellipse(30, 66 + b, 10, 8), CLOUD, 30, 63 + b, 10);
    part(pc, ellipse(64, 66 + b, 10, 8), CLOUD, 62, 63 + b, 10);
    // brazo trasero y torso
    part(pc, tube(40, 40 + b, 32, 52 + b, 30, 62 + b, 4, 3), SKIN, 34, 52 + b, 10);
    part(pc, ellipse(48, 46 + b, 11, 16), CLOUD, 44, 40 + b, 16);
    part(pc, poly([[40, 34 + b], [56, 34 + b], [52, 44 + b], [44, 44 + b]]), GOLD, 48, 38 + b, 9);
    part(pc, ellipse(48, 41 + b, 2.5, 3), GLOW, 48, 40 + b, 3, { noInnerLine: true });
    pc.line([[40, 58 + b], [48, 62 + b], [58, 58 + b]], '#8fa8cc');
    // brazo delantero con el orbe
    part(pc, tube(54, 40 + b, 68, 40 + b, 76, 32 + b, 4.5, 3), SKIN, 66, 38 + b, 10);
    part(pc, ellipse(78, 30 + b, 3.5, 3.2), SKIN, 78, 29 + b, 4);
    const ox = 86;
    const oy = 22 + b;
    part(pc, ellipse(ox, oy, 10, 10), TEAL, ox - 3, oy - 3, 10);
    part(pc, ellipse(ox - 2, oy - 2, 5, 5), GLOW, ox - 3, oy - 3, 5, { noInnerLine: true });
    for (let k = 0; k < 2; k++) {
      const an = a * 2 + k * Math.PI;
      pc.line([[ox + Math.cos(an) * 8, oy + Math.sin(an) * 3], [ox + Math.cos(an + 1.2) * 8, oy + Math.sin(an + 1.2) * 8], [ox + Math.cos(an + 2.4) * 4, oy + Math.sin(an + 2.4) * 8]], '#ffffff');
    }
    // cabello largo al viento
    for (let i = 0; i < 4; i++) {
      const y0 = 18 + i * 3 + b;
      part(pc, tube(44, y0, 28 - i * 2, y0 + 10 + Math.sin(a + i) * 3, 12 - i * 3, y0 + 14, 3.5, 1), CLOUD, 28, y0 + 8, 18);
    }
    // cabeza
    part(pc, ellipse(51, 24 + b, 8.5, 9.5), SKIN, 48, 20 + b, 10);
    eye(pc, 55, 24 + b, 0.7, GLOW, 1);
    eye(pc, 48, 24 + b, 0.6, GLOW, 1);
    pc.line([[50, 29 + b], [55, 29.5 + b]], '#7f9fc0');
    // corona de picos de cristal
    for (let i = 0; i < 5; i++) {
      const x = 42 + i * 4.4;
      const h = 9 + (i === 2 ? 5 : i % 2 ? 0 : 2);
      part(pc, tri(x - 2.2, 16 + b, x, 16 - h + b, x + 2.2, 16 + b), GOLD, x, 12 + b, 6);
    }
    // rachas de viento
    pc.line([[96, 50 + b], [106, 48 + b], [112, 52 + b]], STREAK, 0.6 + 0.4 * Math.sin(a + t));
    pc.line([[90, 58 + b], [102, 58 + b]], STREAK);
  },
};

export const WIND_FOES: Record<string, FoeArt> = {
  wi_puff: puff,
  wi_gull: gull,
  wi_feather: feather,
  wi_cyclone: cyclone,
  wi_griffin: griffin,
  wi_galelord: galelord,
  wi_zephyr: zephyr,
  wi_aeloria: aeloria,
};
