import type { LocalDate } from '../../core/model';
import { STAGES } from '../../game/content/stages';
import { EGG_KINDS, type BeastChoice, type EggKind } from './beast';
import type { Economy } from './economy';
import type { HabitsData } from './model';
import { dateInZone } from './periods';

/**
 * Mapa por pasos (fase 5). Se calcula, nunca se guarda: los pasos recibidos desde que se eligió el huevo mueven a la
 * bestia casilla a casilla. Cada zona (un escenario) tiene ZONE_TILES casillas y la última es su jefe: se le vence
 * ganando una partida allí (las partidas se juegan en la zona donde está la bestia). Hasta entonces los pasos se
 * guardan y, al vencerlo, se gastan de golpe. Los jefes de las cuatro primeras zonas dan los huevos de las demás
 * bestias; tras la última empieza la bruma, sin final ni jefes.
 */

export const ZONE_TILES = 6;
const ZONE_COUNT = STAGES.length;
/** Casillas con jefe y sus zonas: 0 … ZONE_COUNT * ZONE_TILES - 1. Después, la bruma. */
export const MAP_TILES = ZONE_COUNT * ZONE_TILES;

/** Pasos para llegar a la casilla `i` desde la anterior: de 2.000 a 12.000 en las zonas, y 500 más por casilla en la bruma. */
export function tileCost(i: number): number {
  if (i >= MAP_TILES) return 12_000 + 500 * (i - MAP_TILES + 1);
  return Math.round((2_000 + (10_000 * i) / (MAP_TILES - 1)) / 100) * 100;
}

export const isBossTile = (i: number) => i < MAP_TILES && i % ZONE_TILES === ZONE_TILES - 1;
export const zoneOfTile = (i: number) => Math.min(ZONE_COUNT, Math.floor(i / ZONE_TILES));

export interface MapState {
  /** Casilla en la que está la bestia (0 = la primera del Bosque Marchito). */
  tile: number;
  /** Zona (índice de STAGES; ZONE_COUNT = la bruma). */
  zone: number;
  /** Escenario de sus partidas: el de su zona (en la bruma, el último). */
  stage: string;
  /** Pasos recibidos desde que se eligió el huevo. */
  walked: number;
  /** Pasos guardados hacia la casilla siguiente y lo que cuesta. */
  toward: number;
  cost: number;
  /** Está ante un jefe sin vencer: los pasos se acumulan hasta ganarle. */
  atBoss: boolean;
  bossesBeaten: number;
  /** Huevos de otras bestias encontrados al vencer a los jefes, en orden. */
  eggs: EggKind[];
}

/** Huevos que guardan los jefes de las cuatro primeras zonas: los que no se eligieron, en su orden. */
export const bossEggs = (chosen: EggKind) => EGG_KINDS.filter((k) => k !== chosen);

/** Dónde está la bestia en el mapa. Sin huevo elegido, en la primera casilla. */
export function mapOf(eco: Economy, data: HabitsData, choice: BeastChoice | null): MapState {
  const since = choice?.since ?? null;
  const zoneTz = data.profile?.timeZone ?? 'UTC';
  // Por día: pasos recibidos y, después, partidas ganadas en cada escenario.
  const days = new Map<LocalDate, { steps: number; wins: string[] }>();
  const at = (day: LocalDate) => days.get(day) ?? days.set(day, { steps: 0, wins: [] }).get(day)!;
  if (since !== null) {
    for (const [day, steps] of eco.steps) if (day >= since) at(day).steps += steps;
    for (const r of eco.runs) {
      const day = dateInZone(new Date(r.startedAt), zoneTz);
      if (r.result?.won && day >= since) at(day).wins.push(r.stage);
    }
  }
  let tile = 0;
  let toward = 0;
  let walked = 0;
  let bossesBeaten = 0;
  const blocked = () => isBossTile(tile) && bossesBeaten <= zoneOfTile(tile);
  const walk = () => {
    while (!blocked() && toward >= tileCost(tile + 1)) toward -= tileCost(++tile);
  };
  for (const day of [...days.keys()].sort()) {
    const { steps, wins } = days.get(day)!;
    walked += steps;
    toward += steps;
    walk();
    if (blocked() && wins.includes(STAGES[zoneOfTile(tile)].id)) {
      bossesBeaten++;
      walk();
    }
  }
  const zone = zoneOfTile(tile);
  const eggs = choice ? bossEggs(choice.egg).slice(0, bossesBeaten) : [];
  return {
    tile,
    zone,
    stage: STAGES[Math.min(zone, ZONE_COUNT - 1)].id,
    walked,
    toward,
    cost: tileCost(tile + 1),
    atBoss: blocked(),
    bossesBeaten,
    eggs,
  };
}
