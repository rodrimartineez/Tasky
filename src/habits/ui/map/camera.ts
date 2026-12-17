import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject, type WheelEvent } from 'react';

export interface Cam {
  x: number;
  y: number;
  s: number;
}

/** Última cámara de cada mapa (por `key`): al volver a la pestaña, el mapa sigue donde se dejó. */
const saved = new Map<string, Cam>();

/** Olvida la cámara guardada de los mapas cuya clave empieza por `prefix` (p. ej. tras animarla para entrar a un mundo). */
export const forgetCamera = (prefix: string) => [...saved.keys()].forEach((k) => k.startsWith(prefix) && saved.delete(k));

/**
 * Cámara de un mapa: arrastrar, pellizcar, la rueda y los botones. `bounds` limita hasta dónde puede alejarse (lo
 * descubierto); `onTap` recibe un toque sin arrastre en coordenadas del mundo.
 */
export function useCamera(
  canvas: RefObject<HTMLCanvasElement | null>,
  opts: { min: number; max: number; bounds: () => { x0: number; y0: number; x1: number; y1: number }; onTap?: (x: number, y: number) => void },
  key?: string,
) {
  const [mountKey] = useState(key);
  const [savedAtMount] = useState(() => mountKey !== undefined && saved.has(mountKey));
  /** La cámara sigue donde se dejó (mientras la clave no cambie): el mapa no debe recolocarla. */
  const restored = savedAtMount && key === mountKey;
  const cam = useRef<Cam>((mountKey !== undefined && saved.get(mountKey)) || { x: 0, y: 0, s: 1 });
  const keyRef = useRef(key);
  useEffect(
    () => () => {
      if (keyRef.current !== undefined) saved.set(keyRef.current, { ...cam.current });
    },
    [],
  );
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const o = useRef(opts);
  useLayoutEffect(() => {
    o.current = opts;
    keyRef.current = key;
  });

  const clamp = () => {
    const c = cam.current;
    const b = o.current.bounds();
    c.s = Math.min(o.current.max, Math.max(o.current.min, c.s));
    c.x = Math.min(b.x1, Math.max(b.x0, c.x));
    c.y = Math.min(b.y1, Math.max(b.y0, c.y));
  };
  const toWorld = (sx: number, sy: number) => {
    const el = canvas.current!;
    const c = cam.current;
    return [c.x + (sx - el.clientWidth / 2) / c.s, c.y + (sy - el.clientHeight / 2) / c.s] as const;
  };
  const zoomAt = (factor: number, sx: number, sy: number) => {
    const el = canvas.current!;
    const c = cam.current;
    const [wx, wy] = toWorld(sx, sy);
    c.s = Math.min(o.current.max, Math.max(o.current.min, c.s * factor));
    c.x = wx - (sx - el.clientWidth / 2) / c.s;
    c.y = wy - (sy - el.clientHeight / 2) / c.s;
    clamp();
  };

  const handlers = {
    onPointerDown: (e: PointerEvent) => {
      canvas.current!.setPointerCapture(e.pointerId);
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved.current = 0;
    },
    onPointerMove: (e: PointerEvent) => {
      const ps = pointers.current;
      const prev = ps.get(e.pointerId);
      if (!prev) return;
      const rect = canvas.current!.getBoundingClientRect();
      moved.current += Math.abs(e.clientX - prev.x) + Math.abs(e.clientY - prev.y);
      if (ps.size === 2) {
        const [a, b] = [...ps.values()];
        const before = Math.hypot(a.x - b.x, a.y - b.y);
        ps.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const [c, d] = [...ps.values()];
        if (before > 0) zoomAt(Math.hypot(c.x - d.x, c.y - d.y) / before, (c.x + d.x) / 2 - rect.left, (c.y + d.y) / 2 - rect.top);
        return;
      }
      ps.set(e.pointerId, { x: e.clientX, y: e.clientY });
      cam.current.x -= (e.clientX - prev.x) / cam.current.s;
      cam.current.y -= (e.clientY - prev.y) / cam.current.s;
      clamp();
    },
    onPointerUp: (e: PointerEvent) => {
      pointers.current.delete(e.pointerId);
      if (moved.current > 8 || !o.current.onTap) return;
      const rect = canvas.current!.getBoundingClientRect();
      o.current.onTap(...toWorld(e.clientX - rect.left, e.clientY - rect.top));
    },
    onPointerCancel: (e: PointerEvent) => pointers.current.delete(e.pointerId),
    onWheel: (e: WheelEvent) => {
      const rect = canvas.current!.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - rect.left, e.clientY - rect.top);
    },
  };
  const zoomCenter = (f: number) => zoomAt(f, canvas.current!.clientWidth / 2, canvas.current!.clientHeight / 2);
  return { cam, handlers, zoomCenter, clamp, restored };
}
