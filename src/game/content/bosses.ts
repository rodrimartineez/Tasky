import type { EnemyDef, StageDef } from '../sim/types';
import { WORLD_BOSSES } from './worlds';

/** La Muerte: aparece en el minuto 15 y acaba la partida. No recibe daño. */
export const REAPER: EnemyDef = {
  id: 'reaper',
  name: 'La Muerte',
  sprite: 'e_reaper',
  hp: 1e12,
  speed: 0,
  damage: 0,
  radius: 9,
  xp: 0,
  ai: 'reaper',
  knockResist: 1,
};

/** Niveles por ciclo: el último de cada ciclo es el del jefe. */
export const CYCLE_LENGTH = 7;
/** Segundos reales entre los que aparece, al azar, el jefe de ciclo (minutos 9 a 12 de la partida). */
export const CYCLE_BOSS_WINDOW = { from: 8 * 60, to: 13 * 60 };

export const isBossLevel = (level: number) => level > 0 && level % CYCLE_LENGTH === 0;
/** Nivel del jefe del mundo (el último del mapa interior, src/habits/core/map.ts). */
export const WORLD_BOSS_LEVEL = 21;

/**
 * Jefe de un nivel de jefe (o null) y en qué vuelta está. En los mundos de elemento: el jefe del mundo en el nivel 21
 * (con sus ataques avanzados) y el jefe de hito en el resto de múltiplos de 7, más fuerte cada 21 niveles.
 */
export function cycleBossFor(level: number, stage?: Pick<StageDef, 'cycleBoss' | 'worldBoss'>): { id: string; round: number } | null {
  if (!isBossLevel(level)) return null;
  if (stage?.worldBoss && level === WORLD_BOSS_LEVEL) return { id: stage.worldBoss, round: 1 };
  if (stage?.cycleBoss) return { id: stage.cycleBoss, round: Math.floor(level / (WORLD_BOSS_LEVEL + 1)) };
  return null;
}

export const CYCLE_BOSS_BY_ID = new Map(WORLD_BOSSES.map((b) => [b.id, b]));
