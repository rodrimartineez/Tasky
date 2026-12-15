import { useEffect, useRef } from 'react';
import { AURA_GLOW, FORMS, type EggColor, type FormId } from '../../game/beast/forms';
import { PixelCanvas } from '../../game/beast/pixel';

export const FORM_NAMES: Record<FormId, string> = { egg: 'Huevo', cria: 'Cría', joven: 'Ascuín', adulto: 'Dracoígneo' };

/** Unidades de diseño libres alrededor de la bestia para que el aura y las llamas no se corten. */
const MARGIN = 12;
const SPAN = 96 + 2 * MARGIN;
/**
 * Evolución (s): la forma actual se va llenando de luz poco a poco (GLOW), un destello la tapa (FLASH) y la nueva
 * aparece suavemente mientras la luz se apaga (hasta EVOLVE_SECONDS).
 */
const GLOW = 2.6;
const FLASH = 0.35;
export const EVOLVE_SECONDS = 4.2;
const ease = (x: number) => x * x * (3 - 2 * x);

export interface Evolution {
  from: FormId;
  fromAura: number;
  /** Instante de inicio (performance.now() / 1000). */
  start: number;
}

interface Props {
  form: FormId;
  /** Color del huevo (qué bestia es). */
  egg?: EggColor;
  /** Píxeles que ocupa la bestia (128 en su pantalla, 48 en la partida). */
  res?: number;
  /** Huevo: lo cerca que está de eclosionar (0–1). */
  progress?: number;
  /** Forma final: nivel de aura (0–4). */
  aura?: number;
  /** Parte del alto que ocupa la bestia (0–1). */
  fit?: number;
  /** Altura del suelo, en parte del alto (0–1). */
  ground?: number;
  evolution?: Evolution | null;
  className?: string;
}

/**
 * Escena animada de la mascota que llena su contenedor: fondo cálido, motas, sombra, resplandor, reacción al tocarla
 * y animación de evolución.
 */
export function BeastScene({ form, egg = 'fire', res = 128, progress = 0, aura = 0, fit = 0.62, ground = 0.6, evolution = null, className }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const state = useRef({ form, egg, res, progress, aura, fit, ground, evolution });
  const pokedAt = useRef(-Infinity);
  useEffect(() => {
    state.current = { form, egg, res, progress, aura, fit, ground, evolution };
  }, [form, egg, res, progress, aura, fit, ground, evolution]);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const pcs = new Map<number, PixelCanvas>();
    const tint = document.createElement('canvas');
    const tctx = tint.getContext('2d')!;
    const motes = Array.from({ length: 40 }, (_, i) => ({ x: ((i * 97) % 100) / 100, y: ((i * 53) % 100) / 100, s: 0.0004 + ((i * 7) % 10) / 12000 }));
    let raf = 0;

    const fitSize = () => {
      const r = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(r.width));
      const h = Math.max(1, Math.round(r.height));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    const ro = new ResizeObserver(fitSize);
    ro.observe(canvas);
    fitSize();

    const glowAt = (x: number, y: number, r: number, rgb: string, a: number) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${rgb},${a})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    };

    const draw = (ms: number) => {
      const t = ms / 1000;
      const W = canvas.width;
      const H = canvas.height;
      const { form, egg, res, progress, aura, fit, ground, evolution } = state.current;
      const e = evolution ? t - evolution.start : Infinity;
      const evolving = e >= 0 && e < EVOLVE_SECONDS;

      const bg = ctx.createRadialGradient(W / 2, H * ground, 20, W / 2, H * ground, Math.max(W, H) * 0.8);
      bg.addColorStop(0, '#2e1f15');
      bg.addColorStop(0.55, '#140f0b');
      bg.addColorStop(1, '#060504');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      for (const m of motes) {
        m.y -= m.s * (evolving ? 6 : 1);
        if (m.y < 0) m.y = 1;
        ctx.fillStyle = `rgba(255,180,120,${0.25 + 0.25 * Math.sin(t * 2 + m.x * 50)})`;
        ctx.fillRect(Math.round(m.x * W), Math.round(m.y * H), 2, 2);
      }

      // En cuadros pequeños baja la resolución hasta que la bestia cabe entera (nunca se recorta).
      const room = Math.min(W * 0.92, H * fit);
      const canvasFor = (r: number) => {
        let c = pcs.get(r);
        if (!c) pcs.set(r, (c = new PixelCanvas(r, undefined, MARGIN)));
        return c;
      };
      let pc = canvasFor(res);
      for (let r = res - 16; pc.size > room && r >= 32; r -= 16) pc = canvasFor(r);
      const scale = Math.max(1, Math.floor(room / pc.size));
      const size = pc.size * scale;
      const unit = size / SPAN;
      // El suelo de la bestia (y = 86 de diseño) queda a la altura `ground`.
      const oy = Math.round(H * ground - ((86 + MARGIN) / SPAN) * size);
      const ox = Math.round((W - size) / 2);
      const sy = (y: number) => oy + (y + MARGIN) * unit;

      // Evolución: la forma vieja se llena de luz despacio; tras el destello, la nueva aparece y la luz se apaga.
      let shown = form;
      let shownAura = aura;
      let white = 0;
      let flash = 0;
      let charge = 0;
      if (evolving && evolution) {
        if (e < GLOW) {
          shown = evolution.from;
          shownAura = evolution.fromAura;
          charge = ease(e / GLOW);
          white = charge * 0.95 + 0.05 * Math.sin(e * 9) * charge;
        } else {
          const k = (e - GLOW) / (EVOLVE_SECONDS - GLOW);
          white = 1 - ease(Math.min(1, k * 1.4));
          charge = 1 - k;
        }
        const f = Math.abs(e - GLOW);
        flash = f < FLASH ? 1 - f / FLASH : 0;
      }

      if (shown === 'egg') glowAt(W / 2, sy(60), unit * 43, '255,210,120', 0.12 + progress * 0.3);
      if (shown === 'adulto' && shownAura > 0)
        glowAt(W / 2, sy(58), unit * (31 + shownAura * 5) * (1 + 0.04 * Math.sin(t * 3)), AURA_GLOW[shownAura], 0.18 + shownAura * 0.06);
      if (evolving) glowAt(W / 2, sy(55), unit * (30 + 40 * charge), '255,236,200', 0.15 + 0.5 * charge);

      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(W / 2, sy(86), unit * 22, unit * 4, 0, 0, Math.PI * 2);
      ctx.fill();

      pc.clear();
      FORMS[shown](pc, t, { progress, aura: shownAura, egg, poke: t - pokedAt.current });
      const img = pc.finish();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, ox, oy, size, size);
      if (white > 0) {
        if (tint.width !== img.width) tint.width = tint.height = img.width;
        tctx.globalCompositeOperation = 'source-over';
        tctx.clearRect(0, 0, tint.width, tint.height);
        tctx.drawImage(img, 0, 0);
        tctx.globalCompositeOperation = 'source-atop';
        tctx.fillStyle = '#fff6e8';
        tctx.fillRect(0, 0, tint.width, tint.height);
        ctx.globalAlpha = Math.min(1, white);
        ctx.drawImage(tint, ox, oy, size, size);
        ctx.globalAlpha = 1;
      }
      // ¡Pum!: destello que llena la pantalla en el cambio de forma.
      if (flash > 0) {
        ctx.fillStyle = `rgba(255,246,232,${0.9 * flash})`;
        ctx.fillRect(0, 0, W, H);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={ref}
      className={className}
      aria-label={`Tu mascota: ${FORM_NAMES[form]}`}
      onPointerDown={() => (pokedAt.current = performance.now() / 1000)}
      style={{ display: 'block', width: '100%', height: '100%', cursor: 'pointer', touchAction: 'manipulation' }}
    />
  );
}
