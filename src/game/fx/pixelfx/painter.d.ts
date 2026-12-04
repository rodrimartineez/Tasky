export interface Frame {
  w: number;
  h: number;
  ox: number;
  oy: number;
  color: Uint32Array;
  light: Uint32Array;
}
/** Salida de un sombreador de píxeles: color (`c`), opacidad (`a`) y luz aditiva (`l` con intensidad `k`). */
export interface ShadeOut {
  c: number;
  a: number;
  l: number;
  k: number;
}
export class Painter {
  constructor(frame: Frame);
  fade: number;
  lightK: number;
  reset(): this;
  place(x: number, y: number, flip?: boolean, angle?: number): this;
  dot(x: number, y: number, c: number, a?: number): void;
  px(x: number, y: number, c: number): void;
  rect(x: number, y: number, w: number, h: number, c: number, a?: number): void;
  line(x0: number, y0: number, x1: number, y1: number, c: number | ((u: number) => number), a?: number): void;
  beam(x0: number, y0: number, x1: number, y1: number, width: number, c: number | ((u: number, v: number) => number), a?: number): void;
  circle(cx: number, cy: number, r: number, c: number | ((d: number) => number), a?: number): void;
  ring(cx: number, cy: number, r: number, w: number, c: number, a?: number): void;
  shade(x0: number, y0: number, x1: number, y1: number, fn: (x: number, y: number, out: ShadeOut) => number | void): void;
  glow(x: number, y: number, r: number, c: number, k?: number): void;
  glowLine(x0: number, y0: number, x1: number, y1: number, r: number, c: number, k?: number): void;
  glowRing(x: number, y: number, R: number, r: number, c: number, k?: number): void;
}
