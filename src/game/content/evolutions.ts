import type { WeaponDef, WeaponStats } from '../sim/types';

/**
 * Evoluciones de armas: las recetas de la referencia del género, sin inventar ninguna. Un arma al nivel máximo más lo
 * que pida su receta se convierte, al abrir el siguiente cofre, en su versión evolucionada: ocupa el mismo hueco,
 * hereda el comportamiento del arma base (`evolvedFrom`, salvo que sim/weapons.ts tenga uno propio con su id) y no
 * tiene más niveles. Recetas:
 * - `passives`: pasivas necesarias; a cualquier nivel salvo con `maxed` (al máximo) o `level` (a ese nivel).
 * - `union`: segunda arma (o evolución), también al máximo, que se fusiona con la primera (libera su hueco).
 * El Bacalao Cambiante evoluciona aparte (sin pasiva, eligiendo forma: sim/upgrades.ts).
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
    { id: 'galewhip', name: 'Flagelo Carmesí', description: 'Dos latigazos de sangre enormes; sus críticos te curan.', icon: 'w_galewhip', proj: 'x_galewhip', crit: 0.1 },
    { damage: 184, cooldown: 0.9, amount: 2, area: 100, duration: 0.25, knockback: 50 },
  ),
  evolution(
    'spark',
    'hourglass',
    { id: 'constellation', name: 'Báculo Celeste', description: 'Tres estrellas que rebotan seis veces ganando fuerza: cada rebote traza una constelación y el último estalla en supernova.', icon: 'w_constellation', proj: 'x_constellation', interval: 0.12 },
    { damage: 38, cooldown: 1.8, amount: 3, pierce: 6, area: 6, speed: 210, duration: 3, knockback: 15 },
  ),
  evolution(
    'lance',
    'feather',
    {
      id: 'dawnlance',
      name: 'Colmena Estallante',
      description: 'Un enjambre de aguijones sale en ocho direcciones y persigue enemigos; por donde pasa deja aguijones clavados, y con dos pinchazos estallan y sueltan más aguijones.',
      icon: 'w_hive',
      proj: 'x_hivesting',
      color: 0xffd24a,
      interval: 0.05,
    },
    { damage: 11, cooldown: 0.8, amount: 5, pierce: 1, area: 34, speed: 300, duration: 1.4, knockback: 8 },
  ),
  evolution(
    'axe',
    'lens',
    {
      id: 'deathspiral',
      name: 'Prensa de Runas',
      description: 'Dos bloques de runas arrastran a los enemigos desde lados opuestos y los aplastan en un punto con un daño muy superior.',
      icon: 'w_press',
      proj: 'x_press',
      color: 0x8afff0,
    },
    { damage: 48, cooldown: 1.8, amount: 2, pierce: 999, area: 14, speed: 0, duration: 0.55, knockback: 0 },
  ),
  evolution(
    'boomerang',
    'clover',
    {
      id: 'scythe',
      name: 'Gran Jackpot',
      description: 'Dados de oro por toda la pantalla, con más daño y críticos; con tres caras iguales o dos seises llueven monedas.',
      icon: 'w_jackpot',
      proj: 'x_golddie',
      color: 0xffd75e,
      crit: 0.1,
    },
    { damage: 42, cooldown: 1.2, amount: 5, area: 32, duration: 0.5, knockback: 35 },
  ),
  evolution(
    'orbs',
    'candle',
    { id: 'eclipse', name: 'Grimorio Eclipsado', description: 'Libros eternos que cada pocos segundos se lanzan hacia fuera, estallan en un rito de fuego sagrado y dejan llamas en el suelo.', icon: 'w_eclipse', proj: 'x_eclipse', color: 0xb58cff },
    { damage: 129, cooldown: 3, amount: 4, area: 51, speed: 5.1, duration: 4, knockback: 50 },
  ),
  evolution(
    'firewand',
    'whetstone',
    {
      id: 'hellfire',
      name: 'Sendero Volcánico',
      description: 'La chispa corre más, recorre el reguero tres veces y deja ríos de lava que siguen quemando un rato.',
      icon: 'w_volcano',
      color: 0xff5a1f,
    },
    // Largo (`pierce`) = el de la Mecha Detonante al nivel máximo; su área es propia (no hereda las mejoras de la base).
    { damage: 82, cooldown: 1.6, amount: 3, pierce: 40, area: 24, speed: 330, duration: 8, knockback: 22 },
  ),
  evolution(
    'ember',
    'herb',
    { id: 'pyre', name: 'Pira Sagrada', description: 'Un aura enorme que daña y aparta a todo lo cercano, y te cura con cada golpe que da.', icon: 'w_pyre', color: 0x9b5cff },
    { damage: 91, cooldown: 0.7, area: 90, knockback: 18 },
  ),
  evolution(
    'cloud',
    'lodestone',
    { id: 'plague', name: 'Marea Sagrada', description: 'Grandes charcos que crecen y te siguen allá donde vas, con un daño muy superior al del agua bendita.', icon: 'w_plague', proj: 'x_plague', interval: 0.3 },
    { damage: 72, cooldown: 5.5, amount: 4, area: 40, duration: 4.5 },
  ),
  evolution(
    'ricochet',
    'scales',
    {
      id: 'luckyblades',
      name: 'Bastión Prismático',
      description: 'Diez prismas giran a tu alrededor: apartan, cortan embestidas, parten en tres cada proyectil reflejado y sueltan pulsos de luz.',
      icon: 'w_bastion',
      color: 0xd8b8ff,
    },
    { damage: 90, cooldown: 1.6, amount: 10, area: 34, duration: 1.6, knockback: 16 },
  ),
  evolution(
    'storm',
    'horn',
    { id: 'tempest', name: 'Tormenta Eléctrica', description: 'Cada rayo cae dos veces y después salta a los dos enemigos más cercanos, con más área y daño.', icon: 'w_tempest', color: 0xe3b8ff },
    { damage: 47, cooldown: 2.6, amount: 5, area: 80 },
  ),
  evolution(
    'pentagram',
    'tome',
    { id: 'fullmoon', name: 'Luna Llena', description: 'Borra a los enemigos normales en pantalla, daña a élites y jefes y te entrega toda la experiencia.', icon: 'w_fullmoon', color: 0xfff2b0 },
    { damage: 700, cooldown: 40, area: 260 },
  ),
  evolution(
    'mana',
    'skull',
    { id: 'cataract', name: 'Himno Estelar', description: 'Columna enorme que atrae lo que la rodea y ralentiza para siempre a quien golpea; al apagarse implosiona con gran daño.', icon: 'w_cataract', proj: 'x_cataract' },
    { damage: 72, cooldown: 3, area: 48, duration: 2.5 },
  ),
  evolution(
    'clock',
    { passives: ['silverring', 'goldring'], maxed: true },
    {
      id: 'eternal',
      name: 'Fin de los Tiempos',
      description: 'Un reloj gigante que detiene el tiempo: el eco devuelve todo el daño recibido, los congelados se hacen añicos al reanudarse y te curan.',
      icon: 'w_eternal',
    },
    { damage: 201, cooldown: 4, amount: 1, area: 95, speed: 110, duration: 2.4 },
  ),
  evolution(
    'laurel',
    { passives: ['medalleft', 'medalright'], maxed: true },
    { id: 'thornmail', name: 'Manto Escarlata', description: 'Cuatro cargas que se recuperan rápido; ningún golpe pasa de 8 de vida, cada carga gastada devuelve el daño y cada una activa da +8 % de daño.', icon: 'w_thornmail', color: 0xff5a6a },
    { cooldown: 3.5, amount: 4, area: 70, speed: 6, knockback: 30 },
  ),
  evolution(
    'vento',
    { union: 'galewhip' },
    { id: 'galedance', name: 'Danza del Vendaval', description: 'Tajos delante y, cada pocos, un ciclón carmesí que arrasa a tu alrededor; los críticos te curan y estallan.', icon: 'w_galedance', proj: 'x_galedance', interval: 0.05, crit: 0.12 },
    { damage: 6, cooldown: 1.5, amount: 8, area: 110, duration: 0.4, knockback: 5 },
  ),
  evolution(
    'victory',
    { passives: ['puzzlebox'], maxed: true },
    { id: 'sole', name: 'Respuesta Definitiva', description: 'Cada 20 s, una galaxia arrasa la pantalla durante 10 s y te vuelve intocable.', icon: 'w_sole', color: 0x8f7bff },
    { damage: 19, cooldown: 20, area: 400, duration: 10 },
  ),
  evolution(
    'misspell',
    { passives: ['puzzlebox'], maxed: true },
    { id: 'muspell', name: 'Círculo Infernal', description: 'Un anillo de llamas lentas sale en todas direcciones: prenden a los enemigos, el fuego salta de uno a otro y los que mueren ardiendo estallan.', icon: 'w_muspell', proj: 'x_ashflame' },
    { damage: 60, cooldown: 1.3, amount: 14, area: 14, speed: 90, duration: 0.55, knockback: 2 },
  ),
  evolution(
    'phaser',
    { passives: ['hourglass'], maxed: true },
    { id: 'photonstorm', name: 'Tempestad Láser', description: 'Una estrella de seis haces de colores cruza a un enemigo en todas las direcciones y estalla en su centro; a veces lanza estrellas extra.', icon: 'w_photonstorm', interval: 0.15 },
    { damage: 21, cooldown: 3, amount: 4, area: 6, knockback: 2 },
  ),
  evolution(
    'wraith',
    { passives: ['tiramisu'], maxed: true },
    {
      id: 'legion',
      name: 'Legión de Ánimas',
      description: 'Más ánimas que poseen más tiempo y saltan más lejos; cada poseído que cae se alza como un espectro aliado.',
      icon: 'w_legion',
      color: 0xc9a0ff,
      interval: 0.1,
    },
    { damage: 88, cooldown: 3, amount: 3, pierce: 4, area: 90, speed: 160, duration: 4 },
  ),
  evolution(
    'ammo',
    { passives: ['feather'], maxed: true },
    { id: 'gunastrophe', name: 'Lluvia de Plomo', description: 'Diez postas rebotan por la pantalla; cada rebote contra un borde las divide en dos y las hace más fuertes.', icon: 'w_gunastrophe', proj: 'x_slug' },
    { damage: 40, cooldown: 1.8, amount: 1, pierce: 3, area: 6, speed: 200, duration: 3.2, knockback: 5 },
  ),
  evolution(
    'chain',
    'horn',
    { id: 'judgement', name: 'Juicio en Cadena', description: 'Cada salto del rayo se bifurca en dos y sus golpes suelen ser críticos.', icon: 'w_judgement', color: 0xfff0a0, crit: 0.1 },
    { damage: 122, cooldown: 1, amount: 2, pierce: 12, area: 80, knockback: 6 },
  ),
  evolution(
    'quake',
    'scales',
    { id: 'sunquake', name: 'Cataclismo Solar', description: 'Ondas enormes que aturden; al llegar a su borde estallan columnas de luz.', icon: 'w_sunquake', color: 0xffe08a, interval: 0.3 },
    { damage: 84, cooldown: 2.3, amount: 3, area: 90, duration: 0.4, knockback: 75 },
  ),
  evolution(
    'vortex',
    'lodestone',
    { id: 'eventhorizon', name: 'Horizonte de Sucesos', description: 'Vórtices que engullen todo, incluida la experiencia, y acaban en una implosión devastadora.', icon: 'w_eventhorizon', color: 0xff7ac3 },
    { damage: 45, cooldown: 3.5, amount: 2, area: 60, speed: 160, duration: 3 },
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
