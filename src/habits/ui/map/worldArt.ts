import type { EggKind } from '../../core/beast';
import { lanesAt, laneSpot } from '../../core/map';

/**
 * Arte del mapa: el terreno infinito de cada mundo (ruido en píxeles, por trozos que se guardan), sus adornos, sus
 * partículas y la forma de sus caminos. Todo sale de una semilla: el mismo mundo siempre se ve igual.
 */

type RGB = [number, number, number];
export type Particle = 'ember' | 'bubble' | 'spark' | 'snow' | 'wisp' | 'mist';

/** Mundo «unidades» por píxel del terreno: el terreno se ve en píxeles grandes, como el resto del juego. */
export const PIX = 4;
const CHUNK_PX = 64;
export const CHUNK = CHUNK_PX * PIX;

function makeNoise(seed: number) {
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
    // Estirado: el ruido suma tres capas y se queda cerca de 0,5; así llega a los extremos (lava, mar, picos).
    fbm: (x: number, y: number) =>
      Math.min(1, Math.max(0, (value(x, y) * 0.55 + value(x * 2.03, y * 2.03) * 0.3 + value(x * 4.1, y * 4.1) * 0.15 - 0.5) * 2.2 + 0.5)),
  };
}

const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const band = (v: number, from: number, to: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));

/** Adorno en píxeles: filas de caracteres; cada carácter, un color de `pal` (el punto, transparente). */
interface Sprite {
  rows: string[];
  pal: Record<string, string>;
}

interface Theme {
  /** Color del terreno según la altura `h`, la humedad `m` y un poco de grano `g` (0–1). */
  ground(h: number, m: number, g: number): RGB;
  /** Dónde pueden ir los adornos (no en la lava ni en el agua). */
  land(h: number): boolean;
  decor: Sprite[];
  particle: Particle;
  /** Color de la niebla y de su luz. */
  fog: RGB;
  glow: string;
}

const charred: Sprite = { rows: ['k.k.k', '.kkk.', '..k..', '.kk..', '..k..'], pal: { k: '#1b0f0c' } };
const vent: Sprite = { rows: ['.o.', 'oyo', 'kok'], pal: { o: '#ff6a1a', y: '#ffd04a', k: '#2a1410' } };
const rock: Sprite = { rows: ['.gg.', 'gGGg', 'gGGg', '.ww.'], pal: { g: '#2c4258', G: '#3f5d78', w: '#cfefff' } };
const kelp: Sprite = { rows: ['.k', 'k.', '.k', 'k.', 'kk'], pal: { k: '#1f7a63' } };
const spire: Sprite = { rows: ['..y..', '.yYy.', '.yYy.', 'sYYYs', 'sssss'], pal: { y: '#c9a227', Y: '#ffe14d', s: '#3a3550' } };
const rod: Sprite = { rows: ['y', 's', 's', 's', 'S'], pal: { y: '#fff27a', s: '#6c6580', S: '#2c2838' } };
const pine: Sprite = { rows: ['..w..', '.wgw.', 'wgggw', '.ggg.', 'ggggg', '..b..'], pal: { w: '#ffffff', g: '#5d7f8f', b: '#4a3a30' } };
const shard: Sprite = { rows: ['.c.', 'cCc', 'cCc', '.c.'], pal: { c: '#9fd8ff', C: '#e8f8ff' } };
const shroom: Sprite = { rows: ['.ppp.', 'pPPPp', '..s..', '..s..'], pal: { p: '#7a3cc9', P: '#c08bff', s: '#bfb3d6' } };
const twisted: Sprite = { rows: ['k...k', '.k.k.', '..k..', '.kk..', '..k..'], pal: { k: '#140d1c' } };
const stone: Sprite = { rows: ['.ss.', 'sSSs', '.ss.'], pal: { s: '#3c3a48', S: '#55526a' } };

const THEMES: Record<EggKind | 'mist', Theme> = {
  // Fuego: ríos de lava entre basalto y ceniza.
  fire: {
    ground: (h, m, g) => {
      if (h < 0.4) return mix([255, 196, 60], [214, 64, 20], band(h, 0.3, 0.4) + g * 0.15);
      if (h < 0.43) return mix([120, 30, 14], [52, 22, 18], band(h, 0.4, 0.43));
      return mix(mix([62, 30, 24], [96, 58, 42], band(m, 0.3, 0.8)), [38, 20, 16], g * 0.35);
    },
    land: (h) => h > 0.45,
    decor: [charred, vent, charred],
    particle: 'ember',
    fog: [26, 12, 10],
    glow: '#ff7a3d',
  },
  // Agua: mar profundo, bajíos y arena.
  water: {
    ground: (h, m, g) => {
      if (h < 0.47) return mix([10, 30, 70], [20, 64, 120], band(h, 0.25, 0.47) + g * 0.1);
      if (h < 0.55) return mix([30, 110, 160], [70, 170, 190], band(h, 0.47, 0.55));
      if (h < 0.58) return mix([214, 196, 140], [190, 170, 120], g);
      return mix(mix([40, 120, 100], [70, 150, 110], m), [30, 90, 80], g * 0.3);
    },
    land: (h) => h > 0.43,
    decor: [rock, kelp, rock],
    particle: 'bubble',
    fog: [8, 18, 34],
    glow: '#3d9bff',
  },
  // Electricidad: mesetas de pizarra con grietas que aún brillan.
  electric: {
    ground: (h, m, g) => {
      if (Math.abs(m - 0.5) < 0.012) return [255, 230, 90];
      if (Math.abs(m - 0.5) < 0.022) return [140, 110, 60];
      const base = h > 0.62 ? mix([92, 88, 120], [130, 126, 160], band(h, 0.62, 0.8)) : mix([36, 34, 52], [58, 54, 80], band(h, 0.3, 0.62));
      return mix(base, [24, 22, 36], g * 0.3);
    },
    land: () => true,
    decor: [spire, rod, stone],
    particle: 'spark',
    fog: [16, 14, 30],
    glow: '#ffd23d',
  },
  // Luz: nieve, lagos helados y cristales.
  light: {
    ground: (h, m, g) => {
      if (h < 0.4) return mix([150, 200, 230], [190, 230, 250], band(h, 0.28, 0.4) + (Math.abs(m - 0.5) < 0.01 ? 0.6 : 0));
      return mix(mix([220, 230, 245], [250, 252, 255], band(m, 0.3, 0.7)), [190, 205, 230], g * 0.35);
    },
    land: (h) => h > 0.42,
    decor: [pine, shard, pine],
    particle: 'snow',
    fog: [40, 48, 66],
    glow: '#dfe9ff',
  },
  // Sombra: bosque oscuro, ciénagas moradas y setas que brillan.
  shadow: {
    ground: (h, m, g) => {
      if (h < 0.38) return mix([30, 12, 46], [54, 24, 78], band(h, 0.25, 0.38) + g * 0.1);
      return mix(mix([20, 26, 30], [26, 52, 46], band(m, 0.35, 0.75)), [12, 12, 18], g * 0.4);
    },
    land: (h) => h > 0.4,
    decor: [twisted, shroom, twisted],
    particle: 'wisp',
    fog: [12, 8, 20],
    glow: '#a06bff',
  },
  // La bruma: un páramo gris donde todo se pierde.
  mist: {
    ground: (h, m, g) => mix(mix([52, 50, 62], [78, 76, 92], h), [40, 38, 48], g * 0.4 + m * 0.1),
    land: () => true,
    decor: [stone, twisted],
    particle: 'mist',
    fog: [30, 29, 38],
    glow: '#8f8ca8',
  },
};

export const themeOf = (egg: EggKind | null) => THEMES[egg ?? 'mist'];

/** Terreno de un mundo: trozos de CHUNK × CHUNK unidades dibujados una vez y guardados (los últimos 400). */
export class Terrain {
  private chunks = new Map<string, HTMLCanvasElement>();
  private noise;
  private theme: Theme;

  constructor(egg: EggKind | null, seed: number) {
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
    const { fbm, hash } = this.noise;
    for (let y = 0; y < CHUNK_PX; y++)
      for (let x = 0; x < CHUNK_PX; x++) {
        const wx = cx * CHUNK_PX + x;
        const wy = cy * CHUNK_PX + y;
        const h = fbm(wx * 0.018, wy * 0.018);
        const m = fbm(wx * 0.011 + 91, wy * 0.011 - 37);
        const [r, g, b] = this.theme.ground(h, m, hash(wx, wy));
        const i = (y * CHUNK_PX + x) * 4;
        img.data[i] = r;
        img.data[i + 1] = g;
        img.data[i + 2] = b;
        img.data[i + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
    // Adornos: unos pocos por trozo, siempre en el mismo sitio.
    for (let n = 0; n < 7; n++) {
      const x = Math.floor(hash(cx * 7 + n, cy * 13) * (CHUNK_PX - 8));
      const y = Math.floor(hash(cx * 11, cy * 5 + n) * (CHUNK_PX - 8));
      const h = fbm((cx * CHUNK_PX + x) * 0.018, (cy * CHUNK_PX + y) * 0.018);
      if (!this.theme.land(h) || hash(cx + n, cy - n) < 0.35) continue;
      const s = this.theme.decor[n % this.theme.decor.length];
      s.rows.forEach((row, ry) =>
        [...row].forEach((ch, rx) => {
          if (ch === '.') return;
          ctx.fillStyle = s.pal[ch];
          ctx.fillRect(x + rx, y + ry, 1, 1);
        }),
      );
    }
    if (this.chunks.size > 400) this.chunks.delete(this.chunks.keys().next().value!);
    this.chunks.set(key, c);
    return c;
  }
}

export interface MapNode {
  x: number;
  y: number;
  lanes: number;
}

/**
 * Forma de los caminos de un mundo: avanzan en una dirección que va cambiando (cada zona tira hacia un lado) y se
 * abren en carriles a izquierda y derecha. Devuelve, por casilla, la posición de cada carril.
 */
export function layoutWorld(world: number, count: number): MapNode[][] {
  const { hash } = makeNoise(world * 31 + 7);
  const out: MapNode[][] = [];
  let x = 0;
  let y = 0;
  let angle = -Math.PI / 2;
  for (let k = 0; k < count; k++) {
    const zone = Math.floor(k / 10);
    const heading = -Math.PI / 2 + (hash(zone, 1) - 0.5) * 2.4;
    if (k > 0) {
      angle += (heading - angle) * 0.3 + (hash(k, 2) - 0.5) * 0.7;
      const step = 140 + hash(k, 3) * 40;
      x += Math.cos(angle) * step;
      y += Math.sin(angle) * step;
    }
    const lanes = lanesAt(world, k);
    const nx = -Math.sin(angle);
    const ny = Math.cos(angle);
    out.push(
      Array.from({ length: lanes }, (_, l) => {
        const off = (laneSpot(l, lanes) - 0.5) * 2 * (lanes > 1 ? 130 : 0) + (hash(k, l + 5) - 0.5) * 40;
        return { x: x + nx * off, y: y + ny * off, lanes };
      }),
    );
  }
  return out;
}
