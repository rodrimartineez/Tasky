import { clamp, noise2, TAU } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Amenazas del enemigo (jefes, élites, meteoritos, santuario y proyectiles) con el estilo del resto del juego: todo son
 * funciones puras de un progreso o una fase, pensadas para precalcularse en pocos fotogramas y reutilizarse.
 */

/** Aviso de estallido o de meteorito, con el origen en el centro: rayado radial que se oscurece hacia el borde, doble aro con marcas de mira que giran, triángulos de peligro y un aro interior que crece hasta el borde (`u` 0–1). */
export function drawTelegraph(p: Painter, u: number, o: { radius: number; color: number }) {
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.55);
  const dark = fromPixi(0x1a0606);
  const r = o.radius;
  const E = Math.ceil(r) + 2;
  p.shade(-E, -E, E, E, (x, y, out) => {
    const d = Math.hypot(x, y);
    if (d > r) return;
    const q = d / r;
    // Cuñas alternas, más marcadas hacia el borde: se lee como zona de peligro sin tapar el suelo.
    const wedge = Math.sin(Math.atan2(y, x) * 8 + q * 3);
    if (wedge > 0.2 && q > 0.12) {
      out.c = q > 0.85 ? hot : base;
      out.a = (0.18 + 0.42 * q) * (0.7 + 0.3 * u);
    }
  });
  // Doble aro con contorno oscuro.
  p.ring(0, 0, r + 1.5, 2.5, dark, 0.8);
  p.ring(0, 0, r, 1.2, u > 0.8 ? hot : base);
  p.ring(0, 0, r * 0.9, 0.8, base, 0.7);
  // Marcas de mira que giran entre los dos aros.
  const ticks = Math.max(12, Math.round(r / 2.5));
  for (let i = 0; i < ticks; i++) {
    const a = (i / ticks) * TAU + u * 1.8;
    const c = Math.cos(a);
    const s = Math.sin(a);
    p.line(c * r * 0.9, s * r * 0.9, c * r * (i % 3 ? 0.95 : 0.99), s * r * (i % 3 ? 0.95 : 0.99), i % 3 ? base : hot);
  }
  // Cuatro triángulos de peligro apuntando al centro.
  for (let i = 0; i < 4; i++) {
    const a = (i * TAU) / 4 + Math.PI / 4;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const x = c * r * 0.72;
    const y = s * r * 0.72;
    p.line(x + s * 3, y - c * 3, x - s * 3, y + c * 3, hot);
    p.line(x + s * 3, y - c * 3, x - c * 3.5, y - s * 3.5, hot);
    p.line(x - s * 3, y + c * 3, x - c * 3.5, y - s * 3.5, hot);
  }
  // Aro interior que crece hasta el borde justo al caer.
  const k = clamp(u) * r * 0.85;
  if (k > 2) p.ring(0, 0, k, 1.2, hot, 0.9);
  p.dot(0, 0, WHITE);
}

/** Rayo de un jefe a lo largo del eje x, con el origen en su inicio: de aviso, una línea de trazos que late; ya disparado, un haz de bordes irregulares con halo, cuerpo y núcleo blanco que crepita (`u` 0–1 del aviso). */
export function drawBossBeam(p: Painter, time: number, o: { length: number; half: number; color: number; armed: boolean; u: number; seed: number }) {
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.6);
  const L = o.length;
  if (!o.armed) {
    const a = 0.4 + 0.5 * o.u;
    for (let x = 0; x < L; x += 8) p.line(x, 0, x + 4, 0, x % 16 ? hot : base, a);
    for (let x = 0; x < L; x += 40) p.line(x, -2, x, 2, hot, a);
    p.dot(0, 0, WHITE);
    p.dot(L, 0, WHITE);
    return;
  }
  const h = o.half;
  const wob = (x: number, k: number) => 0.75 + 0.5 * noise2(x * 0.13 + time * 14, k, o.seed);
  p.glowLine(0, 0, L, 0, h * 1.6, base, 0.3);
  for (let x = 0; x < L; x++) {
    const w = h * wob(x, 1);
    p.rect(x, -w, 1, w * 2, base, 0.85);
    const c = h * 0.55 * wob(x, 7);
    p.rect(x, -c, 1, c * 2, hot);
    const n = h * 0.2 * wob(x, 13);
    p.rect(x, -n, 1, Math.max(1, n * 2), WHITE);
  }
  // Chispas y ramificaciones que saltan del borde.
  for (let i = 0; i < Math.max(6, Math.round(L / 30)); i++) {
    const x = noise2(i * 3.1, Math.floor(time * 20), o.seed + 5) * L;
    const side = noise2(i, Math.floor(time * 20), o.seed + 9) < 0.5 ? -1 : 1;
    const len = 3 + noise2(i, Math.floor(time * 20), o.seed + 2) * h * 0.8;
    p.line(x, side * h * 0.8, x + 2, side * (h * 0.8 + len), hot);
  }
  p.glow(0, 0, h * 2.2, base, 0.5);
}

/** Roca en llamas de un meteorito: cae hacia abajo-izquierda (la estela sale hacia arriba-derecha), con el origen en la roca (`t` 0–1: más grande y caliente). */
export function drawMeteorRock(p: Painter, spin: number, o: { t: number }) {
  const t = clamp(o.t);
  const dx = 0.4;
  const dy = -1;
  const len = Math.hypot(dx, dy);
  // Estela de humo y fuego.
  for (let k = 9; k >= 1; k--) {
    const d = k * (5 + t * 3);
    const smoke = k > 6;
    const x = (dx / len) * d + Math.sin(spin * TAU + k) * 1.2;
    const y = (dy / len) * d;
    const r = smoke ? 2.5 + k * 0.2 : 3.5 - k * 0.3 + t;
    p.circle(x, y, Math.max(1, r), smoke ? fromPixi(0x2a1a1a) : k < 3 ? fromPixi(0xffe08a) : k < 5 ? fromPixi(0xff9f3a) : fromPixi(0xff4a1a), smoke ? 0.5 : 0.85);
  }
  p.glow(0, 0, 10 + t * 8, fromPixi(0xff7a2e), 0.5);
  // Roca irregular que gira, con borde incandescente.
  const R = 4.5 + t * 4;
  for (let i = 0; i < 9; i++) {
    const a = spin * TAU + (i / 9) * TAU;
    const rr = R * (0.8 + 0.25 * Math.sin(i * 2.4));
    p.circle(Math.cos(a) * rr * 0.35, Math.sin(a) * rr * 0.35, R * 0.7, i % 2 ? fromPixi(0x4a2a1e) : fromPixi(0x3a2016));
  }
  p.circle(0, 0, R * 0.55, fromPixi(0xff6a2a));
  p.circle(-R * 0.15, -R * 0.15, R * 0.3, fromPixi(0xffd25a));
}

/** Sello del santuario, con el origen en su centro y un radio dado: dos aros, runas entre ellos y un haz de luz que sube. Se gira entero con el sprite. */
export function drawShrineSeal(p: Painter, _phase: number, o: { radius: number }) {
  const R = o.radius;
  const violet = fromPixi(0xb58cff);
  const pale = fromPixi(0xe0ccff);
  p.glow(0, 0, R * 1.2, fromPixi(0x6a44c9), 0.25);
  p.ring(0, 0, R, 1.2, pale, 0.9);
  p.ring(0, 0, R * 0.74, 1, violet, 0.7);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU;
    const x = Math.cos(a) * R * 0.87;
    const y = Math.sin(a) * R * 0.87;
    if (k % 3 === 0) {
      p.line(x - 1.5, y, x + 1.5, y, WHITE);
      p.line(x, y - 1.5, x, y + 1.5, WHITE);
    } else {
      p.dot(x, y, pale);
      p.dot(x + 1, y, violet);
    }
  }
}

/** Bola enemiga orientada a la derecha, con el origen en su centro: contorno oscuro (se lee sobre cualquier fondo), núcleo rojo incandescente y estela (`phase` 0–1: late). */
export function drawEnemyOrb(p: Painter, phase: number) {
  const a = phase * TAU;
  const pulse = 1 + Math.sin(a) * 0.15;
  const red = fromPixi(0xff3c4a);
  const hot = fromPixi(0xffb0a0);
  const len = 5;
  p.glow(0, 0, 8 * pulse, red, 0.4);
  for (let i = 1; i <= len; i++) p.dot(-i, 0, i < len * 0.5 ? fromPixi(0xff7a5a) : red, 1 - i / (len + 1));
  p.circle(0, 0, 4 * pulse, fromPixi(0x2a0a0a));
  p.circle(0, 0, 3 * pulse, red);
  p.circle(0, 0, 1.6, hot);
  p.dot(0, 0, WHITE);
}
