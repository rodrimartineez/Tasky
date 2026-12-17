import { makeNoise, type RGB } from './worldArt';

const PX = 48;

/**
 * Niebla anclada al mundo (se mueve con el mapa al arrastrar y al hacer zoom). Su espesor sale de una función del
 * mundo, `density(x, y)` de 0 (despejado) a 1 (cerrada), que se pinta en trozos de baja resolución y se amplía
 * suavizada: los bordes son degradados anchos e irregulares, nunca líneas ni círculos. Una segunda pasada, tenue y
 * desplazada despacio, hace que parezca que se mueve.
 */
export class FogField {
  private chunks = new Map<string, HTMLCanvasElement>();
  private key = '';
  private density: (x: number, y: number) => number = () => 1;
  private noise = makeNoise(9091);

  /** `res`: unidades del mundo por píxel de niebla. */
  constructor(
    private res: number,
    private light: RGB,
    private shade: RGB,
  ) {}

  /** Cambia dónde hay niebla; solo se repinta si cambia `key`. */
  set(key: string, density: (x: number, y: number) => number) {
    if (key === this.key) return;
    this.key = key;
    this.density = density;
    this.chunks.clear();
  }

  /** Bordes deformados por ruido, en unidades de `d` (distancia relativa al claro): suma a `d` entre −0,3 y 0,3. */
  warp(x: number, y: number) {
    return (this.noise.fbm(x * 0.0011, y * 0.0011) - 0.5) * 0.45 + (this.noise.fbm(x * 0.006 + 50, y * 0.006) - 0.5) * 0.16;
  }

  private chunk(cx: number, cy: number): HTMLCanvasElement {
    const key = `${cx},${cy}`;
    const hit = this.chunks.get(key);
    if (hit) return hit;
    const c = document.createElement('canvas');
    // Con un píxel de más por cada lado: al ampliarlo suavizado, los bordes se mezclan con los del vecino (sin costuras).
    const N = PX + 2;
    c.width = c.height = N;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(N, N);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const wx = (cx * PX + x - 0.5) * this.res;
        const wy = (cy * PX + y - 0.5) * this.res;
        const a = this.density(wx, wy);
        if (a <= 0) continue;
        const v = this.noise.fbm(wx * 0.0018 + 9, wy * 0.0018 - 3);
        const i = (y * N + x) * 4;
        img.data[i] = this.light[0] + (this.shade[0] - this.light[0]) * v;
        img.data[i + 1] = this.light[1] + (this.shade[1] - this.light[1]) * v;
        img.data[i + 2] = this.light[2] + (this.shade[2] - this.light[2]) * v;
        img.data[i + 3] = Math.min(1, a) * 248;
      }
    ctx.putImageData(img, 0, 0);
    if (this.chunks.size > 200) this.chunks.delete(this.chunks.keys().next().value!);
    this.chunks.set(key, c);
    return c;
  }

  /** Pinta la niebla que cae en pantalla. `cam`: centro y escala de la cámara. */
  draw(ctx: CanvasRenderingContext2D, cam: { x: number; y: number; s: number }, W: number, H: number, t: number) {
    const span = PX * this.res;
    const k = cam.s;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const pass = (dx: number, dy: number, alpha: number) => {
      ctx.globalAlpha = alpha;
      const left = cam.x - W / 2 / k - dx;
      const top = cam.y - H / 2 / k - dy;
      for (let gy = Math.floor(top / span); gy * span < top + H / k; gy++)
        for (let gx = Math.floor(left / span); gx * span < left + W / k; gx++) {
          const x0 = Math.round((gx * span + dx - cam.x) * k + W / 2);
          const y0 = Math.round((gy * span + dy - cam.y) * k + H / 2);
          const x1 = Math.round(((gx + 1) * span + dx - cam.x) * k + W / 2);
          const y1 = Math.round(((gy + 1) * span + dy - cam.y) * k + H / 2);
          ctx.drawImage(this.chunk(gx, gy), 1, 1, PX, PX, x0, y0, x1 - x0, y1 - y0);
        }
    };
    pass(0, 0, 1);
    pass(Math.sin(t * 0.07) * 90, Math.cos(t * 0.05) * 60, 0.35);
    ctx.restore();
  }
}

/** Paso suave de 0 a 1 entre `a` y `b`. */
export const smooth = (a: number, b: number, v: number) => {
  const u = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
