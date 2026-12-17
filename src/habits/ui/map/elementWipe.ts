import type { EggKind } from '../../core/beast';

/** Colores de cada elemento en las transiciones (el primero es el más claro). */
export const ELEMENT_COLORS: Record<EggKind, string[]> = {
  fire: ['#fff3b0', '#ffb040', '#ff5a14'],
  water: ['#ffffff', '#bfefff', '#4ab0f0'],
  electric: ['#ffffff', '#fff6a0', '#ffd23d', '#8ac4ff'],
  stone: ['#ffffff', '#e8d0ff', '#a07ad8', '#c8f0ff'],
  plant: ['#f0ffb0', '#a0e060', '#ffa0cc', '#5cc24a'],
  wind: ['#ffffff', '#eef6ff', '#b0d0f0'],
};

const hash = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

/** Las del fuego, el agua y las plantas suben desde abajo; las demás se abren desde el centro. */
const RISE: Record<EggKind, boolean> = { fire: true, water: true, plant: true, electric: false, stone: false, wind: false };

export type WipeFill = string | CanvasGradient;

/**
 * Barrido suave con la forma del elemento (sin casillas): llamas que lamen la pantalla, una ola, un frente de
 * enredaderas, un relámpago que se abre, un cristal que se rompe o un remolino. `draw(k)` pinta con `k` de 0 a 1:
 * «cover» cubre la pantalla con `fill` y «reveal» la descubre. El borde tiene varias capas de luz del elemento, cada
 * una ondulando a su ritmo. `time` (s) anima el borde aunque `k` vaya despacio. Medidas en píxeles CSS: si el lienzo
 * usa devicePixelRatio, quien llama pone la transformación.
 */
export function createWipe(egg: EggKind, W: number, H: number, cols: string[] = ELEMENT_COLORS[egg]) {
  const rise = RISE[egg];
  const cx = W / 2;
  const cy = H / 2;
  const maxD = rise ? H : Math.hypot(W, H) / 2;
  /** Altura de las ondas del borde y ancho de las capas de luz. */
  const A = maxD * (egg === 'water' ? 0.06 : egg === 'stone' ? 0.16 : egg === 'electric' ? 0.1 : 0.11);
  const B = maxD * 0.14;
  // Cristal: vértices fijos (radio relativo) para que las aristas sean rectas.
  const shardN = 13;
  const shard = Array.from({ length: shardN }, (_, i) => hash(i, 9) * 2 - 1);

  /** Desplazamiento del borde en el punto `s` (x en las que suben, ángulo en las radiales) para la capa `L`. */
  const wob = (s: number, time: number, L: number): number => {
    switch (egg) {
      case 'fire': {
        const tongues = Math.pow(0.5 + 0.5 * Math.sin(s * 0.034 + time * 9 + L * 1.7), 4);
        const lick = Math.pow(0.5 + 0.5 * Math.sin(s * 0.071 - time * 13 + L * 2.9), 6);
        return A * (0.3 * Math.sin(s * 0.012 + time * 4 + L) + 0.9 * tongues + 0.45 * lick - 0.45);
      }
      case 'water':
        return A * (0.6 * Math.sin(s * 0.012 + time * 5 + L) + 0.4 * Math.sin(s * 0.029 - time * 3.4 + L * 1.3));
      case 'plant':
        return A * (0.45 * Math.sin(s * 0.018 + Math.sin(time * 2 + L) * 1.4) + 0.8 * Math.pow(0.5 + 0.5 * Math.sin(s * 0.05 + L * 2.3 + time * 1.5), 3) - 0.3);
      case 'electric': {
        // Diente de sierra que se rehace unas 16 veces por segundo: el borde chisporrotea.
        const n = 40;
        const seed = Math.floor(time * 16) + L * 31;
        const f = ((s / (Math.PI * 2)) * n + n) % n;
        const i = Math.floor(f);
        const a = hash(i, seed) * 2 - 1;
        const b = hash((i + 1) % n, seed) * 2 - 1;
        return A * (a + (b - a) * (f - i));
      }
      case 'stone': {
        const f = (((s + L * 0.13) / (Math.PI * 2)) * shardN + shardN * 4) % shardN;
        const i = Math.floor(f);
        return A * (shard[i] + (shard[(i + 1) % shardN] - shard[i]) * (f - i));
      }
      default:
        return A * (0.6 * Math.sin(3 * s - time * 7 + L) + 0.4 * Math.sin(5 * s + time * 4 + L * 0.7));
    }
  };

  /** Región con distancia (desde abajo o desde el centro) menor que el borde `base` (o mayor, con `outside`). */
  const region = (ctx: CanvasRenderingContext2D, base: number, time: number, L: number, outside: boolean) => {
    ctx.beginPath();
    if (rise) {
      const step = 6;
      if (outside) ctx.moveTo(-10, -10);
      else ctx.moveTo(-10, H + 10);
      for (let x = -10; x <= W + 10; x += step) ctx.lineTo(x, H - (base + wob(x, time, L)));
      ctx.lineTo(W + 10, H - (base + wob(W + 10, time, L)));
      ctx.lineTo(W + 10, outside ? -10 : H + 10);
      ctx.closePath();
      return;
    }
    const n = egg === 'stone' ? shardN * 4 : 140;
    const spin = egg === 'wind' ? time * 1.6 : 0;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = Math.max(0, base + wob(a, time, L));
      const x = cx + Math.cos(a + spin) * r;
      const y = cy + Math.sin(a + spin) * r;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.closePath();
    if (outside) {
      // Agujero: el rectángulo entero menos el contorno (regla par-impar).
      ctx.rect(-10, -10, W + 20, H + 20);
    }
  };

  const bands = [
    { off: 1, col: cols[cols.length - 1], a: 0.55 },
    { off: 0.62, col: cols[1] ?? cols[0], a: 0.85 },
    { off: 0.3, col: cols[0], a: 1 },
  ];

  return (ctx: CanvasRenderingContext2D, k: number, mode: 'cover' | 'reveal', fill: WipeFill, time = k * 2.2) => {
    ctx.clearRect(0, 0, W, H);
    const e = ease(Math.min(1, Math.max(0, k)));
    const span = maxD + 2 * A + B;
    if (mode === 'cover') {
      if (e <= 0) return;
      const base = -A - B + e * span;
      bands.forEach((b, i) => {
        ctx.globalAlpha = b.a;
        ctx.fillStyle = b.col;
        region(ctx, base + B * b.off, time, i + 1, false);
        ctx.fill('evenodd');
      });
      ctx.globalAlpha = 1;
      ctx.fillStyle = fill;
      region(ctx, base, time, 0, false);
      ctx.fill('evenodd');
      return;
    }
    if (e >= 1) return;
    const base = -A + e * span;
    // Del agujero hacia dentro: la luz más tenue, la media, la más viva y por fin el relleno.
    bands.forEach((b, i) => {
      ctx.globalAlpha = b.a;
      ctx.fillStyle = b.col;
      region(ctx, base + B * (1 - b.off), time, i + 1, true);
      ctx.fill('evenodd');
    });
    ctx.globalAlpha = 1;
    ctx.fillStyle = fill;
    region(ctx, base + B, time, 0, true);
    ctx.fill('evenodd');
  };
}

/** Prepara un lienzo nítido (con la densidad de píxeles de la pantalla) y devuelve su tamaño en píxeles CSS. */
export function fitCanvas(cv: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = cv.clientWidth;
  const H = cv.clientHeight;
  const pw = Math.max(1, Math.round(W * dpr));
  const ph = Math.max(1, Math.round(H * dpr));
  if (cv.width !== pw || cv.height !== ph) {
    cv.width = pw;
    cv.height = ph;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = true;
  return { W, H };
}
