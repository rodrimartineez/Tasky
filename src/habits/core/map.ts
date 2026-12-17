import type { LocalDate, Timestamp } from '../../core/model';
import { EGG_KINDS, type BeastChoice, type EggKind } from './beast';
import type { Economy } from './economy';
import type { HabitsData, LedgerEntry } from './model';
import { dateInZone } from './periods';
import { GAME_RELEASE, type GameRelease } from './release';

/**
 * Los seis mundos. Se calculan, nunca se guardan salvo una cosa del jugador (como asiento gratis): el mundo activo.
 *
 * - Un mundo por bestia. El primero es el del huevo elegido; después, los demás en el orden de EGG_KINDS.
 * - Los pasos solo avanzan en el mundo activo (el que el jugador eligió el último). Cada mundo guarda su progreso.
 * - Cada mundo es un camino de 21 niveles (nodos), sin bifurcaciones. El 21 es el jefe final: al superarlo se abre el
 *   mundo siguiente y se encuentra su huevo. Los niveles 7 y 14 son santuarios. Mientras no haya combates, los jefes
 *   se superan con pasos.
 * - Cada mundo termina en el 21. Al vencer al jefe del sexto se abre la Isla del Infinito (`island`): un altar de
 *   999 niveles, cada uno en un mundo al azar (src/game/content/island.ts). Desde entonces todos los pasos van al
 *   altar (`isle`), y las partidas se juegan allí.
 * - Con un solo mundo abierto, ese es el activo; con más, el jugador elige cuál. Al abrirse uno nuevo con el activo
 *   ya completado, los pasos pasan solos al nuevo.
 */

export const FINAL_BOSS = 21;
export const WORLD_COUNT = EGG_KINDS.length;
/** Escenario de las partidas del altar de la Isla del Infinito (no es un mundo). */
export const ISLAND_STAGE = 'isla';
/** Último nivel del altar. */
export const ISLAND_MAX = 999;
/** Pasos para el nivel `d` del altar: 10.000 y 20 más por nivel. */
export const isleCost = (d: number) => 10_000 + 20 * d;

export const isBossDepth = (d: number) => d === FINAL_BOSS;
export const isSpecialDepth = (d: number) => d > 0 && d < FINAL_BOSS && d % 7 === 0;


export interface WorldDef {
  egg: EggKind;
  name: string;
  /** Color de su luz. */
  tint: string;
  /** Escenario de sus partidas (src/game/content/worlds.ts). */
  stage: string;
  /** Nombre de su jefe final. */
  boss: string;
}

const WORLD_INFO: Record<EggKind, Omit<WorldDef, 'egg'>> = {
  fire: { name: 'Tierras de Ceniza', tint: '#ff6a2a', stage: 'w_fire', boss: 'Magmarca, el Volcán Vivo' },
  water: { name: 'Lagos Cantores', tint: '#3d9bff', stage: 'w_water', boss: 'Leviaria, la Reina del Lago' },
  electric: { name: 'Cumbres de Tormenta', tint: '#ffd23d', stage: 'w_electric', boss: 'Voltarca, el Ojo de la Tormenta' },
  stone: { name: 'Picos de Cuarzo', tint: '#c08a52', stage: 'w_stone', boss: 'Gólmorak, el Coloso de Cuarzo' },
  plant: { name: 'Bosque Raíz', tint: '#5cc24a', stage: 'w_plant', boss: 'Silvaterra, el Árbol Madre' },
  wind: { name: 'Islas del Viento', tint: '#e6f2ff', stage: 'w_wind', boss: 'Aeloria, la Tempestad Blanca' },
};

/** Los mundos en el orden en que se abren. */
export function worldsFor(chosen: EggKind): WorldDef[] {
  return [chosen, ...EGG_KINDS.filter((k) => k !== chosen)].map((egg) => ({ egg, ...WORLD_INFO[egg] }));
}

/**
 * Pasos para completar el nivel `d` (desde el `d - 1`) del mundo número `w`: 2.500 + 500 por mundo, 300 más por
 * nivel hasta el 40 y 120 más desde ahí; el jefe, la mitad más. Llegar al jefe final cuesta unos 125.000 pasos en
 * el primer mundo y unos 180.000 en el sexto: los seis, unos cuatro meses caminando 8.000 pasos al día.
 */
export function nodeCost(w: number, d: number): number {
  const base = 2_500 + 500 * w + 300 * Math.min(d, 40) + 120 * Math.max(0, d - 40);
  return Math.round((base * (isBossDepth(d) ? 1.5 : 1)) / 100) * 100;
}

export interface WorldProgress {
  /** Niveles superados en este mundo: la bestia está en el nodo `depth` (0 = la salida). */
  depth: number;
  /** Pasos guardados hacia el nivel siguiente (nunca más de lo que cuesta) y lo que cuesta. */
  toward: number;
  cost: number;
  /** Banco de pasos: lo que sobra de llenar el nivel siguiente, sin límite; pasa solo al nivel siguiente al superar el actual. */
  bank: number;
}

/** Pasos que faltan en un mundo para poder jugar el nivel siguiente. */
export const stepsToNext = (p: WorldProgress) => p.cost - p.toward;
/** Ya hay pasos para jugar el nivel siguiente: hasta superarlo, los pasos de este mundo no se acumulan. */
export const levelReady = (p: WorldProgress) => p.toward >= p.cost;

export interface MapState {
  worlds: WorldDef[];
  progress: WorldProgress[];
  /** Mundos abiertos (1–6): los primeros `unlocked` de `worlds`. */
  unlocked: number;
  /** Mundo donde se acumulan los pasos. */
  active: number;
  /** Escenario de las partidas: el del mundo activo. */
  stage: string;
  /** Huevos encontrados al abrir mundos, en orden (sin contar el elegido). */
  eggs: EggKind[];
  /** Isla del Infinito abierta (jefe del sexto mundo vencido): desde entonces los pasos van a su altar. */
  island: boolean;
  /** Progreso del altar (niveles superados y pasos hacia el siguiente). */
  isle: WorldProgress;
}

/** Ayudas del modo desarrollador: niveles superados y pasos de más por mundo (el 7.º puesto, el altar), y mundos abiertos. */
export interface MapCheat {
  extra: number[];
  beaten: number[];
  unlocked: number;
}

interface Switch {
  world: number;
  /** Pasos que ya llevaba ese día al cambiar: esos son del mundo anterior. */
  before: number;
  day: LocalDate;
  at: Timestamp;
}

const ACTIVE_PREFIX = (release: GameRelease) => `unlock:s${release.season}:active:`;

function switchesOf(data: HabitsData, release: GameRelease): Switch[] {
  const prefix = ACTIVE_PREFIX(release);
  const tz = data.profile?.timeZone ?? 'UTC';
  const out: Switch[] = [];
  for (const e of data.ledger) {
    if (e.kind !== 'unlock' || e.deletedAt || !e.id.startsWith(prefix)) continue;
    const { world, before } = e.details ?? {};
    if (typeof world !== 'number' || typeof before !== 'number') continue;
    out.push({ world, before, day: dateInZone(new Date(e.createdAt), tz), at: e.createdAt });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

/** Cambia el mundo activo. `before`: pasos que ya lleva hoy (siguen siendo del mundo anterior). */
export function setActiveWorld(data: HabitsData, world: number, before: number, now: Timestamp, release: GameRelease = GAME_RELEASE): HabitsData {
  const prefix = ACTIVE_PREFIX(release);
  const n = data.ledger.filter((e) => e.id.startsWith(prefix)).length;
  const e: LedgerEntry = {
    id: `${prefix}${n + 1}`,
    kind: 'unlock',
    points: 0,
    gold: 0,
    habitId: null,
    period: null,
    details: { world, before },
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  return { ...data, ledger: [...data.ledger, e] };
}

/**
 * Estado de los seis mundos. Recorre los días desde que se eligió el huevo: los pasos de cada día van al mundo activo
 * en ese momento (si se cambió a mitad de día, lo anterior al cambio es del mundo de antes) hasta llenar lo que cuesta
 * su nivel siguiente; lo que sobra se guarda en el banco del mundo y pasa al nivel siguiente al superar el actual. Solo se puede activar un
 * mundo ya abierto; un cambio a uno cerrado no cuenta. Superar el jefe final de un mundo abre el siguiente.
 */
export function mapOf(eco: Economy, data: HabitsData, choice: BeastChoice | null, cheat: MapCheat | null = null, release: GameRelease = GAME_RELEASE): MapState {
  const worlds = worldsFor(choice?.egg ?? 'fire');
  const depth = worlds.map(() => 0);
  const toward = worlds.map(() => 0);
  const bank = worlds.map(() => 0);
  let unlocked = Math.max(1, Math.min(WORLD_COUNT, cheat?.unlocked ?? 1));
  let active = 0;
  const reach = () => {
    while (unlocked < WORLD_COUNT && depth[unlocked - 1] >= FINAL_BOSS) {
      unlocked++;
      // El mundo activo ya está completado: los pasos pasan solos al que se acaba de abrir.
      if (depth[active] >= FINAL_BOSS) active = unlocked - 1;
    }
  };
  let isleDepth = 0;
  let isleToward = 0;
  let isleBank = 0;
  const islandOpen = () => depth[WORLD_COUNT - 1] >= FINAL_BOSS;
  /** Los pasos llenan el nivel siguiente; lo que sobra va al banco. */
  const walk = (w: number, n: number) => {
    const add = Math.max(0, n);
    if (islandOpen()) {
      if (isleDepth < ISLAND_MAX) {
        const put = Math.min(isleCost(isleDepth + 1) - isleToward, add);
        isleToward += put;
        isleBank += add - put;
      }
    } else if (depth[w] < FINAL_BOSS) {
      const put = Math.min(nodeCost(w, depth[w] + 1) - toward[w], add);
      toward[w] += put;
      bank[w] += add - put;
    }
  };
  const beatIsle = (level: number) => {
    if (level !== isleDepth + 1 || level > ISLAND_MAX || !islandOpen()) return;
    isleDepth = level;
    isleToward = Math.min(isleCost(level + 1), isleBank);
    isleBank -= isleToward;
  };
  const beat = (w: number, level: number) => {
    if (level !== depth[w] + 1 || level > FINAL_BOSS) return;
    depth[w] = level;
    toward[w] = Math.min(nodeCost(w, level + 1), bank[w]);
    bank[w] -= toward[w];
    reach();
  };
  const since = choice?.since ?? null;
  if (since !== null) {
    const tz = data.profile?.timeZone ?? 'UTC';
    // Lo que pasa dentro de un día, en orden: cambios de mundo y victorias, cada uno con los pasos que llevaba ese día.
    type Event = { day: LocalDate; at: Timestamp; before: number; apply: () => void };
    const events: Event[] = switchesOf(data, release).map((s) => ({ ...s, apply: () => active = s.world < unlocked ? s.world : active }));
    for (const r of eco.runs) {
      const w = worlds.findIndex((x) => x.stage === r.stage);
      if (r.stage === ISLAND_STAGE && r.result?.won) events.push({ day: dateInZone(new Date(r.startedAt), tz), at: r.startedAt, before: r.steps, apply: () => beatIsle(r.level) });
      else if (w >= 0 && r.result?.won) events.push({ day: dateInZone(new Date(r.startedAt), tz), at: r.startedAt, before: r.steps, apply: () => beat(w, r.level) });
    }
    events.sort((a, b) => a.at.localeCompare(b.at));
    const days = new Set<LocalDate>([...eco.steps.keys()].filter((d) => d >= since));
    for (const e of events) if (e.day >= since) days.add(e.day);
    let ei = 0;
    for (const day of [...days].sort()) {
      while (ei < events.length && events[ei].day < day) events[ei++].apply();
      const total = eco.steps.get(day) ?? 0;
      let used = 0;
      for (; ei < events.length && events[ei].day === day; ei++) {
        const upTo = Math.min(total, Math.max(used, events[ei].before));
        walk(active, upTo - used);
        used = upTo;
        events[ei].apply();
      }
      walk(active, total - used);
    }
    for (; ei < events.length; ei++) events[ei].apply();
  }
  if (cheat) {
    cheat.beaten.forEach((n, w) => {
      for (let i = 0; i < n && w < WORLD_COUNT; i++) beat(w, depth[w] + 1);
    });
    for (let i = 0; i < (cheat.beaten[WORLD_COUNT] ?? 0); i++) beatIsle(isleDepth + 1);
    cheat.extra.forEach((x, w) => {
      if (w < WORLD_COUNT ? !islandOpen() : islandOpen()) walk(w, x);
    });
  }
  return {
    worlds,
    progress: worlds.map((_, w) => ({ depth: depth[w], toward: toward[w], cost: nodeCost(w, depth[w] + 1), bank: bank[w] })),
    unlocked,
    active,
    stage: islandOpen() ? ISLAND_STAGE : worlds[active].stage,
    eggs: choice ? worlds.slice(1, unlocked).map((w) => w.egg) : [],
    island: islandOpen(),
    isle: { depth: isleDepth, toward: isleToward, cost: isleCost(isleDepth + 1), bank: isleBank },
  };
}

export const hash = (a: number, b: number) => {
  let h = Math.imul(a * 374761393 + b * 668265263, 1274126177);
  h ^= h >>> 13;
  return Math.abs(Math.imul(h, 1103515245)) >>> 0;
};
