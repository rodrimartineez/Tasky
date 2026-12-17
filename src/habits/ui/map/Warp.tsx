import { useEffect, useRef } from 'react';
import type { EggKind } from '../../core/beast';

/** Lo que dura la transición y el momento en que se cambia de pantalla por debajo (en ms). */
export const WARP_MS = 1000;
export const WARP_SWAP = 480;

const COLORS: Record<EggKind, string[]> = {
  fire: ['#ffe080', '#ffb040', '#ff5a14'],
  water: ['#ffffff', '#bfefff', '#4ab0f0'],
  electric: ['#ffffff', '#fff6a0', '#ffd23d', '#8ac4ff'],
  stone: ['#ffffff', '#e8d0ff', '#a07ad8', '#c8f0ff'],
  plant: ['#e8ff8a', '#a0e060', '#ffa0cc', '#5cc24a'],
  wind: ['#ffffff', '#eef6ff', '#b0d0f0'],
};

interface Bit {
  a: number;
  d: number;
  v: number;
  size: number;
  col: string;
  spin: number;
}

/**
 * Transición al entrar en un mundo: un remolino de rayos y partículas de su elemento gira desde el centro, la luz del
 * mundo lo cubre (ahí se cambia de pantalla), aparece su nombre y todo se abre dejando las partículas volando hacia fuera.
 */
export function Warp({ egg, tint, name }: { egg: EggKind; tint: string; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const ctx = cv.getContext('2d')!;
    const cols = COLORS[egg];
    const bits: Bit[] = Array.from({ length: 220 }, (_, i) => ({
      a: Math.random() * Math.PI * 2,
      d: Math.random() * 40,
      v: 0.4 + Math.random() * 1.2,
      size: 2 + Math.random() * 5,
      col: cols[i % cols.length],
      spin: (Math.random() - 0.5) * 4,
    }));
    const start = performance.now();
    let raf = 0;
    let last = start;
    const draw = (now: number) => {
      const ms = now - start;
      const dt = Math.min(50, now - last) / 1000;
      last = now;
      if (ms < WARP_MS) raf = requestAnimationFrame(draw);
      const W = (cv.width = cv.clientWidth);
      const H = (cv.height = cv.clientHeight);
      const [cx, cy] = [W / 2, H / 2];
      const u = ms / WARP_MS;
      const swap = WARP_SWAP / WARP_MS;
      // Luz del mundo: crece hasta cubrirlo todo en el cambio de pantalla y luego se abre desde el centro.
      const R = Math.hypot(W, H);
      if (u < swap) {
        const k = (u / swap) ** 2;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * (0.2 + k));
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.25, tint);
        g.addColorStop(1, `${tint}00`);
        ctx.globalAlpha = Math.min(1, k * 1.4);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = k;
        ctx.fillStyle = tint;
        ctx.fillRect(0, 0, W, H);
      } else {
        const k = (u - swap) / (1 - swap);
        const hole = R * k ** 0.7;
        const g = ctx.createRadialGradient(cx, cy, hole * 0.6, cx, cy, hole + 40);
        g.addColorStop(0, `${tint}00`);
        g.addColorStop(1, tint);
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
      // Remolino de rayos del color del mundo, que gira y se cierra hacia el centro.
      const cover = u < swap ? (u / swap) ** 2 : 1 - (u - swap) / (1 - swap);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(u * 5);
      ctx.globalAlpha = Math.min(0.55, cover);
      ctx.fillStyle = cols[0];
      for (let i = 0; i < 12; i++) {
        ctx.rotate(Math.PI / 6);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(R, -R * 0.08);
        ctx.lineTo(R, R * 0.08);
        ctx.fill();
      }
      ctx.restore();
      // Partículas: en espiral hacia fuera, cada vez más rápidas, con estela.
      const speed = u < swap ? 200 + 1400 * (u / swap) ** 2 : 1600 * (1 - (u - swap) / (1 - swap)) + 200;
      ctx.globalAlpha = u < 0.9 ? 1 : (1 - u) * 10;
      for (const b of bits) {
        const d0 = b.d;
        b.d += speed * b.v * dt;
        b.a += b.spin * dt * 0.3;
        if (b.d > R) b.d = Math.random() * 30;
        const [x0, y0] = [cx + Math.cos(b.a) * d0, cy + Math.sin(b.a) * d0];
        const [x, y] = [cx + Math.cos(b.a) * b.d, cy + Math.sin(b.a) * b.d];
        ctx.strokeStyle = b.col;
        ctx.lineWidth = Math.max(1, b.size * 0.4);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.fillStyle = b.col;
        const s = b.size * (0.6 + b.d / R);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(b.a + ms * 0.004 * b.spin);
        switch (egg) {
          case 'water':
            ctx.strokeRect(-s / 2, -s / 2, s, s);
            break;
          case 'electric':
            ctx.fillRect(-s / 2, -1, s / 2, 2);
            ctx.fillRect(0, 1, s / 2, 2);
            break;
          case 'stone':
            ctx.beginPath();
            ctx.moveTo(0, -s);
            ctx.lineTo(s / 2, 0);
            ctx.lineTo(0, s);
            ctx.lineTo(-s / 2, 0);
            ctx.fill();
            break;
          case 'plant':
            ctx.beginPath();
            ctx.ellipse(0, 0, s, s / 2.5, 0, 0, Math.PI * 2);
            ctx.fill();
            break;
          case 'wind':
            ctx.fillRect(-s * 2, -0.5, s * 4, 1.5);
            break;
          default:
            ctx.fillRect(-s / 2, -s / 2, s, s);
        }
        ctx.restore();
      }
      // Nombre del mundo, que aparece con el cambio de pantalla.
      const nameA = Math.min(1, Math.max(0, (u - 0.25) * 5), Math.max(0, (0.92 - u) * 8));
      if (nameA > 0) {
        ctx.globalAlpha = nameA;
        ctx.font = `${Math.round(Math.min(W / 9, 44) * (0.85 + 0.15 * nameA))}px var(--hb-pixel-font, monospace)`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#0a0a10';
        ctx.strokeText(name, cx, cy);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(name, cx, cy);
      }
      ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [egg, tint, name]);
  return <canvas ref={canvas} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: 30, pointerEvents: 'none' }} />;
}
