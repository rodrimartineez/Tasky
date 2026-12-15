import { ellipse, PixelCanvas, tube, type Ramp } from './pixel';

/**
 * Formas de la bestia. Cada una dibuja un fotograma en el instante `t` (segundos) sobre un PixelCanvas.
 * Coordenadas en el espacio de diseño de 96×96; el suelo está en y = 86.
 */


export interface FormState {
  /** 0–1: lo cerca que está de la siguiente etapa (grietas del huevo, brillo). */
  progress?: number;
}

export type Form = (pc: PixelCanvas, t: number, s: FormState) => void;

/** Pulso de latido: dos golpes cada 1,4 s. */
const beat = (t: number) => {
  const p = t % 1.4;
  return Math.max(0, 1 - Math.abs(p - 0.1) * 14) + 0.6 * Math.max(0, 1 - Math.abs(p - 0.32) * 14);
};

const SHELL: Ramp = ['#3e2420', '#7a4a3a', '#b88268', '#e2bd98', '#f6e3c8', '#fff7ea'];
const SPOT: Ramp = ['#5a1e0e', '#9c3a18', '#d65e24', '#f58a3e'];
const CRACK = '#2a120c';
const INSIDE: Ramp = ['#160806'];

type Pt = readonly [number, number];
/** Grietas en coordenadas relativas al centro del huevo, en el orden en que aparecen. */
const CRACKS: { from: number; pts: Pt[] }[] = [
  { from: 0.2, pts: [[5, -21], [3, -17], [6, -13], [2, -9], [5, -5], [2, -2]] },
  { from: 0.4, pts: [[6, -13], [10, -11], [12, -7]] },
  { from: 0.5, pts: [[-9, -18], [-6, -14], [-10, -10], [-7, -6], [-9, -3]] },
  { from: 0.65, pts: [[-10, -10], [-14, -8]] },
];
/** Línea por donde se abre la tapa al final (zigzag alrededor del huevo). */
const RING: Pt[] = Array.from({ length: 13 }, (_, i) => [-19 + i * 3.2, -4 + (i % 2 ? -2.6 : 1.4)] as const);

export const egg: Form = (pc, t, s) => {
  const p = s.progress ?? 0;
  const b = beat(t);
  const shake = p > 0.5 && Math.sin(t * 0.9) > 0.55 ? Math.sin(t * 11) * 0.05 * p : 0;
  const wob = Math.sin(t * 1.7) * 0.05 + shake;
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

  // Manchas de zorro: naranja rojizo, de mayor a menor, con la punta más oscura como las orejas.
  const spots: [number, number, number, number, number][] = [
    [-8, -9, 5, 3.6, 0.4],
    [7, -3, 3.4, 2.6, -0.3],
    [-4, 8, 5.5, 3.4, 0.2],
    [9, 11, 2.8, 2.2, 0],
    [1, -17, 2.6, 1.8, 0.1],
    [-12, 2, 2, 1.6, 0],
  ];
  for (const [dx, dy, a, bb, r] of spots) {
    const up = open > 0 && dy < -3 ? lid : 0;
    const [x, y] = rot([dx, dy - up]);
    pc.part(ellipse(x, y, a, bb, wob + r), SPOT, { cx: x, cy: y, r: a, noInnerLine: true });
  }
  // Grietas que crecen con el progreso; cerca de abrirse, brillan por los bordes.
  for (const c of CRACKS) {
    if (p <= c.from) continue;
    const frac = Math.min(1, (p - c.from) / 0.2);
    const pts = c.pts.map(([x, y]) => rot([x, y - (open > 0 ? lid : 0)]));
    if (p > 0.7) pc.line(pts.map(([x, y]) => [x + 0.7, y] as const), '#ffcf7a', frac);
    pc.line(pts, CRACK, frac);
  }
  if (p > 0.75 && open === 0) pc.line(RING.map((q) => rot(q)), CRACK, Math.min(1, (p - 0.75) / 0.1));
  const [hx, hy] = rot([-8, -13 - lid]);
  pc.dot(hx, hy, '#ffffff', 2, 1);
  pc.dot(hx - 1, hy + 1, '#ffffff', 1, 2);
};

const FOX: Ramp = ['#4a1810', '#8c2c15', '#c9461b', '#ec6a24', '#ff9442', '#ffbd73'];
const CREAM: Ramp = ['#9a7462', '#d2b49c', '#f1e0cf', '#fff8ef'];
const SOCK: Ramp = ['#1c1016', '#36202a', '#55343a'];
const EAR_IN: Ramp = ['#3b1618', '#6b2c2a', '#93473c'];
const EYE: Ramp = ['#140b10'];
const IRIS: Ramp = ['#3a1606', '#7a3410', '#c0661c', '#f2a23a'];

const tri = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (c: CanvasRenderingContext2D) => {
  c.moveTo(ax, ay);
  c.quadraticCurveTo((ax + bx) / 2 - 1.5, (ay + by) / 2, bx, by);
  c.quadraticCurveTo((bx + cx) / 2 + 1.5, (by + cy) / 2, cx, cy);
  c.closePath();
};

/** Elipse con el borde de pelo: mechones en punta entre los ángulos a0 y a1 (radianes; 0 = derecha, π/2 = abajo). */
const furry =
  (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n: number, len: number) =>
  (c: CanvasRenderingContext2D) => {
    c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    for (let i = 0; i < n; i++) {
      const a = a0 + ((a1 - a0) * (i + 0.5)) / n;
      const w = (a1 - a0) / n / 2;
      const at = (ang: number, k: number) => [cx + Math.cos(ang) * rx * k, cy + Math.sin(ang) * ry * k] as const;
      const [x0, y0] = at(a - w, 0.92);
      const [xt, yt] = at(a + w * 0.4, 1 + len / Math.max(rx, ry));
      const [x1, y1] = at(a + w, 0.92);
      c.moveTo(x0, y0);
      c.lineTo(xt, yt);
      c.lineTo(x1, y1);
      c.closePath();
    }
  };

/** Cola tupida: gruesa en el centro y acabada en punta. Recorre una curva cuadrática entre u0 y u1. */
const bushyTail =
  (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, u0 = 0, u1 = 1) =>
  (c: CanvasRenderingContext2D) => {
    for (let i = 0; i <= 28; i++) {
      const u = u0 + ((u1 - u0) * i) / 28;
      const x = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * cx + u * u * x1;
      const y = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * cy + u * u * y1;
      const r = Math.max(0.4, 3.5 + 6.5 * Math.sin(Math.PI * Math.min(1, u * 1.15)) * (u > 0.8 ? (1 - u) / 0.2 : 1));
      c.moveTo(x + r, y);
      c.arc(x, y, r, 0, Math.PI * 2);
    }
  };

/** Cría: zorrito sentado de frente. Respira, parpadea, mueve las orejas y la cola y a veces da un saltito. */
export const cria: Form = (pc, t) => {
  const breath = Math.sin(t * 2.2);
  const hp = t % 5;
  const hop = hp < 0.45 ? Math.sin((hp / 0.45) * Math.PI) : 0;
  const land = hp > 0.45 && hp < 0.6 ? 1 - (hp - 0.45) / 0.15 : 0;
  const lift = -hop * 6 + land * 1.2;
  const blink = t % 3.9 < 0.12 || (t + 1.3) % 9 < 0.1;
  const twitch = (t % 6.3 < 0.18 ? 1 : 0) * 3;
  const sway = Math.sin(t * 1.9);
  const tilt = Math.sin(t * 0.7) * 1.2;

  // cola (detrás): sale de la cadera derecha, se enrosca hacia arriba y acaba en punta blanca
  const tail = [55, 82 + lift, 86, 84 + lift, 80 + sway * 3, 46 + lift * 0.6] as const;
  pc.part(bushyTail(...tail), FOX, { cx: 74, cy: 66, r: 16 });
  pc.part(bushyTail(...tail, 0.83, 1), CREAM, { cx: tail[4], cy: tail[5] + 6, r: 7, noInnerLine: true });
  for (const k of [0.35, 0.5, 0.62]) {
    const x = (1 - k) * (1 - k) * tail[0] + 2 * (1 - k) * k * tail[2] + k * k * tail[4];
    const y = (1 - k) * (1 - k) * tail[1] + 2 * (1 - k) * k * tail[3] + k * k * tail[5];
    pc.line([[x - 2, y + 1], [x + 1, y - 1], [x + 3, y]], FOX[2]);
  }

  // patas traseras (muslos a los lados) y cuerpo con pelo
  const by = 71 + lift + breath * 0.3;
  for (const d of [-1, 1]) pc.part(ellipse(48 + d * 11, 80 + lift, 7, 6.5), FOX, { cx: 48 + d * 11, cy: 79 + lift, r: 7 });
  pc.part(furry(48, by, 14, 13.5 - land, 0.15, Math.PI - 0.15, 7, 2.2), FOX, { cx: 48, cy: by, r: 15 });
  pc.part(furry(48, by + 1, 7.5, 9.5 + breath * 0.3, 0.6, Math.PI - 0.6, 3, 2), CREAM, { cx: 48, cy: by - 2, r: 10, lightX: 0, noInnerLine: true });
  pc.line([[39, by - 2], [41, by], [39, by + 2]], FOX[2]);
  pc.line([[57, by - 2], [55, by], [57, by + 2]], FOX[1]);

  // patas delanteras: rectas, con calcetín oscuro y dedos
  for (const lx of [43, 53]) {
    pc.part(tube(lx, by + 3, lx, by + 9, lx, 84 + lift * 0.9, 3.4, 3), FOX, { cx: lx, cy: by + 6, r: 5 });
    pc.part(tube(lx, 79 + lift * 0.9, lx, 82 + lift * 0.9, lx, 84.5 + lift * 0.9, 3.2, 3.3), SOCK, { cx: lx, cy: 81, r: 4 });
    pc.dot(lx - 1, 85 + lift * 0.9, SOCK[0]);
    pc.dot(lx + 1, 85 + lift * 0.9, SOCK[0]);
  }

  // cabeza
  const hx = 48 + tilt * 0.4;
  const hy = 45 + lift + breath * 0.5;
  pc.part(tri(hx - 17, hy - 6, hx - 19 - twitch * 0.3, hy - 29 + twitch, hx - 4, hy - 13), FOX, { cx: hx - 13, cy: hy - 16, r: 10 });
  pc.part(tri(hx + 17, hy - 6, hx + 19, hy - 29, hx + 4, hy - 13), FOX, { cx: hx + 12, cy: hy - 16, r: 10, lightX: 0 });
  pc.part(tri(hx - 15, hy - 9, hx - 17 - twitch * 0.3, hy - 25 + twitch, hx - 8, hy - 13), EAR_IN, { cx: hx - 13, cy: hy - 15, r: 6, noInnerLine: true });
  pc.part(tri(hx + 15, hy - 9, hx + 17, hy - 25, hx + 8, hy - 13), EAR_IN, { cx: hx + 13, cy: hy - 15, r: 6, noInnerLine: true });
  pc.part(
    (c) => {
      c.ellipse(hx, hy, 19, 15.5, 0, 0, Math.PI * 2);
      // mechones de las mejillas
      for (const d of [-1, 1]) {
        c.moveTo(hx + d * 16, hy);
        c.lineTo(hx + d * 24, hy + 5);
        c.lineTo(hx + d * 20, hy + 7);
        c.lineTo(hx + d * 23, hy + 11);
        c.lineTo(hx + d * 12, hy + 12);
        c.closePath();
      }
    },
    // luz casi centrada para que la cara no quede con media cara en sombra
    FOX,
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
    if (blink) {
      pc.part((c) => c.ellipse(ex, ey + 1.5, 4, 1, 0, 0, Math.PI), EYE, { cx: ex, cy: ey, r: 4, flat: true });
      continue;
    }
    pc.part(ellipse(ex, ey, 4.3, 5.2), EYE, { cx: ex, cy: ey, r: 5, flat: true });
    pc.part(ellipse(ex, ey + 1.2, 3.2, 3.6), IRIS, { cx: ex, cy: ey + 3, r: 4, lightX: 0, lightY: 0.8, noInnerLine: true });
    pc.part(ellipse(ex, ey + 0.8, 1.8, 2.4), EYE, { cx: ex, cy: ey, r: 2, flat: true, noInnerLine: true });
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
};

export const FORMS = { egg, cria } as const;
export type FormId = keyof typeof FORMS;
