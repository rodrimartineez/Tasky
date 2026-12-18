import type { PixelCanvas, Ramp } from './pixel';

/**
 * Capas extra del aura que crecen con su nivel (1–4), sobre las llamas/cintas/cristales propios de cada bestia:
 * 1 halo tenue y alguna partícula · 2 más partículas elementales · 3 segundo anillo con chispas · 4 corona de destellos,
 * tercer anillo y muchas más partículas. Solo píxeles sueltos (baratos), dentro de ~62 unidades del centro (margen 24).
 * Se pinta detrás de la bestia; `ramp` es la del color del nivel.
 */
export type AuraKind = 'fire' | 'water' | 'electric' | 'stone' | 'plant' | 'wind';

const TAU = Math.PI * 2;
const CX = 48;
const CY = 52;
const MOTES = [0, 4, 8, 12, 17];
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export function auraFx(pc: PixelCanvas, t: number, a: number, kind: AuraKind, ramp: Ramp, still = false, pulse = 0) {
  if (a < 1 || still) return;
  const [dim, mid, bright, white] = [ramp[2], ramp[3], ramp[4], ramp[5]];
  const at = (r: number, th: number) => [CX + Math.cos(th) * r, CY + Math.sin(th) * r * 1.02] as const;

  // Halo: anillo de puntos que respira; el nivel 1 es solo esto, tenue.
  const n1 = 10 + a * 4;
  for (let i = 0; i < n1; i++) {
    const r1 = Math.min(62, 42 + pulse * 4.5 + Math.sin(t * 2 + i * 1.7) * 1.8);
    const [x, y] = at(r1, (i / n1) * TAU + t * 0.4);
    pc.dot(x, y, pulse > 0.25 ? (i % 2 ? bright : mid) : (i % 3 ? dim : mid));
    if (pulse > 0.25 && i % 4 === 0) {
      pc.dot(x, y, white);
      pc.dot(x - 1, y, bright);
      pc.dot(x + 1, y, bright);
      pc.dot(x, y - 1, bright);
      pc.dot(x, y + 1, bright);
    }
  }

  // Segundo anillo a contramarcha con chispas en cruz que parpadean (nivel 3+).
  if (a >= 3) {
    const n2 = 14 + a * 3;
    for (let i = 0; i < n2; i++) {
      const th = (i / n2) * TAU - t * 0.55;
      const r2 = Math.min(62, 53 + pulse * 3.5 + Math.sin(t * 1.5 + i) * 1.5);
      const [x, y] = at(r2, th);
      pc.dot(x, y, i % 2 ? mid : dim);
      if (Math.sin(t * 3 + i * 2.1) > 0.55) {
        pc.dot(x, y, white);
        pc.dot(x - 1, y, bright);
        pc.dot(x + 1, y, bright);
        pc.dot(x, y - 1, bright);
        pc.dot(x, y + 1, bright);
      }
    }
  }

  // Tercer anillo de puntos (nivel 4).
  if (a >= 4) {
    const n3 = 26;
    for (let i = 0; i < n3; i++) {
      const r3 = Math.min(62, 60 + pulse * 1.5 + Math.sin(t * 2.2 + i * 0.9) * 1.5);
      const [x, y] = at(r3, (i / n3) * TAU + t * 0.25);
      if (i % 2) pc.dot(x, y, dim);
    }
  }

  // Partículas propias del elemento (se multiplican durante el pulso de aura).
  const n = MOTES[a] + Math.round(pulse * 8);
  for (let i = 0; i < n; i++) {
    const h = hash(i + 1);
    const sp = 0.22 + h * 0.2;
    const u = (t * sp + hash(i + 40)) % 1;
    const R = 36 + hash(i + 7) * (16 + a * 2);
    const th = hash(i + 20) * TAU + t * (0.3 + h * 0.4) * (i % 2 ? -1 : 1);
    if (kind === 'fire') {
      const ang = (hash(i + 3) - 0.5) * 2.5;
      const dist = 16 + hash(i + 11) * 8 + u * (28 + a * 2.5);
      const x = CX + Math.sin(ang) * dist + Math.sin(t * 3 + i) * 2;
      const y = CY - 2 - Math.cos(ang) * dist * 0.88 - u * 8;
      pc.dot(x, y, u < 0.3 ? white : u < 0.6 ? bright : mid, u < 0.5 ? 1.5 : 1, 1.5);
    } else if (kind === 'water') {
      const x = CX + Math.sin(i * 2.3 + t * 0.8) * R;
      const y = 84 - u * 66;
      pc.dot(x - 1, y, bright);
      pc.dot(x + 1, y, bright);
      pc.dot(x, y - 1, bright);
      pc.dot(x, y + 1, mid);
      pc.dot(x - 0.5, y - 0.5, white);
    } else if (kind === 'electric') {
      if (i % 3 || Math.sin(t * 17 + i * 5) < 0) continue;
      const seed = Math.floor(t * 12) * 13 + i;
      const pts: [number, number][] = [];
      for (let k = 0; k <= 5; k++) {
        const [x, y] = at(R + (hash(seed + k * 3) - 0.5) * 7, th + k * 0.09);
        pts.push([x, y]);
      }
      pc.line(pts, i % 2 ? white : bright);
    } else if (kind === 'stone') {
      const [x, y] = at(R, th);
      pc.dot(x, y - 1.5, bright);
      pc.dot(x - 1, y, mid);
      pc.dot(x + 1, y, white);
      pc.dot(x, y, bright);
      pc.dot(x, y + 1.5, dim);
    } else if (kind === 'plant') {
      const x = CX + Math.sin(i * 2.9 + t * 0.9) * R;
      const y = 10 + u * 72;
      const f = Math.sin(t * 3 + i) > 0 ? 1 : -1;
      pc.dot(x, y, i % 3 ? mid : bright);
      pc.dot(x + f, y - 1, i % 3 ? bright : white);
      pc.dot(x - f, y + 1, dim);
    } else {
      const pts: [number, number][] = [];
      for (let k = 0; k <= 4; k++) pts.push([...at(R + Math.sin(k * 0.8 + t * 3) * 1.2, th + k * 0.1)]);
      pc.line(pts, mid);
      pc.dot(pts[4][0], pts[4][1], white);
    }
  }
}
