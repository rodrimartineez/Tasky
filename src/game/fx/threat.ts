import { clamp, TAU } from './pixelfx/math.js';
import { mix, WHITE } from './pixelfx/color.js';
import { fromPixi } from './palette';
import type { Painter } from './pixelfx/painter.js';

/**
 * Amenazas del enemigo (jefes, élites, meteoritos, santuario y proyectiles) con el estilo del resto del juego: todo son
 * funciones puras de un progreso o una fase, pensadas para precalcularse en pocos fotogramas y reutilizarse.
 */

/** Aviso de estallido o de meteorito, con el origen en el centro: borde de trazos con contorno oscuro, rayado fino y un aro interior que crece hasta el borde (`u` 0–1). */
export function drawTelegraph(p: Painter, u: number, o: { radius: number; color: number }) {
  const base = fromPixi(o.color);
  const hot = mix(base, WHITE, 0.5);
  const dark = fromPixi(0x1a0606);
  const r = o.radius;
  const E = Math.ceil(r) + 2;
  p.shade(-E, -E, E, E, (x, y, out) => {
    const d = Math.hypot(x, y);
    if (d > r) return;
    // Rayado diagonal tenue dentro de la zona.
    if (((x + y) % 8 + 8) % 8 < 2) {
      out.c = base;
      out.a = 0.5 + 0.3 * u;
    }
  });
  // Borde: contorno oscuro y, encima, trazos claros que giran despacio.
  p.ring(0, 0, r + 1, 1.5, dark, 0.7);
  const dashes = Math.max(10, Math.round(r / 3));
  for (let i = 0; i < dashes; i++) {
    const a = (i / dashes) * TAU + u * 1.5;
    if (i % 2) continue;
    for (let s = 0; s < 3; s++) p.dot(Math.cos(a + s * 0.06) * (r - 0.5), Math.sin(a + s * 0.06) * (r - 0.5), u > 0.8 ? hot : base);
  }
  // Aro interior que crece hasta el borde justo al caer.
  const k = clamp(u) * r;
  if (k > 2) p.ring(0, 0, k, 1, hot, 0.9);
  for (let i = 0; i < 4; i++) {
    const a = (i * TAU) / 4 + Math.PI / 4;
    p.dot(Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75, WHITE);
  }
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

/** Proyectil enemigo orientado a la derecha, con el origen en su centro: contorno oscuro (se lee sobre cualquier fondo), núcleo rojo incandescente y estela (`phase` 0–1: late). */
export function drawEnemyOrb(p: Painter, phase: number, o: { arrow: boolean }) {
  const a = phase * TAU;
  const pulse = 1 + Math.sin(a) * 0.15;
  const red = fromPixi(0xff3c4a);
  const hot = fromPixi(0xffb0a0);
  const len = o.arrow ? 9 : 5;
  p.glow(0, 0, 8 * pulse, red, 0.4);
  for (let i = 1; i <= len; i++) p.dot(-i, 0, i < len * 0.5 ? fromPixi(0xff7a5a) : red, 1 - i / (len + 1));
  if (o.arrow) {
    p.line(-6, -1, 6, -1, fromPixi(0x2a0a0a));
    p.line(-6, 1, 6, 1, fromPixi(0x2a0a0a));
    p.line(-5, 0, 5, 0, hot);
    p.line(5, 0, 2, -3, red);
    p.line(5, 0, 2, 3, red);
    p.dot(5, 0, WHITE);
  } else {
    p.circle(0, 0, 4 * pulse, fromPixi(0x2a0a0a));
    p.circle(0, 0, 3 * pulse, red);
    p.circle(0, 0, 1.6, hot);
    p.dot(0, 0, WHITE);
  }
}
