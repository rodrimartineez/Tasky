import { auraFx } from './aura';
import type { EggColor, Form, FormState } from './forms';
import { ellipse, furry, heart, PixelCanvas, tri, tube, type PartOptions, type Ramp } from './pixel';

/**
 * Bestias de agua, electricidad, piedra, planta y viento (la de fuego es el zorro de forms.ts), en sus tres etapas:
 * cría (g = 0), joven (g = 1) y forma final (g = 2, con aura). Cada etapa es la misma criatura más grande y con más
 * rasgos de su elemento. Mismo estilo y reacciones que el zorro: respiran, parpadean, miran a los lados y, al tocarlas,
 * saltan con ojos felices y corazones. Espacio de diseño de 96×96 con el suelo en y = 86.
 */

type Pt = readonly [number, number];
type Path = (c: CanvasRenderingContext2D) => void;
type Beast = (g: number) => Form;
const EYE = '#140b10';
const CHEEK = '#ff8a8a';
/** Escala de cada etapa (desde el suelo) y lo rasgados que tiene los ojos. */
const K = [1, 1.05, 1.1];
const FIERCE = [0, 0.35, 0.7];

/** Lápiz que dibuja escalado desde el suelo (las etapas mayores son la misma figura, más grande). */
interface Pen {
  part(path: Path, ramp: Ramp, o: PartOptions): void;
  line(pts: readonly Pt[], hex: string): void;
  dot(x: number, y: number, hex: string, w?: number, h?: number): void;
}
const penOf = (pc: PixelCanvas, k: number): Pen => {
  if (k === 1) return pc;
  const X = (x: number) => 48 + (x - 48) * k;
  const Y = (y: number) => 86 - (86 - y) * k;
  return {
    part: (path, ramp, o) =>
      pc.part((c) => (c.translate(48, 86), c.scale(k, k), c.translate(-48, -86), path(c)), ramp, { ...o, cx: X(o.cx), cy: Y(o.cy), r: o.r * k }),
    line: (pts, hex) => pc.line(pts.map(([x, y]) => [X(x), Y(y)] as const), hex),
    dot: (x, y, hex, w = 1, h = 1) => pc.dot(X(x), Y(y), hex, w * k, h * k),
  };
};

/**
 * Carrera: rebota dos veces por ciclo, cada pata (`d`: −1 la izquierda, 1 la derecha) se levanta en su mitad y
 * `c` (−1 a 1) marca el vaivén de la cola y el aleteo. null si no corre.
 */
export const runOf = (s: FormState) => {
  if (s.run === undefined) return null;
  const c = Math.sin(s.run * Math.PI * 2);
  return { c, lift: -Math.abs(c) * 3, foot: (d: number) => -Math.max(0, d * c) * 5 };
};

/** Movimiento común: el mismo que el zorrito. */
const poseOf = (t: number, s: FormState) => {
  const pk = s.poke ?? Infinity;
  const happy = pk < 1.3;
  const hp = happy ? pk : (t % 7) + 1;
  const hop = hp < 0.45 ? Math.sin((hp / 0.45) * Math.PI) : 0;
  const land = hp > 0.45 && hp < 0.6 ? 1 - (hp - 0.45) / 0.15 : 0;
  const lookPhase = t % 9;
  const look = lookPhase > 4 && lookPhase < 5.2 ? -1.2 : lookPhase > 5.2 && lookPhase < 6.4 ? 1.2 : 0;
  const run = runOf(s);
  // Corriendo (sprite de partida): rebote, patas alternas, cola y alas al ritmo, la cabeza hacia donde va.
  if (run)
    return {
      pk,
      happy: false,
      land: 0,
      look: -1.2,
      breath: 0,
      lift: run.lift,
      blink: false,
      twitch: 0,
      sway: run.c * 3,
      tilt: -3,
      foot: run.foot,
      wing: run.c,
    };
  return {
    foot: (d: number) => d * 0,
    wing: 0,
    pk,
    happy,
    land,
    look,
    breath: Math.sin(t * 2.2),
    lift: -hop * (happy ? 9 : 5) + land * 1.4,
    blink: !happy && (t % 3.9 < 0.12 || (t + 1.3) % 9 < 0.1),
    twitch: (t % 6.3 < 0.18 || (t + 2) % 11 < 0.12 ? 1 : 0) * 3,
    sway: happy ? Math.sin(pk * 22) * 1.6 : Math.sin(t * 1.9) + (t % 13 < 1.2 ? Math.sin(t * 14) * 0.8 : 0),
    tilt: Math.sin(t * 0.7) * 1.2 + look * 1.5,
  };
};
type Pose = ReturnType<typeof poseOf>;

/**
 * Ojos grandes con iris y brillos. `lid`: párpado pesado del color de la piel. `fierce` (0–1): más rasgados, con una
 * ceja del color `brow` que baja hacia el centro.
 */
function eyes(P: Pen, p: Pose, xs: number[], ey: number, iris: Ramp, k = 1, lid?: Ramp, fierce = 0, brow = EYE) {
  xs.forEach((ex, i) => {
    const d = i ? 1 : -1;
    if (p.happy) {
      P.line([[ex - 3.5 * k, ey + 1.5], [ex - 1.5 * k, ey - 1.5], [ex, ey - 2], [ex + 1.5 * k, ey - 1.5], [ex + 3.5 * k, ey + 1.5]], EYE);
      return;
    }
    if (p.blink) {
      P.part((c) => c.ellipse(ex, ey + 1.5, 4 * k, 1, 0, 0, Math.PI), [EYE], { cx: ex, cy: ey, r: 4, flat: true });
      return;
    }
    const ry = 5.2 * k * (1 - 0.28 * fierce);
    P.part(ellipse(ex, ey, 4.3 * k, ry, d * 0.25 * fierce), [EYE], { cx: ex, cy: ey, r: 5, flat: true });
    const lx = ex + p.look;
    P.part(ellipse(lx, ey + 1.2 * k, 3.2 * k, ry * 0.7), iris, { cx: lx, cy: ey + 3, r: 4, lightX: 0, lightY: 0.8, noInnerLine: true });
    P.part(ellipse(lx, ey + 0.8 * k, 1.8 * k * (1 - 0.35 * fierce), ry * 0.46), [EYE], { cx: lx, cy: ey, r: 2, flat: true, noInnerLine: true });
    if (lid) {
      P.part((c) => (c.ellipse(ex, ey - 2 * k, 5 * k, 3.4 * k, 0, Math.PI, Math.PI * 2), c.closePath()), lid, { cx: ex, cy: ey - 4, r: 5 });
      P.dot(ex - 2.2 * k, ey - 0.6 * k, '#ffffff', 2, 1);
    } else P.dot(ex - 2.4 * k, ey - ry + 2.2, '#ffffff', 2, 2);
    P.dot(ex + 1.5 * k, ey + 2 * k, '#ffffff', 1, 1);
    if (fierce > 0) P.line([[ex - d * 3.5, ey - ry + fierce * 1.5 - (lid ? 2 : 0)], [ex + d * 4.5, ey - ry - 2 - (lid ? 2 : 0)]], brow);
  });
}

function hearts(pc: PixelCanvas, p: Pose, hx: number, hy: number) {
  if (!p.happy) return;
  for (const [i, x0] of [[0, hx - 20], [1, hx + 18]] as const) {
    const u = Math.max(0, p.pk - i * 0.25);
    if (u > 0 && u <= 1) heart(pc, x0 + Math.sin(u * 9) * 1.5, hy - 14 - u * 16);
  }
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

/**
 * Aura de agua: cintas de agua que giran alrededor (más gruesas en medio y afiladas en las puntas, con espuma en la
 * cresta), salpicaduras que salen despedidas y burbujas que suben.
 */
function waterAura(pc: PixelCanvas, t: number, a: number) {
  const ramp = auraRamp('water', a);
  const [rx, ry] = [30 + a * 2, 34 + a * 2];
  const bands = 2 + (a > 2 ? 1 : 0);
  for (let b = 0; b < bands; b++) {
    const a0 = t * (1.1 + b * 0.35) * (b % 2 ? -1 : 1) + b * 2.1;
    const span = 2.6 + 0.4 * Math.sin(t * 0.7 + b);
    const [ox, oy] = [rx - b * 4, ry - b * 4];
    const w = 4.5 + a * 0.8;
    const at = (u: number, side: number) => {
      const th = a0 + span * u;
      const thick = w * Math.sin(Math.PI * u) * (1 + 0.15 * Math.sin(u * 20 - t * 6));
      const r = 1 + side * thick / ox;
      return [48 + Math.cos(th) * ox * r, 50 + Math.sin(th) * oy * r] as Pt;
    };
    const N = 28;
    pc.part(
      (c) => {
        for (let i = 0; i <= N; i++) c[i ? 'lineTo' : 'moveTo'](...at(i / N, 1));
        for (let i = N; i >= 0; i--) c.lineTo(...at(i / N, -1));
        c.closePath();
      },
      ramp,
      { cx: 48, cy: 50, r: ry + 6, noInnerLine: true },
    );
    const crest: Pt[] = [];
    for (let i = 2; i <= N - 2; i++) crest.push(at(i / N, 0.75));
    pc.line(crest, '#eefaff');
    // Salpicadura al final de la cinta.
    for (let k = 0; k < 3; k++) {
      const u = (t * 1.6 + k / 3 + b * 0.3) % 1;
      const th = a0 + span + (b % 2 ? -1 : 1) * u * 0.5;
      const d = 1 + u * 0.35;
      pc.dot(48 + Math.cos(th) * ox * d, 50 + Math.sin(th) * oy * d - u * 4, u < 0.6 ? ramp[4] : '#eefaff', 1.4 - u, 1.4 - u);
    }
  }
  for (let i = 0; i < 4 + a; i++) {
    const u = (t * 0.35 + i * 0.27) % 1;
    const x = 48 + Math.sin(i * 2.3) * (rx + 2) + Math.sin(t * 2 + i) * 1.5;
    const y = 82 - u * 70;
    pc.part(ellipse(x, y, 1.4 + (i % 2) * 0.6, 1.4 + (i % 2) * 0.6), ramp.slice(3), { cx: x - 0.6, cy: y - 0.6, r: 2, noInnerLine: true });
    pc.dot(x - 0.5, y - 0.6, '#ffffff');
  }
}

const water: Beast = (g) => (pc, t, s) => {
  const P = penOf(pc, K[g]);
  const p = poseOf(t, s);
  const { lift, breath, sway, tilt } = p;
  const rise = g * 1.5;
  const a = g === 2 ? auraLevel(s) : 0;
  if (a) {
    auraFx(pc, t, a, 'water', auraRamp('water', a), s.still);
    waterAura(pc, t, a);
  }
  // cola de pez (detrás), que se mece, con su aleta en abanico (más grande con la edad)
  const [fx, fy] = [80 + sway * 2.5 + g * 2, 70 - g * 5 + lift];
  const fs = 1 + g * 0.3;
  P.part(tube(56, 82 + lift, 76 + g * 2, 86 + lift, fx, fy, 6 + g * 0.5, 3), WATER, { cx: 70, cy: 78, r: 10 });
  if (g === 2) P.part(tri(65, 82 + lift, 71, 72 + lift, 75, 81 + lift), FIN, { cx: 70, cy: 78, r: 6 });
  P.part(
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
  P.line([[fx, fy], [fx - 2 * fs, fy - 9 * fs]], FIN[0]);
  P.line([[fx + 1, fy], [fx + 5 * fs, fy - 6 * fs]], FIN[0]);

  // patitas, cuerpo y barriga con ondas
  for (const d of [-1, 1]) P.part(ellipse(48 + d * 8, 84 + lift + p.foot(d), 5.5, 3), WATER, { cx: 48 + d * 8, cy: 83 + lift + p.foot(d), r: 5 });
  const by = 71 - rise + lift + breath * 0.3;
  P.part(ellipse(48, by, 15 + g * 0.5, 13.5 + rise - p.land), WATER, { cx: 48, cy: by, r: 15, lightX: -0.3 });
  P.part(ellipse(48, by + 2.5, 9.5, 9 + rise + breath * 0.3), AQUA, { cx: 48, cy: by, r: 10, lightX: 0, noInnerLine: true });
  for (const k of g ? [-3.5, 0.5, 4.5] : [0, 4]) P.line([[43, by + 1 + k], [45.5, by + k], [48, by + 1 + k], [50.5, by + k], [53, by + 1 + k]], AQUA[0]);
  if (g) for (const [x, y] of [[35, -3], [34, 2], [61, -3], [62, 2]]) P.dot(x, by + y, FIN[3], 2, 1);
  // aletas delanteras: aletean despacio (deprisa al tocarlo)
  const flap = Math.sin(t * 3) * 0.25 + (p.happy ? Math.sin(p.pk * 24) * 0.5 : 0) + p.wing * 0.5;
  for (const d of [-1, 1]) {
    const [ax, ay] = [48 + d * (14 + g), by + 5];
    P.part(ellipse(ax, ay, 7 + g * 1.5, 3.4 + g * 0.6, d * (0.9 + flap)), FIN, { cx: ax, cy: ay - 1, r: 7 });
    if (g === 2) P.line([[ax - d * 3, ay - 2], [ax + d * 4, ay + 3]], FIN[0]);
  }

  const hx = 48 + tilt * 0.4;
  const hy = 46 - rise * 1.3 + lift + breath * 0.5;
  // branquias: plumas a cada lado, ondeando; más y más largas con la edad
  const n = g ? 4 : 3;
  for (const d of [-1, 1])
    for (let i = 0; i < n; i++) {
      const w = Math.sin(t * 2.6 + i * 0.9 + d) * 1.6;
      const y0 = hy - 6 + (i * 15) / n;
      const [tx, ty] = [hx + d * (28 + g * 4 - i * 1.5), hy - 14 - g * 3 + i * (8 - g) + w];
      P.part(tube(hx + d * 15, y0, hx + d * (22 + g * 2), y0 - 3 + i * 1.5, tx, ty, 2.8 + g * 0.4, 1.4, 10), GILL, { cx: hx + d * 21, cy: y0 - 2, r: 6 });
      P.dot(tx - d, ty, GILL[3], g === 2 ? 2 : 1, g === 2 ? 2 : 1);
    }
  // cresta: una aleta de cría; tres de joven y de adulto
  for (const [dx, h] of g ? [[-6, 17 + g * 2], [6, 17 + g * 2], [0, 24 + g * 4]] : [[0, 24]])
    P.part(tri(hx + dx - 4.5, hy - 12, hx + dx + 1 + sway * 0.6, hy - h, hx + dx + 4.5, hy - 12), FIN, { cx: hx + dx, cy: hy - h + 6, r: 6 });
  if (g) for (const d of [-1, 1]) P.part(tri(hx + d * 17, hy, hx + d * (24 + g * 2), hy + 4 + Math.sin(t * 2 + d), hx + d * 16, hy + 8), FIN, { cx: hx + d * 20, cy: hy + 4, r: 5 });
  P.part(ellipse(hx, hy, 20 - g * 0.5, 15 - g * 0.5), WATER, { cx: hx, cy: hy, r: 22, lightX: -0.2, lightY: -0.55 });
  P.part(ellipse(hx, hy + 7.5, 13, 6.5), AQUA, { cx: hx, cy: hy + 6, r: 13, lightX: 0, lightY: -0.8, noInnerLine: true });
  for (const [x, y] of [[-13, -6], [-9, -10], [12, -8], [15, -4]]) P.dot(hx + x, hy + y, WATER[5], 2, 1);

  eyes(P, p, [hx - 9.5, hx + 9.5], hy - 1, IRIS_W, 1, undefined, FIERCE[g], WATER[0]);
  P.dot(hx - 1.5, hy + 4, WATER[0]);
  P.dot(hx + 1.5, hy + 4, WATER[0]);
  P.line([[hx - 4, hy + 7], [hx - 2, hy + 8.5], [hx, hy + 7], [hx + 2, hy + 8.5], [hx + 4, hy + 7]], '#3a1a3a');
  if (g === 2) for (const d of [-1, 1]) P.dot(hx + d * 3, hy + 8.5, '#fffaf0', 0.8, 1.2);
  if (g < 2) {
    P.dot(hx - 16, hy + 4, '#ff8ab0', 3, 1.2);
    P.dot(hx + 13, hy + 4, '#ff8ab0', 3, 1.2);
  }
  // burbujas que suben junto a las branquias
  for (let i = 0; i < (s.still ? 0 : 3 + g * 2); i++) {
    const u = (t * 0.45 + i / (3 + g * 2)) % 1;
    const r = 1.3 + (i % 3) * 0.4 + u;
    const [bx, bY] = [hx + (i % 2 ? -26 : 24) - (i % 3) * 3 + Math.sin(u * 9 + i) * 2, hy + 4 - u * 36];
    pc.part(ellipse(bx, bY, r, r), BUBBLE, { cx: bx, cy: bY, r, noInnerLine: true });
    pc.dot(bx - r * 0.4, bY - r * 0.4, '#ffffff');
  }
  hearts(pc, p, hx, hy - g * 4);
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
function electricAura(pc: PixelCanvas, t: number, a: number) {
  const ramp = auraRamp('electric', a);
  const flick = Math.floor(t * 14);
  // Chisporroteo continuo: uno o dos rayitos que cambian varias veces por segundo.
  const slot = Math.floor(t * 5);
  for (let i = 0; i < 2; i++) {
    const r = seeded(slot * 13 + i * 7 + 1);
    if (i && r() > 0.5) continue;
    const th = r() * Math.PI * 2;
    bolt(pc, 48 + Math.sin(th) * 8, 54 - Math.cos(th) * 8, th, 14 + r() * 6, slot * 5 + i, flick, ramp[3], ramp[5]);
  }
  // Descarga: cada 3,5 s (algo menos con más nivel), dura medio segundo.
  const every = 3.8 - a * 0.3;
  const burst = Math.floor(t / every);
  if (t - burst * every > 0.5) return;
  for (let i = 0; i < 5 + a * 2; i++) {
    const r = seeded(burst * 31 + i * 11 + 3);
    const th = (i / (5 + a * 2)) * Math.PI * 2 + r() * 0.6;
    bolt(pc, 48 + Math.sin(th) * 6, 54 - Math.cos(th) * 6, th, 30 + a * 4 + r() * 10, burst * 7 + i, flick, ramp[3], ramp[5]);
  }
}

/**
 * Ala de rapaz abierta en abanico desde el hombro (sx, sy). `phi`: ángulo del borde de ataque (0 = hacia abajo, 1,57 =
 * horizontal hacia fuera). De atrás adelante: secundarias, primarias (una pieza cada una, para que se vean las plumas),
 * coberteras doradas y el brazo.
 */
function electricWing(P: Pen, d: number, sx: number, sy: number, phi: number, g: number) {
  const L = [18, 26, 36][g];
  const spread = [0.7, 0.95, 1.1][g];
  const arm = L * 0.4;
  const ang = (f: number) => Math.PI / 2 - d * f;
  const dir = (f: number, len: number): Pt => [sx + Math.sin(f) * d * len, sy + Math.cos(f) * len];
  const np = [5, 7, 9][g];
  // cada pluma cuelga del brazo: la de delante, la más larga, desde la muñeca; las demás, más cerca del hombro y más caídas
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
  // coberteras doradas y el brazo
  const [mx, my] = dir(phi + spread * 0.8, arm * 0.5);
  P.part(all(...feathers.map(({ f, rx, ry, len }) => leaf(rx, ry, ang(f), len * 0.55, 4 + g * 0.7))), VOLT, { cx: mx, cy: my, r: L * 0.4, lightX: 0, lightY: -0.4 });
  const [wx, wy] = dir(phi + spread, arm);
  P.part(tube(sx, sy, (sx + wx) / 2, (sy + wy) / 2 - 2, wx, wy, 2.2 + g * 0.3, 1.5 + g * 0.2), VOLT, { cx: mx, cy: my - 2, r: 9 + g * 2, lightX: d * -0.2, lightY: -0.5 });
}

const electric: Beast = (g) => (pc, t, s) => {
  const P = penOf(pc, [1, 1.08, 1.18][g]);
  const p = poseOf(t, s);
  const { breath, sway } = p;
  // corriendo no rebota ni anda: vuela, y el cuerpo sube y baja con el aleteo
  const lift = s.run === undefined ? p.lift : -p.wing * 1.5;
  const a = g === 2 ? auraLevel(s) : 0;
  if (a) {
    auraFx(pc, t, a, 'electric', auraRamp('electric', a), s.still);
    electricAura(pc, t, a);
  }
  const crackle = p.happy || t % 2.6 < 0.3;
  const flick = crackle ? Math.floor(t * 9) : Math.floor(t * 1.5);
  const by = 70 - g * 2 + lift + breath * 0.4;
  const [bw, bh] = [[14, 12, 13][g], [13.5, 16, 18][g]];
  const hx = 48 + p.tilt * 0.4;
  const hy = [52, 44, 40][g] + lift + breath * 0.5;
  const hr = [13, 10.5, 10.5][g];

  // cola: abanico de plumas de vuelo, las del centro más largas
  const nt = [3, 5, 7][g];
  const tl = [10, 18, 25][g];
  for (let i = 0; i < nt; i++) {
    const m = i - (nt - 1) / 2;
    const len = tl * (1 - 0.24 * Math.abs(m) / Math.max(1, (nt - 1) / 2));
    P.part(leaf(48 + m * 1.4, by + bh * 0.5, Math.PI / 2 + m * 0.2 + sway * 0.02, len, 2.8), i % 2 ? FLIGHT.slice(1) : FLIGHT, { cx: 48 + m * 4, cy: by + bh * 0.5 + len * 0.4, r: len, lightX: 0 });
  }
  // patas finas con tres dedos hacia delante (y garras a partir de joven)
  for (const d of [-1, 1]) {
    const fx = 48 + d * (5 + g * 0.5);
    const ky = 84.5 + lift * 0.9;
    P.part(tube(fx, by + bh * 0.6, fx, by + bh * 0.8, fx, ky, 1.4 + g * 0.3, 1.1), LEG, { cx: fx, cy: ky - 4, r: 3, noInnerLine: true });
    for (const dx of [-2.6, 0, 2.6]) P.line([[fx, ky], [fx + dx, ky + 1.5]], LEG[1]);
    if (g) for (const dx of [-3, 3]) P.dot(fx + dx, ky + 1.6, '#2a2018');
  }
  // cuerpo: de cría, todo plumón; pecho claro con escamas de pluma a partir de joven
  const body = g ? ellipse(48, by, bw, bh - p.land) : furry(48, by, bw, bh - p.land, 0, Math.PI * 2, 14, 1.8);
  P.part(body, VOLT, { cx: 48, cy: by, r: bh, lightX: -0.3 });
  P.part(furry(48, by + 2, bw * 0.62, bh * 0.75, 0.5, Math.PI - 0.5, 3, 1.6), DOWN, { cx: 48, cy: by, r: 10, lightX: 0, noInnerLine: true });
  if (g)
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 3 - (r === 2 ? 1 : 0); c++) {
        const [x, y] = [48 + (c - (r === 2 ? 0.5 : 1)) * 3.6, by - 3 + r * 4.5];
        P.line([[x - 1.2, y], [x, y + 1], [x + 1.2, y]], DOWN[0]);
      }
  // alas grandes de rapaz, abiertas en abanico desde el hombro: aletean despacio (en reposo y corriendo)
  const stroke = s.run === undefined ? Math.sin(t * 2.3) : p.wing * 0.7;
  const phi = 0.45 + g * 0.05 + stroke * [0.22, 0.3, 0.34][g] + (p.happy ? Math.sin(p.pk * 28) * 0.3 + 0.2 : 0);
  for (const d of [-1, 1]) electricWing(P, d, 48 + d * (bw - 2), by - bh * 0.5, phi, g);

  // cabeza: plumón de cría; de adulto, con gorguera en la nuca
  if (g === 2) P.part(furry(hx, hy + hr * 0.7, hr * 0.95, 5, 0.1, Math.PI - 0.1, 7, 2.5), VOLT, { cx: hx, cy: hy + 8, r: 12, lightX: -0.3 });
  // pequeña cresta de plumas de la que salen los rayos
  const crest: [number, number][] = g === 2 ? [[0, 0], [-3.5, -0.45], [3.5, 0.45], [-6, -0.85], [6, 0.85]] : [[0, 0], [-3.5, -0.45], [3.5, 0.45]];
  const ty = hy - hr * 0.85;
  P.part(all(...crest.map(([dx, an]) => leaf(hx + dx, ty + 2, -Math.PI / 2 + an, 5 + g, 1.6))), VOLT, { cx: hx, cy: ty - 2, r: 6 });
  P.part(g ? ellipse(hx, hy, hr, hr * 0.9) : furry(hx, hy, hr, hr * 0.92, 0, Math.PI * 2, 12, 1.8), VOLT, { cx: hx, cy: hy, r: hr + 2, lightX: -0.25, lightY: -0.6 });
  P.part(ellipse(hx, hy + 3, hr * 0.62, hr * 0.45), DOWN, { cx: hx, cy: hy + 2, r: hr * 0.6, lightX: 0, lightY: -0.8, noInnerLine: true });
  // bigotera oscura bajo los ojos, como los halcones
  if (g) for (const d of [-1, 1]) P.line([[hx + d * 5.5, hy + 1], [hx + d * 6, hy + 4], [hx + d * 5.5, hy + 6]], FLIGHT[1]);
  eyes(P, p, [hx - hr * 0.47, hx + hr * 0.47], hy - 1.5, IRIS_E, [1.05, 0.95, 0.9][g], undefined, FIERCE[g], VOLT[0]);
  // pico: mandíbula superior curva (ganchuda de adulto); de cría, con las comisuras amarillas
  const tip = hy + 6 + g * 1.5;
  if (g) P.part(ellipse(hx, hy + 2, 3.4, 1.3), LEG.slice(2), { cx: hx, cy: hy + 2, r: 3, noInnerLine: true });
  P.part(
    (c) => {
      c.moveTo(hx - 3.2, hy + 2);
      c.quadraticCurveTo(hx - 2.4, tip - 1, hx + (g === 2 ? 0.8 : 0), tip);
      c.quadraticCurveTo(hx + 2.6, tip - 2, hx + 3.2, hy + 2);
      c.closePath();
    },
    BEAK,
    { cx: hx, cy: hy + 3, r: 4 },
  );
  P.line([[hx - 2, hy + 4.5], [hx + 2, hy + 4.5]], BEAK[0]);
  if (g === 2) P.dot(hx, tip - 1, '#2a1a10', 1.2, 1);
  if (!g) for (const d of [-1, 1]) P.dot(hx + d * 3.6 - 0.6, hy + 2.2, '#ffe070', 1.4, 1.2);
  // rayos finos que salen de la cresta; al cargarse, saltan arcos entre sus puntas
  const len = [9, 13, 17][g];
  const tips = crest.map(([dx, an], i) => bolt(P, hx + dx + sway * 0.3, ty - 2, an + sway * 0.02, len * (i ? 0.75 : 1), i + 1, flick, BOLT[1], BOLT[4]));
  if (crackle) {
    const j = seeded(Math.floor(t * 18));
    for (const [u0, u1] of [[tips[1], tips[0]], [tips[0], tips[2]]]) {
      const pts: Pt[] = [];
      for (let i = 0; i <= 4; i++) pts.push([u0[0] + ((u1[0] - u0[0]) * i) / 4, u0[1] + ((u1[1] - u0[1]) * i) / 4 - 2 + (i % 4 ? (j() - 0.5) * 3 : 0)]);
      P.line(pts, BOLT[3]);
    }
  }
  for (const [i, [x, y]] of ([[18, 42], [78, 50], [72, 26], [24, 20], [80, 70]] as const).slice(0, 3 + g).entries()) {
    if (s.still || (t * 1.3 + i * 0.37) % 1 > 0.22) continue;
    pc.dot(x, y - 1, '#fff6b8');
    pc.dot(x - 1, y, '#fff6b8', 3, 1);
    pc.dot(x, y + 1, '#fff6b8');
  }
  hearts(pc, p, 48, hy - 6 - g * 3);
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
function stoneAura(pc: PixelCanvas, t: number, a: number, front: boolean) {
  const ramp = auraRamp('stone', a);
  const n = 5 + a;
  for (let i = 0; i < n; i++) {
    const th = t * 0.6 + (i * Math.PI * 2) / n;
    if (Math.sin(th) > 0 !== front) continue;
    const [x, y] = [48 + Math.cos(th) * 36, 56 + Math.sin(th) * 12 + Math.sin(t * 1.5 + i) * 1.5];
    const len = 9 + a + (i % 2) * 3;
    pc.part(crystal(x, y + len / 2, Math.sin(th * 2 + i) * 0.35, len, 2.6 + a * 0.3), ramp, { cx: x - 1, cy: y - 2, r: len * 0.6 });
    pc.part(ellipse(x, y + len / 2 + 1.5, 2.6, 1.6), ROCK, { cx: x, cy: y + len / 2, r: 3 });
  }
}

const stone: Beast = (g) => (pc, t, s) => {
  const P = penOf(pc, K[g]);
  const p = poseOf(t, s);
  const { lift, breath, sway, tilt } = p;
  const a = g === 2 ? auraLevel(s) : 0;
  if (a) {
    auraFx(pc, t, a, 'stone', auraRamp('stone', a), s.still);
    stoneAura(pc, t, a, false);
  }
  const glow = g === 2 ? CRYSTAL[3] : null;
  const by = 72 - g * 1.5 + lift + breath * 0.25;
  // cola corta acabada en maza de roca (de adulto, con un cristal)
  const [tx, ty] = [80 + g, 73 - g * 2 + lift + sway * 0.6];
  P.part(tube(58, 81 + lift, 74, 85 + lift, tx, ty, 5 + g * 0.5, 3.5), HIDE, { cx: 70, cy: 80, r: 9 });
  if (g === 2) P.part(crystal(tx + 1, ty - 4, 0.5, 8, 2.2), CRYSTAL, { cx: tx + 3, cy: ty - 8, r: 4 });
  P.part(poly(shift([[-5, 1], [-4, -5], [1, -7], [6, -4], [6, 2], [1, 5]], tx, ty, 1, 1 + g * 0.2)), ROCK, { cx: tx, cy: ty - 1, r: 7 });
  // placas del lomo que asoman por los hombros; de joven en adelante, con cristales
  const pk = 1 + g * 0.18;
  for (const d of [-1, 1]) {
    if (g)
      for (const [dx, len, ang] of g === 2 ? [[16, 12, 0.35], [8, 15, 0.12]] : [[13, 9, 0.3]])
        P.part(crystal(48 + d * dx, by - 13 - g, d * ang, len, 2.6), CRYSTAL, { cx: 48 + d * dx, cy: by - 18 - g, r: 6 });
    P.part(poly(shift([[-20, -6], [-14, -16], [-4, -18], [-2, -10], [-10, -2]], 48, by, d, pk)), ROCK, { cx: 48 - d * 12, cy: by - 10, r: 10 });
    if (glow) P.line(shift([[-14, -14], [-11, -10], [-13, -6]], 48, by, d, pk), glow);
  }
  // patas gruesas: muslos a los lados y delanteras como columnas, con uñas claras
  for (const d of [-1, 1]) P.part(ellipse(48 + d * 14, 80 + lift, 7.5 + g * 0.5, 6.5), HIDE, { cx: 48 + d * 14, cy: 79 + lift, r: 7 });
  P.part(ellipse(48, by, 17.5 + g, 13 + g * 1.2 - p.land), HIDE, { cx: 48, cy: by, r: 17, lightX: -0.3 });
  P.part(ellipse(48, by + 2.5, 10.5, 9 + g), PLATE, { cx: 48, cy: by, r: 10, lightX: 0, noInnerLine: true });
  for (const k of g ? [-4, -0.5, 3, 6.5] : [-2.5, 1, 4.5]) P.line([[42, by + 2 + k], [48, by + 2.8 + k], [54, by + 2 + k]], PLATE[0]);
  for (const lx of [40, 56]) {
    const ly = lift * 0.9 + p.foot(lx < 48 ? -1 : 1);
    P.part(tube(lx, by + 2, lx, by + 8, lx, 84 + ly, 4.6 + g * 0.4, 4.4 + g * 0.4), HIDE, { cx: lx, cy: by + 5, r: 8, noInnerLine: true });
    if (g === 2) P.part(ellipse(lx, by + 10, 5.6, 3.4), ROCK, { cx: lx, cy: by + 9, r: 5 });
    for (const dx of [-2, 0, 2]) P.dot(lx + dx, 86 + ly, '#f2ead8');
  }

  const hx = 48 + tilt * 0.4;
  const hy = 47 - g * 2.5 + lift + breath * 0.4;
  // cabeza ancha con dos bultos de piedra en las mejillas
  for (const d of [-1, 1]) P.part(ellipse(hx + d * 18, hy + 3, 4.5 + g * 0.6, 4 + g * 0.6), ROCK, { cx: hx + d * 18, cy: hy + 2, r: 4 });
  P.part(ellipse(hx, hy, 19, 14.5), HIDE, { cx: hx, cy: hy, r: 21, lightX: -0.2, lightY: -0.55 });
  P.part(ellipse(hx, hy + 7, 11.5, 5.5), PLATE, { cx: hx, cy: hy + 6, r: 11, lightX: 0, lightY: -0.8, noInnerLine: true });
  // casco de roca con grietas y cuerno de cristal (más cristales con la edad)
  const helm: Pt[] = [[-17, -3], [-16, -10], [-9, -15], [0, -16.5], [9, -15], [16, -10], [17, -3], [11, -6.5], [4, -5], [-3, -6.5], [-10, -5]];
  P.part(poly(shift(helm, hx, hy, 1, 1 + g * 0.06)), ROCK, { cx: hx, cy: hy - 12, r: 16 });
  P.line([[hx - 7, hy - 14], [hx - 5, hy - 10], [hx - 7, hy - 7]], glow ?? ROCK[0]);
  P.line([[hx + 9, hy - 13], [hx + 11, hy - 9]], glow ?? ROCK[0]);
  const cy0 = hy - 15;
  if (g) for (const d of [-1, 1]) P.part(crystal(hx + d * 9, cy0 + 2, d * 0.5, 7 + g * 2, 2.4), CRYSTAL, { cx: hx + d * 11, cy: cy0 - 3, r: 5 });
  P.part(crystal(hx, cy0 + 1, 0, 14 + g * 5, 4 + g * 0.6), CRYSTAL, { cx: hx - 1, cy: cy0 - 8, r: 7 });
  if (!g) P.part(poly([[hx + 5, cy0 + 1], [hx + 6, cy0 - 4], [hx + 9, cy0 - 7], [hx + 9.5, cy0 - 2], [hx + 8.5, cy0 + 1.5]]), CRYSTAL, { cx: hx + 7, cy: cy0 - 3, r: 4 });
  P.line([[hx, cy0 - 13 - g * 5], [hx, cy0]], CRYSTAL[4]);
  if (t % 3.4 < 0.3 || p.happy) {
    const sy = cy0 - 16 - g * 5;
    P.dot(hx + 2, sy, '#ffffff');
    P.dot(hx + 1, sy + 1, '#ffffff', 3, 1);
    P.dot(hx + 2, sy + 2, '#ffffff');
  }

  eyes(P, p, [hx - 8.5, hx + 8.5], hy, IRIS_S, 0.9, HIDE, FIERCE[g], HIDE[0]);
  P.dot(hx - 2, hy + 4.5, HIDE[0]);
  P.dot(hx + 2, hy + 4.5, HIDE[0]);
  P.line([[hx - 4.5, hy + 8], [hx + 4.5, hy + 8]], '#3a2018');
  P.dot(hx - 3, hy + 9, '#fffaf0', 1, 1 + g * 0.5);
  P.dot(hx + 3, hy + 9, '#fffaf0', 1, 1 + g * 0.5);
  if (g < 2) {
    P.dot(hx - 15, hy + 5, CHEEK, 3, 1.2);
    P.dot(hx + 12, hy + 5, CHEEK, 3, 1.2);
  }
  if (a) stoneAura(pc, t, a, true);
  hearts(pc, p, hx, hy - g * 4);
};

// ─── Planta: ciervo del bosque. Del brote salen cuernas de rama con hojas y flores; crece una melena de hojas. ───

const MOSS: Ramp = ['#1e3a14', '#2e5a1e', '#46802c', '#68a63e', '#92c85a', '#c0e48a'];
const LEAF: Ramp = ['#0e3a12', '#1c6220', '#30902c', '#58bc40', '#94e070'];
const SAP: Ramp = ['#a8b878', '#d0dca4', '#eef4d4', '#fbfdf0'];
const PETAL: Ramp = ['#a02a5a', '#e0508a', '#ff8ab8', '#ffd0e4'];
const HOOF: Ramp = ['#2a1e14', '#4a3626', '#6a5038'];
const BARK: Ramp = ['#2a1a0e', '#4a3020', '#6e4a30', '#946a48', '#b8906a'];
const IRIS_P: Ramp = ['#2a1606', '#5a3410', '#9a6420', '#d8a040'];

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

/** Aura de planta: una gran flor de dos coronas de pétalos que gira despacio. */
function plantAura(pc: PixelCanvas, t: number, a: number) {
  const ramp = auraRamp('plant', a);
  for (const [n, r, off, rr] of [[9, 30 + a * 2, 0, ramp], [9, 21 + a, 0.35, ramp.slice(2)]] as const)
    pc.part(
      all(
        ...Array.from({ length: n }, (_, i) => {
          const ang = t * 0.15 + off + (i * Math.PI * 2) / n;
          return leaf(48 + Math.cos(ang) * 6, 52 + Math.sin(ang) * 6, ang, r, r * 0.3);
        }),
      ),
      rr,
      AURA_OPTS(r),
    );
}

const plant: Beast = (g) => (pc, t, s) => {
  const P = penOf(pc, K[g]);
  const p = poseOf(t, s);
  const { lift, breath, sway, tilt } = p;
  const a = g === 2 ? auraLevel(s) : 0;
  if (a) {
    auraFx(pc, t, a, 'plant', auraRamp('plant', a), s.still);
    plantAura(pc, t, a);
  }
  // cola: pompón con una flor (dos de adulto)
  const [tx, ty] = [67 + sway + g, 72 - g * 2 + lift];
  P.part(furry(tx, ty, 6 + g * 0.6, 5.5 + g * 0.6, 0, Math.PI * 2, 8, 1.6), MOSS, { cx: tx, cy: ty, r: 6 });
  flower(P, tx + 1, ty - 2, 2.2 + g * 0.5, t * 0.3);
  if (g === 2) flower(P, tx - 3, ty + 3, 1.8, -t * 0.3);

  const by = 71 - g * 2 + lift + breath * 0.3;
  for (const d of [-1, 1]) P.part(ellipse(48 + d * 11, 80 + lift, 7, 6.5), MOSS, { cx: 48 + d * 11, cy: 79 + lift, r: 7 });
  P.part(ellipse(48, by, 14 + g * 0.5, 13.5 + g - p.land), MOSS, { cx: 48, cy: by, r: 15, lightX: -0.3 });
  P.part(furry(48, by + 1, 7.5, 9.5 + g + breath * 0.3, 0.6, Math.PI - 0.6, 3, 2), SAP, { cx: 48, cy: by - 2, r: 10, lightX: 0, noInnerLine: true });
  P.part(leaf(48, by - 3, Math.PI / 2, 9 + g, 3.5), LEAF, { cx: 48, cy: by + 1, r: 5 });
  // manchas de cervatillo (de adulto ya no las tiene)
  if (g < 2) for (const [x, y] of [[37, 66], [35, 71], [39, 76], [59, 66], [61, 71], [57, 76]]) P.dot(x, y + lift - g * 2, MOSS[5], 2, 1);
  // patas finas con pezuñas, más largas con la edad
  for (const lx of [43, 53]) {
    const ly = lift * 0.9 + p.foot(lx < 48 ? -1 : 1);
    P.part(tube(lx, by + 1, lx, by + 8, lx, 84 + ly, 3.2, 2.6), MOSS, { cx: lx, cy: by + 4, r: 7, noInnerLine: true });
    P.part(ellipse(lx, 85 + ly, 2.9, 1.9), HOOF, { cx: lx, cy: 84.5 + ly, r: 3 });
  }

  const hx = 48 + tilt * 0.4;
  const hy = 45 - g * 2 + lift + breath * 0.5;
  // cuernas de rama: brotes de joven; ramificadas, con hojas y flores, de adulto
  if (g)
    for (const d of [-1, 1]) {
      const X = (x: number) => hx + d * x;
      const tips: Pt[] = [];
      if (g === 1) {
        P.part(tube(X(5), hy - 12, X(7), hy - 18, X(10), hy - 25, 1.9, 1.2), BARK, { cx: X(7), cy: hy - 18, r: 5 });
        tips.push([X(10), hy - 25]);
      } else {
        P.part(
          all(tube(X(5), hy - 12, X(11), hy - 21, X(18), hy - 30, 2.3, 1.2), tube(X(9), hy - 19, X(15), hy - 19, X(22), hy - 22, 1.5, 0.9), tube(X(13), hy - 24, X(11), hy - 29, X(10), hy - 34, 1.4, 0.9)),
          BARK,
          { cx: X(11), cy: hy - 26, r: 10 },
        );
        tips.push([X(18), hy - 30], [X(22), hy - 22], [X(10), hy - 34]);
      }
      tips.forEach(([x, y], i) => P.part(leaf(x, y, -Math.PI / 2 + d * (0.7 + i * 0.25) + sway * 0.04, 6 + g, 2.6), LEAF, { cx: x, cy: y - 3, r: 4 }));
      if (g === 2 || p.happy) flower(P, ...tips[0], 1.6 + (g === 2 ? 0.3 : 0), t * 0.4 * d);
    }
  // orejas de hoja, hacia fuera y arriba, con su nervio
  for (const d of [-1, 1]) {
    const ang = d < 0 ? Math.PI + 0.55 - p.twitch * 0.06 : -0.55;
    const [ex, ey] = [hx + d * 13, hy - 8];
    const len = 22 + g * 3;
    P.part(leaf(ex, ey, ang, len, 6.5), LEAF, { cx: ex + d * 9, cy: ey - 6, r: 10, lightX: d < 0 ? -0.4 : 0 });
    P.line([[ex + d * 2, ey - 1], [ex + Math.cos(ang) * (len - 3), ey + Math.sin(ang) * (len - 3)]], LEAF[1]);
  }
  // collar de hojas; de adulto, melena
  const nl = [5, 7, 9][g];
  for (let i = 0; i < nl; i++) {
    const u = i - (nl - 1) / 2;
    const ang = Math.PI / 2 + u * (g === 2 ? 0.34 : 0.42);
    const len = 7 + g * 2.5;
    P.part(leaf(hx + u * (g === 2 ? 4.2 : 6), hy + 11, ang, len, 3 + g * 0.5), LEAF, { cx: hx + u * 5, cy: hy + 14, r: 4 + g });
  }
  P.part(ellipse(hx, hy, 17.5 - g * 0.5, 14.5), MOSS, { cx: hx, cy: hy, r: 20, lightX: -0.2, lightY: -0.55 });
  P.part(ellipse(hx, hy + 7.5 + g * 0.5, 9.5, 6 + g * 0.5), SAP, { cx: hx, cy: hy + 6, r: 10, lightX: 0, lightY: -0.8, noInnerLine: true });
  P.dot(hx - 4, hy - 9, MOSS[5], 2, 1);
  P.dot(hx + 3, hy - 10, MOSS[5], 2, 1);
  // brote en la cabeza de la cría: tallo que se mece y dos hojitas; al tocarlo, abre una flor
  if (!g) {
    const [sx, sy] = [hx + 2 + sway * 1.2, hy - 24];
    P.part(tube(hx, hy - 13, hx - 1, hy - 19, sx, sy, 1.3, 1), LEAF, { cx: hx, cy: hy - 18, r: 4, noInnerLine: true });
    P.part(leaf(sx, sy, -2.5 + sway * 0.05, 8, 3.2), LEAF, { cx: sx - 4, cy: sy - 3, r: 5 });
    P.part(leaf(sx, sy, -0.6 + sway * 0.05, 8, 3.2), LEAF, { cx: sx + 4, cy: sy - 3, r: 5 });
    if (p.happy) flower(P, sx, sy - 2, 1.8 + Math.min(1, p.pk * 3) * 0.6, p.pk * 2);
  }

  eyes(P, p, [hx - 8, hx + 8], hy - 1, IRIS_P, 1, undefined, FIERCE[g], MOSS[0]);
  P.part(ellipse(hx, hy + 5 + g * 0.5, 2.2, 1.5), HOOF, { cx: hx, cy: hy + 4.5, r: 2.2 });
  P.line([[hx - 2.5, hy + 8 + g * 0.5], [hx, hy + 9 + g * 0.5], [hx + 2.5, hy + 8 + g * 0.5]], '#3a2a1a');
  if (g < 2) {
    P.dot(hx - 14, hy + 4, CHEEK, 3, 1.2);
    P.dot(hx + 11, hy + 4, CHEEK, 3, 1.2);
  }
  // hojas que caen de vez en cuando
  for (let i = 0; i <= g && !s.still; i++) {
    const u = (t * 0.2 + i * 0.37) % 1;
    if (u > 0.8) continue;
    const [lx, ly] = [(i % 2 ? 20 : 74) + Math.sin(u * 9 + i) * 5, 18 + u * 80];
    pc.part(leaf(lx, ly, u * 8, 5, 2), LEAF, { cx: lx, cy: ly, r: 3 });
  }
  hearts(pc, p, hx, hy - g * 5);
};

// ─── Viento: planeador de las nubes. Las velas crecen hasta ser alas de plumas; melena de nube y dos colas. ───

const MIST: Ramp = ['#6a7a90', '#9aaabe', '#c4d2e2', '#e4eef8', '#ffffff'];
const SAIL: Ramp = ['#3c6a8a', '#5e94b8', '#8cc0dc', '#c2e6f2'];
const CLOUD: Ramp = ['#8a9ab0', '#b8c6d6', '#dde7f0', '#f6fbff'];
const SWIRL = '#5e8aa4';
const IRIS_A: Ramp = ['#0a2a4a', '#1a5a8a', '#3aa0d0', '#a0e8ff'];

/** Aura de viento: tres brazos de remolino que giran detrás. */
function windAura(pc: PixelCanvas, t: number, a: number) {
  pc.part(
    (c) => {
      for (let j = 0; j < 3; j++)
        for (let i = 0; i <= 30; i++) {
          const u = i / 30;
          const r = 12 + u * (36 + a * 2);
          const th = (j * Math.PI * 2) / 3 + t * 0.9 + u * 2.4;
          const [x, y, rad] = [48 + Math.cos(th) * r, 50 + Math.sin(th) * r * 0.9, 5.5 * (1 - u) + 0.8];
          c.moveTo(x + rad, y);
          c.arc(x, y, rad, 0, Math.PI * 2);
        }
    },
    auraRamp('wind', a),
    AURA_OPTS(42),
  );
}

const wind: Beast = (g) => (pc, t, s) => {
  const P = penOf(pc, K[g]);
  const p = poseOf(t, s);
  const { breath, sway, tilt } = p;
  const a = g === 2 ? auraLevel(s) : 0;
  if (a) {
    auraFx(pc, t, a, 'wind', auraRamp('wind', a), s.still);
    windAura(pc, t, a);
  }
  // flota: sube y baja despacio; la nube va un poco por detrás
  const bob = (Math.sin(t * 1.6) - 1) * 1.8 + p.lift - g * 1.5;
  const cb = bob * 0.4;
  // ráfagas que cruzan
  for (let i = 0; i < (s.still ? 0 : 2 + g); i++) {
    const x0 = ((t * 22 + i * 47) % 110) - 15;
    const y0 = [30, 58, 16, 72][i];
    const pts: Pt[] = [];
    for (let k = 0; k <= 6; k++) pts.push([x0 + k * 2, y0 + Math.sin(k * 0.9 + t * 3) * 1.2]);
    pc.line(pts, SAIL[3]);
  }
  // colas de cinta (detrás): suben haciendo una S y acaban en un remolino; dos a partir de joven
  for (const d of g ? [1, -1] : [1]) {
    const ph = d < 0 ? 1.7 : 0;
    const w1 = Math.sin(t * 2.1 + ph) * 4 + sway * 2;
    const w2 = Math.sin(t * 2.1 + 1.2 + ph) * 5;
    const X = (x: number) => 48 + d * (x - 48);
    const up = g * 4;
    P.part(tube(X(55), 72 + bob, X(76 + g * 2), 76 + bob, X(74 + w1), 56 + bob - up, 3.6, 2.6), MIST, { cx: X(70), cy: 68, r: 10 });
    P.part(tube(X(74 + w1), 56 + bob - up, X(76 + w1), 42 + bob - up, X(66 + w2), 34 + bob - up * 1.5, 2.6, 1.2), MIST, { cx: X(72), cy: 46, r: 9 });
    const curl: Pt[] = [];
    for (let k = 0; k <= 10; k++) {
      const an = k * 0.55;
      const r = 3.5 - k * 0.28;
      curl.push([X(66 + w2) + d * Math.cos(an + Math.PI) * r, 31 + bob - up * 1.5 + Math.sin(an + Math.PI) * r]);
    }
    P.line(curl, SWIRL);
  }

  // nubecita
  const cs = 1 + g * 0.15;
  P.part(
    (c) => {
      for (const [x, y, r] of [[36, 81, 6], [46, 79, 8], [57, 80, 7], [64, 82, 4.5], [48, 83, 6]]) {
        const [X, Y, R] = [48 + (x - 48) * cs, 84 - (84 - y) * cs + cb, r * cs];
        c.moveTo(X + R, Y);
        c.arc(X + Math.sin(t + x) * 0.6, Y, R, 0, Math.PI * 2);
      }
    },
    CLOUD,
    { cx: 48, cy: 78 + cb, r: 14 * cs },
  );

  const by = 67 - g + bob + breath * 0.3;
  // velas de piel entre las patas; de adulto, alas de plumas levantadas
  const flap = Math.sin(t * 2.2) * 2 + (p.happy ? Math.sin(p.pk * 26) * 3 : 0) + p.wing * 5;
  for (const d of [-1, 1]) {
    const X = (x: number) => 48 + d * x;
    const ws = 1 + (g === 1 ? 0.2 : 0);
    if (g < 2)
      P.part(
        (c) => {
          c.moveTo(X(8), by - 6);
          c.quadraticCurveTo(X(18 * ws), by - 10 - flap, X(25 * ws), by - 2 - flap);
          c.quadraticCurveTo(X(22 * ws), by + 2, X(23 * ws), by + 6);
          c.quadraticCurveTo(X(18 * ws), by + 7, X(17 * ws), by + 11);
          c.quadraticCurveTo(X(13), by + 9, X(9), by + 9);
          c.closePath();
        },
        SAIL,
        { cx: X(16), cy: by, r: 12, lightX: d < 0 ? -0.4 : 0.1 },
      );
    else {
      const wing: Pt[] = [[8, -6], [20, -20 - flap], [33, -26 - flap * 1.4], [36, -14 - flap], [31, -10 - flap * 0.6], [33, -3], [26, -1], [27, 6], [19, 6], [17, 11], [9, 8]];
      P.part(poly(shift(wing, 48, by, d)), SAIL, { cx: X(22), cy: by - 8, r: 16, lightX: d < 0 ? -0.4 : 0.1 });
      for (const [x0, y0, x1, y1] of [[14, -6, 31, -12], [14, -3, 28, 0], [13, 1, 22, 5]])
        P.line([[X(x0), by + y0 - flap * 0.3], [X(x1), by + y1 - flap * 0.6]], SAIL[0]);
    }
  }
  P.part(ellipse(48, by, 11 + g, 12 + g), MIST, { cx: 48, cy: by, r: 12, lightX: -0.3 });
  P.part(ellipse(48, by + 2, 6.5, 8 + g), CLOUD, { cx: 48, cy: by, r: 7, lightX: 0, noInnerLine: true });
  for (const d of [-1, 1]) P.part(ellipse(48 + d * 5, by + 12 + g, 2.6, 2.2), MIST, { cx: 48 + d * 5, cy: by + 12, r: 3 });

  const hx = 48 + tilt * 0.4;
  const hy = 44 - g * 3 + bob + breath * 0.5;
  // orejas grandes y redondas de planeador, con una voluta de viento en la punta (más larga con la edad)
  for (const d of [-1, 1]) {
    const tw = d < 0 ? p.twitch * 0.08 : 0;
    const [ex, ey] = [hx + d * 13, hy - 12 - g];
    P.part(ellipse(ex, ey, 6.5, 9 + g * 1.5, d * (0.45 + tw)), MIST, { cx: ex, cy: ey, r: 8 });
    P.part(ellipse(ex + d * 0.5, ey + 1, 3.6, 6 + g, d * (0.45 + tw)), SAIL.slice(1), { cx: ex, cy: ey + 2, r: 5, noInnerLine: true });
    P.line([[ex + d * 4, ey - 8 - g], [ex + d * 7, ey - 11 - g * 2], [ex + d * (10 + g * 2), ey - 10 - g * 2], [ex + d * (9 + g * 2), ey - 8 - g]], SWIRL);
  }
  // melena de nube (de adulto) y cabeza con papada de nube
  if (g === 2) P.part(furry(hx, hy + 12, 16, 6.5, 0.05, Math.PI - 0.05, 8, 3.5), CLOUD, { cx: hx, cy: hy + 10, r: 16, lightX: -0.3 });
  P.part(furry(hx, hy, 17, 14, 0.25, Math.PI - 0.25, 7, 2.6 + g * 0.5), MIST, { cx: hx, cy: hy, r: 20, lightX: -0.2, lightY: -0.55 });
  P.part(ellipse(hx, hy + 7, 10, 5.5), CLOUD, { cx: hx, cy: hy + 6, r: 10, lightX: 0, lightY: -0.8, noInnerLine: true });
  // remolino en la frente
  const sw: Pt[] = [];
  for (let k = 0; k <= 12 + g * 2; k++) {
    const an = k * 0.5 + t * 0.6;
    const r = 3.6 + g * 0.5 - k * 0.25;
    sw.push([hx + Math.cos(an) * r, hy - 8 + Math.sin(an) * r * 0.8]);
  }
  P.line(sw, SWIRL);

  eyes(P, p, [hx - 8, hx + 8], hy, IRIS_A, 1, undefined, FIERCE[g], SAIL[0]);
  P.part(ellipse(hx, hy + 4.5, 1.8, 1.2), ['#4a5a70', '#6a7a90'], { cx: hx, cy: hy + 4, r: 2 });
  P.line([[hx - 2.5, hy + 7], [hx - 1, hy + 8], [hx, hy + 7], [hx + 1, hy + 8], [hx + 2.5, hy + 7]], '#3a3a4a');
  if (g < 2) {
    P.dot(hx - 14, hy + 4, CHEEK, 3, 1.2);
    P.dot(hx + 11, hy + 4, CHEEK, 3, 1.2);
  }
  hearts(pc, p, hx, hy - g * 4);
};

const MAKERS: Record<Exclude<EggColor, 'fire'>, Beast> = { water, electric, stone, plant, wind };
/** Formas de cada bestia: [cría, joven, adulto]. */
export const BEASTS = Object.fromEntries(Object.entries(MAKERS).map(([k, make]) => [k, [0, 1, 2].map(make)])) as Record<Exclude<EggColor, 'fire'>, Form[]>;
