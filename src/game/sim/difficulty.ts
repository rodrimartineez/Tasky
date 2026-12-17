import type { RunConfig } from './types';

/**
 * Dificultad por nivel. Se suma a la escalada por minutos de cada partida.
 *
 * El nivel solo sube al superar uno (llegar al minuto 15), así que la curva marca el ritmo de avance: la dureza del
 * nivel L es la «frontera» medida para un jugador que cumple ~100 % de sus hábitos en su día L (la dificultad más
 * alta con la que aún llega al minuto 15). Así ese jugador supera de media un nivel al día, y quien cumple menos
 * avanza más despacio porque sus mejoras crecen más despacio. Sin techo, pero cada vez más despacio.
 *
 * Todo se expresa con un único factor de dureza H (vida de los enemigos ×H). El daño sube un tercio (1 + (H−1)/3) y la
 * densidad de aparición depende de H, no del número de nivel: así la frontera medida vale para cualquier nivel,
 * mundo o estudio de equilibrio.
 */
export const DIFFICULTY = {
  /** Dureza del nivel L: base·(1 + L/scale)^exp. */
  base: 0.716,
  scale: 47.2,
  exp: 0.84,
  /**
   * Refuerzo de los niveles altos (08/12/2026): en el nivel 35 un jugador real ya tenía todas las evoluciones hacia el
   * minuto 9 y mataba élites en ~5 s y jefes en ~30 s. Vale 1 en el nivel 1 (la frontera medida no cambia) y crece:
   * ×1,09 en el 10, ×1,34 en el 35 y ×1,95 en el 100.
   */
  ramp: 90,
  rampExp: 0.9,
  /** Densidad de aparición: crece con la dureza hasta un techo (el límite real es el rendimiento). */
  densityA: 0.004,
  densityMax: 1.3,
};

/** Dureza de un nivel (sin modalidad): la curva medida por el refuerzo de los niveles altos. */
export const levelHp = (level: number) =>
  DIFFICULTY.base *
  Math.pow(1 + Math.max(1, level) / DIFFICULTY.scale, DIFFICULTY.exp) *
  Math.pow(1 + (Math.max(1, level) - 1) / DIFFICULTY.ramp, DIFFICULTY.rampExp);

/** El daño sube un tercio de lo que sube la vida al endurecer (y baja igual que ella al suavizar). */
const damageFor = (hp: number) => (hp >= 1 ? 1 + (hp - 1) / 3 : hp);
/**
 * Densidad según la dureza: equivale a +0,4 % por cada nivel de la curva anterior (con la que se midió
 * la frontera), hasta ×1,3.
 */
const densityFor = (hp: number) =>
  hp <= 1 ? 1 : Math.min(DIFFICULTY.densityMax, 1 + DIFFICULTY.densityA * Math.pow((hp - 1) / 0.012, 1 / 0.86));

/** Multiplicador de la partida: el explícito (mundo de la partida, estudios de equilibrio). */
const scaleOf = (config: RunConfig) => config.difficultyScale ?? 1;

/** Dureza, daño y densidad de los enemigos de una partida por su nivel y mundo (sin la escalada por minutos). */
export const runHp = (config: RunConfig) => levelHp(config.level) * scaleOf(config);
export const runDamage = (config: RunConfig) =>
  damageFor(levelHp(config.level) * scaleOf(config));
export const runDensity = (config: RunConfig) => densityFor(runHp(config));
