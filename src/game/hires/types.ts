import type { PixelCanvas } from '../beast/pixel';

/**
 * Sprite dibujado a 128 px que sustituye al de 16 px del mismo nombre (sprites/data.ts). Se dibuja en el espacio de
 * diseño de 96×96 de beast/pixel.ts, centrado en (48, 48), y se muestra al tamaño del sprite original (o `w`×`h`).
 */
export interface HiArt {
  draw: (pc: PixelCanvas) => void;
  /** Tamaño en pantalla (px del juego). Por defecto, el del sprite de 16 px; si no es cuadrado, se recorta al centro. */
  w?: number;
  h?: number;
}

export type HiSet = Record<string, HiArt>;
