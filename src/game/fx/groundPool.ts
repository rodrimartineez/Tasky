import { clamp, noise2, rand, TAU } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Charco de zona (Agua Bendita y sus evoluciones, burbujas del atún, Ritos Impíos y lava): borde que ondula, interior
 * con reflejos que derivan, ondas que se expanden y motas que suben. Origen en el centro. Función pura del reloj `time`.
 */

export type PoolKind = 'water' | 'bubble' | 'magma';

export interface GroundPoolOptions {
  radius: number;
  color: number;
  kind: PoolKind;
  /** Opacidad general (0–1: aparece y se apaga con la vida del charco). */
  fade: number;
  seed: number;
}

export function drawGroundPool(p: Painter, time: number, o: GroundPoolOptions) {
  const { radius: r, kind, seed } = o;
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.55);
  const deep = mix(base, 0, 0.6);
  const magma = kind === 'magma';
  p.fade = o.fade;
  const E = Math.ceil(r + 2);

  p.shade(-E, -E, E, E, (x, y, out) => {
    const wobble = (noise2(Math.atan2(y, x) * 3 + seed, time * 0.8, seed) - 0.5) * 2.5;
    const d = Math.hypot(x, y) - wobble;
    if (d > r) return;
    if (d > r - 1.5) {
      out.c = magma ? hot : WHITE;
      out.a = 0.85;
      out.l = base;
      out.k = 0.25;
      return;
    }
    // Reflejos: ondas que se cruzan y derivan (0–1).
    const t = time * 0.9;
    const n = 0.5 + 0.5 * (Math.sin(x * 0.19 + t + Math.sin(y * 0.15 + t * 0.7) * 1.8) * Math.sin(y * 0.21 - t * 0.8 + Math.sin(x * 0.17 - t * 0.5) * 1.5));
    if (magma) {
      // Corteza oscura con grietas incandescentes.
      const crack = Math.abs(n - 0.5) < 0.05;
      out.c = crack ? hot : deep;
      out.a = crack ? 0.95 : 0.55;
      if (crack) {
        out.l = base;
        out.k = 0.35;
      }
      return;
    }
    if (n > 0.8) {
      out.c = hot;
      out.a = 0.5;
    } else {
      out.c = n > 0.55 ? base : deep;
      out.a = n > 0.55 ? 0.34 : 0.22;
    }
  });

  // Ondas que nacen en el centro y se expanden.
  for (let k = 0; k < 2; k++) {
    const f = (time * 0.45 + k * 0.5 + rand(seed, k) * 0.2) % 1;
    p.ring(0, 0, r * f, 1, magma ? base : hot, 0.55 * (1 - f));
  }
  // Motas (burbujas, brasas o destellos) que suben.
  const motes = kind === 'bubble' ? 7 : 5;
  for (let i = 0; i < motes; i++) {
    const rise = (time * 0.7 + i * 0.37 + rand(seed, i, 3)) % 1;
    const a = rand(seed, i, 4) * TAU + time * 0.15;
    const d = r * 0.7 * rand(seed, i, 5);
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d * 0.9 - rise * 14;
    if (kind === 'bubble') p.ring(x, y, 2 - rise, 1, WHITE, 0.8 * (1 - rise));
    else p.dot(x, y, magma ? hot : WHITE, clamp(1 - rise));
  }
  p.glow(0, 0, r * 1.05, base, magma ? 0.3 : 0.14);
}
