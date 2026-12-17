import { lazy, Suspense, useEffect, useState } from 'react';
import { buildRunConfig } from '../../../game/content/run';
import { beastSpriteId } from '../../../game/beast/runSprite';
import type { RunConfig, RunResult, World } from '../../../game/sim/types';
import { ConfirmDialog } from '../../../ui/components/ConfirmDialog';
import { toast } from '../../../ui/components/Toaster';
import { EconomyError, ENERGY_MAX, ISLAND_STAGE } from '../../core/economy';
import { FINAL_BOSS } from '../../core/map';
import type { RunSnapshot } from '../../core/ports';
import { loadRunSnapshot, saveRunSnapshot, useEconomy, useHabits } from '../../state/store';
import type { EggKind } from '../../core/beast';
import { useBeast } from '../useBeast';
import { useBeasts, useMap } from '../useMap';
import styles from '../UpgradesPage.module.css';

/** El motor del juego (PixiJS) se descarga al pulsar «Jugar», no al abrir Hábitos. */
const GameScreen = lazy(() => import('./GameScreen'));

interface Session {
  level: number;
  /** Número de intento (0 en el modo de pruebas). */
  attempt: number;
  config: RunConfig;
  resume: World | null;
  /** Partida del modo de pruebas: no se registra. */
  test: boolean;
  /** Elemento del mundo que se juega (la Isla del Infinito, ninguno). */
  egg: EggKind | null;
}

const fmt = (n: number) => n.toLocaleString('es-ES');

/**
 * Jugar desde el mapa: empieza (o continúa) la partida del siguiente nivel del mundo con la bestia. Devuelve la acción
 * del botón, su texto y lo que hay que pintar (la partida a pantalla completa y el aviso de cerrar una partida perdida).
 */
export function usePlay() {
  const eco = useEconomy();
  const testMode = useHabits((s) => s.testMode);
  const startRun = useHabits((s) => s.startRun);
  const finishRun = useHabits((s) => s.finishRun);
  const { beast, choice } = useBeast();
  const map = useMap();
  const shown = useBeasts();
  const hatched = choice !== null && beast.stage !== 'egg';
  const [session, setSession] = useState<Session | null>(null);
  const [closing, setClosing] = useState(false);
  // Copia guardada y de qué modo es: al cambiar de modo, la del otro no se usa mientras se lee la nueva.
  const [loaded, setLoaded] = useState<{ test: boolean; snapshot: RunSnapshot | null } | null>(null);
  const snapshot = loaded && loaded.test === testMode ? loaded.snapshot : undefined;
  const open = testMode ? null : eco.openRun;
  useEffect(() => {
    if (session) return;
    let alive = true;
    loadRunSnapshot(testMode)
      .then((s) => alive && setLoaded({ test: testMode, snapshot: s }))
      .catch(() => alive && setLoaded({ test: testMode, snapshot: null }));
    return () => {
      alive = false;
    };
  }, [session, open?.attempt, testMode]);
  const resumable = open && snapshot && !snapshot.test && snapshot.attempt === open.attempt ? snapshot : null;

  const begin = (stage: string) => {
    const island = stage === ISLAND_STAGE;
    const index = Math.max(0, map.worlds.findIndex((w) => w.stage === stage));
    const here = island ? map.isle : map.progress[testMode ? index : map.active];
    if (!testMode) {
      if (!hatched) return toast(choice === null ? 'Elige tu huevo en la pestaña Bestia.' : 'Tu huevo aún no se ha abierto.', 'error');
      if (!island && here.depth >= FINAL_BOSS) return toast('Ya has completado este mundo: elige otro en el mapa.', 'error');
      if (here.toward < here.cost) return toast(`Te faltan ${fmt(here.cost - here.toward)} pasos para llegar al siguiente nivel.`, 'error');
    }
    try {
      const started = startRun(here.depth + 1, testMode ? stage : undefined, island);
      if (started.level <= 0) return;
      const egg = shown.egg;
      const sprite = egg ? beastSpriteId(beast.stage === 'egg' ? 'cria' : beast.stage, egg) : null;
      const config = buildRunConfig(started.level, started.stage, eco.upgrades, {
        boost: started.comeback ?? undefined,
        beast: egg ?? undefined,
        island: island ? started.level : undefined,
        form: beast.stage,
        world: Math.max(0, map.worlds.findIndex((w) => w.stage === started.stage)),
        variety: true,
        // Las de prueba no se registran: cada una con una semilla distinta.
        seed: started.test ? Math.floor(Math.random() * 1e9) : started.attempt,
      });
      setSession({ level: started.level, attempt: started.attempt, config: sprite ? { ...config, sprite } : config, resume: null, test: started.test, egg: island ? null : map.worlds[Math.max(0, map.worlds.findIndex((w) => w.stage === started.stage))]?.egg ?? null });
    } catch (e) {
      if (e instanceof EconomyError) toast(e.message, 'error');
      else throw e;
    }
  };

  /** Botón Jugar: continúa la partida abierta (o pide cerrarla si no hay copia aquí) o empieza la del nivel siguiente. */
  const play = (stage: string) => {
    if (session) return;
    if (!open) return begin(stage);
    if (!resumable) return setClosing(true);
    const world = resumable.world as World;
    setSession({ level: open.level, attempt: open.attempt, config: world.config, resume: world, test: false, egg: open.stage === ISLAND_STAGE ? null : map.worlds.find((w) => w.stage === open.stage)?.egg ?? null });
  };

  const finish = (attempt: number, result: RunResult, test: boolean) => {
    if (!test) finishRun(attempt, { time: result.time, kills: result.kills, won: result.won, xpLevel: result.level, dna: result.dna });
    void saveRunSnapshot(null, test);
  };

  const label = session ? 'Cargando…' : open ? (resumable ? 'Continuar' : 'Cerrar partida') : testMode ? 'Jugar' : `Jugar · energía ${eco.energy}/${ENERGY_MAX}`;

  const element = (
    <>
      <ConfirmDialog
        open={closing}
        title="Cerrar la partida"
        description="Esta partida se empezó en otro dispositivo o no llegó a guardarse aquí: se cerrará sin superar el nivel y el intento contará como gastado."
        confirmLabel="Cerrar partida"
        onConfirm={() => {
          if (open) finishRun(open.attempt, { time: 0, kills: 0, won: false, xpLevel: 0 });
          setClosing(false);
        }}
        onClose={() => setClosing(false)}
      />
      {session && (
        <Suspense fallback={<div className={styles.gameLoading} aria-hidden="true" />}>
          <GameScreen
            level={session.level}
            attempt={session.attempt}
            config={session.config}
            resume={session.resume}
            test={session.test}
            egg={session.egg}
            onFinish={(result) => finish(session.attempt, result, session.test)}
            onExit={() => setSession(null)}
          />
        </Suspense>
      )}
    </>
  );

  return { play, label, element, busy: !!session };
}
