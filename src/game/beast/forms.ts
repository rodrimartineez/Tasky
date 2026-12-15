import { ellipse, PixelCanvas, tube, type Ramp } from './pixel';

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
}

export type Form = (pc: PixelCanvas, t: number, s: FormState) => void;

/** Pulso de latido: dos golpes cada 1,4 s. */
const beat = (t: number) => {
  const p = t % 1.4;
  return Math.max(0, 1 - Math.abs(p - 0.1) * 14) + 0.6 * Math.max(0, 1 - Math.abs(p - 0.32) * 14);
};

/** Cáscara y manchas de cada huevo: fuego, agua, electricidad, blanco y negro. */
export const EGG_COLORS = {
  fire: {
    shell: ['#3e2420', '#7a4a3a', '#b88268', '#e2bd98', '#f6e3c8', '#fff7ea'],
    spot: ['#5a1e0e', '#9c3a18', '#d65e24', '#f58a3e'],
  },
  water: {
    shell: ['#1a2a40', '#36557a', '#6a92b8', '#a6c8e2', '#d8ecf6', '#f4fbff'],
    spot: ['#0a2a5a', '#1450a0', '#2a84d8', '#5cb8f4'],
  },
  electric: {
    shell: ['#3a3016', '#7a6630', '#b89e58', '#e2cc8c', '#f6eac0', '#fffbe8'],
    spot: ['#5a3e02', '#a87806', '#f0b818', '#ffe45a'],
  },
  light: {
    shell: ['#4a4a58', '#8a8a9c', '#bcbccc', '#e0e0ea', '#f4f4fa', '#ffffff'],
    spot: ['#8a7a5a', '#b8a882', '#ddd0aa', '#f4ecd0'],
  },
  shadow: {
    shell: ['#0c0a12', '#1e1a28', '#34304a', '#4e4868', '#6c6688', '#8e88aa'],
    spot: ['#1a0a2a', '#3a1458', '#6a2aa0', '#a05ae0'],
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
    const up = open > 0 && dy < ringY(dx) ? lid : 0;
    const [x, y] = rot([dx, dy - up]);
    pc.part(ellipse(x, y, a, bb, wob + r), SPOT, { cx: x, cy: y, r: a, noInnerLine: true });
  }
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

/** Cola tupida: gruesa en el centro y acabada en punta. Recorre una curva cuadrática entre u0 y u1 */
const bushyTail =
  (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, u0 = 0, u1 = 1) =>
  (c: CanvasRenderingContext2D) => {
    for (let i = 0; i <= 28; i++) {
      const u = u0 + ((u1 - u0) * i) / 28;
      const x = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * cx + u * u * x1;
      const y = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * cy + u * u * y1;
      const r = Math.max(0.3, 10 * Math.sin(Math.PI * (0.15 + 0.85 * u)) ** 0.85);
      c.moveTo(x + r, y);
      c.arc(x, y, r, 0, Math.PI * 2);
    }
  };

/** Cría: zorrito sentado de frente. Respira, parpadea, mueve las orejas y la cola y a veces da un saltito. */
export const cria: Form = (pc, t, s) => {
  // Al tocarlo: salto alto, ojos felices, cola a toda velocidad y corazones.
  const pk = s.poke ?? Infinity;
  const happy = pk < 1.3;
  const breath = Math.sin(t * 2.2);
  const hp = happy ? pk : (t % 7) + 1;
  const hopH = happy ? 9 : 5;
  const hop = hp < 0.45 ? Math.sin((hp / 0.45) * Math.PI) : 0;
  const land = hp > 0.45 && hp < 0.6 ? 1 - (hp - 0.45) / 0.15 : 0;
  const lift = -hop * hopH + land * 1.4;
  const blink = !happy && (t % 3.9 < 0.12 || (t + 1.3) % 9 < 0.1);
  const twitch = (t % 6.3 < 0.18 || (t + 2) % 11 < 0.12 ? 1 : 0) * 3;
  const sway = happy ? Math.sin(pk * 22) * 1.6 : Math.sin(t * 1.9) + (t % 13 < 1.2 ? Math.sin(t * 14) * 0.8 : 0);
  // Mira a un lado y a otro de vez en cuando e inclina la cabeza con curiosidad.
  const lookPhase = t % 9;
  const look = lookPhase > 4 && lookPhase < 5.2 ? -1.2 : lookPhase > 5.2 && lookPhase < 6.4 ? 1.2 : 0;
  const tilt = Math.sin(t * 0.7) * 1.2 + look * 1.5;

  // cola (detrás): sale de la cadera derecha, se enrosca hacia arriba y acaba en punta blanca
  const tail = [55, 82 + lift, 86, 84 + lift, 80 + sway * 3, 46 + lift * 0.6] as const;
  pc.part(bushyTail(...tail), FOX, { cx: 74, cy: 66, r: 16 });
  pc.part(bushyTail(...tail, 0.68, 1), CREAM, { cx: tail[4], cy: tail[5] + 6, r: 7, noInnerLine: true });
  for (const k of [0.35, 0.5, 0.62]) {
    const x = (1 - k) * (1 - k) * tail[0] + 2 * (1 - k) * k * tail[2] + k * k * tail[4];
    const y = (1 - k) * (1 - k) * tail[1] + 2 * (1 - k) * k * tail[3] + k * k * tail[5];
    pc.line([[x - 2, y + 1], [x + 1, y - 1], [x + 3, y]], FOX[2]);
  }

  // patas traseras (muslos a los lados) y cuerpo con pelo
  const by = 71 + lift + breath * 0.3;
  for (const d of [-1, 1]) pc.part(ellipse(48 + d * 11, 80 + lift, 7, 6.5), FOX, { cx: 48 + d * 11, cy: 79 + lift, r: 7 });
  pc.part(ellipse(48, by, 14, 13.5 - land), FOX, { cx: 48, cy: by, r: 15, lightX: -0.3 });
  pc.part(furry(48, by + 1, 7.5, 9.5 + breath * 0.3, 0.6, Math.PI - 0.6, 3, 2), CREAM, { cx: 48, cy: by - 2, r: 10, lightX: 0, noInnerLine: true });

  // patas delanteras: rectas, con calcetín oscuro y dedos
  for (const lx of [43, 53]) {
    pc.part(tube(lx, by + 1, lx, by + 8, lx, 84 + lift * 0.9, 4, 3), FOX, { cx: lx, cy: by + 4, r: 8, noInnerLine: true });
    pc.part(tube(lx, 79 + lift * 0.9, lx, 82 + lift * 0.9, lx, 84.5 + lift * 0.9, 3.2, 3.3), SOCK, { cx: lx, cy: 81, r: 4 });
    pc.dot(lx - 1, 85 + lift * 0.9, SOCK[0]);
    pc.dot(lx + 1, 85 + lift * 0.9, SOCK[0]);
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

/** Corazón de 5×4 píxeles de diseño. */
const heart = (pc: PixelCanvas, x: number, y: number) => {
  for (const [dx, dy, w] of [[0, 0, 2], [3, 0, 2], [-0.5, 1, 6], [0.5, 2, 4], [1.5, 3, 2]] as const) pc.dot(x + dx, y + dy, '#ff5e7e', w, 1);
  pc.dot(x + 0.5, y + 0.5, '#ffc2cf');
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

/**
 * Aura de la forma final: una gran llama detrás del zorro que aparece con la racha y cambia de color
 * (rojo → azul → morado → blanco). Sus propias llamas (orejas y cola) toman el mismo color.
 */
export const AURA_LEVELS = ['Sin aura', 'Fuego rojo', 'Fuego azul', 'Fuego morado', 'Fuego blanco'] as const;
const AURA_FIRE = [FIRE, FIRE, BLUE_FIRE, PURPLE_FIRE, WHITE_FIRE];
/** Color del resplandor de fondo por nivel de aura (lo pinta la pantalla, no el sprite). */
export const AURA_GLOW = ['', '255,110,40', '80,160,255', '170,90,255', '235,235,255'] as const;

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

interface FireStage {
  /** Escala respecto a la cría (desde el suelo). */
  k: number;
  fur: Ramp;
  /** Parte final de las orejas que ya es fuego. */
  burn: number;
  /** Collar de pelo largo alrededor del cuello. */
  ruff: boolean;
  /** Postura erguida: más alto, pecho fuera, cabeza alta y la cola levantada detrás. Lleva aura. */
  proud: boolean;
  /** 0 = ojos de cría, 1 = ojos rasgados de adulto. */
  fierce: number;
  embers: number;
}

const STAGES: Record<'joven' | 'adulto', FireStage> = {
  joven: { k: 1.03, fur: FOX, burn: 0.22, ruff: false, proud: false, fierce: 0.35, embers: 5 },
  adulto: { k: 1.1, fur: EMBER_FUR, burn: 0.34, ruff: true, proud: true, fierce: 0.75, embers: 9 },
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
    /** Llama realista: silueta de varias puntas y, dentro, un núcleo más claro. */
    const fire = (x: number, y: number, w: number, h: number, ang: number, ph: number, ramp: Ramp, glow = 0.75) => {
      const hh = h * flare;
      const opts = { cx: x + Math.sin(ang) * hh * 0.15, cy: y - Math.cos(ang) * hh * 0.15, r: hh * glow, lightX: 0, lightY: 0, noInnerLine: true };
      pc.part(S(blaze(x, y, w, hh, ang, t, ph)), ramp, opts);
      pc.part(S(blaze(x, y, w * 0.55, hh * 0.6, ang, t, ph + 1.3)), ramp.slice(3), { ...opts, r: hh * glow * 0.6 });
    };
    const breath = Math.sin(t * 2);
    const hp = happy ? pk : (t % 8) + 1;
    const hop = hp < 0.45 ? Math.sin((hp / 0.45) * Math.PI) : 0;
    const land = hp > 0.45 && hp < 0.6 ? 1 - (hp - 0.45) / 0.15 : 0;
    const lift = -hop * (happy ? 7 : 3) + land;
    const blink = !happy && (t % 4.3 < 0.12 || (t + 1.7) % 10 < 0.1);
    const twitch = (t % 6.7 < 0.16 ? 1 : 0) * 2.5;
    const sway = Math.sin(t * 1.5) * (happy ? 2 : 1);
    const lookPhase = t % 10;
    const look = lookPhase > 5 && lookPhase < 6.3 ? -1 : lookPhase > 6.3 && lookPhase < 7.6 ? 1 : 0;
    const rise = st.proud ? 3 : 0;
    const by = 70 - rise + lift + breath * 0.4;
    const hx = 48 + look * 1.2 + Math.sin(t * 0.6) * 0.6;
    const hy = 45 - rise * 1.3 + lift + breath * 0.6;
    const fireRamp = AURA_FIRE[aura];

    // aura: una gran llama detrás del zorro, del color de su nivel
    if (aura > 0) {
      // tres lenguas que nacen detrás del cuerpo (su base queda tapada por el zorro) y se funden en una silueta
      fire(41, 62, 16, 44, -0.36, 2.1, fireRamp, 0.6);
      fire(55, 62, 16, 46, 0.36, 4.3, fireRamp, 0.6);
      fire(48, 60, 20, 56, 0, 0.7, fireRamp, 0.6);
    }

    // cola: una sola; de pie, más alta y enroscada hacia arriba. Acaba en fuego.
    const tl: [number, number, number, number, number, number] = st.proud
      ? [55, 80 + lift, 90, 80 + lift, 78 + sway * 3, 34 + lift * 0.6]
      : [55, 82 + lift, 86, 84 + lift, 80 + sway * 3, 46 + lift * 0.6];
    pc.part(S(bushyTail(...tl)), st.fur, { cx: (tl[0] + tl[4]) / 2, cy: 64, r: 16 });
    // punta de la cola blanca como el hocico, con una transición suave desde el pelaje; de ella sale la llama (lo único que cambia de color)
    pc.part(S(bushyTail(...tl, 0.7, 1)), blend(st.fur, CREAM, 0.35), { cx: tl[4], cy: tl[5] + 4, r: 9, noInnerLine: true });
    pc.part(S(bushyTail(...tl, 0.76, 1)), blend(st.fur, CREAM, 0.7), { cx: tl[4], cy: tl[5] + 4, r: 8.5, noInnerLine: true });
    pc.part(S(bushyTail(...tl, 0.82, 1)), CREAM, { cx: tl[4], cy: tl[5] + 4, r: 8, noInnerLine: true });
    const ang = Math.atan2(tl[4] - tl[2], -(tl[5] - tl[3]));
    fire(tl[4] - Math.sin(ang) * 3, tl[5] + Math.cos(ang) * 3, 4.2, 12, ang, 0, fireRamp);
    // muslos, cuerpo, pecho y patas (erguido: patas delanteras más largas)
    for (const d of [-1, 1]) pc.part(S(ellipse(48 + d * 11, 79 + lift, 7.5, 7)), st.fur, { cx: 48 + d * 11, cy: 78 + lift, r: 7.5 });
    pc.part(S(ellipse(48, by, 13.5, 14.5 + rise - land)), st.fur, { cx: 48, cy: by, r: 15, lightX: -0.3 });
    pc.part(S(furry(48, by + 1, 7.5, 10.5 + rise + breath * 0.3, 0.6, Math.PI - 0.6, 3, 2.2)), CREAM, {
      cx: 48,
      cy: by - 3,
      r: 11,
      lightX: 0,
      noInnerLine: true,
    });
    for (const lx of [43, 53]) {
      pc.part(S(tube(lx, by, lx, by + 8, lx, 84 + lift * 0.9, 4, 3.2)), st.fur, { cx: lx, cy: by + 4, r: 8, noInnerLine: true });
      pc.part(S(tube(lx, 78 + lift * 0.9, lx, 82 + lift * 0.9, lx, 84.5 + lift * 0.9, 3.3, 3.5)), SOCK, { cx: lx, cy: 80, r: 4 });
      for (const cx of [lx - 1.8, lx, lx + 1.8]) dot(cx, 84.4 + lift * 0.9, '#e8dccf', 0.7, 0.7);
    }

    // collar de pelo largo
    if (st.ruff) pc.part(S(furry(hx, hy + 13, 17, 6.5, 0.05, Math.PI - 0.05, 9, 4)), st.fur, { cx: hx, cy: hy + 10, r: 17, lightX: -0.3 });

    // orejas: largas, y su punta ya es fuego
    const earH = 30 + st.fierce * 2;
    for (const d of [-1, 1]) {
      const tw = d < 0 ? twitch : 0;
      const base1: Pt = [hx + d * 16, hy - 5];
      const tip: Pt = [hx + d * (18 + tw * 0.3), hy - earH + tw];
      const base2: Pt = [hx + d * 4, hy - 12];
      pc.part(S(tri(...base1, ...tip, ...base2)), face, { cx: hx + d * 12, cy: hy - 16, r: 10, lightX: d < 0 ? -0.45 : 0 });
      pc.part(S(tri(hx + d * 14, hy - 8, tip[0], tip[1] + 5, hx + d * 8, hy - 12)), EAR_IN, {
        cx: hx + d * 12,
        cy: hy - 14,
        r: 6,
        noInnerLine: true,
      });
      // el último tramo de la oreja, en llamas (mismo contorno que la oreja)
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
      fire(tip[0], tip[1] + 2.5, 1.8, 5 + st.fierce * 3, d * 0.15, d * 3, fireRamp);
    }

    // cabeza: menos redonda y más afilada cuanto mayor
    const hr = 18.5 - st.fierce * 2;
    pc.part(
      S((c) => {
        c.ellipse(hx, hy, hr, 15 - st.fierce * 1.5, 0, 0, Math.PI * 2);
        for (const d of [-1, 1]) {
          const tuft: Pt[] = [[hr - 3, 0], [hr + 6, 4], [hr + 2, 6], [hr + 6, 10], [hr - 6, 12]];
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
    // marca de llama en la frente y, en la forma final, rayas en las mejillas
    const mark = fireRamp[4];
    const m = 3 + st.fierce * 3;
    line([[hx - 2, hy - 6], [hx - 1.5, hy - 6 - m * 0.6], [hx, hy - 6 - m], [hx + 1.5, hy - 6 - m * 0.6], [hx + 2, hy - 6]], mark);
    if (st.proud) for (const d of [-1, 1]) line([[hx + d * (hr - 1), hy + 1], [hx + d * (hr - 5), hy + 2.5]], mark);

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

    // brasas que suben: más con el aura y al tocarlo
    const n = (st.embers + aura * 5) * (happy ? 2 : 1);
    for (let i = 0; i < n; i++) {
      const ph = (t * (0.25 + (i % 5) * 0.04) + i * 0.137) % 1;
      const x = 48 + Math.sin(i * 12.9898) * 34 + Math.sin(t * 1.3 + i) * 2;
      const y = 80 - ph * 74;
      pc.dot(x, y, fireRamp[ph < 0.4 ? 5 : ph < 0.75 ? 3 : 1]);
    }
  };

export const joven = fireFox(STAGES.joven);
export const adulto = fireFox(STAGES.adulto);

export const FORMS = { egg, cria, joven, adulto } as const;
export type FormId = keyof typeof FORMS;
