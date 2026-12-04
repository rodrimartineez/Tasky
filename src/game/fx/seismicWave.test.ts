import { describe, expect, it } from 'vitest';
import { Painter } from './pixelfx/painter.js';
import { clearFrame, composite, createFrame } from './frame';
import { drawSeismicWave } from './seismicWave';

const SIZE = 160;
const OPTIONS = { reach: 64, color: 0xffc65a, seed: 7 };

function render(u: number) {
  const frame = createFrame(SIZE);
  clearFrame(frame);
  drawSeismicWave(new Painter(frame).place(SIZE / 2, SIZE / 2), u, OPTIONS);
  const bytes = new Uint8ClampedArray(SIZE * SIZE * 4);
  composite(frame, bytes);
  return bytes;
}
const opaque = (b: Uint8ClampedArray) => b.reduce((n, v, i) => n + (i % 4 === 3 && v > 0 ? 1 : 0), 0);

describe('onda sísmica (pixelfx)', () => {
  it('pinta algo en cada fase y se apaga al final', () => {
    expect(opaque(render(0.05))).toBeGreaterThan(50);
    expect(opaque(render(0.5))).toBeGreaterThan(opaque(render(0.05)));
    expect(opaque(render(1))).toBe(0);
  });

  it('es determinista: el mismo instante da siempre el mismo dibujo', () => {
    expect(render(0.4)).toEqual(render(0.4));
  });

  it('no se sale del radio de la onda', () => {
    const bytes = render(0.6);
    const edge = SIZE / 2 - 2;
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) if (bytes[(y * SIZE + x) * 4 + 3] > 0) expect(Math.hypot(x - SIZE / 2, y - SIZE / 2)).toBeLessThan(edge);
  });
});
