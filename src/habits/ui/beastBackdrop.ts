import type { EggColor } from '../../game/beast/forms';

/** Fondo animado de cada elemento de la bestia: degradado base y escena procedural (sin estado, depende solo del tiempo). */
const STOPS: Record<EggColor, [string, string, string]> = {
  fire: ['#3a1c10', '#170c07', '#060403'],
  water: ['#0f3550', '#071a2c', '#020812'],
  electric: ['#2a2350', '#110d28', '#05040e'],
  stone: ['#33291f', '#16120e', '#070605'],
  plant: ['#1c3a1a', '#0b1a0b', '#030703'],
  wind: ['#2d3c55', '#141c2a', '#06080e'],
};

const TAU = Math.PI * 2;
/** Número pseudoaleatorio estable en [0, 1) para el elemento `i` y el canal `k`. */
const rnd = (i: number, k = 0) => {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const wrap = (x: number) => ((x % 1) + 1) % 1;

type Ctx = CanvasRenderingContext2D;

function glow(c: Ctx, x: number, y: number, r: number, rgb: string, a: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

function fire(c: Ctx, W: number, H: number, t: number, ground: number) {
  const u = Math.min(W, H) / 300;
  // Calor que parpadea desde el suelo.
  const fl = 0.75 + 0.25 * Math.sin(t * 7) * Math.sin(t * 3.1 + 1);
  glow(c, W / 2, H * ground, Math.max(W, H) * 0.65, '255,110,40', 0.2 * fl);
  glow(c, W / 2, H * ground, Math.max(W, H) * 0.3, '255,190,90', 0.12 * fl);
  c.globalCompositeOperation = 'lighter';
  // Brasas que suben.
  for (let i = 0; i < 34; i++) {
    const life = wrap(t * (0.04 + rnd(i, 1) * 0.07) + rnd(i, 2));
    const x = (rnd(i, 3) + Math.sin(t * 0.8 + i) * 0.03 + life * (rnd(i, 4) - 0.5) * 0.2) * W;
    const y = H * (1.05 - life * 1.1);
    const r = (1 + rnd(i, 5) * 2.4) * u * 1.4 * (1 - life * 0.5);
    const a = Math.sin(life * Math.PI) * (0.5 + 0.4 * Math.sin(t * 9 + i));
    glow(c, x, y, r * 3.2, rnd(i, 6) > 0.5 ? '255,140,50' : '255,200,90', a * 0.5);
    c.fillStyle = `rgba(255,235,170,${a})`;
    c.beginPath();
    c.arc(x, y, r * 0.55, 0, TAU);
    c.fill();
  }
  // Llamitas flotando.
  for (let i = 0; i < 7; i++) {
    const life = wrap(t * (0.035 + rnd(i, 11) * 0.03) + rnd(i, 12));
    const x = (0.08 + rnd(i, 13) * 0.84 + Math.sin(t * 1.3 + i * 2) * 0.025) * W;
    const y = H * (1.0 - life * 1.0);
    const s = (7 + rnd(i, 14) * 8) * u * 1.4 * Math.sin(life * Math.PI);
    const flick = 1 + 0.12 * Math.sin(t * 11 + i * 5);
    const lean = Math.sin(t * 2.2 + i) * s * 0.25;
    const a = 0.55 * Math.sin(life * Math.PI);
    const tongue = (k: number, rgb: string, al: number) => {
      c.fillStyle = `rgba(${rgb},${al})`;
      c.beginPath();
      c.moveTo(x, y + s * 0.6 * k);
      c.bezierCurveTo(x - s * 0.8 * k, y + s * 0.3 * k, x - s * 0.45 * k, y - s * 0.4 * k * flick, x + lean * k, y - s * 1.3 * k * flick);
      c.bezierCurveTo(x + s * 0.5 * k, y - s * 0.3 * k, x + s * 0.85 * k, y + s * 0.3 * k, x, y + s * 0.6 * k);
      c.fill();
    };
    glow(c, x, y, s * 2.4, '255,120,40', a * 0.35);
    tongue(1, '255,110,30', a);
    tongue(0.62, '255,200,80', a);
  }
  c.globalCompositeOperation = 'source-over';
}

function water(c: Ctx, W: number, H: number, t: number) {
  const u = Math.min(W, H) / 300;
  // Rayos de luz desde la superficie.
  for (let i = 0; i < 4; i++) {
    const x = W * (0.12 + i * 0.26 + 0.05 * Math.sin(t * 0.3 + i));
    const g = c.createLinearGradient(0, 0, 0, H * 0.85);
    g.addColorStop(0, `rgba(150,220,255,${0.1 + 0.04 * Math.sin(t * 0.8 + i * 2)})`);
    g.addColorStop(1, 'rgba(150,220,255,0)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x - 20 * u, 0);
    c.lineTo(x + 20 * u, 0);
    c.lineTo(x + 90 * u, H * 0.85);
    c.lineTo(x + 10 * u, H * 0.85);
    c.fill();
  }
  // Cáusticas: ondas de luz que se cruzan despacio.
  c.globalCompositeOperation = 'lighter';
  c.lineWidth = 1.5 * u;
  for (let i = 0; i < 9; i++) {
    const y0 = H * (0.08 + i * 0.105);
    c.strokeStyle = `rgba(120,210,255,${0.05 + 0.03 * Math.sin(t + i)})`;
    c.beginPath();
    for (let x = 0; x <= W; x += 12) {
      const y = y0 + Math.sin(x * 0.022 + t * (0.7 + i * 0.05) + i) * 7 * u + Math.sin(x * 0.051 - t * 0.9 + i * 2) * 3 * u;
      if (x === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
  }
  // Manchas de luz.
  for (let i = 0; i < 10; i++) {
    const x = wrap(rnd(i, 1) + t * 0.01 * (rnd(i, 2) - 0.5)) * W + Math.sin(t * 0.6 + i) * 14 * u;
    const y = rnd(i, 3) * H + Math.cos(t * 0.5 + i * 2) * 10 * u;
    glow(c, x, y, (22 + rnd(i, 4) * 30) * u, '110,200,255', 0.05 + 0.04 * Math.sin(t * 1.2 + i * 3));
  }
  c.globalCompositeOperation = 'source-over';
  // Burbujas redondas que suben.
  for (let i = 0; i < 30; i++) {
    const life = wrap(t * (0.045 + rnd(i, 1) * 0.06) + rnd(i, 2));
    const r = (2 + rnd(i, 3) * 7) * u * 1.3;
    const x = (rnd(i, 4) + Math.sin(t * 1.6 + i * 1.7) * 0.015) * W;
    const y = H * (1.04 - life * 1.1);
    const a = 0.55 * Math.min(1, life * 8) * Math.min(1, (1 - life) * 5);
    const g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    g.addColorStop(0, `rgba(210,240,255,${a * 0.35})`);
    g.addColorStop(1, `rgba(120,200,255,${a * 0.08})`);
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
    c.strokeStyle = `rgba(190,235,255,${a})`;
    c.lineWidth = Math.max(1, r * 0.14);
    c.stroke();
    c.fillStyle = `rgba(255,255,255,${a * 0.9})`;
    c.beginPath();
    c.arc(x - r * 0.35, y - r * 0.35, Math.max(0.8, r * 0.2), 0, TAU);
    c.fill();
  }
}

function bolt(c: Ctx, x0: number, W: number, H: number, seed: number, a: number) {
  const pts: [number, number][] = [[x0, 0]];
  let x = x0;
  const n = 9;
  const end = H * (0.55 + rnd(seed, 2) * 0.35);
  for (let k = 1; k <= n; k++) {
    x += (rnd(seed, 10 + k) - 0.5) * W * 0.14;
    pts.push([x, (end * k) / n]);
  }
  const path = (list: [number, number][]) => {
    c.beginPath();
    list.forEach(([px, py], j) => (j ? c.lineTo(px, py) : c.moveTo(px, py)));
    c.stroke();
  };
  const bi = 3 + Math.floor(rnd(seed, 3) * 3);
  const branch: [number, number][] = [pts[bi]];
  for (let k = 1; k <= 4; k++) branch.push([pts[bi][0] + k * W * 0.04 * (rnd(seed, 4) > 0.5 ? 1 : -1) + (rnd(seed, 20 + k) - 0.5) * 12, pts[bi][1] + k * H * 0.05]);
  c.lineJoin = 'round';
  c.strokeStyle = `rgba(150,130,255,${a * 0.35})`;
  c.lineWidth = 9;
  path(pts);
  c.lineWidth = 5;
  path(branch);
  c.strokeStyle = `rgba(255,255,255,${a})`;
  c.lineWidth = 2.2;
  path(pts);
  c.lineWidth = 1.2;
  path(branch);
}

function electric(c: Ctx, W: number, H: number, t: number) {
  const u = Math.min(W, H) / 300;
  // Rayos: cada tramo de 1,3 s suele traer una descarga, a veces doble.
  const SLOT = 1.3;
  const slot = Math.floor(t / SLOT);
  const ts = t - slot * SLOT;
  const strikes = rnd(slot, 1) < 0.9;
  let flash = 0;
  if (strikes) {
    const at = 0.1 + rnd(slot, 5) * 0.6;
    const d = ts - at;
    if (d >= 0 && d < 0.55) flash = Math.max(0, 1 - d / 0.55) * (0.6 + 0.4 * Math.sin(d * 55));
  }
  // Nubes de tormenta que pasan despacio.
  for (let i = 0; i < 9; i++) {
    const x = wrap(rnd(i, 1) + t * (0.004 + rnd(i, 2) * 0.006)) * (W + 160 * u) - 80 * u;
    const y = H * (0.02 + rnd(i, 3) * 0.3);
    const r = (60 + rnd(i, 4) * 70) * u;
    glow(c, x, y, r, '22,18,44', 0.7);
  }
  if (strikes && flash > 0) {
    const at = 0.1 + rnd(slot, 5) * 0.6;
    bolt(c, W * (0.15 + rnd(slot, 6) * 0.7), W, H, slot, Math.min(1, flash * 1.4));
    if (ts - at > 0.15 && rnd(slot, 7) > 0.5) bolt(c, W * (0.15 + rnd(slot, 8) * 0.7), W, H, slot + 100, flash);
  }
}

/** Polígono irregular y estable (roca) con centro en (x, y). */
function rock(c: Ctx, x: number, y: number, r: number, seed: number, rot: number) {
  const n = 7;
  c.beginPath();
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + rot;
    const rr = r * (0.7 + rnd(seed, k) * 0.45);
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr * 0.85;
    if (k) c.lineTo(px, py);
    else c.moveTo(px, py);
  }
  c.closePath();
}

function stone(c: Ctx, W: number, H: number, t: number) {
  const u = Math.min(W, H) / 300;
  // Guijarros flotando.
  for (let i = 0; i < 12; i++) {
    const x = rnd(i, 21) * W + Math.sin(t * 0.5 + i * 2) * 12 * u;
    const y = H * (0.1 + rnd(i, 22) * 0.6) + Math.sin(t * 0.7 + i) * 9 * u;
    rock(c, x, y, (2.5 + rnd(i, 23) * 5) * u, i + 40, t * (0.3 + rnd(i, 24) * 0.5) * (i % 2 ? 1 : -1));
    c.fillStyle = `rgba(${130 + rnd(i, 25) * 50},${105 + rnd(i, 25) * 40},${80 + rnd(i, 25) * 30},0.85)`;
    c.fill();
  }
  // Polvo.
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 22; i++) {
    const x = wrap(rnd(i, 31) + t * 0.01 * (0.5 + rnd(i, 32))) * W;
    const y = rnd(i, 33) * H + Math.sin(t * 0.5 + i) * 6 * u;
    const a = 0.12 + 0.12 * Math.sin(t * 1.5 + i * 2);
    glow(c, x, y, (2 + rnd(i, 34) * 3) * u, '230,200,150', a);
  }
  c.globalCompositeOperation = 'source-over';
}

function leaf(c: Ctx, x: number, y: number, s: number, rot: number, fill: string) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(0, -s);
  c.bezierCurveTo(s * 0.9, -s * 0.4, s * 0.7, s * 0.6, 0, s);
  c.bezierCurveTo(-s * 0.7, s * 0.6, -s * 0.9, -s * 0.4, 0, -s);
  c.fill();
  c.strokeStyle = 'rgba(20,60,10,0.45)';
  c.lineWidth = Math.max(0.6, s * 0.08);
  c.beginPath();
  c.moveTo(0, -s * 0.9);
  c.lineTo(0, s * 0.9);
  c.stroke();
  c.restore();
}

function flower(c: Ctx, x: number, y: number, s: number, rot: number, rgb: string) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.fillStyle = `rgba(${rgb},0.85)`;
  for (let k = 0; k < 5; k++) {
    c.rotate(TAU / 5);
    c.beginPath();
    c.ellipse(0, -s * 0.6, s * 0.38, s * 0.62, 0, 0, TAU);
    c.fill();
  }
  c.fillStyle = 'rgba(255,225,110,0.95)';
  c.beginPath();
  c.arc(0, 0, s * 0.26, 0, TAU);
  c.fill();
  c.restore();
}

function plant(c: Ctx, W: number, H: number, t: number) {
  const u = Math.min(W, H) / 300;
  // Sol que entra entre las hojas.
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i++) {
    const x = W * (0.1 + i * 0.27) + Math.sin(t * 0.25 + i) * 14 * u;
    const g = c.createLinearGradient(x, 0, x + 80 * u, H * 0.9);
    g.addColorStop(0, `rgba(255,240,150,${0.09 + 0.04 * Math.sin(t * 0.6 + i * 1.7)})`);
    g.addColorStop(1, 'rgba(255,240,150,0)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x + 38 * u, 0);
    c.lineTo(x + 140 * u, H * 0.9);
    c.lineTo(x + 70 * u, H * 0.9);
    c.fill();
  }
  c.globalCompositeOperation = 'source-over';
  const GREENS = ['rgba(110,200,70,0.8)', 'rgba(70,160,60,0.8)', 'rgba(160,215,80,0.8)', 'rgba(50,125,55,0.8)'];
  // Hojas que caen.
  for (let i = 0; i < 14; i++) {
    const life = wrap(t * (0.03 + rnd(i, 1) * 0.035) + rnd(i, 2));
    const x = (rnd(i, 3) + Math.sin(t * 0.9 + i * 2) * 0.05 + life * 0.04) * W;
    leaf(c, x, H * (-0.06 + life * 1.14), (4 + rnd(i, 4) * 5) * u * 1.3, Math.sin(t * 1.1 + i) * 0.9 + i, GREENS[i % 4]);
  }
  // Pétalos y flores.
  for (let i = 0; i < 16; i++) {
    const life = wrap(t * (0.025 + rnd(i, 11) * 0.03) + rnd(i, 12));
    const x = (rnd(i, 13) + Math.sin(t * 0.8 + i * 3) * 0.05 - life * 0.03) * W;
    const y = H * (-0.06 + life * 1.14);
    const rgb = i % 3 === 0 ? '255,150,190' : i % 3 === 1 ? '255,200,215' : '240,110,150';
    if (i < 5) flower(c, x, y, (6 + rnd(i, 14) * 3) * u * 1.3, t * 0.6 + i, rgb);
    else {
      c.fillStyle = `rgba(${rgb},0.85)`;
      c.beginPath();
      c.ellipse(x, y, (2 + rnd(i, 15) * 2) * u * 1.3, (1.2 + rnd(i, 16)) * u * 1.3, t * 1.4 + i, 0, TAU);
      c.fill();
    }
  }
  // Motas de polen.
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 14; i++) {
    const x = rnd(i, 31) * W + Math.sin(t * 0.7 + i * 1.3) * 18 * u;
    const y = rnd(i, 32) * H + Math.cos(t * 0.5 + i) * 12 * u;
    glow(c, x, y, 5 * u, '220,255,130', 0.15 + 0.5 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.8 + i * 2), 2));
  }
  c.globalCompositeOperation = 'source-over';
}

/** Corriente curva: tramo [a, b] (0–1) de una onda con rotación `rot` que cruza el cuadro. */
function stream(c: Ctx, W: number, H: number, t: number, i: number) {
  const u = Math.min(W, H) / 300;
  const len = Math.hypot(W, H);
  const rot = rnd(i, 1) * Math.PI - Math.PI / 2;
  const cx = rnd(i, 2) * W;
  const cy = rnd(i, 3) * H;
  const amp = (14 + rnd(i, 4) * 30) * u;
  const k = 0.012 + rnd(i, 5) * 0.012;
  const speed = 0.06 + rnd(i, 6) * 0.07;
  const head = wrap(t * speed + rnd(i, 7)) * 1.5;
  const tail = 0.38;
  const pt = (s: number): [number, number] => {
    const d = (s - 0.5) * len * 0.8;
    const o = Math.sin(d * k + t * 0.6 + i) * amp + Math.sin(d * k * 2.3 - t * 0.4) * amp * 0.35;
    return [cx + Math.cos(rot) * d - Math.sin(rot) * o, cy + Math.sin(rot) * d + Math.cos(rot) * o];
  };
  const steps = 14;
  c.lineCap = 'round';
  for (let j = 0; j < steps; j++) {
    const s0 = head - tail + (tail * j) / steps;
    const s1 = head - tail + (tail * (j + 1)) / steps;
    if (s1 < 0 || s0 > 1) continue;
    const [x0, y0] = pt(s0);
    const [x1, y1] = pt(s1);
    const f = (j + 1) / steps;
    c.strokeStyle = `rgba(215,235,255,${0.22 * f * f})`;
    c.lineWidth = (0.8 + f * 1.8) * u * 1.2;
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
    c.stroke();
  }
}

/** Remolino: espiral que se enrosca y gira, con una cola que se apaga. */
function swirl(c: Ctx, W: number, H: number, t: number, i: number) {
  const u = Math.min(W, H) / 300;
  const cx = (0.2 + rnd(i, 41) * 0.6) * W;
  const cy = (0.15 + rnd(i, 42) * 0.55) * H;
  const R = (28 + rnd(i, 43) * 30) * u;
  const dir = i % 2 ? 1 : -1;
  const turns = 2.2;
  const steps = 40;
  const pulse = 0.5 + 0.5 * Math.sin(t * 0.4 + i * 2);
  c.lineCap = 'round';
  for (let j = 0; j < steps; j++) {
    const f = j / steps;
    const a0 = dir * (f * turns * TAU + t * 0.9);
    const a1 = dir * (((j + 1) / steps) * turns * TAU + t * 0.9);
    const r0 = R * (1 - f * 0.92);
    const r1 = R * (1 - ((j + 1) / steps) * 0.92);
    c.strokeStyle = `rgba(215,235,255,${0.2 * pulse * (1 - f) * Math.min(1, f * 8 + 0.2)})`;
    c.lineWidth = (2.2 - f * 1.6) * u * 1.2;
    c.beginPath();
    c.moveTo(cx + Math.cos(a0) * r0, cy + Math.sin(a0) * r0 * 0.85);
    c.lineTo(cx + Math.cos(a1) * r1, cy + Math.sin(a1) * r1 * 0.85);
    c.stroke();
  }
}

function wind(c: Ctx, W: number, H: number, t: number) {
  const u = Math.min(W, H) / 300;
  for (let i = 0; i < 10; i++) stream(c, W, H, t, i);
  for (let i = 0; i < 3; i++) swirl(c, W, H, t, i);
  // Hojitas y motas arrastradas por la corriente.
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 16; i++) {
    const life = wrap(t * (0.04 + rnd(i, 51) * 0.05) + rnd(i, 52));
    const x = life * W * 1.2 - W * 0.1;
    const y = (0.1 + rnd(i, 53) * 0.8) * H + Math.sin(life * 9 + i) * 22 * u;
    glow(c, x, y, 3.5 * u, '235,245,255', 0.4 * Math.sin(life * Math.PI));
  }
  c.globalCompositeOperation = 'source-over';
}

/** Dibuja el fondo del elemento `egg` sobre todo el lienzo con opacidad `alpha` y tiempo propio `t` (s). */
export function drawBackdrop(c: Ctx, egg: EggColor, W: number, H: number, t: number, ground: number, alpha: number) {
  c.save();
  c.globalAlpha = alpha;
  const s = STOPS[egg];
  const bg = c.createRadialGradient(W / 2, H * ground, 20, W / 2, H * ground, Math.max(W, H) * 0.8);
  bg.addColorStop(0, s[0]);
  bg.addColorStop(0.55, s[1]);
  bg.addColorStop(1, s[2]);
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  c.beginPath();
  c.rect(0, 0, W, H);
  c.clip();
  switch (egg) {
    case 'fire':
      fire(c, W, H, t, ground);
      break;
    case 'water':
      water(c, W, H, t);
      break;
    case 'electric':
      electric(c, W, H, t);
      break;
    case 'stone':
      stone(c, W, H, t);
      break;
    case 'plant':
      plant(c, W, H, t);
      break;
    case 'wind':
      wind(c, W, H, t);
      break;
  }
  c.restore();
}
