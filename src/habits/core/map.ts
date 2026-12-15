import type { LocalDate, Timestamp } from '../../core/model';
import { STAGES } from '../../game/content/stages';
import { EGG_KINDS, type BeastChoice, type EggKind } from './beast';
import type { Economy } from './economy';
import type { HabitsData, LedgerEntry } from './model';
import { dateInZone } from './periods';
import { GAME_RELEASE, type GameRelease } from './release';

/**
 * Mapa por pasos. Se calcula, nunca se guarda: los pasos recibidos desde que se eligió el huevo mueven a la bestia
 * casilla a casilla por un camino que cruza varios mundos, uno por huevo y uno extra sin final (la bruma).
 *
 * - El primer mundo es el del huevo elegido; los siguientes, los de los otros cuatro huevos, en su orden.
 * - Cada mundo tiene WORLD_ZONES zonas de ZONE_NODES casillas; la última de cada zona es un jefe: se le vence
 *   ganando una partida allí (las partidas se juegan en la zona donde está la bestia). Hasta entonces los pasos se
 *   guardan y, al vencerlo, se gastan de golpe.
 * - El guardián de un mundo (su último jefe) abre el siguiente y da su huevo. El de los cinco abre la bruma.
 */

export const ZONE_NODES = 10;
export const WORLD_ZONES = 4;
export const WORLD_NODES = ZONE_NODES * WORLD_ZONES;
/** Mundos con final (uno por huevo); después, la bruma. */
export const EGG_WORLDS = EGG_KINDS.length;
export const MAP_NODES = EGG_WORLDS * WORLD_NODES;

export interface WorldDef {
  /** null = la bruma, el mundo extra. */
  egg: EggKind | null;
  name: string;
  /** Color de su luz y su niebla. */
  tint: string;
  /** Escenario de cada zona (en la bruma, una sola zona sin final). */
  stages: string[];
}

const WORLD_INFO: Record<EggKind, { name: string; tint: string }> = {
  fire: { name: 'Tierras de Ceniza', tint: '#ff7a3d' },
  water: { name: 'Mar Hundido', tint: '#3d9bff' },
  electric: { name: 'Cumbres de Tormenta', tint: '#ffd23d' },
  light: { name: 'Glaciar Blanco', tint: '#dfe9ff' },
  shadow: { name: 'Bosque Umbrío', tint: '#a06bff' },
};

/** Los mundos en el orden en que se recorren. Sus zonas se endurecen: cada mundo empieza un escenario más allá. */
export function worldsFor(chosen: EggKind): WorldDef[] {
  const eggs = [chosen, ...EGG_KINDS.filter((k) => k !== chosen)];
  const worlds: WorldDef[] = eggs.map((egg, w) => ({
    egg,
    ...WORLD_INFO[egg],
    stages: Array.from({ length: WORLD_ZONES }, (_, z) => STAGES[Math.min(STAGES.length - 1, w + z)].id),
  }));
  worlds.push({ egg: null, name: 'Bruma profunda', tint: '#8f8ca8', stages: [STAGES[STAGES.length - 1].id] });
  return worlds;
}

/** Pasos para llegar a la casilla `i` desde la anterior: cada mundo va de 2.000 + 1.000·mundo a 10.000 más; en la bruma, 500 más cada una. */
export function nodeCost(i: number): number {
  if (i >= MAP_NODES) return 16_000 + 500 * (i - MAP_NODES + 1);
  const w = Math.floor(i / WORLD_NODES);
  const k = i % WORLD_NODES;
  return Math.round((2_000 + 1_000 * w + (10_000 * k) / (WORLD_NODES - 1)) / 100) * 100;
}

export const isBossNode = (i: number) => i < MAP_NODES && i % ZONE_NODES === ZONE_NODES - 1;
/** Número de jefe de la casilla (0, 1, 2…), contando todos los mundos. */
const bossOf = (i: number) => Math.floor(i / ZONE_NODES);
export const worldOf = (i: number) => Math.min(EGG_WORLDS, Math.floor(i / WORLD_NODES));
export const zoneOf = (i: number) => (i >= MAP_NODES ? 0 : Math.floor((i % WORLD_NODES) / ZONE_NODES));

export interface MapState {
  worlds: WorldDef[];
  /** Casilla en la que está la bestia, contando todos los mundos (0 = la primera del primero). */
  node: number;
  world: number;
  zone: number;
  /** Escenario de sus partidas: el de su zona. */
  stage: string;
  /** Pasos recibidos desde que se eligió el huevo. */
  walked: number;
  /** Pasos guardados hacia la casilla siguiente y lo que cuesta. */
  toward: number;
  cost: number;
  /** Está ante un jefe sin vencer: los pasos se acumulan hasta ganarle. */
  atBoss: boolean;
  bossesBeaten: number;
  /** Huevos de otras bestias encontrados al abrir sus mundos, en orden. */
  eggs: EggKind[];
}

/** Ayudas del modo desarrollador: pasos de más y jefes que se vencen solos. */
export interface MapCheat {
  steps: number;
  bosses: boolean;
}

/** Dónde está la bestia en el mapa. Sin huevo elegido, en la primera casilla del mundo de fuego. */
export function mapOf(eco: Economy, data: HabitsData, choice: BeastChoice | null, cheat: MapCheat | null = null): MapState {
  const since = choice?.since ?? null;
  const worlds = worldsFor(choice?.egg ?? 'fire');
  const stageAt = (i: number) => worlds[worldOf(i)].stages[zoneOf(i)];
  const tz = data.profile?.timeZone ?? 'UTC';
  // Por día: pasos recibidos y, después, partidas ganadas en cada escenario.
  const days = new Map<LocalDate, { steps: number; wins: string[] }>();
  const at = (day: LocalDate) => days.get(day) ?? days.set(day, { steps: 0, wins: [] }).get(day)!;
  if (since !== null) {
    for (const [day, steps] of eco.steps) if (day >= since) at(day).steps += steps;
    for (const r of eco.runs) {
      const day = dateInZone(new Date(r.startedAt), tz);
      if (r.result?.won && day >= since) at(day).wins.push(r.stage);
    }
    if (cheat?.steps) at('9999-12-31').steps += cheat.steps;
  }
  let node = 0;
  let toward = 0;
  let walked = 0;
  let bossesBeaten = 0;
  const blocked = () => isBossNode(node) && bossesBeaten <= bossOf(node);
  const walk = () => {
    for (;;) {
      if (blocked()) {
        if (!cheat?.bosses) return;
        bossesBeaten++;
      }
      if (toward < nodeCost(node + 1)) return;
      toward -= nodeCost(++node);
    }
  };
  for (const day of [...days.keys()].sort()) {
    const { steps, wins } = days.get(day)!;
    walked += steps;
    toward += steps;
    walk();
    if (blocked() && wins.includes(stageAt(node))) {
      bossesBeaten++;
      walk();
    }
  }
  const world = worldOf(node);
  const opened = Math.min(EGG_WORLDS - 1, Math.floor(bossesBeaten / WORLD_ZONES));
  return {
    worlds,
    node,
    world,
    zone: zoneOf(node),
    stage: stageAt(node),
    walked,
    toward,
    cost: nodeCost(node + 1),
    atBoss: blocked(),
    bossesBeaten,
    eggs: choice ? worlds.slice(1, opened + 1).map((w) => w.egg!) : [],
  };
}

/*
 * Caminos. Cada zona se abre en varios caminos paralelos (carriles) que se separan y se vuelven a juntar ante su
 * jefe: todos tienen las mismas casillas, así que elegir uno no cambia los pasos, solo lo que se descubre. La casilla
 * `k` de un mundo tiene `lanesAt(w, k)` carriles; desde un carril se llega a los cercanos de la siguiente.
 */

/** Carriles de las casillas 1–8 de cada zona (la 0 y el jefe, uno solo). */
const LANE_PATTERNS = [
  [2, 2, 3, 3, 2, 2, 3, 2],
  [1, 2, 2, 3, 3, 3, 2, 2],
  [3, 3, 2, 2, 3, 2, 2, 1],
  [2, 3, 3, 2, 1, 2, 3, 2],
  [2, 2, 2, 3, 3, 2, 3, 3],
];
const hash = (a: number, b: number) => {
  let h = Math.imul(a * 374761393 + b * 668265263, 1274126177);
  h ^= h >>> 13;
  return Math.abs(Math.imul(h, 1103515245)) >>> 0;
};

export function lanesAt(world: number, k: number): number {
  const d = k % ZONE_NODES;
  if (d === 0 || d === ZONE_NODES - 1) return 1;
  return LANE_PATTERNS[hash(world, Math.floor(k / ZONE_NODES)) % LANE_PATTERNS.length][d - 1];
}

/** Posición del carril de 0 (izquierda) a 1 (derecha). */
export const laneSpot = (lane: number, lanes: number) => (lanes === 1 ? 0.5 : lane / (lanes - 1));

/** Carriles de la casilla `k + 1` a los que se llega desde el carril `lane` de la `k`. */
export function nextLanes(world: number, k: number, lane: number): number[] {
  const from = laneSpot(lane, lanesAt(world, k));
  const n = lanesAt(world, k + 1);
  return Array.from({ length: n }, (_, j) => j).filter((j) => Math.abs(laneSpot(j, n) - from) <= 0.51);
}

const ROUTE_PREFIX = (release: GameRelease) => `unlock:s${release.season}:route:`;

/** Caminos elegidos (`mundo:casilla` → carril), guardados como asientos gratis; vale el último de cada casilla. */
export function routeChoicesOf(data: HabitsData, release: GameRelease = GAME_RELEASE): Map<string, number> {
  const prefix = ROUTE_PREFIX(release);
  const own = data.ledger.filter((e) => e.kind === 'unlock' && !e.deletedAt && e.id.startsWith(prefix));
  own.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  const out = new Map<string, number>();
  for (const e of own) {
    const { world, node, lane } = e.details ?? {};
    if (typeof world === 'number' && typeof node === 'number' && typeof lane === 'number') out.set(`${world}:${node}`, lane);
  }
  return out;
}

export function chooseRoute(data: HabitsData, world: number, node: number, lane: number, now: Timestamp, release: GameRelease = GAME_RELEASE): HabitsData {
  const prefix = ROUTE_PREFIX(release);
  const n = data.ledger.filter((e) => e.id.startsWith(prefix)).length;
  const e: LedgerEntry = {
    id: `${prefix}${n + 1}`,
    kind: 'unlock',
    points: 0,
    gold: 0,
    habitId: null,
    period: null,
    details: { world, node, lane },
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  return { ...data, ledger: [...data.ledger, e] };
}

/** Carril por el que pasa la bestia en cada casilla de un mundo, de la 0 a la `upTo`: el elegido o, si no, el de enfrente. */
export function routeOf(world: number, upTo: number, choices: Map<string, number>): number[] {
  const lanes = [0];
  for (let k = 0; k < upTo; k++) {
    const options = nextLanes(world, k, lanes[k]);
    const picked = choices.get(`${world}:${k + 1}`);
    const from = laneSpot(lanes[k], lanesAt(world, k));
    const ahead = options.reduce((a, b) => (Math.abs(laneSpot(b, lanesAt(world, k + 1)) - from) < Math.abs(laneSpot(a, lanesAt(world, k + 1)) - from) ? b : a));
    lanes.push(picked !== undefined && options.includes(picked) ? picked : ahead);
  }
  return lanes;
}
