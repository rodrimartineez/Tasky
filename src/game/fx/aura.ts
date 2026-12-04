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

/** Segundos de un ciclo completo: el dibujo es periódico, así que se puede precalcular en pocos fotogramas. */
export const AURA_LOOP = 4;

export function drawAura(p: Painter, time: number, o: AuraOptions) {
  const { evolved, seed } = o;
  const W = TAU / AURA_LOOP;
  const r = o.radius * (1 + Math.sin(time * W * 3) * 0.03);
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.55);
  const E = Math.ceil(r + 3);

  p.shade(-E, -E, E, E, (x, y, out) => {
    const wobble = (noise2(Math.atan2(y, x) * 3 + seed + Math.cos(time * W) * 1.2, Math.sin(time * W) * 1.2, seed) - 0.5) * 3;
    const d = Math.hypot(x, y) - (evolved ? 0 : wobble);
    if (d > r) return;
    const q = d / r;
    const ang = Math.atan2(y, x);
    // Borde discontinuo: tramos brillantes que giran, con huecos.
    if (evolved && q > 0.94) {
      // Engullealmas: borde limpio y continuo, con un aro claro fino y otro más ancho y tenue por dentro.
      out.c = q > 0.975 ? hot : base;
      out.a = q > 0.975 ? 1 : 0.75;
      out.l = base;
      out.k = 0.25;
      return;
    }
    if (q > 0.95) {
      const dash = 0.5 + 0.5 * Math.sin(ang * (evolved ? 18 : 10) - time * W);
      if (evolved || dash > 0.35) {
        out.c = q > 0.985 ? hot : base;
        out.a = evolved ? 0.9 : 0.55 + dash * 0.45;
        out.l = base;
        out.k = 0.2;
      }
      return;
    }
    const swirl = 0.5 + 0.5 * Math.cos(ang * 3 - 4 * Math.log(1 + d / 5) - time * W);
    const grain = noise2(x * 0.2 + Math.cos(time * W) * 2, y * 0.2 + Math.sin(time * W) * 2, seed);
    const k = evolved ? Math.pow(swirl, 2) * 0.9 * (0.5 + grain) * (0.4 + 0.6 * q) : Math.pow(swirl, 3) * (0.6 + grain * 0.7);
    out.c = k > 0.45 ? hot : base;
    if (!evolved) out.c = mix(0xff101810, out.c, Math.pow(q, 0.8));
    out.a = clamp(evolved ? k * 0.55 + 0.05 + q * 0.08 : k * 0.8 + 0.05 + q * q * 0.2);
    if (!evolved) out.a = Math.max(out.a, 0.55 * (1 - q));
  });

  // Cuentas que giran por el borde: en la evolución, doce gemas con su estela sobre el aro; en el Ajo, puntos.
  const beads = evolved ? 12 : 16;
  for (let i = 0; i < beads && evolved; i++) {
    const a = (i / beads) * TAU + time * W;
    for (let t = 5; t >= 1; t--) p.dot(Math.cos(a - t * 0.05) * (r - 0.5), Math.sin(a - t * 0.05) * (r - 0.5), hot, 0.7 - t * 0.12);
    const gx = Math.cos(a) * (r - 0.5);
    const gy = Math.sin(a) * (r - 0.5);
    p.rect(gx - 2.5, gy - 2.5, 5, 5, mix(base, 0xff101010, 0.6));
    p.rect(gx - 1.5, gy - 1.5, 3, 3, i % 2 ? WHITE : hot);
  }
  for (let i = 0; i < beads && !evolved; i++) {
    const a = (i / beads) * TAU + time * W;
    const rr = r * (1 + Math.sin(time * W * 4 + i * 1.9) * 0.02);
    p.dot(Math.cos(a) * rr, Math.sin(a) * rr, i % 3 === 0 ? WHITE : hot);
  }
  if (evolved) {
    // Almas que orbitan por dentro, cada una con su estela.
    for (let k = 0; k < 6; k++)
      for (let t = 0; t < 6; t++) {
        const a = time * W + (k / 6) * TAU - t * 0.13;
        p.circle(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, Math.max(0.6, 2 - t * 0.3), t === 0 ? WHITE : hot, 0.95 - t * 0.14);
      }
  } else {
    // Anillo interior de puntos que gira al revés, y esporas grandes que suben con su brillo.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU - time * W;
      p.dot(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, i % 3 === 0 ? WHITE : hot, 0.7);
    }
    for (let i = 0; i < 12; i++) {
      const rise = (time * 2 / AURA_LOOP + i * 0.083 + rand(seed, i)) % 1;
      const a = rand(seed, i, 1) * TAU;
      const d = r * 0.85 * Math.sqrt(rand(seed, i, 2));
      const x = Math.cos(a) * d + Math.sin(time * W + i) * 2;
      const y = Math.sin(a) * d - rise * 14;
      const fadeSpore = Math.sin(Math.PI * rise);
      p.rect(x - 1, y - 1, 2, 2, i % 2 ? hot : WHITE, fadeSpore);
      p.glow(x, y, 5, base, 0.4 * fadeSpore);
    }
  }
  p.glow(0, 0, r, base, evolved ? 0.22 : 0.2);
}
