import { PixelCanvas } from '../beast/pixel';
import type { FoeArt } from './types';
import { FIRE_FOES } from './fire';
import { WATER_FOES } from './water';
import { ELECTRIC_FOES } from './electric';
import { STONE_FOES } from './stone';
import { PLANT_FOES } from './plant';
import { WIND_FOES } from './wind';

/** Enemigos de los seis mundos dibujados a 128 px (por id de enemigo, sin el prefijo `e_`). */
export const FOE_ART: Record<string, FoeArt> = { ...FIRE_FOES, ...WATER_FOES, ...ELECTRIC_FOES, ...STONE_FOES, ...PLANT_FOES, ...WIND_FOES };

/** Píxeles por las 96 unidades de diseño. */
export const FOE_RES = 128;
/** Fotogramas al andar (después del de reposo). */
export const FOE_WALK = 4;

/**
 * Fotogramas de un enemigo, recortados al mismo cuadro: el 0 en reposo y del 1 al `FOE_WALK` andando. null si no tiene
 * dibujo de 128 px.
 */
export function foeFrames(id: string, res = FOE_RES): HTMLCanvasElement[] | null {
  const art = FOE_ART[id];
  if (!art) return null;
  const pc = new PixelCanvas(res, undefined, 24);
  const n = pc.size;
  const phases = [undefined, ...Array.from({ length: FOE_WALK }, (_, i) => i / FOE_WALK)];
  const shots = phases.map((walk) => {
    pc.clear();
    art.draw(pc, walk, 0.4);
    const c = document.createElement('canvas');
    c.width = c.height = n;
    c.getContext('2d')!.drawImage(pc.finish(), 0, 0);
    return c;
  });
  let [x0, y0, x1, y1] = [n, n, 0, 0];
  for (const c of shots) {
    const d = c.getContext('2d')!.getImageData(0, 0, n, n).data;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++)
        if (d[(y * n + x) * 4 + 3]) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
  }
  if (x1 <= x0) return null;
  return shots.map((c) => {
    const out = document.createElement('canvas');
    out.width = x1 - x0;
    out.height = y1 - y0;
    out.getContext('2d')!.drawImage(c, -x0, -y0);
    return out;
  });
}

/** Copia en blanco (destello al recibir un golpe). */
export function whiten(src: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  return out;
}
