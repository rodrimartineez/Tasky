import { auraFx } from './aura';
import { ellipse, furry, heart, PixelCanvas, tri, tube, type Ramp } from './pixel';
import { BEASTS, ELEMENT_AURAS, runOf } from './beasts';

/**
 * Formas de la bestia. Cada una dibuja un fotograma en el instante `t` (segundos) sobre un PixelCanvas.
 * Coordenadas en el espacio de diseño de 96×96; el suelo está en y = 86.
 */


export interface FormState {
  /** 0–1: lo cerca que está de la siguiente etapa (grietas del huevo, brillo). */
  progress?: number;
  /** Segundos desde el último toque en la pantalla (Infinity si no lo han tocado). */
  poke?: number;
  /** Nivel de aura de la forma final (0–5), que sube con la racha. */
  aura?: number;
  /** Color del huevo (qué bestia saldrá). */
  egg?: EggColor;
  /** Sin partículas sueltas alrededor (burbujas, chispas, hojas, ráfagas): para el sprite de las partidas. */
  still?: boolean;
  /** Fase de la carrera (0–1) en los fotogramas de movimiento de las partidas; sin ella, en reposo. */
  run?: number;
}

export type Form = (pc: PixelCanvas, t: number, s: FormState) => void;

/** Pulso de latido: dos golpes cada 1,4 s. */
const beat = (t: number) => {
  const p = t % 1.4;
  return Math.max(0, 1 - Math.abs(p - 0.1) * 14) + 0.6 * Math.max(0, 1 - Math.abs(p - 0.32) * 14);
};

/** Cáscara y marcas de cada huevo: una por bestia (fuego, agua, electricidad, piedra, planta y viento). */
export const EGG_COLORS = {
  fire: {
    shell: ['#3a1410', '#6e2a1c', '#a8482a', '#d8784a', '#f2b07a', '#ffe0b8'],
    spot: ['#4a0a04', '#8c1a08', '#d23a10', '#ff7a1e', '#ffc04a'],
  },
  water: {
    shell: ['#10243e', '#244c78', '#4a80b4', '#86b8de', '#c4e2f6', '#f0faff'],
    spot: ['#06204a', '#0e4690', '#1e78d0', '#56b0f2', '#a8e0ff'],
  },
  electric: {
    shell: ['#2e2614', '#5e5028', '#948040', '#c8b46a', '#eedc9e', '#fff8dc'],
    spot: ['#4a3200', '#9a6c00', '#e8a800', '#ffe03a', '#fffbb0'],
  },
  stone: {
    shell: ['#22180f', '#46321f', '#6e5236', '#987652', '#c0a07a', '#e2cca8'],
    spot: ['#1a120a', '#3a2a1a', '#5e4630', '#82684a'],
  },
  plant: {
    shell: ['#1c2a14', '#3a5426', '#628040', '#92b064', '#c4da98', '#eef6d0'],
    spot: ['#0c2a0a', '#1a5214', '#2e8424', '#5cb840', '#a8e070'],
  },
  wind: {
    shell: ['#5a6474', '#8a96a8', '#b6c2d2', '#dae4ee', '#f0f6fb', '#ffffff'],
    spot: ['#3c5a70', '#5e8aa4', '#8cbcd4', '#c2e6f2'],
  },
} satisfies Record<string, { shell: Ramp; spot: Ramp }>;
export type EggColor = keyof typeof EGG_COLORS;
const CRACK = '#2a120c';
const INSIDE: Ramp = ['#160806'];

type Pt = readonly [number, number];
/** Aleatorio con semilla: las grietas salen siempre iguales. */
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

/** Línea por donde se abre la tapa al final: quebrada e irregular, más alta por la izquierda. */
const RING: Pt[] = (() => {
  const rnd = seeded(7);
  const pts: Pt[] = [];
  for (let x = -20; x < 21; x += 1.4 + rnd() * 2.4) pts.push([x, -7 + x * 0.08 + (rnd() - 0.5) * 4.5]);
  pts.push([21, -5.5]);
  return pts;
})();
const ringY = (x: number) => {
  const i = RING.findIndex((q) => q[0] >= x);
  if (i <= 0) return RING[Math.max(0, i)][1];
  const [a, b] = [RING[i - 1], RING[i]];
  return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
};

/** Grieta que avanza a trompicones desde (x, y) en la dirección `ang`, sin cruzar nunca la línea de la tapa. */
const walk = (x: number, y: number, ang: number, len: number, rnd: () => number): Pt[] => {
  const pts: Pt[] = [[x, y]];
  let a = ang;
  for (let d = 0; d < len; ) {
    const step = 0.9 + rnd() * 1.6;
    a += (rnd() - 0.5) * 1.3 + (ang - a) * 0.35;
    const nx = x + Math.cos(a) * step;
    const ny = y + Math.sin(a) * step;
    if (ny < ringY(nx) + 2) break;
    x = nx;
    y = ny;
    d += step;
    pts.push([x, y]);
  }
  return pts;
};

/** Grietas en el orden en que aparecen: nacen en los laterales y se ramifican hacia el centro y abajo. */
const CRACKS: { from: number; pts: Pt[] }[] = (() => {
  const rnd = seeded(31);
  const list: { from: number; pts: Pt[] }[] = [];
  const add = (from: number, x: number, y: number, ang: number, len: number, branches: number) => {
    const pts = walk(x, y, ang, len, rnd);
    list.push({ from, pts });
    for (let b = 0; b < branches && pts.length > 3; b++) {
      const at = pts[1 + Math.floor(rnd() * (pts.length - 2))];
      const side = rnd() > 0.5 ? 1 : -1;
      list.push({ from: from + 0.1 + b * 0.05, pts: walk(at[0], at[1], ang + side * (0.7 + rnd() * 0.5), len * 0.45, rnd) });
    }
  };
  add(0.15, -16.8, 3, 0.15, 13, 2);
  add(0.3, 16.6, 8, Math.PI - 0.2, 12, 2);
  add(0.45, -13.5, 14, -0.25, 9, 1);
  add(0.55, 13.8, 0, Math.PI + 0.1, 8, 1);
  return list;
})();

interface Marker {
  shape: (pts: Pt[], ramp: Ramp, r?: number) => void;
  blob: (dx: number, dy: number, a: number, b: number, r: number, ramp?: Ramp) => void;
  stroke: (pts: Pt[], hex: string) => void;
  dot: (dx: number, dy: number, hex: string, w?: number, h?: number) => void;
  spot: Ramp;
  t: number;
}

/** Llama en punta hacia arriba con base redonda, centrada en (x, y). */
const flame = (x: number, y: number, w: number, h: number, lean: number): Pt[] =>
  Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2;
    const up = Math.sin(a) < 0;
    const k = up ? Math.pow(-Math.sin(a), 1.6) : 0;
    return [x + Math.cos(a) * w * (1 - k * 0.85) + lean * k * h, y + Math.sin(a) * (up ? h : w * 0.8)] as Pt;
  });
/** Onda horizontal de `x0` a `x1` a la altura `y`. */
const wave = (x0: number, x1: number, y: number, amp: number, ph: number): Pt[] =>
  Array.from({ length: Math.ceil((x1 - x0) / 1.5) + 1 }, (_, i) => [x0 + i * 1.5, y + Math.sin((x0 + i * 1.5) * 0.45 + ph) * amp] as Pt);
/** Espiral de viento. */
const swirl = (x: number, y: number, r: number, turns: number, dir: number): Pt[] =>
  Array.from({ length: 30 }, (_, i) => {
    const u = i / 29;
    const a = dir * u * turns * Math.PI * 2;
    return [x + Math.cos(a) * r * (1 - u * 0.8), y + Math.sin(a) * r * 0.7 * (1 - u * 0.8)] as Pt;
  });

const MARKS: Record<EggColor, (m: Marker) => void> = {
  // Fuego: lenguas de llama que suben desde la base y ascuas que laten.
  fire: ({ shape, dot, spot, t }) => {
    shape(flame(-7, 13, 6, 15, 0.25), spot, 6);
    shape(flame(6, 15, 5, 12, -0.2), spot, 5);
    shape(flame(-1, 17, 4, 8, 0.1), spot.slice(2), 4);
    shape(flame(10, -6, 2.6, 6, -0.1), spot, 3);
    shape(flame(-11, -4, 2.2, 5, 0.2), spot, 3);
    const glow = 0.5 + 0.5 * Math.sin(t * 3);
    for (const [x, y, ph] of [[-4, -12, 0], [5, -15, 2], [1, -3, 4], [-13, 8, 1]] as const)
      dot(x, y, Math.sin(t * 3 + ph) > 0 ? '#ffd26a' : '#ff8a2a', glow > 0.5 ? 1.5 : 1, 1);
  },
  // Agua: olas que cruzan la cáscara y burbujas que suben.
  water: ({ stroke, blob, dot, spot, t }) => {
    for (const [y, amp, ph, hex] of [[4, 1.6, 0, spot[1]], [9, 1.8, 1.5, spot[2]], [14, 1.4, 3, spot[1]], [-2, 1.2, 4.2, spot[3]]] as const) {
      stroke(wave(-17, 17, y, amp, ph + t * 0.8), hex);
      stroke(wave(-17, 17, y + 1, amp, ph + t * 0.8), spot[0]);
    }
    blob(-3, 17, 9, 3.6, 0, spot);
    for (const [x, y0, r] of [[-9, -6, 1.6], [7, -10, 2.2], [1, -16, 1.2]] as const) {
      const y = y0 - ((t * 2 + x) % 4);
      dot(x - r, y, spot[3], r * 2, 0.6);
      dot(x - r, y + r * 1.6, spot[3], r * 2, 0.6);
      dot(x - r, y, spot[3], 0.6, r * 1.6);
      dot(x + r - 0.6, y, spot[3], 0.6, r * 1.6);
      dot(x - r + 0.8, y + 0.6, '#ffffff');
    }
  },
  // Electricidad: un rayo que cruza el huevo y parpadea, con chispas a su alrededor.
  electric: ({ shape, dot, spot, t }) => {
    const flick = Math.sin(t * 13) > 0.7 || Math.sin(t * 2.3) > 0.95;
    const bolt = flick ? [spot[2], spot[3], spot[4], '#ffffff'] : spot;
    shape([[-6, -19], [5, -19], [0, -6], [8, -6], [-6, 16], [-2, 2], [-9, 2]], bolt, 8);
    shape([[10, 4], [15, 4], [12, 10], [15, 10], [8, 18], [10, 12], [7, 12]], spot, 4);
    shape([[-14, -8], [-10, -8], [-12, -3], [-9, -3], [-15, 4], [-13, -1], [-16, -1]], spot, 3);
    for (const [x, y, ph] of [[9, -11, 0], [-11, 10, 1.7], [12, -2, 3.1], [-3, 12, 4.4]] as const)
      if (Math.sin(t * 9 + ph * 3) > 0.3) {
        dot(x, y - 1, '#fff7a0');
        dot(x - 1, y, '#fff7a0', 3, 1);
      }
  },
  // Piedra: placas de roca encajadas como un mosaico y un cristal que brilla.
  stone: ({ shape, stroke, dot, spot, t }) => {
    const plates: Pt[][] = [
      [[-15, 2], [-8, -2], [-4, 6], [-10, 12], [-16, 9]],
      [[-3, 7], [5, 4], [9, 12], [2, 19], [-6, 16]],
      [[6, -6], [14, -9], [16, 0], [10, 3]],
      [[-10, -12], [-3, -16], [1, -9], [-6, -6]],
      [[10, 8], [16, 6], [15, 14], [11, 16]],
    ];
    plates.forEach((p, i) => shape(p, i % 2 ? spot : spot.slice(1), 5));
    stroke([[-17, -1], [-12, -5], [-9, -3], [-5, -10], [0, -12]], spot[0]);
    stroke([[17, 3], [12, 5], [8, 1]], spot[0]);
    const g = 0.5 + 0.5 * Math.sin(t * 1.6);
    shape([[2, -2], [5, -7], [8, -2], [5, 3]], ['#3a1a6a', '#7040c0', '#a878f0', g > 0.6 ? '#f0e0ff' : '#d0b0ff'], 3);
    shape([[-1, 0], [1, -4], [3, 0], [1, 3]], ['#1a4a6a', '#3a8ac0', '#80d0f0'], 2);
    if (g > 0.85) dot(5, -6, '#ffffff');
  },
  // Planta: hojas que abrazan la base, una enredadera que trepa y una flor.
  plant: ({ shape, stroke, blob, dot, spot, t }) => {
    const leaf = (x: number, y: number, len: number, ang: number, w: number): Pt[] => {
      const ex = x + Math.cos(ang) * len;
      const ey = y + Math.sin(ang) * len;
      const nx = -Math.sin(ang) * w;
      const ny = Math.cos(ang) * w;
      return Array.from({ length: 12 }, (_, i) => {
        const u = i < 6 ? i / 5 : (11 - i) / 5;
        const side = i < 6 ? 1 : -1;
        const bulge = Math.sin(u * Math.PI) * side;
        return [x + (ex - x) * u + nx * bulge, y + (ey - y) * u + ny * bulge] as Pt;
      });
    };
    const sway = Math.sin(t * 1.2) * 0.08;
    shape(leaf(-2, 21, 15, -2.2 + sway, 4), spot, 6);
    shape(leaf(2, 21, 14, -0.9 - sway, 3.6), spot.slice(1), 6);
    shape(leaf(0, 21, 10, -1.6, 3), spot, 4);
    const vine: Pt[] = Array.from({ length: 24 }, (_, i) => [Math.sin(i * 0.55) * 6 - 2, 10 - i * 1.25] as Pt);
    stroke(vine, spot[1]);
    stroke(vine.map(([x, y]) => [x + 0.8, y] as Pt), spot[2]);
    shape(leaf(-6, -2, 5, -2.6, 1.6), spot.slice(1), 3);
    shape(leaf(3, -8, 5, -0.4, 1.6), spot.slice(1), 3);
    for (let i = 0; i < 5; i++) blob(9 + Math.cos((i / 5) * 6.28 + t * 0.3) * 2.2, -11 + Math.sin((i / 5) * 6.28 + t * 0.3) * 2.2, 1.6, 1.6, 0, ['#a0306a', '#e05a9a', '#ffa0c8']);
    dot(8.5, -11.5, '#ffe060', 1.5, 1.5);
  },
  // Viento: remolinos que giran despacio y plumas que se mecen.
  wind: ({ stroke, shape, spot, t }) => {
    const r = t * 0.4;
    for (const [x, y, rr, dir] of [[-5, 4, 9, 1], [8, -8, 6, -1], [6, 13, 5, 1]] as const) {
      const pts = swirl(x, y, rr, 1.4, dir).map(([px, py]) => {
        const dx = px - x;
        const dy = py - y;
        return [x + dx * Math.cos(r * dir) - dy * Math.sin(r * dir), y + dx * Math.sin(r * dir) + dy * Math.cos(r * dir)] as Pt;
      });
      stroke(pts, spot[1]);
      stroke(pts.map(([px, py]) => [px, py + 0.8] as Pt), spot[2]);
    }
    const sway = Math.sin(t * 1.5) * 1.2;
    const feather = (x: number, y: number, s: number): Pt[] => [
      [x, y - 6 * s],
      [x + 2 * s + sway * 0.3, y - 2 * s],
      [x + 1.6 * s, y + 3 * s],
      [x, y + 6 * s],
      [x - 1.6 * s, y + 3 * s],
      [x - 2 * s + sway * 0.3, y - 2 * s],
    ];
    shape(feather(-12, -9, 0.9), spot.slice(1), 3);
    shape(feather(13, 4, 0.7), spot.slice(1), 2);
    stroke(wave(-16, -4, -16, 0.8, t * 2), spot[2]);
    stroke(wave(2, 15, 19, 0.8, t * 2 + 1), spot[2]);
  },
};

export const egg: Form = (pc, t, s) => {
  const { shell: SHELL, spot: SPOT } = EGG_COLORS[s.egg ?? 'fire'];
  const p = s.progress ?? 0;
  const b = beat(t);
  const shake = p > 0.5 && Math.sin(t * 0.9) > 0.55 ? Math.sin(t * 11) * 0.05 * p : 0;
  const pk = s.poke ?? Infinity;
  const tap = pk < 0.7 ? Math.sin(pk * 26) * 0.12 * (1 - pk / 0.7) : 0;
  const wob = Math.sin(t * 1.7) * 0.05 + shake + tap;
  const cx = 48;
  const cy = 60 - b * 0.6;
  const rx = 17 + b * 0.5;
  const ry = 22 + b * 0.4;
  const rot = ([x, y]: Pt): Pt => {
    const dx = cx + x - cx;
    const dy = cy + y - 82;
    return [cx + dx * Math.cos(wob) - dy * Math.sin(wob), 82 + dx * Math.sin(wob) + dy * Math.cos(wob)];
  };
  // Tapa: a partir de 0,85 se separa y sube; por la abertura solo se ve oscuridad.
  const open = Math.max(0, (p - 0.85) / 0.15);
  const lid = open * 3.5;
  const tiltLid = open * -0.12;
  const local = (c: CanvasRenderingContext2D, extraY = 0, extraRot = 0) => {
    c.translate(cx, 82);
    c.rotate(wob);
    c.translate(-cx, -82);
    if (extraY || extraRot) {
      c.translate(cx + 6, cy - 4 - extraY);
      c.rotate(extraRot);
      c.translate(-cx - 6, -cy + 4);
    }
  };
  const ringPath = (c: CanvasRenderingContext2D, below: boolean) => {
    c.moveTo(cx - 30, cy + (below ? 30 : -30));
    for (const [x, y] of RING) c.lineTo(cx + x, cy + y);
    c.lineTo(cx + 30, cy + (below ? 30 : -30));
    c.closePath();
  };
  const shellPart = (below: boolean) => (c: CanvasRenderingContext2D) => {
    if (open > 0) {
      local(c, below ? 0 : lid, below ? 0 : tiltLid);
      ringPath(c, below);
      c.clip();
      c.beginPath();
    } else local(c);
    c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  };
  if (open > 0) pc.part((c) => (local(c), c.ellipse(cx, cy - 4, rx - 1.5, 6 + lid, 0, 0, Math.PI * 2)), INSIDE, { cx, cy, r: 8, flat: true });
  pc.part(shellPart(true), SHELL, { cx, cy, r: 21 });
  if (open > 0) pc.part(shellPart(false), SHELL, { cx, cy: cy - lid, r: 21 });

  // Marcas de cada bestia, en coordenadas del huevo (se giran con él y suben con la tapa al abrirse).
  const at = (dx: number, dy: number) => rot([dx, dy - (open > 0 && dy < ringY(dx) ? lid : 0)]);
  const shape = (pts: Pt[], ramp: Ramp, r = 4) => {
    const q = pts.map(([x, y]) => at(x, y));
    const [mx, my] = q.reduce((a, v) => [a[0] + v[0] / q.length, a[1] + v[1] / q.length], [0, 0]);
    pc.part((c) => (c.moveTo(...q[0]), q.slice(1).forEach((v) => c.lineTo(...v)), c.closePath()), ramp, { cx: mx, cy: my, r, noInnerLine: true });
  };
  const blob = (dx: number, dy: number, a: number, b: number, r: number, ramp: Ramp = SPOT) => {
    const [x, y] = at(dx, dy);
    pc.part(ellipse(x, y, a, b, wob + r), ramp, { cx: x, cy: y, r: a, noInnerLine: true });
  };
  const stroke = (pts: Pt[], hex: string) => pc.line(pts.map(([x, y]) => at(x, y)), hex);
  MARKS[s.egg ?? 'fire']({ shape, blob, stroke, dot: (dx, dy, hex, w = 1, h = 1) => pc.dot(...at(dx, dy), hex, w, h), spot: SPOT, t });
  // Grietas que crecen con el progreso; cerca de abrirse, brillan por los bordes.
  // Solo se pintan los puntos que caen dentro de la cáscara (las grietas nunca sobresalen).
  const inside = ([x, y]: Pt) => (x / (rx - 1.5)) ** 2 + (y / (ry - 1.5)) ** 2 < 1;
  const crack = (pts: readonly Pt[], frac: number, hex: string, dx = 0, dy = 0, lift = 0) => {
    const segs = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]));
    let left = segs.reduce((a, v) => a + v, 0) * frac;
    for (let i = 0; i < segs.length && left > 0; i++) {
      for (let d = 0; d <= Math.min(segs[i], left); d += 0.5) {
        const u = d / segs[i];
        const q: Pt = [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u + dx, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u + dy];
        if (!inside(q)) continue;
        const [x, y] = rot([q[0], q[1] - (q[1] < ringY(q[0]) ? lift : 0)]);
        pc.dot(x, y, hex);
      }
      left -= segs[i];
    }
  };
  for (const c of CRACKS) {
    if (p <= c.from) continue;
    const frac = Math.min(1, (p - c.from) / 0.2);
    // Borde claro debajo (la cáscara levantada) y, cerca de abrirse, un brillo cálido por encima.
    crack(c.pts, frac, SHELL[2], 0, 0.75, lid);
    if (p > 0.85) crack(c.pts, frac, '#ffb35c', 0, -0.75, lid);
    crack(c.pts, frac, CRACK, 0, 0, lid);
  }
  if (p > 0.75 && open === 0) {
    const frac = Math.min(1, (p - 0.75) / 0.1);
    crack(RING, frac, SHELL[2], 0, 0.75);
    crack(RING, frac, '#ffb35c', 0, -0.75);
    crack(RING, frac, CRACK);
  }
  const [hx, hy] = rot([-8, -13 - lid]);
  pc.dot(hx, hy, '#ffffff', 2, 1);
  pc.dot(hx - 1, hy + 1, '#ffffff', 1, 2);
};

const FOX: Ramp = ['#4a1810', '#8c2c15', '#c9461b', '#ec6a24', '#ff9442', '#ffbd73'];
const CREAM: Ramp = ['#c9977a', '#e8c9ae', '#f7e9dc', '#fffaf3'];
const SOCK: Ramp = ['#1c1016', '#36202a', '#55343a'];
/** Cabeza: sin el tono más oscuro, para que ningún moflete quede como una mancha negra. */
const FACE: Ramp = FOX.slice(1);
const EAR_IN: Ramp = ['#3b1618', '#6b2c2a', '#93473c'];
const EYE: Ramp = ['#140b10'];
const IRIS: Ramp = ['#3a1606', '#7a3410', '#c0661c', '#f2a23a'];

/** Cola tupida: gruesa en el centro y acabada en punta. Recorre una curva cuadrática entre u0 y u1 */
const bushyTail =
  (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, u0 = 0, u1 = 1, w = 10) =>
  (c: CanvasRenderingContext2D) => {
    for (let i = 0; i <= 28; i++) {
      const u = u0 + ((u1 - u0) * i) / 28;
      const x = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * cx + u * u * x1;
      const y = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * cy + u * u * y1;
      const r = Math.max(0.3, w * Math.sin(Math.PI * (0.15 + 0.85 * u)) ** 0.85);
      c.moveTo(x + r, y);
      c.arc(x, y, r, 0, Math.PI * 2);
    }
  };

/** Cría: zorrito sentado de frente. Respira, parpadea, mueve las orejas y la cola y a veces da un saltito. */
const foxCria: Form = (pc, t, s) => {
  // Al tocarlo: salto alto, ojos felices, cola a toda velocidad y corazones.
  const pk = s.poke ?? Infinity;
  const happy = pk < 1.3;
  const breath = Math.sin(t * 2.2);
  const hp = happy ? pk : (t % 7) + 1;
  const hopH = happy ? 9 : 5;
  const hop = hp < 0.45 ? Math.sin((hp / 0.45) * Math.PI) : 0;
  const land = hp > 0.45 && hp < 0.6 ? 1 - (hp - 0.45) / 0.15 : 0;
  const run = runOf(s);
  const lift = run ? run.lift : -hop * hopH + land * 1.4;
  const blink = !happy && !run && (t % 3.9 < 0.12 || (t + 1.3) % 9 < 0.1);
  const twitch = (t % 6.3 < 0.18 || (t + 2) % 11 < 0.12 ? 1 : 0) * 3;
  const sway = run ? run.c * 3 : happy ? Math.sin(pk * 22) * 1.6 : Math.sin(t * 1.9) + (t % 13 < 1.2 ? Math.sin(t * 14) * 0.8 : 0);
  // Mira a un lado y a otro de vez en cuando e inclina la cabeza con curiosidad (corriendo, hacia donde va).
  const lookPhase = t % 9;
  const look = run ? -1.2 : lookPhase > 4 && lookPhase < 5.2 ? -1.2 : lookPhase > 5.2 && lookPhase < 6.4 ? 1.2 : 0;
  const tilt = run ? -3 : Math.sin(t * 0.7) * 1.2 + look * 1.5;

  // cola (detrás): sale de la cadera derecha, se enrosca hacia arriba y acaba en punta blanca
  const tail = [55, 82 + lift, 86, 84 + lift, 80 + sway * 3, 46 + lift * 0.6] as const;
  pc.part(bushyTail(...tail), FOX, { cx: 74, cy: 66, r: 16 });
  for (const k of [0.35, 0.5]) {
    const x = (1 - k) * (1 - k) * tail[0] + 2 * (1 - k) * k * tail[2] + k * k * tail[4];
    const y = (1 - k) * (1 - k) * tail[1] + 2 * (1 - k) * k * tail[3] + k * k * tail[5];
    pc.line([[x - 2, y + 1], [x + 1, y - 1], [x + 3, y]], FOX[2]);
  }
  pc.part(bushyTail(...tail, 0.68, 1), CREAM, { cx: tail[4], cy: tail[5] + 6, r: 7, noInnerLine: true });

  // patas traseras (muslos a los lados) y cuerpo con pelo
  const by = 71 + lift + breath * 0.3;
  for (const d of [-1, 1]) pc.part(ellipse(48 + d * 11, 80 + lift, 7, 6.5), FOX, { cx: 48 + d * 11, cy: 79 + lift, r: 7 });
  pc.part(ellipse(48, by, 14, 13.5 - land), FOX, { cx: 48, cy: by, r: 15, lightX: -0.3 });
  pc.part(furry(48, by + 1, 7.5, 9.5 + breath * 0.3, 0.6, Math.PI - 0.6, 3, 2), CREAM, { cx: 48, cy: by - 2, r: 10, lightX: 0, noInnerLine: true });

  // patas delanteras: rectas, con calcetín oscuro y dedos
  for (const lx of [43, 53]) {
    const ly = lift * 0.9 + (run ? run.foot(lx < 48 ? -1 : 1) : 0);
    pc.part(tube(lx, by + 1, lx, by + 8, lx, 84 + ly, 4, 3), FOX, { cx: lx, cy: by + 4, r: 8, noInnerLine: true });
    pc.part(tube(lx, 79 + ly, lx, 82 + ly, lx, 84.5 + ly, 3.2, 3.3), SOCK, { cx: lx, cy: 81, r: 4 });
    pc.dot(lx - 1, 85 + ly, SOCK[0]);
    pc.dot(lx + 1, 85 + ly, SOCK[0]);
  }

  // cabeza
  const hx = 48 + tilt * 0.4;
  const hy = 45 + lift + breath * 0.5;
  pc.part(tri(hx - 17, hy - 6, hx - 19 - twitch * 0.3, hy - 29 + twitch, hx - 4, hy - 13), FACE, { cx: hx - 13, cy: hy - 16, r: 10 });
  pc.part(tri(hx + 17, hy - 6, hx + 19, hy - 29, hx + 4, hy - 13), FACE, { cx: hx + 12, cy: hy - 16, r: 10, lightX: 0 });
  pc.part(tri(hx - 15, hy - 9, hx - 17 - twitch * 0.3, hy - 25 + twitch, hx - 8, hy - 13), EAR_IN, { cx: hx - 13, cy: hy - 15, r: 6, noInnerLine: true });
  pc.part(tri(hx + 15, hy - 9, hx + 17, hy - 25, hx + 8, hy - 13), EAR_IN, { cx: hx + 13, cy: hy - 15, r: 6, noInnerLine: true });
  pc.part(
    (c) => {
      c.ellipse(hx, hy, 19, 15.5, 0, 0, Math.PI * 2);
      // mechones de las mejillas
      // Mismo sentido de giro en los dos lados: si uno va al revés que la cabeza, abre un agujero (la sombra negra).
      for (const d of [-1, 1]) {
        const tuft: Pt[] = [[16, 0], [24, 5], [20, 7], [23, 11], [12, 12]];
        const pts = d < 0 ? tuft.slice().reverse() : tuft;
        c.moveTo(hx + d * pts[0][0], hy + pts[0][1]);
        for (const [x, y] of pts.slice(1)) c.lineTo(hx + d * x, hy + y);
        c.closePath();
      }
    },
    // luz casi centrada para que la cara no quede con media cara en sombra
    FACE,
    { cx: hx, cy: hy, r: 22, lightX: -0.2, lightY: -0.55 },
  );
  pc.part(
    (c) => {
      c.ellipse(hx - 6.5, hy + 7, 8.5, 6.5, 0.2, 0, Math.PI * 2);
      c.moveTo(hx + 15, hy + 7);
      c.ellipse(hx + 6.5, hy + 7, 8.5, 6.5, -0.2, 0, Math.PI * 2);
    },
    CREAM,
    { cx: hx, cy: hy + 5, r: 14, lightX: 0, lightY: -0.8, noInnerLine: true },
  );
  // pelo de la frente
  pc.line([[hx - 3, hy - 12], [hx - 1, hy - 9], [hx, hy - 12], [hx + 1, hy - 9], [hx + 3, hy - 12]], FOX[5]);

  // ojos grandes, a la misma altura y separados del hocico
  for (const ex of [hx - 8.5, hx + 8.5]) {
    const ey = hy - 1;
    if (happy) {
      pc.line([[ex - 3.5, ey + 1.5], [ex - 1.5, ey - 1.5], [ex, ey - 2], [ex + 1.5, ey - 1.5], [ex + 3.5, ey + 1.5]], EYE[0]);
      continue;
    }
    if (blink) {
      pc.part((c) => c.ellipse(ex, ey + 1.5, 4, 1, 0, 0, Math.PI), EYE, { cx: ex, cy: ey, r: 4, flat: true });
      continue;
    }
    pc.part(ellipse(ex, ey, 4.3, 5.2), EYE, { cx: ex, cy: ey, r: 5, flat: true });
    const lx = ex + look;
    pc.part(ellipse(lx, ey + 1.2, 3.2, 3.6), IRIS, { cx: lx, cy: ey + 3, r: 4, lightX: 0, lightY: 0.8, noInnerLine: true });
    pc.part(ellipse(lx, ey + 0.8, 1.8, 2.4), EYE, { cx: lx, cy: ey, r: 2, flat: true, noInnerLine: true });
    pc.dot(ex - 2.4, ey - 3, '#ffffff', 2, 2);
    pc.dot(ex + 1.5, ey + 2, '#ffffff', 1, 1);
  }
  // nariz, boca y mejillas
  pc.part(ellipse(hx, hy + 4.5, 2.4, 1.6), SOCK, { cx: hx, cy: hy + 4, r: 2.4 });
  pc.dot(hx - 0.8, hy + 3.7, '#8a6470');
  pc.dot(hx - 2, hy + 7, '#5a2a2a', 1.2, 1);
  pc.dot(hx + 1, hy + 7, '#5a2a2a', 1.2, 1);
  pc.dot(hx - 15, hy + 4, '#ff8a8a', 3, 1.2);
  pc.dot(hx + 12, hy + 4, '#ff8a8a', 3, 1.2);
  if (happy) {
    for (const [i, x0] of [[0, hx - 20], [1, hx + 18]] as const) {
      const u = Math.max(0, pk - i * 0.25);
      if (u <= 0 || u > 1) continue;
      heart(pc, x0 + Math.sin(u * 9) * 1.5, hy - 14 - u * 16);
    }
  }
};

// ─── Rama Fuego: cría → Ascuín (7 días) → Dracoígneo (30 días). Después, la racha solo hace crecer el aura. ───
// Siempre un zorro con una sola cola: el fuego nace de su cuerpo (orejas, cola, collar), no se le pega encima.

const FIRE: Ramp = ['#6e1406', '#b52a0a', '#e8551a', '#ff8a2a', '#ffc04a', '#fff0a8'];
const BLUE_FIRE: Ramp = ['#0c1a5a', '#1a3cae', '#2f7ae8', '#5cb4ff', '#a8e0ff', '#f0fbff'];
const PURPLE_FIRE: Ramp = ['#2a0a4a', '#5a1a9a', '#8a3ad8', '#b46cff', '#dcb0ff', '#f8eeff'];
const WHITE_FIRE: Ramp = ['#6a6a80', '#a8a8c0', '#d4d4e8', '#ececf8', '#f8f8ff', '#ffffff'];
const EMBER_FUR: Ramp = ['#3e0f0a', '#7c1f12', '#b83216', '#e2541c', '#ff7d32', '#ffad62'];
const GOLD_IRIS: Ramp = ['#5a2a02', '#a65a06', '#f0a020', '#ffe070'];

type Fn = (c: CanvasRenderingContext2D) => void;

/** Rampa intermedia entre dos (por tono, del oscuro al claro), para transiciones de color suaves. */
const blend = (a: Ramp, b: Ramp, u: number): Ramp =>
  b.map((hex, i) => {
    const ha = a[Math.round((i / (b.length - 1)) * (a.length - 1))];
    const ch = (h: string, p: number) => parseInt(h.slice(p, p + 2), 16);
    return '#' + [1, 3, 5].map((p) => Math.round(ch(ha, p) * (1 - u) + ch(hex, p) * u).toString(16).padStart(2, '0')).join('');
  });

const YOUNG_FUR: Ramp = blend(FOX, EMBER_FUR, 0.45);
const OBSIDIAN: Ramp = ['#140a14', '#2c1824', '#4a2a36', '#6e424c'];

/**
 * Aura de la forma final: una gran llama detrás del zorro que aparece con la racha y cambia de color
 * (rojo → azul → morado → blanco). Sus propias llamas (orejas y cola) toman el mismo color.
 */
const AURA_LEVELS = ['Sin aura', 'Fuego rojo', 'Fuego azul', 'Fuego morado', 'Fuego blanco'] as const;
const AURA_FIRE = [FIRE, FIRE, BLUE_FIRE, PURPLE_FIRE, WHITE_FIRE];
/** Color del resplandor de fondo por nivel de aura (lo pinta la pantalla, no el sprite). */
const AURA_GLOW = ['', '255,110,40', '80,160,255', '170,90,255', '235,235,255'] as const;

/**
 * Llama de una pieza con varias puntas que se mueven por separado, como un fuego de verdad. Sale de (x, y) hacia
 * `ang` (0 = arriba) con ancho de base `w` y alto `h`.
 */
const blaze =
  (x: number, y: number, w: number, h: number, ang: number, t: number, ph: number): Fn =>
  (c) => {
    const f = (o: number, sp: number) => 1 + 0.16 * Math.sin(t * sp + ph + o) + 0.07 * Math.sin(t * sp * 2.6 + ph * 1.7 + o);
    const sw = Math.sin(t * 4.2 + ph) * w * 0.35;
    // puntos en el marco local: x a la derecha, y hacia arriba (negativo)
    const P: Pt[] = [
      [-w, 0],
      [-w * 0.62 + sw * 0.4, -h * 0.55 * f(0, 7)],
      [-w * 0.28 + sw * 0.5, -h * 0.36],
      [sw, -h * f(1.7, 6)],
      [w * 0.3 + sw * 0.5, -h * 0.4],
      [w * 0.6 + sw * 0.4, -h * 0.66 * f(3.1, 8)],
      [w, 0],
    ];
    const [ux, uy, sx, sy] = [Math.sin(ang), -Math.cos(ang), Math.cos(ang), Math.sin(ang)];
    const g = ([a, b]: Pt): Pt => [x + sx * a - ux * b, y + sy * a - uy * b];
    const q = (ctrl: Pt, to: Pt) => {
      const [cx, cy] = g(ctrl);
      const [tx, ty] = g(to);
      c.quadraticCurveTo(cx, cy, tx, ty);
    };
    c.moveTo(...g(P[0]));
    q([-w * 1.05, -h * 0.3], P[1]);
    q([-w * 0.42, -h * 0.4], P[2]);
    q([-w * 0.15, -h * 0.55], P[3]);
    q([w * 0.18, -h * 0.55], P[4]);
    q([w * 0.45, -h * 0.45], P[5]);
    q([w * 1.05, -h * 0.32], P[6]);
    c.arc(x, y, w, ang, ang + Math.PI);
    c.closePath();
  };

/** Lengua de fuego orgánica con ondas que ascienden desde la base hasta una punta afilada. */
const realFlame =
  (x: number, y: number, w: number, h: number, lean: number, t: number, ph: number): Fn =>
  (c) => {
    const N = 12;
    const dx = (u: number) =>
      lean * Math.sin(u * Math.PI * 0.72) +
      Math.sin(u * 6.5 - t * 8.5 + ph) * w * 0.34 * u +
      Math.sin(u * 12 - t * 13 + ph * 1.7) * w * 0.14 * u * u;
    const hw = (u: number) =>
      w *
      Math.pow(Math.max(0, 1 - u), 0.78) *
      (0.65 + 0.55 * Math.sin(Math.min(1, u * 3.2) * Math.PI * 0.5)) *
      (1 + 0.12 * Math.sin(u * 10 - t * 10 + ph));
    const right: Pt[] = [];
    const left: Pt[] = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const cx = x + dx(u);
      const cy = y - u * h;
      const r = hw(u);
      right.push([cx + r, cy]);
      left.push([cx - r, cy]);
    }
    c.moveTo(left[0][0], left[0][1]);
    c.quadraticCurveTo(x, y + w * 0.45, right[0][0], right[0][1]);
    for (let i = 1; i <= N; i++) c.lineTo(right[i][0], right[i][1]);
    for (let i = N - 1; i >= 0; i--) c.lineTo(left[i][0], left[i][1]);
    c.closePath();
  };

interface FireStage {
  /** Escala respecto a la cría (desde el suelo). */
  k: number;
  fur: Ramp;
  /** Parte final de las orejas que ya es fuego. */
  burn: number;
  /** Collar alrededor del cuello ('young' o 'royal'). */
  ruff: 'young' | 'royal';
  /** Postura erguida: más alto, pecho fuera, cabeza alta y la cola levantada detrás. Lleva aura. */
  proud: boolean;
  /** 0 = ojos de cría, 1 = ojos rasgados de adulto. */
  fierce: number;
  embers: number;
}

const STAGES: Record<'joven' | 'adulto', FireStage> = {
  joven: { k: 1.06, fur: YOUNG_FUR, burn: 0.34, ruff: 'young', proud: false, fierce: 0.45, embers: 6 },
  adulto: { k: 1.12, fur: EMBER_FUR, burn: 0.44, ruff: 'royal', proud: true, fierce: 0.85, embers: 10 },
};

const fireFox =
  (st: FireStage): Form =>
  (pc, t, s) => {
    const { k } = st;
    const face = st.fur.slice(1);
    const aura = st.proud ? Math.max(0, Math.min(AURA_LEVELS.length - 1, Math.round(s.aura ?? 0))) : 0;
    const pk = s.poke ?? Infinity;
    const happy = pk < 1.3;
    // Al tocarlo, el fuego se aviva.
    const flare = happy ? 1 + 0.5 * (1 - pk / 1.3) : 1;
    // Se dibuja en el espacio de la cría y se escala desde el suelo.
    const S =
      (f: Fn): Fn =>
      (c) => {
        c.translate(48, 86);
        c.scale(k, k);
        c.translate(-48, -86);
        f(c);
      };
    const X = (x: number) => 48 + (x - 48) * k;
    const Y = (y: number) => 86 - (86 - y) * k;
    const dot = (x: number, y: number, hex: string, w = 1, h = 1) => pc.dot(X(x), Y(y), hex, w * k, h * k);
    const line = (pts: Pt[], hex: string) => pc.line(pts.map(([x, y]) => [X(x), Y(y)] as const), hex);
    const poly =
      (pts: Pt[]): Fn =>
      (c) => {
        c.moveTo(...pts[0]);
        for (const q of pts.slice(1)) c.lineTo(...q);
        c.closePath();
      };
    /** Llama realista: silueta de varias puntas y, dentro, un núcleo más claro. */
    const fire = (x: number, y: number, w: number, h: number, ang: number, ph: number, ramp: Ramp, glow = 0.75) => {
      const hh = h * flare;
      const opts = { cx: x + Math.sin(ang) * hh * 0.15, cy: y - Math.cos(ang) * hh * 0.15, r: hh * glow, lightX: 0, lightY: 0, noInnerLine: true };
      pc.part(S(blaze(x, y, w, hh, ang, t, ph)), ramp, opts);
      pc.part(S(blaze(x, y, w * 0.55, hh * 0.6, ang, t, ph + 1.3)), ramp.slice(3), { ...opts, r: hh * glow * 0.6 });
    };
    /** Fuego realista ascendente en 3 capas (exterior, cuerpo vivo y núcleo incandescente). */
    const realFire = (x: number, y: number, w: number, h: number, lean: number, ph: number, ramp: Ramp) => {
      const hh = h * flare;
      const opts = { cx: x + lean * 0.3, cy: y - hh * 0.45, r: hh * 0.65, lightX: 0, lightY: 0, noInnerLine: true };
      pc.part(S(realFlame(x, y, w, hh, lean, t, ph)), ramp.slice(0, 4), opts);
      pc.part(S(realFlame(x, y, w * 0.72, hh * 0.8, lean * 0.9, t, ph + 0.9)), ramp.slice(2, 5), { ...opts, r: hh * 0.5 });
      pc.part(S(realFlame(x, y, w * 0.4, hh * 0.52, lean * 0.75, t, ph + 1.8)), ramp.slice(4), { ...opts, r: hh * 0.35 });
    };
    const breath = Math.sin(t * 2);
    const hp = happy ? pk : (t % 8) + 1;
    const hop = hp < 0.45 ? Math.sin((hp / 0.45) * Math.PI) : 0;
    const land = hp > 0.45 && hp < 0.6 ? 1 - (hp - 0.45) / 0.15 : 0;
    const run = runOf(s);
    const lift = run ? run.lift : -hop * (happy ? 7 : 3) + land;
    const blink = !happy && !run && (t % 4.3 < 0.12 || (t + 1.7) % 10 < 0.1);
    const twitch = (t % 6.7 < 0.16 ? 1 : 0) * 2.5;
    const sway = run ? run.c * 3 : Math.sin(t * 1.5) * (happy ? 2 : 1);
    const lookPhase = t % 10;
    const look = run ? -1.5 : lookPhase > 5 && lookPhase < 6.3 ? -1 : lookPhase > 6.3 && lookPhase < 7.6 ? 1 : 0;
    const rise = st.proud ? 3.8 : 1.5;
    const by = 70 - rise + lift + breath * 0.4;
    const hx = 48 + look * 1.2 + Math.sin(t * 0.6) * 0.6;
    const hy = 45 - rise * 1.3 + lift + breath * 0.6;
    const auraFire = AURA_FIRE[aura];
    const fireRamp = FIRE;

    // Aura: llamas orgánicas ascendentes detrás del zorro desde la altura de las piernas, nunca desde el suelo.
    if (aura > 0) {
      auraFx(pc, t, aura, 'fire', auraFire, s.still);
      pc.part(S(ellipse(48, 63 + lift * 0.4, 17 + aura, 16 + aura)), auraFire.slice(1, 4), {
        cx: 48,
        cy: 61 + lift * 0.4,
        r: 18 + aura,
        lightX: 0,
        lightY: 0,
        noInnerLine: true,
      });
      const n = 7 + (aura > 2 ? 2 : 0);
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1) - 0.5;
        const lick = Math.max(0, Math.sin(t * (4.1 + (i % 3) * 0.8) + i * 1.9));
        const bx = 48 + u * (38 + aura * 2.5);
        const by0 = 70 + lift * 0.4 + Math.abs(u) * 4;
        const lean = u * 16;
        const h = (36 + aura * 4) * (1 - Math.abs(u) * 0.34) + lick * 9;
        realFire(bx, by0, 7.8 + (1 - Math.abs(u)) * 2.4, h, lean, i * 0.85, auraFire);
      }
      if (!s.still) {
        for (let i = 0; i < 4 + aura; i++) {
          const ph = (t * (0.65 + (i % 3) * 0.12) + i * 0.23) % 1;
          const wx = 48 + Math.sin(i * 4.7) * (20 + aura * 2) + Math.sin(t * 4 + i) * 2;
          const wy = 54 - ph * (36 + aura * 3);
          pc.part(S(realFlame(wx, wy, 1.5 * (1 - ph * 0.4), 4.2 * (1 - ph * 0.3), Math.sin(t + i) * 1.5, t, i)), auraFire.slice(3), {
            cx: wx,
            cy: wy - 2,
            r: 3,
            lightX: 0,
            lightY: 0,
            noInnerLine: true,
          });
        }
      }
    }

    // Cola: en joven sigue con punta blanca y llamas; en adulto forma una sola silueta de pelaje que arde en tres lenguas de fuego con transición dentada.
    if (st.proud) {
      const sw = sway * 2.2;
      const f1 = Math.sin(t * 6.4) * 1.4;
      const f2 = Math.sin(t * 7.8 + 1.5) * 1.1;
      const f3 = Math.sin(t * 7.1 + 3.1) * 1;
      const fh = flare;
      const tailOutline: Fn = (c) => {
        c.moveTo(53, 83 + lift);
        c.quadraticCurveTo(72, 85.5 + lift, 82, 74.5 + lift);
        c.quadraticCurveTo(86.5, 62.5 + lift * 0.85, 82 + sw * 0.4, 48 + lift * 0.7);
        // Lengua derecha rizada hacia fuera.
        c.quadraticCurveTo(85.5 + sw * 0.7 + f2, 43 + lift * 0.65, 84 + sw * 0.8 + f2, 37 - (fh - 1) * 4 + lift * 0.6);
        c.quadraticCurveTo(81.5 + sw * 0.7, 42 + lift * 0.65, 80 + sw * 0.65, 43 + lift * 0.65);
        // Gran aguja central en S hasta la base-media de las orejas.
        c.bezierCurveTo(
          83.5 + sw * 0.8 + f1 * 0.5,
          36 + lift * 0.6,
          74.5 + sw * 0.9 - f1 * 0.4,
          30 + lift * 0.55,
          78 + sw + f1,
          23 - (fh - 1) * 5 + lift * 0.5,
        );
        c.bezierCurveTo(
          71.5 + sw * 0.8 + f1 * 0.3,
          28 + lift * 0.55,
          73 + sw * 0.7 - f1 * 0.4,
          36 + lift * 0.6,
          73.5 + sw * 0.6,
          41 + lift * 0.65,
        );
        // Lengua izquierda junto a la mejilla.
        c.quadraticCurveTo(70.5 + sw * 0.5 + f3, 40 + lift * 0.65, 68.5 + sw * 0.5 + f3, 37 - (fh - 1) * 3 + lift * 0.6);
        c.quadraticCurveTo(68 + sw * 0.35, 45 + lift * 0.7, 69 + sw * 0.2, 53 + lift * 0.75);
        c.quadraticCurveTo(64, 65 + lift * 0.9, 54, 71 + lift);
        c.closePath();
      };
      const clipped =
        (inner: Fn): Fn =>
        (c) => {
          tailOutline(c);
          c.clip();
          c.beginPath();
          inner(c);
        };
      const TAIL_GRADIENT: Ramp = ['#2a0907', '#4a110b', '#701b0f', '#9e2a13', '#ce4218', '#f46c1e', '#ff982a', '#ffc644', '#ffeb8a', '#fffbe0'];
      const hxT = 77 + sw * 0.55;
      const hyT = 42.5 + lift * 0.65 + Math.sin(t * 6.5) * 0.7;

      // 1) Silueta única con degradado térmico difuminado desde rojo más oscuro y aclarado más arriba.
      pc.part(S(tailOutline), TAIL_GRADIENT, { cx: X(hxT), cy: Y(hyT), r: 20.5 * k, lightX: 0, lightY: 0, dither: 3.2 });

      // 2) Cinta luminosa interior que extiende el brillo difuminado hacia la aguja central en S.
      pc.part(
        S(
          clipped(
            tube(
              hxT,
              hyT + 2,
              76.2 + sw * 0.75 - f1 * 0.2,
              35.5 + lift * 0.6,
              77.6 + sw * 0.95 + f1 * 0.6,
              28 - (fh - 1) * 3.5 + lift * 0.52,
              4.1,
              1.4,
            ),
          ),
        ),
        ['#ff9428', '#ffc43e', '#ffea80', '#fffbe0'],
        { cx: X(hxT), cy: Y(hyT - 2), r: 12 * k, lightX: 0, lightY: 0, noInnerLine: true, dither: 3.2 },
      );

      // 3) Chispas nítidas alrededor de las puntas de la llama.
      if (!s.still) {
        for (const [i, [ox, oy, sp, col]] of (
          [
            [-11, 21, 0.7, '#ff8a2a'],
            [-7, 11, 0.9, '#fff4b0'],
            [3, 4, 0.85, '#ff8a2a'],
            [8, 12, 1.0, '#fff4b0'],
            [11, 23, 0.75, '#ff8a2a'],
          ] as const
        ).entries()) {
          const ph = (t * sp + i * 0.21) % 1;
          dot(77.5 + sw + ox + Math.sin(t * 4 + i * 2) * 1.2, 19 + lift * 0.5 + oy - ph * 9, col, 1.3, 1.3);
        }
      }
    } else {
      const tl: [number, number, number, number, number, number] = [55, 81 + lift, 89, 80 + lift, 82 + sway * 3, 38 + lift * 0.6];
      const tailW = 10.6;
      pc.part(S(bushyTail(...tl, 0, 1, tailW)), st.fur, { cx: (tl[0] + tl[4]) / 2, cy: 62, r: 16 });
      pc.part(S(bushyTail(...tl, 0.7, 1, tailW)), blend(st.fur, CREAM, 0.35), { cx: tl[4], cy: tl[5] + 4, r: 9, noInnerLine: true });
      pc.part(S(bushyTail(...tl, 0.76, 1, tailW)), blend(st.fur, CREAM, 0.7), { cx: tl[4], cy: tl[5] + 4, r: 8.5, noInnerLine: true });
      pc.part(S(bushyTail(...tl, 0.82, 1, tailW)), CREAM, { cx: tl[4], cy: tl[5] + 4, r: 8, noInnerLine: true });
      const ang = Math.atan2(tl[4] - tl[2], -(tl[5] - tl[3]));
      fire(tl[4] - Math.sin(ang) * 3, tl[5] + Math.cos(ang) * 3, 5.2, 15, ang, 0, fireRamp);
    }

    // Manto ígneo tras los hombros (solo forma final) + llamas de los hombros.
    if (st.proud) {
      for (const d of [-1, 1]) {
        const mPts: Pt[] = [
          [hx + d * 6, hy + 12],
          [hx + d * 19, hy + 10],
          [hx + d * 24, hy + 17],
          [hx + d * 16, hy + 20],
          [hx + d * 20, hy + 25],
          [hx + d * 8, hy + 24],
        ];
        pc.part(S(poly(d < 0 ? mPts.slice().reverse() : mPts)), st.fur, { cx: hx + d * 14, cy: hy + 17, r: 12 });
        fire(hx + d * 15, hy + 11, 3.4, 10.5, d * 0.55, d * 1.9, fireRamp);
      }
    }

    // Muslos, cuerpo, pecho y patas.
    for (const d of [-1, 1]) pc.part(S(ellipse(48 + d * 11, 79 + lift, 7.5 + (st.proud ? 0.5 : 0), 7)), st.fur, { cx: 48 + d * 11, cy: 78 + lift, r: 7.5 });
    pc.part(S(ellipse(48, by, st.proud ? 13 : 13.5, 14 + rise - land)), st.fur, { cx: 48, cy: by, r: 15, lightX: -0.3 });
    pc.part(S(furry(48, by + 1, 7.8, 10.5 + rise + breath * 0.3, 0.6, Math.PI - 0.6, st.proud ? 4 : 3, 2.4)), CREAM, {
      cx: 48,
      cy: by - 3,
      r: 11,
      lightX: 0,
      noInnerLine: true,
    });
    if (st.proud) {
      pc.part(
        S(poly([[48, by - 6], [51.5, by - 1], [48, by + 4], [44.5, by - 1]])),
        fireRamp.slice(2),
        { cx: 48, cy: by - 1, r: 4.5, lightX: 0, lightY: 0, noInnerLine: true },
      );
    }
    for (const lx of [43, 53]) {
      const d = lx < 48 ? -1 : 1;
      const ly = lift * 0.9 + (run ? run.foot(d) : 0);
      pc.part(S(tube(lx, by, lx, by + 8, lx, 84 + ly, 4, 3.2)), st.fur, { cx: lx, cy: by + 4, r: 8, noInnerLine: true });
      if (st.proud) {
        pc.part(S(tube(lx, 73 + ly, lx, 80 + ly, lx, 84.5 + ly, 3.6, 3.7)), OBSIDIAN, { cx: lx, cy: 79, r: 5 });
        line([[lx - 2.6, 74.5 + ly], [lx, 75.5 + ly], [lx + 2.6, 74.5 + ly]], fireRamp[4]);
        fire(lx + d * 2.5, 75.5 + ly, 1.8, 6.2, d * 0.65, lx, fireRamp);
      } else {
        pc.part(S(tube(lx, 77 + ly, lx, 81 + ly, lx, 84.5 + ly, 3.3, 3.5)), SOCK, { cx: lx, cy: 80, r: 4 });
        line([[lx - 2.2, 77.5 + ly], [lx + 2.2, 77.5 + ly]], fireRamp[3]);
      }
      for (const cx of [lx - 1.8, lx, lx + 1.8]) dot(cx, 84.4 + ly, '#e8dccf', 0.8, 0.8);
    }

    // Collar de pelo largo: en joven ya tiene un collar crema; en adulto, melena real en capas.
    if (st.ruff === 'young') {
      pc.part(S(furry(hx, hy + 13.5, 14.5, 5.2, 0.08, Math.PI - 0.08, 7, 3)), CREAM, { cx: hx, cy: hy + 11, r: 15, lightX: -0.2 });
      for (const d of [-1, 1]) {
        const tuft: Pt[] = [[13, 9], [19, 12], [15, 16], [11, 14]];
        pc.part(S(poly((d < 0 ? tuft.slice().reverse() : tuft).map(([x, y]) => [hx + d * x, hy + y]))), fireRamp.slice(1, 5), {
          cx: hx + d * 15,
          cy: hy + 12,
          r: 5,
          noInnerLine: true,
        });
      }
    } else {
      pc.part(S(furry(hx, hy + 13.5, 17.5, 7, 0.05, Math.PI - 0.05, 9, 4.5)), st.fur, { cx: hx, cy: hy + 11, r: 18, lightX: -0.3 });
      pc.part(S(furry(hx, hy + 12.5, 15, 5.5, 0.1, Math.PI - 0.1, 7, 3.8)), CREAM, { cx: hx, cy: hy + 10, r: 15, lightX: 0, noInnerLine: true });
    }

    // Cuernos curvos de obsidiana detrás de la llama coronaria (solo adulto).
    if (st.proud) {
      for (const d of [-1, 1]) {
        pc.part(S(tube(hx + d * 5.5, hy - 10, hx + d * 10, hy - 16, hx + d * 11, hy - 22, 2.3, 0.9)), OBSIDIAN, {
          cx: hx + d * 8,
          cy: hy - 16,
          r: 6,
        });
        line([[hx + d * 6.5, hy - 12], [hx + d * 9.5, hy - 16.5], [hx + d * 10.8, hy - 20.5]], OBSIDIAN[3]);
      }
    }
    // Penacho de llama en la coronilla (en joven y adulto).
    fire(hx, hy - 13.5, st.proud ? 3.5 : 2.6, st.proud ? 11.5 : 8, sway * 0.04, 1.8, fireRamp);

    // Orejas: más largas y con más fuego al evolucionar.
    const earH = st.proud ? 32 : 31.5;
    for (const d of [-1, 1]) {
      const tw = d < 0 ? twitch : 0;
      const base1: Pt = [hx + d * 16, hy - 5];
      const tip: Pt = [hx + d * (18.5 + tw * 0.3), hy - earH + tw];
      const base2: Pt = [hx + d * 4, hy - 12];
      pc.part(S(tri(...base1, ...tip, ...base2)), face, { cx: hx + d * 12, cy: hy - 16, r: 10, lightX: d < 0 ? -0.45 : 0 });
      pc.part(S(tri(hx + d * 14, hy - 8, tip[0], tip[1] + 5, hx + d * 8, hy - 12)), EAR_IN, {
        cx: hx + d * 12,
        cy: hy - 14,
        r: 6,
        noInnerLine: true,
      });
      const u = 1 - st.burn;
      const lerp = (a: Pt, b: Pt): Pt => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
      pc.part(S(tri(...lerp(base1, tip), ...tip, ...lerp(base2, tip))), fireRamp, {
        cx: tip[0],
        cy: tip[1] + 3,
        r: 5,
        lightX: 0,
        lightY: 0,
        noInnerLine: true,
      });
      fire(tip[0], tip[1] + 2.5, st.proud ? 2.4 : 2.1, st.proud ? 8 : 7, d * 0.16, d * 3, fireRamp);
    }

    // Cabeza: menos redonda y con mechones más afilados en joven y adulto.
    const hr = 18.5 - st.fierce * 2.4;
    pc.part(
      S((c) => {
        c.ellipse(hx, hy, hr, 15 - st.fierce * 1.6, 0, 0, Math.PI * 2);
        for (const d of [-1, 1]) {
          const tuft: Pt[] = st.proud
            ? [[hr - 3, -1], [hr + 7.5, 2], [hr + 2.5, 5], [hr + 7, 9], [hr - 5, 11.5]]
            : [[hr - 3, 0], [hr + 6.5, 3.5], [hr + 2, 6], [hr + 6, 10], [hr - 5.5, 12]];
          const pts = d < 0 ? tuft.slice().reverse() : tuft;
          c.moveTo(hx + d * pts[0][0], hy + pts[0][1]);
          for (const [x, y] of pts.slice(1)) c.lineTo(hx + d * x, hy + y);
          c.closePath();
        }
      }),
      face,
      { cx: hx, cy: hy, r: 21, lightX: -0.2, lightY: -0.55 },
    );
    pc.part(
      S((c) => {
        c.ellipse(hx - 6, hy + 7, 8, 6 + st.fierce, 0.2, 0, Math.PI * 2);
        c.moveTo(hx + 14, hy + 7);
        c.ellipse(hx + 6, hy + 7, 8, 6 + st.fierce, -0.2, 0, Math.PI * 2);
      }),
      CREAM,
      { cx: hx, cy: hy + 5, r: 14, lightX: 0, lightY: -0.8, noInnerLine: true },
    );
    // Marca de llama en la frente (rellena) y rayas en las mejillas.
    const mark = fireRamp[4];
    const m = 4 + st.fierce * 3;
    pc.part(
      S(poly([[hx, hy - 5 - m], [hx + 2.5, hy - 6.5], [hx, hy - 5], [hx - 2.5, hy - 6.5]])),
      fireRamp.slice(2),
      { cx: hx, cy: hy - 7, r: 4, lightX: 0, lightY: 0, noInnerLine: true },
    );
    if (st.proud)
      for (const d of [-1, 1]) {
        line([[hx + d * (hr - 0.5), hy + 0.5], [hx + d * (hr - 5.5), hy + 2.5]], mark);
        line([[hx + d * (hr - 1), hy + 3.5], [hx + d * (hr - 4.5), hy + 4.5]], mark);
      }

    // ojos: más rasgados con la edad, con ceja que baja hacia el centro
    for (const d of [-1, 1]) {
      const ex = hx + d * 8;
      const ey = hy - 1;
      if (happy) {
        line([[ex - 3.5, ey + 1], [ex - 1.5, ey - 1.5], [ex + 1.5, ey - 1.5], [ex + 3.5, ey + 1]], EYE[0]);
        continue;
      }
      if (blink) {
        line([[ex - 3.5, ey + 1], [ex + 3.5, ey + 1]], EYE[0]);
        continue;
      }
      const ry = 5 - st.fierce * 1.5;
      pc.part(S(ellipse(ex, ey, 4.2, ry, d * 0.25 * st.fierce)), EYE, { cx: ex, cy: ey, r: 5, flat: true });
      pc.part(S(ellipse(ex + look, ey + 0.5, 3, ry * 0.75)), GOLD_IRIS, { cx: ex, cy: ey + 2, r: 4, lightX: 0, lightY: 0.8, noInnerLine: true });
      pc.part(S(ellipse(ex + look, ey + 0.5, 1 + (1 - st.fierce) * 0.8, ry * 0.55)), EYE, { cx: ex, cy: ey, r: 2, flat: true, noInnerLine: true });
      dot(ex - 2, ey - ry + 1.2, '#ffffff', 1.5, 1.5);
      line([[ex - d * 3.5, ey - ry + st.fierce * 1.5], [ex + d * 4.5, ey - ry - 2]], st.fur[0]);
    }
    // nariz, boca y colmillitos
    pc.part(S(ellipse(hx, hy + 5, 2.4, 1.6)), SOCK, { cx: hx, cy: hy + 4.5, r: 2.4 });
    dot(hx - 2, hy + 8, '#3a1a1a', 1.2, 1);
    dot(hx + 1, hy + 8, '#3a1a1a', 1.2, 1);
    if (st.fierce > 0.6) {
      dot(hx - 2.5, hy + 9, '#fff6e6', 0.8, 1.2);
      dot(hx + 1.8, hy + 9, '#fff6e6', 0.8, 1.2);
    }

    // Brasas que suben alrededor del cuerpo (no desde el suelo).
    const n = s.still ? 0 : (st.embers + aura * 5) * (happy ? 2 : 1);
    for (let i = 0; i < n; i++) {
      const ph = (t * (0.25 + (i % 5) * 0.04) + i * 0.137) % 1;
      const x = 48 + Math.sin(i * 12.9898) * 26 + Math.sin(t * 1.3 + i) * 2;
      const y = 66 - ph * 58;
      pc.dot(x, y, fireRamp[ph < 0.4 ? 5 : ph < 0.75 ? 3 : 1]);
    }
  };

const byEgg =
  (fox: Form, g: number): Form =>
  (pc, t, s) =>
    (s.egg && s.egg !== 'fire' ? BEASTS[s.egg][g] : fox)(pc, t, s);
/** Cada etapa, según el huevo (el zorro es la bestia de fuego). */
export const cria = byEgg(foxCria, 0);
export const joven = byEgg(fireFox(STAGES.joven), 1);
export const adulto = byEgg(fireFox(STAGES.adulto), 2);

/** Nombres de los niveles de aura (0 = sin aura) y color del resplandor de fondo, según la bestia. */
export const auraStyleOf = (egg: EggColor = 'fire'): { names: readonly string[]; glow: readonly string[] } =>
  egg === 'fire' ? { names: AURA_LEVELS, glow: AURA_GLOW } : { names: ['Sin aura', ...ELEMENT_AURAS[egg].names], glow: ['', ...ELEMENT_AURAS[egg].glow] };

export const FORMS = { egg, cria, joven, adulto } as const;
export type FormId = keyof typeof FORMS;
