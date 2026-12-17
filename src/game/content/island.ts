import type { StageDef } from '../sim/types';
import { WORLD_STAGES } from './worlds';

/**
 * Isla del Infinito: el altar de 999 niveles que se abre al vencer al jefe del sexto mundo (src/habits/core/map.ts).
 *
 * - Cada nivel se juega en uno de los seis mundos, elegido al azar (siempre el mismo para el mismo nivel, así una
 *   partida empezada en un dispositivo es igual en otro).
 * - La dureza parte de la del sexto mundo y sube un 5 % cada 7 niveles.
 * - Cada 7 niveles hay jefes: los de hito y los finales de cualquier mundo, al azar. Uno en los primeros y más según
 *   se sube (hasta 6), nunca más de tres a la vez en pantalla (sim/bosses.ts `MAX_CYCLE_BOSSES`).
 */
const STAGES = Object.values(WORLD_STAGES);
/** Nivel de partida con que se juega el altar (la dureza de base; el resto lo pone `difficultyScale`). */
export const ISLAND_RUN_LEVEL = 20;

const mix = (a: number, b: number) => {
  let h = Math.imul(a * 374761393 + b * 668265263, 1274126177);
  h ^= h >>> 13;
  return Math.abs(Math.imul(h, 1103515245)) >>> 0;
};

export interface IslandLevel {
  stage: StageDef;
  difficultyScale: number;
  bosses: { id: string; round: number }[];
}

export function islandLevel(level: number): IslandLevel {
  const stage = STAGES[mix(level, 1) % STAGES.length];
  const tier = Math.floor((level - 1) / 7);
  const bosses: { id: string; round: number }[] = [];
  if (level % 7 === 0) {
    const count = 1 + Math.min(5, Math.floor(level / 35));
    const round = Math.floor(level / 21);
    for (let i = 0; i < count; i++) {
      const from = STAGES[mix(level, 10 + i) % STAGES.length];
      const id = mix(level, 20 + i) % 3 === 0 ? from.worldBoss : from.cycleBoss;
      if (id) bosses.push({ id, round });
    }
  }
  return { stage, difficultyScale: 6 * (1 + 0.05 * tier), bosses };
}
