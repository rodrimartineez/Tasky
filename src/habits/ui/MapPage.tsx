import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import { Link } from 'react-router-dom';
import { Crosshair, Footprints, Minus, Plus, Skull } from 'lucide-react';
import { STAGE_BY_ID } from '../../game/content/stages';
import { stagePreviewUrl } from '../../game/sprites/preview';
import { EGG_INFO } from '../core/beast';
import { EGG_WORLDS, isBossNode, MAP_NODES, WORLD_NODES, ZONE_NODES } from '../core/map';
import { GAME_BUILD } from '../core/release';
import { useHabits } from '../state/store';
import { BeastScene } from './BeastScene';
import { useBeast } from './useBeast';
import { useMap } from './useMap';
import styles from './MapPage.module.css';

const fmt = (x: number) => x.toLocaleString('es-ES');

/** Lienzo de cada mundo: el camino sube serpenteando desde abajo, una zona tras otra. */
const W = 900;
const STEP = 86;
const PAD = 160;
/** Casillas que se ven por delante de la bestia: el resto está en la niebla. */
const AHEAD = 2;

/** Posición de la casilla `k` de un mundo (siempre la misma: el camino de cada mundo tiene su propia forma). */
function nodeAt(world: number, k: number, height: number) {
  const wave = Math.sin(k * 0.42 + world * 1.7) * (0.55 + 0.45 * Math.sin(k * 0.11 + world * 3.1));
  return { x: W / 2 + wave * (W / 2 - 110), y: height - PAD - k * STEP };
}

const MIN_SCALE = 0.3;
const MAX_SCALE = 2.5;

/** Pestaña Mapa: un mundo por huevo y la bruma; los pasos mueven a la bestia y la niebla oculta lo que no conoce. */
export function MapPage() {
  const { choice, beast } = useBeast();
  const map = useMap();
  const dev = useHabits((s) => GAME_BUILD.devTools && s.testMode);
  const devMap = useHabits((s) => s.devMap);
  const setDevMap = useHabits((s) => s.setDevMap);
  // Mundo que se está mirando (null = el de la bestia).
  const [picked, setShown] = useState<number | null>(null);
  const shown = Math.min(picked ?? map.world, map.world);

  const world = map.worlds[shown];
  const mist = shown >= EGG_WORLDS;
  const first = shown * WORLD_NODES;
  // La bruma no tiene final: se dibuja hasta un poco más allá de la bestia.
  const count = mist ? Math.max(24, map.node - MAP_NODES + 12) : WORLD_NODES;
  const height = PAD * 2 + (count - 1) * STEP;
  const nodes = useMemo(() => Array.from({ length: count }, (_, k) => nodeAt(shown, k, height)), [shown, count, height]);
  const here = map.world === shown ? map.node - first : shown < map.world ? count : -1;
  const seen = (k: number) => k <= here + AHEAD;

  // Vista: desplazamiento y zoom del lienzo dentro de la ventana.
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, s: 1 });
  const clamp = useCallback(
    (v: { x: number; y: number; s: number }) => {
      const el = box.current;
      if (!el) return v;
      const s = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.s));
      const { clientWidth: vw, clientHeight: vh } = el;
      const fitX = (min: number, max: number, at: number) => (min > max ? (min + max) / 2 : Math.min(max, Math.max(min, at)));
      return { s, x: fitX(vw - W * s - 80, 80, v.x), y: fitX(vh - height * s - 80, 80, v.y) };
    },
    [height],
  );
  const focus = useCallback(
    (s = 1) => {
      const el = box.current;
      const target = nodes[Math.max(0, Math.min(count - 1, here))];
      if (el && target) setView(clamp({ s, x: el.clientWidth / 2 - target.x * s, y: el.clientHeight / 2 - target.y * s }));
    },
    [nodes, here, count, clamp],
  );
  useEffect(() => focus(), [focus]);

  const zoomAt = (factor: number, cx: number, cy: number) =>
    setView((v) => {
      const s = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.s * factor));
      return clamp({ s, x: cx - ((cx - v.x) * s) / v.s, y: cy - ((cy - v.y) * s) / v.s });
    });
  const center = () => {
    const el = box.current!;
    return [el.clientWidth / 2, el.clientHeight / 2] as const;
  };

  // Arrastrar con un dedo o el ratón; pellizcar con dos dedos.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const onDown = (e: PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onMove = (e: PointerEvent) => {
    const ps = pointers.current;
    const prev = ps.get(e.pointerId);
    if (!prev) return;
    const rect = box.current!.getBoundingClientRect();
    if (ps.size === 2) {
      const [a, b] = [...ps.values()];
      const before = Math.hypot(a.x - b.x, a.y - b.y);
      ps.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [c, d] = [...ps.values()];
      const after = Math.hypot(c.x - d.x, c.y - d.y);
      if (before > 0) zoomAt(after / before, (c.x + d.x) / 2 - rect.left, (c.y + d.y) / 2 - rect.top);
      return;
    }
    ps.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setView((v) => clamp({ ...v, x: v.x + e.clientX - prev.x, y: v.y + e.clientY - prev.y }));
  };
  const onUp = (e: PointerEvent) => pointers.current.delete(e.pointerId);
  const onWheel = (e: WheelEvent) => {
    const rect = box.current!.getBoundingClientRect();
    zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - rect.left, e.clientY - rect.top);
  };

  if (!choice)
    return (
      <div className={styles.empty}>
        <p>Elige tu huevo en la pestaña Bestia para empezar a recorrer el mapa.</p>
        <Link to="/habits/bestia">Ir a Bestia</Link>
      </div>
    );

  const path = nodes.map((p, k) => `${k ? 'L' : 'M'}${p.x.toFixed(0)},${p.y.toFixed(0)}`).join(' ');
  const zoneName = STAGE_BY_ID.get(map.stage)?.name ?? '';

  return (
    <div className={styles.page} style={{ ['--tint' as string]: world.tint }}>
      <div
        ref={box}
        className={styles.viewport}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={onWheel}
      >
        <div className={styles.world} style={{ width: W, height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}>
          {/* Cada zona, sobre su escenario. En la bruma, solo niebla. */}
          {!mist &&
            world.stages.map((id, z) => (
              <div
                key={z}
                className={styles.zone}
                style={{
                  top: height - PAD - (z + 1) * ZONE_NODES * STEP + STEP / 2,
                  height: ZONE_NODES * STEP,
                  backgroundImage: `url(${stagePreviewUrl(STAGE_BY_ID.get(id)!)})`,
                }}
              />
            ))}
          <svg className={styles.paths} width={W} height={height} viewBox={`0 0 ${W} ${height}`}>
            <path d={path} className={styles.road} />
            {nodes.map((p, k) => {
              const i = first + k;
              const boss = isBossNode(i);
              const guardian = boss && k === WORLD_NODES - 1;
              const r = guardian ? 30 : boss ? 22 : 12;
              const state = k < here ? styles.done : k === here ? styles.current : '';
              return (
                <g key={k} className={`${styles.node} ${boss ? styles.boss : ''} ${state}`} transform={`translate(${p.x} ${p.y})`}>
                  <circle r={r} />
                  {boss && seen(k) && <Skull x={-r * 0.55} y={-r * 0.55} width={r * 1.1} height={r * 1.1} />}
                </g>
              );
            })}
            {/* La niebla: lo tapa todo menos lo recorrido, la casilla actual y las AHEAD siguientes. */}
            <defs>
              <radialGradient id="hole">
                <stop offset="0.45" stopColor="#000" />
                <stop offset="1" stopColor="#fff" stopOpacity="0" />
              </radialGradient>
              <mask id="fog-mask">
                <rect width={W} height={height} fill="#fff" />
                {nodes.map((p, k) => seen(k) && <circle key={k} cx={p.x} cy={p.y} r={k === here ? 230 : 160} fill="url(#hole)" />)}
              </mask>
              <filter id="fog-noise">
                <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="3" seed={shown + 3} />
                <feColorMatrix values="0 0 0 0 0.05  0 0 0 0 0.05  0 0 0 0 0.07  0 0 0 -1.1 1.25" />
              </filter>
            </defs>
            <g mask="url(#fog-mask)">
              <rect width={W} height={height} fill="#07070a" />
              <rect width={W} height={height} filter="url(#fog-noise)" opacity="0.9" />
            </g>
          </svg>
          {here >= 0 && here < count && (
            <div className={styles.beast} style={{ left: nodes[here].x, top: nodes[here].y }}>
              <BeastScene form={beast.stage} egg={choice.egg} aura={beast.aura} progress={beast.stage === 'egg' ? beast.progress : 0} crop bare />
            </div>
          )}
        </div>
      </div>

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
        {shown === map.world ? (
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
          </>
        ) : (
          <small>Mundo recorrido{world.egg && shown > 0 ? ` · en él encontraste el ${EGG_INFO[world.egg].label.toLowerCase()}` : ''}.</small>
        )}
        {!mist && shown === map.world && map.world + 1 < map.worlds.length && (
          <small>Vence al guardián del final para abrir otro mundo y encontrar un huevo nuevo.</small>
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
        <button type="button" onClick={() => zoomAt(1.25, ...center())} aria-label="Acercar">
          <Plus size={18} />
        </button>
        <button type="button" onClick={() => zoomAt(0.8, ...center())} aria-label="Alejar">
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
