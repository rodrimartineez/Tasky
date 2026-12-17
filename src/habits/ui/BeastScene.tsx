import { useEffect, useRef } from 'react';
import { auraStyleOf, FORMS, type EggColor, type FormId, type FormState } from '../../game/beast/forms';
import { PixelCanvas } from '../../game/beast/pixel';

/** Nombre de cada etapa según la bestia: [joven, forma final]. */
const GROWN_NAMES: Record<EggColor, [string, string]> = {
  fire: ['Ascuín', 'Dracoígneo'],
  water: ['Ondulín', 'Leviamar'],
  electric: ['Voltín', 'Tronarca'],
  stone: ['Cantorín', 'Basaltón'],
  plant: ['Retoñín', 'Silvano'],
  wind: ['Brisín', 'Vendaval'],
};
export const formName = (form: FormId, egg: EggColor = 'fire') =>
  form === 'egg' ? 'Huevo' : form === 'cria' ? 'Cría' : GROWN_NAMES[egg][form === 'joven' ? 0 : 1];

/** Unidades de diseño libres alrededor de la bestia para que el aura y las llamas no se corten. */
// Margen amplio: las alas del ave eléctrica adulta, al batir, salen mucho de las 96 unidades de diseño.
const MARGIN = 24;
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
  /** Encuadre ajustado: la bestia ocupa todo el cuadro que pueda sin cortarse (ignora fit y ground). */
  crop?: boolean;
  /** Sin fondo, motas ni sombra (sobre otro fondo). */
  bare?: boolean;
  className?: string;
}

/** Lado del lienzo de una bestia de `res` píxeles (como PixelCanvas: 96 de diseño más el margen). */
const sideOf = (res: number) => Math.round((res * SPAN) / 96);

/** Caja que ocupa cada forma (en partes del lienzo), medida una vez dibujándola en varios momentos de su animación. */
const BOUNDS = new Map<string, { x0: number; y0: number; x1: number; y1: number }>();
function boundsOf(form: FormId, s: FormState) {
  const key = `${form}|${s.egg}|${s.aura}|${Math.round((s.progress ?? 0) * 4)}`;
  let b = BOUNDS.get(key);
  if (b) return b;
  const pc = new PixelCanvas(64, undefined, MARGIN);
  const n = pc.size;
  const tmp = document.createElement('canvas');
  tmp.width = tmp.height = n;
  const tc = tmp.getContext('2d', { willReadFrequently: true })!;
  let [x0, y0, x1, y1] = [n, n, 0, 0];
  for (let time = 0; time < 3; time += 0.15) {
    pc.clear();
    FORMS[form](pc, time, { ...s, poke: Infinity });
    tc.clearRect(0, 0, n, n);
    tc.drawImage(pc.finish(), 0, 0);
    const d = tc.getImageData(0, 0, n, n).data;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++)
        if (d[(y * n + x) * 4 + 3] > 0) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x + 1);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y + 1);
        }
  }
  const pad = 1.5;
  b = { x0: (x0 - pad) / n, y0: (y0 - pad) / n, x1: (x1 + pad) / n, y1: (y1 + pad) / n };
  if (x1 <= x0) b = { x0: 0, y0: 0, x1: 1, y1: 1 };
  BOUNDS.set(key, b);
  return b;
}

/** Fondo de cada elemento: degradado (centro, medio, borde), color de sus partículas y cómo se mueven. */
const BACKDROPS: Record<EggColor, { stops: [string, string, string]; mote: string; kind: 'rise' | 'bubble' | 'spark' | 'dust' | 'firefly' | 'gust' }> = {
  fire: { stops: ['#3a1c10', '#170c07', '#060403'], mote: '255,150,80', kind: 'rise' },
  water: { stops: ['#0f3550', '#071a2c', '#020812'], mote: '170,225,255', kind: 'bubble' },
  electric: { stops: ['#2a2350', '#110d28', '#05040e'], mote: '255,230,120', kind: 'spark' },
  stone: { stops: ['#33291f', '#16120e', '#070605'], mote: '220,190,255', kind: 'dust' },
  plant: { stops: ['#1c3a1a', '#0b1a0b', '#030703'], mote: '200,255,120', kind: 'firefly' },
  wind: { stops: ['#2d3c55', '#141c2a', '#06080e'], mote: '235,245,255', kind: 'gust' },
};
/** Lo que dura el cambio de una bestia a otra (s). */
const SWAP = 0.8;

/**
 * Escena animada de la mascota que llena su contenedor: fondo de su elemento, partículas, sombra, resplandor, reacción
 * al tocarla, animación de evolución y transición al cambiar de bestia.
 */
export function BeastScene({
  form,
  egg = 'fire',
  res = 128,
  progress = 0,
  aura = 0,
  fit = 0.62,
  ground = 0.6,
  evolution = null,
  crop = false,
  bare = false,
  className,
}: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const state = useRef({ form, egg, res, progress, aura, fit, ground, evolution, crop, bare });
  const pokedAt = useRef(-Infinity);
  useEffect(() => {
    state.current = { form, egg, res, progress, aura, fit, ground, evolution, crop, bare };
  }, [form, egg, res, progress, aura, fit, ground, evolution, crop, bare]);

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

    /** Fondo del elemento `egg` con opacidad `alpha`. */
    const backdrop = (egg: EggColor, W: number, H: number, t: number, ground: number, alpha: number, speed: number) => {
      const b = BACKDROPS[egg];
      ctx.globalAlpha = alpha;
      const bg = ctx.createRadialGradient(W / 2, H * ground, 20, W / 2, H * ground, Math.max(W, H) * 0.8);
      bg.addColorStop(0, b.stops[0]);
      bg.addColorStop(0.55, b.stops[1]);
      bg.addColorStop(1, b.stops[2]);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      if (b.kind === 'bubble') {
        // Rayos de luz que bajan desde la superficie.
        for (let i = 0; i < 4; i++) {
          const x = W * (0.15 + i * 0.24 + 0.04 * Math.sin(t * 0.3 + i));
          const g = ctx.createLinearGradient(0, 0, 0, H * 0.8);
          g.addColorStop(0, 'rgba(150,220,255,0.10)');
          g.addColorStop(1, 'rgba(150,220,255,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(x - 20, 0);
          ctx.lineTo(x + 20, 0);
          ctx.lineTo(x + 90, H * 0.8);
          ctx.lineTo(x + 10, H * 0.8);
          ctx.fill();
        }
      }
      if (b.kind === 'spark' && t % 6 < 0.18) {
        // Relámpago lejano.
        ctx.fillStyle = `rgba(200,190,255,${0.12 * (1 - (t % 6) / 0.18)})`;
        ctx.fillRect(0, 0, W, H);
      }
      for (const [i, m] of motes.entries()) {
        const tw = 0.5 + 0.5 * Math.sin(t * 2 + m.x * 50);
        let [x, y] = [m.x * W, m.y * H];
        let a = 0.25 + 0.25 * tw;
        let [w, h] = [2, 2];
        switch (b.kind) {
          case 'rise':
            y = ((m.y - t * m.s * 60 * speed) % 1 + 1) % 1 * H;
            break;
          case 'bubble':
            y = ((m.y - t * m.s * 90 * speed) % 1 + 1) % 1 * H;
            x += Math.sin(t * 2 + i) * 4;
            ctx.strokeStyle = `rgba(${b.mote},${0.3 + 0.2 * tw})`;
            ctx.lineWidth = 1;
            ctx.strokeRect(Math.round(x), Math.round(y), 3 + (i % 3), 3 + (i % 3));
            continue;
          case 'spark':
            a = Math.sin(t * 7 + i * 3) > 0.85 ? 0.9 : 0.08;
            w = h = i % 4 ? 2 : 3;
            break;
          case 'dust':
            x = ((m.x + t * m.s * 20 * speed) % 1) * W;
            y += Math.sin(t * 0.5 + i) * 6;
            if (i % 5 === 0) a = tw > 0.9 ? 0.9 : 0.15;
            break;
          case 'firefly':
            x += Math.sin(t * 0.7 + i * 1.3) * 18;
            y += Math.cos(t * 0.5 + i) * 12;
            a = 0.15 + 0.6 * tw * tw;
            w = h = 3;
            break;
          case 'gust':
            x = ((m.x + t * m.s * 160 * speed) % 1) * W;
            w = 10 + (i % 4) * 8;
            h = 1;
            a = 0.15 + 0.15 * tw;
            break;
        }
        ctx.fillStyle = `rgba(${b.mote},${a})`;
        ctx.fillRect(Math.round(x), Math.round(y), w, h);
      }
      ctx.globalAlpha = 1;
    };
    /** Bestia que se muestra y, mientras dura el cambio, la anterior y cuándo empezó. */
    let swap: { egg: EggColor; from: EggColor | null; at: number } | null = null;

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
      const { form, egg, res, progress, aura, fit, ground, evolution, crop, bare } = state.current;
      const e = evolution ? t - evolution.start : Infinity;
      const evolving = e >= 0 && e < EVOLVE_SECONDS;

      // Cambio de bestia: el fondo se funde con el del nuevo elemento y la bestia se encoge y aparece la nueva.
      if (!swap || swap.egg !== egg) swap = { egg, from: swap ? swap.egg : null, at: swap ? t : -Infinity };
      const u = Math.min(1, (t - swap.at) / SWAP);
      const from = u < 1 ? swap.from : null;
      if (bare) ctx.clearRect(0, 0, W, H);
      else {
        if (from) backdrop(from, W, H, t, ground, 1, evolving ? 6 : 1);
        backdrop(egg, W, H, t, ground, from ? ease(u) : 1, evolving ? 6 : 1);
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
      let scale = Math.max(1, Math.floor(room / pc.size));
      let size = pc.size * scale;
      // El suelo de la bestia (y = 86 de diseño) queda a la altura `ground`.
      let oy = Math.round(H * ground - ((86 + MARGIN) / SPAN) * size);
      let ox = Math.round((W - size) / 2);
      if (crop) {
        // La resolución y la escala entera con las que la caja de la forma queda más grande sin salirse.
        const b = boundsOf(form, { progress, aura, egg });
        const bw = b.x1 - b.x0;
        const bh = b.y1 - b.y0;
        let best = { r: 32, s: 1, px: 0 };
        for (let r = res; r >= 32; r -= 8) {
          const s = Math.floor(Math.min((W * 0.96) / (bw * sideOf(r)), (H * 0.96) / (bh * sideOf(r))));
          if (s >= 1 && s * sideOf(r) > best.px) best = { r, s, px: s * sideOf(r) };
        }
        pc = canvasFor(best.r);
        scale = best.s;
        size = pc.size * scale;
        ox = Math.round(W / 2 - (b.x0 + bw / 2) * size);
        oy = Math.round(H / 2 - (b.y0 + bh / 2) * size);
      }
      const unit = size / SPAN;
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

      if (shown === 'egg' && !bare) glowAt(W / 2, sy(60), unit * 43, '255,210,120', 0.12 + progress * 0.3);
      if (shown === 'adulto' && shownAura > 0)
        glowAt(W / 2, sy(58), unit * (31 + shownAura * 5) * (1 + 0.04 * Math.sin(t * 3)), auraStyleOf(egg).glow[shownAura], 0.18 + shownAura * 0.06);
      if (evolving) glowAt(W / 2, sy(55), unit * (30 + 40 * charge), '255,236,200', 0.15 + 0.5 * charge);

      // Sombra en el suelo (no en el encuadre ajustado ni sin fondo: quedaría cortada o fuera de lugar).
      if (!crop && !bare) {
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.ellipse(W / 2, sy(86), unit * 22, unit * 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      /** Dibuja la bestia del elemento `k` encogida a `z` (desde su suelo) y con opacidad `a`. */
      const paint = (k: EggColor, z: number, a: number) => {
        pc.clear();
        FORMS[shown](pc, t, { progress, aura: shownAura, egg: k, poke: t - pokedAt.current });
        const img = pc.finish();
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = a;
        const zs = size * z;
        ctx.drawImage(img, ox + (size - zs) / 2, sy(86) - (sy(86) - oy) * z, zs, zs);
        ctx.globalAlpha = 1;
        return img;
      };
      if (from) {
        const half = u < 0.5;
        // Primera mitad: la anterior se encoge y se apaga; segunda: la nueva crece desde el suelo.
        if (half) paint(from, 1 - ease(u * 2) * 0.6, 1 - ease(u * 2));
        else paint(egg, 0.4 + ease((u - 0.5) * 2) * 0.6, ease((u - 0.5) * 2));
        if (!bare) glowAt(W / 2, sy(60), unit * 40, '255,255,255', 0.15 * Math.sin(u * Math.PI));
      }
      const img = from ? null : paint(egg, 1, 1);
      if (white > 0 && img) {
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
      aria-label={`Tu mascota: ${formName(form, egg)}`}
      onPointerDown={() => (pokedAt.current = performance.now() / 1000)}
      style={{ display: 'block', width: '100%', height: '100%', cursor: 'pointer', touchAction: 'manipulation' }}
    />
  );
}
