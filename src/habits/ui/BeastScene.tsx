import { useEffect, useRef } from 'react';
import { auraStyleOf, FORMS, type BeastMood, type EggColor, type FormId, type FormState, type IdleKind } from '../../game/beast/forms';
import { initialTapState, moodDuration, registerBeastTap, type TapState } from '../../game/beast/motion';
import { PixelCanvas } from '../../game/beast/pixel';
import { drawBackdrop } from './beastBackdrop';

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

/**
 * Órdenes que otro bucle de dibujo (el del mapa) le da a la bestia en cada fotograma: `run`, la fase del paso al
 * caminar (0–1, sin ella quieta); `poke`, segundos desde una «caricia» (salta contenta y le salen corazones).
 */
export interface BeastAct {
  run?: number;
  poke?: number;
  mood?: BeastMood;
  pokeCount?: number;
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
  /** Mantiene siempre la resolución pedida (`res`) sin bajarla al encuadrar en cuadros pequeños. */
  fixedRes?: boolean;
  /** Sin fondo, motas ni sombra (sobre otro fondo). */
  bare?: boolean;
  /** Órdenes desde fuera (caminar, celebrar), leídas en cada fotograma. */
  act?: React.RefObject<BeastAct>;
  /** Disparador opcional para probar reacciones desde el laboratorio. */
  triggerMood?: { mood: BeastMood; seq: number } | null;
  /** Disparador opcional para probar las 4 acciones autónomas desde el laboratorio. */
  triggerIdle?: { kind: IdleKind; seq: number } | null;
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
  fixedRes = false,
  bare = false,
  act,
  triggerMood = null,
  triggerIdle = null,
  className,
}: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const state = useRef({ form, egg, res, progress, aura, fit, ground, evolution, crop, fixedRes, bare });
  const pokedAt = useRef(-Infinity);
  const tapStateRef = useRef<TapState>(initialTapState());
  const forcedIdleRef = useRef<{ kind: IdleKind; at: number } | null>(null);
  const actRef = useRef(act);
  useEffect(() => {
    actRef.current = act;
  });
  useEffect(() => {
    state.current = { form, egg, res, progress, aura, fit, ground, evolution, crop, fixedRes, bare };
  }, [form, egg, res, progress, aura, fit, ground, evolution, crop, fixedRes, bare]);
  useEffect(() => {
    tapStateRef.current = initialTapState();
    pokedAt.current = -Infinity;
    forcedIdleRef.current = null;
  }, [egg, form]);
  useEffect(() => {
    if (aura <= 0 && forcedIdleRef.current?.kind === 'a5') {
      forcedIdleRef.current = null;
    }
  }, [aura]);
  useEffect(() => {
    if (!triggerMood) return;
    const now = performance.now() / 1000;
    forcedIdleRef.current = null;
    pokedAt.current = now;
    tapStateRef.current = {
      mood: triggerMood.mood,
      at: now,
      count: triggerMood.mood === 'angry' ? 5 : triggerMood.mood === 'annoyed' ? 4 : 1,
      taps: [],
    };
  }, [triggerMood]);
  useEffect(() => {
    if (!triggerIdle) return;
    pokedAt.current = -Infinity;
    tapStateRef.current = { ...tapStateRef.current, at: -Infinity, kind: 'mood' };
    forcedIdleRef.current = { kind: triggerIdle.kind, at: performance.now() / 1000 };
  }, [triggerIdle]);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const pcs = new Map<number, PixelCanvas>();
    const tint = document.createElement('canvas');
    const tctx = tint.getContext('2d')!;
    let raf = 0;
    let vt = 0;
    let lastT = 0;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const fitSize = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = state.current.fixedRes ? Math.max(2, Math.min(window.devicePixelRatio || 1, 3)) : 1;
      const w = Math.max(1, Math.round(r.width * dpr));
      const h = Math.max(1, Math.round(r.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    const ro = new ResizeObserver(fitSize);
    ro.observe(canvas);
    fitSize();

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
      const { form, egg, res, progress, aura, fit, ground, evolution, crop, fixedRes, bare } = state.current;
      // Reloj propio del fondo: más vivo al evolucionar y muy calmado con movimiento reducido.
      const e = evolution ? t - evolution.start : Infinity;
      const evolving = e >= 0 && e < EVOLVE_SECONDS;
      vt += Math.min(0.1, Math.max(0, t - lastT)) * (calm ? 0.12 : evolving ? 2.5 : 1);
      lastT = t;

      // Cambio de bestia: el fondo se funde con el del nuevo elemento y la bestia se encoge y aparece la nueva.
      if (!swap || swap.egg !== egg) swap = { egg, from: swap ? swap.egg : null, at: swap ? t : -Infinity };
      const u = Math.min(1, (t - swap.at) / SWAP);
      const from = u < 1 ? swap.from : null;
      if (bare) ctx.clearRect(0, 0, W, H);
      else {
        if (from) drawBackdrop(ctx, from, W, H, vt, ground, 1);
        drawBackdrop(ctx, egg, W, H, vt, ground, from ? ease(u) : 1);
      }

      // En cuadros pequeños baja la resolución hasta que la bestia cabe entera (nunca se recorta).
      const room = Math.min(W * 0.92, H * fit);
      const canvasFor = (r: number) => {
        let c = pcs.get(r);
        if (!c) pcs.set(r, (c = new PixelCanvas(r, undefined, MARGIN)));
        return c;
      };
      let pc = canvasFor(res);
      if (!fixedRes) {
        for (let r = res - 16; pc.size > room && r >= 32; r -= 16) pc = canvasFor(r);
      }
      let scale = Math.max(1, Math.floor(room / pc.size));
      let size = pc.size * scale;
      // El suelo de la bestia (y = 86 de diseño) queda a la altura `ground`.
      let oy = Math.round(H * ground - ((86 + MARGIN) / SPAN) * size);
      let ox = Math.round((W - size) / 2);
      if (crop) {
        const b = boundsOf(form, { progress, aura, egg });
        const bw = b.x1 - b.x0;
        const bh = b.y1 - b.y0;
        if (fixedRes) {
          // Resolución fija (p. ej. 128 px): nunca se reduce el lienzo de la bestia; se escala para caber entera en el cuadro.
          pc = canvasFor(res);
          const fitScale = Math.min((W * 0.94) / (bw * pc.size), (H * 0.94) / (bh * pc.size));
          size = Math.round(pc.size * fitScale);
          ox = Math.round(W / 2 - (b.x0 + bw / 2) * size);
          oy = Math.round(H / 2 - (b.y0 + bh / 2) * size);
        } else {
          // La resolución y la escala entera con las que la caja de la forma queda más grande sin salirse.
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
        const ext = actRef.current?.current;
        const own = pokedAt.current === -Infinity ? Infinity : Math.max(0, t - pokedAt.current);
        const useExt = ext?.poke !== undefined && ext.poke < own;
        const poke = useExt ? ext.poke : own;
        const mood = useExt ? (ext.mood ?? 'happy') : tapStateRef.current.mood;
        const pokeCount = useExt ? (ext.pokeCount ?? 1) : tapStateRef.current.count;
        const fi = forcedIdleRef.current;
        if (fi && t - fi.at >= 3.5) forcedIdleRef.current = null;
        const forcedIdle = fi && t - fi.at < 3.5 ? { kind: fi.kind, age: Math.max(0, t - fi.at) } : undefined;
        FORMS[shown](pc, t, { progress, aura: shownAura, egg: k, poke, mood, pokeCount, run: ext?.run, forcedIdle });
        const img = pc.finish();
        ctx.imageSmoothingEnabled = size < pc.size;
        if (ctx.imageSmoothingEnabled) ctx.imageSmoothingQuality = 'high';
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
      onPointerDown={() => {
        const now = performance.now() / 1000;
        const isEgg = state.current.form === 'egg';
        const ext = actRef.current?.current;
        if (ext?.poke !== undefined && ext.poke < moodDuration(ext.mood ?? 'happy', isEgg)) return;
        const hasAura = state.current.form === 'adulto' && state.current.aura > 0;
        const res = registerBeastTap(tapStateRef.current, now, isEgg, { hasAura });
        if (!res.accepted) return;
        tapStateRef.current = res.state;
        if (res.state.kind === 'aura') {
          pokedAt.current = -Infinity;
          forcedIdleRef.current = { kind: 'a5', at: now };
        } else {
          forcedIdleRef.current = null;
          pokedAt.current = now;
        }
      }}
      style={{ display: 'block', width: '100%', height: '100%', cursor: 'pointer', touchAction: 'manipulation' }}
    />
  );
}
