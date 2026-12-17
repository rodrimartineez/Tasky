import { TUNA_IDS } from './weapons';

/**
 * Afinidad de elemento: las armas del mismo elemento que la bestia de la partida hacen un 25 % más de daño. Las
 * evoluciones heredan el elemento de su arma base. Las pasivas no tienen
 * elemento: solo mejoran estadísticas y sirven para evolucionar armas.
 */
export const AFFINITY = 1.25;

export const WEAPON_ELEMENT: Record<string, string> = {
  whip: 'fire',
  misspell: 'fire',
  firewand: 'fire',
  ember: 'fire',
  spark: 'water',
  cloud: 'water',
  clock: 'water',
  orbs: 'water',
  ...Object.fromEntries([...TUNA_IDS].map((id) => [id, 'water'])),
  miracle: 'water',
  storm: 'electric',
  chain: 'electric',
  phaser: 'electric',
  boomerang: 'electric',
  axe: 'stone',
  quake: 'stone',
  ricochet: 'stone',
  lance: 'plant',
  laurel: 'plant',
  ammo: 'plant',
  vento: 'wind',
  vortex: 'wind',
  wraith: 'wind',
  victory: 'wind',
  mana: 'wind',
};
