import type { PixelCanvas } from '../beast/pixel';

/**
 * Dibujo de un enemigo en el espacio de diseño de 96×96 (como las bestias, beast/pixel.ts), mirando a la DERECHA y con
 * los pies hacia y ≈ 86. `walk` (0–1, un ciclo) es la fase al andar/volar; undefined, en reposo. `t` (s) sirve para
 * detalles que laten (ojos, llamas).
 */
export type FoeDraw = (pc: PixelCanvas, walk: number | undefined, t: number) => void;

export interface FoeArt {
  draw: FoeDraw;
  /** Alto en la partida (px del mundo): normales 16–22, élites 26–32; a los jefes los escala el render. */
  height: number;
}
