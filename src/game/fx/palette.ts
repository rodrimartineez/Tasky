import { rgb } from './pixelfx/color.js';

/** Color 0xRRGGBB del juego a color de pixelfx (bytes R, G, B, A en memoria). */
export const fromPixi = (c: number) => rgb((c >> 16) & 255, (c >> 8) & 255, c & 255);
