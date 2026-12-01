import type { Stats } from '../sim/types';

/**
 * Variedad de las partidas (01/12/2026): un modificador por partida, sucesos por sorpresa, santuarios, variantes de los
 * jefes del escenario, rasgos de los élites y la furia de las rachas. La lógica está en sim/variety.ts; solo se activa
 * en las partidas reales (`RunConfig.variety`), así los estudios de equilibrio siguen siendo comparables.
 */

// ── 1. Modificadores de partida ─────────────────────────────────────────────────────────────────

export interface RunModifier {
  id: string;
  name: string;
  /** Riesgo y recompensa, tal como se le explica al jugador. */
  text: string;
  /** Cambios en las estadísticas del personaje al empezar. */
  stats?: (s: Stats) => void;
  /** Multiplicadores de los enemigos: vida, daño, velocidad y tamaño. */
  enemyHp?: number;
  enemyDamage?: number;
  enemySpeed?: number;
  enemySize?: number;
  /** Multiplicador del ritmo de aparición. */
  density?: number;
  /** Multiplicador del oro de las monedas. */
  gold?: number;
  /** Empieza con un cofre a los pies. */
  chest?: boolean;
  /** Radio de visión (px del mundo alrededor del jugador) con niebla. */
  fog?: number;
}

export const MODIFIERS: RunModifier[] = [
  { id: 'bloodmoon', name: 'Luna de sangre', text: 'Los enemigos hacen un 30 % más de daño, pero sueltan un 50 % más de oro.', enemyDamage: 1.3, gold: 1.5 },
  {
    id: 'fog',
    name: 'Niebla',
    text: 'Ves mucho menos a tu alrededor, pero ganas un 25 % más de experiencia.',
    fog: 120,
    stats: (s) => void (s.growth *= 1.25),
  },
  { id: 'blessing', name: 'Bendición', text: 'Empiezas con un cofre, pero los enemigos tienen un 15 % más de vida.', chest: true, enemyHp: 1.15 },
  { id: 'swarm', name: 'Enjambre', text: 'Salen un 40 % más de enemigos, pero tienen un 25 % menos de vida.', density: 1.4, enemyHp: 0.75 },
  {
    id: 'glass',
    name: 'Cañón de cristal',
    text: 'Haces un 30 % más de daño, pero tienes un 30 % menos de vida.',
    stats: (s) => {
      s.might *= 1.3;
      s.maxHp *= 0.7;
    },
  },
  {
    id: 'giants',
    name: 'Gigantes',
    text: 'Los enemigos son más grandes y tienen un 40 % más de vida, pero ganas un 35 % más de experiencia.',
    enemyHp: 1.4,
    enemySize: 1.25,
    stats: (s) => void (s.growth *= 1.35),
  },
  {
    id: 'frenzy',
    name: 'Frenesí',
    text: 'Los enemigos son un 20 % más rápidos, pero tú también corres un 15 % más.',
    enemySpeed: 1.2,
    stats: (s) => void (s.moveSpeed *= 1.15),
  },
];

export const MODIFIER_BY_ID = new Map(MODIFIERS.map((m) => [m.id, m]));

// ── 2. Sucesos por sorpresa ─────────────────────────────────────────────────────────────────────

export type RunEventKind = 'meteors' | 'stampede' | 'eclipse' | 'merchant';

export const RUN_EVENT_NAMES: Record<RunEventKind, string> = {
  meteors: '¡Lluvia de meteoritos!',
  stampede: '¡Estampida!',
  eclipse: '¡Eclipse! Llegan élites',
  merchant: '¡Un mercader! Acércate para comprar un cofre',
};

/** Sucesos por partida, en tramos iguales entre los minutos `from` y `to` (reales), sin repetir tipo. */
export const RUN_EVENTS = { count: 3, from: 5, to: 50 };

/**
 * Lluvia de meteoritos: `duration` s, uno cada `every` s cerca del jugador (dentro de `spread` px), con `warn` s de aviso.
 * Dañan al jugador (× daño de los enemigos) y a los enemigos (× vida de los enemigos): pueden servir de arma.
 */
export const METEORS = { duration: 10, every: 0.45, spread: 150, warn: 1.3, radius: 24, damage: 14, enemyDamage: 40 };

/** Estampida: una fila de enemigos muy rápidos cruza la pantalla en línea recta, con un hueco para esquivarla. */
export const STAMPEDE = { count: 22, speed: 5, width: 300, gap: 46 };

/** Eclipse: `duration` s de oscuridad con más enemigos y `elites` élites (con rasgo). */
export const ECLIPSE = { duration: 20, elites: 3, density: 1.3, vision: 150 };

/** Mercader: se queda `duration` s; quedarse `hold` s a su lado (radio `radius`) compra un cofre si llega el oro. */
export const MERCHANT = { duration: 22, distance: 110, radius: 22, hold: 1, price: 30, perMinute: 8 };

// ── 3. Santuarios ───────────────────────────────────────────────────────────────────────────────

/** Santuarios por partida, en tramos entre `from` y `to` (s reales); duran `duration` s; se activan quedándose `hold` s. */
export const SHRINES = { count: 2, from: 6, to: 40, duration: 45, distance: 130, radius: 24, hold: 2 };

export interface ShrineOffer {
  id: string;
  name: string;
  /** Lo que se gana y lo que cuesta. */
  text: string;
}

export const SHRINE_OFFERS: ShrineOffer[] = [
  { id: 'arsenal', name: 'Pacto de sangre', text: 'Un arma nueva al azar, pero −20 % de vida máxima.' },
  { id: 'cursed', name: 'Cofre maldito', text: 'Un cofre dorado ahora, pero +15 % de maldición (enemigos más duros) el resto de la partida.' },
  { id: 'offering', name: 'Ofrenda', text: 'Entrega la mitad del oro de la partida a cambio de un cofre dorado.' },
  { id: 'wisdom', name: 'Sabiduría prohibida', text: 'Sube 2 niveles al momento, pero −10 % de vida máxima.' },
  { id: 'wind', name: 'Viento veloz', text: '+20 % de velocidad, pero −10 % de área de las armas.' },
  { id: 'spring', name: 'Fuente sagrada', text: 'Cura toda la vida y +15 % de vida máxima, pero −10 % de daño.' },
];

export const SHRINE_BY_ID = new Map(SHRINE_OFFERS.map((o) => [o.id, o]));

// ── 5. Variantes de los jefes del escenario ─────────────────────────────────────────────────────

/**
 * Cada jefe del escenario puede salir enfurecido (más rápido, ataca más a menudo, más vida y mejor botín) o con escolta
 * (veteranos del escenario a su alrededor). Probabilidades de cada variante.
 */
export const BOSS_VARIANTS = {
  enraged: { chance: 0.25, speed: 1.3, cooldown: 0.6, hp: 1.2, gold: 2 },
  escort: { chance: 0.25, count: 6, distance: 34 },
};

// ── 6. Rasgos de los élites ─────────────────────────────────────────────────────────────────────

export type EliteTrait = 'armored' | 'splitter' | 'puddles' | 'blink' | 'healer';

export const ELITE_TRAITS: Record<EliteTrait, { name: string; color: number }> = {
  armored: { name: 'Acorazado', color: 0x9fb4c8 },
  splitter: { name: 'Divisible', color: 0xff9f3a },
  puddles: { name: 'Charcos', color: 0x7fd94a },
  blink: { name: 'Saltarín', color: 0xb58cff },
  healer: { name: 'Sanador', color: 0x5ee08a },
};

/**
 * - Acorazado: escudo frontal; lo que le golpea de frente (empujándolo lejos del jugador) solo hace `armored` del daño.
 * - Divisible: al morir se parte en `splits` veteranos.
 * - Charcos: deja un charco dañino cada `puddleEvery` s.
 * - Saltarín: cada `blinkEvery` s se teletransporta junto al jugador.
 * - Sanador: cada `healEvery` s cura a los enemigos cercanos `heal` de su vida máxima.
 */
export const TRAITS = {
  armored: 0.35,
  splits: 3,
  puddleEvery: 1.2,
  puddle: { radius: 16, life: 4, damage: 0.6 },
  blinkEvery: 4,
  blinkDistance: 70,
  healEvery: 2,
  heal: 0.08,
  healRadius: 90,
};

// ── 10. Rachas y furia ──────────────────────────────────────────────────────────────────────────

/**
 * Las bajas llenan la barra de furia: hacen falta las bajas de `seconds` segundos al ritmo medio de la partida (como
 * poco, `kills`), que se vacían a `decay` por segundo; llena, da `duration` s de furia: `might` × daño y `speed` ×
 * velocidad. Recibir daño la vacía.
 */
export const FURY = { kills: 40, seconds: 25, decay: 0.06, duration: 6, might: 1.5, speed: 1.2 };
