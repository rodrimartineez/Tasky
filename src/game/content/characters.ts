import type { Stats } from '../sim/types';

/**
 * Personajes jugables, en orden de desbloqueo. Cada uno cambia de verdad la forma de jugar: arma inicial propia
 * (dos personajes normales nunca empiezan con la misma; los legendarios quedan fuera de esa regla) y un rasgo que modifica sus estadísticas (siempre una virtud pagada con un defecto). Los precios están en
 * oro; el primero es gratis.
 */
export interface CharacterDef {
  id: string;
  name: string;
  /** Sprite base (fotogramas `<sprite>_0` y `<sprite>_1`). */
  sprite: string;
  price: number;
  weapon: string;
  /** Armas adicionales con las que empieza (solo los legendarios). */
  bonusWeapons?: string[];
  /** Cada carga del Corona de Olivo que se rompe estalla en luz y daña alrededor (Oráculo). */
  shieldBurst?: boolean;
  /** Si existe, al empezar la partida se eligen `count` armas (o evoluciones) iniciales en lugar de `weapon`/`bonusWeapons`. */
  pickStart?: { count: number; from: 'weapons' | 'evolutions' };
  /** Personaje legendario: objetivo a muy largo plazo, con habilidades especiales. */
  legendary?: boolean;
  /** Rasgo en una frase. */
  trait: string;
  apply(stats: Stats): void;
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'wanderer',
    name: 'Errante',
    sprite: 'hero',
    price: 0,
    weapon: 'spark',
    trait: 'Equilibrado: sin puntos débiles.',
    apply: () => undefined,
  },
  {
    id: 'warden',
    name: 'Guardiana',
    sprite: 'c_warden',
    price: 300,
    weapon: 'lance',
    trait: '+30 % de vida y +1 de armadura, pero un 10 % más lenta.',
    apply: (s) => {
      s.maxHp *= 1.3;
      s.armor += 1;
      s.moveSpeed *= 0.9;
    },
  },
  {
    id: 'mystic',
    name: 'Mística',
    sprite: 'c_mystic',
    price: 700,
    weapon: 'ember',
    trait: '+20 % de área y de duración, pero −20 % de vida.',
    apply: (s) => {
      s.area *= 1.2;
      s.duration *= 1.2;
      s.maxHp *= 0.8;
    },
  },
  {
    id: 'herbalist',
    name: 'Hierbera',
    sprite: 'c_herbalist',
    price: 1_800,
    weapon: 'cloud',
    trait: 'Regenera +0,2 de vida por segundo, pero hace un 15 % menos de daño.',
    apply: (s) => {
      s.regen += 0.2;
      s.might *= 0.85;
    },
  },
  {
    id: 'hunter',
    name: 'Rastreador',
    sprite: 'c_hunter',
    price: 2_600,
    weapon: 'boomerang',
    trait: '+20 % de velocidad de proyectiles y +10 % de crítico, pero −15 % de vida.',
    apply: (s) => {
      s.projSpeed *= 1.2;
      s.critChance += 0.1;
      s.maxHp *= 0.85;
    },
  },
  {
    id: 'artificer',
    name: 'Chispazo',
    sprite: 'c_artificer',
    price: 5_000,
    weapon: 'firewand',
    trait: '+15 % de daño y +10 % de área, pero −20 % de vida.',
    apply: (s) => {
      s.might *= 1.15;
      s.area *= 1.1;
      s.maxHp *= 0.8;
    },
  },
  {
    id: 'gladiator',
    name: 'Gladiadora',
    sprite: 'c_gladiator',
    price: 9_000,
    weapon: 'whip',
    trait: '+15 % de daño, +10 % de vida y +1 de armadura, pero −10 % de área.',
    apply: (s) => {
      s.might *= 1.15;
      s.maxHp *= 1.1;
      s.armor += 1;
      s.area *= 0.9;
    },
  },
  {
    id: 'alchemist',
    name: 'Alquimista',
    sprite: 'c_alchemist',
    price: 12_000,
    weapon: 'misspell',
    trait: '+25 % de área y +20 % de oro, pero ataca un 10 % más despacio.',
    apply: (s) => {
      s.area *= 1.25;
      s.greed *= 1.2;
      s.cooldown *= 1.1;
    },
  },
  {
    id: 'oracle',
    name: 'Ojo del Oráculo',
    sprite: 'c_oracle',
    price: 15_000,
    weapon: 'laurel',
    // El Corona de Olivo solo protege: sus cargas, al romperse, estallan en luz (es su forma de abatir enemigos).
    shieldBurst: true,
    trait: 'Las cargas del Corona de Olivo estallan en luz al romperse. Regenera +0,3 de vida por segundo y +20 % de vida, pero es un 10 % más lento.',
    apply: (s) => {
      s.regen += 0.3;
      s.maxHp *= 1.2;
      s.moveSpeed *= 0.9;
    },
  },
  {
    id: 'stormcaller',
    name: 'Tormentista',
    sprite: 'c_stormcaller',
    price: 19_000,
    weapon: 'storm',
    trait: '+1 proyectil en cada arma, pero −30 % de vida.',
    apply: (s) => {
      s.amount += 1;
      s.maxHp *= 0.7;
    },
  },
  {
    id: 'windwalker',
    name: 'Céfiro',
    sprite: 'c_windwalker',
    price: 28_000,
    weapon: 'vento',
    trait: '+20 % de velocidad y +10 % de área, pero −20 % de vida.',
    apply: (s) => {
      s.moveSpeed *= 1.2;
      s.area *= 1.1;
      s.maxHp *= 0.8;
    },
  },
  {
    id: 'sapper',
    name: 'Zapador',
    sprite: 'c_sapper',
    price: 40_000,
    weapon: 'axe',
    trait: '+2 de armadura y +10 % de vida, pero un 15 % más lento.',
    apply: (s) => {
      s.armor += 2;
      s.maxHp *= 1.1;
      s.moveSpeed *= 0.85;
    },
  },
  {
    id: 'astronomer',
    name: 'Astrónoma',
    sprite: 'c_astronomer',
    price: 50_000,
    weapon: 'wraith',
    trait: '+25 % de experiencia, pero −25 % de vida.',
    apply: (s) => {
      s.growth *= 1.25;
      s.maxHp *= 0.75;
    },
  },
  {
    id: 'champion',
    name: 'Erizo Campeón',
    sprite: 'c_champion',
    price: 65_000,
    weapon: 'victory',
    trait: '+20 % de daño y +10 % de crítico, pero −25 % de vida.',
    apply: (s) => {
      s.might *= 1.2;
      s.critChance += 0.1;
      s.maxHp *= 0.75;
    },
  },
  {
    id: 'prism',
    name: 'Prismática',
    sprite: 'c_prism',
    price: 85_000,
    weapon: 'phaser',
    trait: '+20 % de duración y de velocidad de proyectiles, pero −10 % de daño.',
    apply: (s) => {
      s.duration *= 1.2;
      s.projSpeed *= 1.2;
      s.might *= 0.9;
    },
  },
  {
    id: 'bard',
    name: 'Medusa Cantora',
    sprite: 'c_bard',
    price: 100_000,
    weapon: 'mana',
    trait: '+25 % de duración y +20 % de área, pero −15 % de daño.',
    apply: (s) => {
      s.duration *= 1.25;
      s.area *= 1.2;
      s.might *= 0.85;
    },
  },
  {
    id: 'hermit',
    name: 'Ermitaño Lunar',
    sprite: 'c_hermit',
    price: 120_000,
    weapon: 'orbs',
    trait: '+15 % de área y +1 de armadura, pero −15 % de daño.',
    apply: (s) => {
      s.area *= 1.15;
      s.armor += 1;
      s.might *= 0.85;
    },
  },
  {
    id: 'occultist',
    name: 'Diablillo del Runa del Vacío',
    sprite: 'c_occultist',
    price: 150_000,
    weapon: 'pentagram',
    trait: '+20 % de área y +15 % de daño, pero ataca un 20 % más despacio.',
    apply: (s) => {
      s.area *= 1.2;
      s.might *= 1.15;
      s.cooldown *= 1.2;
    },
  },
  {
    id: 'thief',
    name: 'Saqueatumbas',
    sprite: 'c_thief',
    price: 190_000,
    weapon: 'ammo',
    trait: '+50 % de oro y +30 % de velocidad de proyectiles, pero −25 % de vida.',
    apply: (s) => {
      s.greed *= 1.5;
      s.projSpeed *= 1.3;
      s.maxHp *= 0.75;
    },
  },
  {
    id: 'centella',
    name: 'Centella',
    sprite: 'c_centella',
    price: 230_000,
    weapon: 'chain',
    trait: '+1 proyectil en cada arma y +10 % de velocidad, pero −35 % de vida y ataca un 15 % más despacio.',
    apply: (s) => {
      s.amount += 1;
      s.moveSpeed *= 1.1;
      s.maxHp *= 0.65;
      s.cooldown *= 1.15;
    },
  },
  {
    id: 'mirrorist',
    name: 'Pangolín Espejo',
    sprite: 'c_mirrorist',
    price: 260_000,
    weapon: 'ricochet',
    trait: '+2 de armadura y +15 % de duración, pero −15 % de daño.',
    apply: (s) => {
      s.armor += 2;
      s.duration *= 1.15;
      s.might *= 0.85;
    },
  },
  {
    id: 'knight',
    name: 'Caballero del Alba',
    sprite: 'c_knight',
    price: 300_000,
    weapon: 'quake',
    trait: '+25 % de daño, +15 % de vida y +2 de armadura, pero un 15 % más lento y ataca un 10 % más despacio.',
    apply: (s) => {
      s.might *= 1.25;
      s.maxHp *= 1.15;
      s.armor += 2;
      s.moveSpeed *= 0.85;
      s.cooldown *= 1.1;
    },
  },
  {
    id: 'clockmaker',
    name: 'Caracol del Tiempo',
    sprite: 'c_clockmaker',
    price: 350_000,
    weapon: 'clock',
    trait: '+20 % de duración y ataca un 10 % más rápido, pero un 15 % más lento.',
    apply: (s) => {
      s.duration *= 1.2;
      s.cooldown *= 0.9;
      s.moveSpeed *= 0.85;
    },
  },
  {
    id: 'archmage',
    name: 'Archimaga',
    sprite: 'c_archmage',
    price: 400_000,
    weapon: 'vortex',
    trait: '+15 % de daño, de área y de duración y ataca un 10 % más rápido, pero −40 % de vida.',
    apply: (s) => {
      s.might *= 1.15;
      s.area *= 1.15;
      s.duration *= 1.15;
      s.cooldown *= 0.9;
      s.maxHp *= 0.6;
    },
  },
  {
    id: 'angler',
    name: 'Pingüino Pescador',
    sprite: 'c_angler',
    price: 550_000,
    weapon: 'tuna1',
    trait: '+40 % de oro y +15 % de velocidad de proyectiles, pero −20 % de vida.',
    apply: (s) => {
      s.greed *= 1.4;
      s.projSpeed *= 1.15;
      s.maxHp *= 0.8;
    },
  },
  {
    id: 'chimera',
    name: 'Quimera Errante',
    sprite: 'c_chimera',
    price: 600_000,
    // Con `pickStart` el arma se elige al empezar; `weapon` es solo la de reserva.
    weapon: 'spark',
    pickStart: { count: 1, from: 'weapons' },
    trait: 'Elige su arma inicial entre todas. +10 % de daño y de experiencia, pero −20 % de vida.',
    apply: (s) => {
      s.might *= 1.1;
      s.growth *= 1.1;
      s.maxHp *= 0.8;
    },
  },
  // ── Legendarios: objetivos de años. Cada uno rompe una regla del juego (revivir, empezar con varias armas…).
  {
    id: 'phoenix',
    name: 'Fénix Renacido',
    sprite: 'c_phoenix',
    price: 750_000,
    legendary: true,
    weapon: 'ember',
    bonusWeapons: ['firewand'],
    trait: 'Revive una vez por partida y empieza también con la Mecha Detonante. +10 % de vida y de daño.',
    apply: (s) => {
      s.revival += 1;
      s.maxHp *= 1.1;
      s.might *= 1.1;
    },
  },
  {
    id: 'collector',
    name: 'Tormentario',
    sprite: 'c_collector',
    price: 1_500_000,
    legendary: true,
    weapon: 'storm',
    bonusWeapons: ['phaser', 'ember', 'spark'],
    trait: 'Empieza con cuatro armas: Sello del Trueno, Láser Pulsante, Incienso y Báculo Arcano. +50 % de oro y +20 % de velocidad de ataque.',
    apply: (s) => {
      s.greed *= 1.5;
      s.cooldown *= 0.8;
    },
  },
  {
    id: 'chronomancer',
    name: 'Cronomante',
    sprite: 'c_chronomancer',
    price: 4_000_000,
    legendary: true,
    weapon: 'clock',
    pickStart: { count: 2, from: 'weapons' },
    trait: 'Domina el tiempo: ataca un 25 % más rápido, +30 % de duración y +20 % de velocidad de proyectiles. Elige 2 armas iniciales.',
    apply: (s) => {
      s.cooldown *= 0.75;
      s.duration *= 1.3;
      s.projSpeed *= 1.2;
    },
  },
  {
    id: 'sun_avatar',
    name: 'Eclipsado',
    sprite: 'c_sun_avatar',
    price: 10_000_000,
    legendary: true,
    weapon: 'storm',
    pickStart: { count: 1, from: 'evolutions' },
    trait: 'El objetivo final: empieza con una evolución a tu elección, revive dos veces, +30 % de daño y de vida, +20 % de área y +1 proyectil.',
    apply: (s) => {
      s.revival += 2;
      s.might *= 1.3;
      s.maxHp *= 1.3;
      s.area *= 1.2;
      s.amount += 1;
    },
  },
];

export const CHARACTER_BY_ID = new Map(CHARACTERS.map((c) => [c.id, c]));
