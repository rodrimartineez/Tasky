import { WORLD_STAGES } from './worlds';

/** Escenarios por id: los seis mundos de elemento. */
export const STAGE_BY_ID = new Map(Object.values(WORLD_STAGES).map((s) => [s.id, s]));
