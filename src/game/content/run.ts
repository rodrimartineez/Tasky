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
 * - `world`: posición del mundo en el orden en que se abren (0 = el primero). La dureza se multiplica por 1 + world:
 *   el segundo mundo es el doble de duro que el primero y el sexto, seis veces (el daño sube solo un tercio de eso,
 *   sim/difficulty.ts).
 * - En los niveles de jefe (múltiplos de 7) aparece el jefe de hito, y en el 21 el del mundo.
 * - `boost`: ayuda temporal solo para esta partida (fracciones: 0,3 = +30 %), p. ej. la ayuda de vuelta.
 * - `variety`: modificador, sucesos, santuarios… (content/variety.ts). Lo activan las partidas de la app.
 * - `island`: nivel del altar de la Isla del Infinito (content/island.ts). Manda sobre el escenario, el mundo y los jefes.
 */
/** Multiplicador de daño del ataque de la bestia por su forma (el huevo pelea como una cría). */
export const FORM_POWER: Record<string, number> = { egg: 1, cria: 1, joven: 1.2, adulto: 1.4 };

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
  const scale = altar?.difficultyScale ?? 1 + Math.max(0, Math.floor(world));
  return {
    seed: (Math.imul(seed, 2654435761) ^ Math.imul(level, 40503) ^ 0x5bd1e995) | 0,
    level,
    stage,
    stats,
    startingWeapon: ((form === 'adulto' ? BEAST_EVOLUTIONS : BEAST_ATTACKS)[element] ?? BEAST_ATTACKS.fire).id,
    beast: { element, power: FORM_POWER[form] ?? 1 },
    sprite: 'hero',
    ...(scale > 1 ? { difficultyScale: scale } : {}),
    ...(cycleBoss ? { cycleBoss } : {}),
    ...(bossQueue.length > 0 ? { bossQueue } : {}),
    ...(altar ? { island: true } : {}),
    ...(variety ? { variety: true } : {}),
  };
}
