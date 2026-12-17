import type { Stats } from '../sim/types';

/**
 * Mejoras permanentes de la bestia. Se compran con ADN (1 por hábito cumplido). Hasta el nivel 999
 * (`MAX_UPGRADE_LEVEL`): el coste de cada nivel crece (`cost`) y cada nivel suma lo mismo
 * que el anterior o algo menos, así ninguna deja obsoletas a las demás. Las muy potentes (proyectiles, revivir,
 * repeticiones) tienen coste exponencial: en la práctica solo se compran unas pocas.
 */
export interface UpgradeDef {
  id: string;
  name: string;
  /** Sprite del icono. */
  icon: string;
  /** Texto del efecto acumulado con `level` niveles, p. ej. «+25 % de daño». */
  effect(level: number): string;
  /** Puntos que cuesta comprar el nivel `level` (el primero es 1). */
  cost(level: number): number;
  /** Aplica `level` niveles a las estadísticas. */
  apply(stats: Stats, level: number): void;
  /** Nivel máximo. */
  maxLevel: number;
}

export const MAX_UPGRADE_LEVEL = 999;
/**
 * Escala de precios (1 de ADN por hábito cumplido y 2 por nivel superado: unos 8–10 al día con 6 hábitos): el primer
 * nivel de cada mejora cuesta 9–15 (uno o dos días), el 5 de una mejora normal ~130 (dos semanas) y el 10 ~380.
 */
export const PRICE = 3;
/** Coste polinómico: PRICE · base · nivel^exp. Con exp ≈ 1,5 crece sin dispararse. */
const poly = (base: number, exp: number) => (level: number) => Math.ceil(PRICE * base * Math.pow(level, exp));
/** Coste exponencial para mejoras muy potentes (proyectiles extra): en la práctica, pocas unidades en años. */
const expo = (base: number, factor: number) => (level: number) => PRICE * Math.ceil(base * Math.pow(factor, level - 1));

const pct = (n: number) => `${Math.round(n * 100)} %`;
const fixed = (n: number) => (Math.round(n * 10) / 10).toLocaleString('es-ES');

/**
 * Mejoras de ADN, iguales para todas las bestias: vida, daño, velocidad, armadura, recogida, el ataque propio de la
 * bestia, la duración de la furia, la experiencia y revivir.
 */
const DEFS: Omit<UpgradeDef, 'maxLevel'>[] = [
  {
    id: 'maxHp',
    name: 'Vigor',
    icon: 'p_heart',
    effect: (n) => `+${pct(0.05 * n)} de vida máxima`,
    cost: poly(4, 1.5),
    apply: (s, n) => void (s.maxHp *= 1 + 0.05 * n),
  },
  {
    id: 'might',
    name: 'Garras',
    icon: 'p_whetstone',
    effect: (n) => `+${pct(0.05 * n)} de daño`,
    cost: poly(4, 1.5),
    apply: (s, n) => void (s.might *= 1 + 0.05 * n),
  },
  {
    id: 'moveSpeed',
    name: 'Agilidad',
    icon: 'p_boots',
    // Rendimiento decreciente: se acerca a +50 % sin pasarlo.
    effect: (n) => `+${pct(0.5 * (1 - Math.pow(0.97, n)))} de velocidad`,
    cost: poly(5, 1.5),
    apply: (s, n) => void (s.moveSpeed *= 1 + 0.5 * (1 - Math.pow(0.97, n))),
  },
  {
    id: 'armor',
    name: 'Piel dura',
    icon: 'u_armor',
    effect: (n) => `−${fixed(0.5 * n)} de daño recibido por golpe`,
    cost: poly(5, 1.55),
    apply: (s, n) => void (s.armor += 0.5 * n),
  },
  {
    id: 'pickup',
    name: 'Instinto',
    icon: 'p_lodestone',
    effect: (n) => `+${pct(0.08 * n)} de alcance de recogida`,
    cost: poly(3, 1.45),
    apply: (s, n) => void (s.pickup *= 1 + 0.08 * n),
  },
  {
    id: 'beastMight',
    name: 'Ferocidad',
    icon: 'u_crit',
    effect: (n) => `+${pct(0.08 * n)} de daño del ataque de la bestia`,
    cost: poly(4, 1.5),
    apply: (s, n) => void (s.beastMight = (s.beastMight ?? 1) * (1 + 0.08 * n)),
  },
  {
    id: 'fury',
    name: 'Vínculo',
    icon: 'u_fury',
    effect: (n) => `+${pct(0.04 * n)} de duración de la furia`,
    cost: poly(4, 1.5),
    apply: (s, n) => void (s.furyTime = (s.furyTime ?? 1) * (1 + 0.04 * n)),
  },
  {
    id: 'growth',
    name: 'Hambre',
    icon: 'i_xp2',
    effect: (n) => `+${pct(0.04 * n)} de experiencia`,
    cost: poly(4, 1.55),
    apply: (s, n) => void (s.growth *= 1 + 0.04 * n),
  },
  {
    id: 'revival',
    name: 'Segundo aliento',
    icon: 'u_revive',
    effect: (n) => `${n} ${n === 1 ? 'resurrección' : 'resurrecciones'} por partida`,
    cost: expo(40, 4),
    apply: (s, n) => void (s.revival += n),
  },
];

export const UPGRADES: UpgradeDef[] = DEFS.map((u) => ({ ...u, maxLevel: MAX_UPGRADE_LEVEL }));

export const UPGRADE_BY_ID = new Map(UPGRADES.map((u) => [u.id, u]));

/** Estadísticas tras aplicar las mejoras compradas (nivel por id) sobre unas estadísticas base. */
export function withUpgrades(base: Stats, levels: Record<string, number>): Stats {
  const stats = { ...base };
  for (const u of UPGRADES) {
    const level = levels[u.id] ?? 0;
    if (level > 0) u.apply(stats, level);
  }
  return stats;
}
