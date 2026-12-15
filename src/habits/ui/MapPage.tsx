import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import { Link } from 'react-router-dom';
import { Crosshair, Footprints, Minus, Plus, Skull, Split } from 'lucide-react';
import { STAGE_BY_ID } from '../../game/content/stages';
import { EGG_INFO } from '../core/beast';
import { EGG_WORLDS, isBossNode, MAP_NODES, nextLanes, routeChoicesOf, routeOf, WORLD_NODES } from '../core/map';
import { GAME_BUILD } from '../core/release';
import { useHabits } from '../state/store';
import { BeastScene } from './BeastScene';
import { CHUNK, layoutWorld, Terrain, themeOf, type MapNode, type Particle } from './map/worldArt';
import { useBeast } from './useBeast';
import { useMap } from './useMap';
import styles from './MapPage.module.css';

const fmt = (x: number) => x.toLocaleString('es-ES');
const MIN_SCALE = 0.45;
const MAX_SCALE = 2.5;
/** La niebla se pinta a un cuarto de resolución (y se suaviza al ampliarla). */
const FOG_DOWN = 4;

interface Hole {
  x: number;
  y: number;
  r: number;
}

/** Lo que el bucle de dibujo necesita de React (se actualiza en cada render). */
interface Scene {
  layout: MapNode[][];
  route: number[];
  here: number;
  shown: number;
  options: number[];
  holes: Hole[];
  terrain: Terrain;
  particle: Particle;
  fog: [number, number, number];
  glow: string;
}

/** Textura de la niebla: ruido suave que se repite, para que se mueva despacio. */
function fogTexture(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * 128;
    const y = Math.random() * 128;
    const r = 10 + Math.random() * 26;
    for (const [dx, dy] of [[0, 0], [128, 0], [-128, 0], [0, 128], [0, -128]]) {
      const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      g.addColorStop(0, 'rgba(255,255,255,0.045)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    }
  }
  return c;
}

/** Pestaña Mapa: un mundo por huevo y la bruma; los pasos mueven a la bestia y la niebla oculta lo que no conoce. */
export function MapPage() {
  const { choice, beast } = useBeast();
  const map = useMap();
  const data = useHabits((s) => s.data);
  const chooseRoute = useHabits((s) => s.chooseRoute);
  const dev = useHabits((s) => GAME_BUILD.devTools && s.testMode);
  const devMap = useHabits((s) => s.devMap);
  const setDevMap = useHabits((s) => s.setDevMap);
  // Mundo que se está mirando (null = el de la bestia).
  const [picked, setShown] = useState<number | null>(null);
  const shown = Math.min(picked ?? map.world, map.world);

  const world = map.worlds[shown];
  const mist = shown >= EGG_WORLDS;
  const first = shown * WORLD_NODES;
  const current = map.world === shown;
  // La bruma no tiene final: se dibuja hasta un poco más allá de la bestia.
  const count = mist ? Math.max(30, map.node - MAP_NODES + 15) : WORLD_NODES;
  const here = current ? map.node - first : count - 1;
  const layout = useMemo(() => layoutWorld(shown, count), [shown, count]);
  const terrain = useMemo(() => new Terrain(world.egg, shown * 977 + 13), [world.egg, shown]);
  const choices = useMemo(() => routeChoicesOf(data), [data]);
  const route = useMemo(() => routeOf(shown, here, choices), [shown, here, choices]);
  // Caminos que se abren delante de la bestia (si hay más de uno, se elige tocándolo).
  const options = useMemo(() => (current && here < count - 1 ? nextLanes(shown, here, route[here]) : []), [current, here, count, shown, route]);

  const scene = useRef<Scene | null>(null);
  const theme = themeOf(world.egg);
  const holes = useMemo(() => {
    // Huecos en la niebla: lo recorrido, la casilla actual y lo que se ve justo delante.
    const holes: Hole[] = route.map((lane, k) => ({ ...layout[k][lane], r: k === here ? 230 : 150 }));
    for (const lane of options) {
      holes.push({ ...layout[here + 1][lane], r: 120 });
      if (here + 2 < count) for (const next of nextLanes(shown, here + 1, lane)) holes.push({ ...layout[here + 2][next], r: 60 });
    }
    return holes;
  }, [route, layout, here, options, count, shown]);
  useLayoutEffect(() => {
    scene.current = { layout, route, here, shown, options, holes, terrain, particle: theme.particle, fog: theme.fog, glow: theme.glow };
  });

  const canvas = useRef<HTMLCanvasElement>(null);
  const beastBox = useRef<HTMLDivElement>(null);
  const cam = useRef({ x: 0, y: 0, s: 1 });
  const focus = () => {
    const s = scene.current!;
    const p = s.layout[s.here][s.route[s.here]];
    cam.current = { x: p.x, y: p.y - 40, s: 1 };
  };
  useEffect(focus, [shown, here]);

  // Bucle de dibujo: terreno, caminos, casillas, niebla y partículas.
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const ctx = cv.getContext('2d')!;
    const fogCv = document.createElement('canvas');
    const fctx = fogCv.getContext('2d')!;
    const tex = fogTexture();
    const parts: { x: number; y: number; v: number; t: number }[] = [];
    let bolt: { x: number; y: number; at: number } | null = null;
    let raf = 0;
    const draw = (ms: number) => {
      raf = requestAnimationFrame(draw);
      const t = ms / 1000;
      const s = scene.current!;
      const W = cv.clientWidth;
      const H = cv.clientHeight;
      if (cv.width !== W || cv.height !== H) {
        cv.width = W;
        cv.height = H;
        fogCv.width = Math.ceil(W / FOG_DOWN);
        fogCv.height = Math.ceil(H / FOG_DOWN);
      }
      const { x: cx, y: cy, s: k } = cam.current;
      const toScreen = (x: number, y: number) => [(x - cx) * k + W / 2, (y - cy) * k + H / 2] as const;
      const left = cx - W / 2 / k;
      const top = cy - H / 2 / k;

      // Terreno: los trozos que se ven, sin suavizar (píxeles grandes).
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      for (let gy = Math.floor(top / CHUNK); gy * CHUNK < top + H / k; gy++)
        for (let gx = Math.floor(left / CHUNK); gx * CHUNK < left + W / k; gx++) {
          const [sx, sy] = toScreen(gx * CHUNK, gy * CHUNK);
          const size = CHUNK * k;
          ctx.drawImage(s.terrain.chunk(gx, gy), Math.floor(sx), Math.floor(sy), Math.ceil(size) + 1, Math.ceil(size) + 1);
        }

      // Caminos: de cada casilla a las que se llega desde ella (los que no se ven se pierden en la niebla).
      ctx.setTransform(k, 0, 0, k, W / 2 - cx * k, H / 2 - cy * k);
      ctx.fillStyle = 'rgba(240,226,190,0.75)';
      for (let d = 0; d < s.layout.length - 1; d++)
        s.layout[d].forEach((a, lane) => {
          for (const next of nextLanes(s.shown, d, lane)) {
            const b = s.layout[d + 1][next];
            const len = Math.hypot(b.x - a.x, b.y - a.y);
            const bend = ((d + lane) % 2 ? 1 : -1) * 18;
            for (let u = 0.12; u < 0.9; u += 18 / len) {
              const mx = (a.x + b.x) / 2 + ((a.y - b.y) / len) * bend;
              const my = (a.y + b.y) / 2 + ((b.x - a.x) / len) * bend;
              const px = (1 - u) * (1 - u) * a.x + 2 * u * (1 - u) * mx + u * u * b.x;
              const py = (1 - u) * (1 - u) * a.y + 2 * u * (1 - u) * my + u * u * b.y;
              ctx.fillRect(px - 3, py - 3, 6, 6);
            }
          }
        });

      // Casillas.
      const pulse = 0.5 + 0.5 * Math.sin(t * 4);
      s.layout.forEach((row, d) =>
        row.forEach((p, lane) => {
          const i = d + s.shown * WORLD_NODES;
          const boss = isBossNode(i);
          const guardian = boss && d === WORLD_NODES - 1;
          const r = guardian ? 34 : boss ? 26 : 15;
          const onRoute = d <= s.here && s.route[d] === lane;
          const option = d === s.here + 1 && s.options.includes(lane);
          if (d === s.here && onRoute) {
            ctx.fillStyle = s.glow;
            ctx.globalAlpha = 0.25 + 0.2 * pulse;
            ctx.beginPath();
            ctx.arc(p.x, p.y, r + 16, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          }
          ctx.fillStyle = '#120e0c';
          ctx.beginPath();
          ctx.arc(p.x, p.y + 4, r + 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = boss ? (onRoute && d < s.here ? '#8a3a2c' : '#5a1f1a') : onRoute ? '#f2b84b' : '#3a322c';
          ctx.strokeStyle = boss ? '#e0644c' : onRoute ? '#fff1c4' : option ? `rgba(255,255,255,${0.5 + 0.5 * pulse})` : '#7a6852';
          ctx.lineWidth = option && s.options.length > 1 ? 5 : 4;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          if (boss) {
            // Calavera en píxeles.
            const u = r / 6;
            ctx.fillStyle = '#ffe2d6';
            ctx.fillRect(p.x - 3 * u, p.y - 3 * u, 6 * u, 4 * u);
            ctx.fillRect(p.x - 2 * u, p.y + u, 4 * u, 2 * u);
            ctx.fillStyle = '#5a1f1a';
            ctx.fillRect(p.x - 2 * u, p.y - 2 * u, 1.5 * u, 1.5 * u);
            ctx.fillRect(p.x + 0.5 * u, p.y - 2 * u, 1.5 * u, 1.5 * u);
          }
        }),
      );

      // Niebla: casi opaca, con una textura que deriva despacio y huecos suaves donde se ve.
      const fw = fogCv.width;
      const fh = fogCv.height;
      fctx.globalCompositeOperation = 'source-over';
      fctx.clearRect(0, 0, fw, fh);
      fctx.fillStyle = `rgb(${s.fog.join(',')})`;
      fctx.fillRect(0, 0, fw, fh);
      const drift = (t * 3) % 128;
      fctx.fillStyle = fctx.createPattern(tex, 'repeat')!;
      fctx.save();
      fctx.translate(-((cx * k) / FOG_DOWN) % 128 + drift, -((cy * k) / FOG_DOWN) % 128);
      fctx.fillRect(-256, -256, fw + 512, fh + 512);
      fctx.restore();
      fctx.globalCompositeOperation = 'destination-out';
      for (const h of s.holes) {
        const [hx, hy] = toScreen(h.x, h.y);
        const r = (h.r * k) / FOG_DOWN;
        const g = fctx.createRadialGradient(hx / FOG_DOWN, hy / FOG_DOWN, r * 0.35, hx / FOG_DOWN, hy / FOG_DOWN, r);
        g.addColorStop(0, 'rgba(0,0,0,1)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        fctx.fillStyle = g;
        fctx.fillRect(hx / FOG_DOWN - r, hy / FOG_DOWN - r, r * 2, r * 2);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(fogCv, 0, 0, W, H);

      // Partículas del mundo, por encima de todo (en pantalla: nunca se acaban).
      while (parts.length < 70) parts.push({ x: Math.random() * W, y: Math.random() * H, v: 0.5 + Math.random(), t: Math.random() * 10 });
      for (const p of parts) {
        p.t += 0.016;
        switch (s.particle) {
          case 'ember':
            p.y -= p.v * 0.8;
            p.x += Math.sin(p.t * 2) * 0.4;
            ctx.fillStyle = `rgba(255,${120 + 80 * Math.sin(p.t * 5)},40,${0.5 + 0.4 * Math.sin(p.t * 3)})`;
            ctx.fillRect(p.x, p.y, 3, 3);
            break;
          case 'bubble':
            p.y -= p.v * 0.4;
            ctx.strokeStyle = `rgba(180,230,255,${0.35 + 0.25 * Math.sin(p.t * 2)})`;
            ctx.lineWidth = 1;
            ctx.strokeRect(p.x, p.y, 4, 4);
            break;
          case 'spark':
            if (Math.sin(p.t * 7 + p.v * 9) > 0.85) {
              ctx.fillStyle = 'rgba(255,240,120,0.9)';
              ctx.fillRect(p.x, p.y, 2, 6);
              ctx.fillRect(p.x + 2, p.y + 5, 2, 5);
            }
            break;
          case 'snow':
            p.y += p.v * 0.7;
            p.x += Math.sin(p.t) * 0.5;
            ctx.fillStyle = 'rgba(255,255,255,0.8)';
            ctx.fillRect(p.x, p.y, 3, 3);
            break;
          case 'wisp':
            p.x += Math.cos(p.t * 0.7 + p.v * 4) * 0.5;
            p.y += Math.sin(p.t * 0.9 + p.v * 3) * 0.5;
            ctx.fillStyle = `rgba(190,140,255,${0.3 + 0.4 * Math.sin(p.t * 2)})`;
            ctx.fillRect(p.x, p.y, 3, 3);
            break;
          case 'mist':
            p.x += p.v * 0.3;
            ctx.fillStyle = 'rgba(200,198,220,0.12)';
            ctx.fillRect(p.x, p.y, 18, 6);
            break;
        }
        if (p.y < -10) p.y = H + 5;
        if (p.y > H + 10) p.y = -5;
        if (p.x < -20) p.x = W + 5;
        if (p.x > W + 20) p.x = -5;
      }
      // Tormenta: de vez en cuando cae un rayo y se ilumina todo.
      if (s.particle === 'spark') {
        if (!bolt && Math.random() < 0.004) bolt = { x: W * (0.2 + Math.random() * 0.6), y: H * (0.3 + Math.random() * 0.4), at: t };
        if (bolt) {
          const age = t - bolt.at;
          if (age > 0.5) bolt = null;
          else {
            ctx.fillStyle = `rgba(255,250,210,${0.18 * (1 - age * 2)})`;
            ctx.fillRect(0, 0, W, H);
            ctx.strokeStyle = `rgba(255,245,160,${1 - age * 2})`;
            ctx.lineWidth = 3;
            ctx.beginPath();
            let bx = bolt.x;
            ctx.moveTo(bx, 0);
            for (let by = 0; by < bolt.y; by += 24) ctx.lineTo((bx += (Math.sin(by * 13.7 + bolt.at) - 0.5) * 30), by);
            ctx.stroke();
          }
        }
      }

      // La bestia, sobre su casilla.
      const b = beastBox.current;
      if (b) {
        const p = s.layout[s.here][s.route[s.here]];
        const [bx, by] = toScreen(p.x, p.y);
        b.style.transform = `translate(${bx}px, ${by}px) translate(-50%, -88%) scale(${Math.max(0.6, k)})`;
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [choice]);

  // Cámara: arrastrar, pellizcar y la rueda. No puede alejarse de lo descubierto.
  const clamp = () => {
    const c = cam.current;
    const holes = scene.current!.holes;
    const xs = holes.map((h) => h.x);
    const ys = holes.map((h) => h.y);
    c.s = Math.min(MAX_SCALE, Math.max(MIN_SCALE, c.s));
    c.x = Math.min(Math.max(...xs) + 500, Math.max(Math.min(...xs) - 500, c.x));
    c.y = Math.min(Math.max(...ys) + 500, Math.max(Math.min(...ys) - 500, c.y));
  };
  const zoomAt = (factor: number, sx: number, sy: number) => {
    const el = canvas.current!;
    const c = cam.current;
    const wx = c.x + (sx - el.clientWidth / 2) / c.s;
    const wy = c.y + (sy - el.clientHeight / 2) / c.s;
    c.s = Math.min(MAX_SCALE, Math.max(MIN_SCALE, c.s * factor));
    c.x = wx - (sx - el.clientWidth / 2) / c.s;
    c.y = wy - (sy - el.clientHeight / 2) / c.s;
    clamp();
  };
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const onDown = (e: PointerEvent) => {
    canvas.current!.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved.current = 0;
  };
  const onMove = (e: PointerEvent) => {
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
  };
  const onUp = (e: PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (moved.current > 8 || options.length < 2) return;
    // Un toque sin arrastrar: si cae en un camino de delante, se elige.
    const el = canvas.current!;
    const rect = el.getBoundingClientRect();
    const c = cam.current;
    const wx = c.x + (e.clientX - rect.left - el.clientWidth / 2) / c.s;
    const wy = c.y + (e.clientY - rect.top - el.clientHeight / 2) / c.s;
    const hit = options.find((lane) => Math.hypot(layout[here + 1][lane].x - wx, layout[here + 1][lane].y - wy) < 40);
    if (hit !== undefined) chooseRoute(shown, here + 1, hit);
  };
  const onWheel = (e: WheelEvent) => {
    const rect = canvas.current!.getBoundingClientRect();
    zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - rect.left, e.clientY - rect.top);
  };
  const zoomCenter = (f: number) => zoomAt(f, canvas.current!.clientWidth / 2, canvas.current!.clientHeight / 2);

  if (!choice)
    return (
      <div className={styles.empty}>
        <p>Elige tu huevo en la pestaña Bestia para empezar a recorrer el mapa.</p>
        <Link to="/habits/bestia">Ir a Bestia</Link>
      </div>
    );

  const zoneName = STAGE_BY_ID.get(map.stage)?.name ?? '';

  return (
    <div className={styles.page} style={{ ['--tint' as string]: world.tint }}>
      <canvas
        ref={canvas}
        className={styles.canvas}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
        onWheel={onWheel}
      />
      {current && (
        <div ref={beastBox} className={styles.beast}>
          <BeastScene form={beast.stage} egg={choice.egg} aura={beast.aura} progress={beast.stage === 'egg' ? beast.progress : 0} crop bare />
        </div>
      )}

      <header className={styles.status}>
        <nav className={styles.worlds} aria-label="Mundos">
          {map.worlds.map((w, i) =>
            i <= map.world ? (
              <button key={i} type="button" aria-pressed={i === shown} onClick={() => setShown(i)} style={{ ['--tint' as string]: w.tint }}>
                {w.name}
              </button>
            ) : (
              <span key={i}>???</span>
            ),
          )}
        </nav>
        {current ? (
          <>
            <small>
              {zoneName}
              {mist ? ` · casilla ${map.node - MAP_NODES + 1}` : ` · zona ${map.zone + 1} de ${world.stages.length}`}
            </small>
            {map.atBoss ? (
              <p>
                <Skull size={14} /> Un jefe te cierra el paso: <b>gana una partida</b> en Jugar para vencerle. Llevas {fmt(map.toward)} pasos guardados.
              </p>
            ) : (
              <>
                <p>
                  <Footprints size={14} /> {fmt(map.toward)} / {fmt(map.cost)} pasos hasta la siguiente casilla
                </p>
                <span className={styles.bar}>
                  <span style={{ width: `${Math.min(100, (map.toward / map.cost) * 100)}%` }} />
                </span>
              </>
            )}
            {options.length > 1 && (
              <p className={styles.fork}>
                <Split size={14} /> El camino se divide: toca la casilla por la que quieres seguir.
              </p>
            )}
          </>
        ) : (
          <small>Mundo recorrido{world.egg && shown > 0 ? ` · en él encontraste el ${EGG_INFO[world.egg].label.toLowerCase()}` : ''}.</small>
        )}
      </header>

      <div className={styles.tools}>
        {map.eggs.length > 0 && (
          <div className={styles.found} title="Huevos encontrados: podrás criarlos más adelante">
            {map.eggs.map((k) => (
              <span key={k} className={styles.egg}>
                <BeastScene form="egg" egg={k} crop bare />
              </span>
            ))}
          </div>
        )}
        <button type="button" onClick={() => zoomCenter(1.25)} aria-label="Acercar">
          <Plus size={18} />
        </button>
        <button type="button" onClick={() => zoomCenter(0.8)} aria-label="Alejar">
          <Minus size={18} />
        </button>
        <button type="button" onClick={() => (setShown(null), focus())} aria-label="Ir a mi bestia">
          <Crosshair size={18} />
        </button>
      </div>

      {dev && (
        <details className={styles.dev}>
          <summary>Dev</summary>
          <label>
            Pasos de más: {fmt(devMap.steps)}
            <input
              type="range"
              min={0}
              max={3_000_000}
              step={10_000}
              value={devMap.steps}
              onChange={(e) => setDevMap({ ...devMap, steps: +e.target.value })}
            />
          </label>
          <label>
            <input type="checkbox" checked={devMap.bosses} onChange={(e) => setDevMap({ ...devMap, bosses: e.target.checked })} /> Jefes
            vencidos solos
          </label>
        </details>
      )}
    </div>
  );
}
