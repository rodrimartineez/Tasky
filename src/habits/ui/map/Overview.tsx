import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { WorldDef } from '../../core/map';
import { useCamera, type Cam } from './camera';
import { FogField, smooth } from './fog';
import { drawIslandFx, drawInfinityIsle, islandSprite, rimFor } from './overviewArt';
import { drawMotes, makeNoise, rgba, sampleTheme, THEMES, type Mote, type RGB } from './worldArt';

/** Centro de cada mundo en el mapa general, por su orden de apertura: repartidos sin filas ni columnas. */
export const WORLD_SPOTS: readonly (readonly [number, number])[] = [
  [0, 0],
  [1050, -380],
  [1750, 520],
  [800, 1000],
  [-250, 1250],
  [-1050, 450],
];
/** Radio de cada isla (un mundo); entre ellas, el mar (sin bordes: el mar sigue para siempre). */
const ISLAND = 430;
/** Isla del Infinito: flota en el centro del archipiélago, entre los mundos. */
const ISLE: readonly [number, number] = [400, 470];
const ISLE_R = 150;
/** Radio del claro de niebla alrededor de cada mundo abierto. */
const CLEAR = 720;
const PX = 6;
const CHUNK_PX = 48;
const CHUNK = CHUNK_PX * PX;
const SEA_DEEP: RGB = [10, 28, 54];
const SEA_SHALLOW: RGB = [28, 70, 110];

/**
 * Terreno del mapa general, visto desde arriba: una isla por mundo, con su bioma, una playa, espuma y aguas claras
 * alrededor; el resto, mar. La sombra de cada isla cae sobre el agua hacia abajo a la derecha.
 */
class Overworld {
  private chunks = new Map<string, HTMLCanvasElement>();
  private noise = makeNoise(4242);
  private warp = makeNoise(777);
  constructor(private worlds: WorldDef[]) {}

  chunk(cx: number, cy: number): HTMLCanvasElement {
    const key = `${cx},${cy}`;
    const hit = this.chunks.get(key);
    if (hit) return hit;
    const c = document.createElement('canvas');
    c.width = c.height = CHUNK_PX;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(CHUNK_PX, CHUNK_PX);
    for (let y = 0; y < CHUNK_PX; y++)
      for (let x = 0; x < CHUNK_PX; x++) {
        const px = cx * CHUNK_PX + x;
        const py = cy * CHUNK_PX + y;
        const wx = px * PX + (this.warp.fbm(px * 0.02, py * 0.02) - 0.5) * 180;
        const wy = py * PX + (this.warp.fbm(px * 0.02 + 40, py * 0.02 - 40) - 0.5) * 180;
        const [best, coast] = this.coast(wx, wy, px, py);
        const [, shade] = this.coast(wx - 70, wy - 90, px, py);
        const egg = this.worlds[best].egg;
        const rim = rimFor(egg);
        let col: RGB;
        if (coast > 1) {
          const deep = Math.min(1, (coast - 1) * 1.6);
          col = mixRGB(rim.shallow, SEA_SHALLOW, Math.min(1, (coast - 1) * 7));
          col = mixRGB(col, SEA_DEEP, deep + (this.noise.hash(px, py) - 0.5) * 0.08);
          if (coast < 1.035) col = rim.foam;
          else if (shade < 1) col = mixRGB(col, [4, 12, 26], 0.45);
        } else {
          col = sampleTheme(THEMES[egg], this.noise, px * 2.6, py * 2.6);
          if (coast > 0.92) col = mixRGB(col, rim.shore, (coast - 0.92) / 0.08);
          else col = mixRGB(col, rim.edgeShade, Math.max(0, coast - 0.72) * 0.42);
        }
        const i = (y * CHUNK_PX + x) * 4;
        img.data[i] = col[0];
        img.data[i + 1] = col[1];
        img.data[i + 2] = col[2];
        img.data[i + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
    if (this.chunks.size > 300) this.chunks.delete(this.chunks.keys().next().value!);
    this.chunks.set(key, c);
    return c;
  }

  /** Isla más cercana y lo lejos que está de su costa (1 = la orilla). */
  private coast(wx: number, wy: number, px: number, py: number): [number, number] {
    let best = 0;
    let bd = Infinity;
    WORLD_SPOTS.forEach(([sx, sy], i) => {
      const d = Math.hypot(wx - sx, wy - sy);
      if (d < bd) [bd, best] = [d, i];
    });
    return [best, bd / ISLAND + (this.noise.fbm(px * 0.03, py * 0.03) - 0.5) * 0.3];
  }
}
const mixRGB = (a: RGB, b: RGB, t: number): RGB => {
  t = Math.min(1, Math.max(0, t));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
};

interface Scene {
  unlocked: number;
  island: boolean;
  active: number;
  /** Mundo que se está revelando ahora y desde cuándo (ms), o null. */
  reveal: { index: number; at: number } | null;
}

/**
 * Mapa general: los seis mundos repartidos por un archipiélago sin bordes. Los cerrados están bajo una niebla densa
 * e irregular; al abrir uno, la niebla se retira despacio y la cámara viaja hasta él.
 */
export function Overview({
  worlds,
  unlocked,
  island = false,
  active,
  reveal,
  onEnter,
  onIsland,
  camRef: outCamRef,
  zoomOut = false,
  className,
}: {
  worlds: WorldDef[];
  unlocked: number;
  island?: boolean;
  active: number;
  reveal: { index: number; at: number } | null;
  onEnter: (index: number) => void;
  onIsland?: () => void;
  /** Para que la pantalla pueda acercar la cámara al entrar en un mundo. */
  camRef: React.MutableRefObject<React.MutableRefObject<Cam> | null>;
  /** Al volver de un mundo: la cámara guardada llega con el zoom de la entrada, así que se aleja a la vista normal. */
  zoomOut?: boolean;
  className: string;
}) {
  const terrain = useMemo(() => new Overworld(worlds), [worlds]);
  const scene = useRef<Scene>({ unlocked, island, active, reveal });
  useLayoutEffect(() => {
    scene.current = { unlocked, island, active, reveal };
  });
  const canvas = useRef<HTMLCanvasElement>(null);
  const { cam: camRef, handlers, restored } = useCamera(canvas, {
    min: 0.18,
    max: 1.6,
    bounds: () => {
      const open = WORLD_SPOTS.slice(0, Math.min(WORLD_SPOTS.length, scene.current.unlocked + 1));
      const xs = open.map((p) => p[0]);
      const ys = open.map((p) => p[1]);
      return { x0: Math.min(...xs) - 900, x1: Math.max(...xs) + 900, y0: Math.min(...ys) - 900, y1: Math.max(...ys) + 900 };
    },
    onTap: (wx, wy) => {
      if (scene.current.island && Math.hypot(ISLE[0] - wx, ISLE[1] - wy) < ISLE_R * 1.2) return onIsland?.();
      const i = WORLD_SPOTS.findIndex(([x, y], i) => i < scene.current.unlocked && Math.hypot(x - wx, y - wy) < ISLAND * 1.15);
      if (i >= 0) onEnter(i);
    },
  }, `overview:${active}:${unlocked}:${island}`);
  useEffect(() => {
    outCamRef.current = camRef;
  }, [camRef, outCamRef]);
  // Al abrir: la cámara mira el mundo activo, un poco alejada para ver alrededor (al revelar uno, viaja hasta él).
  useEffect(() => {
    // Al volver a la pestaña sin cambios, el mapa se queda donde se dejó.
    if (restored) {
      if (zoomOut) camRef.current.s = Math.min(camRef.current.s, 0.45);
      return;
    }
    const [x, y] = WORLD_SPOTS[active];
    camRef.current = { x, y: y - 60, s: 0.45 };
  }, [camRef, active, restored, zoomOut]);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const ctx = cv.getContext('2d')!;
    const fog = new FogField(28, [240, 243, 248], [196, 204, 218]);
    const motes: Mote[] = [];
    let raf = 0;
    let last = 0;
    const draw = (ms: number) => {
      raf = requestAnimationFrame(draw);
      const t = ms / 1000;
      const dt = Math.min(0.05, last ? t - last : 0.016);
      last = t;
      const s = scene.current;
      const W = cv.clientWidth;
      const H = cv.clientHeight;
      if (cv.width !== W || cv.height !== H) {
        cv.width = W;
        cv.height = H;
      }
      // Revelación: 4 s; la cámara viaja al mundo nuevo y el claro de niebla crece de 0 a su tamaño.
      let grow = 1;
      if (s.reveal) {
        const u = Math.min(1, (ms - s.reveal.at) / 4000);
        grow = u < 0.25 ? 0 : 1 - Math.pow(1 - (u - 0.25) / 0.75, 3);
        const [tx, ty] = WORLD_SPOTS[s.reveal.index];
        camRef.current.x += (tx - camRef.current.x) * 0.04;
        camRef.current.y += (ty - 60 - camRef.current.y) * 0.04;
      }
      const { x: cx, y: cy, s: k } = camRef.current;
      const toScreen = (x: number, y: number) => [(x - cx) * k + W / 2, (y - cy) * k + H / 2] as const;
      const left = cx - W / 2 / k;
      const top = cy - H / 2 / k;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      for (let gy = Math.floor(top / CHUNK); gy * CHUNK < top + H / k; gy++)
        for (let gx = Math.floor(left / CHUNK); gx * CHUNK < left + W / k; gx++) {
          const [sx, sy] = toScreen(gx * CHUNK, gy * CHUNK);
          ctx.drawImage(terrain.chunk(gx, gy), Math.floor(sx), Math.floor(sy), Math.ceil(CHUNK * k) + 1, Math.ceil(CHUNK * k) + 1);
        }
      // Olas en el mar, que se mueven con el tiempo.
      ctx.fillStyle = 'rgba(200,230,255,0.16)';
      for (let i = 0; i < 40; i++) {
        const wx = left + ((i * 397 + t * 14) % (W / k));
        const wy = top + ((i * 271) % (H / k));
        const [sx, sy] = toScreen(wx, wy);
        ctx.fillRect(sx, sy, 10 * k + 4, 2);
      }

      // Dioramas en píxeles de cada isla (bajo la niebla para que las cerradas se revelen al abrirlas).
      const open = s.unlocked;
      const landmarkSize = Math.round(ISLAND * 2.08 * k);
      ctx.imageSmoothingEnabled = false;
      WORLD_SPOTS.forEach(([x, y], i) => {
        const [sx, sy] = toScreen(x, y);
        const spr = islandSprite(worlds[i].egg);
        ctx.drawImage(spr, Math.round(sx - landmarkSize / 2), Math.round(sy - landmarkSize / 2), landmarkSize, landmarkSize);
      });

      // Vida y efectos propios sobre cada isla abierta.
      WORLD_SPOTS.forEach(([x, y], i) => {
        if (i >= open) return;
        const [sx, sy] = toScreen(x, y);
        drawIslandFx(ctx, worlds[i].egg, sx, sy, ISLAND * k, k, t);
      });

      // Niebla del mapa general, anclada al mundo: claros de bordes anchos e irregulares sobre los mundos abiertos y
      // sobre el mar que hay entre ellos (sin franjas de niebla en medio). Con los seis abiertos, los rodea a todos.
      const revealing = s.reveal && s.reveal.index < WORLD_SPOTS.length ? s.reveal.index : -1;
      {
        const step = revealing >= 0 ? Math.round(grow * 16) : 16;
        fog.set(`${open}:${revealing}:${step}`, (wx, wy) => {
          let d = Infinity;
          const grown = (i: number) => (i === revealing ? step / 16 : 1);
          WORLD_SPOTS.forEach(([x, y], i) => {
            if (i >= open) return;
            const r = CLEAR * grown(i);
            if (r > 1) d = Math.min(d, Math.hypot(wx - x, wy - y) / r);
            // Pasillos entre mundos abiertos: el del que se revela se abre a la vez que su claro.
            for (let j = 0; j < i; j++) {
              const g = Math.min(grown(i), grown(j));
              if (g > 0) d = Math.min(d, segDist(wx, wy, WORLD_SPOTS[j], [x, y]) / (CLEAR * g));
            }
          });
          return smooth(0.72, 1.2, d + fog.warp(wx, wy));
        });
        fog.draw(ctx, camRef.current, W, H, t);
      }
      // El siguiente mundo cerrado se adivina: un resplandor de su color que late bajo la niebla.
      if (open < worlds.length && !s.reveal) {
        const [sx, sy] = toScreen(...WORLD_SPOTS[open]);
        const p = 0.5 + 0.5 * Math.sin(t * 1.2);
        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 300 * k);
        g.addColorStop(0, rgba(hex(worlds[open].tint), 0.12 + 0.1 * p));
        g.addColorStop(1, rgba(hex(worlds[open].tint), 0));
        ctx.fillStyle = g;
        ctx.fillRect(sx - 300 * k, sy - 300 * k, 600 * k, 600 * k);
      }
      if (s.island) {
        const [ix, iy] = toScreen(ISLE[0], ISLE[1]);
        drawInfinityIsle(ctx, ix, iy, ISLE_R * k, k, t);
      }
      drawMotes(ctx, motes, 'gust', W, H, dt * 0.4);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [terrain, worlds, camRef]);

  return <canvas ref={canvas} className={className} {...handlers} />;
}

/** Distancia del punto (x, y) al segmento a–b. */
function segDist(x: number, y: number, a: readonly [number, number], b: readonly [number, number]) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - a[0] - dx * u, y - a[1] - dy * u);
}

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
