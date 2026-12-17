import { PixelCanvas } from '../beast/pixel';
import { SPRITES } from '../sprites/data';
import type { HiArt } from './types';
import { HI_WEAPONS } from './weapons';
import { HI_PASSIVES } from './passives';
import { HI_BEAST } from './beast';
import { HI_MISC } from './misc';
import { HI_EVOLUTIONS } from './evolutions';
import { HI_PROJECTILES } from './projectiles';

/** Sprites dibujados a 128 px (sustituyen a los de 16 px con el mismo nombre). */
export const HIRES: Record<string, HiArt> = { ...HI_WEAPONS, ...HI_EVOLUTIONS, ...HI_PROJECTILES, ...HI_PASSIVES, ...HI_BEAST, ...HI_MISC };

export const HI_RES = 128;

/** Tamaño en pantalla de un sprite de 128 px: el que pide, o el del sprite de 16 px al que sustituye. */
export function hiSize(name: string): [number, number] {
  const art = HIRES[name];
  const rows = SPRITES[name];
  return [art?.w ?? rows?.[0].length ?? 16, art?.h ?? rows?.length ?? 16];
}

const cache = new Map<string, HTMLCanvasElement | null>();

/** Lienzo de un sprite de 128 px (recortado a su proporción), o null si no tiene. */
export function hiCanvas(name: string): HTMLCanvasElement | null {
  if (cache.has(name)) return cache.get(name)!;
  const art = HIRES[name];
  let out: HTMLCanvasElement | null = null;
  if (art) {
    const pc = new PixelCanvas(HI_RES);
    art.draw(pc);
    const full = pc.finish();
    const [w, h] = hiSize(name);
    const cw = Math.round(HI_RES * Math.min(1, w / h));
    const ch = Math.round(HI_RES * Math.min(1, h / w));
    out = document.createElement('canvas');
    out.width = cw;
    out.height = ch;
    out.getContext('2d')!.drawImage(full, -(HI_RES - cw) / 2, -(HI_RES - ch) / 2);
  }
  cache.set(name, out);
  return out;
}
