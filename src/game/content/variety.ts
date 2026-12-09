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

export type RunEventKind = 'meteors' | 'eclipse';

export const RUN_EVENT_NAMES: Record<RunEventKind, string> = {
  meteors: '¡Lluvia de meteoritos!',
  eclipse: '¡Eclipse! Llegan élites',
};

/**
 * Sucesos: uno de cada tipo por partida, en un segundo (real) al azar de su ventana, separados al menos `gap` s. La
 * lluvia de meteoritos cae hacia la mitad de la partida; el eclipse, en cualquier momento entre los minutos 3 y 13.
 */
export const RUN_EVENTS: { windows: Record<RunEventKind, { from: number; to: number }>; gap: number } = {
  windows: { meteors: { from: 5 * 60, to: 10 * 60 }, eclipse: { from: 3 * 60, to: 13 * 60 } },
  gap: 90,
};

/**
 * Lluvia de meteoritos: `duration` s, uno cada `every` s cerca del jugador (dentro de `spread` px), con `warn` s de aviso.
 * Dañan al jugador (× daño de los enemigos) y a los enemigos (× vida de los enemigos): pueden servir de arma.
 */
export const METEORS = { duration: 10, every: 0.45, spread: 150, warn: 1.3, radius: 24, damage: 14, enemyDamage: 40 };

/** Eclipse: `duration` s de oscuridad con más enemigos y `elites` élites (con rasgo). */
export const ECLIPSE = { duration: 20, elites: 3, density: 1.3, vision: 150 };

// ── 3. Santuarios ───────────────────────────────────────────────────────────────────────────────

/**
 * Santuarios por partida: uno en cada tramo igual entre `from` y `to` (s reales; nunca en el primer minuto), a `distance`
 * px del jugador. Duran `duration` s y se activan en cuanto el jugador entra en su círculo (`radius`). Los huecos extra
 * (`rare`) solo se ofrecen con su propia probabilidad en cada santuario y una vez por partida.
 */
export const SHRINES = { count: 4, from: 75, to: 14 * 60, duration: 45, distance: 130, radius: 24 };

export interface ShrineOffer {
  id: string;
  name: string;
  /** Lo que se gana y lo que cuesta. */
  text: string;
  /** Solo para huecos y objetos raros: probabilidad de que se ofrezca en cada santuario (una vez por partida). */
  rare?: number;
}

export const SHRINE_OFFERS: ShrineOffer[] = [
  { id: 'arsenal', name: 'Pacto de sangre', text: 'Un arma nueva al azar que no ocupa hueco, pero −20 % de vida máxima.' },
  { id: 'cursed', name: 'Cofre maldito', text: 'Un cofre dorado ahora, pero +15 % de maldición (enemigos más duros) el resto de la partida.' },
  { id: 'offering', name: 'Ofrenda', text: 'Entrega la mitad del oro de la partida a cambio de un cofre dorado.' },
  { id: 'wisdom', name: 'Sabiduría prohibida', text: 'Sube 2 niveles al momento, pero −10 % de vida máxima.' },
  { id: 'wind', name: 'Viento veloz', text: '+20 % de velocidad, pero −10 % de área de las armas.' },
  { id: 'spring', name: 'Fuente sagrada', text: 'Cura toda la vida y +15 % de vida máxima, pero −10 % de daño.' },
  { id: 'glass', name: 'Cañón de cristal', text: '+30 % de daño, pero −25 % de vida máxima.' },
  { id: 'iron', name: 'Piel de hierro', text: '+2 de armadura, pero −10 % de velocidad.' },
  { id: 'haste', name: 'Pulso acelerado', text: 'Las armas atacan un 15 % más rápido, pero −15 % de vida máxima.' },
  { id: 'cadence', name: 'Ritmo de guerra', text: 'Las armas atacan un 20 % más rápido, pero −10 % de daño.' },
  { id: 'bulwark', name: 'Coraza de roble', text: '+1 de armadura y +10 % de vida máxima, pero −10 % de velocidad.' },
  { id: 'reach', name: 'Alcance largo', text: '+20 % de área, pero −10 % de velocidad de proyectiles.' },
  { id: 'treasure', name: 'Tesoro escondido', text: 'Ganas 5000 de oro al momento, pero +10 % de maldición.' },
  { id: 'eye', name: 'Ojo certero', text: '+10 % de probabilidad de crítico, pero −10 % de vida máxima.' },
  { id: 'might', name: 'Filo afilado', text: '+15 % de daño, pero −10 % de vida máxima.' },
  { id: 'vigor', name: 'Sangre vigorosa', text: '+25 % de vida máxima, pero −15 % de daño.' },
  { id: 'regen', name: 'Aliento vital', text: '+2 de regeneración por segundo, pero −10 % de área.' },
  { id: 'bonuspassive', name: 'Libro antiguo', text: 'Eliges una pasiva extra que no ocupa hueco en tu inventario.' },
  { id: 'bonusweapon', name: 'Arsenal oculto', text: 'Eliges un arma nueva que no ocupa hueco en tu inventario.', rare: 0.07 },
  { id: 'bonusevo', name: 'Pergamino de evolución', text: 'Eliges una evolución cualquiera: se añade en un hueco extra, sin necesitar el arma ni sus pasivas.', rare: 0.02 },
  { id: 'thirst', name: 'Sed de sangre', text: 'Recuperas un 3 % del daño causado como vida, pero −10 % de velocidad.' },
  { id: 'fever', name: 'Fiebre del oro', text: '+40 % de oro, pero +10 % de maldición.' },
  { id: 'scholar', name: 'Mente aguda', text: '+25 % de experiencia, pero −15 % de área.' },
  { id: 'phoenix', name: 'Pluma de fénix', text: 'Una resurrección extra, pero −20 % de vida máxima.' },
  { id: 'magnet', name: 'Imán antiguo', text: '+60 % de radio de recogida, pero −10 % de daño.' },
  { id: 'volley', name: 'Andanada', text: '+1 proyectil en cada arma, pero −20 % de daño.' },
  { id: 'echo', name: 'Eco duradero', text: '+25 % de duración de los efectos, pero −15 % de velocidad de proyectiles.' },
  { id: 'bloom', name: 'Savia viva', text: '+1,5 de vida por segundo, pero −10 % de daño.' },
  { id: 'tithe', name: 'Diezmo', text: '+2 repeticiones de opciones al subir de nivel, pero −15 % de experiencia.' },
  { id: 'slotweapon', name: 'Hueco de arma', text: 'Un séptimo hueco para armas el resto de la partida.', rare: 0.12 },
  { id: 'slotpassive', name: 'Hueco de pasiva', text: 'Un séptimo hueco para pasivas el resto de la partida.', rare: 0.12 },
];

export const SHRINE_BY_ID = new Map(SHRINE_OFFERS.map((o) => [o.id, o]));

// ── 5. Variantes de los jefes del escenario ─────────────────────────────────────────────────────

/**
 * Cada jefe del escenario puede salir enfurecido (más rápido, ataca más a menudo, más vida y mejor botín) o con escolta
 * (veteranos del escenario a su alrededor). Probabilidades de cada variante (antes 0,25 cada una). Para que no se
 * encadenen, tras un jefe con variante (o mientras siga vivo uno) el siguiente sale siempre normal.
 */
export const BOSS_VARIANTS = {
  enraged: { chance: 0.17, speed: 1.3, cooldown: 0.6, hp: 1.2, gold: 2 },
  escort: { chance: 0.17, count: 6, distance: 34 },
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
 * - Saltarín: si se aleja y sale de la pantalla, cada `blinkEvery` s reaparece junto a su borde (nunca a la vista).
 * - Sanador: cada `healEvery` s cura a los enemigos cercanos `heal` de su vida máxima.
 */
export const TRAITS = {
  armored: 0.35,
  splits: 3,
  puddleEvery: 1.2,
  puddle: { radius: 16, life: 4, damage: 0.6 },
  blinkEvery: 4,
  healEvery: 2,
  heal: 0.08,
  healRadius: 90,
};

// ── 10. Rachas y furia ──────────────────────────────────────────────────────────────────────────

/**
 * Cada vez que se llega a las bajas seguidas que piden la furia (recibir daño reinicia la racha) se activa durante `duration` s:
 * `might` × daño y `speed` × velocidad, además de inmunidad al daño. Las bajas hechas durante la furia no cuentan.
 * Las bajas que piden crecen por tramos de minuto real: `kills` hasta el minuto `steps[0].from`, luego `steps[i].kills`.
 * Cada furia encadenada en la misma racha dura `chain` × `duration` más que la anterior (la 2.ª, +10 %; la 3.ª, +20 %…),
 * hasta `chainMax` veces la duración base.
 */
export const FURY = {
  kills: 250,
  steps: [
    { from: 4, kills: 300 },
    { from: 7, kills: 350 },
  ],
  duration: 6,
  chain: 0.1,
  chainMax: 2,
  might: 1.5,
  speed: 1.2,
};
