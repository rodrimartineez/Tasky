import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Footprints, Map as MapIcon, Minus, Play, Plus, Skull, Sparkles } from 'lucide-react';
import { EGG_INFO } from '../core/beast';
import { FINAL_BOSS, ISLAND_STAGE, levelReady, stepsToNext, WORLD_COUNT } from '../core/map';
import { GAME_BUILD } from '../core/release';
import { useEconomy, useHabits } from '../state/store';
import { BeastScene, type BeastAct } from './BeastScene';
import type { Cam } from './map/camera';
import { Overview, WORLD_SPOTS } from './map/Overview';
import { Warp, WARP_COVER } from './map/Warp';
import { WorldMap } from './map/WorldMap';
import { Altar } from './map/Altar';
import { NoBeast } from './map/NoBeast';
import { useBeast } from './useBeast';
import { useBeasts, useMap } from './useMap';
import { usePlay } from './play/usePlay';
import styles from './MapPage.module.css';

const fmt = (x: number) => x.toLocaleString('es-ES');
const SEEN_KEY = 'tasky.map.seen';
const STEPS_KEY = 'tasky.map.steps';

/** Pasos de hoy que este dispositivo ya ha repartido entre los mundos (los que lleguen después están por repartir). */
const readStepsSeen = (today: string, steps: number) => {
  try {
    const v = JSON.parse(localStorage.getItem(STEPS_KEY) ?? 'null') as { day: string; steps: number } | null;
    if (!v) return steps;
    return v.day === today ? Math.min(v.steps, steps) : 0;
  } catch {
    return steps;
  }
};
const saveStepsSeen = (day: string, steps: number) => localStorage.setItem(STEPS_KEY, JSON.stringify({ day, steps }));

/** Lo que este dispositivo ya ha celebrado: mundos abiertos y jefes finales vencidos. */
interface Seen {
  unlocked: number;
  bosses: number[];
}
const readSeen = (): Seen | null => {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) ?? 'null') as Seen | null;
  } catch {
    return null;
  }
};
type View = { kind: 'overview' } | { kind: 'world'; index: number } | { kind: 'altar' };
/** Vista abierta al salir del mapa: al volver a la pestaña se abre la misma (con su cámara donde se dejó). */
let lastView: View | null = null;

/**
 * Pestaña Mapa: el mapa general con los seis mundos (los cerrados, bajo la niebla) y, al entrar en uno, su recorrido
 * de niveles. Los pasos solo avanzan en el mundo activo.
 */
const ISLE_MS = 1100;
const ISLE_SWAP = 520;

export function MapPage() {
  const { choice, beast } = useBeast();
  const map = useMap();
  const shown = useBeasts();
  const setActiveWorld = useHabits((s) => s.setActiveWorld);
  const dev = useHabits((s) => GAME_BUILD.devTools && s.testMode);
  const devMap = useHabits((s) => s.devMap);
  const setDevMap = useHabits((s) => s.setDevMap);
  // Jugar: la partida del siguiente nivel empieza aquí mismo, sobre el mapa.
  const { play, label, element, busy } = usePlay();
  // Con la Isla del Infinito abierta, el mapa se abre en su altar (allí van los pasos).
  const [view, setView] = useState<View>(() => lastView ?? (map.island ? { kind: 'altar' } : { kind: 'overview' }));
  useEffect(() => {
    lastView = view;
  }, [view]);
  const [ascend, setAscend] = useState(false);
  const [veil, setVeil] = useState<string | null>(null);
  /** Tránsito de la Isla del Infinito: sube entre nubes doradas al altar o baja de ellas al archipiélago. */
  const [isle, setIsle] = useState<'up' | 'down' | null>(null);
  /** Transición elemental al entrar en un mundo o salir de él, y la vista que se abre con la pantalla cubierta. */
  const [warp, setWarp] = useState<{ world: number; dir: 'in' | 'out'; to: View } | null>(null);
  /** Al volver de un mundo, el mapa general se aleja: la cámara de la entrada no se conserva. */
  const [returning, setReturning] = useState(false);
  const today = useHabits((s) => s.today);
  const eco = useEconomy();
  const todaySteps = eco.steps.get(today) ?? 0;
  // Pasos nuevos (los del atajo del móvil desde la última vez): van siempre al mundo activo, y se avisa de cuántos.
  const [stepsSeen, setStepsSeen] = useState(() => readStepsSeen(today, todaySteps));
  const pending = Math.max(0, todaySteps - stepsSeen);
  const [toast, setToast] = useState<string | null>(null);
  const [reveal, setReveal] = useState<{ index: number; at: number } | null>(null);
  /** Celebración: jefe final vencido (`final`: abre un mundo). */
  const [victory, setVictory] = useState<{ world: number; final: boolean } | null>(null);
  /** Mundos visibles hasta que empiece la animación de retirada de niebla (evita mostrar el nuevo mundo destapado antes). */
  const [pendingUnlock, setPendingUnlock] = useState<number | null>(() => readSeen()?.unlocked ?? null);
  const overviewCam = useRef<React.MutableRefObject<Cam> | null>(null);
  const beastBox = useRef<HTMLDivElement>(null);
  /** Lo que el mapa del mundo le pide a la bestia: caminar (fase del paso) o celebrar. */
  const beastAct = useRef<BeastAct>({});
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (ms: number, f: () => void) => timers.current.push(window.setTimeout(f, ms));

  // Victorias nuevas desde la última visita: jefe final (en el último mundo abre la Isla del Infinito).
  useEffect(() => {
    if (!choice) return;
    const now: Seen = {
      unlocked: map.unlocked,
      bosses: map.progress.map((p) => (p.depth >= FINAL_BOSS ? 1 : 0)),
    };
    const seen = readSeen();
    if (!seen) {
      localStorage.setItem(SEEN_KEY, JSON.stringify(now));
      return;
    }
    const w = now.bosses.findIndex((b, i) => b > Math.min(1, seen.bosses[i] ?? 0));
    const won = now.unlocked > seen.unlocked ? { world: now.unlocked - 2, final: true } : w >= 0 ? { world: w, final: false } : null;
    if (!won) {
      localStorage.setItem(SEEN_KEY, JSON.stringify(now));
      return;
    }
    // Se guarda como visto al abrir la celebración, y el mundo nuevo sigue bajo la niebla hasta revelarlo.
    const id = window.setTimeout(() => {
      localStorage.setItem(SEEN_KEY, JSON.stringify(now));
      if (won.final) setPendingUnlock(seen.unlocked);
      setVictory(won);
    }, 400);
    return () => clearTimeout(id);
  }, [choice, map.unlocked, map.progress]);

  const index = view.kind === 'world' ? Math.min(view.index, map.unlocked - 1) : null;
  const world = index !== null ? map.worlds[index] : null;
  const progress = index !== null ? map.progress[index] : null;

  // Pasos que llegan del atajo: ya cuentan en el mundo activo (src/habits/core/map.ts); aquí solo se avisa una vez.
  useEffect(() => {
    if (pending <= 0 || !choice) return;
    const id = window.setTimeout(() => {
      setStepsSeen(todaySteps);
      saveStepsSeen(today, todaySteps);
      setToast(`+${fmt(pending)} pasos añadidos a ${map.island ? 'la Isla del Infinito' : map.worlds[map.active].name}`);
      later(3500, () => setToast(null));
    }, 600);
    return () => clearTimeout(id);
  }, [pending, choice, todaySteps, today, map.worlds, map.active, map.island]);

  // Transiciones: al entrar, la cámara se lanza hacia el mundo y un torbellino de partículas de su elemento lo cubre.
  const enter = (i: number) => {
    if (warp !== null) return;
    const camRef = overviewCam.current;
    if (camRef) {
      const [x, y] = WORLD_SPOTS[i];
      const from = { ...camRef.current };
      const start = performance.now();
      const step = () => {
        const u = Math.min(1, (performance.now() - start) / WARP_COVER);
        const e = u * u * (3 - 2 * u);
        camRef.current = { x: from.x + (x - from.x) * e, y: from.y + (y - from.y) * e, s: from.s * (1 + e * 3) };
        if (u < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    setWarp({ world: i, dir: 'in', to: { kind: 'world', index: i } });
  };
  const enterAltar = () => {
    setIsle('up');
    later(ISLE_SWAP, () => setView({ kind: 'altar' }));
    later(ISLE_MS, () => setIsle(null));
  };
  const back = () => {
    if (warp !== null) return;
    if (view.kind === 'altar') {
      setIsle('down');
      later(ISLE_SWAP, () => setView({ kind: 'overview' }));
      later(ISLE_MS, () => setIsle(null));
      return;
    }
    if (index === null) return;
    setWarp({ world: index, dir: 'out', to: { kind: 'overview' } });
  };
  const closeVictory = () => {
    const v = victory!;
    setVictory(null);
    // Jefe del sexto mundo: ascensión a la Isla del Infinito (luz dorada que sube y se abre en el altar).
    if (v.world === WORLD_COUNT - 1) {
      setAscend(true);
      later(1900, () => setView({ kind: 'altar' }));
      later(3400, () => setAscend(false));
      return;
    }
    if (!v.final) return;
    setPendingUnlock(v.world + 1);
    setVeil('#ffffff');
    // El cambio de vista y el inicio de la revelación ocurren en el pico opaco del velo blanco (260 ms),
    // nunca al terminar (500 ms), para que la niebla ya esté puesta antes de retirarse.
    later(260, () => {
      setView({ kind: 'overview' });
      setPendingUnlock(null);
      setReveal({ index: v.world + 1, at: performance.now() + 260 });
    });
    later(500, () => setVeil(null));
    later(5000, () => setReveal(null));
  };

  if (!choice) return <NoBeast />;

  const active = map.worlds[map.active];
  const activeProgress = map.progress[map.active];
  const activeBank = map.island ? map.isle.bank : activeProgress.bank;
  const visibleUnlocked = Math.min(
    map.unlocked,
    victory?.final ? victory.world + 1 : map.unlocked,
    pendingUnlock ?? map.unlocked,
  );
  // Herramientas de prueba: pasos de más en el mundo que se mira (o en el activo, desde el mapa general); en el altar,
  // el 7.º puesto de las ayudas.
  const altar = view.kind === 'altar';
  const target = altar ? WORLD_COUNT : (index ?? map.active);
  const targetProgress = altar ? map.isle : map.progress[target];
  const addSteps = (n: number) => setDevMap({ ...devMap, extra: devMap.extra.map((x, w) => (w === target ? x + n : x)) });
  /** Supera niveles del mundo que se mira hasta llegar al `d` (sin pasos guardados hacia el siguiente). */
  const toDepth = (d: number) =>
    setDevMap({
      ...devMap,
      beaten: devMap.beaten.map((x, w) => (w === target ? x + Math.max(0, d - targetProgress.depth) : x)),
      extra: devMap.extra.map((x, w) => (w === target ? 0 : x)),
    });

  return (
    <div className={styles.page} style={{ ['--tint' as string]: view.kind === 'altar' ? '#ffd76a' : (world ?? active).tint }}>
      {view.kind === 'altar' ? (
        <Altar level={map.isle.depth} form={beast.stage} egg={shown.egg} aura={beast.aura} className={styles.canvas} />
      ) : index === null || !world || !progress ? (
        <>
        <Overview
          worlds={map.worlds}
          unlocked={visibleUnlocked}
          active={map.active}
          reveal={reveal}
          island={map.island}
          onEnter={enter}
          onIsland={enterAltar}
          camRef={overviewCam}
          zoomOut={returning}
          className={styles.canvas}
        />
        <BankChip steps={activeBank} className={styles.bankFloat} />
        </>
      ) : (
        <>
          <WorldMap
            key={index}
            index={index}
            world={world}
            progress={progress}
            ready={levelReady(progress)}
            paused={busy || warp !== null}
            beastBox={beastBox}
            beastAct={beastAct}
            className={styles.canvas}
          />
          <div ref={beastBox} className={styles.beast}>
            <BeastScene form={beast.stage} egg={shown.egg} aura={beast.aura} progress={beast.stage === 'egg' ? beast.progress : 0} act={beastAct} crop bare />
          </div>
        </>
      )}

      <header className={styles.status}>
        {altar ? (
          <>
            <div className={styles.worldTop}>
              <button type="button" className={styles.back} onClick={back} aria-label="Volver al mapa">
                <ArrowLeft size={14} />
              </button>
              <h2 className={styles.title}>Isla del Infinito</h2>
              <span className={styles.activeBadge} title="Tus pasos van aquí">
                <Footprints size={12} />
              </span>
            </div>
            <Bar p={map.isle} isle />
          </>
        ) : index === null || !world || !progress ? (
          <>
            <div className={styles.slim}>
              <span title="Mundos desbloqueados">
                <MapIcon size={13} /> {map.island ? WORLD_COUNT + 1 : map.unlocked}/{map.island ? WORLD_COUNT + 1 : WORLD_COUNT}
              </span>
              <span title="Tus pasos van aquí" style={{ color: map.island ? '#ffd76a' : active.tint }}>
                {map.island ? <Sparkles size={13} /> : <Footprints size={13} />} {map.island ? 'Isla del Infinito' : active.name}
              </span>
            </div>
            {map.island ? <Bar p={map.isle} isle /> : <Bar p={activeProgress} />}
          </>
        ) : (
          <WorldHeader name={world.name} isActive={index === map.active} progress={progress} onBack={back} onActivate={() => setActiveWorld(index)} />
        )}
      </header>

      <button type="button" className={styles.play} disabled={busy} onClick={() => play(altar || map.island ? ISLAND_STAGE : world && (index === map.active || dev) ? world.stage : active.stage)}>
        <Play size={18} /> {label}
      </button>
      {element}

      <div className={styles.tools}>
        <ZoomButtons />
        {(index !== null || altar) && (
          <button type="button" onClick={back} aria-label="Volver al mapa del mundo">
            <MapIcon size={18} />
          </button>
        )}
      </div>

      {ascend && (
        <div className={styles.ascend} aria-hidden="true">
          <i />
          <b>Isla del Infinito</b>
        </div>
      )}
      {isle && (
        <div className={styles.isle} data-dir={isle} aria-hidden="true">
          <i className={styles.isleBloom} />
          <i className={styles.isleBeam} />
          <i className={styles.isleCloud} />
          <i className={`${styles.isleCloud} ${styles.isleCloudB}`} />
          <i className={`${styles.isleCloud} ${styles.isleCloudC}`} />
        </div>
      )}
      {veil && <div className={styles.veil} style={{ background: veil }} />}
      {warp !== null && (
        <Warp
          egg={map.worlds[warp.world].egg}
          tint={map.worlds[warp.world].tint}
          dir={warp.dir}
          onSwap={() => (setView(warp.to), setReturning(warp.dir === 'out'))}
          onDone={() => setWarp(null)}
        />
      )}
      {toast && (
        <div className={styles.toast} role="status">
          <Footprints size={14} /> {toast}
        </div>
      )}

      {victory && (
        <div className={styles.victory} role="dialog" aria-label="Jefe vencido" style={{ ['--tint' as string]: map.worlds[victory.world].tint }}>
          <div className={styles.victoryCard}>
            <Skull size={28} />
            <h2>¡Jefe final vencido!</h2>
            <p>{`${map.worlds[victory.world].boss} cae en ${map.worlds[victory.world].name}.`}</p>
            {victory.world === WORLD_COUNT - 1 && (
              <p>
                Una luz dorada se alza en el centro del mapa: se abre la <b>Isla del Infinito</b>.
              </p>
            )}
            {victory.final && map.worlds[victory.world + 1] && (
              <>
                <span className={styles.victoryEgg}>
                  <BeastScene form="egg" egg={map.worlds[victory.world + 1].egg} crop bare />
                </span>
                <p>
                  Encuentras el <b>{EGG_INFO[map.worlds[victory.world + 1].egg].label.toLowerCase()}</b> y la niebla se retira:
                  se abre <b>{map.worlds[victory.world + 1].name}</b>. Puedes seguir avanzando aquí cuando quieras.
                </p>
              </>
            )}
            <button type="button" className={styles.victoryBtn} onClick={closeVictory}>
              {victory.world === WORLD_COUNT - 1 ? 'Ir a la Isla del Infinito' : victory.final ? 'Ver el nuevo mundo' : 'Seguir'}
            </button>
          </div>
        </div>
      )}

      {dev && (
        <details className={styles.dev}>
          <summary>Dev · mapa</summary>
          <label>
            Mundos abiertos
            <select value={Math.max(devMap.unlocked, 1)} onChange={(e) => setDevMap({ ...devMap, unlocked: +e.target.value })}>
              {map.worlds.map((w, i) => (
                <option key={w.egg} value={i + 1}>
                  {i + 1} · hasta {w.name}
                </option>
              ))}
            </select>
          </label>
          <span>
            Pasos en <b>{altar ? 'el altar' : map.worlds[target].name}</b> (+{fmt(devMap.extra[target] ?? 0)}):
          </span>
          <div className={styles.devRow}>
            {[1_000, 10_000, 100_000].map((n) => (
              <button key={n} type="button" onClick={() => addSteps(n)}>
                +{fmt(n)}
              </button>
            ))}
          </div>
          <div className={styles.devRow}>
            <button type="button" onClick={() => addSteps(stepsToNext(targetProgress))}>
              Llenar pasos
            </button>
            <button type="button" onClick={() => toDepth(targetProgress.depth + 1)}>
              Superar nivel
            </button>
            {!altar && (
              <button type="button" onClick={() => toDepth(FINAL_BOSS)}>
                Llegar al jefe final
              </button>
            )}
            {altar && (
              <button type="button" onClick={() => toDepth(targetProgress.depth + 7)}>
                +7 niveles
              </button>
            )}
            <button type="button" onClick={() => setDevMap({ ...devMap, extra: devMap.extra.map(() => 0), beaten: devMap.beaten.map(() => 0) })}>
              Empezar de cero
            </button>
          </div>
          <label>
            Mundo activo
            <select value={map.active} onChange={(e) => setActiveWorld(+e.target.value)}>
              {map.worlds.slice(0, map.unlocked).map((w, i) => (
                <option key={w.egg} value={i}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
          <div className={styles.devRow}>
            {map.worlds.map((w, i) => (
              <button key={w.egg} type="button" disabled={i >= map.unlocked} onClick={() => enter(i)} title={`Entrar en ${w.name}`}>
                {i + 1}
              </button>
            ))}
          </div>
          <div className={styles.devRow}>
            <button
              type="button"
              disabled={map.unlocked < 2}
              onClick={() => (setView({ kind: 'overview' }), setReveal({ index: map.unlocked - 1, at: performance.now() + 300 }), later(5000, () => setReveal(null)))}
            >
              Repetir niebla
            </button>
            <button type="button" disabled={map.unlocked >= WORLD_COUNT} onClick={() => setVictory({ world: map.unlocked - 1, final: true })}>
              Ver victoria final
            </button>
            <button type="button" onClick={() => setVictory({ world: WORLD_COUNT - 1, final: false })}>
              Ver victoria del sexto
            </button>
          </div>
          <label>
            Mundo
            <select value="" onChange={(e) => e.target.value && play(e.target.value)}>
              <option value="">Explorar…</option>
              {map.worlds.map((w) => (
                <option key={w.stage} value={w.stage}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
        </details>
      )}
    </div>
  );
}

/** Barra fina de pasos hacia el siguiente nivel, con los pasos que llevas y los que te faltan. */
function Bar({ p, isle = false }: { p: { depth: number; toward: number; cost: number }; isle?: boolean }) {
  const ready = p.toward >= p.cost;
  if (!isle && p.depth >= FINAL_BOSS)
    return (
      <div className={styles.progress}>
        <span className={styles.steps}>Mundo completado: elige otro mundo activo para tus pasos</span>
      </div>
    );
  return (
    <div className={styles.progress}>
      <span className={`${styles.bar} ${ready ? styles.ready : ''}`}>
        <span style={{ width: `${Math.min(100, (p.toward / p.cost) * 100)}%` }} />
      </span>
      <span className={styles.steps}>
        {ready ? (
          `Nivel ${p.depth + 1} listo para jugar`
        ) : (
          <>
            <b>{fmt(p.toward)}</b> / {fmt(p.cost)} pasos · faltan <b>{fmt(p.cost - p.toward)}</b> para el nivel {p.depth + 1}
          </>
        )}
      </span>
    </div>
  );
}

/** Banco de pasos del mundo activo: lo guardado, que pasa solo al nivel siguiente al superar el actual. */
function BankChip({ steps, className = '' }: { steps: number; className?: string }) {
  return (
    <span className={`${styles.bank} ${className}`} aria-label={`Banco de pasos: ${fmt(steps)}`}>
      +{fmt(steps)} <Footprints size={14} />
    </span>
  );
}

function WorldHeader(props: {
  name: string;
  isActive: boolean;
  progress: { depth: number; toward: number; cost: number; bank: number };
  onBack: () => void;
  onActivate: () => void;
}) {
  return (
    <>
      <div className={styles.worldTop}>
        <button type="button" className={styles.back} onClick={props.onBack} aria-label="Volver al mapa del mundo">
          <ArrowLeft size={14} />
        </button>
        <h2 className={styles.title}>{props.name}</h2>
        {props.isActive ? (
          <BankChip steps={props.progress.bank} />
        ) : (
          <button type="button" className={styles.activate} onClick={props.onActivate} title="Llevar mis pasos aquí">
            <Footprints size={12} /> Llevar pasos
          </button>
        )}
      </div>
      {props.isActive && <Bar p={props.progress} />}
    </>
  );
}

/** Zoom con los botones: se simula la rueda en el centro del lienzo (la cámara de cada mapa la recoge). */
function ZoomButtons() {
  const wheel = (dy: number) => {
    const cv = document.querySelector<HTMLCanvasElement>(`.${styles.canvas}`);
    if (!cv) return;
    const r = cv.getBoundingClientRect();
    cv.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true }));
  };
  return (
    <>
      <button type="button" onClick={() => wheel(-1)} aria-label="Acercar">
        <Plus size={18} />
      </button>
      <button type="button" onClick={() => wheel(1)} aria-label="Alejar">
        <Minus size={18} />
      </button>
    </>
  );
}
