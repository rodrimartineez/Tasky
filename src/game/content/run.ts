import { islandProgress, progressOf } from '../sim/difficulty';
import { BASE_STATS, type RunConfig } from '../sim/types';
import { cycleBossFor } from './bosses';
import { ISLAND_RUN_LEVEL, islandLevel } from './island';
import { STAGE_BY_ID } from './stages';
import { withUpgrades } from './upgrades';
import { BEAST_ATTACKS, BEAST_EVOLUTIONS } from './weapons';
import { WORLD_STAGES } from './worlds';

/**
 * Configuración de una partida a partir de lo que decide el resto de la app: nivel, escenario, bestia y niveles de las
 * mejoras permanentes. No hay personajes: se juega con la bestia y se empieza sin armas, solo con su ataque propio.
 *
 * - `seed`: la de la partida. Sale del número de intento, así cada intento del mismo nivel es distinto y una
 *   partida empezada en un dispositivo es la misma en otro.
 * - `beast`: elemento de la bestia (su ataque, content/weapons.ts `BEAST_ATTACKS`, y la afinidad de armas y pasivas).
 *   `form`: su forma; la adulta trae el ataque ya evolucionado (`BEAST_EVOLUTIONS`). La fuerza del ataque sale de la
 *   forma (`FORM_POWER`).
 * - `world`: posición del mundo en el orden en que se abren (0 = el primero). La dureza sale del avance total
 *   (`progress`: 21·world + nivel, sim/difficulty.ts), por la del escenario (`hardness`, content/worlds.ts) y por la de
 *   la bestia (`BEAST_HARDNESS`).
 * - En los niveles de jefe (múltiplos de 7) aparece el jefe de hito, y en el 21 el del mundo.
 * - `boost`: ayuda temporal solo para esta partida (fracciones: 0,3 = +30 %), p. ej. la ayuda de vuelta.
 * - `variety`: modificador, sucesos, santuarios… (content/variety.ts). Lo activan las partidas de la app.
 * - `island`: nivel del altar de la Isla del Infinito (content/island.ts). Manda sobre el escenario, el mundo y los jefes.
 */
/** Multiplicador de daño del ataque de la bestia por su forma (el huevo pelea como una cría). */
export const FORM_POWER: Record<string, number> = { egg: 1, cria: 1, joven: 1.2, adulto: 1.4 };
/**
 * Dureza de los enemigos según la bestia (equilibrio del 2026-12-17): los ataques propios no rinden igual (el pulso de
 * fuego, que rodea a la bestia y aparta a los enemigos, es el que mejor protege), así que la partida se ajusta a cada
 * bestia para que todas cuesten parecido. Medido con el bot (la frontera de cada bestia frente a la de fuego); se
 * compensa el 70 % de la diferencia.
 */
/**
 * Dureza de los niveles con jefe: el jefe se lleva casi todo el daño y sus ataques se suman a la oleada, así que el resto
 * del nivel se suaviza (equilibrio del 2026-12-17: con el bot, un nivel de jefe a la misma dureza costaba el doble).
 * Aun así es el reto de su tramo: con el bot, más duro que un nivel normal (el jefe aguanta y castiga).
 */
export const BOSS_HARDNESS = 0.5;
export const BEAST_HARDNESS: Record<string, number> = { fire: 1, water: 0.93, electric: 0.6, stone: 0.61, plant: 0.76, wind: 0.79 };

export function buildRunConfig(
  level: number,
  stageId: string,
  upgrades: Record<string, number>,
  {
    boost = { xp: 0, hp: 0 },
    seed = level,
    beast = 'fire',
    form = 'cria',
    world = 0,
    variety = false,
    island,
  }: {
    boost?: { xp: number; hp: number };
    seed?: number;
    beast?: string;
    island?: number;
    form?: string;
    world?: number;
    variety?: boolean;
  } = {},
): RunConfig {
  const altar = island ? islandLevel(island) : null;
  if (altar) level = ISLAND_RUN_LEVEL;
  const stage = altar?.stage ?? STAGE_BY_ID.get(stageId) ?? WORLD_STAGES.fire;
  const element = BEAST_ATTACKS[beast] ? beast : 'fire';
  const stats = withUpgrades(BASE_STATS, upgrades);
  stats.growth *= 1 + boost.xp;
  stats.maxHp *= 1 + boost.hp;
  const [cycleBoss = null, ...bossQueue] = altar ? altar.bosses : [cycleBossFor(level, stage)].filter((b) => b !== null);
  const progress = altar ? islandProgress(island ?? 0) : progressOf(world, level);
  const scale = (stage.hardness ?? 1) * (BEAST_HARDNESS[element] ?? 1) * (cycleBoss ? BOSS_HARDNESS : 1);
  return {
    seed: (Math.imul(seed, 2654435761) ^ Math.imul(level, 40503) ^ 0x5bd1e995) | 0,
    level,
    stage,
    stats,
    startingWeapon: ((form === 'adulto' ? BEAST_EVOLUTIONS : BEAST_ATTACKS)[element] ?? BEAST_ATTACKS.fire).id,
    beast: { element, power: FORM_POWER[form] ?? 1 },
    sprite: 'hero',
    progress,
    ...(scale !== 1 ? { difficultyScale: scale } : {}),
    ...(cycleBoss ? { cycleBoss } : {}),
    ...(bossQueue.length > 0 ? { bossQueue } : {}),
    ...(altar ? { island: true } : {}),
    ...(variety ? { variety: true } : {}),
  };
}
