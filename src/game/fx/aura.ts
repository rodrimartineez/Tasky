import { clamp, noise2, rand, TAU } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Aura de zona alrededor del jugador (Ajo y Engullealmas): borde que respira con cuentas que giran, interior con
 * remolinos de bruma y esporas que suben; la evolución añade brazos de almas que se enroscan hacia dentro y volutas con
 * estela. Origen en el centro. Función pura del reloj `time` (s).
 */

export interface AuraOptions {
  radius: number;
  color: number;
  evolved: boolean;
  seed: number;
}

export function drawAura(p: Painter, time: number, o: AuraOptions) {
  const { evolved, seed } = o;
  const r = o.radius * (1 + Math.sin(time * 4) * 0.03);
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.55);
  const E = Math.ceil(r + 3);

  p.shade(-E, -E, E, E, (x, y, out) => {
    const d = Math.hypot(x, y);
    if (d > r) return;
    const q = d / r;
    if (q > 0.965) {
      out.c = q > 0.985 ? hot : base;
      out.a = 0.9;
      out.l = base;
      out.k = 0.2;
      return;
    }
    const ang = Math.atan2(y, x);
    const swirl = 0.5 + 0.5 * Math.cos(ang * 3 - q * 5 + time * (evolved ? 1.8 : 0.9));
    const grain = noise2(x * 0.2 + time * 0.6, y * 0.2, seed);
    const k = (evolved ? Math.pow(swirl, 2) * 0.9 : swirl * 0.45) * (0.5 + grain) * (0.4 + 0.6 * q);
    out.c = k > 0.5 ? hot : base;
    out.a = clamp(k * 0.55 + 0.05 + q * 0.08);
  });

  // Cuentas que giran por el borde.
  const beads = evolved ? 26 : 16;
  for (let i = 0; i < beads; i++) {
    const a = (i / beads) * TAU + time * (evolved ? 0.9 : 0.4);
    const rr = r * (1 + Math.sin(time * 6 + i * 1.9) * 0.02);
    p.dot(Math.cos(a) * rr, Math.sin(a) * rr, i % 3 === 0 ? WHITE : hot);
  }
  if (evolved) {
    // Almas que orbitan por dentro, cada una con su estela.
    for (let k = 0; k < 6; k++)
      for (let t = 0; t < 6; t++) {
        const a = time * 1.6 + (k / 6) * TAU - t * 0.13;
        p.circle(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, Math.max(0.6, 2 - t * 0.3), t === 0 ? WHITE : hot, 0.95 - t * 0.14);
      }
  } else {
    // Esporas que suben.
    for (let i = 0; i < 9; i++) {
      const rise = (time * 0.5 + i * 0.11 + rand(seed, i)) % 1;
      const a = rand(seed, i, 1) * TAU;
      const d = r * 0.8 * Math.sqrt(rand(seed, i, 2));
      p.dot(Math.cos(a) * d, Math.sin(a) * d - rise * 10, i % 2 ? hot : base, Math.sin(Math.PI * rise));
    }
  }
  p.glow(0, 0, r, base, evolved ? 0.22 : 0.12);
}
