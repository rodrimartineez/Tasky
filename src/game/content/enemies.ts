import { WORLD_ENEMIES } from './worlds';

/** Enemigos por id. El comportamiento (`ai`) vive en sim/world.ts. */
export const ENEMY_BY_ID = new Map(WORLD_ENEMIES.map((e) => [e.id, e]));
