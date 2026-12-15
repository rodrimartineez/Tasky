import { useEffect, useRef, useState } from 'react';
import { AURA_GLOW, AURA_LEVELS, FORMS, type FormId } from '../../game/beast/forms';
import { PixelCanvas } from '../../game/beast/pixel';

const NAMES: Record<FormId, string> = { egg: 'Huevo', cria: 'Cría', joven: 'Ascuín', adulto: 'Dracoígneo' };
const W = 560;
/** Unidades de diseño libres alrededor de la bestia para que el aura y las llamas no se corten. */
const MARGIN = 12;

/** Pestaña Bestia (fase 1: laboratorio para revisar formas y animaciones mientras se diseñan). */
export function BeastLab() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [form, setForm] = useState<FormId>('cria');
  const [res, setRes] = useState(128);
  const [progress, setProgress] = useState(0.2);
  const [aura, setAura] = useState(0);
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
      const groundY = sy(86);
      if (form === 'egg') {
        const glow = ctx.createRadialGradient(W / 2, sy(60), 10, W / 2, sy(60), unit * 43);
        glow.addColorStop(0, `rgba(255,210,120,${0.12 + progress * 0.3})`);
        glow.addColorStop(1, 'rgba(255,210,120,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, W, W);
      }
      // resplandor del aura (forma final): más grande e intenso con cada nivel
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
      ctx.ellipse(W / 2, groundY, unit * 21, unit * 4, 0, 0, Math.PI * 2);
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
    <div style={{ display: 'grid', gap: 12, justifyItems: 'center', padding: 16 }}>
      <canvas
        ref={ref}
        onPointerDown={() => (pokedAt.current = performance.now() / 1000)} width={W} height={W} style={{ width: '100%', maxWidth: W, borderRadius: 16, cursor: 'pointer', touchAction: 'manipulation' }} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
        {(Object.keys(FORMS) as FormId[]).map((f) => (
          <button key={f} type="button" onClick={() => setForm(f)} aria-pressed={form === f}>
            {NAMES[f]}
          </button>
        ))}
        {[128, 48].map((r) => (
          <button key={r} type="button" onClick={() => setRes(r)} aria-pressed={res === r}>
            {r} px
          </button>
        ))}
      </div>
      {form === 'adulto' && (
        <label>
          Aura (racha): {AURA_LEVELS[aura]}{' '}
          <input type="range" min={0} max={5} step={1} value={aura} onChange={(e) => setAura(+e.target.value)} />
        </label>
      )}
      {form === 'egg' && (
        <label>
          Cerca de eclosionar{' '}
          <input type="range" min={0} max={1} step={0.05} value={progress} onChange={(e) => setProgress(+e.target.value)} />
        </label>
      )}
    </div>
  );
}
