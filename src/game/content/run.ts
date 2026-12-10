import { BASE_STATS, type RunConfig } from '../sim/types';
import { ARCANA_BY_ID, MAX_ARCANA } from './arcana';
import { cycleBossFor } from './bosses';
import { CHARACTER_BY_ID, CHARACTERS } from './characters';
import { STAGE_BY_ID, STAGES } from './stages';
import { withUpgrades } from './upgrades';

/**
 * Configuración de una partida a partir de lo que decide el resto de la app: nivel, personaje,
 * escenario y niveles de las mejoras permanentes.
 *
 * - `seed`: la de la partida. Sale del número de intento, así cada intento del mismo nivel es distinto y una
 *   partida empezada en un dispositivo es la misma en otro.
 * - `infinite` / `mirror`: modificadores combinables de la partida. En los niveles de jefe (múltiplos de 7)
 *   aparece el jefe de ciclo con cualquiera.
 * - `boost`: ayuda temporal solo para esta partida (fracciones: 0,3 = +30 %), p. ej. la ayuda de vuelta.
 * - `arcana`: arcanas y arcanas oscuras elegidas (hasta dos): cambian el personaje o las reglas de esta partida.
 * - `variety`: modificador, sucesos, santuarios… (content/variety.ts). Lo activan las partidas de la app.
 */
export function buildRunConfig(
  level: number,
  characterId: string,
  stageId: string,
  upgrades: Record<string, number>,
  {
    boost = { xp: 0, hp: 0 },
    infinite = false,
    mirror = false,
    seed = level,
    arcana = [],
    weapons,
    variety = false,
  }: {
    boost?: { xp: number; hp: number };
    infinite?: boolean;
    mirror?: boolean;
    seed?: number;
    arcana?: string[];
    /** Armas iniciales elegidas (personajes con `pickStart`). */
    weapons?: string[];
    variety?: boolean;
  } = {},
): RunConfig {
  const character = CHARACTER_BY_ID.get(characterId) ?? CHARACTERS[0];
  const stage = STAGE_BY_ID.get(stageId) ?? STAGES[0];
  const stats = withUpgrades(BASE_STATS, upgrades);
  character.apply(stats);
  stats.growth *= 1 + boost.xp;
  stats.maxHp *= 1 + boost.hp;
  const cards = arcana.slice(0, MAX_ARCANA).filter((id) => ARCANA_BY_ID.has(id));
  for (const id of cards) ARCANA_BY_ID.get(id)?.apply?.(stats);
  const cycleBoss = cycleBossFor(level);
  const picked = character.pickStart && weapons?.length === character.pickStart.count ? weapons : undefined;
  return {
    seed: (Math.imul(seed, 2654435761) ^ Math.imul(level, 40503) ^ 0x5bd1e995) | 0,
    level,
    stage,
    stats,
    startingWeapon: picked?.[0] ?? character.weapon,
    bonusWeapons: picked ? picked.slice(1) : character.bonusWeapons,
    sprite: character.sprite,
    ...(infinite ? { infinite } : {}),
    ...(mirror ? { mirror } : {}),
    ...(character.shieldBurst ? { shieldBurst: true } : {}),
    ...(cycleBoss ? { cycleBoss } : {}),
    ...(cards.length > 0 ? { arcana: cards } : {}),
    ...(variety ? { variety: true } : {}),
  };
}
