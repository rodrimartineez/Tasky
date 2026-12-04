import { describe, expect, it } from 'vitest';
import { Painter } from './pixelfx/painter.js';
import { clearFrame, composite, createFrame } from './frame';
import { drawBlackHole } from './blackHole';
import { drawLashSlash } from './lashSlash';
import { drawLightningStrike } from './lightningStrike';

const SIZE = 200;
const EFFECTS: Record<string, (p: Painter, u: number) => void> = {
  látigo: (p, u) => drawLashSlash(p, u, { reach: 60, body: 0x6e2c12, hot: 0xff7a24, tip: 0xffe08a, seed: 3 }),
  rayo: (p, u) => drawLightningStrike(p, u, { height: 160, topDx: 6, color: 0xbfe8ff, seed: 9, reach: 24 }),
  vórtice: (p, u) => drawBlackHole(p, u * 2, { radius: 40, color: 0xb58cff, accent: 0xffffff, arms: 3, angle: 0.4, fade: 1, collapse: 0, seed: 5 }),
};

function render(draw: (p: Painter, u: number) => void, u: number) {
  const frame = createFrame(SIZE);
  clearFrame(frame);
  draw(new Painter(frame).place(SIZE / 2, SIZE / 2 + 40), u);
  const bytes = new Uint8ClampedArray(SIZE * SIZE * 4);
  composite(frame, bytes);
  return bytes;
}
const opaque = (b: Uint8ClampedArray) => b.reduce((n, v, i) => n + (i % 4 === 3 && v > 0 ? 1 : 0), 0);

describe.each(Object.entries(EFFECTS))('efecto de pixelfx: %s', (_name, draw) => {
  it('pinta algo a mitad de camino', () => {
    expect(opaque(render(draw, 0.3))).toBeGreaterThan(30);
  });

  it('es determinista: el mismo instante da siempre el mismo dibujo', () => {
    expect(render(draw, 0.45)).toEqual(render(draw, 0.45));
  });
});
