import type { Frame } from './pixelfx/painter.js';

/** Lienzo de píxeles de pixelfx: `color` guarda píxeles opacos y `light` un brillo aditivo; `composite` los junta. */
export function createFrame(size: number): Frame {
  return { w: size, h: size, ox: 0, oy: 0, color: new Uint32Array(size * size), light: new Uint32Array(size * size) };
}

export function clearFrame(f: Frame) {
  f.color.fill(0);
  f.light.fill(0);
}

/** Color más luz sobre transparente, a bytes RGBA (el brillo suma al color y sube la opacidad). */
export function composite(f: Frame, out: Uint8ClampedArray) {
  const n = f.w * f.h;
  for (let i = 0; i < n; i++) {
    const c = f.color[i];
    const l = f.light[i] & 0xffffff;
    let r = c & 255;
    let g = (c >>> 8) & 255;
    let b = (c >>> 16) & 255;
    let a = c >>> 24;
    if (l) {
      const lr = l & 255;
      const lg = (l >>> 8) & 255;
      const lb = (l >>> 16) & 255;
      const pa = a / 255;
      const pr = r * pa + lr;
      const pg = g * pa + lg;
      const pb = b * pa + lb;
      const na = Math.min(1, Math.max(pa, Math.max(lr, lg, lb) / 255));
      r = Math.min(255, pr / na);
      g = Math.min(255, pg / na);
      b = Math.min(255, pb / na);
      a = na * 255;
    }
    const j = i * 4;
    out[j] = r;
    out[j + 1] = g;
    out[j + 2] = b;
    out[j + 3] = a;
  }
}
