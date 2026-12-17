import type { EggKind } from '../../core/beast';

/** Colores de cada elemento en las transiciones (el primero es el más claro). */
export const ELEMENT_COLORS: Record<EggKind, string[]> = {
  fire: ['#ffe080', '#ffb040', '#ff5a14'],
  water: ['#ffffff', '#bfefff', '#4ab0f0'],
  electric: ['#ffffff', '#fff6a0', '#ffd23d', '#8ac4ff'],
  stone: ['#ffffff', '#e8d0ff', '#a07ad8', '#c8f0ff'],
  plant: ['#e8ff8a', '#a0e060', '#ffa0cc', '#5cc24a'],
  wind: ['#ffffff', '#eef6ff', '#b0d0f0'],
};

/** Ancho del borde brillante (en fracción del recorrido). */
const BAND = 0.26;

const hash = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

/**
 * Barrido por casillas con la forma del elemento: llamas que suben, olas, chispas que se encadenan, grietas de roca,
 * enredaderas o una ráfaga en espiral. `draw(k)` pinta con `k` de 0 a 1: «cover» cubre la pantalla con `fill` y
 * «reveal» la descubre; en el frente de avance las casillas brillan con los colores del elemento.
 */
export function createWipe(egg: EggKind, W: number, H: number, cols: string[] = ELEMENT_COLORS[egg]) {
  const cell = Math.ceil(Math.max(W, H) / 60);
  const nx = Math.ceil(W / cell);
  const ny = Math.ceil(H / cell);
  const seeds = Array.from({ length: 16 }, (_, i) => [hash(i, 1) * nx, hash(i, 2) * ny, hash(i, 3)] as const);
  /** Roca: a qué esquirla pertenece cada casilla y si está en su borde (grieta). */
  const shard = new Int16Array(nx * ny);
  if (egg === 'stone') {
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        let best = 0;
        let bd = Infinity;
        seeds.forEach(([sx, sy], i) => {
          const d = (sx - x) ** 2 + (sy - y) ** 2;
          if (d < bd) [bd, best] = [d, i];
        });
        shard[y * nx + x] = best;
      }
  }
  const edge = (x: number, y: number) => egg === 'stone' && (shard[y * nx + x] !== shard[y * nx + Math.min(nx - 1, x + 1)] || shard[y * nx + x] !== shard[Math.min(ny - 1, y + 1) * nx + x]);

  /** Orden en que se cubre cada casilla (0: la primera). */
  const field = (x: number, y: number, k: number) => {
    const u = x / nx;
    const v = y / ny;
    const h = hash(x, y);
    const dx = (x - nx / 2) / Math.max(nx, ny);
    const dy = (y - ny / 2) / Math.max(nx, ny);
    const d = Math.min(1, Math.hypot(dx, dy) * 1.7);
    switch (egg) {
      case 'fire':
        return (1 - v) * 0.62 + (0.5 + 0.5 * Math.sin(x * 0.9 + hash(x, 0) * 6 + k * 14)) * 0.28 + h * 0.1;
      case 'water':
        return (1 - v) * 0.72 + (0.5 + 0.5 * Math.sin(u * 11 + k * 12)) * 0.2 + h * 0.04;
      case 'electric':
        return h * 0.55 + d * 0.45;
      case 'stone':
        return seeds[shard[y * nx + x]][2] * 0.7 + d * 0.3;
      case 'plant':
        return (1 - v) * 0.5 + (0.5 + 0.5 * Math.sin(x * 0.7 + Math.sin(y * 0.25 + k * 6) * 1.6)) * 0.35 + h * 0.15;
      default:
        return ((Math.atan2(dy, dx) / (Math.PI * 2) + 0.5 + d * 1.5) % 1) * 0.7 + d * 0.3;
    }
  };

  return (ctx: CanvasRenderingContext2D, k: number, mode: 'cover' | 'reveal', fill: string) => {
    const p = k * (1 + BAND);
    ctx.clearRect(0, 0, W, H);
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const band = edge(x, y) ? BAND * 1.8 : BAND;
        const d = p - field(x, y, k);
        // Cubrir: casillas con d >= 0 ya cubiertas. Descubrir: las que aún no se han quemado (d < 0).
        const covered = mode === 'cover' ? d >= band : d < 0;
        const front = mode === 'cover' ? d >= 0 && d < band : d >= 0 && d < band;
        if (!covered && !front) continue;
        const h = hash(x + 3, y + 7);
        if (front) {
          const a = mode === 'cover' ? 0.9 : 1 - d / band;
          // Con electricidad el frente parpadea.
          if (egg === 'electric' && h < 0.35) continue;
          ctx.globalAlpha = Math.min(1, a * 1.3);
          ctx.fillStyle = cols[Math.floor(h * 97) % cols.length];
          ctx.fillRect(x * cell, y * cell, cell + 1, cell + 1);
        } else {
          ctx.globalAlpha = 1;
          ctx.fillStyle = fill;
          ctx.fillRect(x * cell, y * cell, cell + 1, cell + 1);
        }
      }
    ctx.globalAlpha = 1;
  };
}
