import { useMemo } from 'react';
import { create } from 'zustand';
import { now } from '../../core/clock';
import { newId } from '../../core/ids';
import type { LocalDate } from '../../core/model';
import type { RunMods } from '../../game/sim/types';
import { emptyHabitsData, HabitsDataError, parseHabitsData } from '../core/data';
import { demoHabitsData } from '../core/demo';
import {
  archiveHabit,
  reorderHabits,
  createHabit,
  deleteHabit,
  ensureProfile,
  evaluateRewards,
  logHabit,
  updateHabit,
  setReminders,
  type HabitInput,
  type HabitPatch,
} from '../core/habits';
import { beastChoiceOf, setBeast, type EggKind } from '../core/beast';
import { chooseRoute, mapOf, type MapCheat } from '../core/map';
import { comebackFor, type Comeback } from '../core/comeback';
import { GAME_BUILD, releaseFor } from '../core/release';
import {
  buyUpgrade,
  EconomyError,
  economyOf,
  finishRun,
  setLoadout,
  startRun,
  unlock,
  type Economy,
  type RunOutcome,
} from '../core/economy';
import type { HabitsData } from '../core/model';
import { dateInZone, deviceTimeZone } from '../core/periods';
import type { HabitsStorage, RunSnapshot } from '../core/ports';
import { countHabitsRecords, mergeHabitsRemote, type HabitsRecords } from '../core/sync';
import { UPGRADE_BY_ID } from '../../game/content/upgrades';

type Status = 'loading' | 'ready' | 'error';

interface HabitsState {
  status: Status;
  loadError: string | null;
  saveError: string | null;
  data: HabitsData;
  /** Día actual en la zona horaria del perfil (cambia a las 00:00). */
  today: LocalDate;
  /** Modo de pruebas del juego en este dispositivo (solo con GAME_BUILD.devTools; release.ts). */
  testMode: boolean;
  /** Mejoras compradas en el modo de pruebas (con cristales infinitos). Solo en este dispositivo; se borran al salir. */
  testUpgrades: Record<string, number>;
  /** Modo desarrollador: hábitos de demostración en memoria en lugar de los reales (nunca se guardan ni sincronizan). */
  demo: boolean;
  /** Modo desarrollador: crecimiento simulado de la bestia (null = el real). Lo ven todas las pantallas. */
  devGrowth: number | null;
  /** Modo desarrollador: pasos de más y jefes vencidos solos en el mapa. */
  devMap: MapCheat;

  load(storage: HabitsStorage): Promise<void>;
  /** Comprueba si ha cambiado el día y cierra los periodos pendientes. */
  tick(): void;
  applyRemote(records: HabitsRecords): void;
  clearLocalData(): void;
  /**
   * Herramienta de desarrollo: activa o desactiva el modo de pruebas en este dispositivo. No toca los datos reales:
   * al desactivarlo, las mejoras y los cristales de prueba vuelven a 0.
   */
  setTestMode(on: boolean): void;
  /** Modo desarrollador: muestra hábitos de demostración con historial (los reales se guardan aparte, intactos). */
  setDemo(on: boolean): void;
  setDevGrowth(growth: number | null): void;
  setDevMap(cheat: MapCheat): void;
  /** Elige por qué camino seguirá la bestia en la casilla `node` de un mundo. */
  chooseRoute(world: number, node: number, lane: number): void;
  createHabit(input: HabitInput): string;
  updateHabit(id: string, patch: HabitPatch): void;
  archiveHabit(id: string, archived: boolean): void;
  /** Orden manual de un grupo de hábitos (ids en el orden deseado). */
  reorderHabits(orderedIds: string[]): void;
  deleteHabit(id: string): void;
  /** Horas ("HH:MM") a las que se avisa si el hábito no se ha cumplido. */
  setReminders(id: string, times: string[]): void;
  log(id: string, direction: 1 | -1): void;

  // Juego (lanzan EconomyError con un mensaje para el usuario si no se puede).
  buyUpgrade(id: string): void;
  unlock(key: string): void;
  /** Elige el huevo de la bestia (la primera vez) o cambia su nombre o su reto. */
  setBeast(patch: { egg?: EggKind; name?: string; share?: number }): void;
  setLoadout(character: string, stage: string): void;
  /**
   * Gasta un intento y devuelve el número de intento, el nivel (0 si no se pudo) y la ayuda de vuelta.
   * En el modo de pruebas no gasta nada ni se registra, y se juega el nivel elegido (`testLevel`).
   * El escenario es el de la zona del mapa donde está la bestia (`stage`).
   */
  startRun(mods: RunMods, testLevel?: number, arcana?: string[]): { attempt: number; level: number; comeback: Comeback | null; test: boolean; stage: string };
  /** Registra el resultado de una partida real (las de prueba no se registran). */
  finishRun(attempt: number, outcome: RunOutcome): void;
}

/**
 * El modo elegido se recuerda en este dispositivo (no es un dato de Hábitos: no se sincroniza ni entra en el ledger).
 * Mientras no se elija, el juego en desarrollo empieza en modo de pruebas.
 */
const TEST_MODE_KEY = 'tasky-game-test-mode';
const TEST_UPGRADES_KEY = 'tasky-game-test-upgrades';

function readTestUpgrades(): Record<string, number> {
  try {
    const parsed = JSON.parse(localStorage.getItem(TEST_UPGRADES_KEY) ?? '{}') as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function saveTestUpgrades(levels: Record<string, number>) {
  try {
    if (Object.keys(levels).length === 0) localStorage.removeItem(TEST_UPGRADES_KEY);
    else localStorage.setItem(TEST_UPGRADES_KEY, JSON.stringify(levels));
  } catch {
    // Sin almacenamiento las mejoras de prueba duran hasta recargar.
  }
}

function readTestMode(): boolean {
  if (!GAME_BUILD.devTools) return false;
  try {
    return localStorage.getItem(TEST_MODE_KEY) !== 'off';
  } catch {
    return true;
  }
}

const zoneOf = (data: HabitsData) => data.profile?.timeZone ?? deviceTimeZone();
const todayIn = (data: HabitsData) => dateInZone(new Date(), zoneOf(data));

let storage: HabitsStorage | null = null;
let saving: Promise<void> | null = null;
let queued: HabitsData | null = null;
/** Datos reales apartados mientras se ven los de demostración. */
let realData: HabitsData | null = null;

/** Guardado inmediato y serializado, como en Proyectos (state/store.ts). */
function persist(data: HabitsData) {
  if (useHabits.getState().demo) return;
  queued = data;
  if (saving || !storage) return;
  const target = storage;
  saving = (async () => {
    try {
      while (queued) {
        const next = queued;
        queued = null;
        await target.save(next);
      }
      useHabits.setState({ saveError: null });
    } catch (e) {
      console.error(e);
      useHabits.setState({ saveError: 'No se pudieron guardar los últimos cambios de hábitos.' });
    } finally {
      saving = null;
    }
  })();
}

export const useHabits = create<HabitsState>()((set, get) => {
  /**
   * Aplica un cambio puro de habits/core y después cierra los periodos pendientes:
   * las recompensas se conceden en cuanto se detectan, con independencia de qué provocó el cambio.
   */
  const commit = (change: (data: HabitsData) => HabitsData) => {
    if (get().status !== 'ready') return;
    const changed = change(get().data);
    const today = todayIn(changed);
    const data = evaluateRewards(changed, today, now());
    if (today !== get().today) set({ today });
    if (data === get().data) return;
    set({ data });
    persist(data);
  };

  return {
    status: 'loading',
    loadError: null,
    saveError: null,
    data: emptyHabitsData(),
    today: todayIn(emptyHabitsData()),
    testMode: readTestMode(),
    testUpgrades: readTestMode() ? readTestUpgrades() : {},
    demo: false,
    devGrowth: null,
    setDevGrowth: (devGrowth) => set({ devGrowth }),
    devMap: { steps: 0, bosses: false },
    setDevMap: (devMap) => set({ devMap }),
    chooseRoute: (world, node, lane) => commit((d) => chooseRoute(d, world, node, lane, now())),

    async load(s) {
      storage = s;
      try {
        const loaded = parseHabitsData(await s.load(), now());
        set({ status: 'ready', data: loaded });
        commit((d) => ensureProfile(d, deviceTimeZone(), todayIn(d)));
      } catch (e) {
        console.error(e);
        // Sin estado 'ready' no se guarda nada: el archivo existente nunca se sobrescribe.
        set({ status: 'error', loadError: e instanceof HabitsDataError ? e.message : 'No se pudieron leer los datos de hábitos.' });
      }
    },

    tick: () => commit((d) => d),

    applyRemote(records) {
      // Con la demostración a la vista, lo que llega del servidor va a los datos reales apartados.
      if (get().demo) {
        if (realData && countHabitsRecords(records) > 0) realData = mergeHabitsRemote(realData, records);
        return;
      }
      if (countHabitsRecords(records) > 0) commit((d) => mergeHabitsRemote(d, records));
    },

    setTestMode(on) {
      if (!GAME_BUILD.devTools) return;
      try {
        localStorage.setItem(TEST_MODE_KEY, on ? 'on' : 'off');
      } catch {
        // Sin almacenamiento el cambio dura hasta recargar.
      }
      // Las mejoras de prueba empiezan y terminan en 0.
      saveTestUpgrades({});
      set({ testMode: on, testUpgrades: {} });
    },

    setDemo(on) {
      if (!GAME_BUILD.devTools || get().status !== 'ready' || on === get().demo) return;
      if (on) {
        realData = get().data;
        set({ demo: true, data: demoHabitsData(get().today) });
      } else {
        set({ demo: false, data: realData ?? get().data });
        realData = null;
      }
    },

    clearLocalData() {
      if (get().status !== 'ready' || get().demo) return;
      const data = ensureProfile(emptyHabitsData(), deviceTimeZone(), todayIn(emptyHabitsData()));
      set({ data });
      persist(data);
    },

    createHabit(input) {
      const id = newId();
      commit((d) => createHabit(d, input, id, now(), todayIn(d)));
      return id;
    },
    updateHabit: (id, patch) => commit((d) => updateHabit(d, id, patch, now(), todayIn(d))),
    archiveHabit: (id, archived) => commit((d) => archiveHabit(d, id, archived, now())),
    reorderHabits: (orderedIds) => commit((d) => reorderHabits(d, orderedIds, now())),
    deleteHabit: (id) => commit((d) => deleteHabit(d, id, now())),
    setReminders: (id, times) => commit((d) => setReminders(d, id, times, now())),
    log: (id, direction) => commit((d) => logHabit(d, id, direction, newId(), now(), todayIn(d))),

    buyUpgrade: (id) => {
      if (get().testMode) {
        // Modo de pruebas: ADN infinito y nada se guarda en los datos reales.
        const def = UPGRADE_BY_ID.get(id);
        if (!def) throw new EconomyError('Mejora desconocida.');
        if ((get().testUpgrades[id] ?? 0) >= (def.maxLevel ?? Infinity)) throw new EconomyError('Esta mejora ya está al máximo.');
        const testUpgrades = { ...get().testUpgrades, [id]: (get().testUpgrades[id] ?? 0) + 1 };
        saveTestUpgrades(testUpgrades);
        set({ testUpgrades });
        return;
      }
      commit((d) => buyUpgrade(d, id, todayIn(d), now(), releaseFor(false)));
    },
    setBeast: (patch) => commit((d) => setBeast(d, patch, now())),
    unlock: (key) => commit((d) => unlock(d, key, todayIn(d), now(), releaseFor(get().testMode))),
    setLoadout: (character, stage) => commit((d) => setLoadout(d, character, stage, now())),
    startRun(mods, testLevel = 1, arcana = []) {
      const release = releaseFor(get().testMode);
      // Se juega en la zona del mapa donde está la bestia.
      const pick = (d: HabitsData) =>
        mapOf(economyOf(d, todayIn(d), release), d, beastChoiceOf(d, release), release.testMode ? get().devMap : null).stage;
      if (release.testMode) return { attempt: 0, level: Math.max(1, Math.floor(testLevel)), comeback: null, test: true, stage: pick(get().data) };
      let level = 0;
      let attempt = 0;
      let stage = 'withered_woods';
      let comeback: Comeback | null = null;
      commit((d) => {
        const today = todayIn(d);
        comeback = comebackFor(d, today, economyOf(d, today, release).runs, release);
        stage = pick(d);
        const started = startRun(d, d.profile?.character ?? 'wanderer', stage, mods, today, now(), comeback?.strength ?? 0, release, arcana);
        level = started.level;
        attempt = started.attempt;
        return started.data;
      });
      return { attempt, level, comeback, test: false, stage };
    },
    finishRun: (attempt, outcome) => commit((d) => finishRun(d, attempt, outcome, now(), releaseFor(false))),
  };
});

/** Economía del juego (puntos, oro, partidas, mejoras) recalculada solo cuando cambian los datos o el día. */
export function useEconomy(): Economy {
  const data = useHabits((s) => s.data);
  const today = useHabits((s) => s.today);
  const testMode = useHabits((s) => s.testMode);
  const testUpgrades = useHabits((s) => s.testUpgrades);
  return useMemo(() => {
    const eco = economyOf(data, today, releaseFor(testMode));
    // Modo de pruebas: ADN infinito y sus propias mejoras (las reales no se tocan).
    return testMode ? { ...eco, dna: Infinity, upgrades: testUpgrades } : eco;
  }, [data, today, testMode, testUpgrades]);
}

/**
 * Partida interrumpida guardada en este dispositivo. Lecturas y escrituras van en cola:
 * al salir de una partida, el campamento lee la copia después de que se haya terminado de guardar.
 */
let runQueue: Promise<unknown> = Promise.resolve();
const queueRun = <T>(op: () => Promise<T>): Promise<T> => {
  const next = runQueue.then(op);
  runQueue = next.catch((e) => console.error(e));
  return next;
};
/** Cada modo tiene su propia copia: una partida de prueba nunca pisa la partida real en curso, ni al revés. */
export const loadRunSnapshot = (test: boolean): Promise<RunSnapshot | null> =>
  queueRun(async () => (storage ? storage.loadRun(test ? 'test' : 'run') : null));
export const saveRunSnapshot = (snapshot: RunSnapshot | null, test: boolean): Promise<void> =>
  queueRun(async () => storage?.saveRun(snapshot, test ? 'test' : 'run')).catch(() => undefined);

/** Cambio de día con la app abierta (00:00) y al volver a ella. */
const TICK_MS = 30_000;

export async function initHabits(s: HabitsStorage) {
  await useHabits.getState().load(s);
  setInterval(() => useHabits.getState().tick(), TICK_MS);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && useHabits.getState().tick());
}
