import { useEffect, useRef } from 'react';
import type { EggKind } from '../../core/beast';
import { createWipe, ELEMENT_COLORS, fitCanvas } from './elementWipe';

/** Lo que tarda en cubrirse la pantalla, el momento del cambio de pantalla (ya cubierta) y lo que dura todo (ms). */
export const WARP_COVER = 520;
const WARP_SWAP = 560;
const WARP_OPEN = 640;
const WARP_MS = 1200;

interface Bit {
  a: number;
  d: number;
  v: number;
  size: number;
  col: string;
  spin: number;
  rot: number;
}

const smooth = (x: number) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

/**
 * Transición al entrar en un mundo o salir de él, con su elemento: el borde del elemento (llamas, ola, relámpago,
 * cristal, enredaderas o remolino) cubre la pantalla con la luz del mundo mientras sus partículas vuelan; con la
 * pantalla cubierta se cambia de vista (`onSwap`) y después se abre dejándola ver (`onDone` al terminar).
 *
 * Va con su propio reloj, que nunca avanza más de un fotograma largo de golpe: si montar la vista nueva cuesta, la
 * animación espera tapada en vez de dar un salto, y sigue fluida.
 */
export function Warp({ egg, tint, dir = 'in', onSwap, onDone }: { egg: EggKind; tint: string; dir?: 'in' | 'out'; onSwap: () => void; onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cbs = useRef({ onSwap, onDone });
  useEffect(() => {
    cbs.current = { onSwap, onDone };
  });
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const ctx = cv.getContext('2d')!;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      cbs.current.onSwap();
      const id = window.setTimeout(() => cbs.current.onDone(), 60);
      return () => clearTimeout(id);
    }
    const cols = ELEMENT_COLORS[egg];
    let wipe: ReturnType<typeof createWipe> | null = null;
    let size = '';
    const bits: Bit[] = Array.from({ length: 110 }, (_, i) => ({
      a: Math.random() * Math.PI * 2,
      d: Math.random(),
      v: 0.5 + Math.random() * 0.9,
      size: 2.5 + Math.random() * 4.5,
      col: cols[i % cols.length],
      spin: (Math.random() - 0.5) * 6,
      rot: Math.random() * Math.PI * 2,
    }));
    let raf = 0;
    let last = performance.now();
    let vt = 0;
    let swapped = false;
    const draw = (now: number) => {
      // Reloj propio: como mucho 1/30 s por fotograma.
      const dt = Math.min(1000 / 30, Math.max(0, now - last));
      last = now;
      vt += dt;
      const ms = vt;
      if (!swapped && ms >= WARP_SWAP) {
        swapped = true;
        cbs.current.onSwap();
      }
      if (ms >= WARP_MS) {
        ctx.clearRect(0, 0, cv.width, cv.height);
        cbs.current.onDone();
        return;
      }
      raf = requestAnimationFrame(draw);
      const { W, H } = fitCanvas(cv, ctx);
      if (`${W}x${H}` !== size) {
        size = `${W}x${H}`;
        wipe = createWipe(egg, W, H, cols);
      }
      const cx = W / 2;
      const cy = H / 2;
      const R = Math.hypot(W, H) / 2;
      const time = ms / 1000;
      // Relleno: la luz del mundo, clara en el centro y más honda en los bordes.
      const fill = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      fill.addColorStop(0, cols[0]);
      fill.addColorStop(0.35, tint);
      fill.addColorStop(1, shade(tint, 0.45));
      if (ms < WARP_OPEN) wipe!(ctx, ms / WARP_COVER, 'cover', fill, time);
      else wipe!(ctx, (ms - WARP_OPEN) / (WARP_MS - WARP_OPEN), 'reveal', fill, time);

      // Destello en el centro, que crece hasta el cambio y se apaga al abrir.
      const bloom = ms < WARP_SWAP ? smooth(ms / WARP_SWAP) : 1 - smooth((ms - WARP_SWAP) / (WARP_MS - WARP_SWAP) * 1.6);
      if (bloom > 0.01) {
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * (0.3 + 0.5 * bloom));
        g.addColorStop(0, `rgba(255,255,255,${0.55 * bloom})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }

      // Partículas del elemento: al entrar salen del centro, al salir caen hacia él. Aceleran hasta el cambio.
      const energy = ms < WARP_SWAP ? 0.35 + 0.65 * smooth(ms / WARP_SWAP) : 1 - 0.8 * smooth((ms - WARP_SWAP) / (WARP_MS - WARP_SWAP));
      const fade = ms < 120 ? ms / 120 : ms > WARP_MS - 260 ? (WARP_MS - ms) / 260 : 1;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const b of bits) {
        const step = (dt / 1000) * b.v * (0.35 + 1.5 * energy);
        const prev = b.d;
        b.d += dir === 'in' ? step : -step;
        if (b.d > 1.05) b.d = Math.random() * 0.1;
        if (b.d < 0.02) b.d = 1 + Math.random() * 0.05;
        b.a += b.spin * 0.04 * (dt / 1000) * (egg === 'wind' ? 6 : 1);
        b.rot += b.spin * (dt / 1000);
        const r0 = (dir === 'in' ? Math.min(prev, b.d) : Math.max(prev, b.d)) * R;
        const r = b.d * R;
        const x = cx + Math.cos(b.a) * r;
        const y = cy + Math.sin(b.a) * r;
        const tail = Math.max(6, Math.abs(r - r0) * 3.5);
        const tx = x - Math.cos(b.a) * tail * (dir === 'in' ? 1 : -1);
        const ty = y - Math.sin(b.a) * tail * (dir === 'in' ? 1 : -1);
        const s = b.size * (0.5 + b.d);
        ctx.globalAlpha = fade * Math.min(1, b.d * 4) * 0.5;
        ctx.strokeStyle = b.col;
        ctx.lineWidth = Math.max(1, s * 0.45);
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.globalAlpha = fade * Math.min(1, b.d * 4);
        particle(ctx, egg, x, y, s, b.rot, b.col);
      }
      ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [egg, tint, dir]);
  return <canvas ref={canvas} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: 30, pointerEvents: 'none' }} />;
}

/** Una partícula del elemento, con formas suaves. */
function particle(ctx: CanvasRenderingContext2D, egg: EggKind, x: number, y: number, s: number, rot: number, col: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = col;
  ctx.strokeStyle = col;
  switch (egg) {
    case 'fire': {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 1.6);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, col);
      g.addColorStop(1, 'rgba(255,90,20,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, s * 1.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'water':
      ctx.lineWidth = Math.max(1, s * 0.25);
      ctx.beginPath();
      ctx.arc(0, 0, s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(-s * 0.35, -s * 0.35, s * 0.28, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'electric':
      ctx.lineWidth = Math.max(1.2, s * 0.3);
      ctx.beginPath();
      ctx.moveTo(-s * 1.4, -s * 0.4);
      ctx.lineTo(-s * 0.2, s * 0.3);
      ctx.lineTo(s * 0.2, -s * 0.3);
      ctx.lineTo(s * 1.4, s * 0.4);
      ctx.stroke();
      break;
    case 'stone':
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.3);
      ctx.lineTo(s * 0.6, 0);
      ctx.lineTo(0, s * 1.3);
      ctx.lineTo(-s * 0.6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.3);
      ctx.lineTo(s * 0.6, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      break;
    case 'plant':
      ctx.beginPath();
      ctx.moveTo(-s * 1.4, 0);
      ctx.quadraticCurveTo(0, -s * 0.9, s * 1.4, 0);
      ctx.quadraticCurveTo(0, s * 0.9, -s * 1.4, 0);
      ctx.fill();
      break;
    default:
      ctx.lineWidth = Math.max(1, s * 0.3);
      ctx.beginPath();
      ctx.arc(0, 0, s * 2.2, -0.6, 0.9);
      ctx.stroke();
  }
  ctx.restore();
}

/** Oscurece un color #rrggbb (k: lo que conserva, 0–1). */
function shade(hex: string, k: number) {
  const n = (i: number) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k);
  return `rgb(${n(1)},${n(3)},${n(5)})`;
}
