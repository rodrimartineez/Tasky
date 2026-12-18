/**
 * Motor de dibujo de la bestia: las partes se describen como formas (trazados en un espacio de diseño de 96×96) y
 * se convierten en pixel art: sombreado por rampas de color con la luz arriba a la izquierda, tramado ordenado en
 * las transiciones y contorno selectivo (exterior oscuro; entre partes, el tono más oscuro de la parte de delante).
 * El mismo dibujo sirve a cualquier resolución (128 px en su pantalla, 48 px en la partida).
 */

/** Colores de una rampa, del más oscuro al más claro. */
export type Ramp = readonly string[];

export const DESIGN = 96;
const BAYER = [0, 2, 3, 1];

const rgb = (hex: string) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

export interface PartOptions {
  /** Centro y radio de la parte (unidades de diseño): de ahí sale la luz. */
  cx: number;
  cy: number;
  r: number;
  /** Desplaza el punto de luz (por defecto, arriba a la izquierda). */
  lightX?: number;
  lightY?: number;
  /** Sin sombreado: un solo color (ojos, marcas). */
  flat?: boolean;
  /** No dibujar línea de separación con lo que hay detrás. */
  noInnerLine?: boolean;
  /** Fuerza del tramado Bayer en las transiciones (por defecto 14; menor = más difuminado). */
  dither?: number;
}

export class PixelCanvas {
  readonly size: number;
  private readonly k: number;
  private readonly rgba: Uint8ClampedArray;
  private readonly ids: Uint16Array;
  /** Por parte: su tono más oscuro y si lleva línea interior. Los ids 0 (vacío) y 1 (píxeles sueltos) están reservados. */
  private readonly darkest: number[][] = [[0, 0, 0], [0, 0, 0]];
  private readonly inner: boolean[] = [false, false];
  private readonly tmp: HTMLCanvasElement;
  private readonly t: CanvasRenderingContext2D;
  private readonly out: HTMLCanvasElement;
  private readonly o: CanvasRenderingContext2D;

  /**
   * `res`: píxeles que ocupan las 96 unidades de diseño. `margin`: unidades de diseño libres alrededor, para lo que
   * sobresale (llamas, auras) sin que se corte; el lienzo real mide res × (96 + 2·margin) / 96.
   */
  constructor(
    res: number,
    private readonly outline = '#120a1c',
    private readonly margin = 0,
  ) {
    const size = Math.round((res * (DESIGN + 2 * margin)) / DESIGN);
    this.size = size;
    this.k = res / DESIGN;
    this.rgba = new Uint8ClampedArray(size * size * 4);
    this.ids = new Uint16Array(size * size);
    this.tmp = document.createElement('canvas');
    this.tmp.width = this.tmp.height = size;
    this.t = this.tmp.getContext('2d', { willReadFrequently: true })!;
    this.out = document.createElement('canvas');
    this.out.width = this.out.height = size;
    this.o = this.out.getContext('2d')!;
  }

  clear() {
    this.rgba.fill(0);
    this.ids.fill(0);
    this.darkest.length = 2;
    this.inner.length = 2;
  }

  /** Dibuja una parte. `path` traza en unidades de diseño (no hace falta beginPath ni fill). */
  part(path: (c: CanvasRenderingContext2D) => void, ramp: Ramp, o: PartOptions) {
    const { t, size, k } = this;
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.clearRect(0, 0, size, size);
    t.setTransform(k, 0, 0, k, this.margin * k, this.margin * k);
    if (o.flat) t.fillStyle = '#fff';
    else {
      const lx = o.cx + (o.lightX ?? -0.45) * o.r;
      const ly = o.cy + (o.lightY ?? -0.5) * o.r;
      const g = t.createRadialGradient(lx, ly, 0, lx, ly, o.r * 1.75);
      g.addColorStop(0, '#fff');
      g.addColorStop(1, '#000');
      t.fillStyle = g;
    }
    // save/restore: el trazado puede recortar (clip) o transformar solo para esta parte.
    t.save();
    t.beginPath();
    path(t);
    t.fill();
    t.restore();
    const src = t.getImageData(0, 0, size, size).data;
    const cols = ramp.map(rgb);
    const n = cols.length;
    const id = this.darkest.length;
    this.darkest.push(cols[0]);
    this.inner.push(!o.noInnerLine);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const p = y * size + x;
        if (src[p * 4 + 3] < 128) continue;
        let level = n - 1;
        if (!o.flat) {
          const v = src[p * 4] / 255 + (BAYER[(x & 1) + (y & 1) * 2] - 1.5) / (n * (o.dither ?? 14));
          level = Math.max(0, Math.min(n - 1, Math.floor(v * n)));
        }
        const c = cols[level];
        this.rgba.set([c[0], c[1], c[2], 255], p * 4);
        this.ids[p] = id;
      }
    }
  }

  /** Píxeles sueltos a lo largo de una línea quebrada (grietas, trazos de pelo), hasta la fracción `frac` de su longitud. */
  line(pts: readonly (readonly [number, number])[], hex: string, frac = 1) {
    const segs = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
    let left = segs.reduce((a, b) => a + b, 0) * frac;
    for (let i = 0; i < segs.length && left > 0; i++) {
      const len = Math.min(segs[i], left);
      for (let d = 0; d <= len; d += 0.5) {
        const u = d / segs[i];
        this.dot(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u, hex);
      }
      left -= segs[i];
    }
  }

  /** Píxel suelto (brillos, pupilas) en unidades de diseño. */
  dot(x: number, y: number, hex: string, w = 1, h = 1) {
    const c = rgb(hex);
    const m = this.margin;
    const x0 = Math.round((x + m) * this.k);
    const y0 = Math.round((y + m) * this.k);
    const x1 = Math.max(x0 + 1, Math.round((x + m + w) * this.k));
    const y1 = Math.max(y0 + 1, Math.round((y + m + h) * this.k));
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) {
        if (xx < 0 || yy < 0 || xx >= this.size || yy >= this.size) continue;
        const p = yy * this.size + xx;
        this.rgba.set([c[0], c[1], c[2], 255], p * 4);
        if (!this.ids[p]) this.ids[p] = 1;
      }
    }
  }

  /** Contornos y volcado al lienzo de salida. Devuelve el lienzo (tamaño real, para escalar sin suavizado). */
  finish(): HTMLCanvasElement {
    const { size, ids, rgba } = this;
    const oc = rgb(this.outline);
    const res = new Uint8ClampedArray(rgba);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const p = y * size + x;
        const a = ids[p];
        const near = [x > 0 ? ids[p - 1] : 0, x < size - 1 ? ids[p + 1] : 0, y > 0 ? ids[p - size] : 0, y < size - 1 ? ids[p + size] : 0];
        if (!a) {
          if (near.some((b) => b)) res.set([oc[0], oc[1], oc[2], 255], p * 4);
        } else if (this.inner[a] && near.some((b) => b > 1 && b < a)) {
          const d = this.darkest[a];
          res.set([d[0], d[1], d[2], 255], p * 4);
        }
      }
    }
    this.o.putImageData(new ImageData(res, size, size), 0, 0);
    return this.out;
  }
}

/** Trazados de ayuda en unidades de diseño. */
export const ellipse = (cx: number, cy: number, rx: number, ry: number, rot = 0) => (c: CanvasRenderingContext2D) =>
  c.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);

/** Cuerpo alargado y curvo (colas, cuernos): círculos a lo largo de una curva cuadrática, de r0 a r1. */
export const tube =
  (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, r0: number, r1: number, steps = 14) =>
  (c: CanvasRenderingContext2D) => {
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * cx + u * u * x1;
      const y = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * cy + u * u * y1;
      const r = r0 + (r1 - r0) * u;
      c.moveTo(x + r, y);
      c.arc(x, y, Math.max(0.3, r), 0, Math.PI * 2);
    }
  };

export const tri = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (c: CanvasRenderingContext2D) => {
  c.moveTo(ax, ay);
  c.quadraticCurveTo((ax + bx) / 2 - 1.5, (ay + by) / 2, bx, by);
  c.quadraticCurveTo((bx + cx) / 2 + 1.5, (by + cy) / 2, cx, cy);
  c.closePath();
};

/** Elipse con el borde de pelo: mechones en punta entre los ángulos a0 y a1 (radianes; 0 = derecha, π/2 = abajo). */
export const furry =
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

/** Corazón de 5×4 píxeles de diseño. */
export const heart = (pc: PixelCanvas, x: number, y: number) => {
  for (const [dx, dy, w] of [[0, 0, 2], [3, 0, 2], [-0.5, 1, 6], [0.5, 2, 4], [1.5, 3, 2]] as const) pc.dot(x + dx, y + dy, '#ff5e7e', w, 1);
  pc.dot(x + 0.5, y + 0.5, '#ffc2cf');
};
