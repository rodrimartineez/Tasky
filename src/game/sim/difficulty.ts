import type { RunConfig } from './types';

/**
 * Dureza entre partidas (se multiplica por la escalada por minutos de cada partida, sim/core.ts `RAMP`, que no cambia).
 *
 * Todo se expresa con un único factor de dureza H (vida de los enemigos ×H). El daño sube un tercio (1 + (H−1)/3) y la
 * densidad de aparición depende de H. H sale del avance total del jugador (`progress`: 21·mundo + nivel; en la Isla
 * del Infinito, 126 + 1,25·nivel), no del número de nivel de cada mundo: así la curva es una sola, sin dientes de sierra.
 *
 * Equilibrio del 2026-12-17 (docs/ROADMAP_JUEGO.md): la curva sigue al poder de un jugador típico en el día en que
 * llega a cada nivel (mejoras de ADN y forma de la bestia), medido con el bot como «frontera» (la dureza más alta con
 * la que gana la mitad de las veces). Cada nivel normal queda a ~75–80 % de esa frontera: se gana casi siempre, pero
 * hay que jugar bien.
 */
export const DIFFICULTY = {
  /** Dureza del avance A: base·(1 + A/scale)^exp. */
  base: 1,
  scale: 10,
  exp: 0.42,
  /** Densidad de aparición: crece con la dureza hasta un techo (el límite real es el rendimiento). */
  densityA: 0.004,
  densityMax: 1.3,
};

/** Niveles de cada mundo y avance con que empieza la Isla del Infinito (los seis mundos completos). */
const WORLD_LEVELS = 21;
const ISLAND_PROGRESS = 6 * WORLD_LEVELS;
const ISLAND_STEP = 1.25;

/** Avance total del nivel `level` del mundo número `world` (0 = el primero). */
export const progressOf = (world: number, level: number) => WORLD_LEVELS * Math.max(0, Math.floor(world)) + level;
/**
 * Avance de un nivel del altar de la Isla del Infinito: sigue tras los seis mundos y cada nivel cuenta 1,25: el poder del
 * jugador sigue creciendo con el ADN de años de hábitos, y así el altar no se vuelve fácil.
 */
export const islandProgress = (level: number) => ISLAND_PROGRESS + ISLAND_STEP * level;

/** Dureza de un avance (sin modificadores de partida). */
export const levelHp = (progress: number) => DIFFICULTY.base * Math.pow(1 + Math.max(1, progress) / DIFFICULTY.scale, DIFFICULTY.exp);

/** El daño sube un tercio de lo que sube la vida al endurecer (y baja igual que ella al suavizar). */
const damageFor = (hp: number) => (hp >= 1 ? 1 + (hp - 1) / 3 : hp);
/** Densidad según la dureza, hasta ×1,3. */
const densityFor = (hp: number) =>
  hp <= 1 ? 1 : Math.min(DIFFICULTY.densityMax, 1 + DIFFICULTY.densityA * Math.pow((hp - 1) / 0.012, 1 / 0.86));

/** Multiplicador de la partida: el explícito (mundo y bestia de la partida, estudios de equilibrio). */
const scaleOf = (config: RunConfig) => config.difficultyScale ?? 1;

/** Dureza, daño y densidad de los enemigos de una partida por su avance (sin la escalada por minutos). */
export const runHp = (config: RunConfig) => levelHp(config.progress ?? config.level) * scaleOf(config);
export const runDamage = (config: RunConfig) => damageFor(runHp(config));
export const runDensity = (config: RunConfig) => densityFor(runHp(config));
