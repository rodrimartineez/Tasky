import type { StageDef } from '../sim/types';
import { WORLD_STAGES } from './worlds';

/**
 * Isla del Infinito: el altar de 999 niveles que se abre al vencer al jefe del sexto mundo (src/habits/core/map.ts).
 *
 * - Cada nivel se juega en uno de los seis mundos, elegido al azar (siempre el mismo para el mismo nivel, así una
 *   partida empezada en un dispositivo es igual en otro).
 * - La dureza sigue la misma curva que los mundos, tras sus 126 niveles; cada nivel del altar cuenta 1,25
 *   (sim/difficulty.ts `islandProgress`).
 * - Cada 7 niveles hay jefes: los de hito y los finales de cualquier mundo, al azar. Uno al principio y uno más cada
 *   140 niveles (hasta 6), nunca más de tres a la vez en pantalla (sim/bosses.ts `MAX_CYCLE_BOSSES`); se reparten la
 *   vida (sim/bosses.ts `spawnCycleBoss`). Desde el nivel 21 salen en su vuelta 1 (vida +25 % y ataques
 *   avanzados), sin pasar de ahí.
 */
const STAGES = Object.values(WORLD_STAGES);
/** Nivel de partida con que se juega el altar (la dureza la marca el avance, `ISLAND_PROGRESS` + nivel). */
export const ISLAND_RUN_LEVEL = 20;

const mix = (a: number, b: number) => {
  let h = Math.imul(a * 374761393 + b * 668265263, 1274126177);
  h ^= h >>> 13;
  return Math.abs(Math.imul(h, 1103515245)) >>> 0;
};

export interface IslandLevel {
  stage: StageDef;
  bosses: { id: string; round: number }[];
}

export function islandLevel(level: number): IslandLevel {
  const stage = STAGES[mix(level, 1) % STAGES.length];
  const bosses: { id: string; round: number }[] = [];
  if (level % 7 === 0) {
    const count = 1 + Math.min(5, Math.floor(level / 140));
    const round = Math.min(1, Math.floor(level / 21));
    for (let i = 0; i < count; i++) {
      const from = STAGES[mix(level, 10 + i) % STAGES.length];
      const id = mix(level, 20 + i) % 3 === 0 ? from.worldBoss : from.cycleBoss;
      if (id) bosses.push({ id, round });
    }
  }
  return { stage, bosses };
}
