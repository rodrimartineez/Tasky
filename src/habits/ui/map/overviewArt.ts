import type { EggKind } from '../../core/beast';
import { pixelate, type RGB } from './worldArt';

/** Tamaño del lienzo de detalles por isla (px). Se dibuja centrado con escala pixelada limpia. */
const SZ = 168;
const C = SZ / 2;

export interface ShoreStyle {
  shore: RGB;
  shallow: RGB;
  foam: RGB;
  edgeShade: RGB;
}

/** Orilla y aguas someras adaptadas al elemento de cada isla. */
export const SHORE_STYLES: Record<EggKind, ShoreStyle> = {
  fire: {
    shore: [54, 28, 22],
    shallow: [124, 42, 24],
    foam: [232, 118, 56],
    edgeShade: [18, 8, 6],
  },
  water: {
    shore: [228, 214, 168],
    shallow: [48, 178, 198],
    foam: [226, 248, 255],
    edgeShade: [18, 68, 92],
  },
  electric: {
    shore: [68, 64, 98],
    shallow: [76, 72, 134],
    foam: [244, 224, 126],
    edgeShade: [18, 16, 36],
  },
  stone: {
    shore: [182, 138, 92],
    shallow: [98, 136, 134],
    foam: [232, 222, 196],
    edgeShade: [46, 30, 18],
  },
  plant: {
    shore: [112, 152, 74],
    shallow: [38, 126, 112],
    foam: [204, 240, 216],
    edgeShade: [14, 44, 22],
  },
  wind: {
    shore: [218, 228, 238],
    shallow: [130, 196, 232],
    foam: [250, 253, 255],
    edgeShade: [98, 122, 148],
  },
};

export const rimFor = (egg: EggKind): ShoreStyle => SHORE_STYLES[egg];

// ——— Utilidades de dibujo pixel-art ———

const ell = (c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) => {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  c.fill();
};

const poly = (c: CanvasRenderingContext2D, pts: number[], fill: string) => {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  c.fill();
};

const rect = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string) => {
  c.fillStyle = fill;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

const strokePath = (c: CanvasRenderingContext2D, pts: readonly (readonly [number, number])[], w: number, col: string) => {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.stroke();
};

const seeded = (seed: number) => {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
};

const organicPath = (c: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, count: number, amp: number, seed: number) => {
  const rnd = seeded(seed);
  const pts: [number, number][] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const wob = 1 + (Math.sin(a * 3 + seed) * 0.45 + (rnd() - 0.5) * 1.1) * amp;
    pts.push([cx + Math.cos(a) * rx * wob, cy + Math.sin(a) * ry * wob]);
  }
  c.beginPath();
  for (let i = 0; i < count; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % count];
    const mx = (p0[0] + p1[0]) / 2;
    const my = (p0[1] + p1[1]) / 2;
    if (i === 0) c.moveTo(mx, my);
    else c.quadraticCurveTo(p0[0], p0[1], mx, my);
  }
  c.closePath();
};

const organicPoly = (c: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, count: number, amp: number, seed: number, fill: string) => {
  c.fillStyle = fill;
  organicPath(c, cx, cy, rx, ry, count, amp, seed);
  c.fill();
};

/** Pico de montaña escarpado estilo RPG: cresta dentada, ladera iluminada con estratos y ladera sombreada con grietas. */
const drawMountainPeak = (
  c: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  w: number,
  h: number,
  pal: { shadow: string; mid: string; light: string; highlight: string; strata: string; snow?: string },
  seed: number,
) => {
  const rnd = seeded(seed);
  const topX = cx + (rnd() - 0.5) * w * 0.14;
  const topY = baseY - h;
  const leftX = cx - w * 0.54;
  const rightX = cx + w * 0.54;
  // Sombra proyectada hacia abajo-derecha
  poly(c, [cx - w * 0.1, baseY, rightX + w * 0.12, baseY + 3, rightX + w * 0.2, baseY - 2, topX + 2, topY + h * 0.3], 'rgba(0,0,0,0.28)');
  // Contorno irregular de la ladera izquierda (iluminada) y derecha (en sombra)
  const leftEdge: number[] = [
    leftX, baseY,
    cx - w * 0.42, baseY - h * 0.24 - rnd() * 2,
    cx - w * 0.28, baseY - h * 0.46 - rnd() * 3,
    cx - w * 0.18, baseY - h * 0.72 + rnd() * 2,
    topX - w * 0.04, topY + 2,
    topX, topY,
  ];
  const rightEdge: number[] = [
    topX, topY,
    topX + w * 0.1, topY + h * 0.14 + rnd() * 2,
    cx + w * 0.24, baseY - h * 0.62 - rnd() * 2,
    cx + w * 0.36, baseY - h * 0.38 + rnd() * 2,
    cx + w * 0.48, baseY - h * 0.16,
    rightX, baseY,
  ];
  // Cresta central en zigzag que separa sol y sombra
  const ridge: [number, number][] = [
    [topX, topY],
    [topX + (rnd() - 0.35) * w * 0.08, topY + h * 0.28],
    [cx + (rnd() - 0.55) * w * 0.1, baseY - h * 0.44],
    [cx + (rnd() - 0.3) * w * 0.09, baseY - h * 0.18],
    [cx - w * 0.03, baseY + 2],
  ];
  // Base completa en sombra
  poly(c, [...leftEdge, ...rightEdge.slice(2), cx, baseY + 3], pal.shadow);
  // Faceta media izquierda iluminada
  const ridgeFlat = ridge.flat();
  poly(c, [...leftEdge, ...ridgeFlat.slice(2), cx - w * 0.06, baseY + 2], pal.mid);
  // Contra-espolón iluminado en la cara izquierda
  poly(
    c,
    [
      cx - w * 0.4, baseY - h * 0.12,
      cx - w * 0.22, baseY - h * 0.56,
      topX - 1, topY + 2,
      ridge[1][0], ridge[1][1],
      cx - w * 0.12, baseY - h * 0.34,
    ],
    pal.light,
  );
  // Filo brillante en la cresta de sol
  strokePath(c, [ridge[0], [cx - w * 0.14, baseY - h * 0.66], [cx - w * 0.26, baseY - h * 0.4]], 1.4, pal.highlight);
  strokePath(c, ridge.slice(0, 4), 1.2, pal.light);
  // Grietas / estratos horizontales de roca
  for (let i = 1; i <= 3; i++) {
    const fy = baseY - h * (0.2 + i * 0.18);
    const fw = w * (0.38 - i * 0.08);
    strokePath(c, [[cx - fw, fy + 1], [cx - fw * 0.4, fy - 1], [ridge[Math.min(3, 4 - i)][0], fy + 1]], 1.1, pal.strata);
  }
  // Contraluz suave o capa mineral en la sombra derecha
  strokePath(
    c,
    [[topX + w * 0.08, topY + h * 0.22], [cx + w * 0.24, baseY - h * 0.52], [cx + w * 0.32, baseY - h * 0.24]],
    1.2,
    pal.strata,
  );
  if (pal.snow) {
    poly(
      c,
      [
        topX, topY,
        topX - w * 0.1, topY + h * 0.22,
        topX - w * 0.03, topY + h * 0.18,
        topX + w * 0.04, topY + h * 0.25,
        topX + w * 0.11, topY + h * 0.18,
      ],
      pal.snow,
    );
  }
};

/** Volcán escarpado y asimétrico: base de ceniza/basalto fundida en el suelo, laderas abruptas, cráter dentado y brecha de lava. */
const drawVolcanoPeak = (c: CanvasRenderingContext2D, cx: number, baseY: number, w: number, h: number, seed: number, withBreach = true) => {
  const rnd = seeded(seed);
  const rimY = baseY - h;
  const rimW = w * 0.28;
  // Falda exterior de ceniza y basalto irregular que funde la base del volcán con el suelo
  organicPoly(c, cx + w * 0.04, baseY + 1, w * 0.68, w * 0.22, 12, 0.26, seed + 13, 'rgba(0,0,0,0.28)');
  organicPoly(c, cx, baseY - 1, w * 0.62, w * 0.19, 12, 0.24, seed + 17, '#2a1613');
  organicPoly(c, cx - w * 0.04, baseY - 3, w * 0.54, w * 0.16, 11, 0.22, seed + 23, '#38201b');
  // Contrafuertes rocosos en la base para romper cualquier línea horizontal recta
  for (let i = 0; i < 4; i++) {
    const fx = cx + (-0.42 + i * 0.28 + (rnd() - 0.5) * 0.08) * w;
    const fy = baseY - 1 + (rnd() - 0.4) * 5;
    organicPoly(c, fx, fy, w * 0.14, w * 0.075, 7, 0.3, seed + 30 + i * 5, i < 2 ? '#44261f' : '#261411');
  }
  // Silueta escarpada de basalto oscuro
  const body = [
    cx - w * 0.6, baseY + 2,
    cx - w * 0.45, baseY - h * 0.2,
    cx - w * 0.34, baseY - h * 0.46,
    cx - w * 0.24, baseY - h * 0.72,
    cx - rimW, rimY + 2,
    cx - rimW * 0.55, rimY - 2,
    cx - rimW * 0.1, rimY + 1,
    cx + rimW * 0.35, rimY - 3,
    cx + rimW * 0.75, rimY + 1,
    cx + rimW, rimY + 3,
    cx + w * 0.28, baseY - h * 0.64,
    cx + w * 0.43, baseY - h * 0.32,
    cx + w * 0.59, baseY + 1,
    cx + w * 0.3, baseY + 7,
    cx + w * 0.02, baseY + 5,
    cx - w * 0.28, baseY + 7,
  ];
  poly(c, body, '#241210');
  // Flanco izquierdo iluminado por roca volcánica cálida
  poly(
    c,
    [
      cx - w * 0.54, baseY + 2,
      cx - w * 0.34, baseY - h * 0.46,
      cx - rimW, rimY + 2,
      cx - rimW * 0.25, rimY + 3,
      cx - w * 0.08, baseY - h * 0.48,
      cx - w * 0.04, baseY + 5,
    ],
    '#46241d',
  );
  // Arista iluminada izquierda
  poly(
    c,
    [
      cx - w * 0.4, baseY - h * 0.16,
      cx - w * 0.24, baseY - h * 0.7,
      cx - rimW * 0.85, rimY + 1,
      cx - rimW * 0.5, rimY + 2,
      cx - w * 0.16, baseY - h * 0.5,
    ],
    '#6a3829',
  );
  // Piedras volcánicas al pie para rematar la integración con el terreno
  for (let i = 0; i < 5; i++) {
    const rx = cx + (-0.48 + i * 0.24 + (rnd() - 0.5) * 0.08) * w;
    const ry = baseY + 1 + (rnd() - 0.3) * 5;
    organicPoly(c, rx, ry, w * 0.07, w * 0.042, 6, 0.28, seed + 50 + i * 3, i < 2 ? '#542f24' : '#2f1915');
  }
  // Surcos y grietas oscuras en las laderas
  for (let i = 0; i < 4; i++) {
    const t = -0.35 + i * 0.24 + (rnd() - 0.5) * 0.08;
    strokePath(
      c,
      [[cx + t * rimW * 1.4, rimY + 4], [cx + t * w * 0.65, baseY - h * 0.48], [cx + t * w * 0.92, baseY - 2]],
      1.6,
      i === 1 && withBreach ? '#b82408' : '#180b09',
    );
  }
  // Cráter dentado interior con magma ardiente
  poly(
    c,
    [
      cx - rimW * 0.88, rimY + 1,
      cx - rimW * 0.45, rimY - 2.2,
      cx + rimW * 0.05, rimY - 0.6,
      cx + rimW * 0.55, rimY - 2.8,
      cx + rimW * 0.9, rimY + 0.8,
      cx + rimW * 0.6, rimY + 4.2,
      cx - rimW * 0.5, rimY + 4.2,
    ],
    '#140705',
  );
  poly(
    c,
    [
      cx - rimW * 0.68, rimY + 1.2,
      cx - rimW * 0.2, rimY - 1,
      cx + rimW * 0.45, rimY - 1.2,
      cx + rimW * 0.68, rimY + 1.4,
      cx + rimW * 0.35, rimY + 3.4,
      cx - rimW * 0.42, rimY + 3.2,
    ],
    '#e8430c',
  );
  poly(
    c,
    [
      cx - rimW * 0.4, rimY + 1.1,
      cx + rimW * 0.05, rimY + 0.1,
      cx + rimW * 0.4, rimY + 1.3,
      cx + rimW * 0.15, rimY + 2.6,
      cx - rimW * 0.22, rimY + 2.4,
    ],
    '#ffd23f',
  );
  rect(c, cx - 2, rimY + 0.6, 4, 1.4, '#fff7b2');
  // Brecha de lava rebosando por la ladera frontal
  if (withBreach) {
    const stream: [number, number][] = [
      [cx + rimW * 0.12, rimY + 3],
      [cx + w * 0.08, baseY - h * 0.55],
      [cx + w * 0.16, baseY - h * 0.24],
      [cx + w * 0.22, baseY + 1],
    ];
    strokePath(c, stream, 4.4, '#8e1a06');
    strokePath(c, stream, 2.4, '#ff7218');
    strokePath(c, stream, 1.0, '#ffe46a');
  }
  // Puntos incandescentes en el borde del cráter
  rect(c, cx - rimW * 0.65, rimY, 2, 1, '#ff8e28');
  rect(c, cx + rimW * 0.45, rimY - 1, 2, 1, '#ffae34');
};

/** Árbol frondoso pixel-art: tronco visible con raíces y copa irregular de racimos de hojas (sin esferas). */
const drawLeafyTree = (
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  seed: number,
  tones: readonly [string, string, string, string, string] = ['#0f3015', '#1d5822', '#2f8230', '#58b440', '#96e05e'],
) => {
  const rnd = seeded(seed);
  // Sombra irregular
  organicPoly(c, x + 1.5 * scale, y + 6.5 * scale, 8 * scale, 3.6 * scale, 7, 0.24, seed + 5, 'rgba(0,0,0,0.28)');
  // Tronco y raíces
  rect(c, x - 1.8 * scale, y + 0.5 * scale, 3.6 * scale, 6.2 * scale, '#3f2614');
  rect(c, x - 1.4 * scale, y + 0.5 * scale, 1.6 * scale, 5.8 * scale, '#6b4324');
  poly(c, [x - 3.6 * scale, y + 6.8 * scale, x - 1.4 * scale, y + 4.4 * scale, x - 0.8 * scale, y + 6.8 * scale], '#3f2614');
  poly(c, [x + 3.4 * scale, y + 6.8 * scale, x + 1.4 * scale, y + 4.4 * scale, x + 0.8 * scale, y + 6.8 * scale], '#3f2614');
  // Copa en racimos irregulares dentados (3 capas de hojas)
  const tufts: [number, number, number, number][] = [
    [-4.8, 0.5, 4.6, 3.6],
    [4.6, 0.8, 4.4, 3.4],
    [-2.4, -3.4, 5.0, 4.0],
    [2.8, -2.8, 4.8, 3.8],
    [0, 1.6, 5.4, 3.6],
    [0, -5.2, 4.2, 3.2],
  ];
  for (const [dx, dy, rx, ry] of tufts) {
    organicPoly(c, x + dx * scale, y + dy * scale, rx * scale, ry * scale, 8, 0.28, seed + dx * 3 + dy * 7, tones[0]);
  }
  for (const [dx, dy, rx, ry] of tufts.slice(0, 5)) {
    organicPoly(c, x + (dx - 0.4) * scale, y + (dy - 0.8) * scale, rx * 0.8 * scale, ry * 0.78 * scale, 7, 0.28, seed + dx * 5 + 11, tones[1]);
  }
  // Racimos medios iluminados
  for (const [dx, dy, rx, ry] of [[-2.8, -3.0, 3.8, 2.8], [2.4, -2.4, 3.6, 2.6], [-0.4, -0.4, 4.0, 2.8], [0.2, -5.4, 3.0, 2.2]] as const) {
    organicPoly(c, x + dx * scale, y + dy * scale, rx * scale, ry * scale, 7, 0.3, seed + dx * 9, tones[2]);
  }
  // Toques de sol en hojas superiores
  for (const [dx, dy, rx, ry] of [[-3.4, -3.8, 2.5, 1.8], [-0.6, -5.8, 2.2, 1.5], [1.6, -3.4, 2.0, 1.4]] as const) {
    organicPoly(c, x + dx * scale, y + dy * scale, rx * scale, ry * scale, 6, 0.32, seed + dy * 13, tones[3]);
  }
  // Píxeles de hoja sueltos y chispas de luz
  for (let i = 0; i < 6; i++) {
    const lx = x + (rnd() - 0.5) * 11 * scale;
    const ly = y + (rnd() - 0.65) * 8 * scale;
    rect(c, lx, ly, Math.max(1, scale * 1.1), Math.max(1, scale * 1.1), i < 3 ? tones[4] : tones[3]);
  }
};

/** Pino / conífera escalonada en píxeles para dar variedad real al bosque. */
const drawConifer = (c: CanvasRenderingContext2D, x: number, y: number, h: number) => {
  const w = h * 0.62;
  organicPoly(c, x + 1.5, y + 1.5, w * 0.52, 2.6, 6, 0.2, Math.round(x + y), 'rgba(0,0,0,0.28)');
  rect(c, x - 1.5, y - 3, 3, 5, '#3b2412');
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const u = i / tiers;
    const ty = y - 2 - u * (h * 0.72);
    const tw = w * (0.58 - u * 0.12);
    const th = h * 0.34;
    poly(c, [x - tw, ty, x - tw * 0.38, ty - th * 0.5, x, ty - th, x + tw * 0.38, ty - th * 0.5, x + tw, ty, x + tw * 0.45, ty + 1, x, ty - 1, x - tw * 0.45, ty + 1], '#123819');
    poly(c, [x - tw * 0.85, ty, x - tw * 0.3, ty - th * 0.5, x, ty - th, x + tw * 0.1, ty - th * 0.35, x - tw * 0.12, ty], '#24662a');
    poly(c, [x - tw * 0.58, ty - 1, x, ty - th, x - tw * 0.08, ty - th * 0.32], '#4da640');
  }
};

/** Racimo de cristales hexagonales facetados sobre base rocosa (nada de triángulos planos). */
const drawCrystalCluster = (
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  pal: { rock: string; rockLight: string; dark: string; mid: string; light: string; glint: string },
  seed: number,
) => {
  const rnd = seeded(seed);
  // Base rocosa angular
  poly(
    c,
    [
      x - 9 * scale, y + 1 * scale,
      x - 6 * scale, y - 3.5 * scale,
      x + 2 * scale, y - 4 * scale,
      x + 9 * scale, y - 1 * scale,
      x + 8 * scale, y + 3 * scale,
      x - 7 * scale, y + 3.5 * scale,
    ],
    pal.rock,
  );
  poly(c, [x - 7 * scale, y + 1 * scale, x - 5 * scale, y - 3 * scale, x + 1 * scale, y - 3 * scale, x - 1 * scale, y + 1.5 * scale], pal.rockLight);

  const drawPrism = (ox: number, oy: number, len: number, thick: number, ang: number) => {
    const dx = Math.sin(ang);
    const dy = -Math.cos(ang);
    const nx = Math.cos(ang);
    const ny = Math.sin(ang);
    const bx = x + ox * scale;
    const by = y + oy * scale;
    const l = len * scale;
    const t = thick * scale;
    const sx = bx + dx * l * 0.72;
    const sy = by + dy * l * 0.72;
    const tipX = bx + dx * l;
    const tipY = by + dy * l;
    // Cara derecha (sombra)
    poly(c, [bx, by, bx + nx * t, by + ny * t, sx + nx * t * 0.85, sy + ny * t * 0.85, tipX, tipY], pal.dark);
    // Cara central (tono vivo)
    poly(c, [bx - nx * t * 0.3, by - ny * t * 0.3, bx + nx * t * 0.4, by + ny * t * 0.4, sx + nx * t * 0.25, sy + ny * t * 0.25, tipX, tipY], pal.mid);
    // Cara izquierda (brillo de arista)
    poly(c, [bx - nx * t, by - ny * t, bx - nx * t * 0.25, by - ny * t * 0.25, sx - nx * t * 0.15, sy - ny * t * 0.15, tipX, tipY], pal.light);
    // Destello biselado en la punta
    strokePath(c, [[tipX, tipY], [sx - nx * t * 0.28, sy - ny * t * 0.28]], Math.max(1, 1.3 * scale), pal.glint);
  };

  drawPrism(-4.5, 0.5, 11 + rnd() * 2, 2.4, -0.58);
  drawPrism(4.8, 0.8, 10 + rnd() * 2, 2.3, 0.52);
  drawPrism(-1.8, -0.4, 15 + rnd() * 3, 2.8, -0.18);
  drawPrism(2.2, -0.2, 13 + rnd() * 2, 2.5, 0.24);
  drawPrism(0.2, 0.8, 8.5, 1.9, -0.04 + (rnd() - 0.5) * 0.15);
};

/** Cristal simple usado en la isla eléctrica. */
const drawCrystal = (c: CanvasRenderingContext2D, x: number, y: number, h: number, w: number, dark: string, mid: string, bright: string) => {
  poly(c, [x - w, y, x - w * 0.4, y - h, x + w * 0.2, y - h * 0.92, x + w, y], dark);
  poly(c, [x - w * 0.75, y, x - w * 0.3, y - h, x + w * 0.1, y - h * 0.3, x + w * 0.15, y], mid);
  poly(c, [x - w * 0.4, y - h * 0.2, x - w * 0.3, y - h * 0.92, x - w * 0.05, y - h * 0.35], bright);
};

// ——— Dioramas de las 6 islas (168 × 168 pixel art, fondo transparente) ———

const DRAW_ISLAND: Record<EggKind, (c: CanvasRenderingContext2D) => void> = {
  // Tierras de Ceniza: cordillera volcánica escarpada, caldera dentada con brecha de magma, ríos de lava, obsidiana y árboles calcinados.
  fire: (c) => {
    // 3 ríos de lava ramificados con bordes de basalto enfriado
    const rivers: (readonly (readonly [number, number])[])[] = [
      [[84, 86], [96, 98], [108, 112], [122, 120], [138, 132]],
      [[82, 86], [64, 96], [54, 110], [42, 124], [32, 136]],
      [[86, 80], [98, 66], [112, 54], [128, 44]],
    ];
    for (const r of rivers) {
      strokePath(c, r, 10.5, '#26100e');
      strokePath(c, r, 6.8, '#a62008');
      strokePath(c, r, 3.6, '#ff6e1a');
      strokePath(c, r, 1.4, '#ffd956');
    }
    // Charcos de magma orgánicos e irregulares
    for (const [x, y, rx, ry, seed] of [[42, 62, 12, 7, 13], [128, 86, 13, 8, 29], [78, 132, 12, 6.5, 41]] as const) {
      organicPoly(c, x, y, rx + 2.2, ry + 2, 9, 0.28, seed, '#26100e');
      organicPoly(c, x, y, rx, ry, 9, 0.28, seed, '#a82208');
      organicPoly(c, x - 1, y - 0.5, rx * 0.68, ry * 0.64, 8, 0.26, seed + 3, '#ff6a18');
      organicPoly(c, x - 1.5, y - 1, rx * 0.36, ry * 0.34, 7, 0.22, seed + 7, '#ffdf5e');
    }
    // Picos y crestas de basalto atrás y a los lados
    drawMountainPeak(c, 50, 56, 36, 26, { shadow: '#1c0f0e', mid: '#3a201b', light: '#5a3228', highlight: '#7a4838', strata: '#140807' }, 101);
    drawMountainPeak(c, 118, 62, 30, 22, { shadow: '#1c0f0e', mid: '#3a201b', light: '#5a3228', highlight: '#7a4838', strata: '#140807' }, 103);
    // Gran volcán escarpado central
    drawVolcanoPeak(c, C, 92, 76, 52, 7, true);
    // Volcanes secundarios asimétricos
    drawVolcanoPeak(c, 48, 102, 32, 24, 19, true);
    drawVolcanoPeak(c, 124, 114, 30, 22, 23, true);
    // Grietas incandescentes
    strokePath(c, [[52, 72], [60, 76], [68, 84]], 1.5, '#ff7a1e');
    strokePath(c, [[104, 96], [116, 92], [122, 86]], 1.5, '#ff7a1e');
    // Racimos de obsidiana facetada
    const obsPal = { rock: '#180e16', rockLight: '#362238', dark: '#140c1f', mid: '#342052', light: '#6f48a2', glint: '#d2b2ff' };
    drawCrystalCluster(c, 118, 48, 0.95, obsPal, 31);
    drawCrystalCluster(c, 34, 92, 0.85, obsPal, 37);
    drawCrystalCluster(c, 100, 134, 0.8, obsPal, 43);
    // Árboles retorcidos calcinados
    for (const [x, y] of [[68, 52], [108, 76], [56, 124], [116, 132]] as const) {
      strokePath(c, [[x, y], [x - 1, y - 5], [x - 4, y - 8]], 1.8, '#160a08');
      strokePath(c, [[x - 0.5, y - 4], [x + 3, y - 8]], 1.4, '#160a08');
      rect(c, x - 0.5, y - 1, 1.5, 1.5, '#ff6e1a');
    }
  },

  // Lagos Cantores: sierra norte con lago de montaña, dos cascadas curvas espumosas con pozas, laguna orgánica y árboles frondosos.
  water: (c) => {
    // Cordillera rocosa musgosa al norte que abraza el lago elevado
    drawMountainPeak(c, 48, 52, 34, 24, { shadow: '#263a3e', mid: '#486862', light: '#689078', highlight: '#8cc08e', strata: '#1a282c' }, 201);
    drawMountainPeak(c, 120, 52, 36, 26, { shadow: '#263a3e', mid: '#486862', light: '#689078', highlight: '#8cc08e', strata: '#1a282c' }, 203);
    // Meseta irregular del lago alto
    organicPoly(c, 84, 46, 39, 18, 12, 0.2, 207, '#22383c');
    organicPoly(c, 84, 43, 36, 16, 12, 0.18, 207, '#3c6658');
    organicPoly(c, 84, 40, 32, 13, 12, 0.18, 207, '#589c60');
    // Lago de montaña en la cima (origen real de las cascadas)
    organicPoly(c, 84, 38, 24, 9.5, 11, 0.2, 211, '#3296c8');
    organicPoly(c, 84, 37.5, 18, 6.8, 10, 0.18, 215, '#5cd0e8');
    organicPoly(c, 81, 36.5, 10, 3.6, 8, 0.16, 219, '#c0f4ff');
    // Peñascos bordeando el salto de agua (acantilado norte)
    poly(c, [48, 42, 62, 46, 62, 56, 46, 52], '#334e50');
    poly(c, [76, 44, 90, 44, 92, 56, 75, 56], '#2e4a4c');
    poly(c, [104, 45, 120, 42, 122, 52, 105, 56], '#334e50');

    // Gran laguna orgánica central (orilla arena + arrecife turquesa + zafiro)
    organicPoly(c, C, C + 9, 52, 37, 16, 0.16, 223, '#dfd09a');
    organicPoly(c, C, C + 9, 48, 33, 16, 0.16, 223, '#46b8d0');
    organicPoly(c, C + 1, C + 10, 39, 27, 14, 0.18, 227, '#2280c2');
    organicPoly(c, C + 2, C + 11, 27, 18, 12, 0.18, 231, '#124a94');

    // Dos cascadas naturales curvas y escalonadas que nacen de las muescas del lago elevado
    const drawCascade = (pts: readonly (readonly [number, number])[], seed: number) => {
      const rnd = seeded(seed);
      // Fondo rocoso húmedo + corriente principal afinándose hacia la poza
      strokePath(c, pts, 9.5, '#244656');
      strokePath(c, pts, 7.2, '#3498d2');
      strokePath(c, pts, 4.8, '#72dcff');
      // Hebras de espuma rota cayendo
      strokePath(c, [[pts[0][0] - 1.4, pts[0][1]], [pts[1][0] - 1.2, pts[1][1]], [pts[2][0] - 0.8, pts[2][1]]], 1.4, '#e6faff');
      strokePath(c, [[pts[0][0] + 1.5, pts[0][1] + 2], [pts[1][0] + 1.8, pts[1][1] + 1], [pts[2][0] + 1.2, pts[2][1] - 1]], 1.2, '#d0f4ff');
      // Poza de impacto espumosa e irregular
      const [bx, by] = pts[pts.length - 1];
      organicPoly(c, bx, by + 1, 9.5, 4.5, 9, 0.28, seed, '#a8ecff');
      organicPoly(c, bx, by + 0.5, 6.2, 2.8, 8, 0.3, seed + 5, '#f0fcff');
      // Gotas de bruma / salpicadura
      for (let i = 0; i < 8; i++) {
        rect(c, bx + (rnd() - 0.5) * 16, by - 4 + rnd() * 7, 1.5, 1.5, '#ffffff');
      }
    };
    drawCascade([[69, 43], [67, 52], [69, 64]], 241);
    drawCascade([[97, 43], [100, 52], [98, 63]], 247);

    // Islote santuario orgánico con cúpula nacarada
    organicPoly(c, C + 1, C + 11, 14.5, 9.5, 10, 0.16, 251, 'rgba(10,30,60,0.32)');
    organicPoly(c, C, C + 8, 13.5, 8.8, 10, 0.16, 251, '#dfd09a');
    organicPoly(c, C, C + 7, 10.8, 6.8, 9, 0.2, 255, '#52ae62');
    poly(c, [C - 6, C + 5, C, C - 3, C + 6, C + 5], '#d0e8f4');
    poly(c, [C - 4.5, C + 4, C, C - 2.5, C + 1.5, C + 4], '#f2fbff');
    rect(c, C - 1, C - 5, 2, 2, '#ffd866');
    // Dos puentes arqueados de madera
    for (const [x0, y0, x1, y1] of [[C - 12, C + 8, C - 28, C + 12], [C + 12, C + 8, C + 28, C + 12]] as const) {
      strokePath(c, [[x0, y0], [(x0 + x1) / 2, y0 - 3], [x1, y1]], 5, '#4c301c');
      strokePath(c, [[x0, y0], [(x0 + x1) / 2, y0 - 3], [x1, y1]], 3, '#c49a68');
    }
    // Nenúfares y corales
    for (const [x, y, col] of [[56, 89, '#ff8ac0'], [112, 82, '#fff0f8'], [104, 110, '#ff8ac0'], [66, 112, '#ffb8dc']] as const) {
      organicPoly(c, x, y, 4.5, 3, 7, 0.18, x + y, '#2d924e');
      rect(c, x - 0.5, y - 1.5, 2, 2, col);
    }
    for (const [x, y, col] of [[122, 66, '#ff7a9a'], [128, 70, '#c07aff'], [44, 74, '#ffa64a'], [40, 118, '#ff7a9a']] as const) {
      rect(c, x - 2, y, 2, 3, col);
      rect(c, x, y - 2, 2, 4, col);
      rect(c, x + 2, y + 1, 1.5, 2, col);
    }
    // Árboles frondosos costeros (nada de esferas)
    drawLeafyTree(c, 34, 62, 0.9, 261, ['#123c2d', '#1f6448', '#2e9060', '#58c07c', '#98e4a8']);
    drawLeafyTree(c, 132, 60, 0.9, 263, ['#123c2d', '#1f6448', '#2e9060', '#58c07c', '#98e4a8']);
    drawLeafyTree(c, 134, 102, 0.85, 265, ['#123c2d', '#1f6448', '#2e9060', '#58c07c', '#98e4a8']);
    drawLeafyTree(c, 50, 130, 0.85, 267, ['#123c2d', '#1f6448', '#2e9060', '#58c07c', '#98e4a8']);
    drawLeafyTree(c, 122, 126, 0.8, 269, ['#123c2d', '#1f6448', '#2e9060', '#58c07c', '#98e4a8']);
    // Destellos del agua
    rect(c, 56, 98, 9, 1, '#e6fbff');
    rect(c, 102, 96, 10, 1, '#e6fbff');
  },

  // Bosque Raíz: bosque frondoso con árboles reales y pinos, Árbol Madre con tronco retorcido, raíces y copa irregular de múltiples racimos.
  plant: (c) => {
    // Arroyo cristalino sinuoso
    strokePath(c, [[26, 74], [52, 80], [74, 100], [92, 120], [108, 144]], 10, '#1a523c');
    strokePath(c, [[26, 74], [52, 80], [74, 100], [92, 120], [108, 144]], 6.2, '#3eb0a2');
    strokePath(c, [[26, 74], [52, 80], [74, 100], [92, 120], [108, 144]], 1.8, '#a4f4e2');
    // Piedras de vado
    for (const [x, y] of [[52, 80], [60, 86], [68, 92]] as const) {
      organicPoly(c, x, y, 2.8, 1.8, 6, 0.25, x + y, '#a4b4ac');
    }
    // Claros orgánicos de flores
    for (const [x, y, rx, ry, seed] of [[120, 74, 16, 11, 301], [46, 114, 15, 10, 305], [118, 116, 14, 9, 309]] as const) {
      organicPoly(c, x, y, rx, ry, 10, 0.25, seed, '#4da844');
      organicPoly(c, x - 2, y - 1, rx * 0.68, ry * 0.62, 9, 0.28, seed + 2, '#7cd25a');
    }
    // Arboledas variadas de atrás (coníferas + árboles frondosos irregulares)
    drawConifer(c, 58, 48, 22);
    drawConifer(c, 112, 46, 23);
    drawLeafyTree(c, 42, 54, 1.0, 311);
    drawLeafyTree(c, 74, 38, 0.95, 313);
    drawLeafyTree(c, 98, 38, 1.0, 315);
    drawLeafyTree(c, 128, 56, 1.0, 317);
    drawConifer(c, 134, 86, 21);
    drawLeafyTree(c, 34, 98, 0.95, 319);
    // Setas gigantes y flores en los claros
    for (const [x, y, s] of [[116, 76, 1.0], [46, 110, 0.95], [120, 118, 0.85]] as const) {
      rect(c, x - 1.5 * s, y, 3 * s, 4.5 * s, '#ede0c0');
      poly(c, [x - 5.5 * s, y + 0.5 * s, x - 3.5 * s, y - 3.5 * s, x + 3.5 * s, y - 3.5 * s, x + 5.5 * s, y + 0.5 * s], '#c43030');
      poly(c, [x - 4 * s, y - 1 * s, x - 2.5 * s, y - 3.5 * s, x + 1 * s, y - 3.5 * s, x + 0.5 * s, y - 1 * s], '#ec5248');
      rect(c, x - 2.5 * s, y - 2 * s, 1.5, 1.5, '#ffffff');
      rect(c, x + 1 * s, y - 1 * s, 1.5, 1.5, '#ffffff');
    }
    for (const [x, y, col] of [
      [118, 66, '#ff6ea8'], [126, 74, '#ffe052'], [112, 72, '#c084ff'],
      [40, 116, '#ffe052'], [52, 118, '#ff6ea8'], [110, 114, '#ffe052'], [126, 114, '#c084ff'],
    ] as const) {
      rect(c, x, y, 2, 2, col);
    }

    // Colosal Árbol Madre central: montículo musgoso natural, tronco orgánico acampanado y matorrales al pie (sin raíces falsas)
    organicPoly(c, C + 2, C + 10, 32, 16, 12, 0.24, 331, 'rgba(0,0,0,0.3)');
    // Montículo de hierba/musgo que funde el árbol con el terreno
    organicPoly(c, C, C + 11, 22, 11, 10, 0.22, 333, '#225e28');
    organicPoly(c, C - 1, C + 10, 17, 8.5, 9, 0.22, 335, '#3b8434');
    // Tronco orgánico suavemente ensanchado hacia la base (sin rectángulo rígido ni raíces de palo)
    poly(
      c,
      [
        C - 13, C + 12,
        C - 9.5, C + 4,
        C - 7.5, C - 6,
        C + 7.5, C - 6,
        C + 9.5, C + 4,
        C + 13.5, C + 12,
        C + 6, C + 14.5,
        C - 6, C + 14.5,
      ],
      '#341f10',
    );
    poly(
      c,
      [
        C - 10.5, C + 12,
        C - 7.5, C + 4,
        C - 6, C - 6,
        C + 1.5, C - 6,
        C + 2.5, C + 4,
        C + 3.5, C + 13,
        C - 5, C + 13.5,
      ],
      '#684022',
    );
    poly(c, [C - 6.5, C + 11, C - 5, C + 2, C - 4, C - 5, C - 1.5, C - 5, C - 1.5, C + 12], '#8c5a32');
    // Textura sutil de corteza vertical y un toque de musgo en la base
    strokePath(c, [[C - 3.5, C - 2], [C - 4.5, C + 6], [C - 6, C + 11]], 1.2, '#4a2c16');
    strokePath(c, [[C + 4, C - 3], [C + 5, C + 6], [C + 7.5, C + 11]], 1.2, '#24140a');
    // Matorrales, helechos y piedras musgosas delante del pie del tronco para integrarlo al suelo
    for (const [bx, by, rx, ry, col] of [
      [C - 12, C + 11, 6.5, 4.2, '#1d5a24'],
      [C + 11, C + 11, 6.5, 4.0, '#1d5a24'],
      [C - 8, C + 12, 4.8, 3.2, '#3d8f36'],
      [C + 8, C + 12, 4.8, 3.0, '#3d8f36'],
      [C, C + 13.5, 6.0, 3.4, '#2d762c'],
      [C - 1, C + 12.8, 3.8, 2.2, '#58b440'],
    ] as const) {
      organicPoly(c, bx, by, rx, ry, 7, 0.3, Math.round(bx + by), col);
    }
    organicPoly(c, C - 16, C + 13, 3.6, 2.2, 6, 0.25, 339, '#6e7e72');
    organicPoly(c, C + 16, C + 12, 3.2, 2.0, 6, 0.25, 340, '#6e7e72');
    // Copa majestuosa asentada directamente sobre el tronco: 7 sub-copas irregulares y dentadas (ninguna esfera)
    const motherTones = ['#0d2e14', '#1a5621', '#2e7f30', '#58b440', '#9ee662'] as const;
    const crowns: [number, number, number, number, number][] = [
      [-18, -7, 14.5, 9.8, 341],
      [18, -6, 14, 9.2, 343],
      [-10, -18, 14.5, 9.8, 345],
      [11, -17, 14, 9.2, 347],
      [0, -8, 16.5, 11.2, 349],
      [-1, -24, 13.5, 8.8, 351],
      [8, -11, 12.5, 8.2, 353],
    ];
    for (const [dx, dy, rx, ry, sd] of crowns) {
      organicPoly(c, C + dx, C + dy, rx, ry, 10, 0.3, sd, motherTones[0]);
    }
    for (const [dx, dy, rx, ry, sd] of crowns) {
      organicPoly(c, C + dx - 1, C + dy - 1.5, rx * 0.82, ry * 0.78, 9, 0.3, sd + 2, motherTones[1]);
    }
    for (const [dx, dy, rx, ry, sd] of crowns.slice(0, 6)) {
      organicPoly(c, C + dx - 2, C + dy - 2.5, rx * 0.64, ry * 0.6, 8, 0.32, sd + 4, motherTones[2]);
    }
    for (const [dx, dy, rx, ry, sd] of [[-12, -20, 8.5, 5.2, 361], [-2, -26, 8.5, 4.8, 363], [8, -19, 7.5, 4.6, 365], [-19, -10, 7, 4.4, 367]] as const) {
      organicPoly(c, C + dx, C + dy, rx, ry, 8, 0.32, sd, motherTones[3]);
    }
    // Flores y destellos de hojas en la copa
    for (const [x, y, col] of [
      [C - 16, C - 13, '#ff8cc2'], [C + 10, C - 19, '#ffe878'], [C + 2, C - 7, '#ff8cc2'],
      [C - 6, C - 25, '#e8ff9c'], [C - 12, C - 21, '#9ee662'], [C + 14, C - 9, '#9ee662'],
    ] as const) {
      rect(c, x, y, 2.5, 2.5, col);
    }

    // Arboledas en primer plano
    drawLeafyTree(c, 42, 128, 1.0, 321);
    drawConifer(c, 64, 134, 21);
    drawConifer(c, 130, 114, 20);
    drawLeafyTree(c, 112, 132, 0.9, 323);
  },

  // Picos de Cuarzo: cordilleras y picos escarpados con estratos y racimos de cuarzo facetado (sin camino, sin líneas azules y sin arco).
  stone: (c) => {
    const rockPal = { shadow: '#3f291c', mid: '#785236', light: '#ab7e52', highlight: '#dfb886', strata: '#281810' };
    const highPal = { shadow: '#4c3222', mid: '#8b6040', light: '#bf9062', highlight: '#ecc896', strata: '#301d12' };
    const amePal = { rock: '#332218', rockLight: '#6b4a34', dark: '#391868', mid: '#7c46cf', light: '#b88aff', glint: '#f4e6ff' };
    const skyPal = { rock: '#2e241d', rockLight: '#64503c', dark: '#184e72', mid: '#369ad8', light: '#8cdcff', glint: '#ecfbff' };

    // Cordillera trasera (picos altos y escarpados)
    drawMountainPeak(c, 50, 74, 48, 38, rockPal, 401);
    drawMountainPeak(c, 118, 72, 46, 36, rockPal, 403);
    drawMountainPeak(c, 84, 78, 56, 48, highPal, 407);
    // Picos centrales y laterales enlazando toda la sierra
    drawMountainPeak(c, 36, 90, 34, 24, rockPal, 411);
    drawMountainPeak(c, 88, 102, 44, 30, rockPal, 412);
    drawMountainPeak(c, 134, 88, 34, 26, rockPal, 413);

    // Cristales de amatista y cuarzo azul saliendo de las fisuras de la sierra norte
    drawCrystalCluster(c, 84, 62, 1.35, amePal, 421);
    drawCrystalCluster(c, 46, 68, 1.0, skyPal, 423);
    drawCrystalCluster(c, 120, 66, 1.05, amePal, 425);

    // Cordillera delantera (sur)
    drawMountainPeak(c, 68, 130, 52, 32, highPal, 431);
    drawMountainPeak(c, 116, 126, 44, 28, rockPal, 433);
    drawMountainPeak(c, 38, 122, 32, 22, rockPal, 437);

    // Grandes racimos de cuarzo en el centro/sur y peñascos escarpados
    drawCrystalCluster(c, 88, 92, 1.05, skyPal, 439);
    drawCrystalCluster(c, 74, 120, 1.15, skyPal, 441);
    drawCrystalCluster(c, 120, 118, 0.95, amePal, 443);
    for (const [x, y, s] of [[44, 106, 1.0], [56, 132, 0.9], [100, 132, 0.85], [136, 104, 0.95]] as const) {
      poly(c, [x - 5 * s, y + 2, x - 3 * s, y - 3 * s, x + 2 * s, y - 3.5 * s, x + 5.5 * s, y + 1, x + 1 * s, y + 3], '#4e3626');
      poly(c, [x - 4 * s, y + 1, x - 2.5 * s, y - 3 * s, x + 1 * s, y - 2.5 * s, x - 0.5 * s, y + 1.5], '#a88058');
    }
  },

  // Cumbres de Tormenta: meseta de pizarra elevada, gran torre Tesla central, 4 pilones unidos por vetas eléctricas, cristales y nubes.
  electric: (c) => {
    // Vetas de energía eléctrica recorriendo el suelo hacia la torre
    const conduits: (readonly (readonly [number, number])[])[] = [
      [[C, C], [50, 56]],
      [[C, C], [118, 56]],
      [[C, C], [50, 112]],
      [[C, C], [118, 112]],
      [[50, 56], [30, 48]],
      [[118, 112], [138, 122]],
    ];
    for (const p of conduits) {
      strokePath(c, p, 5, '#241e3c');
      strokePath(c, p, 2.5, '#d4a820');
      strokePath(c, p, 1.2, '#fff5a0');
    }
    // Meseta escalonada de pizarra oscura
    ell(c, C + 3, C + 10, 40, 29, 'rgba(0,0,0,0.45)');
    ell(c, C, C + 5, 38, 27, '#1e1c30');
    ell(c, C, C + 1, 34, 23, '#343052');
    ell(c, C, C - 1, 28, 18, '#4a4670');
    ell(c, C, C - 2, 18, 11, '#2a2644');
    // Anillo rúnico cargado alrededor de la torre
    c.strokeStyle = '#ffd23d';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(C, C - 2, 16, 9.5, 0, 0, Math.PI * 2);
    c.stroke();
    // 4 pilones conductores en las esquinas
    for (const [x, y] of [[50, 56], [118, 56], [50, 112], [118, 112]] as const) {
      ell(c, x + 2, y + 4, 8, 4.5, 'rgba(0,0,0,0.4)');
      rect(c, x - 3, y - 13, 6, 16, '#28243c');
      rect(c, x - 2, y - 12, 2, 14, '#5a5480');
      rect(c, x - 5, y - 7, 10, 2, '#7872a4');
      rect(c, x - 4, y - 3, 8, 1.5, '#7872a4');
      ell(c, x, y - 14, 4, 4, '#ffd23d');
      ell(c, x - 1, y - 15, 2, 2, '#fffce0');
    }
    // Gran ciudadela Tesla central
    ell(c, C + 2, C + 4, 12, 6, 'rgba(0,0,0,0.45)');
    poly(c, [C - 11, C + 4, C - 6, C - 24, C + 6, C - 24, C + 11, C + 4], '#242038');
    poly(c, [C - 7, C + 3, C - 4, C - 23, C + 1, C - 23, C + 2, C + 3], '#585284');
    rect(c, C - 8, C - 10, 16, 2, '#9c96cc');
    rect(c, C - 6, C - 17, 12, 2, '#9c96cc');
    ell(c, C, C - 27, 8, 8, '#f0b820');
    ell(c, C, C - 27, 6, 6, '#ffe860');
    ell(c, C - 1.5, C - 28.5, 3, 3, '#ffffff');
    // Cristales eléctricos dorados
    for (const [x, y, h] of [[34, 84, 13], [40, 88, 9], [134, 84, 12], [128, 88, 8], [84, 128, 11], [78, 130, 8]] as const) {
      drawCrystal(c, x, y, h, 4, '#7a5c10', '#e8b820', '#fff8a8');
    }
    // Bancos de nubes de tormenta en el borde
    for (const [x, y, r] of [[42, 34, 11], [54, 32, 9], [122, 36, 10], [134, 40, 8], [34, 126, 10], [132, 128, 9]] as const) {
      ell(c, x, y, r, r * 0.55, '#2b2842');
      ell(c, x - 2, y - 2, r * 0.72, r * 0.36, '#48446c');
    }
  },

  // Islas del Viento: santuario de mármol blanco, torre aérea, 3 molinos, arcos, terrazas verde menta y anillo de nubes blancas.
  wind: (c) => {
    // Terrazas verde menta / piedra clara
    ell(c, C + 3, C + 10, 42, 31, 'rgba(70,104,136,0.22)');
    ell(c, C, C + 4, 40, 29, '#98b49c');
    ell(c, C, C, 35, 25, '#c8e4b0');
    ell(c, C - 1, C - 2, 28, 19, '#dff2ca');
    // Pavimento circular de mármol con rosa de los vientos celeste
    ell(c, C, C - 2, 20, 14, '#d8e4ee');
    ell(c, C, C - 2, 17, 11.5, '#f8fcff');
    c.strokeStyle = '#7cb8e0';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(C, C - 2, 13, 8.8, 0, 0, Math.PI * 2);
    c.stroke();
    // Puntas de la rosa de los vientos
    poly(c, [C, C - 14, C + 3, C - 2, C, C + 10, C - 3, C - 2], '#94cae8');
    poly(c, [C - 17, C - 2, C, C - 5, C + 17, C - 2, C, C + 1], '#94cae8');
    // Gran torre del viento central
    ell(c, C + 2, C + 2, 9, 5, 'rgba(60,86,118,0.25)');
    rect(c, C - 6, C - 26, 12, 28, '#c8d6e4');
    rect(c, C - 6, C - 26, 5, 28, '#ffffff');
    rect(c, C - 7, C - 20, 14, 2, '#92c4e6');
    rect(c, C - 7, C - 12, 14, 2, '#92c4e6');
    poly(c, [C - 9, C - 26, C, C - 38, C + 9, C - 26], '#70b2dc');
    poly(c, [C - 6, C - 26, C, C - 38, C + 1, C - 26], '#c6eaff');
    ell(c, C, C - 39, 2.5, 2.5, '#fff6c8');
    // 3 molinos blancos alrededor
    for (const [x, y] of [[46, 62], [122, 64], [84, 124]] as const) {
      ell(c, x + 1, y + 4, 7, 3.5, 'rgba(60,86,118,0.24)');
      rect(c, x - 3.5, y - 9, 7, 13, '#d4e0ea');
      rect(c, x - 3.5, y - 9, 3, 13, '#ffffff');
      poly(c, [x - 4.5, y - 9, x, y - 14, x + 4.5, y - 9], '#78b4dc');
      // Aspas en X
      for (let i = 0; i < 4; i++) {
        const a = 0.35 + (i * Math.PI) / 2;
        poly(c, [x, y - 6, x + Math.cos(a) * 10, y - 6 + Math.sin(a) * 10, x + Math.cos(a + 0.35) * 8, y - 6 + Math.sin(a + 0.35) * 8], i % 2 ? '#e4f2ff' : '#ffffff');
      }
      ell(c, x, y - 6, 1.8, 1.8, '#5a82a4');
    }
    // Nubes esponjosas rodeando la isla
    const clouds: readonly (readonly [number, number, number])[] = [
      [34, 46, 12], [46, 40, 10], [124, 42, 11], [136, 50, 9],
      [28, 98, 12], [40, 108, 10], [136, 98, 11], [126, 112, 10],
      [54, 132, 11], [110, 134, 10],
    ];
    for (const [x, y, r] of clouds) {
      ell(c, x, y + 2, r, r * 0.56, '#c6daee');
      ell(c, x - 1, y, r * 0.9, r * 0.5, '#eaf4fc');
      ell(c, x - 2, y - 2, r * 0.65, r * 0.35, '#ffffff');
    }
  },
};

const islandCache = new Map<EggKind, HTMLCanvasElement>();
export function islandSprite(egg: EggKind): HTMLCanvasElement {
  let hit = islandCache.get(egg);
  if (!hit) {
    hit = pixelate(SZ, SZ, DRAW_ISLAND[egg]);
    islandCache.set(egg, hit);
  }
  return hit;
}

// ——— Efectos animados por isla (dibujados solo en islas descubiertas) ———

export function drawIslandFx(ctx: CanvasRenderingContext2D, egg: EggKind, sx: number, sy: number, r: number, k: number, t: number) {
  const px = Math.max(2, Math.round(4 * k));
  switch (egg) {
    case 'fire': {
      const p = 0.5 + 0.5 * Math.sin(t * 2.8);
      const glow = ctx.createRadialGradient(sx, sy - 6 * k, 0, sx, sy - 6 * k, r * 0.48);
      glow.addColorStop(0, `rgba(255,150,40,${0.32 + 0.16 * p})`);
      glow.addColorStop(1, 'rgba(255,80,10,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sx - r * 0.5, sy - r * 0.5, r, r);
      // Ascuas subiendo desde la caldera
      for (let i = 0; i < 12; i++) {
        const life = (t * 0.42 + i * 0.27) % 1;
        const ex = sx + Math.sin(i * 2.1 + t * 1.4) * r * (0.08 + life * 0.22);
        const ey = sy - 10 * k - life * r * 0.55;
        ctx.fillStyle = life < 0.45 ? `rgba(255,220,90,${1 - life})` : `rgba(255,100,30,${1 - life})`;
        ctx.fillRect(Math.round(ex), Math.round(ey), px, px);
      }
      // Humo suave de la caldera
      for (let i = 0; i < 3; i++) {
        const life = (t * 0.18 + i / 3) % 1;
        const smx = sx + Math.sin(t * 0.7 + i * 2) * 18 * k + life * 26 * k;
        const smy = sy - 24 * k - life * r * 0.36;
        const sr = (12 + life * 22) * k;
        ctx.fillStyle = `rgba(38,24,22,${(1 - life) * 0.22})`;
        ctx.beginPath();
        ctx.ellipse(smx, smy, sr, sr * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'water': {
      // Ondas expansivas en la laguna central
      for (let i = 0; i < 2; i++) {
        const u = (t * 0.35 + i * 0.5) % 1;
        ctx.strokeStyle = `rgba(210,248,255,${(1 - u) * 0.38})`;
        ctx.lineWidth = Math.max(1, 2 * k);
        ctx.beginPath();
        ctx.ellipse(sx, sy + 18 * k, (40 + u * 130) * k, (28 + u * 90) * k, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Destellos de sol en el agua
      for (let i = 0; i < 10; i++) {
        const flash = Math.sin(t * 3.2 + i * 1.9);
        if (flash < 0.65) continue;
        const wx = sx + Math.cos(i * 1.7) * r * 0.36;
        const wy = sy + 20 * k + Math.sin(i * 2.3) * r * 0.22;
        ctx.fillStyle = `rgba(240,252,255,${(flash - 0.65) * 2.5})`;
        ctx.fillRect(wx - px, wy, px * 2.5, Math.max(1, px * 0.5));
        ctx.fillRect(wx, wy - px, Math.max(1, px * 0.5), px * 2.5);
      }
      break;
    }
    case 'electric': {
      const pylons = [[-132, -110], [132, -110], [-132, 106], [132, 106]] as const;
      // Arcos de rayo hacia los pilones
      for (let i = 0; i < pylons.length; i++) {
        if (Math.sin(t * 7.5 + i * 2.7) < 0.45) continue;
        const [dx, dy] = pylons[i];
        const x0 = sx;
        const y0 = sy - 76 * k;
        const x1 = sx + dx * k;
        const y1 = sy + dy * k - 34 * k;
        const mx = (x0 + x1) / 2 + Math.sin(t * 29 + i) * 26 * k;
        const my = (y0 + y1) / 2 + Math.cos(t * 23 + i) * 22 * k;
        ctx.strokeStyle = 'rgba(255,232,96,0.9)';
        ctx.lineWidth = Math.max(1.5, 3 * k);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(mx, my);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
      // Chispas en el orbe central
      const p = 0.5 + 0.5 * Math.sin(t * 6);
      const glow = ctx.createRadialGradient(sx, sy - 76 * k, 0, sx, sy - 76 * k, r * 0.34);
      glow.addColorStop(0, `rgba(255,244,140,${0.28 + 0.18 * p})`);
      glow.addColorStop(1, 'rgba(255,210,60,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sx - r * 0.36, sy - 76 * k - r * 0.36, r * 0.72, r * 0.72);
      break;
    }
    case 'stone': {
      // Destellos de los cristales de amatista y cuarzo azul
      const gems = [[0, -135], [-160, -70], [160, -80], [-30, 120], [150, 90]] as const;
      for (let i = 0; i < gems.length; i++) {
        const tw = Math.sin(t * 2.4 + i * 1.6);
        if (tw < 0.5) continue;
        const gx = sx + gems[i][0] * k;
        const gy = sy + gems[i][1] * k;
        const s = (tw - 0.5) * 2 * Math.max(3, 10 * k);
        ctx.fillStyle = i % 2 ? 'rgba(180,242,255,0.95)' : 'rgba(232,196,255,0.95)';
        ctx.fillRect(gx - s, gy - Math.max(1, k), s * 2, Math.max(2, 2.5 * k));
        ctx.fillRect(gx - Math.max(1, k), gy - s, Math.max(2, 2.5 * k), s * 2);
      }
      break;
    }
    case 'plant': {
      // Luciérnagas doradas y hojas flotando alrededor del Árbol Madre
      for (let i = 0; i < 12; i++) {
        const a = t * (i % 2 ? 0.32 : -0.26) + i * 1.1;
        const dist = r * (0.24 + (i % 4) * 0.12);
        const fx = sx + Math.cos(a) * dist;
        const fy = sy + Math.sin(a) * dist * 0.72 - 14 * k;
        const glow = 0.4 + 0.6 * Math.max(0, Math.sin(t * 3.4 + i * 2.1));
        ctx.fillStyle = i % 3 === 0 ? `rgba(255,160,210,${glow})` : `rgba(220,255,120,${glow})`;
        ctx.fillRect(Math.round(fx), Math.round(fy), px, px);
      }
      break;
    }
    case 'wind': {
      // Ráfagas suaves de viento cruzando la isla
      for (let i = 0; i < 6; i++) {
        const u = (t * 0.25 + i * 0.19) % 1;
        const wx = sx - r * 0.65 + u * r * 1.3;
        const wy = sy + Math.sin(i * 2.1 + u * 4) * r * 0.38;
        ctx.fillStyle = `rgba(255,255,255,${Math.sin(u * Math.PI) * 0.45})`;
        ctx.fillRect(wx, wy, Math.max(10, 42 * k), Math.max(1.5, 3 * k));
      }
      break;
    }
  }
}

// ——— Isla del Infinito (vista rediseñada en píxeles) ———

const ISLE_SZ = 96;
let isleCache: HTMLCanvasElement | null = null;
function infinityIsleSprite(): HTMLCanvasElement {
  if (isleCache) return isleCache;
  isleCache = pixelate(ISLE_SZ, ISLE_SZ, (c) => {
    const m = ISLE_SZ / 2;
    // Borde de espuma y plataforma escalonada de oro y mármol blanco
    ell(c, m, m + 5, 42, 30, '#d8f4ff');
    ell(c, m, m + 3, 39, 27, '#8f651d');
    ell(c, m, m + 1, 38, 26, '#e6b23a');
    ell(c, m, m, 34, 23, '#f7e1a0');
    ell(c, m, m - 1, 31, 20.5, '#fffcf2');
    // Anillo celeste interior
    c.strokeStyle = '#6fd0e8';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(m, m - 1, 26, 17, 0, 0, Math.PI * 2);
    c.stroke();
    // 4 pasarelas radiales de mármol con borde dorado
    for (const [x, y, w, h] of [[m - 4, m - 21, 8, 40], [m - 30, m - 4, 60, 8]] as const) {
      rect(c, x - 1, y - 1, w + 2, h + 2, '#d9a432');
      rect(c, x, y, w, h, '#fffbf0');
    }
    // Podio escalonado central
    ell(c, m + 2, m + 6, 18, 11, 'rgba(60,40,10,0.22)');
    rect(c, m - 16, m + 2, 32, 4, '#c4b490');
    rect(c, m - 14, m - 1, 28, 4, '#efe4c8');
    rect(c, m - 12, m - 4, 24, 4, '#ffffff');
    // Sombra interior bajo el techo del templo
    rect(c, m - 11, m - 18, 22, 14, '#362e3c');
    // Altar y cristal celestial brillando dentro de la columnata
    ell(c, m, m - 10, 4.5, 6, '#58dcf2');
    ell(c, m - 0.8, m - 11.5, 2.2, 3.2, '#e8fbff');
    // 6 columnas estriadas de mármol
    for (let i = 0; i < 6; i++) {
      const cx = m - 12 + i * 4.4;
      rect(c, cx, m - 18, 2.6, 14, '#e0d6be');
      rect(c, cx, m - 18, 1.3, 14, '#ffffff');
      rect(c, cx - 0.4, m - 19, 3.4, 1.5, '#f0c44e');
    }
    // Entablamento dorado y frontón clásico
    rect(c, m - 14, m - 22, 28, 3.5, '#c48f20');
    rect(c, m - 14, m - 22, 28, 2, '#ffd85a');
    poly(c, [m - 15, m - 22, m, m - 31, m + 15, m - 22], '#d4a02c');
    poly(c, [m - 11, m - 22.5, m, m - 29, m + 11, m - 22.5], '#fff5d0');
    // Estrella celestial en el frontón
    ell(c, m, m - 25.5, 2.4, 2.4, '#58dcf2');
    rect(c, m - 0.5, m - 28.5, 1, 6, '#ffffff');
    rect(c, m - 3, m - 26, 6, 1, '#ffffff');
    // 4 pebeteros dorados en las esquinas
    for (const [bx, by] of [[m - 21, m - 10], [m + 21, m - 10], [m - 20, m + 9], [m + 20, m + 9]] as const) {
      rect(c, bx - 2, by, 4, 3, '#a4701c');
      rect(c, bx - 2.5, by - 1.5, 5, 2, '#ffd24a');
      ell(c, bx, by - 3.5, 2, 2.5, '#ff8a1e');
      ell(c, bx, by - 3.5, 1, 1.5, '#fff4a8');
    }
  });
  return isleCache;
}

/** Isla del Infinito: halo dorado-celeste, anillo rúnico giratorio, templo clásico en píxeles y columna de luz. */
export function drawInfinityIsle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, k: number, t: number) {
  const p = 0.5 + 0.5 * Math.sin(t * 1.6);
  // Halo mágico dorado y cian sobre el mar
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.5);
  glow.addColorStop(0, `rgba(255,238,165,${0.48 + 0.18 * p})`);
  glow.addColorStop(0.55, `rgba(110,220,242,${0.18 + 0.08 * p})`);
  glow.addColorStop(1, 'rgba(255,236,160,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - r * 2.5, y - r * 2.5, r * 5, r * 5);

  // Anillo celestial giratorio con 8 nodos luminosos
  ctx.save();
  ctx.translate(x, y + 6 * k);
  ctx.scale(1, 0.72);
  ctx.strokeStyle = `rgba(255,218,108,${0.32 + 0.16 * p})`;
  ctx.lineWidth = Math.max(1.2, 2.4 * k);
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.24, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = t * 0.28 + (i * Math.PI) / 4;
    const nx = Math.cos(a) * r * 1.24;
    const ny = Math.sin(a) * r * 1.24;
    const s = Math.max(2, 5.5 * k);
    ctx.fillStyle = i % 2 ? '#8aeaff' : '#ffe680';
    ctx.fillRect(nx - s / 2, ny - s / 2, s, s);
  }
  ctx.restore();

  // Sprite pixel-art del templo e isla
  const sprite = infinityIsleSprite();
  const drawSize = r * 2.5;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, Math.round(x - drawSize / 2), Math.round(y - drawSize / 2), Math.round(drawSize), Math.round(drawSize));

  // Columna de luz vertical
  const beam = ctx.createLinearGradient(0, y - r * 3.1, 0, y - r * 0.15);
  beam.addColorStop(0, 'rgba(255,248,215,0)');
  beam.addColorStop(1, `rgba(255,248,215,${0.42 + 0.24 * p})`);
  ctx.fillStyle = beam;
  ctx.fillRect(x - r * 0.16, y - r * 3.1, r * 0.32, r * 2.95);

  // Destellos dorados y celestes subiendo
  const px = Math.max(2, Math.round(4 * k));
  for (let j = 0; j < 12; j++) {
    const life = (t * 0.3 + j * 0.19) % 1;
    const dx = Math.cos(j * 2.4 + t * 0.8) * r * 0.72;
    const dy = -life * r * 2.2;
    ctx.fillStyle = j % 3 === 0 ? `rgba(140,238,255,${1 - life})` : `rgba(255,218,96,${1 - life})`;
    ctx.fillRect(Math.round(x + dx), Math.round(y + dy), px, px);
  }
}
