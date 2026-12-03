import type { WeaponDef, WeaponStats } from '../sim/types';

/**
 * Evoluciones de armas: las recetas de la referencia del género, sin inventar ninguna. Un arma al nivel máximo más lo
 * que pida su receta se convierte, al abrir el siguiente cofre, en su versión evolucionada: ocupa el mismo hueco,
 * hereda el comportamiento del arma base (`evolvedFrom`, salvo que sim/weapons.ts tenga uno propio con su id) y no
 * tiene más niveles. Recetas:
 * - `passives`: pasivas necesarias; a cualquier nivel salvo con `maxed` (al máximo) o `level` (a ese nivel).
 * - `union`: segunda arma (o evolución), también al máximo, que se fusiona con la primera (libera su hueco).
 * El Atún Cambiante evoluciona aparte (sin pasiva, eligiendo forma: sim/upgrades.ts).
 * No importa de `weapons.ts` (que sí las importa a ellas) para evitar un ciclo.
 */
export interface EvolutionDef {
  /** Arma base que evoluciona. */
  weapon: string;
  passives: string[];
  /** Las pasivas tienen que estar a su nivel máximo. */
  maxed?: boolean;
  /** Nivel que tienen que tener las pasivas (en lugar del máximo). */
  level?: number;
  /** Arma que se fusiona con la base (las dos al nivel máximo). */
  union?: string;
  def: WeaponDef;
}

type Recipe = { passives?: string[]; maxed?: boolean; level?: number; union?: string };

const s = (stats: Partial<WeaponStats>): WeaponStats => ({ damage: 0, cooldown: 1, amount: 1, pierce: 999, area: 0, speed: 0, duration: 0, knockback: 0, ...stats });

function evolution(
  weapon: string,
  recipe: string | Recipe,
  def: Omit<WeaponDef, 'base' | 'levels' | 'evolvedFrom'>,
  base: Partial<WeaponStats>,
): EvolutionDef {
  const r: Recipe = typeof recipe === 'string' ? { passives: [recipe] } : recipe;
  return {
    weapon,
    passives: r.passives ?? [],
    ...(r.maxed ? { maxed: true } : {}),
    ...(r.level ? { level: r.level } : {}),
    ...(r.union ? { union: r.union } : {}),
    def: { ...def, evolvedFrom: weapon, base: s(base), levels: [] },
  };
}

export const EVOLUTIONS: EvolutionDef[] = [
  evolution(
    'whip',
    'oakheart',
    { id: 'galewhip', name: 'Látigo de Sangre', description: 'Latigazos de sangre con críticos que te curan.', icon: 'w_galewhip', proj: 'x_galewhip', crit: 0.1 },
    { damage: 80, cooldown: 0.9, amount: 2, area: 100, duration: 0.25, knockback: 50 },
  ),
  evolution(
    'spark',
    'hourglass',
    { id: 'constellation', name: 'Varita Sagrada', description: 'Lanza tres estrellas que rebotan seis veces, cada vez más fuertes: cada rebote traza una línea de constelación y deja un destello, y el último estalla en una supernova.', icon: 'w_constellation', proj: 'x_constellation', interval: 0.12 },
    { damage: 30, cooldown: 1.6, amount: 3, pierce: 6, area: 6, speed: 210, duration: 3, knockback: 25 },
  ),
  evolution(
    'lance',
    'feather',
    {
      id: 'dawnlance',
      name: 'Colmena Estallante',
      description: 'Un enjambre de aguijones que sale en ocho direcciones y luego persigue a los enemigos más cercanos; basta con dos para que el enemigo estalle, y cada estallido suelta aguijones nuevos en cadena.',
      icon: 'w_hive',
      proj: 'x_hivesting',
      color: 0xffd24a,
      interval: 0.05,
    },
    { damage: 20, cooldown: 0.8, amount: 5, pierce: 1, area: 34, speed: 300, duration: 1.4, knockback: 8 },
  ),
  evolution(
    'axe',
    'lens',
    {
      id: 'deathspiral',
      name: 'Prensa de Runas',
      description: 'Dos bloques de runas se lanzan desde lados opuestos y arrastran a los enemigos hasta juntarse sobre ellos: los aplastan en un punto, con un daño mucho mayor, y los dejan amontonados.',
      icon: 'w_press',
      proj: 'x_press',
      color: 0x8afff0,
    },
    { damage: 55, cooldown: 1.6, amount: 2, pierce: 999, area: 14, speed: 0, duration: 0.55, knockback: 0 },
  ),
  evolution(
    'boomerang',
    'clover',
    {
      id: 'scythe',
      name: 'Gran Jackpot',
      description: 'Dados de oro que se reparten por toda la pantalla, pegan más y hacen críticos; si en una tirada salen tres caras iguales o dos seises, llueven monedas sobre toda la pantalla.',
      icon: 'w_jackpot',
      proj: 'x_golddie',
      color: 0xffd75e,
      crit: 0.1,
    },
    { damage: 50, cooldown: 1.2, amount: 5, area: 32, duration: 0.5, knockback: 35 },
  ),
  evolution(
    'orbs',
    'candle',
    { id: 'eclipse', name: 'Ritos Impíos', description: 'Los libros ya no dejan de girar nunca.', icon: 'w_eclipse', proj: 'x_eclipse' },
    { damage: 48, cooldown: 3, amount: 4, area: 51, speed: 5.1, duration: 4, knockback: 50 },
  ),
  evolution(
    'firewand',
    'whetstone',
    {
      id: 'hellfire',
      name: 'Sendero Volcánico',
      description: 'La chispa corre más, recorre el reguero tres veces y deja tras de sí ríos de lava que siguen quemando un rato.',
      icon: 'w_volcano',
      color: 0xff5a1f,
    },
    // Largo (`pierce`) = el de la Mecha Detonante al nivel máximo; su área es propia (no hereda las mejoras de la base).
    { damage: 34, cooldown: 1.6, amount: 3, pierce: 40, area: 24, speed: 330, duration: 8, knockback: 22 },
  ),
  evolution(
    'ember',
    'herb',
    { id: 'pyre', name: 'Engullealmas', description: 'Un aura enorme que te cura con cada golpe.', icon: 'w_pyre', color: 0x9b5cff },
    { damage: 36, cooldown: 0.7, area: 90, knockback: 18 },
  ),
  evolution(
    'cloud',
    'lodestone',
    { id: 'plague', name: 'Brebaje Santo', description: 'Charcos que crecen y te siguen allá donde vas.', icon: 'w_plague', proj: 'x_plague', interval: 0.3 },
    { damage: 256, cooldown: 5.5, amount: 4, area: 40, duration: 4.5 },
  ),
  evolution(
    'ricochet',
    'scales',
    {
      id: 'luckyblades',
      name: 'Bastión Prismático',
      description: 'Diez prismas giran sin parar a tu alrededor, apartan un poco a quien los toca (así los élites no entran en el círculo), cortan sus embestidas y parten en tres cada proyectil que reflejan (luego necesitan un instante para recargarse); cada poco, sueltan un pulso de luz.',
      icon: 'w_bastion',
      color: 0xd8b8ff,
    },
    { damage: 30, cooldown: 1.6, amount: 10, area: 34, duration: 1.6, knockback: 16 },
  ),
  evolution(
    'storm',
    'horn',
    { id: 'tempest', name: 'Tormenta Eléctrica', description: 'Cada rayo cae dos veces y luego salta a los dos enemigos más cercanos.', icon: 'w_tempest', color: 0xe3b8ff },
    { damage: 195, cooldown: 2.6, amount: 5, area: 80 },
  ),
  evolution(
    'pentagram',
    'tome',
    { id: 'fullmoon', name: 'Luna Preciosa', description: 'Borra a los enemigos normales en pantalla, daña a élites y jefes, y te entrega toda la experiencia.', icon: 'w_fullmoon', color: 0xfff2b0 },
    { damage: 700, cooldown: 40, area: 260 },
  ),
  evolution(
    'mana',
    'skull',
    { id: 'cataract', name: 'Himno Estelar', description: 'Una columna enorme que arrastra hacia su centro a lo que la rodea y ralentiza para siempre a quien golpea; al apagarse implosiona y castiga con fuerza a todo lo que ha quedado atrapado.', icon: 'w_cataract', proj: 'x_cataract' },
    { damage: 100, cooldown: 3, area: 48, duration: 2.5 },
  ),
  evolution(
    'clock',
    { passives: ['silverring', 'goldring'], maxed: true },
    {
      id: 'eternal',
      name: 'Fin de los Tiempos',
      description: 'Dos manecillas enormes, una en cada sentido, barren y congelan; cada tercera vuelta da la campanada: todo lo congelado en pantalla se hace añicos y recuperas un poco de vida.',
      icon: 'w_eternal',
    },
    { damage: 70, cooldown: 1.6, amount: 2, area: 110, duration: 2 },
  ),
  evolution(
    'laurel',
    { passives: ['medalleft', 'medalright'], maxed: true },
    { id: 'thornmail', name: 'Sudario Carmesí', description: 'Cuatro cargas que se recargan rápido; ningún golpe te quita más de 8 de vida y cada carga gastada estalla devolviendo el daño.', icon: 'w_thornmail', color: 0xff5a6a },
    { cooldown: 4.5, amount: 4, area: 55, knockback: 30 },
  ),
  evolution(
    'vento',
    { union: 'galewhip' },
    { id: 'galedance', name: 'Vendaval Carmesí', description: 'Tajos delante y un círculo de cortes a tu alrededor; sus críticos curan y estallan.', icon: 'w_galedance', proj: 'x_galedance', interval: 0.05, crit: 0.05 },
    { damage: 32, cooldown: 1.5, amount: 8, area: 110, duration: 0.4, knockback: 5 },
  ),
  evolution(
    'victory',
    { passives: ['puzzlebox'], maxed: true },
    { id: 'sole', name: 'Solución Única', description: 'Cada 20 s, una galaxia arrasa la pantalla durante 10 s y te vuelve intocable.', icon: 'w_sole', color: 0x8f7bff },
    { damage: 32, cooldown: 20, area: 400, duration: 10 },
  ),
  evolution(
    'misspell',
    { passives: ['puzzlebox'], maxed: true },
    { id: 'muspell', name: 'Anillo Infernal', description: 'Un anillo de llamas lentas sale en todas direcciones a tu alrededor, de corto alcance. Prenden a los enemigos: el fuego salta de uno a otro y cada enemigo que muere ardiendo estalla en una erupción que prende a todo lo que tiene cerca.', icon: 'w_muspell', proj: 'x_ashflame' },
    { damage: 60, cooldown: 1.3, amount: 14, area: 14, speed: 90, duration: 0.55, knockback: 2 },
  ),
  evolution(
    'phaser',
    { passives: ['hourglass'], maxed: true },
    { id: 'photonstorm', name: 'Tormenta de Fotones', description: 'Cada disparo es una estrella de seis haces de colores que cruzan al enemigo elegido en todas las direcciones y estallan en un destello en su centro; la suerte puede multiplicar las estrellas.', icon: 'w_photonstorm', interval: 0.15 },
    { damage: 36, cooldown: 3, amount: 4, area: 6, knockback: 2 },
  ),
  evolution(
    'wraith',
    { passives: ['tiramisu'], maxed: true },
    {
      id: 'legion',
      name: 'Legión de Ánimas',
      description: 'Más ánimas, que poseen más tiempo y saltan más lejos; cada poseído que cae se alza como un espectro aliado que persigue y aterra enemigos.',
      icon: 'w_legion',
      color: 0xc9a0ff,
      interval: 0.1,
    },
    { damage: 30, cooldown: 3, amount: 3, pierce: 4, area: 90, speed: 160, duration: 4 },
  ),
  evolution(
    'ammo',
    { passives: ['feather'], maxed: true },
    { id: 'gunastrophe', name: 'Lluvia de Plomo', description: 'Una descarga de diez postas rebota por la pantalla: cada rebote contra un borde las divide en dos y las hace más fuertes, hasta llenarlo todo de plomo.', icon: 'w_gunastrophe', proj: 'x_slug' },
    { damage: 24, cooldown: 1.8, amount: 1, pierce: 3, area: 6, speed: 200, duration: 3.2, knockback: 5 },
  ),
  evolution(
    'chain',
    'horn',
    { id: 'judgement', name: 'Juicio en Cadena', description: 'Cada salto del rayo se bifurca en dos y sus golpes son a menudo críticos.', icon: 'w_judgement', color: 0xfff0a0, crit: 0.1 },
    { damage: 34, cooldown: 1, amount: 2, pierce: 12, area: 80, knockback: 6 },
  ),
  evolution(
    'quake',
    'scales',
    { id: 'sunquake', name: 'Cataclismo Solar', description: 'Ondas enormes que aturden; al llegar a su borde estallan columnas de luz.', icon: 'w_sunquake', color: 0xffe08a, interval: 0.3 },
    { damage: 80, cooldown: 2.3, amount: 3, area: 90, duration: 0.4, knockback: 75 },
  ),
  evolution(
    'vortex',
    'lodestone',
    { id: 'eventhorizon', name: 'Horizonte de Sucesos', description: 'Vórtices que lo engullen todo, también la experiencia, y acaban en una implosión devastadora.', icon: 'w_eventhorizon', color: 0xff7ac3 },
    { damage: 24, cooldown: 3.5, amount: 2, area: 60, speed: 160, duration: 3 },
  ),
];

/** Evolución de cada arma (también de la segunda arma de una fusión). */
export const EVOLUTION_BY_WEAPON = new Map<string, EvolutionDef>(
  EVOLUTIONS.flatMap((e) => (e.union ? [[e.weapon, e] as const, [e.union, e] as const] : [[e.weapon, e] as const])),
);

/** Nivel que tiene que tener cada pasiva de la receta (`max` = su nivel máximo). */
export const passiveLevelNeeded = (e: EvolutionDef, max: number) => e.level ?? (e.maxed ? max : 1);

/** Lo que pide una evolución además del arma base al máximo: armas (fusión) y pasivas. */
export function ingredientsOf(e: EvolutionDef): { kind: 'passive' | 'weapon'; id: string }[] {
  return [...(e.union ? [{ kind: 'weapon' as const, id: e.union }] : []), ...e.passives.map((id) => ({ kind: 'passive' as const, id }))];
}
