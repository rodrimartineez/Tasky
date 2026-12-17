import type { EggKind } from '../../core/beast';
import { hash } from '../../core/map';

/**
 * Arte de los mapas: el terreno infinito de cada mundo (ruido en píxeles, por trozos que se guardan), sus adornos,
 * sus partículas, el color de su niebla y sus jefes. Todo sale de una semilla: el mismo mundo siempre se ve igual.
 * Los dibujos se trazan con formas en un lienzo pequeño y se «pixelan» (alfa a todo o nada) para verse en píxeles.
 */

export type RGB = [number, number, number];
export type Particle = 'ember' | 'bubble' | 'spark' | 'glint' | 'leaf' | 'gust';

/** Unidades del mundo por píxel del terreno: el terreno se ve en píxeles grandes, como el resto del juego. */
const PIX = 4;
const CHUNK_PX = 64;
export const CHUNK = CHUNK_PX * PIX;

export function makeNoise(seed: number) {
  const h = (x: number, y: number) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2246822519);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const value = (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const a = h(xi, yi);
    const b = h(xi + 1, yi);
    const c = h(xi, yi + 1);
    const d = h(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  return {
    hash: h,
    // Estirado: el ruido suma tres capas y se queda cerca de 0,5; así llega a los extremos (lava, lagos, picos).
    fbm: (x: number, y: number) =>
      Math.min(1, Math.max(0, (value(x, y) * 0.55 + value(x * 2.03, y * 2.03) * 0.3 + value(x * 4.1, y * 4.1) * 0.15 - 0.5) * 2.2 + 0.5)),
  };
}

const mix = (a: RGB, b: RGB, t: number): RGB => {
  t = Math.min(1, Math.max(0, t));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
};
const band = (v: number, from: number, to: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));
export const rgba = ([r, g, b]: RGB, a: number) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

/** Dibujo en píxeles: se traza en un lienzo de w × h y el alfa se deja a todo o nada. */
export function pixelate(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  draw(c);
  const img = c.getImageData(0, 0, w, h);
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = img.data[i] > 100 ? 255 : 0;
  c.putImageData(img, 0, 0);
  return cv;
}

const ell = (c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string) => {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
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
  c.fillRect(x, y, w, h);
};

/** Adorno: se dibuja una vez por variante (`v` = 0, 1, 2) en un lienzo de 16 × 16. */
type Decor = (c: CanvasRenderingContext2D, v: number) => void;

/** Material de los nodos: su cara de arriba, su lado y su borde, del mismo mundo. */
export interface NodeSkin {
  top: string;
  side: string;
  rim: string;
  /** Cara de arriba cuando está completado. */
  done: string;
}

export interface Theme {
  /** Color del terreno según la altura `h`, la humedad `m`, un segundo ruido `n` y un poco de grano `g` (0–1). */
  ground(h: number, m: number, n: number, g: number): RGB;
  /** Dónde pueden ir los adornos. */
  land(h: number, m: number): boolean;
  decor: Decor[];
  particle: Particle;
  /** Niebla: su color y su luz. */
  fog: RGB;
  glow: string;
  path: string;
  node: NodeSkin;
}

// ——— Adornos de cada mundo ———

const volcanoCone: Decor = (c, v) => {
  poly(c, [1, 15, 6, 4 + v, 10, 4 + v, 15, 15], '#3a2420');
  poly(c, [4, 15, 7, 5 + v, 8, 15], '#5a3428');
  rect(c, 6, 4 + v, 4, 1, '#ff7a1e');
  rect(c, 7, 5 + v, 2, 3, '#ffb03a');
  rect(c, 8, 8 + v, 1, 4, '#d84a10');
};
const charTree: Decor = (c, v) => {
  rect(c, 7, 5, 2, 11, '#1e100c');
  poly(c, [8, 8, 3 + v, 3, 4 + v, 3, 8, 7], '#1e100c');
  poly(c, [8, 6, 13 - v, 1, 14 - v, 2, 9, 7], '#1e100c');
  rect(c, 7, 12, 1, 1, '#ff6a1a');
};
const obsidian: Decor = (c, v) => {
  poly(c, [3, 15, 5, 6 - v, 8, 15], '#140c18');
  poly(c, [7, 15, 10, 3 + v, 13, 15], '#22162a');
  rect(c, 9, 6 + v, 1, 4, '#6a4a8a');
};
const emberPool: Decor = (c) => {
  ell(c, 8, 12, 6, 3, '#2a1410');
  ell(c, 8, 12, 4.5, 2, '#d23a10');
  ell(c, 7, 11.6, 2.5, 1, '#ffc04a');
};
const lily: Decor = (c, v) => {
  ell(c, 8, 10, 6, 3.5, '#2a8a4a');
  c.globalCompositeOperation = 'destination-out';
  poly(c, [8, 10, 14, 8, 14, 11], '#000');
  c.globalCompositeOperation = 'source-over';
  ell(c, 6, 9, 2.5, 1.2, '#46b864');
  if (v !== 1) {
    ell(c, 7, 7, 2, 2, '#f0a0d0');
    rect(c, 7, 6, 1, 1, '#ffe0f0');
  }
};
const reeds: Decor = (c, v) => {
  for (let i = 0; i < 4; i++) {
    const x = 4 + i * 2.5;
    rect(c, x, 4 + ((i + v) % 3), 1, 12, i % 2 ? '#3a7a3a' : '#2e6a30');
    if (i % 2 === 0) rect(c, x - 0.5, 3 + ((i + v) % 3), 2, 3, '#7a4a24');
  }
};
const mossStone: Decor = (c, v) => {
  ell(c, 8, 11, 6 - v * 0.5, 4, '#4a5a66');
  ell(c, 7, 10, 5, 3, '#6a7c88');
  ell(c, 6, 8.5, 3.5, 1.5, '#4caa5a');
};
const coral: Decor = (c, v) => {
  const col = ['#ff7a9a', '#ffa64a', '#c07aff'][v];
  rect(c, 7, 7, 2, 9, col);
  rect(c, 4, 9, 2, 5, col);
  rect(c, 10, 5, 2, 7, col);
  rect(c, 5, 13, 6, 2, col);
};
const teslaSpire: Decor = (c, v) => {
  poly(c, [5, 15, 7, 3, 9, 3, 11, 15], '#3a3550');
  rect(c, 7, 6, 2, 1, '#8a84a8');
  rect(c, 7, 10, 2, 1, '#8a84a8');
  ell(c, 8, 3, 2.5, 2.5, v === 2 ? '#fff7a0' : '#ffe14d');
  rect(c, 8, 0, 1, 2, '#fffbd0');
};
const chargedCrystal: Decor = (c, v) => {
  poly(c, [4, 15, 6, 6 + v, 8, 15], '#b8a020');
  poly(c, [7, 15, 9, 2 + v, 12, 15], '#ffe14d');
  rect(c, 9, 5 + v, 1, 6, '#fffbd0');
};
const pylon: Decor = (c) => {
  rect(c, 7, 2, 2, 14, '#4a4558');
  rect(c, 3, 4, 10, 1, '#4a4558');
  rect(c, 4, 7, 8, 1, '#4a4558');
  rect(c, 3, 5, 1, 1, '#ffe14d');
  rect(c, 12, 5, 1, 1, '#ffe14d');
};
const boulder: Decor = (c, v) => {
  ell(c, 8, 11, 7 - v, 5, '#5a4430');
  ell(c, 7, 10, 5.5 - v, 4, '#8a6a48');
  ell(c, 6, 8.5, 3, 1.5, '#b08a60');
};
const quartz: Decor = (c, v) => {
  const [a, b] = v === 1 ? ['#7a4ac0', '#c8a0ff'] : ['#8ac8e8', '#e8f8ff'];
  poly(c, [3, 15, 5, 8, 7, 15], a);
  poly(c, [6, 15, 8, 2, 11, 15], a);
  poly(c, [10, 15, 12, 7, 14, 15], a);
  rect(c, 8, 4, 1, 8, b);
  rect(c, 12, 9, 1, 4, b);
};
const rockPillar: Decor = (c, v) => {
  rect(c, 5, 3 + v, 6, 13 - v, '#6a5038');
  rect(c, 5, 3 + v, 2, 13 - v, '#8a6a48');
  rect(c, 4, 2 + v, 8, 2, '#a07c54');
  rect(c, 6, 9, 3, 1, '#4a3424');
};
const bigTree: Decor = (c, v) => {
  rect(c, 7, 9, 2, 7, '#5a3a20');
  ell(c, 8, 7, 7, 6 - v * 0.5, '#1e5a24');
  ell(c, 7, 6, 5.5, 4.5, '#2e8030');
  ell(c, 6, 4.5, 3, 2, '#4aa840');
};
const flowerBush: Decor = (c, v) => {
  ell(c, 8, 11, 6, 4, '#2a7a30');
  const col = ['#ff6aa0', '#ffe04a', '#a07aff'][v];
  for (const [x, y] of [[5, 9], [9, 8], [11, 11], [7, 12]]) rect(c, x, y, 2, 2, col);
};
const mushroom: Decor = (c, v) => {
  rect(c, 7, 9, 2, 6, '#e8dcc0');
  ell(c, 8, 9, 5, 3, v === 2 ? '#e05a30' : '#c83a3a');
  rect(c, 6, 8, 1, 1, '#ffffff');
  rect(c, 9, 7, 1, 1, '#ffffff');
};
const fern: Decor = (c, v) => {
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * 0.5;
    c.strokeStyle = i % 2 ? '#3a9a3a' : '#2a7a2a';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(8, 15);
    c.quadraticCurveTo(8 + Math.cos(a) * 4, 15 + Math.sin(a) * 6, 8 + Math.cos(a) * (6 + v), 15 + Math.sin(a) * (10 - v));
    c.stroke();
  }
};
const cloudTuft: Decor = (c, v) => {
  ell(c, 6, 10, 4, 3, '#dfe8f2');
  ell(c, 10, 9, 4.5 - v * 0.5, 3.5, '#ffffff');
  ell(c, 8, 11, 6, 2.5, '#ffffff');
};
const floatingRock: Decor = (c, v) => {
  poly(c, [3, 7, 13, 7, 10, 14 - v, 7, 15 - v], '#7a7068');
  rect(c, 3, 5, 10, 3, '#8ac46a');
  rect(c, 4, 5, 3, 1, '#b8e090');
};
const pinwheel: Decor = (c, v) => {
  rect(c, 7, 7, 1, 9, '#a08a6a');
  const r = v * 0.4;
  for (let i = 0; i < 4; i++) {
    const a = r + (i * Math.PI) / 2;
    poly(c, [7.5, 7, 7.5 + Math.cos(a) * 5, 7 + Math.sin(a) * 5, 7.5 + Math.cos(a + 0.7) * 3, 7 + Math.sin(a + 0.7) * 3], i % 2 ? '#e8f4ff' : '#9cc8e8');
  }
};
const windBush: Decor = (c, v) => {
  for (let i = 0; i < 6; i++) {
    c.strokeStyle = i % 2 ? '#b8d8a0' : '#94bc80';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(5 + i, 15);
    c.quadraticCurveTo(6 + i, 9, 13 + v + i * 0.3, 6 + i * 0.6);
    c.stroke();
  }
};

/** Pixela cada adorno en sus tres variantes (una vez). */
const decorCache = new Map<Decor, HTMLCanvasElement[]>();
const decorSprites = (d: Decor) => {
  let hit = decorCache.get(d);
  if (!hit) decorCache.set(d, (hit = [0, 1, 2].map((v) => pixelate(16, 16, (c) => d(c, v)))));
  return hit;
};

export const THEMES: Record<EggKind, Theme> = {
  // Fuego: ríos de lava entre basalto, grietas incandescentes y llanuras de ceniza.
  fire: {
    ground: (h, m, n, g) => {
      if (h < 0.28) return mix([255, 210, 80], [220, 60, 16], band(h, 0.16, 0.28) + g * 0.2);
      if (h < 0.33) return mix([150, 36, 12], [50, 20, 16], band(h, 0.28, 0.33));
      if (Math.abs(n - 0.5) < 0.008) return [255, 120, 30];
      if (Math.abs(n - 0.5) < 0.016) return [110, 34, 16];
      const ash = mix([58, 34, 30], [104, 92, 88], band(m, 0.55, 0.85));
      return mix(mix([42, 24, 22], ash, band(h, 0.4, 0.7)), [28, 16, 14], g * 0.35);
    },
    land: (h) => h > 0.36,
    decor: [volcanoCone, charTree, obsidian, emberPool, charTree],
    particle: 'ember',
    fog: [34, 14, 10],
    glow: '#ff6a2a',
    path: 'rgba(255,170,90,0.85)',
    node: { top: '#3a2622', side: '#1c100e', rim: '#ff7a2a', done: '#d2551e' },
  },
  // Agua: lagos profundos, bajíos, ríos, arena y orillas verdes.
  water: {
    ground: (h, m, n, g) => {
      if (h < 0.44) return mix([12, 40, 90], [24, 84, 150], band(h, 0.2, 0.44) + g * 0.08);
      if (h < 0.52) return mix([40, 130, 180], [90, 190, 210], band(h, 0.44, 0.52));
      if (Math.abs(n - 0.5) < 0.018) return mix([60, 150, 210], [120, 210, 240], g);
      if (h < 0.55) return mix([220, 204, 150], [196, 176, 124], g);
      return mix(mix([46, 128, 96], [86, 168, 104], m), [30, 96, 78], g * 0.3);
    },
    land: (h, m) => h > 0.55 || (h > 0.44 && m > 0.6),
    decor: [reeds, mossStone, lily, coral, reeds],
    particle: 'bubble',
    fog: [10, 26, 46],
    glow: '#4aaaff',
    path: 'rgba(220,240,255,0.85)',
    node: { top: '#4a6a7a', side: '#1e3440', rim: '#6ad0ff', done: '#2e8ad0' },
  },
  // Electricidad: mesetas de pizarra con grietas que aún brillan y suelo cargado.
  electric: {
    ground: (h, m, n, g) => {
      if (Math.abs(m - 0.5) < 0.01) return [255, 236, 100];
      if (Math.abs(m - 0.5) < 0.02) return [150, 120, 50];
      if (Math.abs(n - 0.5) < 0.006) return [180, 170, 255];
      const base = h > 0.62 ? mix([92, 88, 124], [140, 134, 172], band(h, 0.62, 0.85)) : mix([30, 28, 46], [58, 54, 82], band(h, 0.25, 0.62));
      return mix(base, [20, 18, 32], g * 0.3);
    },
    land: () => true,
    decor: [teslaSpire, chargedCrystal, pylon, chargedCrystal],
    particle: 'spark',
    fog: [18, 16, 36],
    glow: '#ffd23d',
    path: 'rgba(255,236,140,0.85)',
    node: { top: '#3a3654', side: '#1a1828', rim: '#ffe14d', done: '#c8a820' },
  },
  // Piedra: cañones en estratos, acantilados, vetas minerales y cristales.
  stone: {
    ground: (h, m, n, g) => {
      const layer = Math.floor(h * 9);
      const edge = h * 9 - layer < 0.12;
      if (Math.abs(n - 0.5) < 0.007) return m > 0.5 ? [180, 140, 255] : [140, 220, 240];
      const base = mix([84, 60, 40], [196, 160, 116], layer / 8);
      return mix(edge ? mix(base, [40, 28, 20], 0.6) : base, [60, 44, 30], g * 0.25 + (m > 0.7 ? 0.15 : 0));
    },
    land: (h) => h * 9 - Math.floor(h * 9) > 0.25,
    decor: [boulder, quartz, rockPillar, quartz, boulder],
    particle: 'glint',
    fog: [40, 30, 22],
    glow: '#e0a060',
    path: 'rgba(240,220,180,0.85)',
    node: { top: '#8a6a4a', side: '#3a2a1c', rim: '#e8c080', done: '#b07a3a' },
  },
  // Planta: bosque espeso, claros con flores, raíces y estanques.
  plant: {
    ground: (h, m, n, g) => {
      if (h < 0.3) return mix([20, 60, 56], [40, 100, 80], band(h, 0.15, 0.3));
      if (Math.abs(n - 0.5) < 0.006) return [96, 64, 36];
      if (g > 0.992) return [[255, 110, 160], [255, 230, 90], [180, 130, 255]][Math.floor(g * 1000) % 3] as RGB;
      const canopy = band(m, 0.55, 0.75);
      return mix(mix([70, 150, 60], [24, 80, 34], canopy), [36, 96, 40], g * 0.35);
    },
    land: (h) => h > 0.32,
    decor: [bigTree, fern, flowerBush, mushroom, bigTree, fern],
    particle: 'leaf',
    fog: [14, 34, 18],
    glow: '#7ae05a',
    path: 'rgba(240,230,180,0.85)',
    node: { top: '#5a4a32', side: '#2a2014', rim: '#8ae06a', done: '#4aa040' },
  },
  // Viento: islas flotantes de hierba pálida sobre un mar de nubes.
  wind: {
    ground: (h, m, n, g) => {
      if (h < 0.42) {
        const cloud = band(n, 0.45, 0.75);
        return mix(mix([150, 190, 230], [196, 222, 246], band(h, 0.1, 0.42)), [250, 252, 255], cloud * 0.9 + g * 0.05);
      }
      if (h < 0.47) return mix([110, 100, 96], [150, 140, 130], g);
      return mix(mix([176, 214, 150], [214, 236, 190], m), [150, 190, 130], g * 0.3);
    },
    land: (h) => h > 0.48,
    decor: [windBush, pinwheel, floatingRock, cloudTuft, windBush],
    particle: 'gust',
    fog: [196, 212, 232],
    glow: '#ffffff',
    path: 'rgba(120,150,190,0.8)',
    node: { top: '#d8e4ee', side: '#7a8a9c', rim: '#ffffff', done: '#9cc8ec' },
  },
};

export const themeOf = (egg: EggKind) => THEMES[egg];

/** Píxel del terreno de un tema en el punto (wx, wy) del lienzo de terreno. */
export function sampleTheme(theme: Theme, noise: ReturnType<typeof makeNoise>, wx: number, wy: number): RGB {
  const h = noise.fbm(wx * 0.018, wy * 0.018);
  const m = noise.fbm(wx * 0.011 + 91, wy * 0.011 - 37);
  const n = noise.fbm(wx * 0.014 - 53, wy * 0.014 + 71);
  return theme.ground(h, m, n, noise.hash(wx, wy));
}

/** Terreno de un mundo: trozos de CHUNK × CHUNK unidades dibujados una vez y guardados (los últimos 400). */
export class Terrain {
  private chunks = new Map<string, HTMLCanvasElement>();
  private noise;
  private theme: Theme;

  constructor(egg: EggKind, seed: number) {
    this.theme = themeOf(egg);
    this.noise = makeNoise(seed);
  }

  chunk(cx: number, cy: number): HTMLCanvasElement {
    const key = `${cx},${cy}`;
    const hit = this.chunks.get(key);
    if (hit) return hit;
    const c = document.createElement('canvas');
    c.width = c.height = CHUNK_PX;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(CHUNK_PX, CHUNK_PX);
    for (let y = 0; y < CHUNK_PX; y++)
      for (let x = 0; x < CHUNK_PX; x++) {
        const [r, g, b] = sampleTheme(this.theme, this.noise, cx * CHUNK_PX + x, cy * CHUNK_PX + y);
        const i = (y * CHUNK_PX + x) * 4;
        img.data[i] = r;
        img.data[i + 1] = g;
        img.data[i + 2] = b;
        img.data[i + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
    // Adornos: unos pocos por trozo, siempre en el mismo sitio, con una sombra suave debajo.
    const { fbm, hash: hh } = this.noise;
    for (let k = 0; k < 9; k++) {
      const x = Math.floor(hh(cx * 7 + k, cy * 13) * (CHUNK_PX - 16));
      const y = Math.floor(hh(cx * 11, cy * 5 + k) * (CHUNK_PX - 16));
      const wx = cx * CHUNK_PX + x + 8;
      const wy = cy * CHUNK_PX + y + 14;
      if (!this.theme.land(fbm(wx * 0.018, wy * 0.018), fbm(wx * 0.011 + 91, wy * 0.011 - 37)) || hh(cx + k, cy - k) < 0.3) continue;
      const d = this.theme.decor[Math.floor(hh(k, cx * 3 + cy) * this.theme.decor.length)];
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x + 3, y + 14, 10, 2);
      ctx.drawImage(decorSprites(d)[Math.floor(hh(cx, cy + k) * 3)], x, y);
    }
    if (this.chunks.size > 400) this.chunks.delete(this.chunks.keys().next().value!);
    this.chunks.set(key, c);
    return c;
  }
}

export interface MapNode {
  x: number;
  y: number;
}

/**
 * Forma del camino de un mundo: un solo camino que avanza en cualquier dirección, con un rumbo que cambia en cada
 * tramo de 7 niveles y sin pisar lo ya recorrido. Antes del jefe y del contador deja más sitio.
 */
export function layoutWorld(world: number, count: number): MapNode[] {
  const r = (a: number, b: number) => hash(world * 7919 + a, b) / 4294967296;
  const out: MapNode[] = [];
  let x = 0;
  let y = 0;
  let angle = r(0, 9) * Math.PI * 2;
  for (let d = 0; d < count; d++) {
    if (d > 0) {
      const seg = Math.floor((d - 1) / 7);
      const heading = angle + (r(seg, 1) - 0.5) * 2.6;
      const want = angle + (heading - angle) * 0.35 + (r(d, 2) - 0.5) * 0.9;
      const step = d >= count - 2 ? 280 : 170 + r(d, 3) * 50;
      // Se prueba el rumbo deseado y, si choca con lo recorrido, se gira poco a poco hacia un lado y otro.
      let best = want;
      for (let i = 0; i < 16; i++) {
        const a = want + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.35;
        const nx = x + Math.cos(a) * step;
        const ny = y + Math.sin(a) * step;
        if (out.slice(0, -2).every((p) => Math.hypot(p.x - nx, p.y - ny) > 330)) {
          best = a;
          break;
        }
      }
      angle = best;
      x += Math.cos(angle) * step;
      y += Math.sin(angle) * step;
    }
    out.push({ x, y });
  }
  return out;
}

// ——— Jefes finales: un emblema en píxeles por mundo (32 × 32) ———

const BOSSES: Record<EggKind, (c: CanvasRenderingContext2D) => void> = {
  // Magmarca: un volcán con cara, ojos de lava y la boca abierta.
  fire: (c) => {
    poly(c, [2, 31, 11, 6, 21, 6, 30, 31], '#3a1e18');
    poly(c, [6, 31, 13, 8, 16, 31], '#5a2e22');
    poly(c, [11, 6, 13, 1, 16, 4, 19, 0, 21, 6], '#ff7a1e');
    rect(c, 13, 3, 6, 3, '#ffd04a');
    poly(c, [9, 16, 14, 14, 14, 18], '#ffb03a');
    poly(c, [23, 16, 18, 14, 18, 18], '#ffb03a');
    poly(c, [10, 23, 22, 23, 19, 28, 13, 28], '#140806');
    rect(c, 13, 23, 2, 2, '#ffe0b0');
    rect(c, 18, 23, 2, 2, '#ffe0b0');
    rect(c, 14, 6, 2, 8, '#ff7a1e');
  },
  // Leviaria: una serpiente marina que asoma con su corona de aletas.
  water: (c) => {
    ell(c, 16, 28, 14, 3.5, '#1e78d0');
    c.strokeStyle = '#2a5aa0';
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(6, 29);
    c.bezierCurveTo(4, 14, 24, 20, 18, 8);
    c.stroke();
    ell(c, 18, 8, 7, 5, '#3a7ad0');
    poly(c, [12, 6, 10, 0, 15, 4, 18, 0, 20, 4, 25, 1, 23, 7], '#8ae0ff');
    rect(c, 20, 7, 2, 2, '#fff0a0');
    rect(c, 22, 10, 4, 1, '#0a2a5a');
    rect(c, 8, 18, 3, 2, '#8ae0ff');
  },
  // Voltarca: un ojo enorme dentro de una nube de tormenta.
  electric: (c) => {
    ell(c, 9, 14, 8, 6, '#3a3654');
    ell(c, 22, 13, 9, 7, '#4a4668');
    ell(c, 16, 9, 8, 7, '#5a567a');
    ell(c, 16, 14, 7, 4.5, '#fffbe0');
    ell(c, 16, 14, 3.5, 3.5, '#ffd23d');
    ell(c, 16, 14, 1.6, 2.6, '#1a1428');
    poly(c, [9, 20, 13, 20, 10, 26, 13, 26, 7, 32, 9, 26, 6, 26], '#ffe14d');
    poly(c, [21, 20, 25, 20, 22, 25, 26, 25, 19, 31, 21, 25, 18, 25], '#ffe14d');
  },
  // Gólmorak: la cabeza de un coloso de roca con cristales en los hombros.
  stone: (c) => {
    poly(c, [5, 31, 4, 12, 9, 5, 23, 5, 28, 12, 27, 31], '#6a5038');
    poly(c, [5, 31, 4, 12, 9, 5, 14, 5, 12, 31], '#8a6a48');
    rect(c, 8, 14, 16, 3, '#3a2a1c');
    rect(c, 10, 14, 3, 2, '#9ae8ff');
    rect(c, 19, 14, 3, 2, '#9ae8ff');
    rect(c, 11, 22, 10, 3, '#3a2a1c');
    poly(c, [1, 14, 3, 4, 6, 14], '#b088ff');
    poly(c, [26, 14, 29, 3, 31, 14], '#8ac8e8');
    rect(c, 15, 6, 1, 6, '#4a3424');
  },
  // Silvaterra: un árbol madre con cara entre las raíces.
  plant: (c) => {
    ell(c, 16, 9, 15, 9, '#1e5a24');
    ell(c, 13, 7, 10, 6, '#2e8030');
    ell(c, 10, 5, 5, 3, '#4aa840');
    rect(c, 11, 14, 10, 14, '#5a3a20');
    poly(c, [11, 28, 4, 31, 12, 31], '#5a3a20');
    poly(c, [21, 28, 28, 31, 20, 31], '#5a3a20');
    rect(c, 13, 18, 2, 2, '#c8ff6a');
    rect(c, 17, 18, 2, 2, '#c8ff6a');
    rect(c, 14, 23, 4, 1, '#2a1a0c');
    for (const [x, y] of [[6, 6], [24, 4], [20, 11], [4, 11]]) rect(c, x, y, 2, 2, '#ff8ab8');
  },
  // Aeloria: un espíritu del viento, un remolino con ojos y alas de nube.
  wind: (c) => {
    ell(c, 6, 14, 6, 4, '#ffffff');
    ell(c, 26, 14, 6, 4, '#ffffff');
    ell(c, 16, 13, 8, 8, '#e8f4ff');
    c.strokeStyle = '#9cc8e8';
    c.lineWidth = 2;
    c.beginPath();
    for (let i = 0; i < 40; i++) {
      const a = i * 0.35;
      const rr = 1 + i * 0.25;
      c.lineTo(16 + Math.cos(a) * rr, 22 + Math.sin(a) * rr * 0.4 + i * 0.2);
    }
    c.stroke();
    rect(c, 12, 11, 2, 3, '#3c5a70');
    rect(c, 18, 11, 2, 3, '#3c5a70');
    poly(c, [10, 6, 16, 1, 22, 6], '#c2e6f2');
  },
};
const bossCache = new Map<EggKind, HTMLCanvasElement>();
export function bossSprite(egg: EggKind): HTMLCanvasElement {
  let hit = bossCache.get(egg);
  if (!hit) bossCache.set(egg, (hit = pixelate(32, 32, BOSSES[egg])));
  return hit;
}

/** Santuario (niveles 7 y 14): un arco de piedra con una llama del color del mundo. */
const shrineCache = new Map<string, HTMLCanvasElement>();
export function shrineSprite(glow: string): HTMLCanvasElement {
  let hit = shrineCache.get(glow);
  if (!hit)
    shrineCache.set(
      glow,
      (hit = pixelate(16, 16, (c) => {
        rect(c, 2, 4, 3, 12, '#8a8494');
        rect(c, 11, 4, 3, 12, '#8a8494');
        rect(c, 1, 2, 14, 3, '#b0aabb');
        rect(c, 2, 4, 1, 12, '#5a5464');
        ell(c, 8, 11, 2.5, 3.5, glow);
        ell(c, 8, 12, 1.2, 1.8, '#ffffff');
      })),
    );
  return hit;
}

/** Partículas de ambiente, en pantalla (nunca se acaban). */
export interface Mote {
  x: number;
  y: number;
  v: number;
  t: number;
}
export function drawMotes(ctx: CanvasRenderingContext2D, parts: Mote[], kind: Particle, W: number, H: number, dt: number) {
  while (parts.length < 80) parts.push({ x: Math.random() * W, y: Math.random() * H, v: 0.5 + Math.random(), t: Math.random() * 10 });
  for (const p of parts) {
    p.t += dt;
    switch (kind) {
      case 'ember':
        p.y -= p.v * 0.9;
        p.x += Math.sin(p.t * 2) * 0.5;
        ctx.fillStyle = `rgba(255,${120 + 90 * Math.sin(p.t * 5)},40,${0.5 + 0.4 * Math.sin(p.t * 3)})`;
        ctx.fillRect(p.x, p.y, 3, 3);
        if (p.v > 1.3) {
          ctx.fillStyle = 'rgba(70,60,60,0.10)';
          ctx.fillRect(p.x - 8, p.y + 20, 20, 10);
        }
        break;
      case 'bubble':
        p.y -= p.v * 0.45;
        p.x += Math.sin(p.t * 1.3) * 0.3;
        ctx.strokeStyle = `rgba(190,235,255,${0.35 + 0.25 * Math.sin(p.t * 2)})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(p.x, p.y, 3 + p.v * 2, 3 + p.v * 2);
        if (Math.sin(p.t * 3 + p.v * 7) > 0.97) {
          ctx.fillStyle = 'rgba(255,255,255,0.8)';
          ctx.fillRect(p.x - 3, p.y, 9, 1);
          ctx.fillRect(p.x + 1, p.y - 4, 1, 9);
        }
        break;
      case 'spark':
        if (Math.sin(p.t * 7 + p.v * 9) > 0.85) {
          ctx.fillStyle = 'rgba(255,240,120,0.9)';
          ctx.fillRect(p.x, p.y, 2, 6);
          ctx.fillRect(p.x + 2, p.y + 5, 2, 5);
        }
        break;
      case 'glint':
        p.y -= p.v * 0.1;
        p.x += Math.sin(p.t * 0.6) * 0.2;
        ctx.fillStyle = 'rgba(220,200,170,0.25)';
        ctx.fillRect(p.x, p.y, 2, 2);
        if (Math.sin(p.t * 2 + p.v * 11) > 0.95) {
          ctx.fillStyle = p.v > 1 ? 'rgba(210,180,255,0.9)' : 'rgba(180,240,255,0.9)';
          ctx.fillRect(p.x - 3, p.y, 7, 1);
          ctx.fillRect(p.x, p.y - 3, 1, 7);
        }
        break;
      case 'leaf': {
        p.y += p.v * 0.5;
        p.x += Math.sin(p.t * 1.4 + p.v) * 0.8;
        if (p.v > 1.2) {
          ctx.fillStyle = `rgba(220,255,120,${0.3 + 0.6 * Math.max(0, Math.sin(p.t * 2.5))})`;
          ctx.fillRect(p.x, p.y, 2, 2);
        } else {
          ctx.fillStyle = p.v > 0.85 ? 'rgba(255,150,190,0.8)' : 'rgba(110,180,70,0.85)';
          const w = Math.abs(Math.sin(p.t * 3)) * 4 + 1;
          ctx.fillRect(p.x, p.y, w, 3);
        }
        break;
      }
      case 'gust':
        p.x += p.v * 2.4;
        p.y += Math.sin(p.t * 1.2) * 0.3;
        if (p.v > 1.1) {
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.fillRect(p.x, p.y, 26 * p.v, 1);
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.fillRect(p.x, p.y, 4, 2);
          ctx.fillRect(p.x + 1, p.y + 2, 2, 1);
        }
        break;
    }
    if (p.y < -30) p.y = H + 5;
    if (p.y > H + 30) p.y = -5;
    if (p.x < -60) p.x = W + 5;
    if (p.x > W + 60) p.x = -55;
  }
}
