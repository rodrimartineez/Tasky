import { useEffect, useRef } from 'react';
import { AURA_GLOW, FORMS, type FormId } from '../../game/beast/forms';
import { PixelCanvas } from '../../game/beast/pixel';

export const FORM_NAMES: Record<FormId, string> = { egg: 'Huevo', cria: 'Cría', joven: 'Ascuín', adulto: 'Dracoígneo' };

const W = 560;
/** Unidades de diseño libres alrededor de la bestia para que el aura y las llamas no se corten. */
const MARGIN = 12;

interface Props {
  form: FormId;
  /** Píxeles que ocupa la bestia (128 en su pantalla, 48 en la partida). */
  res?: number;
  /** Huevo: lo cerca que está de eclosionar (0–1). */
  progress?: number;
  /** Forma final: nivel de aura (0–4). */
  aura?: number;
  /** Ancho máximo en pantalla (px CSS). */
  maxWidth?: number;
}

/** Escena animada de la mascota: fondo cálido, sombra, resplandor y reacción al tocarla. */
export function BeastScene({ form, res = 128, progress = 0, aura = 0, maxWidth = W }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const state = useRef({ form, res, progress, aura });
  const pokedAt = useRef(-Infinity);
  useEffect(() => {
    state.current = { form, res, progress, aura };
  }, [form, res, progress, aura]);

  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!;
    const pcs = new Map<number, PixelCanvas>();
    const motes = Array.from({ length: 26 }, (_, i) => ({ x: (i * 97) % W, y: (i * 53) % W, s: 0.2 + ((i * 7) % 10) / 25 }));
    let raf = 0;
    const draw = (ms: number) => {
      const t = ms / 1000;
      const { form, res, progress, aura } = state.current;
      const bg = ctx.createRadialGradient(W / 2, W * 0.55, 20, W / 2, W * 0.55, W * 0.75);
      bg.addColorStop(0, '#2b1d14');
      bg.addColorStop(1, '#0b0a09');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, W);
      for (const m of motes) {
        m.y -= m.s;
        if (m.y < 0) m.y = W;
        ctx.fillStyle = `rgba(255,180,120,${0.25 + 0.25 * Math.sin(t * 2 + m.x)})`;
        ctx.fillRect(m.x, m.y, 2, 2);
      }
      let pc = pcs.get(res);
      if (!pc) pcs.set(res, (pc = new PixelCanvas(res, undefined, MARGIN)));
      const scale = Math.floor((W - 20) / pc.size);
      const size = pc.size * scale;
      const ox = (W - size) / 2;
      const oy = W - size - 10;
      // y de diseño → pantalla
      const sy = (y: number) => oy + ((y + MARGIN) / (96 + 2 * MARGIN)) * size;
      const unit = size / (96 + 2 * MARGIN);
      if (form === 'egg') {
        const glow = ctx.createRadialGradient(W / 2, sy(60), 10, W / 2, sy(60), unit * 43);
        glow.addColorStop(0, `rgba(255,210,120,${0.12 + progress * 0.3})`);
        glow.addColorStop(1, 'rgba(255,210,120,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, W, W);
      }
      // resplandor del aura (forma final)
      if (form === 'adulto' && aura > 0) {
        const r = unit * (31 + aura * 5) * (1 + 0.04 * Math.sin(t * 3));
        const glow = ctx.createRadialGradient(W / 2, sy(58), 10, W / 2, sy(58), r);
        glow.addColorStop(0, `rgba(${AURA_GLOW[aura]},${0.18 + aura * 0.06})`);
        glow.addColorStop(1, `rgba(${AURA_GLOW[aura]},0)`);
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, W, W);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(W / 2, sy(86), unit * 21, unit * 4, 0, 0, Math.PI * 2);
      ctx.fill();
      pc.clear();
      FORMS[form](pc, t, { progress, aura, poke: t - pokedAt.current });
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(pc.finish(), ox, oy, size, size);
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <canvas
      ref={ref}
      width={W}
      height={W}
      aria-label={`Tu mascota: ${FORM_NAMES[form]}`}
      onPointerDown={() => (pokedAt.current = performance.now() / 1000)}
      style={{ width: '100%', maxWidth, borderRadius: 16, cursor: 'pointer', touchAction: 'manipulation' }}
    />
  );
}
