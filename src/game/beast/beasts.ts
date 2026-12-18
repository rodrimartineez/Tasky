import { auraFx } from './aura';
import type { EggColor, Form, FormState } from './forms';
import {
  angerMark,
  beastPose,
  bell,
  clamp,
  drawEyes,
  dustPuffs,
  penOf,
  runOf,
  smoothstep,
  sparkPop,
  xformPen,
  type BeastPose,
  type Path,
  type Pen,
  type Pt,
} from './motion';
import { ellipse, furry, heart, PixelCanvas, tri, tube, type PartOptions, type Ramp } from './pixel';

export { runOf };

/**
 * Bestias de agua, electricidad, piedra, planta y viento (la de fuego es el zorro de forms.ts), en sus tres etapas:
 * cría (g = 0), joven (g = 1) y forma final (g = 2, con aura). Cada etapa tiene su propia animación fluida,
 * anatómica y expresiva, además de reacciones al tocarla (feliz, fastidiada, enfadada).
 * Espacio de diseño de 96×96 con el suelo en y = 86.
 */

type Beast = (g: number) => Form;
const EYE = '#140b10';
const CHEEK = '#ff8a8a';
/** Lo rasgados que tiene los ojos cada etapa. */
const FIERCE = [0, 0.35, 0.7];

function hearts(pc: PixelCanvas, p: BeastPose, hx: number, hy: number) {
  if (!p.isHappy) return;
  for (const [i, x0] of [[0, hx - 20], [1, hx + 18]] as const) {
    const u = Math.max(0, p.pk - i * 0.25);
    if (u > 0 && u <= 1) heart(pc, x0 + Math.sin(u * 9) * 1.5, hy - 14 - u * 16);
  }
}

function moodEffects(pc: PixelCanvas, p: BeastPose, hx: number, hy: number) {
  if (p.isAngry) angerMark(pc, hx + 20, hy - 16, p.pk / 2.25);
}

const poly = (pts: Pt[]) => (c: CanvasRenderingContext2D) => {
  c.moveTo(...pts[0]);
  for (const q of pts.slice(1)) c.lineTo(...q);
  c.closePath();
};
const shift = (pts: Pt[], dx: number, dy: number, mirror = 1, k = 1): Pt[] => pts.map(([x, y]) => [dx + x * mirror * k, dy + y * k]);
const all =
  (...fs: Path[]): Path =>
  (c) =>
    fs.forEach((f) => f(c));

/** Hoja desde (x, y) hacia el ángulo `ang`: dos curvas que se juntan en la punta. */
const leaf = (x: number, y: number, ang: number, len: number, w: number): Path => (c) => {
  const [dx, dy] = [Math.cos(ang), Math.sin(ang)];
  const [mx, my] = [x + dx * len * 0.5, y + dy * len * 0.5];
  c.moveTo(x, y);
  c.quadraticCurveTo(mx - dy * w, my + dx * w, x + dx * len, y + dy * len);
  c.quadraticCurveTo(mx + dy * w, my - dx * w, x, y);
  c.closePath();
};
/** Cristal desde su base (x, y) hacia el ángulo `ang` (0 = arriba). */
const crystal = (x: number, y: number, ang: number, len: number, w: number): Path => {
  const [ux, uy, sx, sy] = [Math.sin(ang), -Math.cos(ang), Math.cos(ang), Math.sin(ang)];
  const at = (a: number, b: number): Pt => [x + sx * a + ux * b, y + sy * a + uy * b];
  return poly([at(-w, 0), at(-w * 0.9, len * 0.68), at(0, len), at(w * 0.9, len * 0.68), at(w, 0)]);
};

const auraLevel = (s: FormState) => Math.max(0, Math.min(4, Math.round(s.aura ?? 0)));
const AURA_OPTS = (r: number): PartOptions => ({ cx: 48, cy: 50, r, lightX: 0, lightY: 0, noInnerLine: true });

/** Rampas de aura de cada bestia (nivel 1 a 4), sus nombres y el color del resplandor de fondo. */
const WHITE_AURA: Ramp = ['#6a7a90', '#a0b0c8', '#d0dcec', '#eaf2fa', '#f8fbff', '#ffffff'];
const PURPLE: Ramp = ['#2a0a4a', '#5a1a9a', '#8a3ad8', '#b46cff', '#dcb0ff', '#f8eeff'];
export const ELEMENT_AURAS: Record<Exclude<EggColor, 'fire'>, { names: string[]; glow: string[]; ramps: Ramp[] }> = {
  water: {
    names: ['Agua azul', 'Agua turquesa', 'Agua abisal', 'Agua de plata'],
    glow: ['80,170,240', '60,210,190', '130,100,240', '225,235,250'],
    ramps: [
      ['#06204a', '#0e4690', '#1e78d0', '#56b0f2', '#a8e0ff', '#f0fbff'],
      ['#043a3a', '#0a6a64', '#14a096', '#3cd2c0', '#9af0e2', '#eafffa'],
      ['#1a0a4a', '#3a1a8a', '#5a3ac8', '#8a6af0', '#c0b0ff', '#f2eeff'],
      WHITE_AURA,
    ],
  },
  electric: {
    names: ['Rayo amarillo', 'Rayo azul', 'Rayo morado', 'Rayo blanco'],
    glow: ['255,210,60', '80,160,255', '170,90,255', '235,235,255'],
    ramps: [['#6a4400', '#a87000', '#e0a800', '#ffd21e', '#ffee80', '#fffbe0'], ['#0c1a5a', '#1a3cae', '#2f7ae8', '#5cb4ff', '#a8e0ff', '#f0fbff'], PURPLE, WHITE_AURA],
  },
  stone: {
    names: ['Cristal ámbar', 'Cristal esmeralda', 'Cristal amatista', 'Diamante'],
    glow: ['255,180,70', '70,210,120', '180,110,255', '220,245,255'],
    ramps: [
      ['#5a2a02', '#a65a06', '#e09020', '#ffc04a', '#ffe08a', '#fff6d8'],
      ['#063a1a', '#0e6a30', '#1aa04a', '#40d070', '#9af0b0', '#e8fff0'],
      PURPLE,
      ['#5a7a8a', '#90b8c8', '#c0e4f0', '#e0f6ff', '#f4fcff', '#ffffff'],
    ],
  },
  plant: {
    names: ['Savia verde', 'Flor rosa', 'Flor dorada', 'Flor blanca'],
    glow: ['110,210,80', '255,120,180', '255,210,80', '240,245,235'],
    ramps: [
      ['#0e3a12', '#1c6220', '#30902c', '#58bc40', '#94e070', '#d8f8b0'],
      ['#6a1a3a', '#a02a5a', '#e0508a', '#ff8ab8', '#ffc0d8', '#fff0f6'],
      ['#5a3a02', '#a06a08', '#e0a820', '#ffd84a', '#fff08a', '#fffbe0'],
      WHITE_AURA,
    ],
  },
  wind: {
    names: ['Viento celeste', 'Viento menta', 'Viento lila', 'Viento blanco'],
    glow: ['110,200,245', '110,220,180', '190,160,240', '240,245,255'],
    ramps: [
      ['#0a2a4a', '#1a5a8a', '#3aa0d0', '#7ad0f0', '#b8ecff', '#f0fbff'],
      ['#0a3a2a', '#1a6a50', '#3aa080', '#70d0b0', '#b0f0dc', '#f0fff8'],
      ['#2a1a4a', '#5a3a8a', '#8a6ac0', '#b8a0e8', '#dcd0ff', '#f6f2ff'],
      WHITE_AURA,
    ],
  },
};
const auraRamp = (egg: Exclude<EggColor, 'fire'>, a: number) => ELEMENT_AURAS[egg].ramps[a - 1];

// ─── Agua: ajolote. Crece con más branquias, cresta de tres aletas, aletas en las mejillas y una gran cola. ───

const WATER: Ramp = ['#0e2e5a', '#1a4f8c', '#2a78c0', '#4aa3e0', '#7cc8f2', '#b8e6ff'];
const AQUA: Ramp = ['#7ab8d0', '#a8dcea', '#d6f2f8', '#f2fcff'];
const GILL: Ramp = ['#7a2048', '#c0406e', '#ef6f98', '#ffa8c4'];
const FIN: Ramp = ['#1a5a8a', '#3a9ac8', '#7ad0ec', '#c0f0ff'];
const BUBBLE: Ramp = ['#3a8ad0', '#8ad0f6', '#d8f4ff'];
const IRIS_W: Ramp = ['#2a0a3a', '#5a1a6a', '#9a3aa0', '#e070c8'];
const PEARL: Ramp = ['#2a9ad0', '#6ae0ff', '#c4f8ff', '#ffffff'];
const DEEP_WATER: Ramp = ['#081d3d', '#12386c', '#1e5c9e', '#3486c8', '#60b4e8'];

/**
 * Aura de agua: cintas de agua que giran alrededor (más gruesas en medio y afiladas en las puntas, con espuma en la
 * cresta), salpicaduras que salen despedidas y burbujas que suben.
 */
function waterAura(pc: PixelCanvas, t: number, a: number, pulse = 0, gather = 0) {
  const ramp = auraRamp('water', a);
  const [rx, ry] = [30 + a * 2 + pulse * 5 - gather * 3, 34 + a * 2 + pulse * 3.5 - gather * 2];
  const bands = 2 + (a > 2 ? 1 : 0);
  for (let b = 0; b < bands; b++) {
    const a0 = t * (1.1 + b * 0.35) * (b % 2 ? -1 : 1) + b * 2.1;
    const span = 2.6 + 0.4 * Math.sin(t * 0.7 + b) + pulse * 0.8;
    const [ox, oy] = [rx - b * 4, ry - b * 4];
    const w = 4.5 + a * 0.8 + pulse * 2.2 - gather * 0.9;
    const at = (u: number, side: number) => {
      const th = a0 + span * u;
      const thick = w * Math.sin(Math.PI * u) * (1 + 0.15 * Math.sin(u * 20 - t * 6));
      const ripple = Math.sin(u * 14 - t * 5.2 + b * 1.7) * (pulse * 4.2);
      const r = 1 + (side * thick + ripple) / ox;
      return [48 + Math.cos(th) * ox * r, 50 + Math.sin(th) * oy * r] as Pt;
    };
    const N = 28;
    pc.part(
      (c) => {
        for (let i = 0; i <= N; i++) c[i ? 'lineTo' : 'moveTo'](...at(i / N, 1));
        for (let i = N; i >= 0; i--) c.lineTo(...at(i / N, -1));
        c.closePath();
      },
      pulse > 0.3 ? ramp.slice(1) : ramp,
      { cx: 48, cy: 50, r: ry + 6, noInnerLine: true },
    );
    const crest: Pt[] = [];
    for (let i = 2; i <= N - 2; i++) crest.push(at(i / N, 0.75));
    pc.line(crest, '#eefaff');
    // Salpicadura suave en la punta de la ola + gotas arqueadas en marea alta.
    for (let k = 0; k < 3; k++) {
      const u = (t * 1.6 + k / 3 + b * 0.3) % 1;
      const th = a0 + span + (b % 2 ? -1 : 1) * u * 0.5;
      const d = 1 + u * (0.35 + pulse * 0.15);
      pc.dot(48 + Math.cos(th) * ox * d, 50 + Math.sin(th) * oy * d - u * 4, u < 0.6 ? ramp[4] : '#eefaff', 1.4 - u, 1.4 - u);
    }
    if (pulse > 0.2) {
      for (let k = 0; k < 3; k++) {
        const u = (t * 1.15 + k * 0.33 + b * 0.31) % 1;
        const [wx, wy] = at(0.25 + k * 0.25, 0.85);
        const dx = (wx - 48) * 0.16 * u;
        const dy = -Math.sin(u * Math.PI) * 5 * pulse - u * 2;
        pc.dot(wx + dx, wy + dy, u < 0.5 ? '#ffffff' : ramp[4], 1.3 * pulse, 1.3 * pulse);
      }
    }
  }
  for (let i = 0; i < 4 + a + Math.round(pulse * 7); i++) {
    const u = (t * 0.35 + i * 0.27) % 1;
    const x = 48 + Math.sin(i * 2.3) * (rx + 2) + Math.sin(t * 2 + i) * 1.5;
    const y = 82 - u * 70;
    pc.part(ellipse(x, y, 1.4 + (i % 2) * 0.6 + pulse * 0.4, 1.4 + (i % 2) * 0.6 + pulse * 0.4), ramp.slice(3), { cx: x - 0.6, cy: y - 0.6, r: 2, noInnerLine: true });
    pc.dot(x - 0.5, y - 0.6, '#ffffff');
  }
}

const water: Beast = (g) => (pc, t, s) => {
  const scale = [1, 1.05, 1.15][g];
  const P = penOf(pc, scale);
  const a = g === 2 ? auraLevel(s) : 0;
  const p = beastPose(t, s, {
    seed: 4 + g,
    breathRate: [2.3, 2.0, 1.45][g],
    dur: [2.5, 2.45, 2.7][g],
    allowAuraAction: g === 2 && a > 0,
  });
  const { act, breath } = p;
  const rise = g === 2 ? 4.2 : g * 1.5;
  const abyssGather = g === 2 && a > 0 && act.kind === 'a5' && act.u < 0.28 ? bell(act.u / 0.28, 0.35, 0.3) : 0;
  const abyssTide = g === 2 && a > 0 && act.kind === 'a5' && act.u >= 0.22 ? bell((act.u - 0.22) / 0.78, 0.18, 0.32) : 0;
  if (a) {
    auraFx(pc, t, a, 'water', auraRamp('water', a), s.still, abyssTide);
    waterAura(pc, t, a, abyssTide, abyssGather);
  }
  const bodyRamp = g === 2 ? DEEP_WATER : WATER;

  // Acciones idle autónomas de Agua (+ a5 «Marea abisal» solo en adulto con aura).
  const puff = g === 0 && act.kind === 'a1' && act.u < 0.42 ? bell(act.u / 0.42, 0.35, 0.25) : 0;
  const blow = g === 0 && act.kind === 'a1' && act.u >= 0.35 ? clamp((act.u - 0.35) / 0.65, 0, 1) : 0;
  const gillTilt = g === 0 && act.kind === 'a2' ? Math.sin(act.u * Math.PI * 2) * act.env : 0;
  const finFlutter = g === 0 && act.kind === 'a3' ? act.env : 0;
  const waterYawn = g === 0 && act.kind === 'a4' ? act.env : 0;

  const swimFloat = g === 1 && act.kind === 'a1' ? act.env : 0;
  const gillFan = g === 1 && act.kind === 'a2' ? Math.sin(act.u * Math.PI * 2) * act.env : 0;
  const tailS = g === 1 && act.kind === 'a3' ? act.env : 0;
  const diveDip = g === 1 && act.kind === 'a4' && act.u < 0.32 ? bell(act.u / 0.32, 0.3, 0.3) : 0;
  const diveSurge = g === 1 && act.kind === 'a4' && act.u >= 0.28 ? bell((act.u - 0.28) / 0.72, 0.2, 0.35) : 0;

  const finSpread = g === 2 && act.kind === 'a1' ? bell(act.u, 0.24, 0.3) : 0;
  const royalTurn = g === 2 && act.kind === 'a2' ? Math.sin(act.u * Math.PI * 2) * act.env : 0;
  const serpWave = g === 2 && act.kind === 'a3' ? act.env : 0;
  const levitate = g === 2 && act.kind === 'a4' ? act.env : 0;
  const tideOpen = finSpread + abyssTide * 0.95;

  const lift =
    p.lift -
    finFlutter * Math.abs(Math.sin(act.u * Math.PI * 3)) * 2.2 -
    swimFloat * 3.5 +
    diveDip * 2.2 -
    diveSurge * 3.8 -
    finSpread * 3.8 +
    abyssGather * 2.4 -
    abyssTide * 5.2 -
    levitate * 3.2;
  const sway =
    p.sway +
    swimFloat * Math.sin(act.u * 14) * 1.4 +
    tailS * Math.sin(act.u * Math.PI * 4) * 2.8 +
    serpWave * Math.sin(act.u * Math.PI * 3) * 2.2 +
    abyssTide * Math.sin(act.u * Math.PI * 3) * 2.4 +
    (p.isAngry ? Math.sin(p.pk * 22) * 1.6 * p.angryEnv : 0);

  const bodyDx =
    (g === 1 ? Math.sin(t * 1.4) * 0.45 + swimFloat * Math.sin(act.u * Math.PI * 2) * 1.6 : 0) +
    serpWave * Math.sin(act.u * Math.PI * 2) * 2.1 +
    p.shake * 0.5;
  const bodyRot =
    p.shake * 0.024 +
    swimFloat * Math.sin(act.u * Math.PI * 2) * 0.05 +
    tailS * Math.sin(act.u * Math.PI * 4) * 0.045 +
    serpWave * Math.sin(act.u * Math.PI * 2) * 0.045 +
    royalTurn * 0.03;
  const bodySx = 1 + waterYawn * 0.04 + diveDip * 0.05 + abyssGather * 0.04 + p.angryEnv * 0.06 + p.stomp * 0.04;
  const bodySy = 1 - waterYawn * 0.03 - diveDip * 0.04 - abyssGather * 0.03 - p.stomp * 0.04 + (tideOpen + levitate) * 0.025;
  const B = xformPen(P, 48, 86, { rot: bodyRot, dx: bodyDx, sx: bodySx, sy: bodySy });

  // Cola de pez (detrás): de adulto es una gran cola serpentina de leviatán con crestas dorsales y caudal trilobulada.
  if (g === 2) {
    const [fx, fy] = [80 + sway * 2.5, 42 - finSpread * 4 + lift * 0.7];
    B.part(tube(56, 80 + lift, 90, 74 + lift, fx, fy, 7.2, 3.4), DEEP_WATER, { cx: 74, cy: 64, r: 14 });
    for (const [cx, cy, ang, h] of [[69, 77, -0.5, 10], [77, 67, -0.9, 11], [79, 55, -1.2, 10]] as const) {
      B.part(
        poly([
          [cx, cy + lift * 0.8 + 3],
          [cx + Math.cos(ang) * h, cy + lift * 0.8 + Math.sin(ang) * h],
          [cx + 3, cy + lift * 0.8 - 3],
        ]),
        FIN,
        { cx: cx + 3, cy: cy + lift * 0.8, r: 6 },
      );
    }
    B.part(
      (c) => {
        c.moveTo(fx - 2, fy + 3);
        c.quadraticCurveTo(fx - 11, fy - 10, fx - 5, fy - 19);
        c.quadraticCurveTo(fx, fy - 11, fx + 3, fy - 17);
        c.quadraticCurveTo(fx + 5, fy - 9, fx + 11, fy - 11);
        c.quadraticCurveTo(fx + 9, fy, fx + 2, fy + 4);
        c.closePath();
      },
      FIN,
      { cx: fx + 1, cy: fy - 7, r: 12 },
    );
    B.line([[fx, fy], [fx - 5, fy - 15]], FIN[0]);
    B.line([[fx + 1, fy], [fx + 2.5, fy - 13]], FIN[0]);
    B.line([[fx + 2, fy + 1], [fx + 8.5, fy - 8]], FIN[0]);
    B.dot(fx - 5, fy - 18, PEARL[2], 1.5, 1.5);
    B.dot(fx + 3, fy - 16, PEARL[2], 1.5, 1.5);
    B.dot(fx + 10, fy - 10, PEARL[2], 1.5, 1.5);
  } else {
    const [fx, fy] = [80 + sway * 2.5 + g * 2, 70 - g * 5 + lift];
    const fs = 1 + g * 0.3;
    B.part(tube(56, 82 + lift, 76 + g * 2, 86 + lift, fx, fy, 6 + g * 0.5, 3), WATER, { cx: 70, cy: 78, r: 10 });
    B.part(
      (c) => {
        c.moveTo(fx - 2 * fs, fy + 3);
        c.quadraticCurveTo(fx - 7 * fs, fy - 8 * fs, fx - 2 * fs, fy - 14 * fs);
        c.quadraticCurveTo(fx + 2 * fs, fy - 6 * fs, fx + 9 * fs, fy - 9 * fs);
        c.quadraticCurveTo(fx + 7 * fs, fy, fx + 1, fy + 3);
        c.closePath();
      },
      FIN,
      { cx: fx, cy: fy - 6 * fs, r: 8 * fs },
    );
    B.line([[fx, fy], [fx - 2 * fs, fy - 9 * fs]], FIN[0]);
    B.line([[fx + 1, fy], [fx + 5 * fs, fy - 6 * fs]], FIN[0]);
  }

  // Patas traseras, torso esculpido de dragón marino y armadura ventral.
  const by = 71 - rise + lift + breath * 0.3;
  for (const d of [-1, 1]) {
    const fy = 84 + lift + p.foot(d) - swimFloat * Math.max(0, Math.sin(act.u * 14 + d) * 1.5);
    if (g === 2) {
      B.part(tube(48 + d * 12, by + 9, 48 + d * 13, by + 13, 48 + d * 9.5, fy, 4.4, 3.2), bodyRamp, {
        cx: 48 + d * 11,
        cy: by + 12,
        r: 6,
      });
      B.part(tri(48 + d * 4.5, fy, 48 + d * 14, fy + 2.2, 48 + d * 9, fy - 3), FIN, { cx: 48 + d * 9, cy: fy, r: 5 });
      B.part(ellipse(48 + d * 8.5, fy, 5.2, 2.8), bodyRamp, { cx: 48 + d * 8.5, cy: fy - 1, r: 5 });
    } else {
      B.part(ellipse(48 + d * 8, fy, 5.5, 3), bodyRamp, { cx: 48 + d * 8, cy: fy - 1, r: 5 });
    }
  }
  if (g === 2) {
    B.part(
      (c) => {
        c.moveTo(48, by - 18);
        c.quadraticCurveTo(48 + 9, by - 17, 48 + 14.5, by - 7);
        c.quadraticCurveTo(48 + 13.5, by - 1, 48 + 12.2, by + 3);
        c.quadraticCurveTo(48 + 16.5, by + 9, 48 + 15.5, by + 14);
        c.quadraticCurveTo(48 + 9, by + 17.5 - p.land, 48, by + 17.5 - p.land);
        c.quadraticCurveTo(48 - 9, by + 17.5 - p.land, 48 - 15.5, by + 14);
        c.quadraticCurveTo(48 - 16.5, by + 9, 48 - 12.2, by + 3);
        c.quadraticCurveTo(48 - 13.5, by - 1, 48 - 14.5, by - 7);
        c.quadraticCurveTo(48 - 9, by - 17, 48, by - 18);
        c.closePath();
      },
      bodyRamp,
      { cx: 48, cy: by, r: 17, lightX: -0.3 },
    );
    B.part(
      (c) => {
        c.moveTo(48, by - 14);
        c.quadraticCurveTo(48 + 7.5, by - 11, 48 + 8.5, by - 3);
        c.quadraticCurveTo(48 + 7.5, by + 1, 48 + 10.2, by + 8);
        c.quadraticCurveTo(48 + 6, by + 14.5, 48, by + 14.5);
        c.quadraticCurveTo(48 - 6, by + 14.5, 48 - 10.2, by + 8);
        c.quadraticCurveTo(48 - 7.5, by + 1, 48 - 8.5, by - 3);
        c.quadraticCurveTo(48 - 7.5, by - 11, 48, by - 14);
        c.closePath();
      },
      AQUA,
      { cx: 48, cy: by + 1, r: 12, lightX: 0, noInnerLine: true },
    );
    for (const k of [-3.5, 1, 5.5, 10]) B.line([[43, by + k], [45.5, by + k - 1], [48, by + k], [50.5, by + k - 1], [53, by + k]], AQUA[0]);
    for (const [x, y] of [[36, -5], [35, 1], [60, -5], [61, 1]]) B.dot(x, by + y, PEARL[2], 2, 1);
    const pearlR = 1 + tideOpen * 0.22;
    B.part(poly([[48, by - 6 - 4 * pearlR], [48 + 3 * pearlR, by - 6], [48, by - 6 + 4 * pearlR], [48 - 3 * pearlR, by - 6]]), tideOpen > 0.4 ? ['#aef4ff', '#ffffff'] : PEARL, {
      cx: 48,
      cy: by - 6,
      r: 4,
      lightX: 0,
      lightY: 0,
      noInnerLine: true,
    });
  } else {
    B.part(ellipse(48, by, 15 + g * 0.5 + breath * 0.25, 13.5 + rise - p.land), bodyRamp, { cx: 48, cy: by, r: 16, lightX: -0.3 });
    B.part(ellipse(48, by + 2.5, 9.5 + breath * 0.25, 9 + rise + breath * 0.35), AQUA, { cx: 48, cy: by, r: 11, lightX: 0, noInnerLine: true });
    for (const k of g ? [-3.5, 0.5, 4.5] : [0, 4]) B.line([[43, by + 1 + k], [45.5, by + k], [48, by + 1 + k], [50.5, by + k], [53, by + 1 + k]], AQUA[0]);
    if (g) for (const [x, y] of [[35, -3], [34, 2], [61, -3], [62, 2]]) B.dot(x, by + y, FIN[3], 2, 1);
  }

  // Aletas pectorales: en adulto son brazos anatómicos que despliegan amplias aletas festoneadas.
  const flap =
    Math.sin(t * 2.6) * 0.22 +
    (p.isHappy ? Math.sin(p.pk * 24) * 0.5 : 0) +
    finFlutter * Math.sin(act.u * 26) * 0.72 +
    swimFloat * Math.sin(act.u * 14) * 0.65 +
    diveSurge * 0.55 +
    tideOpen * 1.15 -
    abyssGather * 0.55 +
    levitate * 0.45 +
    p.wing * 0.5;
  for (const d of [-1, 1]) {
    if (g === 2) {
      const [sx, sy] = [48 + d * 11, by - 6];
      const [wx, wy] = [48 + d * (17.5 + tideOpen * 2 - abyssGather * 1.5), by + 1 - flap * 2.4];
      const f = flap * 4.5;
      B.part(
        (c) => {
          c.moveTo(sx + d * 2, sy + 1);
          c.quadraticCurveTo(wx + d * 8, wy - 7 - f, wx + d * 17, wy - 4 - f * 1.2);
          c.quadraticCurveTo(wx + d * 14, wy + 2 - f * 0.5, wx + d * 13, wy + 5 - f * 0.3);
          c.quadraticCurveTo(wx + d * 9, wy + 5, wx + d * 8, wy + 9);
          c.quadraticCurveTo(wx + d * 3, wy + 8, sx + d * 1, sy + 8);
          c.closePath();
        },
        FIN,
        { cx: wx + d * 6, cy: wy + 1, r: 12, lightX: d < 0 ? -0.4 : 0.1 },
      );
      B.line([[wx, wy], [wx + d * 14, wy - 3 - f]], FIN[0]);
      B.line([[wx - d * 1, wy + 2], [wx + d * 11, wy + 4 - f * 0.3]], FIN[0]);
      B.line([[wx - d * 2, wy + 4], [wx + d * 6, wy + 7.5]], FIN[0]);
      B.dot(wx + d * 15.5, wy - 3.5 - f * 1.1, PEARL[2], 1.4, 1.4);
      B.part(tube(sx, sy, (sx + wx) / 2, (sy + wy) / 2 - 1, wx, wy, 3.3, 2.2), bodyRamp, {
        cx: (sx + wx) / 2,
        cy: (sy + wy) / 2,
        r: 6,
      });
    } else {
      const [ax, ay] = [48 + d * (14 + g), by + 5];
      B.part(ellipse(ax, ay, 7 + g * 1.5, 3.4 + g * 0.6, d * (0.9 + flap)), FIN, { cx: ax, cy: ay - 1, r: 7 });
    }
  }

  // Cabeza completa con pivote en cuello.
  const hx = 48;
  const hy = 46 - rise * 1.3 + lift + breath * 0.5;
  const headRot =
    p.headRot +
    gillTilt * 0.15 +
    gillFan * 0.12 +
    royalTurn * 0.11 +
    serpWave * Math.sin(act.u * Math.PI * 2 + 0.6) * -0.09 +
    puff * -0.11 +
    tideOpen * -0.09 +
    abyssGather * 0.08 +
    p.angryEnv * 0.05;
  const headSx = 1 + puff * 0.075 + p.angryEnv * 0.05;
  const headSy = 1 - puff * 0.03;
  const H = xformPen(B, hx, hy + 10, { rot: headRot, sx: headSx, sy: headSy, dy: (tideOpen + levitate) * -1.4 + abyssGather * 2.2 + waterYawn * 1.1 });

  // Branquias: plumas coralinas con onda en cascada y reacción al enfado/abanico sensorial.
  const n = g === 2 ? 5 : g ? 4 : 3;
  for (const d of [-1, 1])
    for (let i = 0; i < n; i++) {
      const fanSide = (d * gillFan > 0 ? Math.abs(gillFan) * 3.5 : 0) + (diveSurge + levitate) * 2.4;
      const bristle = p.angryEnv * 3.2;
      const w =
        Math.sin(t * 2.6 - i * 0.65 + d * 0.8) * (1.4 + p.happyEnv * 1.4) +
        (p.isAngry ? Math.sin(p.pk * 28 + i) * 1.1 * p.angryEnv : 0) -
        fanSide * 0.4;
      const y0 = hy - 7 + (i * 15) / n;
      const [tx, ty] =
        g === 2
          ? [hx + d * (35 - i * 1.4 + bristle), hy - 21 + i * 6.2 + w]
          : [hx + d * (28 + g * 4 - i * 1.5 + fanSide + bristle), hy - 14 - g * 3 + i * (8 - g) + w];
      H.part(tube(hx + d * 15, y0, hx + d * (22 + g * 2.5 + fanSide * 0.4), y0 - 3 + i * 1.4, tx, ty, 2.8 + g * 0.35, 1.3, 10), GILL, {
        cx: hx + d * 22,
        cy: y0 - 2,
        r: 7,
      });
      if (g === 2) {
        const mx = (hx + d * 15 + tx) * 0.52;
        const my = (y0 + ty) * 0.52;
        H.part(tri(mx - d * 2, my, mx + d * 2, my - 5, mx + d * 3, my + 1), GILL, { cx: mx, cy: my - 2, r: 3, noInnerLine: true });
      }
      H.dot(tx - d, ty, GILL[3], g === 2 ? 2.2 : 1, g === 2 ? 2.2 : 1);
    }

  // Cresta real: en adulto, las 5 espinas y la membrana nacen siguiendo la curvatura real de la cabeza.
  if (g === 2) {
    const headY = (dx: number) => hy - Math.sqrt(Math.max(0, 1 - (dx / 18.6) ** 2)) * 14.2 + 3.2;
    H.part(
      (c) => {
        c.moveTo(hx - 14, headY(-14) + 2);
        c.quadraticCurveTo(hx - 9.5, hy - 16, hx - 6.5, hy - 15.5);
        c.quadraticCurveTo(hx - 3, hy - 18, hx, hy - 17.5);
        c.quadraticCurveTo(hx + 3, hy - 18, hx + 6.5, hy - 15.5);
        c.quadraticCurveTo(hx + 9.5, hy - 16, hx + 14, headY(14) + 2);
        c.lineTo(hx + 14, headY(14) + 4);
        c.lineTo(hx - 14, headY(-14) + 4);
        c.closePath();
      },
      FIN,
      { cx: hx, cy: hy - 14, r: 12 },
    );
    for (const [dx, h] of [[-12.5, 17], [12.5, 17], [-6.5, 24], [6.5, 24], [0, 31]] as const) {
      const by0 = headY(dx);
      const tipX = hx + dx * 1.45 + sway * 0.45;
      const tipY = hy - h;
      H.part(tri(hx + dx - 3.6, by0, tipX, tipY, hx + dx + 3.6, by0), FIN, { cx: hx + dx, cy: hy - h + 8, r: 7 });
      H.line([[hx + dx, by0 - 2], [tipX - dx * 0.08, tipY + 2]], FIN[0]);
    }
  } else {
    for (const [dx, h] of g ? [[-6, 19], [6, 19], [0, 28]] : [[0, 24]]) {
      const lean = dx * 0.25 + sway * 0.5;
      H.part(tri(hx + dx - 4.2, hy - 12, hx + dx + lean, hy - h, hx + dx + 4.2, hy - 12), FIN, { cx: hx + dx, cy: hy - h + 6, r: 7 });
    }
  }
  if (g)
    for (const d of [-1, 1]) {
      H.part(tri(hx + d * 16, hy, hx + d * (24 + g * 3), hy + 4 + Math.sin(t * 2 + d), hx + d * 15, hy + 8), FIN, { cx: hx + d * 20, cy: hy + 4, r: 5 });
      if (g === 2) {
        H.part(tube(hx + d * 14, hy + 6, hx + d * 20, hy + 13, hx + d * (24 + sway * 0.8), hy + 17, 1.5, 0.7), FIN, {
          cx: hx + d * 19,
          cy: hy + 12,
          r: 5,
        });
      }
    }

  if (g === 2) {
    H.part(ellipse(hx, hy, 18.6, 14.2), bodyRamp, { cx: hx, cy: hy, r: 21, lightX: -0.2, lightY: -0.55 });
    H.part(ellipse(hx, hy + 7.2, 12.6, 6.2), AQUA, { cx: hx, cy: hy + 6, r: 12, lightX: 0, lightY: -0.8, noInnerLine: true });
    for (const d of [-1, 1]) {
      H.line([[hx + d * 5, hy - 8.5], [hx + d * 10.5, hy - 7.5], [hx + d * 14, hy - 4.5]], PEARL[1]);
    }
    H.part(poly([[hx, hy - 11.5], [hx + 2.5, hy - 7.5], [hx, hy - 3.5], [hx - 2.5, hy - 7.5]]), tideOpen > 0.4 ? ['#aef4ff', '#ffffff'] : PEARL, {
      cx: hx,
      cy: hy - 7.5,
      r: 4,
      lightX: 0,
      lightY: 0,
      noInnerLine: true,
    });
  } else {
    H.part(ellipse(hx, hy, 20 - g * 0.7, 15 - g * 0.5), bodyRamp, { cx: hx, cy: hy, r: 22, lightX: -0.2, lightY: -0.55 });
    H.part(ellipse(hx, hy + 7.5, 13, 6.5), AQUA, { cx: hx, cy: hy + 6, r: 13, lightX: 0, lightY: -0.8, noInnerLine: true });
    for (const [x, y] of [[-13, -6], [-9, -10], [12, -8], [15, -4]]) H.dot(hx + x, hy + y, bodyRamp[bodyRamp.length - 1], 2, 1);
  }

  drawEyes(H, p, [hx - 9.5, hx + 9.5], hy - 1, IRIS_W, {
    fierce: FIERCE[g],
    brow: bodyRamp[0],
    peaceful: puff > 0.45 || waterYawn > 0.35 || levitate > 0.35 || abyssTide > 0.35,
  });
  H.dot(hx - 1.5, hy + 4.5, bodyRamp[0]);
  H.dot(hx + 1.5, hy + 4.5, bodyRamp[0]);
  if ((blow > 0 && blow < 0.35) || waterYawn > 0.3) {
    const mr = waterYawn > 0.3 ? 1.8 * waterYawn + 0.5 : 2.1;
    H.part(ellipse(hx, hy + 8.2, mr, mr), ['#182644', '#5a8ad0'], { cx: hx, cy: hy + 8.2, r: 2, noInnerLine: true });
  } else if (p.isAngry) {
    H.part(ellipse(hx, hy + 8.2, 3.6, 1.8), ['#2a0c24', '#8a3058'], { cx: hx, cy: hy + 8.2, r: 3, noInnerLine: true });
    if (g === 2) for (const d of [-1, 1]) H.dot(hx + d * 2.8, hy + 7.4, '#fffaf0', 0.9, 1.3);
  } else {
    H.line([[hx - 4, hy + 7.5], [hx - 2, hy + 8.8], [hx, hy + 7.5], [hx + 2, hy + 8.8], [hx + 4, hy + 7.5]], '#3a1a3a');
    if (g === 2) for (const d of [-1, 1]) H.dot(hx + d * 3, hy + 8.8, '#fffaf0', 0.8, 1.2);
  }
  if (g < 2) {
    H.dot(hx - 16, hy + 4, '#ff8ab0', 3, 1.2);
    H.dot(hx + 13, hy + 4, '#ff8ab0', 3, 1.2);
  }

  // Gran burbuja soplada por la cría (g === 0).
  if (!s.still && blow > 0) {
    if (blow < 0.82) {
      const u = blow / 0.82;
      const br = 2.2 + smoothstep(Math.min(1, u * 3)) * 3.8;
      const bx = hx + Math.sin(u * 6) * 4;
      const byB = hy + 6 - u * 24;
      pc.part(ellipse(bx, byB, br, br), BUBBLE, { cx: bx - 1, cy: byB - 1, r: br, noInnerLine: true });
      pc.dot(bx - br * 0.4, byB - br * 0.4, '#ffffff', 1.4, 1.4);
    } else {
      sparkPop(pc, hx + Math.sin(0.82 * 6) * 4, hy - 18, (blow - 0.82) / 0.18, BUBBLE[1], '#ffffff', 4, 8);
    }
  }
  // Salpicaduras en nado/látigo de Ondulín (g === 1) y espiral de marea de Leviamar (g === 2).
  if (!s.still && (swimFloat > 0.25 || tailS > 0.35 || diveSurge > 0.3)) {
    sparkPop(pc, 48, 80, (act.u * 1.3) % 1, FIN[2], '#eefaff', 5, 19);
  }
  if (!s.still && waterYawn > 0.35) {
    sparkPop(pc, hx, hy + 7, (act.u - 0.3) / 0.7, BUBBLE[1], '#ffffff', 3, 9);
  }
  if (!s.still && (tideOpen > 0.25 || levitate > 0.35)) {
    const col = a > 0 && abyssTide > 0.25 ? auraRamp('water', a)[3] : FIN[2];
    for (let i = 0; i < 6; i++) {
      const u = (act.u * 1.2 + i * 0.16) % 1;
      const th = u * Math.PI * 2 + i;
      const gx = 48 + Math.cos(th) * (18 + u * 10);
      const gy = 68 - u * 42;
      pc.dot(gx, gy, u < 0.5 ? '#ffffff' : col, 1.5, 1.5);
    }
  }
  if (!s.still && p.isAngry) {
    sparkPop(pc, 48, 52, (p.pk % 0.7) / 0.7, FIN[2], '#ffffff', 6, 20);
  }

  // Burbujas que suben junto a las branquias.
  for (let i = 0; i < (s.still ? 0 : 3 + g * 2); i++) {
    const u = (t * 0.45 + i / (3 + g * 2)) % 1;
    const r = 1.3 + (i % 3) * 0.4 + u;
    const [bx, bY] = [hx + (i % 2 ? -26 : 24) - (i % 3) * 3 + Math.sin(u * 9 + i) * 2, hy + 4 - u * 36];
    pc.part(ellipse(bx, bY, r, r), BUBBLE, { cx: bx, cy: bY, r, noInnerLine: true });
    pc.dot(bx - r * 0.4, bY - r * 0.4, '#ffffff');
  }
  hearts(pc, p, hx, hy - g * 4);
  moodEffects(pc, p, hx, hy - g * 4);
};

// ─── Electricidad: pájaro del trueno. De polluelo con plumón pasa a ave rapaz con alas de plumas y rayos en la cresta. ───

const VOLT: Ramp = ['#5a3a00', '#8a5e06', '#c08a10', '#e8b828', '#ffd84a', '#fff0a0'];
const DOWN: Ramp = ['#a88a58', '#d4b884', '#f0e0b8', '#fff8e4'];
const FLIGHT: Ramp = ['#0c1430', '#1a2a5a', '#2a4a8a', '#4a78c0', '#8ab8f0'];
const LEG: Ramp = ['#6a3a06', '#a8640e', '#e09a2a', '#ffc860'];
const BEAK: Ramp = ['#8a3a06', '#d26a10', '#ff9a2a', '#ffc46a'];
const BOLT: Ramp = ['#1c2a6a', '#2a4fb0', '#4a8af0', '#8ac4ff', '#d0eeff'];
const IRIS_E: Ramp = ['#0a1a4a', '#1a3c9a', '#3a7ae8', '#8ac4ff'];

/** Aleatorio con semilla (para que cada rayo tenga siempre su forma). */
const seeded = (seed: number) => () => (seed = (seed * 16807 + 11) % 2147483647) / 2147483647;

/**
 * Rayo fino de (x, y) hacia `ang` (0 = arriba): línea quebrada con una rama, de un píxel con su halo. La forma sale de
 * `seed`; `flick` la hace temblar un poco. Devuelve la punta.
 */
function bolt(P: Pen, x: number, y: number, ang: number, len: number, seed: number, flick: number, glow: string, core = '#f6fbff'): Pt {
  const r = seeded(seed * 7919 + 1);
  const j = seeded(seed * 31 + flick * 101 + 3);
  const n = Math.max(3, Math.round(len / 3.5));
  const [ux, uy, sx, sy] = [Math.sin(ang), -Math.cos(ang), Math.cos(ang), Math.sin(ang)];
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const off = i ? (r() - 0.5) * len * 0.3 + (j() - 0.5) * 1.4 : 0;
    pts.push([x + ux * len * (i / n) + sx * off, y + uy * len * (i / n) + sy * off]);
  }
  const k = 1 + Math.floor(r() * (n - 2));
  const ba = ang + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.4);
  const bl = len * (0.3 + r() * 0.2);
  const [bx, bY] = pts[k];
  const branch: Pt[] = [pts[k], [bx + Math.sin(ba) * bl * 0.5 + (j() - 0.5) * 1.5, bY - Math.cos(ba) * bl * 0.5], [bx + Math.sin(ba) * bl, bY - Math.cos(ba) * bl]];
  P.line(pts.map(([px, py]) => [px + 0.6, py] as Pt), glow);
  P.line(branch, glow);
  P.line(pts, core);
  return pts[n];
}

/**
 * Aura eléctrica: siempre hay algún rayito corto saliendo desde detrás del pájaro (el centro queda tapado por él, así
 * que no se ve de dónde nacen) y cada pocos segundos estalla una descarga de rayos largos hacia fuera. Cuanto más
 * nivel, más rayos y más a menudo.
 */
function electricAura(pc: PixelCanvas, t: number, a: number, pulse = 0, gather = 0) {
  const ramp = auraRamp('electric', a);
  const flick = Math.floor(t * 14);
  // Chisporroteo continuo (se concentra cerca del cuerpo durante gather).
  const slot = Math.floor(t * 5);
  for (let i = 0; i < (gather > 0.25 ? 3 : 2); i++) {
    const r = seeded(slot * 13 + i * 7 + 1);
    if (gather <= 0.25 && i && r() > 0.5) continue;
    const th = r() * Math.PI * 2;
    const rad = gather > 0.25 ? 6 : 8;
    bolt(pc, 48 + Math.sin(th) * rad, 54 - Math.cos(th) * rad, th, (gather > 0.25 ? 10 : 14) + r() * 6, slot * 5 + i, flick, ramp[3], ramp[5]);
  }
  // Descarga periódica o descarga cenital forzada durante a5 (pulse > 0.2).
  const every = 3.8 - a * 0.3;
  const burst = Math.floor(t / every);
  const timed = t - burst * every <= 0.5;
  if (!timed && pulse <= 0.2) return;
  const nBolts = pulse > 0.2 ? 7 + a * 2 : 5 + a * 2;
  const seedBase = pulse > 0.2 ? flick : burst * 31;
  for (let i = 0; i < nBolts; i++) {
    const r = seeded(seedBase + i * 11 + 3);
    const th = (i / nBolts) * Math.PI * 2 + r() * 0.6;
    bolt(pc, 48 + Math.sin(th) * 6, 54 - Math.cos(th) * 6, th, 30 + a * 4 + pulse * 8 + r() * 10, burst * 7 + i, flick, ramp[3], ramp[5]);
  }
}

/**
 * Ala de rapaz abierta en abanico desde el hombro (sx, sy). `phi`: ángulo del borde de ataque (0 = hacia abajo, 1,57 =
 * horizontal hacia fuera). De atrás adelante: secundarias, primarias (una pieza cada una, para que se vean las plumas),
 * coberteras doradas y el brazo.
 */
/** Pluma asimétrica y ligeramente curvada para alas realistas de rapaz. */
const curvedFeather = (x: number, y: number, ang: number, len: number, w: number, bend: number): Path => (c) => {
  const [dx, dy] = [Math.cos(ang), Math.sin(ang)];
  const [nx, ny] = [-dy, dx];
  const mx = x + dx * len * 0.52 + nx * bend;
  const my = y + dy * len * 0.52 + ny * bend;
  const tx = x + dx * len + nx * bend * 0.65;
  const ty = y + dy * len + ny * bend * 0.65;
  c.moveTo(x, y);
  c.quadraticCurveTo(mx - nx * w * 0.45, my - ny * w * 0.45, tx, ty);
  c.quadraticCurveTo(mx + nx * w * 0.82, my + ny * w * 0.82, x, y);
  c.closePath();
};

function electricWing(P: Pen, d: number, sx: number, sy: number, phi: number, g: number, crackle = false, t = 0) {
  if (g < 2) {
    const L = [18, 26][g];
    const spread = [0.7, 0.95][g];
    const arm = L * 0.4;
    const ang = (f: number) => Math.PI / 2 - d * f;
    const dir = (f: number, len: number): Pt => [sx + Math.sin(f) * d * len, sy + Math.cos(f) * len];
    const np = [5, 7][g];
    const feathers = Array.from({ length: np }, (_, i) => {
      const u = i / (np - 1);
      const f = phi + spread * (1 - u);
      const [rx, ry] = dir(phi + spread, arm * (1 - u * 0.9));
      return { u, f, rx, ry, len: L * (1 - 0.3 * u) };
    });
    for (const { u, f, rx, ry, len } of [...feathers].reverse()) {
      const [cx, cy] = [rx + Math.sin(f) * d * len * 0.5, ry + Math.cos(f) * len * 0.5];
      const ramp = Math.round(u * (np - 1)) % 2 ? FLIGHT : FLIGHT.slice(0, 4);
      P.part(leaf(rx, ry, ang(f), len, 3.4 + g * 0.8), ramp, { cx, cy, r: len * 0.7, lightX: 0, lightY: -0.4 });
    }
    const [mx, my] = dir(phi + spread * 0.8, arm * 0.5);
    P.part(all(...feathers.map(({ f, rx, ry, len }) => leaf(rx, ry, ang(f), len * 0.55, 4 + g * 0.7))), VOLT, { cx: mx, cy: my, r: L * 0.4, lightX: 0, lightY: -0.4 });
    const [wx, wy] = dir(phi + spread, arm);
    P.part(tube(sx, sy, (sx + wx) / 2, (sy + wy) / 2 - 2, wx, wy, 2.2 + g * 0.3, 1.5 + g * 0.2), VOLT, { cx: mx, cy: my - 2, r: 9 + g * 2, lightX: d * -0.2, lightY: -0.5 });
    return;
  }

  // Forma final (Tronarca): alas anatómicas de águila en 4 capas (secundarias, primarias digitadas, coberteras y alula).
  const liftW = (phi - 0.5) * 14;
  const lag = Math.sin(t * 4.1 - 0.55) * 2.5;
  const [ex, ey] = [sx + d * 10, sy - 4 - liftW * 0.45];
  const [wx, wy] = [sx + d * 18.5, sy - 11.5 - liftW * 0.85];
  const armPt = (u: number): Pt => [
    (1 - u) * (1 - u) * sx + 2 * (1 - u) * u * ex + u * u * wx,
    (1 - u) * (1 - u) * sy + 2 * (1 - u) * u * ey + u * u * wy,
  ];
  const baseAng = d > 0 ? 0 : Math.PI;

  // 1) Plumas secundarias (de atrás hacia delante, anchas y solapadas desde el antebrazo).
  for (let i = 0; i < 7; i++) {
    const u = i / 6;
    const [rx, ry] = armPt(u * 0.92);
    const len = 16 + u * 5.5;
    const ang = baseAng + d * (1.28 - u * 0.55) - d * liftW * 0.025;
    const ramp = i % 2 ? FLIGHT : FLIGHT.slice(0, 4);
    P.part(curvedFeather(rx, ry, ang, len, 4.2, d * 1.4), ramp, {
      cx: rx + Math.cos(ang) * len * 0.45,
      cy: ry + Math.sin(ang) * len * 0.45,
      r: len * 0.65,
      lightX: 0,
      lightY: -0.4,
    });
  }

  // 2) Plumas primarias largas y curvadas ("dedos" del ala de águila), saliendo desde la muñeca.
  for (let i = 6; i >= 0; i--) {
    const u = i / 6; // 0 = primaria exterior más alta/larga, 6 = interior
    const rx = wx - d * u * 1.5;
    const ry = wy + u * 3.2;
    const len = 20.5 - u * 2.2;
    const ang = baseAng + d * (-0.34 + u * 0.98) - d * (liftW + lag * 0.4) * 0.03;
    const bend = d * (-2.2 + u * 1.8);
    const ramp = i % 2 ? FLIGHT : FLIGHT.slice(0, 4);
    P.part(curvedFeather(rx, ry, ang, len, 3.2 - (1 - u) * 0.5, bend), ramp, {
      cx: rx + Math.cos(ang) * len * 0.5,
      cy: ry + Math.sin(ang) * len * 0.5,
      r: len * 0.65,
      lightX: 0,
      lightY: -0.4,
    });
    // Raquis sutil y destello eléctrico en las puntas de las 3 primarias exteriores.
    if (i < 3) {
      const tx = rx + Math.cos(ang) * len * 0.92 + (-Math.sin(ang)) * bend * 0.6;
      const ty = ry + Math.sin(ang) * len * 0.92 + Math.cos(ang) * bend * 0.6;
      P.dot(tx, ty, crackle ? BOLT[4] : BOLT[3], 1.3, 1.3);
    }
  }

  // 3) Coberteras mayores escalonadas en la transición oscuro-dorado.
  for (let i = 0; i < 8; i++) {
    const u = i / 7;
    const [rx, ry] = armPt(u);
    const len = 10 + Math.sin(u * Math.PI) * 3;
    const ang = baseAng + d * (1.05 - u * 1.05) - d * liftW * 0.02;
    P.part(curvedFeather(rx, ry, ang, len, 3.4, d * 0.8), i < 4 ? FLIGHT.slice(1) : VOLT.slice(0, 4), {
      cx: rx + Math.cos(ang) * len * 0.4,
      cy: ry + Math.sin(ang) * len * 0.4,
      r: 7,
      lightX: 0,
      lightY: -0.4,
    });
  }

  // 4) Hombro dorado muscular, coberteras menores y álula en la muñeca.
  P.part(tube(sx, sy - 1, ex, ey - 1, wx, wy, 3.4, 2.1), VOLT, { cx: ex, cy: ey, r: 11, lightX: d * -0.2, lightY: -0.5 });
  for (let i = 0; i < 5; i++) {
    const u = i / 4;
    const [rx, ry] = armPt(0.12 + u * 0.8);
    const ang = baseAng + d * (0.85 - u * 0.85) - d * liftW * 0.02;
    P.part(curvedFeather(rx, ry - 0.5, ang, 7.5, 2.8, d * 0.5), VOLT.slice(1), {
      cx: rx + d * 3,
      cy: ry + 2,
      r: 5,
      noInnerLine: true,
    });
  }
  // Álula (mechón de plumas del pulgar alar en la articulación de la muñeca).
  P.part(curvedFeather(wx, wy - 0.5, baseAng + d * (-0.65) - d * liftW * 0.02, 7.5, 2, -d * 1.2), VOLT, {
    cx: wx + d * 3,
    cy: wy - 2,
    r: 4,
  });
}

const electric: Beast = (g) => (pc, t, s) => {
  const scale = [1, 1.08, 1.18][g];
  const P = penOf(pc, scale);
  const a = g === 2 ? auraLevel(s) : 0;
  const p = beastPose(t, s, {
    seed: 7 + g,
    breathRate: [2.6, 2.1, 1.65][g],
    dur: [2.35, 2.5, 2.65][g],
    allowAuraAction: g === 2 && a > 0,
  });
  const { act, breath } = p;
  const stormGather = g === 2 && a > 0 && act.kind === 'a5' && act.u < 0.3 ? bell(act.u / 0.3, 0.35, 0.3) : 0;
  const stormBurst = g === 2 && a > 0 && act.kind === 'a5' && act.u >= 0.25 ? bell((act.u - 0.25) / 0.75, 0.14, 0.34) : 0;
  if (a) {
    auraFx(pc, t, a, 'electric', auraRamp('electric', a), s.still, stormBurst);
    electricAura(pc, t, a, stormBurst, stormGather);
  }

  // Acciones idle autónomas en vuelo estacionario (+ a5 «Descarga cenital» solo en adulto con aura).
  const chirp = g === 0 && act.kind === 'a1' && act.u < 0.52 ? Math.max(0, Math.sin((act.u / 0.52) * Math.PI * 2)) : 0;
  const fluff = g === 0 && act.kind === 'a1' && act.u >= 0.5 ? bell((act.u - 0.5) / 0.5, 0.25, 0.3) : 0;
  const peekDown = g === 0 && act.kind === 'a2' ? act.env : 0;
  const airWobble = g === 0 && act.kind === 'a3' ? Math.sin(act.u * Math.PI * 2) * act.env : 0;
  const crestSpark = g === 0 && act.kind === 'a4' ? act.env : 0;

  const preen = g === 1 && act.kind === 'a1' ? bell(act.u, 0.22, 0.25) : 0;
  const saccade =
    g === 1 && act.kind === 'a2'
      ? (act.u < 0.3 ? smoothstep(act.u / 0.14) : act.u < 0.7 ? 1 - 2 * smoothstep((act.u - 0.3) / 0.14) : -1 + smoothstep((act.u - 0.7) / 0.2)) * act.env
      : 0;
  const diveTuck = g === 1 && act.kind === 'a3' && act.u < 0.45 ? bell(act.u / 0.45, 0.25, 0.3) : 0;
  const diveBrake = g === 1 && act.kind === 'a3' && act.u >= 0.4 ? bell((act.u - 0.4) / 0.6, 0.2, 0.35) : 0;
  const powerFlap = g === 1 && act.kind === 'a4' ? act.env : 0;

  const cryCharge = g === 2 && act.kind === 'a1' && act.u < 0.26 ? bell(act.u / 0.26, 0.35, 0.3) : 0;
  const eagleCry = g === 2 && act.kind === 'a1' && act.u >= 0.2 ? bell((act.u - 0.2) / 0.8, 0.15, 0.32) : 0;
  const lockOn = g === 2 && act.kind === 'a2' ? bell(act.u, 0.18, 0.28) : 0;
  const soarGlide = g === 2 && act.kind === 'a3' ? act.env : 0;
  const stormCascade = g === 2 && act.kind === 'a4' ? act.env : 0;

  // Vuelo estacionario en el sitio batiendo alas de forma continua y orgánica.
  const flapRate = [7.2, 5.4, 4.1][g];
  const flapWave = Math.sin(t * flapRate);
  const hoverBase = s.run === undefined ? -(s.still ? 1.5 : [3.2, 5.0, 6.2][g]) : 0;
  const hoverBob = s.run === undefined && !s.still ? Math.sin(t * flapRate - 0.55) * [1.3, 1.7, 2.0][g] : 0;

  const lift =
    (s.run === undefined ? p.lift + hoverBase + hoverBob : -p.wing * 1.5) +
    cryCharge * 2.2 -
    eagleCry * 2.8 +
    stormGather * 2.8 -
    stormBurst * 4.4 -
    fluff * 1.2 -
    peekDown * 2.6 +
    diveTuck * 3.8 -
    diveBrake * 2.5 -
    powerFlap * 4.2 -
    soarGlide * 2.8 -
    stormCascade * 2.2;
  const sway =
    p.sway +
    (s.run === undefined ? -flapWave * [0.8, 1.1, 1.3][g] : 0) +
    eagleCry * Math.sin(act.u * 22) * 1.2 +
    stormBurst * Math.sin(act.u * 26) * 1.4 +
    soarGlide * Math.sin(act.u * Math.PI * 2) * 1.5 +
    (p.isAngry ? Math.sin(p.pk * 26) * 1.6 * p.angryEnv : 0);

  const crackle =
    p.isHappy ||
    p.isAngry ||
    crestSpark > 0.25 ||
    eagleCry > 0.25 ||
    stormBurst > 0.2 ||
    stormCascade > 0.25 ||
    diveBrake > 0.3 ||
    t % 2.6 < 0.3;
  const flick = crackle ? Math.floor(t * 11) : Math.floor(t * 1.5);

  const bodySx = 1 + fluff * 0.1 + p.stomp * 0.05 + cryCharge * 0.05;
  const bodySy = 1 - fluff * 0.07 - p.stomp * 0.04 - cryCharge * 0.05 - stormGather * 0.04 + (eagleCry + stormBurst + powerFlap) * 0.03;
  const bodyRot =
    p.shake * 0.025 +
    preen * -0.055 +
    airWobble * 0.09 +
    soarGlide * Math.sin(act.u * Math.PI * 2) * 0.075;
  const bodyDx =
    p.shake * 0.55 +
    airWobble * 1.6 +
    soarGlide * Math.sin(act.u * Math.PI * 2) * 2.5;
  const B = xformPen(P, 48, 86, { rot: bodyRot, sx: bodySx, sy: bodySy, dx: bodyDx });

  const by = 70 - g * 2 + lift + breath * 0.35;
  const [bw, bh] = [[14, 12, 13.5][g], [13.5, 16, 18][g]];
  const hx = 48;
  const hy = [52, 44, 41][g] + lift + breath * 0.45;
  const hr = [13, 10.5, 11][g];

  // Cola: abanico de plumas de vuelo; de adulto añade dos largas plumas guía bífidas con puntas de rayo.
  const nt = [3, 5, 7][g];
  const tl = [10, 18, 24][g];
  for (let i = 0; i < nt; i++) {
    const m = i - (nt - 1) / 2;
    const len = tl * (1 - 0.24 * Math.abs(m) / Math.max(1, (nt - 1) / 2));
    B.part(
      leaf(
        48 + m * 1.4,
        by + bh * 0.5,
        Math.PI / 2 + m * (0.2 + (eagleCry + powerFlap) * 0.06 + p.angryEnv * 0.05) + sway * 0.02,
        len,
        2.8,
      ),
      i % 2 ? FLIGHT.slice(1) : FLIGHT,
      {
        cx: 48 + m * 4,
        cy: by + bh * 0.5 + len * 0.4,
        r: len,
        lightX: 0,
      },
    );
  }
  if (g === 2) {
    for (const d of [-1, 1]) {
      const sy = by + bh * 0.45;
      B.part(tube(48 + d * 4, sy, 48 + d * 12, sy + 12, 48 + d * (16 + sway * 1.2), sy + 22, 1.8, 1.1), FLIGHT, {
        cx: 48 + d * 11,
        cy: sy + 12,
        r: 10,
      });
      B.part(leaf(48 + d * (16 + sway * 1.2), sy + 22, Math.PI / 2 + d * 0.35, 7, 2.2), BOLT, {
        cx: 48 + d * 18,
        cy: sy + 25,
        r: 4,
        noInnerLine: true,
      });
    }
  }
  // Patas suspendidas en vuelo estacionario (colgando bajo el cuerpo, nunca pegadas al suelo en reposo).
  for (const d of [-1, 1]) {
    const fx = 48 + d * (5 + g * 0.6);
    const hang = s.run === undefined ? Math.sin(t * flapRate - 0.3 + d * 0.4) * 0.8 : 0;
    const ky = Math.min(84.5, by + bh * 0.94 + hang + (diveTuck * -2.2));
    if (g === 2) B.part(ellipse(fx, by + bh * 0.55, 3.8, 4.5), VOLT, { cx: fx, cy: by + bh * 0.5, r: 4 });
    B.part(tube(fx, by + bh * 0.6, fx, by + bh * 0.8, fx, ky, 1.4 + g * 0.3, 1.1), LEG, { cx: fx, cy: ky - 4, r: 3, noInnerLine: true });
    for (const dx of [-2.8, 0, 2.8]) B.line([[fx, ky], [fx + dx, ky + 1.5]], LEG[1]);
    if (g) for (const dx of [-3, 0, 3]) if (g === 2 || dx !== 0) B.dot(fx + dx, ky + 1.6, '#1a1410');
  }
  // Cuerpo: de adulto, pecho atlético afilado hacia la cintura y emblema de rayo en el pecho.
  const body =
    g === 2
      ? poly([
          [48 - bw, by - bh * 0.55],
          [48, by - bh],
          [48 + bw, by - bh * 0.55],
          [48 + bw * 0.9, by + bh * 0.2],
          [48 + bw * 0.55, by + bh * 0.85],
          [48, by + bh],
          [48 - bw * 0.55, by + bh * 0.85],
          [48 - bw * 0.9, by + bh * 0.2],
        ])
      : g
        ? ellipse(48, by, bw, bh - p.land)
        : furry(48, by, bw, bh - p.land, 0, Math.PI * 2, 14, 1.8);
  B.part(body, VOLT, { cx: 48, cy: by, r: bh, lightX: -0.3 });
  B.part(furry(48, by + 2, bw * 0.62, bh * 0.75, 0.5, Math.PI - 0.5, 3, 1.6), DOWN, { cx: 48, cy: by, r: 10, lightX: 0, noInnerLine: true });
  if (g)
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 3 - (r === 2 ? 1 : 0); c++) {
        const [x, y] = [48 + (c - (r === 2 ? 0.5 : 1)) * 3.6, by - 3 + r * 4.5];
        B.line([[x - 1.2, y], [x, y + 1], [x + 1.2, y]], DOWN[0]);
      }
  if (g === 2) {
    B.part(
      poly([
        [47, by - 8],
        [51, by - 8],
        [48.5, by - 3],
        [52, by - 3],
        [46.5, by + 4],
        [48, by - 1],
        [45, by - 1],
      ]),
      eagleCry > 0.3 || stormBurst > 0.25 || stormCascade > 0.3 || p.isAngry ? ['#ffffff', '#fffbb0', '#80e0ff'] : BOLT.slice(1),
      { cx: 48, cy: by - 2, r: 6, lightX: 0, lightY: 0, noInnerLine: true },
    );
  }

  // Alas grandes de rapaz batiendo continuamente en vuelo estacionario, más gestos asimétricos/planeo/picado.
  const hoverStroke =
    flapWave * [1.15, 1.08, 1.0][g] * (1 - soarGlide * 0.75) +
    powerFlap * Math.sin(act.u * Math.PI * 4) * 1.1 +
    peekDown * Math.sin(act.u * 26) * 0.45;
  const stroke =
    s.run === undefined
      ? hoverStroke + (p.isHappy ? Math.sin(p.pk * 28) * 0.3 + 0.2 : 0) + p.angryEnv * 0.42 + eagleCry * 0.52 + stormBurst * 0.62 - stormGather * 0.45 + soarGlide * 0.45 - diveTuck * 0.8 + diveBrake * 0.55 - cryCharge * 0.18
      : p.wing * 0.7;
  const basePhi = 0.48 + g * 0.05 + stroke * [0.28, 0.34, 0.38][g];
  for (const d of [-1, 1]) {
    const asym = (d > 0 ? preen * 0.42 : -preen * 0.1) + airWobble * d * 0.28;
    const phi = basePhi + asym + (fluff > 0 ? Math.sin(act.u * 36) * 0.12 * fluff : 0);
    electricWing(B, d, 48 + d * (bw - 2), by - bh * 0.5, phi, g, crackle || a > 0, t);
  }

  // Cabeza completa con pivote en cuello (estabilizada en cernícalo / fijación).
  const stabilize = saccade !== 0 || lockOn > 0.2 ? 0.2 : 1;
  const headRot =
    p.headRot * stabilize +
    (g === 0 ? Math.sin(t * 1.3) * 0.04 : 0) +
    chirp * 0.18 +
    peekDown * 0.13 +
    airWobble * -0.07 +
    (fluff > 0 ? Math.sin(act.u * 40) * 0.11 * fluff : 0) +
    preen * 0.21 +
    saccade * 0.19 +
    eagleCry * -0.13 +
    stormBurst * -0.12 +
    stormGather * 0.09 +
    lockOn * 0.15 +
    p.angryEnv * 0.05;
  const headDy =
    cryCharge * 2.1 +
    eagleCry * -2.2 +
    stormGather * 2.0 -
    stormBurst * 2.1 +
    lockOn * 1.4 +
    preen * 1.6 +
    peekDown * 1.2 +
    p.stomp * 1.3;
  const headDx = lockOn * 1.2 + preen * 1.1;
  const H = xformPen(B, hx, hy + 10, { rot: headRot, dx: headDx, dy: headDy });

  // Cabeza y cara: en adulto, cabeza de águila esculpida, con crestas de pluma y ojos expresivos.
  if (g === 2) {
    H.part(furry(hx, hy + 8.5, 13.5, 5.5, 0.05, Math.PI - 0.05, 8, 3.2), VOLT, { cx: hx, cy: hy + 8, r: 14, lightX: -0.3 });
    H.part(furry(hx, hy + 9.5, 10, 4, 0.1, Math.PI - 0.1, 6, 2.5), FLIGHT, { cx: hx, cy: hy + 9, r: 10, lightX: -0.2, noInnerLine: true });
    const crest: [number, number, number, Ramp][] = [
      [0, 0, 9.5, VOLT],
      [-3.5, -0.45, 8.5, FLIGHT],
      [3.5, 0.45, 8.5, FLIGHT],
      [-6.5, -0.9, 7.5, VOLT],
      [6.5, 0.9, 7.5, VOLT],
    ];
    const ty = hy - 9.5;
    for (const [dx, an, clen, cr] of crest) {
      H.part(leaf(hx + dx, ty + 2, -Math.PI / 2 + an * (1 + p.angryEnv * 0.2), clen, 2.1), cr, { cx: hx + dx, cy: ty - 2, r: 6 });
    }
    H.part(
      poly([
        [hx - 6.5, hy - 9.5],
        [hx, hy - 11],
        [hx + 6.5, hy - 9.5],
        [hx + 12.5, hy - 4.5],
        [hx + 14.5, hy - 1.5],
        [hx + 11.5, hy + 1.5],
        [hx + 13.5, hy + 4.5],
        [hx + 8, hy + 7.5],
        [hx, hy + 9],
        [hx - 8, hy + 7.5],
        [hx - 13.5, hy + 4.5],
        [hx - 11.5, hy + 1.5],
        [hx - 14.5, hy - 1.5],
        [hx - 12.5, hy - 4.5],
      ]),
      VOLT,
      { cx: hx, cy: hy - 1, r: 14, lightX: -0.25, lightY: -0.6 },
    );
    H.part(
      poly([
        [hx - 9.5, hy + 0.8],
        [hx, hy - 0.2],
        [hx + 9.5, hy + 0.8],
        [hx + 10.5, hy + 4.5],
        [hx + 5.5, hy + 7.5],
        [hx, hy + 8.5],
        [hx - 5.5, hy + 7.5],
        [hx - 10.5, hy + 4.5],
      ]),
      DOWN,
      { cx: hx, cy: hy + 4, r: 9, lightX: 0, lightY: -0.8, noInnerLine: true },
    );
    // Ojos abiertos de águila cazadora con soporte completo de estados (feliz, parpadeo, fastidiado, enfadado).
    for (const d of [-1, 1]) {
      const ex = hx + d * 6;
      const ey = hy - 0.8;
      if (p.isHappy) {
        H.line([[ex - 3.2, ey + 1.2], [ex - 1.4, ey - 1.2], [ex, ey - 1.7], [ex + 1.4, ey - 1.2], [ex + 3.2, ey + 1.2]], EYE);
      } else if (p.blink) {
        H.line([[hx + d * 2.4, hy + 0.2], [hx + d * 9.6, hy - 2.6]], EYE);
      } else {
        const lidY = hy - 1.2;
        const clipAnnoyed =
          (fn: Path): Path =>
          (c) => {
            if (p.isAnnoyed) {
              c.rect(ex - 5, lidY, 10, 6);
              c.clip();
              c.beginPath();
            }
            fn(c);
          };
        H.part(
          clipAnnoyed(
            poly([
              [hx + d * 2.2, hy + 0.7],
              [hx + d * 4.3, hy - 2.3],
              [hx + d * 10.4, hy - 3.7],
              [hx + d * 9.2, hy + 0.9],
              [hx + d * 4.8, hy + 2.2],
            ]),
          ),
          [EYE],
          { cx: ex, cy: ey, r: 4.5, flat: true },
        );
        H.part(
          clipAnnoyed(
            poly([
              [hx + d * 2.8, hy + 0.5],
              [hx + d * 4.6, hy - 1.8],
              [hx + d * 9.8, hy - 3.1],
              [hx + d * 8.7, hy + 0.5],
              [hx + d * 4.9, hy + 1.6],
            ]),
          ),
          p.isAngry ? ['#d8f4ff', '#ffffff', '#ffffff'] : ['#b8e4ff', '#ddf4ff', '#f5fbff'],
          { cx: ex, cy: ey, r: 4, lightX: 0, lightY: -0.4, noInnerLine: true },
        );
        const lx = ex + p.lookX * 0.65;
        const ly = ey + 0.1 + p.lookY * 0.4;
        H.part(clipAnnoyed(ellipse(lx, ly, p.isAngry ? 0.75 : 1.15, 2.05)), [EYE], { cx: lx, cy: ly, r: 2, flat: true, noInnerLine: true });
        if (p.isAnnoyed) {
          H.line([[hx + d * 2.2, lidY], [hx + d * 10.2, lidY]], EYE);
        } else {
          H.dot(ex - d * 1.1, ey - 1, '#ffffff');
        }
      }
      const browDrop = p.isAngry ? 0.8 : 0;
      H.part(
        poly([
          [hx + d * 1.8, hy - 2 + browDrop],
          [hx + d * 10.8, hy - 5.6 - browDrop * 0.5],
          [hx + d * 11.4, hy - 3.9 - browDrop * 0.5],
          [hx + d * 2.2, hy - 0.7 + browDrop],
        ]),
        VOLT,
        { cx: ex, cy: ey - 3, r: 5, lightX: -0.2, lightY: -0.5 },
      );
      H.line([[hx + d * 2.1, hy - 0.8 + browDrop], [hx + d * 11, hy - 4 - browDrop * 0.5]], VOLT[0]);
    }
    // Pico fuerte de rapaz con apertura en grito/descarga/enfado.
    const cryOpen = Math.max(eagleCry, stormBurst * 0.9, p.isAngry ? p.angryEnv : 0);
    H.part(ellipse(hx, hy + 1.8, 3.6, 1.4), LEG.slice(2), { cx: hx, cy: hy + 1.8, r: 3, noInnerLine: true });
    if (cryOpen > 0.2) {
      H.part(ellipse(hx, hy + 5.5, 2.5, 2.2 * cryOpen + 0.5), ['#160a0a', '#6e1e1e'], { cx: hx, cy: hy + 5.5, r: 2.5, noInnerLine: true });
    }
    H.part(
      (c) => {
        c.moveTo(hx - 3.6, hy + 2);
        c.quadraticCurveTo(hx - 3, hy + 6.5 + cryOpen * 1.4, hx + 0.6, hy + 9.2 + cryOpen * 1.6);
        c.quadraticCurveTo(hx + 3.4, hy + 6.2 + cryOpen * 1.4, hx + 3.6, hy + 2);
        c.closePath();
      },
      BEAK,
      { cx: hx, cy: hy + 4, r: 4.5 },
    );
    H.line([[hx - 2.5, hy + 4.8], [hx + 2.5, hy + 4.8]], BEAK[0]);
    H.dot(hx + 0.4, hy + 8 + cryOpen * 1.4, '#1a100a', 1.3, 1.2);
    // Rayos de la cresta y arcos entre puntas.
    const len = 15 + p.angryEnv * 4 + eagleCry * 3 + stormBurst * 4.5;
    const tips = crest.slice(0, 3).map(([dx, an], i) => bolt(H, hx + dx + sway * 0.25, ty - 3, an + sway * 0.02, len * (i ? 0.78 : 1), i + 1, flick, BOLT[1], BOLT[4]));
    if (crackle) {
      const j = seeded(Math.floor(t * 18));
      for (const [u0, u1] of [[tips[1], tips[0]], [tips[0], tips[2]]]) {
        const pts: Pt[] = [];
        for (let i = 0; i <= 4; i++) pts.push([u0[0] + ((u1[0] - u0[0]) * i) / 4, u0[1] + ((u1[1] - u0[1]) * i) / 4 - 2 + (i % 4 ? (j() - 0.5) * 3 : 0)]);
        H.line(pts, BOLT[3]);
      }
    }
  } else {
    const crest: [number, number][] = [[0, 0], [-3.5, -0.45], [3.5, 0.45]];
    const ty = hy - hr * 0.85;
    H.part(all(...crest.map(([dx, an]) => leaf(hx + dx, ty + 2, -Math.PI / 2 + an * (1 + p.annoyedEnv * 0.35 + p.angryEnv * 0.25), 5 + g, 1.6))), VOLT, { cx: hx, cy: ty - 2, r: 6 });
    H.part(g ? ellipse(hx, hy, hr, hr * 0.9) : furry(hx, hy, hr, hr * 0.92, 0, Math.PI * 2, 12, 1.8), VOLT, {
      cx: hx,
      cy: hy,
      r: hr + 2,
      lightX: -0.25,
      lightY: -0.6,
    });
    H.part(ellipse(hx, hy + 3, hr * 0.62, hr * 0.45), DOWN, { cx: hx, cy: hy + 2, r: hr * 0.6, lightX: 0, lightY: -0.8, noInnerLine: true });
    if (g) for (const d of [-1, 1]) H.line([[hx + d * 5.5, hy + 1], [hx + d * 6, hy + 4], [hx + d * 5.5, hy + 6]], FLIGHT[1]);
    const eyePose = peekDown > 0.2 ? { ...p, lookY: 0.75 * peekDown } : p;
    drawEyes(H, eyePose, [hx - hr * 0.47, hx + hr * 0.47], hy - 1.5, IRIS_E, {
      k: [1.05, 0.95][g],
      fierce: FIERCE[g],
      brow: VOLT[0],
      wide: peekDown * 0.45,
    });
    const beakOpen = Math.max(chirp, p.isAngry ? p.angryEnv : 0);
    const tip = hy + 6 + g * 1.5 + beakOpen * 1.8;
    if (g) H.part(ellipse(hx, hy + 2, 3.4, 1.3), LEG.slice(2), { cx: hx, cy: hy + 2, r: 3, noInnerLine: true });
    if (beakOpen > 0.2) {
      H.part(ellipse(hx, hy + 4.8, 2.2, 1.7 * beakOpen + 0.4), ['#160a0a', '#8c2828'], { cx: hx, cy: hy + 4.8, r: 2.2, noInnerLine: true });
    }
    H.part(
      (c) => {
        c.moveTo(hx - 3.2, hy + 2);
        c.quadraticCurveTo(hx - 2.4, tip - 1, hx, tip);
        c.quadraticCurveTo(hx + 2.6, tip - 2, hx + 3.2, hy + 2);
        c.closePath();
      },
      BEAK,
      { cx: hx, cy: hy + 3, r: 4 },
    );
    H.line([[hx - 2, hy + 4.5], [hx + 2, hy + 4.5]], BEAK[0]);
    if (!g) for (const d of [-1, 1]) H.dot(hx + d * 3.6 - 0.6, hy + 2.2, '#ffe070', 1.4, 1.2);
    const len = [9, 13][g] + p.angryEnv * 3.5;
    const tips = crest.map(([dx, an], i) => bolt(H, hx + dx + sway * 0.25, ty - 2, an + sway * 0.02, len * (i ? 0.75 : 1), i + 1, flick, BOLT[1], BOLT[4]));
    if (crackle) {
      const j = seeded(Math.floor(t * 18));
      for (const [u0, u1] of [[tips[1], tips[0]], [tips[0], tips[2]]]) {
        const pts: Pt[] = [];
        for (let i = 0; i <= 4; i++) pts.push([u0[0] + ((u1[0] - u0[0]) * i) / 4, u0[1] + ((u1[1] - u0[1]) * i) / 4 - 2 + (i % 4 ? (j() - 0.5) * 3 : 0)]);
        H.line(pts, BOLT[3]);
      }
    }
  }

  // Efectos de chispas en acciones idle y enfado.
  if (!s.still && chirp > 0.35) {
    sparkPop(pc, hx, hy + 4, (act.u % 0.26) / 0.26, '#ffe03a', '#ffffff', 4, 10);
  }
  if (!s.still && fluff > 0.25) {
    sparkPop(pc, 48, 56, (act.u - 0.5) / 0.5, '#ffe03a', '#8ac4ff', 6, 18);
  }
  if (!s.still && (crestSpark > 0.25 || diveBrake > 0.3 || stormCascade > 0.25 || eagleCry > 0.3 || stormBurst > 0.25 || p.isAngry)) {
    sparkPop(
      pc,
      48,
      44,
      p.isAngry ? (p.pk % 0.6) / 0.6 : (act.u * 2.2) % 1,
      a > 0 && stormBurst > 0.25 ? auraRamp('electric', a)[3] : BOLT[3],
      '#fff6b8',
      6,
      22,
    );
  }

  for (const [i, [x, y]] of ([[18, 42], [78, 50], [72, 26], [24, 20], [80, 70]] as const).slice(0, 3 + g).entries()) {
    if (s.still || (t * 1.3 + i * 0.37) % 1 > 0.22) continue;
    pc.dot(x, y - 1, '#fff6b8');
    pc.dot(x - 1, y, '#fff6b8', 3, 1);
    pc.dot(x, y + 1, '#fff6b8');
  }
  hearts(pc, p, 48, hy - 6 - g * 3);
  moodEffects(pc, p, hx, hy - 2 - g * 3);
};

// ─── Piedra: armadillo de roca. Crece con más placas, cristales en el lomo y, de adulto, grietas que brillan. ───

const HIDE: Ramp = ['#3a2e24', '#5e4a38', '#86705a', '#ab977e', '#cfbea4'];
const ROCK: Ramp = ['#2a2a30', '#47464e', '#686670', '#8c8a92', '#b4b2b8'];
const PLATE: Ramp = ['#8a7a64', '#b8a890', '#ddd0b8', '#f2ead8'];
const CRYSTAL: Ramp = ['#3a1a6a', '#6a3ab0', '#9a6ae0', '#c8a0ff', '#f0e0ff'];
const IRIS_S: Ramp = ['#3a1a00', '#7a4a10', '#c8862a', '#f2c060'];

/**
 * Aura de piedra: cristales que flotan en órbita alrededor. Se pinta en dos pasadas: los de detrás antes que la
 * bestia y los de delante después.
 */
function stoneAura(pc: PixelCanvas, t: number, a: number, front: boolean, liftAmt = 0, surge = 0, actU = 0) {
  const ramp = auraRamp('stone', a);
  const n = 5 + a;
  const rx = 36 + surge * 7.5;
  const ry = 12 + surge * 2.5;
  for (let i = 0; i < n; i++) {
    const th = t * 0.6 + (i * Math.PI * 2) / n;
    if (Math.sin(th) > 0 !== front) continue;
    const wave = Math.sin(actU * Math.PI * 2 + i * 0.9) * surge * 3.2;
    const [x, y] = [48 + Math.cos(th) * rx, 56 - liftAmt * 7 - wave + Math.sin(th) * ry + Math.sin(t * 1.5 + i) * 1.5];
    const len = (9 + a + (i % 2) * 3) * (1 + surge * 0.22);
    const tilt = Math.sin(th * 2 + i) * 0.35 + Math.cos(th) * surge * 0.32;
    pc.part(crystal(x, y + len / 2, tilt, len, 2.6 + a * 0.3), surge > 0.25 ? ramp.slice(1) : ramp, { cx: x - 1, cy: y - 2, r: len * 0.6 });
    pc.part(ellipse(x, y + len / 2 + 1.5, 2.6, 1.6), ROCK, { cx: x, cy: y + len / 2, r: 3 });
  }
}

const stone: Beast = (g) => (pc, t, s) => {
  const scale = [1, 1.07, 1.15][g];
  const P = penOf(pc, scale);
  const a = g === 2 ? auraLevel(s) : 0;
  const p = beastPose(t, s, {
    seed: 10 + g,
    breathRate: [1.6, 1.5, 1.25][g],
    dur: [2.6, 2.5, 2.75][g],
    allowAuraAction: g === 2 && a > 0,
  });
  const { act, breath } = p;
  const orbitLift = g === 2 && a > 0 && act.kind === 'a5' && act.u < 0.32 ? bell(act.u / 0.32, 0.35, 0.28) : 0;
  const orbitSlam = g === 2 && a > 0 && act.kind === 'a5' && act.u >= 0.3 && act.u < 0.46 ? Math.sin(((act.u - 0.3) / 0.16) * Math.PI) : 0;
  const orbitSurge = g === 2 && a > 0 && act.kind === 'a5' && act.u >= 0.32 ? bell((act.u - 0.32) / 0.68, 0.18, 0.34) : 0;
  const stoneActU = g === 2 && a > 0 && act.kind === 'a5' ? act.u : 0;
  if (a) {
    auraFx(pc, t, a, 'stone', auraRamp('stone', a), s.still, orbitSurge);
    stoneAura(pc, t, a, false, orbitLift, orbitSurge, stoneActU);
  }

  // 4 acciones idle propias de Piedra:
  // g=0 (Cría): a1 = acurrucarse en caparazón y asomarse; a2 = cabezadita de sueño; a3 = golpecitos de cola; a4 = sacudida de gravilla.
  // g=1 (Cantorín): a1 = pisotón + maza cristalina; a2 = encogimiento de hombros; a3 = guardia pétrea; a4 = destello de cristales.
  // g=2 (Basaltón): a1 = golpe sísmico + resonancia; a2 = giro de coloso; a3 = respiración tectónica; a4 = barrido de maza erizada.
  const tuck = g === 0 && act.kind === 'a1' ? bell(act.u, 0.28, 0.34) : 0;
  const peekLook = g === 0 && act.kind === 'a1' && act.u > 0.58 ? Math.sin(((act.u - 0.58) / 0.42) * Math.PI * 2) * 1.1 : 0;
  const nodOff = g === 0 && act.kind === 'a2' ? (act.u < 0.72 ? smoothstep(act.u / 0.65) : 1 - smoothstep((act.u - 0.72) / 0.14)) : 0;
  const tailTap = g === 0 && act.kind === 'a3' ? Math.max(0, Math.sin(act.u * Math.PI * 4)) * act.env : 0;
  const helmShake = g === 0 && act.kind === 'a4' ? Math.sin(act.u * Math.PI * 6) * act.env : 0;

  const stompLift = g === 1 && act.kind === 'a1' && act.u < 0.35 ? Math.sin((act.u / 0.35) * Math.PI) : 0;
  const stompImpact = g === 1 && act.kind === 'a1' && act.u >= 0.35 && act.u < 0.52 ? Math.sin(((act.u - 0.35) / 0.17) * Math.PI) : 0;
  const maceWhip = g === 1 && act.kind === 'a1' && act.u >= 0.42 ? bell((act.u - 0.42) / 0.58, 0.22, 0.35) : 0;
  const shrug = g === 1 && act.kind === 'a2' ? bell(act.u, 0.25, 0.3) : 0;
  const braceGuard = g === 1 && act.kind === 'a3' ? bell(act.u, 0.22, 0.32) : 0;
  const crystalGlint = g === 1 && act.kind === 'a4' ? act.env : 0;

  const slamUp = g === 2 && act.kind === 'a1' && act.u < 0.3 ? Math.sin((act.u / 0.3) * Math.PI) : 0;
  const slamHit = g === 2 && act.kind === 'a1' && act.u >= 0.3 && act.u < 0.48 ? Math.sin(((act.u - 0.3) / 0.18) * Math.PI) : 0;
  const resWave = g === 2 && act.kind === 'a1' && act.u >= 0.35 ? clamp((act.u - 0.35) / 0.65, 0, 1) : 0;
  const colossusTurn = g === 2 && act.kind === 'a2' ? Math.sin(act.u * Math.PI * 2) * act.env : 0;
  const deepBreath = g === 2 && act.kind === 'a3' ? bell(act.u, 0.3, 0.35) : 0;
  const maceSweep = g === 2 && act.kind === 'a4' ? Math.sin(act.u * Math.PI * 2) * act.env : 0;

  const impact = stompImpact + slamHit + orbitSlam + p.stomp;
  const lift = p.lift + impact * 1.4 - slamUp * 1.2 - orbitLift * 1.4 + braceGuard * 1.3 - deepBreath * 1.1;
  const sway = p.sway * 0.7 + maceWhip * -4.2 + maceSweep * 5.2 + (p.isAngry ? Math.sin(p.pk * 20) * 1.4 * p.angryEnv : 0);

  const bodySx = 1 + tuck * 0.055 + impact * 0.065 + braceGuard * 0.055 + deepBreath * 0.045;
  const bodySy = 1 - tuck * 0.045 - impact * 0.055 - braceGuard * 0.045 + deepBreath * 0.04;
  const bodyRot =
    p.shake * 0.02 +
    stompLift * 0.04 +
    colossusTurn * 0.028 +
    maceSweep * -0.025 +
    helmShake * 0.022;
  const B = xformPen(P, 48, 86, { rot: bodyRot, sx: bodySx, sy: bodySy, dx: p.shake * 0.6 });

  const glow = g === 2 ? CRYSTAL[3] : g === 1 ? CRYSTAL[2] : null;
  const by = 72 - g * 2 + lift + breath * 0.28 + tuck * 1.5;

  // Cola corta acabada en maza de roca.
  const [tx, ty] = [80 + g * 1.2 + maceWhip * 2 + maceSweep * 3.5, 73 - g * 2.2 + lift + sway * 0.6 - maceWhip * 5 + tailTap * 4.5 - Math.abs(maceSweep) * 2.5];
  B.part(tube(58, 81 + lift, 74, 85 + lift, tx, ty, 5 + g * 0.6, 3.6), HIDE, { cx: 70, cy: 80, r: 9 });
  if (g >= 1) {
    B.part(crystal(tx + 1, ty - 4, 0.5, g === 2 ? 10 : 6.5, g === 2 ? 2.6 : 1.8), maceWhip > 0.3 ? CRYSTAL.slice(1) : CRYSTAL, { cx: tx + 3, cy: ty - 8, r: 5 });
    if (g === 2) {
      B.part(crystal(tx - 2, ty - 5, -0.1, 8, 2), CRYSTAL, { cx: tx - 2, cy: ty - 9, r: 4 });
      B.part(crystal(tx + 4, ty, 1.05, 7, 1.8), CRYSTAL, { cx: tx + 7, cy: ty - 2, r: 4 });
    }
  }
  B.part(poly(shift([[-5, 1], [-4, -5], [1, -7], [6, -4], [6, 2], [1, 5]], tx, ty, 1, 1 + g * 0.22)), ROCK, { cx: tx, cy: ty - 1, r: 7 });

  // Placas del lomo y hombreras de basalto: suben ligeramente con la respiración, acurrucamiento o shrug.
  const pk = [1, 1.28, 1.52][g];
  const plateUp = -breath * 0.45 - shrug * 2.8 - tuck * 1.8 - slamUp * 1.6 - orbitLift * 1.8 - deepBreath * 2.6 + braceGuard * 0.8;
  for (const d of [-1, 1]) {
    if (g === 1) {
      for (const [dx, len, ang] of [[14, 13, 0.36], [7.5, 8.5, 0.14]] as const)
        B.part(crystal(48 + d * dx, by - 14 + plateUp, d * ang, len, 2.7), maceWhip > 0.4 || crystalGlint > 0.3 ? CRYSTAL.slice(1) : CRYSTAL, { cx: 48 + d * dx, cy: by - 20 + plateUp, r: 6 });
    } else if (g === 2) {
      const litBack = (resWave > 0.25 && resWave < 0.75) || deepBreath > 0.45 || orbitSurge > 0.2;
      for (const [dx, dy, len, ang, w] of [
        [20, -14, 14, 0.55, 2.8],
        [15, -17, 19, 0.3, 3.3],
        [7.5, -18, 11, 0.1, 2.4],
      ] as const) {
        B.part(crystal(48 + d * dx, by + dy + plateUp, d * ang, len, w), litBack ? CRYSTAL.slice(1) : CRYSTAL, { cx: 48 + d * dx, cy: by + dy - 6 + plateUp, r: 7 });
      }
    }
    B.part(poly(shift([[-20, -6], [-14, -16], [-4, -18], [-2, -10], [-10, -2]], 48, by + plateUp, d, pk)), ROCK, { cx: 48 - d * 12, cy: by - 10 + plateUp, r: 11 });
    if (g === 2) {
      B.part(poly(shift([[-23, 0], [-19, -9], [-11, -11], [-9, -3], [-15, 4]], 48, by + plateUp * 0.7, d, 1.25)), ROCK, { cx: 48 - d * 16, cy: by - 3, r: 9 });
      B.line(shift([[-15, -15], [-11, -10], [-14, -5], [-10, -2]], 48, by + plateUp, d, pk), resWave > 0.2 || orbitSurge > 0.2 || p.isAngry ? '#ffffff' : CRYSTAL[4]);
    } else if (glow) {
      B.line(shift([[-14, -14], [-11, -10], [-13, -6]], 48, by + plateUp, d, pk), maceWhip > 0.3 || p.isAngry ? CRYSTAL[4] : glow);
    }
  }

  // Patas gruesas, torso acorazado y brazales/guanteletes de piedra.
  for (const d of [-1, 1]) B.part(ellipse(48 + d * 14, 80 + lift, 7.5 + g * 0.7, 6.5 + g * 0.3), HIDE, { cx: 48 + d * 14, cy: 79 + lift, r: 7.5 });
  B.part(ellipse(48, by, 17.5 + g * 1.4, 13 + g * 1.6 - p.land), HIDE, { cx: 48, cy: by, r: 18, lightX: -0.3 });
  B.part(ellipse(48, by + 2.5, 10.5 + g * 0.7, 9 + g * 1.1 + breath * 0.25), PLATE, { cx: 48, cy: by, r: 11, lightX: 0, noInnerLine: true });
  for (const k of g ? [-4.5, -0.5, 3.5, 7.5] : [-2.5, 1, 4.5]) B.line([[42, by + 2 + k], [48, by + 2.8 + k], [54, by + 2 + k]], PLATE[0]);
  if (g === 2) {
    // Núcleo de amatista engarzado en la coraza pectoral.
    const coreLit = (resWave > 0.1 && resWave < 0.6) || deepBreath > 0.3 || orbitSurge > 0.2 || p.isAngry;
    B.part(poly([[48, by - 8.5], [53, by - 3], [48, by + 2.5], [43, by - 3]]), ROCK, { cx: 48, cy: by - 3, r: 6 });
    B.part(poly([[48, by - 7], [51.2, by - 3], [48, by + 1], [44.8, by - 3]]), coreLit ? CRYSTAL.slice(1) : CRYSTAL, { cx: 48, cy: by - 3, r: 4.5, lightX: 0, lightY: 0, noInnerLine: true });
    B.dot(47.2, by - 4.5, coreLit ? '#ffffff' : CRYSTAL[4], 1.5, 1.5);
  }
  for (const lx of [40, 56]) {
    const d = lx < 48 ? -1 : 1;
    const armLift = (d < 0 ? stompLift * 4.5 : 0) + slamUp * 4.2 + orbitLift * 5.2 + (p.isAngry && p.pk < 0.32 ? p.stomp * 3.5 : 0);
    const ly = lift * 0.9 + p.foot(d) - armLift;
    B.part(tube(lx, by + 2, lx, by + 8, lx, 84 + ly, 4.6 + g * 0.6, 4.4 + g * 0.6), HIDE, { cx: lx, cy: by + 5, r: 8, noInnerLine: true });
    if (g === 1) {
      B.part(ellipse(lx, by + 9.5 - armLift, 5.4, 3.2), ROCK, { cx: lx, cy: by + 9 - armLift, r: 5 });
    } else if (g === 2) {
      B.part(
        poly([
          [lx - 6.5, by + 6 - armLift * 0.7],
          [lx + 6.5, by + 6 - armLift * 0.7],
          [lx + 7, 84.5 + ly],
          [lx - 7, 84.5 + ly],
        ]),
        ROCK,
        { cx: lx, cy: by + 11 - armLift * 0.5, r: 7 },
      );
      B.line([[lx - 4, by + 9 - armLift * 0.6], [lx + 4, by + 9 - armLift * 0.6]], resWave > 0.05 && resWave < 0.45 ? '#ffffff' : CRYSTAL[3]);
      B.dot(lx + d * 2, by + 11.5 - armLift * 0.6, CRYSTAL[4], 1.5, 1.5);
    }
    for (const dx of [-2.4, 0, 2.4]) B.dot(lx + dx, 86 + ly, '#f2ead8', g === 2 ? 1.2 : 1, g === 2 ? 1.2 : 1);
  }

  const hx = 48;
  const hy = 47 - g * 2.8 + lift + breath * 0.4;
  const headDy =
    tuck * 6.8 +
    nodOff * 3.8 +
    braceGuard * 2.2 -
    deepBreath * 1.4 +
    impact * 1.4 +
    slamUp * -1.2;
  const headRot =
    p.headRot +
    nodOff * 0.08 +
    shrug * 0.1 +
    colossusTurn * 0.1 +
    helmShake * 0.11 +
    maceSweep * -0.05 +
    stompLift * -0.06 +
    p.angryEnv * 0.05;
  const H = xformPen(B, hx, hy + 10, { rot: headRot, dy: headDy, dx: colossusTurn * 0.9 + helmShake * 1.2 });

  // Mejillas de piedra facetadas.
  for (const d of [-1, 1]) {
    if (g === 2) {
      H.part(poly(shift([[16, -1], [23, 2], [22, 8], [14, 10]], hx, hy, d)), ROCK, { cx: hx + d * 18, cy: hy + 4, r: 6 });
    } else {
      H.part(ellipse(hx + d * (18 + g * 0.6), hy + 3, 4.5 + g * 0.8, 4 + g * 0.8), ROCK, { cx: hx + d * 18, cy: hy + 2, r: 4.5 });
    }
  }
  H.part(ellipse(hx, hy, 19, 14.5), HIDE, { cx: hx, cy: hy, r: 21, lightX: -0.2, lightY: -0.55 });
  H.part(ellipse(hx, hy + 7, 11.5, 5.5), PLATE, { cx: hx, cy: hy + 6, r: 11, lightX: 0, lightY: -0.8, noInnerLine: true });

  // Casco de roca con grietas y corona de cristales.
  const helm: Pt[] =
    g === 2
      ? [[-19, -2], [-18, -12], [-10, -18], [0, -20], [10, -18], [18, -12], [19, -2], [12, -7], [5, -4], [0, -7.5], [-5, -4], [-12, -7]]
      : g === 1
        ? [[-18, -2.5], [-17, -11], [-9.5, -16], [0, -18], [9.5, -16], [17, -11], [18, -2.5], [11.5, -6.5], [4, -4.5], [-4, -4.5], [-11.5, -6.5]]
        : [[-17, -3], [-16, -10], [-9, -15], [0, -16.5], [9, -15], [16, -10], [17, -3], [11, -6.5], [4, -5], [-3, -6.5], [-10, -5]];
  H.part(poly(shift(helm, hx, hy)), ROCK, { cx: hx, cy: hy - 12, r: 17 });
  const crackLit = resWave > 0.35 || maceWhip > 0.35 || crystalGlint > 0.45 || deepBreath > 0.5 || orbitSurge > 0.25 || p.isAngry ? '#ffffff' : (glow ?? ROCK[0]);
  H.line([[hx - 8, hy - 15], [hx - 5.5, hy - 10], [hx - 7.5, hy - 7]], crackLit);
  H.line([[hx + 9, hy - 14], [hx + 11.5, hy - 9.5]], crackLit);
  if (g === 2) H.line([[hx, hy - 17], [hx, hy - 9]], CRYSTAL[4]);

  const cy0 = hy - (g === 2 ? 17 : g === 1 ? 16 : 15);
  if (g === 1) {
    for (const d of [-1, 1]) H.part(crystal(hx + d * 10, cy0 + 3, d * 0.52, 12, 2.7), CRYSTAL, { cx: hx + d * 12, cy: cy0 - 3, r: 6 });
    H.part(crystal(hx, cy0 + 1, 0, 20, 4.6), CRYSTAL, { cx: hx - 1, cy: cy0 - 10, r: 8 });
    H.line([[hx, cy0 - 18], [hx, cy0]], CRYSTAL[4]);
  } else if (g === 2) {
    const crownLit = resWave > 0.5 || orbitSurge > 0.25;
    for (const d of [-1, 1]) {
      H.part(crystal(hx + d * 15, cy0 + 6, d * 0.78, 11, 2.3), crownLit ? CRYSTAL.slice(1) : CRYSTAL, { cx: hx + d * 17, cy: cy0 + 1, r: 5 });
      H.part(crystal(hx + d * 9.5, cy0 + 2, d * 0.45, 17, 3.3), crownLit ? CRYSTAL.slice(1) : CRYSTAL, { cx: hx + d * 12, cy: cy0 - 6, r: 7 });
      H.line([[hx + d * 9.5, cy0 + 1], [hx + d * 16.5, cy0 - 12]], crownLit ? '#ffffff' : CRYSTAL[4]);
    }
    H.part(crystal(hx, cy0 + 1, 0, 24, 5.4), crownLit ? CRYSTAL.slice(1) : CRYSTAL, { cx: hx - 1, cy: cy0 - 11, r: 10 });
    H.line([[hx, cy0 - 21], [hx, cy0]], crownLit ? '#ffffff' : CRYSTAL[4]);
  } else {
    H.part(crystal(hx, cy0 + 1, 0, 14, 4), tuck > 0.4 ? CRYSTAL.slice(1) : CRYSTAL, { cx: hx - 1, cy: cy0 - 8, r: 7 });
    H.part(poly([[hx + 5, cy0 + 1], [hx + 6, cy0 - 4], [hx + 9, cy0 - 7], [hx + 9.5, cy0 - 2], [hx + 8.5, cy0 + 1.5]]), CRYSTAL, { cx: hx + 7, cy: cy0 - 3, r: 4 });
    H.line([[hx, cy0 - 13], [hx, cy0]], CRYSTAL[4]);
  }

  if (t % 3.4 < 0.3 || p.isHappy || tuck > 0.5 || resWave > 0.65 || crystalGlint > 0.4 || deepBreath > 0.55 || orbitSurge > 0.3) {
    const sy = cy0 - (g === 2 ? 25 : g === 1 ? 21 : 16);
    H.dot(hx + 2, sy, '#ffffff');
    H.dot(hx + 1, sy + 1, '#ffffff', 3, 1);
    H.dot(hx + 2, sy + 2, '#ffffff');
  }

  const eyePose = peekLook !== 0 ? { ...p, lookX: peekLook } : p;
  drawEyes(H, eyePose, [hx - 8.5, hx + 8.5], hy, IRIS_S, {
    k: 0.9,
    lid: HIDE,
    fierce: [0, 0.45, 0.8][g] + braceGuard * 0.25,
    brow: HIDE[0],
    peaceful: nodOff > 0.35 || deepBreath > 0.35,
  });
  H.dot(hx - 2, hy + 4.5, HIDE[0]);
  H.dot(hx + 2, hy + 4.5, HIDE[0]);
  H.line([[hx - 4.5, hy + 8], [hx + 4.5, hy + 8]], '#3a2018');
  const fangH = 1 + g * 0.6 + p.angryEnv * 0.8;
  H.dot(hx - 3, hy + 9, '#fffaf0', 1 + g * 0.2, fangH);
  H.dot(hx + 3, hy + 9, '#fffaf0', 1 + g * 0.2, fangH);
  if (g < 2) {
    H.dot(hx - 15, hy + 5, CHEEK, 3, 1.2);
    H.dot(hx + 12, hy + 5, CHEEK, 3, 1.2);
  }
  if (a) stoneAura(pc, t, a, true, orbitLift, orbitSurge, stoneActU);

  // Polvo sísmico y resonancia de cristales.
  if (!s.still && stompImpact > 0.05) dustPuffs(pc, 40, 86, (act.u - 0.35) / 0.35, 11);
  if (!s.still && slamHit > 0.05) dustPuffs(pc, 48, 86, (act.u - 0.3) / 0.35, 22);
  if (!s.still && orbitSlam > 0.05) dustPuffs(pc, 48, 86, (act.u - 0.3) / 0.35, 24);
  if (!s.still && helmShake !== 0 && act.u < 0.8) dustPuffs(pc, 48, 56, act.u / 0.8, 9);
  if (!s.still && (resWave > 0.4 || crystalGlint > 0.45 || orbitSurge > 0.25)) {
    const su = resWave > 0.4 ? (resWave - 0.4) / 0.6 : orbitSurge > 0.25 ? (act.u - 0.32) / 0.68 : act.u;
    const sc = a > 0 && orbitSurge > 0.25 ? auraRamp('stone', a)[3] : CRYSTAL[3];
    sparkPop(pc, 48, 22, su, sc, '#ffffff', 5, 18);
  }
  if (!s.still && maceSweep !== 0) sparkPop(pc, tx, ty - 4, act.u, CRYSTAL[3], '#ffffff', 3, 12);
  if (!s.still && p.isAngry) {
    if (p.pk < 0.5) dustPuffs(pc, 48, 86, p.pk / 0.5, 18);
    sparkPop(pc, 48, 30, (p.pk % 0.8) / 0.8, CRYSTAL[3], '#ffffff', 4, 15);
  }

  hearts(pc, p, hx, hy - g * 4);
  moodEffects(pc, p, hx, hy - g * 4);
};

// ─── Planta: ciervo del bosque. Del brote salen cuernas de rama con hojas y flores; crece una melena de hojas. ───

const MOSS: Ramp = ['#1e3a14', '#2e5a1e', '#46802c', '#68a63e', '#92c85a', '#c0e48a'];
const LEAF: Ramp = ['#0e3a12', '#1c6220', '#30902c', '#58bc40', '#94e070'];
const SAP: Ramp = ['#a8b878', '#d0dca4', '#eef4d4', '#fbfdf0'];
const PETAL: Ramp = ['#a02a5a', '#e0508a', '#ff8ab8', '#ffd0e4'];
const HOOF: Ramp = ['#2a1e14', '#4a3626', '#6a5038'];
const BARK: Ramp = ['#2a1a0e', '#4a3020', '#6e4a30', '#946a48', '#b8906a'];
const IRIS_P: Ramp = ['#2a1606', '#5a3410', '#9a6420', '#d8a040'];
const GOLD_BLOOM: Ramp = ['#a86a08', '#e8a820', '#ffe060', '#fff8c8'];

const flower = (P: Pen, x: number, y: number, r: number, spin: number, petals: Ramp = PETAL) => {
  P.part(
    (c) => {
      for (let i = 0; i < 5; i++) {
        const a = spin + (i * Math.PI * 2) / 5;
        c.moveTo(x + Math.cos(a) * r * 2.2, y + Math.sin(a) * r);
        c.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, r, r * 0.75, a, 0, Math.PI * 2);
      }
    },
    petals,
    { cx: x, cy: y, r: r * 2 },
  );
  P.part(ellipse(x, y, r * 0.6, r * 0.6), ['#c08a10', '#ffd040', '#fff0a0'], { cx: x, cy: y, r, noInnerLine: true });
};

/** Aura de planta: una gran flor de dos coronas de pétalos que gira despacio y florece al unísono con Silvano. */
function plantAura(pc: PixelCanvas, t: number, a: number, bloom = 0, gather = 0, actU = 0) {
  const ramp = auraRamp('plant', a);
  for (const [n, r, off, rr] of [
    [9, (30 + a * 2) * (1 + bloom * 0.24 - gather * 0.14), 0, ramp],
    [9, (21 + a) * (1 + bloom * 0.22 - gather * 0.12), 0.35, bloom > 0.3 ? ramp.slice(3) : ramp.slice(2)],
  ] as const) {
    const spin = actU > 0.24 ? smoothstep((actU - 0.24) / 0.76) * ((Math.PI * 2) / n) : 0;
    pc.part(
      all(
        ...Array.from({ length: n }, (_, i) => {
          const ang = t * 0.15 + spin + off + (i * Math.PI * 2) / n;
          return leaf(48 + Math.cos(ang) * (6 + bloom * 2 - gather * 1.5), 52 + Math.sin(ang) * (6 + bloom * 2 - gather * 1.5), ang, r, r * (0.3 + bloom * 0.06));
        }),
      ),
      rr,
      AURA_OPTS(r),
    );
  }
}

const plant: Beast = (g) => (pc, t, s) => {
  const scale = [1, 1.05, 1.15][g];
  const P = penOf(pc, scale);
  const a = g === 2 ? auraLevel(s) : 0;
  const p = beastPose(t, s, {
    seed: 13 + g,
    breathRate: [2.3, 1.95, 1.45][g],
    dur: [2.5, 2.45, 2.75][g],
    allowAuraAction: g === 2 && a > 0,
  });
  const { act, breath } = p;
  const vitalGather = g === 2 && a > 0 && act.kind === 'a5' && act.u < 0.3 ? bell(act.u / 0.3, 0.35, 0.3) : 0;
  const vitalBloom = g === 2 && a > 0 && act.kind === 'a5' && act.u >= 0.24 ? bell((act.u - 0.24) / 0.76, 0.2, 0.32) : 0;
  if (a) {
    auraFx(pc, t, a, 'plant', auraRamp('plant', a), s.still, vitalBloom);
    plantAura(pc, t, a, vitalBloom, vitalGather, act.kind === 'a5' ? act.u : 0);
  }

  // 4 acciones idle propias de Planta:
  // g=0 (Cría): a1 = escucha + florecimiento; a2 = pasito tímido; a3 = saltitos de cervatillo; a4 = olfateo curioso.
  // g=1 (Retoñín): a1 = sacudida de cuernas; a2 = vigilancia del bosque; a3 = murmullo de hojas; a4 = floración de cuernas.
  // g=2 (Silvano): a1 = reverencia áurea; a2 = ola de brisa en manto; a3 = danza de zarcillos; a4 = paso alterno real.
  const listenTilt = g === 0 && act.kind === 'a1' && act.u < 0.45 ? bell(act.u / 0.45, 0.25, 0.3) : 0;
  const sunBloom = g === 0 && act.kind === 'a1' && act.u >= 0.4 ? bell((act.u - 0.4) / 0.6, 0.25, 0.3) : 0;
  const shyStep = g === 0 && act.kind === 'a2' ? bell(act.u, 0.25, 0.3) : 0;
  const pronkHop = g === 0 && act.kind === 'a3' ? Math.abs(Math.sin(act.u * Math.PI * 2)) * act.env : 0;
  const groundSniff = g === 0 && act.kind === 'a4' ? bell(act.u, 0.25, 0.3) : 0;
  const sniffBob = groundSniff > 0 ? Math.sin(act.u * Math.PI * 6) * groundSniff : 0;

  const antlerDip = g === 1 && act.kind === 'a1' ? bell(act.u, 0.2, 0.28) : 0;
  const antlerShake = g === 1 && act.kind === 'a1' ? Math.sin(act.u * Math.PI * 5) * antlerDip : 0;
  const forestWatch = g === 1 && act.kind === 'a2' ? Math.sin(act.u * Math.PI * 2) * act.env : 0;
  const leafRustle = g === 1 && act.kind === 'a3' ? Math.sin(act.u * Math.PI * 5) * act.env : 0;
  const antlerBloom = g === 1 && act.kind === 'a4' ? bell(act.u, 0.28, 0.32) : 0;

  const bow = g === 2 && act.kind === 'a1' ? bell(act.u, 0.28, 0.3) : 0;
  const breezeWave = g === 2 && act.kind === 'a2' ? act.env : 0;
  const vineDance = g === 2 && act.kind === 'a3' ? Math.sin(act.u * Math.PI * 2) * act.env : 0;
  const altHoof = g === 2 && act.kind === 'a4' ? Math.sin(act.u * Math.PI * 2) * act.env : 0;
  const pawScrape = p.isAngry ? Math.max(0, Math.sin(p.pk * 16)) * p.angryEnv : 0;

  const rise = g === 2 ? 3.8 : g * 2;
  const lift = p.lift - pronkHop * 3.8;
  const sway = p.sway + antlerShake * 1.4 + vineDance * 2.2 + (p.isAngry ? Math.sin(p.pk * 20) * 1.4 * p.angryEnv : 0);

  const bodyRot =
    p.shake * 0.022 +
    shyStep * 0.03 +
    forestWatch * 0.025 +
    bow * 0.02 +
    vineDance * 0.035 +
    altHoof * 0.022;
  const B = xformPen(P, 48, 86, {
    rot: bodyRot,
    dx: p.shake * 0.5 + vineDance * 0.8,
    sx: 1 + p.stomp * 0.05 - pronkHop * 0.04,
    sy: 1 - p.stomp * 0.04 + sunBloom * 0.03 + pronkHop * 0.055 + antlerBloom * 0.025,
  });

  // Cola: pompón en cría y joven; en adulto nace más pegada, fina y progresiva hasta el pompón floral.
  if (g === 2) {
    const [tx, ty] = [72.5 + sway * 1.6, 65 + lift];
    B.part(tube(57, 76 + lift, 67, 77 + lift, tx, ty, 3.6, 1.4), MOSS, { cx: 65, cy: 72 + lift, r: 8 });
    B.part(furry(tx, ty, 5.8, 5.2, 0, Math.PI * 2, 8, 1.6), MOSS, { cx: tx, cy: ty, r: 6 });
    B.part(leaf(tx + 1.5, ty - 2.5, -0.65, 8.5, 2.8), LEAF, { cx: tx + 5, cy: ty - 5, r: 4.5 });
    B.part(leaf(tx + 2.5, ty, -0.05, 8.5, 2.8), LEAF, { cx: tx + 6, cy: ty, r: 4.5 });
    B.part(leaf(tx + 1.5, ty + 2.5, 0.55, 8, 2.6), LEAF, { cx: tx + 5, cy: ty + 4.5, r: 4 });
    flower(B, tx + 1, ty - 2.5, 2.4 + bow * 0.4 + vitalBloom * 0.55, t * 0.3);
    flower(B, tx - 2.5, ty + 2.5, 2 + vitalBloom * 0.45, -t * 0.3);
    flower(B, tx + 3.5, ty + 0.8, 1.8 + vitalBloom * 0.4, t * 0.5);
  } else {
    const [tx, ty] = [67 + sway + g * 1.4, 72 - rise + lift];
    B.part(furry(tx, ty, 6 + g * 0.9, 5.5 + g * 0.8, 0, Math.PI * 2, 8, 1.6), MOSS, { cx: tx, cy: ty, r: 6 });
    flower(B, tx + 1, ty - 2, 2.2 + g * 0.5, t * 0.3);
  }

  const by = 71 - rise + lift + breath * 0.3;
  for (const d of [-1, 1]) B.part(ellipse(48 + d * 11, 80 + lift, 7, 6.5), MOSS, { cx: 48 + d * 11, cy: 79 + lift, r: 7 });
  B.part(ellipse(48, by, 14 + g * 0.5 + breath * 0.2, 13.5 + rise * 0.6 - p.land), MOSS, { cx: 48, cy: by, r: 15, lightX: -0.3 });
  B.part(furry(48, by + 1, 7.5 + breath * 0.25, 9.5 + rise * 0.6 + breath * 0.35, 0.6, Math.PI - 0.6, 3, 2), SAP, { cx: 48, cy: by - 2, r: 10, lightX: 0, noInnerLine: true });
  B.part(leaf(48, by - 3, Math.PI / 2, 9 + g * 1.2, 3.5), LEAF, { cx: 48, cy: by + 1, r: 5 });
  if (g === 2) {
    const gScale = 1 + bow * 0.22 + vitalBloom * 0.3;
    B.part(poly([[48, by - 2.5 - 3.5 * gScale], [48 + 3 * gScale, by - 2.5], [48, by - 2.5 + 3.5 * gScale], [48 - 3 * gScale, by - 2.5]]), bow > 0.3 || vitalBloom > 0.3 ? ['#ffe880', '#ffffff'] : GOLD_BLOOM, {
      cx: 48,
      cy: by - 2.5,
      r: 3.5,
      lightX: 0,
      lightY: 0,
      noInnerLine: true,
    });
    for (const [x, y] of [[36, 65], [34, 70], [60, 65], [62, 70]]) B.dot(x, y + lift - 3, GOLD_BLOOM[2], 1.5, 1.2);
  }
  if (g < 2) for (const [x, y] of [[37, 66], [35, 71], [39, 76], [59, 66], [61, 71], [57, 76]]) B.dot(x, y + lift - g * 2, MOSS[5], 2, 1);

  // Patas finas con pezuñas (paso tímido, paso alterno o rascar el suelo en enfado).
  for (const lx of [43, 53]) {
    const d = lx < 48 ? -1 : 1;
    const altL = d < 0 ? Math.max(0, altHoof) : Math.max(0, -altHoof);
    const stepL = (d < 0 ? -(shyStep * 3.8 + pawScrape * 3.5) : -(breezeWave * 2.5)) - altL * 3.2;
    const ly = lift * 0.9 + p.foot(d) + stepL;
    B.part(tube(lx, by + 1, lx, by + 8, lx, 84 + ly, 3.2, 2.6), MOSS, { cx: lx, cy: by + 4, r: 7, noInnerLine: true });
    if (g === 2) {
      B.part(tube(lx, 75 + ly, lx, 80 + ly, lx, 83.5 + ly, 3, 2.8), BARK, { cx: lx, cy: 79 + ly, r: 4 });
      B.line([[lx - 2.5, 77 + ly], [lx + 2.5, 79 + ly], [lx - 2.5, 81 + ly]], LEAF[3]);
    }
    B.part(ellipse(lx, 85 + ly, 2.9, 1.9), HOOF, { cx: lx, cy: 84.5 + ly, r: 3 });
  }

  const hx = 48;
  const hy = 45 - rise * 1.15 + lift + breath * 0.5;
  const headRot =
    p.headRot +
    listenTilt * 0.19 +
    sunBloom * -0.09 +
    antlerShake * 0.18 +
    forestWatch * 0.11 +
    bow * 0.11 +
    vineDance * -0.07 +
    leafRustle * 0.07 +
    antlerBloom * -0.08 +
    vitalGather * 0.09 -
    vitalBloom * 0.08 +
    p.angryEnv * 0.06;
  const headDy =
    sunBloom * -2.6 +
    groundSniff * 4.5 +
    sniffBob * 1.1 +
    antlerDip * 2.4 +
    forestWatch * -0.9 +
    antlerBloom * -1.4 +
    vitalGather * 4.2 -
    vitalBloom * 2.4 +
    bow * 4.2 +
    altHoof * 0.8 +
    p.angryEnv * 3.2;
  const H = xformPen(B, hx, hy + 11, { rot: headRot, dy: headDy });

  // Cuernas de rama: majestuosas y muy ramificadas en adulto, con hojas, zarcillos con inercia y flores.
  if (g)
    for (const d of [-1, 1]) {
      const X = (x: number) => hx + d * x;
      const tips: Pt[] = [];
      if (g === 1) {
        H.part(tube(X(5), hy - 12, X(7), hy - 18, X(10), hy - 25, 1.9, 1.2), BARK, { cx: X(7), cy: hy - 18, r: 5 });
        tips.push([X(10), hy - 25]);
      } else {
        H.part(
          all(
            tube(X(5), hy - 11, X(13), hy - 19, X(24), hy - 27, 2.6, 1.2),
            tube(X(10), hy - 17, X(18), hy - 15, X(27), hy - 17, 1.6, 0.9),
            tube(X(14), hy - 21, X(13), hy - 27, X(13), hy - 32, 1.6, 0.9),
            tube(X(19), hy - 24, X(21), hy - 29, X(23), hy - 32, 1.3, 0.8),
            tube(X(9), hy - 15, X(6), hy - 22, X(5), hy - 27, 1.4, 0.8),
          ),
          BARK,
          { cx: X(14), cy: hy - 23, r: 12 },
        );
        tips.push([X(24), hy - 27], [X(27), hy - 17], [X(13), hy - 32], [X(23), hy - 32], [X(5), hy - 27]);
        const sw = sway * 1.4 + bow * 1.8 * d;
        H.line([[X(21), hy - 20], [X(22) + sw * 0.4, hy - 13], [X(21) + sw, hy - 7]], LEAF[2]);
        H.part(leaf(X(21) + sw, hy - 7, Math.PI / 2 + sw * 0.05, 4.5, 1.8), LEAF, { cx: X(21), cy: hy - 5, r: 3 });
      }
      tips.forEach(([x, y], i) => H.part(leaf(x, y, -Math.PI / 2 + d * (0.55 + i * 0.22) + sway * 0.04, 6 + g, 2.7), LEAF, { cx: x, cy: y - 3, r: 4 }));
      if (g === 2) {
        flower(H, ...tips[0], 2.1 + bow * 0.35 + vitalBloom * 0.55, t * 0.4 * d);
        flower(H, ...tips[1], 1.7 + bow * 0.3 + vitalBloom * 0.45, -t * 0.4 * d);
        flower(H, ...tips[2], 1.8 + bow * 0.3 + vitalBloom * 0.45, t * 0.35 * d);
      } else if (p.isHappy || antlerBloom > 0.2) {
        flower(H, ...tips[0], 1.6 + antlerBloom * 0.5, (p.isHappy ? t * 0.4 : act.u * 2.5) * d);
      }
    }
  // Orejas de hoja/helecho independientes con pin-back en enfado/fastidio y escucha asimétrica en cría.
  const earPin = p.angryEnv * 0.38 + p.annoyedEnv * 0.2;
  for (const d of [-1, 1]) {
    const tw = d < 0 ? p.twitchL * 0.16 : p.twitchR * 0.16;
    const listenEar = d < 0 ? listenTilt * 0.25 : -listenTilt * 0.18;
    const rustleEar = leafRustle * 0.15 * d + vineDance * 0.12;
    const ang = d < 0 ? Math.PI + 0.55 - tw - earPin + listenEar + rustleEar : -0.55 + tw + earPin + listenEar + rustleEar;
    const [ex, ey] = [hx + d * 13, hy - 8];
    const len = 22 + g * 3;
    H.part(leaf(ex, ey, ang, len, 6.5 + (g === 2 ? 0.8 : 0)), LEAF, { cx: ex + d * 9, cy: ey - 6, r: 10, lightX: d < 0 ? -0.4 : 0 });
    if (g === 2) H.part(leaf(ex + d * 1, ey - 1, ang + d * 0.14, len * 0.65, 4), LEAF.slice(1), { cx: ex + d * 7, cy: ey - 5, r: 7, noInnerLine: true });
    H.line([[ex + d * 2, ey - 1], [ex + Math.cos(ang) * (len - 3), ey + Math.sin(ang) * (len - 3)]], LEAF[1]);
  }
  // Collar de hojas (transición suave entre cuello y cabeza) + ola de brisa en Silvano.
  const C = xformPen(B, hx, hy + 11, { rot: headRot * 0.35, dy: headDy * 0.45 });
  if (g === 2) {
    for (let i = 0; i < 11; i++) {
      const u = i - 5;
      const waveAng = (breezeWave + vitalBloom * 0.8) * Math.sin(act.u * 8 - i * 0.6) * 0.18;
      const ang = Math.PI / 2 + u * 0.28 + waveAng;
      C.part(leaf(hx + u * 3.8, hy + 11, ang, 15, 4.4), LEAF.slice(0, 4), { cx: hx + u * 4.5, cy: hy + 17, r: 7 });
    }
  }
  const nl = [5, 7, 9][g];
  for (let i = 0; i < nl; i++) {
    const u = i - (nl - 1) / 2;
    const bristle = p.angryEnv * Math.sign(u || 1) * 0.14;
    const shakeLeaf = antlerShake * 0.12 + leafRustle * 0.16 + (breezeWave + vitalBloom * 0.7) * Math.sin(act.u * 8 - i * 0.7) * 0.15;
    const ang = Math.PI / 2 + u * (g === 2 ? 0.34 : 0.42) + bristle + shakeLeaf;
    const len = 7 + g * 2.5;
    C.part(leaf(hx + u * (g === 2 ? 4.2 : 6), hy + 11, ang, len, 3 + g * 0.5), LEAF, { cx: hx + u * 5, cy: hy + 14, r: 4 + g });
  }
  if (g === 2) {
    for (const d of [-1, 1]) flower(C, hx + d * 11, hy + 13, 2 + bow * 0.35 + vitalBloom * 0.5, t * 0.35 * d);
  }
  H.part(ellipse(hx, hy, 17.5 - g * 0.7, 14.5), MOSS, { cx: hx, cy: hy, r: 20, lightX: -0.2, lightY: -0.55 });
  H.part(ellipse(hx, hy + 7.5 + g * 0.5, 9.5, 6 + g * 0.4), SAP, { cx: hx, cy: hy + 6, r: 10, lightX: 0, lightY: -0.8, noInnerLine: true });
  H.dot(hx - 4, hy - 9, MOSS[5], 2, 1);
  H.dot(hx + 3, hy - 10, MOSS[5], 2, 1);
  if (g === 2) {
    H.part(poly([[hx, hy - 11.5], [hx + 2.4, hy - 7.5], [hx, hy - 4], [hx - 2.4, hy - 7.5]]), bow > 0.3 || vitalBloom > 0.3 ? ['#ffe880', '#ffffff'] : GOLD_BLOOM, {
      cx: hx,
      cy: hy - 8,
      r: 4,
      lightX: 0,
      lightY: 0,
      noInnerLine: true,
    });
    for (const d of [-1, 1]) H.line([[hx + d * 4, hy - 8], [hx + d * 10, hy - 6]], LEAF[4]);
  }
  // Brote en la cabeza de la cría: al tocarlo o al florecer al sol abre una flor rosada.
  if (!g) {
    const [sx, sy] = [hx + 2 + sway * 1.1, hy - 24];
    H.part(tube(hx, hy - 13, hx - 1, hy - 19, sx, sy, 1.3, 1), LEAF, { cx: hx, cy: hy - 18, r: 4, noInnerLine: true });
    H.part(leaf(sx, sy, -2.5 + sway * 0.05, 8, 3.2), LEAF, { cx: sx - 4, cy: sy - 3, r: 5 });
    H.part(leaf(sx, sy, -0.6 + sway * 0.05, 8, 3.2), LEAF, { cx: sx + 4, cy: sy - 3, r: 5 });
    if (p.isHappy || sunBloom > 0.2 || pronkHop > 0.45) {
      const fSize = p.isHappy ? 1.8 + Math.min(1, p.pk * 3) * 0.6 : 1.4 + Math.max(sunBloom, pronkHop * 0.8) * 1.1;
      flower(H, sx, sy - 2, fSize, p.isHappy ? p.pk * 2 : act.u * 3);
    }
  }

  drawEyes(H, p, [hx - 8, hx + 8], hy - 1, IRIS_P, {
    fierce: [0, 0.35, 0.72][g],
    brow: MOSS[0],
    peaceful: bow > 0.25 || sunBloom > 0.35 || antlerBloom > 0.3 || vitalBloom > 0.25,
    wide: listenTilt * 0.6 + pronkHop * 0.45 + forestWatch * 0.35,
  });
  H.part(ellipse(hx, hy + 5 + g * 0.5, 2.2, 1.5), HOOF, { cx: hx, cy: hy + 4.5, r: 2.2 });
  if (p.isAngry) {
    H.line([[hx - 3, hy + 8.5 + g * 0.5], [hx, hy + 7.5 + g * 0.5], [hx + 3, hy + 8.5 + g * 0.5]], '#3a2a1a');
  } else {
    H.line([[hx - 2.5, hy + 8 + g * 0.5], [hx, hy + 9 + g * 0.5], [hx + 2.5, hy + 8 + g * 0.5]], '#3a2a1a');
  }
  if (g < 2) {
    H.dot(hx - 14, hy + 4, CHEEK, 3, 1.2);
    H.dot(hx + 11, hy + 4, CHEEK, 3, 1.2);
  }

  // Polen dorado, lluvia de hojas y polvo de pezuña.
  if (!s.still && (sunBloom > 0.3 || antlerBloom > 0.35)) {
    sparkPop(pc, hx, hy - 22, (act.u - 0.35) / 0.65, '#ffe060', '#fff8c8', 4, 12);
  }
  if (!s.still && (antlerDip > 0.3 || leafRustle !== 0)) {
    for (let i = 0; i < 4; i++) {
      const u = (act.u * 1.4 + i * 0.25) % 1;
      const lx = 48 + (i % 2 ? -1 : 1) * (14 + i * 4) + Math.sin(u * 8 + i) * 3;
      const ly = 24 + u * 52;
      pc.part(leaf(lx, ly, u * 6 + i, 4.5, 1.8), LEAF, { cx: lx, cy: ly, r: 3 });
    }
  }
  if (!s.still && (bow > 0.35 || vitalBloom > 0.25)) {
    const col = a > 0 && vitalBloom > 0.25 ? auraRamp('plant', a)[4] : '#ffe060';
    for (let i = 0; i < (vitalBloom > 0.25 ? 8 : 5); i++) {
      const u = (act.u * 1.3 + i * (vitalBloom > 0.25 ? 0.125 : 0.2)) % 1;
      pc.dot(48 + Math.sin(i * 2.5 + t) * (20 + vitalBloom * 6), 64 - u * 48, u > 0.65 && vitalBloom > 0.25 ? '#ffffff' : col, 1.5, 1.5);
    }
  }
  if (!s.still && p.isAngry) {
    dustPuffs(pc, 42, 86, (p.pk % 0.6) / 0.6, 12);
    sparkPop(pc, 48, 52, (p.pk % 0.75) / 0.75, LEAF[3], '#ffd0e4', 5, 18);
  }

  // Hojas que caen de vez en cuando.
  for (let i = 0; i <= g && !s.still; i++) {
    const u = (t * 0.2 + i * 0.37) % 1;
    if (u > 0.8) continue;
    const [lx, ly] = [(i % 2 ? 20 : 74) + Math.sin(u * 9 + i) * 5, 18 + u * 80];
    pc.part(leaf(lx, ly, u * 8, 5, 2), LEAF, { cx: lx, cy: ly, r: 3 });
  }
  hearts(pc, p, hx, hy - g * 5);
  moodEffects(pc, p, hx, hy - g * 5);
};

// ─── Viento: planeador de las nubes. Las velas crecen hasta ser alas de plumas; melena de nube y dos colas. ───

const MIST: Ramp = ['#6a7a90', '#9aaabe', '#c4d2e2', '#e4eef8', '#ffffff'];
const SAIL: Ramp = ['#3c6a8a', '#5e94b8', '#8cc0dc', '#c2e6f2'];
const CLOUD: Ramp = ['#8a9ab0', '#b8c6d6', '#dde7f0', '#f6fbff'];
const ANGEL: Ramp = ['#8aa0bc', '#bacce0', '#dce8f6', '#f2f8ff', '#ffffff'];
const ZEPHYR: Ramp = ['#2878a8', '#4ab4e0', '#8ce4ff', '#dcffff'];
const SWIRL = '#5e8aa4';
const IRIS_A: Ramp = ['#0a2a4a', '#1a5a8a', '#3aa0d0', '#a0e8ff'];

/** Aura de viento: tres brazos de remolino que giran detrás y se expanden en vórtice con Vendaval. */
function windAura(pc: PixelCanvas, t: number, a: number, bloom = 0, gather = 0, actU = 0) {
  const ramp = auraRamp('wind', a);
  const spin = actU > 0.22 ? smoothstep((actU - 0.22) / 0.78) * ((Math.PI * 2) / 3) : 0;
  pc.part(
    (c) => {
      for (let j = 0; j < 3; j++)
        for (let i = 0; i <= 30; i++) {
          const u = i / 30;
          const r = 12 + u * (36 + a * 2 + bloom * 7 - gather * 6);
          const th = (j * Math.PI * 2) / 3 + t * 0.9 + spin + u * (2.4 + bloom * 0.3);
          const [x, y, rad] = [48 + Math.cos(th) * r, 50 + Math.sin(th) * r * 0.9, (5.5 + bloom * 1.6) * (1 - u) + 0.8];
          c.moveTo(x + rad, y);
          c.arc(x, y, rad, 0, Math.PI * 2);
        }
    },
    ramp,
    AURA_OPTS(42 + bloom * 6),
  );
  if (bloom > 0.2) {
    pc.part(
      (c) => {
        for (let j = 0; j < 3; j++)
          for (let i = 0; i <= 20; i++) {
            const u = i / 20;
            const r = 10 + u * (26 + a * 2 + bloom * 6);
            const th = (j * Math.PI * 2) / 3 + t * 0.9 + spin + u * (2.4 + bloom * 0.3);
            const [x, y, rad] = [48 + Math.cos(th) * r, 50 + Math.sin(th) * r * 0.9, 3.2 * bloom * (1 - u) + 0.5];
            c.moveTo(x + rad, y);
            c.arc(x, y, rad, 0, Math.PI * 2);
          }
      },
      ramp.slice(3),
      { ...AURA_OPTS(32), lightX: 0, lightY: 0 },
    );
  }
}

/** Pluma suave de ángel con curva elegante, ancha hacia el tramo final y punta redondeada. */
const angelFeather = (x: number, y: number, ang: number, len: number, w: number, curve = 0): Path => (c) => {
  const [dx, dy] = [Math.cos(ang), Math.sin(ang)];
  const [nx, ny] = [-dy, dx];
  const mx = x + dx * len * 0.56 + nx * curve;
  const my = y + dy * len * 0.56 + ny * curve;
  const ex = x + dx * (len - w * 0.52) + nx * curve * 0.65;
  const ey = y + dy * (len - w * 0.52) + ny * curve * 0.65;
  const tipX = x + dx * len + nx * curve * 0.65;
  const tipY = y + dy * len + ny * curve * 0.65;
  c.moveTo(x, y);
  c.quadraticCurveTo(mx - nx * w * 0.72, my - ny * w * 0.72, ex - nx * w * 0.58, ey - ny * w * 0.58);
  c.quadraticCurveTo(tipX, tipY, ex + nx * w * 0.58, ey + ny * w * 0.58);
  c.quadraticCurveTo(mx + nx * w * 0.86, my + ny * w * 0.86, x, y);
  c.closePath();
};

/** Alas de ángel emplumadas del espíritu del viento (crecen en arco y capas hasta la forma final). */
function windWing(P: Pen, d: number, sx: number, sy: number, flap: number, g: number) {
  if (g === 0) {
    for (let i = 0; i < 4; i++) {
      const u = i / 3;
      const ang = (d < 0 ? Math.PI : 0) + d * (-0.55 + u * 0.95) - d * flap * 0.06;
      const len = 14 - i * 1.8;
      P.part(leaf(sx, sy - 2 + i * 1.5, ang, len, 3.2), i % 2 ? ANGEL.slice(0, 4) : ANGEL, {
        cx: sx + d * 6,
        cy: sy - 2 + i * 2,
        r: 7,
        lightX: d < 0 ? -0.35 : 0.15,
      });
    }
    return;
  }
  if (g === 1) {
    for (let i = 0; i < 6; i++) {
      const u = i / 5;
      const bx = sx + d * (u < 0.4 ? u * 16 : 6.4);
      const by = sy - 4 - u * 4 - flap * (1 - u * 0.5) * 0.6;
      const ang = (d < 0 ? Math.PI : 0) + d * (-0.7 + u * 1.15) - d * flap * 0.07;
      const len = 21 - i * 2.1;
      P.part(leaf(bx, by, ang, len, 3.6), i % 2 ? ANGEL : SAIL.slice(1), {
        cx: bx + d * 8,
        cy: by,
        r: 9,
        lightX: d < 0 ? -0.35 : 0.15,
      });
    }
    P.part(tube(sx, sy - 2, sx + d * 8, sy - 8 - flap * 0.5, sx + d * 15, sy - 7 - flap * 0.7, 2.2, 1.3), CLOUD, {
      cx: sx + d * 7,
      cy: sy - 6,
      r: 7,
    });
    return;
  }

  // Forma final (Vendaval): alas de ángel amplias, anchas en la zona exterior y con puntas redondeadas.
  const arch = (u: number): Pt => {
    const x0 = sx;
    const y0 = sy - 3;
    const cx = sx + d * 13;
    const cy = sy - 20 - flap * 0.9;
    const x1 = sx + d * 22;
    const y1 = sy - 11 - flap * 1.1;
    return [(1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * cx + u * u * x1, (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * cy + u * u * y1];
  };
  // 9 plumas primarias anchas hacia el extremo y redondeadas.
  for (let i = 8; i >= 0; i--) {
    const u = 1 - i / 8;
    const [bx, by] = arch(u);
    const ang = (d < 0 ? Math.PI : 0) + d * (0.06 + (1 - u) * 1.12) - d * flap * 0.05;
    const len = 22.5 - (1 - u) * 4.8;
    const ramp = i === 0 || i === 3 || i === 6 ? ANGEL.slice(0, 4) : ANGEL;
    const curve = d * (1.5 - (1 - u) * 0.5);
    P.part(angelFeather(bx, by, ang, len, 5.6 + u * 0.6, curve), ramp, {
      cx: bx + Math.cos(ang) * len * 0.45,
      cy: by + Math.sin(ang) * len * 0.45,
      r: len * 0.65,
      lightX: d < 0 ? -0.35 : 0.15,
    });
    if (i < 3) {
      P.dot(bx + Math.cos(ang) * (len - 2.4), by + Math.sin(ang) * (len - 2.4), ZEPHYR[2], 1.5, 1.5);
    }
  }
  // 6 coberteras anchas y redondeadas por encima del arco.
  for (let i = 5; i >= 0; i--) {
    const u = 0.92 - (i / 5) * 0.85;
    const [bx, by] = arch(u);
    const ang = (d < 0 ? Math.PI : 0) + d * (0.04 + (1 - u) * 0.92) - d * flap * 0.04;
    const len = 14 - (1 - u) * 3;
    P.part(angelFeather(bx, by, ang, len, 4.6, d * 0.8), CLOUD, {
      cx: bx + Math.cos(ang) * len * 0.4,
      cy: by + Math.sin(ang) * len * 0.4,
      r: 7.5,
      lightX: d < 0 ? -0.3 : 0.1,
    });
  }
  // Borde anterior arqueado del ala.
  const [ax, ay] = arch(0.5);
  const [tx, ty] = arch(1);
  P.part(tube(sx, sy - 3, ax, ay - 2, tx, ty, 3, 1.8), ANGEL, { cx: ax, cy: ay, r: 12 });
  // Alita inferior de serafín, más ancha y redondeada.
  for (let i = 0; i < 4; i++) {
    const u = i / 3;
    const ang = (d < 0 ? Math.PI : 0) + d * (0.68 + u * 0.5) - d * flap * 0.03;
    P.part(angelFeather(sx - d * 1, sy + 5 + i * 1.2, ang, 11.5 - i * 1.1, 3.5, d * 0.6), i % 2 ? ZEPHYR.slice(1) : ANGEL, {
      cx: sx + d * 4,
      cy: sy + 8 + i * 1.5,
      r: 6.5,
      lightX: d < 0 ? -0.3 : 0.1,
    });
  }
}

const wind: Beast = (g) => (pc, t, s) => {
  const scale = [1, 1.06, 1.14][g];
  const P = penOf(pc, scale);
  const a = g === 2 ? auraLevel(s) : 0;
  const p = beastPose(t, s, {
    seed: 16 + g,
    breathRate: [2.3, 2.0, 1.55][g],
    dur: [2.5, 2.45, 2.75][g],
    allowAuraAction: g === 2 && a > 0,
  });
  const { act, breath } = p;
  const vortexGather = g === 2 && a > 0 && act.kind === 'a5' && act.u < 0.28 ? bell(act.u / 0.28, 0.35, 0.3) : 0;
  const vortexBloom = g === 2 && a > 0 && act.kind === 'a5' && act.u >= 0.22 ? bell((act.u - 0.22) / 0.78, 0.18, 0.32) : 0;
  if (a) {
    auraFx(pc, t, a, 'wind', auraRamp('wind', a), s.still, vortexBloom);
    windAura(pc, t, a, vortexBloom, vortexGather, act.kind === 'a5' ? act.u : 0);
  }

  // 4 acciones idle propias de Viento:
  // g=0 (Cría): a1 = bamboleo en 8 + nube; a2 = aleteo mariposa; a3 = siesta en la nube; a4 = pataleo celeste.
  // g=1 (Brisín): a1 = corriente térmica; a2 = ladeo planeador; a3 = espiral de brisa; a4 = vuelo rasante sobre nube.
  // g=2 (Vendaval): a1 = despliegue serafín; a2 = brisa en bufanda; a3 = deriva majestuosa; a4 = resonancia céfiro.
  const figure8 = g === 0 && act.kind === 'a1' ? act.env : 0;
  const earFlutter = g === 0 && act.kind === 'a2' ? Math.sin(act.u * Math.PI * 4) * act.env : 0;
  const cloudNap = g === 0 && act.kind === 'a3' ? bell(act.u, 0.28, 0.34) : 0;
  const skyKick = g === 0 && act.kind === 'a4' ? bell(act.u, 0.25, 0.3) : 0;

  const thermalDip = g === 1 && act.kind === 'a1' && act.u < 0.25 ? bell(act.u / 0.25, 0.35, 0.3) : 0;
  const thermalUp = g === 1 && act.kind === 'a1' && act.u >= 0.2 ? bell((act.u - 0.2) / 0.8, 0.18, 0.35) : 0;
  const glideBank = g === 1 && act.kind === 'a2' ? Math.sin(act.u * Math.PI * 2) * act.env : 0;
  const breezeSpin = g === 1 && act.kind === 'a3' ? act.env : 0;
  const cloudSkim = g === 1 && act.kind === 'a4' ? bell(act.u, 0.25, 0.32) : 0;

  const seraphGather = g === 2 && act.kind === 'a1' && act.u < 0.25 ? bell(act.u / 0.25, 0.35, 0.3) : 0;
  const seraphRise = g === 2 && act.kind === 'a1' && act.u >= 0.22 ? bell((act.u - 0.22) / 0.78, 0.22, 0.32) : 0;
  const breezeHair = g === 2 && act.kind === 'a2' ? act.env : 0;
  const seraphDrift = g === 2 && act.kind === 'a3' ? Math.sin(act.u * Math.PI * 2) * act.env : 0;
  const haloRes = g === 2 && act.kind === 'a4' ? bell(act.u, 0.28, 0.32) : 0;

  // Flota sobre la nube (cuerpo ligeramente desfasado respecto a la nube para sensación de ingravidez).
  const bob =
    (Math.sin(t * 1.6) - 1) * 1.5 +
    p.lift -
    g * 1.6 -
    figure8 * Math.sin(act.u * Math.PI) * 3.5 +
    cloudNap * 3.4 -
    skyKick * 3.6 +
    thermalDip * 2.2 -
    thermalUp * 5.8 +
    cloudSkim * 3.0 +
    seraphGather * 1.6 -
    seraphRise * 5.2 +
    vortexGather * 2.0 -
    vortexBloom * 6.0 -
    haloRes * 2.1;
  const cloudSquash =
    (g === 0 && act.kind === 'a1' && act.u > 0.72 ? bell((act.u - 0.72) / 0.28, 0.2, 0.4) : 0) +
    cloudNap * 0.55 +
    cloudSkim * 0.45;
  const cb = (Math.sin(t * 1.6 - 0.5) - 1) * 0.65 + p.lift * 0.35 + cloudSquash * 1.6 + (p.isAngry ? Math.sin(p.pk * 38) * 0.8 * p.angryEnv : 0);

  const sway =
    p.sway +
    skyKick * Math.sin(act.u * 12) * 1.8 +
    thermalUp * Math.sin(act.u * 10) * 1.4 +
    breezeSpin * Math.sin(act.u * 14) * 2.0 +
    seraphRise * Math.sin(t * 4) * 1.2 +
    seraphDrift * 1.8 +
    (p.isAngry ? Math.sin(p.pk * 26) * 2.1 * p.angryEnv : 0);

  // Brisas ambientales lentas y constantes (nunca ráfagas rápidas).
  const gustSpeed = 16;
  const gustYs = [30, 58, 16, 72, 42, 24];
  for (let i = 0; i < (s.still ? 0 : 2 + g); i++) {
    const x0 = ((t * gustSpeed + i * 47) % 110) - 15;
    const y0 = gustYs[i % gustYs.length];
    const pts: Pt[] = [];
    for (let k = 0; k <= 6; k++) pts.push([x0 + k * 2, y0 + Math.sin(k * 0.9 + t * 3) * 1.2]);
    pc.line(pts, SAIL[3]);
  }

  // Pedestal de nube (se queda anclado al suelo, con rebote elástico y anillo de viento).
  const cs = 1 + g * 0.16 + cloudSquash * 0.08 + (seraphRise + vortexBloom) * 0.06;
  P.part(
    (c) => {
      for (const [x, y, r] of [[36, 81, 6], [46, 79, 8], [57, 80, 7], [64, 82, 4.5], [48, 83, 6]]) {
        const [X, Y, R] = [48 + (x - 48) * cs, 84 - (84 - y) * cs + cb, r * cs];
        c.moveTo(X + R, Y);
        c.arc(X + Math.sin(t + x) * 0.6 + p.shake * 0.4, Y, R, 0, Math.PI * 2);
      }
    },
    CLOUD,
    { cx: 48, cy: 78 + cb, r: 15 * cs },
  );
  if (g === 2) {
    const ring: Pt[] = [];
    const rw = 20 + seraphRise * 4.5 + vortexBloom * 5.2 + haloRes * 3.5 + p.angryEnv * 3;
    for (let k = 0; k <= 14; k++) {
      const th = -0.3 + (k / 14) * 3.7;
      ring.push([48 + Math.cos(th) * rw, 81 + cb + Math.sin(th) * (3.6 + (seraphRise + vortexBloom) * 0.8)]);
    }
    P.line(ring, seraphRise > 0.3 || vortexBloom > 0.25 || haloRes > 0.35 ? '#ffffff' : ZEPHYR[2]);
  }

  const bodyDx =
    (figure8 > 0 ? Math.sin(act.u * Math.PI * 2) * 3.2 * figure8 : 0) +
    glideBank * 2.5 +
    seraphDrift * 4.2 +
    p.annoyedEnv * -2.8 +
    p.shake * 0.55;
  const bodyRot =
    p.shake * 0.025 +
    (figure8 > 0 ? Math.sin(act.u * Math.PI * 2) * 0.08 * figure8 : 0) +
    glideBank * 0.11 +
    seraphDrift * 0.075 +
    cloudNap * 0.05;
  const B = xformPen(P, 48, 72, { rot: bodyRot, dx: bodyDx, sx: 1 + p.stomp * 0.04 + cloudNap * 0.03, sy: 1 - p.stomp * 0.03 - cloudNap * 0.025 });

  // Colas de cinta celestial (1 de cría, 2 de joven y de adulto).
  for (const d of g ? [1, -1] : [1]) {
    const ph = d < 0 ? 1.7 : 0;
    const spread = thermalUp * 4.5 + seraphRise * 4 + vortexBloom * 5.2 + haloRes * 3.2 + breezeSpin * 2.5;
    const w1 = Math.sin(t * 2.1 + ph) * 4 + sway * 2 + spread;
    const w2 = Math.sin(t * 2.1 + 1.2 + ph) * 5 + spread * 0.6;
    const X = (x: number) => 48 + d * (x - 48);
    const up = g * 4.5 + thermalUp * 3;
    B.part(tube(X(54), 72 + bob, X(75 + g * 2), 75 + bob, X(73 + w1), 56 + bob - up, 3.6, 2.5), g === 2 ? ANGEL : MIST, {
      cx: X(69),
      cy: 68,
      r: 10,
    });
    B.part(tube(X(73 + w1), 56 + bob - up, X(75 + w1), 42 + bob - up, X(65 + w2), 34 + bob - up * 1.5, 2.5, 1.2), g === 2 ? ZEPHYR.slice(1) : MIST, {
      cx: X(71),
      cy: 46,
      r: 9,
    });
    const curl: Pt[] = [];
    for (let k = 0; k <= 10; k++) {
      const an = k * 0.55;
      const r = 3.5 - k * 0.28;
      curl.push([X(65 + w2) + d * Math.cos(an + Math.PI) * r, 31 + bob - up * 1.5 + Math.sin(an + Math.PI) * r]);
    }
    B.line(curl, g === 2 ? ZEPHYR[2] : SWIRL);
  }

  const by = 66.5 - g * 1.2 + bob + breath * 0.3;
  const flap =
    Math.sin(t * 2.2) * 2.0 +
    (p.isHappy ? Math.sin(p.pk * 26) * 3.5 : 0) +
    skyKick * Math.sin(act.u * 20) * 3.2 +
    breezeSpin * Math.sin(act.u * 16) * 2.8 +
    p.wing * 5 -
    p.annoyedEnv * 1.8 +
    p.angryEnv * 3.6 -
    cloudNap * 1.8 -
    cloudSkim * 2.1 -
    thermalDip * 2.2 +
    thermalUp * 4.8 -
    seraphGather * 2.5 +
    seraphRise * 5.2 -
    vortexGather * 3.0 +
    vortexBloom * 6.2 +
    haloRes * 2.8;

  // Alas emplumadas detrás de los hombros.
  for (const d of [-1, 1]) windWing(B, d, 48 + d * (9 + g * 0.6), by - 2, flap, g);

  // Cuerpo estilizado de criatura del cielo, patitas flotantes y cuello/bufanda de nube.
  for (const d of [-1, 1]) {
    const kick = (figure8 > 0 ? Math.sin(act.u * 18 + d * Math.PI) * 1.5 * figure8 : 0) + skyKick * Math.sin(act.u * 22 + d * Math.PI) * 2.2;
    const fy = by + 11.5 + g * 0.8 + p.foot(d) * 0.6 + kick;
    B.part(ellipse(48 + d * 5.5, fy, 2.7, 2.4), MIST, { cx: 48 + d * 5.5, cy: fy, r: 3 });
  }
  B.part(
    g === 2
      ? poly([
          [48 - 11.5, by - 9],
          [48, by - 12],
          [48 + 11.5, by - 9],
          [48 + 12.5, by + 2],
          [48 + 7.5, by + 11],
          [48, by + 13],
          [48 - 7.5, by + 11],
          [48 - 12.5, by + 2],
        ])
      : ellipse(48, by, 10.5 + g * 0.8, 11.5 + g),
    MIST,
    { cx: 48, cy: by, r: 12, lightX: -0.3 },
  );
  B.part(ellipse(48, by + 2, 6.5 + breath * 0.2, 8 + g * 0.8 + breath * 0.25), CLOUD, { cx: 48, cy: by, r: 7, lightX: 0, noInnerLine: true });
  if (g >= 1) {
    B.part(poly([[48, by - 4], [50.5, by - 0.5], [48, by + 3], [45.5, by - 0.5]]), seraphRise > 0.3 || vortexBloom > 0.25 || haloRes > 0.35 ? ['#aef4ff', '#ffffff'] : ZEPHYR, {
      cx: 48,
      cy: by - 0.5,
      r: 3.5,
      lightX: 0,
      lightY: 0,
      noInnerLine: true,
    });
  }
  for (const d of [-1, 1]) {
    B.part(ellipse(48 + d * 8.5, by - 1 + Math.sin(t * 2.2) * 0.8 - flap * 0.2, 2.4, 3.6, d * (0.35 + flap * 0.04)), MIST, {
      cx: 48 + d * 8.5,
      cy: by - 1,
      r: 3.5,
    });
  }

  const hx = 48;
  const hy = 43.5 - g * 2.6 + bob + breath * 0.5;
  const headRot =
    p.headRot +
    (figure8 > 0 ? Math.sin(act.u * Math.PI * 2) * 0.1 * figure8 : 0) +
    cloudNap * 0.11 +
    glideBank * 0.09 +
    breezeSpin * Math.sin(act.u * Math.PI * 2) * 0.08 +
    seraphRise * -0.1 +
    vortexGather * 0.08 -
    vortexBloom * 0.1 +
    seraphDrift * -0.07 +
    breezeHair * 0.08 +
    p.angryEnv * 0.05;
  const H = xformPen(B, hx, hy + 10, { rot: headRot, dy: seraphRise * -1.2 + vortexGather * 1.8 - vortexBloom * 1.6 + cloudNap * 1.4 });

  // Orejas aladas de espíritu del viento (aleteo mariposa en cría, barridas en brisa en adulto).
  for (const d of [-1, 1]) {
    const tw =
      (d < 0 ? p.twitchL * 2.1 : p.twitchR * 1.9) +
      earFlutter * 3.2 +
      breezeHair * 2.5 +
      p.angryEnv * 2.4;
    const len = 16 + g * 4;
    if (g === 2) {
      H.part(
        poly([
          [hx + d * 7, hy - 10],
          [hx + d * (23 + tw * 0.35), hy - 22 + tw],
          [hx + d * 20, hy - 12],
          [hx + d * 24, hy - 9],
          [hx + d * 18, hy - 5],
          [hx + d * 13, hy - 2],
        ]),
        ANGEL,
        { cx: hx + d * 15, cy: hy - 12, r: 10, lightX: d < 0 ? -0.35 : 0.15 },
      );
      H.part(
        poly([
          [hx + d * 9, hy - 9],
          [hx + d * (20 + tw * 0.25), hy - 18 + tw],
          [hx + d * 14, hy - 5],
        ]),
        ZEPHYR.slice(0, 3),
        { cx: hx + d * 14, cy: hy - 11, r: 6, noInnerLine: true },
      );
      H.line([[hx + d * 19, hy - 20 + tw], [hx + d * 24, hy - 23 + tw], [hx + d * 26, hy - 19 + tw]], ZEPHYR[2]);
    } else {
      const ang = d < 0 ? -Math.PI + 0.65 - tw * 0.08 : -0.65 + tw * 0.08;
      const [ex, ey] = [hx + d * 9, hy - 9];
      H.part(leaf(ex, ey, ang, len, 5 + g * 0.8), MIST, { cx: ex + d * 7, cy: ey - 6, r: 8, lightX: d < 0 ? -0.35 : 0.1 });
      H.part(leaf(ex + d * 1, ey - 1, ang, len * 0.62, 2.8), SAIL.slice(1), { cx: ex + d * 6, cy: ey - 5, r: 5, noInnerLine: true });
      if (g === 1) {
        H.part(leaf(ex + d * 4, ey - 3, ang + d * 0.3, len * 0.55, 2.5), ANGEL, { cx: ex + d * 9, cy: ey - 4, r: 5 });
      }
      const tipX = ex + Math.cos(ang) * len;
      const tipY = ey + Math.sin(ang) * len;
      H.line([[tipX, tipY], [tipX + d * 3, tipY - 2], [tipX + d * 5, tipY]], SWIRL);
    }
  }

  // Cuello de nube: en adulto es una bufanda celestial vaporosa con ribete de céfiro.
  const C = xformPen(B, hx, hy + 10, { rot: headRot * 0.35 });
  if (g === 1) {
    C.part(furry(hx, hy + 11.5, 13.5, 5, 0.08, Math.PI - 0.08, 6, 2.6), CLOUD, { cx: hx, cy: hy + 10, r: 13, lightX: -0.2 });
  } else if (g === 2) {
    C.part(furry(hx, hy + 12, 17, 6.5, 0.05, Math.PI - 0.05, 8, 3.8), CLOUD, { cx: hx, cy: hy + 10, r: 17, lightX: -0.3 });
    for (const d of [-1, 1]) {
      const scarfSw = sway + breezeHair * 4.5 + (seraphRise + vortexBloom) * 3.5;
      C.part(tube(hx + d * 11, hy + 12, hx + d * 19, hy + 15, hx + d * (23 + scarfSw), hy + 20 - breezeHair * 2, 2.6, 1.1), ANGEL, {
        cx: hx + d * 17,
        cy: hy + 16,
        r: 7,
      });
      C.line([[hx + d * 13, hy + 13], [hx + d * (22 + scarfSw), hy + 19.5 - breezeHair * 2]], ZEPHYR[2]);
    }
  }

  // Cabeza esculpida con penachos laterales barridos por el viento.
  if (g === 2) {
    H.part(
      poly([
        [hx - 9, hy - 11],
        [hx, hy - 13],
        [hx + 9, hy - 11],
        [hx + 16, hy - 3],
        [hx + 21, hy + 1],
        [hx + 15.5, hy + 4.5],
        [hx + 19, hy + 8],
        [hx + 10.5, hy + 10.5],
        [hx, hy + 12],
        [hx - 10.5, hy + 10.5],
        [hx - 19, hy + 8],
        [hx - 15.5, hy + 4.5],
        [hx - 21, hy + 1],
        [hx - 16, hy - 3],
      ]),
      MIST,
      { cx: hx, cy: hy, r: 20, lightX: -0.2, lightY: -0.55 },
    );
  } else {
    H.part(furry(hx, hy, 16, 13.5, 0.25, Math.PI - 0.25, 6, 2.4 + g * 0.6), MIST, { cx: hx, cy: hy, r: 19, lightX: -0.2, lightY: -0.55 });
  }
  H.part(ellipse(hx, hy + 6.5, 9.5, 5), CLOUD, { cx: hx, cy: hy + 6, r: 9.5, lightX: 0, lightY: -0.8, noInnerLine: true });

  // Emblema y espiral de viento en la frente.
  if (g === 2) {
    H.part(poly([[hx, hy - 11.5], [hx + 2.4, hy - 7.5], [hx, hy - 4], [hx - 2.4, hy - 7.5]]), seraphRise > 0.3 || vortexBloom > 0.25 || haloRes > 0.35 ? ['#aef4ff', '#ffffff'] : ZEPHYR, {
      cx: hx,
      cy: hy - 8,
      r: 3.5,
      lightX: 0,
      lightY: 0,
      noInnerLine: true,
    });
    for (const d of [-1, 1]) H.line([[hx + d * 4, hy - 8], [hx + d * 10, hy - 6.5]], ZEPHYR[2]);
  } else {
    const sw: Pt[] = [];
    const spin = t * 0.6 + thermalUp * 3.5 + breezeSpin * 4.2 + skyKick * 2.5;
    for (let k = 0; k <= 12 + g * 2; k++) {
      const an = k * 0.5 + spin;
      const r = 3.4 + g * 0.4 - k * 0.24;
      sw.push([hx + Math.cos(an) * r, hy - 7.5 + Math.sin(an) * r * 0.8]);
    }
    H.line(sw, SWIRL);
  }

  drawEyes(H, p, [hx - 7.5, hx + 7.5], hy, IRIS_A, {
    fierce: [0, 0.35, 0.72][g],
    brow: SAIL[0],
    peaceful: seraphRise > 0.35 || vortexBloom > 0.25 || cloudNap > 0.3 || haloRes > 0.3,
    wide: skyKick * 0.5,
  });
  H.part(ellipse(hx, hy + 4.5, 1.8, 1.2), ['#4a5a70', '#6a7a90'], { cx: hx, cy: hy + 4, r: 2 });
  if (p.isAngry) {
    H.line([[hx - 2.8, hy + 7.8], [hx, hy + 6.8], [hx + 2.8, hy + 7.8]], '#3a3a4a');
  } else {
    H.line([[hx - 2.5, hy + 7], [hx - 1, hy + 8], [hx, hy + 7], [hx + 1, hy + 8], [hx + 2.5, hy + 7]], '#3a3a4a');
  }
  if (g < 2) {
    H.dot(hx - 13, hy + 4, CHEEK, 3, 1.2);
    H.dot(hx + 10, hy + 4, CHEEK, 3, 1.2);
  }

  // Efectos de viento en acciones idle y enfado.
  if (!s.still && cloudSquash > 0.2) dustPuffs(pc, 48, 84, act.u, 14);
  if (!s.still && (seraphRise > 0.3 || vortexBloom > 0.25 || thermalUp > 0.3 || haloRes > 0.35 || breezeSpin > 0.35)) {
    const col = a > 0 && vortexBloom > 0.25 ? auraRamp('wind', a)[3] : '#dcffff';
    for (let i = 0; i < (vortexBloom > 0.25 ? 8 : 5); i++) {
      const u = (act.u * 1.3 + i * (vortexBloom > 0.25 ? 0.125 : 0.2)) % 1;
      const th = u * Math.PI * 2 + i;
      pc.dot(48 + Math.cos(th) * (16 + u * 8), 72 - u * 44, col, 1.4, 1.4);
    }
  }
  if (!s.still && p.isAngry) {
    sparkPop(pc, 48, 48, (p.pk % 0.65) / 0.65, ZEPHYR[2], '#ffffff', 6, 20);
  }

  hearts(pc, p, hx, hy - g * 4);
  moodEffects(pc, p, hx, hy - g * 4);
};

const MAKERS: Record<Exclude<EggColor, 'fire'>, Beast> = { water, electric, stone, plant, wind };
/** Formas de cada bestia: [cría, joven, adulto]. */
export const BEASTS = Object.fromEntries(Object.entries(MAKERS).map(([k, make]) => [k, [0, 1, 2].map(make)])) as Record<Exclude<EggColor, 'fire'>, Form[]>;
