import { useEffect, useRef } from 'react';
import type { EggKind } from '../../core/beast';
import { createWipe, fitCanvas } from '../map/elementWipe';

/** Lo que dura la apertura de la partida (ms). */
const REVEAL_MS = 1000;

/**
 * Entrada a la partida con el elemento del mundo: la pantalla está oscura y, cuando el motor ya ha dibujado (`go`), se
 * quema, se inunda, se resquebraja o se enreda dejando ver el nivel. Con «reducir movimiento» no se pinta nada.
 */
export function LevelReveal({ egg, go }: { egg: EggKind; go: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const done = useRef(false);
  useEffect(() => {
    const cv = canvas.current;
    if (!cv || done.current) return;
    const ctx = cv.getContext('2d')!;
    const { W, H } = fitCanvas(cv, ctx);
    const wipe = createWipe(egg, W, H);
    if (!go) {
      wipe(ctx, 0, 'reveal', '#060504');
      return;
    }
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / REVEAL_MS);
      wipe(ctx, k, 'reveal', '#060504', (now - start) / 1000);
      if (k < 1) raf = requestAnimationFrame(step);
      else done.current = true;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [egg, go]);
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  return <canvas ref={canvas} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />;
}
