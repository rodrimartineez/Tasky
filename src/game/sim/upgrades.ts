import { EVOLUTION_BY_WEAPON, EVOLUTIONS, passiveLevelNeeded, type EvolutionDef } from '../content/evolutions';
import { PASSIVE_BY_ID, PASSIVES } from '../content/passives';
import { maxLevelOf, PENTAGRAM_COOLDOWN_MIN, TUNA_IDS, WEAPON_BY_ID, WEAPONS, weaponStatsAt } from '../content/weapons';
import { emit, heal, rand } from './core';
import { runGold } from './difficulty';
import { MAX_PASSIVES, MAX_WEAPONS, passiveLimit, weaponLimit, type PickKind, type UpgradeChoice, type WeaponDef, type WeaponState, type WeaponStats, type World } from './types';

/** Subidas de nivel, evoluciones, cofres y cálculo de estadísticas. */

export { maxLevelOf, weaponStatsAt };

/**
 * Niveles: cada arma tiene los suyos (`maxLevelOf`, casi siempre 8) y cada pasiva su `maxLevel`. Al máximo dejan de
 * mejorar hasta que todo lo que se lleva (armas y pasivas) está al máximo; entonces las armas siguen subiendo con
 * mejoras porcentuales hasta el 999. Las pasivas no pasan de su máximo.
 */
export const WEAPON_LEVEL_CAP = 999;

/**
 * Sobremejoras (niveles por encima del máximo). Cada par arma + evolución tiene 2 o 3 mejoras propias (`OVER_TRACKS`)
 * que se turnan nivel a nivel (la 1.ª, la 2.ª, la 3.ª, la 1.ª…): así cada arma mejora en lo que le es propio (el Agua
 * Bendita en área, daño y recarga; el Corona de Olivo en recarga, protección y cargas…). `OVERLEVEL` es lo que suma cada vez que
 * se aplica una de ellas. El render lo refleja con `overTier`: el arma brilla y crece por tramos.
 */
export type OverKind = 'damage' | 'area' | 'haste' | 'speed' | 'duration' | 'knockback' | 'amount' | 'pierce' | 'length';
export const OVERLEVEL = {
  damage: 0.2,
  area: 0.08,
  areaMax: 2,
  haste: 0.06,
  speed: 0.08,
  duration: 0.08,
  knockback: 0.15,
  /** Proyectiles más (hasta `amountMax`), saltos o perforación más (hasta `pierceMax`) y granos más del Reguero. */
  amount: 1,
  amountMax: 5,
  pierce: 1,
  pierceMax: 8,
  length: 4,
  lengthMax: 40,
  /** Cada cuántos niveles hay un estallido grande al subir. */
  milestone: 5,
};

const GENERIC_TRACKS: OverKind[] = ['damage', 'area', 'haste'];
/** Mejoras de sobrenivel de cada arma (por su arma base; las que no están usan `GENERIC_TRACKS`). */
const OVER_TRACKS: Record<string, OverKind[]> = {
  spark: ['damage', 'haste', 'amount'],
  boomerang: ['damage', 'area', 'amount'],
  orbs: ['damage', 'speed', 'duration'],
  firewand: ['damage', 'area', 'length'],
  ricochet: ['damage', 'knockback', 'area'],
  pentagram: ['damage', 'area'],
  mana: ['damage', 'area', 'duration'],
  clock: ['damage', 'area', 'duration'],
  laurel: ['haste', 'duration', 'amount'],
  misspell: ['damage', 'speed', 'haste'],
  phaser: ['damage', 'area', 'amount'],
  wraith: ['damage', 'duration', 'pierce'],
  ammo: ['damage', 'speed', 'amount'],
  chain: ['damage', 'area', 'pierce'],
  vortex: ['damage', 'area', 'duration'],
  tuna1: ['damage', 'speed', 'haste'],
};
const tracksOf = (def: WeaponDef): OverKind[] => OVER_TRACKS[def.evolvedFrom ?? def.id] ?? GENERIC_TRACKS;

/** Niveles por encima del máximo de un arma (0 si no ha pasado de él). */
export const overLevels = (id: string, level: number) => Math.max(0, Math.min(level, WEAPON_LEVEL_CAP) - maxLevelOf(id));
/** Tramo visual de la sobremejora: 0 ninguno, 1 dorado (+1), 2 celeste (+10), 3 prismático (+25). */
export const overTier = (extra: number) => (extra >= 25 ? 3 : extra >= 10 ? 2 : extra >= 1 ? 1 : 0);
export const OVER_TIER_COLORS = [0xffffff, 0xffc93d, 0x7fe3ff, 0xff7ac3];

/** Estadísticas de un arma en cualquier nivel (1–999), con las mejoras heredadas (`carry`, Bacalao Cambiante). */
export function statsAt(def: WeaponDef, level: number, carry?: Partial<WeaponStats>) {
  const max = maxLevelOf(def.id);
  const stats = weaponStatsAt(def, Math.min(level, max));
  for (const key in carry) stats[key as keyof WeaponStats] += carry[key as keyof WeaponStats] ?? 0;
  const fixedCooldown = def.id === 'pentagram' || def.evolvedFrom === 'pentagram';
  const extra = overLevels(def.id, level);
  if (extra > 0) {
    const tracks = tracksOf(def);
    tracks.forEach((kind, i) => {
      // Veces que se ha aplicado esta mejora: se turnan, empezando por la primera.
      const n = Math.floor((extra - i + tracks.length - 1) / tracks.length);
      if (n <= 0) return;
      if (kind === 'damage') stats.damage *= 1 + OVERLEVEL.damage * n;
      else if (kind === 'area') stats.area *= Math.min(OVERLEVEL.areaMax, 1 + OVERLEVEL.area * n);
      else if (kind === 'haste') stats.cooldown = Math.max(Math.min(stats.cooldown, 0.15), stats.cooldown / (1 + OVERLEVEL.haste * n));
      else if (kind === 'speed') stats.speed *= 1 + OVERLEVEL.speed * n;
      else if (kind === 'duration') stats.duration *= 1 + OVERLEVEL.duration * n;
      else if (kind === 'knockback') stats.knockback *= 1 + OVERLEVEL.knockback * n;
      else if (kind === 'amount') stats.amount += Math.min(OVERLEVEL.amountMax, OVERLEVEL.amount * n);
      else if (kind === 'pierce') {
        if (stats.pierce < 999) stats.pierce += Math.min(OVERLEVEL.pierceMax, OVERLEVEL.pierce * n);
      } else stats.pierce += Math.min(OVERLEVEL.lengthMax, OVERLEVEL.length * n);
    });
  }
  if (fixedCooldown) stats.cooldown = Math.max(PENTAGRAM_COOLDOWN_MIN, stats.cooldown);
  return stats;
}

/** Huecos de arma ocupados (los regalos de una evolución no ocupan hueco). */
export const slotsUsed = (w: World) => w.player.weapons.filter((x) => !x.bonus).length;

/**
 * Build completa: las seis armas y las seis pasivas, todas al máximo. Solo entonces las armas siguen subiendo
 * (hasta el 999); las pasivas nunca pasan de su máximo.
 */
export const buildComplete = (w: World) =>
  slotsUsed(w) >= MAX_WEAPONS &&
  slottedPassives(w.player) >= MAX_PASSIVES &&
  w.player.weapons.every((x) => x.level >= maxLevelOf(x.id)) &&
  w.player.passives.every((x) => x.level >= (PASSIVE_BY_ID.get(x.id)?.maxLevel ?? 1));

/** Pasivas que ocupan hueco (las de santuario «Libro antiguo» no). */
const slottedPassives = (p: { passives: { bonus?: boolean }[] }) => p.passives.filter((x) => !x.bonus).length;

const TIER_NAMES = ['', 'dorado', 'celeste', 'prismático'];

const pct = (v: number) => `+${Math.round(v * 100)} %`;
const OVER_TEXT: Record<OverKind, string> = {
  damage: `${pct(OVERLEVEL.damage)} de daño`,
  area: `${pct(OVERLEVEL.area)} de área`,
  haste: `${pct(OVERLEVEL.haste)} de velocidad de ataque`,
  speed: `${pct(OVERLEVEL.speed)} de velocidad`,
  duration: `${pct(OVERLEVEL.duration)} de duración`,
  knockback: `${pct(OVERLEVEL.knockback)} de empuje`,
  amount: 'un proyectil más',
  pierce: 'un salto o perforación más',
  length: 'el rastro 40 px más largo',
};

function overlevelText(id: string, level: number): string {
  const extra = overLevels(id, level);
  const tracks = tracksOf(WEAPON_BY_ID.get(id)!);
  const kind = tracks[(extra - 1) % tracks.length];
  const tier = overTier(extra);
  const tierUp = tier > overTier(extra - 1) ? ` · ¡Despierta su poder ${TIER_NAMES[tier]}!` : '';
  return `Sobremejora +${extra}: ${OVER_TEXT[kind]}${tierUp}`;
}

export function newWeapon(id: string): WeaponState {
  const def = WEAPON_BY_ID.get(id);
  if (!def) throw new Error(`Arma desconocida: ${id}`);
  // Las armas de recarga muy larga (Runa del Vacío) no se gastan nada más cogerlas, con la pantalla vacía.
  const level = def.evolvedFrom ? maxLevelOf(def.evolvedFrom) : 1;
  return { id, level, stats: statsAt(def, level), timer: def.base.cooldown >= 20 ? 5 : 0.5, dealt: 0 };
}

/** Recalcula las estadísticas del jugador: las iniciales de la partida más las pasivas. */
export function recomputeStats(w: World) {
  const p = w.player;
  const before = p.stats.maxHp;
  const stats = { ...w.config.stats };
  for (const owned of p.passives) PASSIVE_BY_ID.get(owned.id)?.apply(stats, owned.level);
  // Las resurrecciones gastadas no vuelven al recalcular (p. ej. al coger otra pasiva); con La Muerte, ninguna.
  stats.revival = w.completed ? 0 : Math.max(0, stats.revival - (p.revivalsUsed ?? 0));
  // Hijo de la fortuna: +1 de vida máxima y +0,4 % de daño por escalón de bajas con fuego.
  const heir = p.heirSteps ?? 0;
  stats.maxHp += heir;
  stats.might += 0.004 * heir;
  p.stats = stats;
  // La vida máxima ganada se suma también a la vida actual.
  if (stats.maxHp > before) p.hp += stats.maxHp - before;
  p.hp = Math.min(p.hp, stats.maxHp);
}

/** Nivel de una pasiva que se lleva (0 si no). */
export const passiveLevel = (w: World, id: string) => w.player.passives.find((x) => x.id === id)?.level ?? 0;
const maxedWeapon = (w: World, id: string) => w.player.weapons.some((x) => x.id === id && x.level >= maxLevelOf(id));

/**
 * Receta completa suponiendo, si se indica, que se lleva un arma o pasiva a cierto nivel (`assume`): sirve para avisar
 * en la opción de nivel que la completaría.
 */
function recipeMet(w: World, evo: EvolutionDef, assume?: { id: string; level: number }): boolean {
  // Una pasiva agotada (Pastel de Miel) sigue cumpliendo la receta: perderla no bloquea una evolución.
  const level = (id: string) => (assume?.id === id ? assume.level : w.player.spentPassives?.includes(id) ? (PASSIVE_BY_ID.get(id)?.maxLevel ?? 1) : passiveLevel(w, id));
  return (
    [evo.weapon, ...(evo.union ? [evo.union] : [])].every((id) => (assume?.id === id && assume.level >= maxLevelOf(id)) || maxedWeapon(w, id)) &&
    evo.passives.every((id) => level(id) >= passiveLevelNeeded(evo, PASSIVE_BY_ID.get(id)?.maxLevel ?? 1))
  );
}

const isTuna = (id: string) => TUNA_IDS.includes(id);

/** Evolución del Bacalao Cambiante: sin pasiva, al máximo de su forma; luego se elige la forma nueva. */
const TUNA_EVOLUTION = { def: { id: 'penshin', name: 'Bacalao Cambiante', icon: 'w_penshin' } };
type Evolution = EvolutionDef | typeof TUNA_EVOLUTION;

/**
 * Evolución que el arma tiene lista: nivel máximo y todo lo que pide su receta, sin haber evolucionado ya (un regalo
 * solo se da una vez). Las formas del Bacalao Cambiante, sin receta.
 */
export function evolutionReady(w: World, ws: WeaponState): Evolution | null {
  if (ws.level < maxLevelOf(ws.id)) return null;
  if (isTuna(ws.id)) return (w.pendingForms ?? []).includes(w.player.weapons.indexOf(ws)) ? null : TUNA_EVOLUTION;
  const evo = EVOLUTION_BY_WEAPON.get(ws.id);
  if (!evo) return null;
  return recipeMet(w, evo) ? evo : null;
}

/** Suma de las mejoras de nivel que lleva un arma, incluidas las heredadas (las hereda la siguiente forma del bacalao). */
function levelMods(ws: WeaponState): Partial<WeaponStats> {
  const out: Partial<WeaponStats> = { ...ws.carry };
  for (const lvl of WEAPON_BY_ID.get(ws.id)!.levels.slice(0, ws.level - 1))
    for (const key in lvl.mods) {
      const k = key as keyof WeaponStats;
      out[k] = (out[k] ?? 0) + (lvl.mods[k] ?? 0);
    }
  return out;
}

/**
 * Evoluciona el arma en su mismo hueco (conserva el daño acumulado para el resumen) y devuelve lo que se muestra.
 * En una fusión, la otra arma desaparece y deja libre su hueco. El bacalao deja
 * pendiente la elección de forma (sim/world.ts la muestra como una pantalla de mejora).
 */
function evolve(w: World, ws: WeaponState, evo: Evolution): UpgradeChoice {
  const p = w.player;
  emit(w, { type: 'ring', x: p.x, y: p.y, radius: 90, color: 0xffe08a });
  emit(w, { type: 'ring', x: p.x, y: p.y, radius: 55, color: 0xffffff });
  emit(w, { type: 'surge', x: p.x, y: p.y, color: 0xffe08a, power: 3 });
  emit(w, { type: 'flash', color: 0xfff2c0, power: 0.6 });
  emit(w, { type: 'shake', power: 4 });
  if (!('weapon' in evo)) {
    ws.carry = levelMods(ws);
    ws.evos = (ws.evos ?? 0) + 1;
    ws.forms = [...new Set([...(ws.forms ?? []), ws.id])];
    (w.pendingForms ??= []).push(p.weapons.indexOf(ws));
    return { kind: 'evolution', id: evo.def.id, name: evo.def.name, icon: evo.def.icon, level: ws.level, text: 'Elige la nueva forma del bacalao' };
  }
  const next = newWeapon(evo.def.id);
  next.level = ws.level;
  next.stats = statsAt(evo.def, ws.level);
  next.dealt = ws.dealt;
  next.timer = ws.timer;
  if (ws.bonus) next.bonus = true;
  p.weapons[p.weapons.indexOf(ws)] = next;
  const partner = evo.union && p.weapons.find((x) => x !== next && (x.id === evo.union || x.id === evo.weapon));
  if (partner) {
    next.dealt += partner.dealt;
    p.weapons.splice(p.weapons.indexOf(partner), 1);
  }
  return {
    kind: 'evolution',
    id: evo.def.id,
    name: evo.def.name,
    icon: evo.def.icon,
    level: ws.level,
    text: `${WEAPON_BY_ID.get(ws.id)?.name ?? ws.id} → ${evo.def.name}`,
  };
}

function weaponChoice(w: World, def: WeaponDef, level: number): UpgradeChoice {
  const evo = EVOLUTION_BY_WEAPON.get(def.id);
  // Subir esta arma al máximo completa la receta (en una fusión, si la otra arma ya está al máximo).
  const completes = level === maxLevelOf(def.id) && evo && recipeMet(w, evo, { id: def.id, level });
  return {
    kind: 'weapon',
    id: def.id,
    name: def.name,
    icon: def.icon,
    level,
    text: level === 1 ? def.description : level > maxLevelOf(def.id) ? overlevelText(def.id, level) : def.levels[level - 2].text,
    ...(completes ? { evolves: evo.def.name } : {}),
  };
}

/** ¿Se puede ofrecer esta arma como nueva (sin contar los huecos)? */
function canAddWeapon(w: World, def: WeaponDef): boolean {
  const p = w.player;
  // Una evolución ocupa el lugar de su arma base (y de la otra de una fusión), que no vuelve a ofrecerse como nueva.
  const evolvedId = EVOLUTION_BY_WEAPON.get(def.id)?.def.id;
  // El bacalao, solo una vez (en cualquiera de sus formas).
  const tunaOwned = isTuna(def.id) && p.weapons.some((x) => isTuna(x.id) || x.id === 'miracle');
  return !tunaOwned && !p.weapons.some((x) => x.id === def.id || x.id === evolvedId) && !(p.banished ?? []).includes(def.id);
}

/** Arma nueva al azar que no ocupa hueco (Pacto de sangre): se suma a las que ya se llevan, aunque estén los seis llenos. */
export function grantBonusWeapon(w: World): boolean {
  const options = WEAPONS.filter((def) => canAddWeapon(w, def));
  if (options.length === 0) return false;
  const next = newWeapon(options[Math.floor(rand(w) * options.length)].id);
  next.bonus = true;
  w.player.weapons.push(next);
  return true;
}

/** Todo lo que el jugador puede recibir ahora, con su peso (lo que ya tiene sale más a menudo). */
function pool(w: World): { choice: UpgradeChoice; weight: number }[] {
  const p = w.player;
  const out: { choice: UpgradeChoice; weight: number }[] = [];
  const banished = p.banished ?? [];
  // Las armas evolucionadas no están en WEAPONS, pero también suben por encima del máximo.
  const complete = buildComplete(w);
  if (complete)
    for (const owned of p.weapons) {
      const def = WEAPON_BY_ID.get(owned.id);
      if (def?.evolvedFrom && owned.level < WEAPON_LEVEL_CAP) out.push({ choice: weaponChoice(w, def, owned.level + 1), weight: 2 });
    }
  for (const def of [...WEAPONS, ...p.weapons.filter((x) => isTuna(x.id) && x.id !== 'tuna1').map((x) => WEAPON_BY_ID.get(x.id)!)]) {
    if (banished.includes(def.id)) continue;
    const owned = p.weapons.find((x) => x.id === def.id);
    if (owned) {
      if (owned.level < maxLevelOf(def.id)) out.push({ choice: weaponChoice(w, def, owned.level + 1), weight: 3 });
      else if (complete && owned.level < WEAPON_LEVEL_CAP && !isTuna(def.id)) out.push({ choice: weaponChoice(w, def, owned.level + 1), weight: 2 });
    } else if (slotsUsed(w) < weaponLimit(w) && canAddWeapon(w, def)) out.push({ choice: weaponChoice(w, def, 1), weight: 2 });
  }
  for (const def of PASSIVES) {
    if (banished.includes(def.id) || p.spentPassives?.includes(def.id)) continue;
    const owned = p.passives.find((x) => x.id === def.id);
    const level = (owned?.level ?? 0) + 1;
    if (level > def.maxLevel || (!owned && slottedPassives(p) >= passiveLimit(w))) continue;
    // Una pasiva que completa una receta (nueva, o al máximo si la receta lo pide) se avisa en la opción.
    const completes = EVOLUTIONS.find((evo) => evo.passives.includes(def.id) && !recipeMet(w, evo) && recipeMet(w, evo, { id: def.id, level }));
    out.push({
      choice: {
        kind: 'passive',
        id: def.id,
        name: def.name,
        icon: def.icon,
        level,
        text: def.text,
        ...(completes ? { evolves: completes.def.name } : {}),
      },
      weight: owned ? 3 : 2,
    });
  }
  return out;
}

function pickWeighted(w: World, options: { choice: UpgradeChoice; weight: number }[]): UpgradeChoice {
  let roll = rand(w) * options.reduce((s, o) => s + o.weight, 0);
  for (let i = 0; i < options.length; i++) {
    roll -= options[i].weight;
    if (roll <= 0) return options.splice(i, 1)[0].choice;
  }
  return options.pop()!.choice;
}

const PURGE_CHOICE: UpgradeChoice = {
  kind: 'purge',
  id: 'purge',
  name: 'Purga',
  icon: 'i_purge',
  level: 1,
  text: 'Elige armas y pasivas para eliminarlas y liberar sus huecos. ¡Cuidado con quedarte indefenso!',
};

const FALLBACKS: UpgradeChoice[] = [
  { kind: 'gold', id: 'gold', name: 'Bolsa de oro', icon: 'i_coin', level: 1, text: '+30 de oro' },
  { kind: 'heal', id: 'heal', name: 'Poción', icon: 'i_heart', level: 1, text: 'Recupera 40 de vida' },
];

/** Opciones de una subida de nivel: 3. Con todo al máximo, oro o curación. */
export function rollChoices(w: World): UpgradeChoice[] {
  const options = pool(w);
  const choices: UpgradeChoice[] = [];
  if (options.length === 0) choices.push(...FALLBACKS);
  else while (choices.length < 3 && options.length > 0) choices.push(pickWeighted(w, options));
  // Mejora especial de eliminar: sustituye a la última opción (también con el inventario lleno o todo al máximo).
  if (w.purgeAt !== undefined && w.player.level >= w.purgeAt) choices[choices.length - 1] = PURGE_CHOICE;
  return choices;
}

/** La pantalla de mejora es la elección de forma del bacalao (sin repetir ni descartar). */
export const choosingForm = (w: World) => w.choices.some((c) => c.kind === 'form');

/** Repite las opciones de la subida de nivel (gasta una repetición). Devuelve si se pudo. */
export function rerollChoices(w: World): boolean {
  const p = w.player;
  if (w.phase !== 'levelup' || (p.rerolls ?? 0) <= 0 || choosingForm(w) || w.choices.some((c) => c.bonus)) return false;
  p.rerolls -= 1;
  w.choices = rollChoices(w);
  return true;
}

/** Descarta una opción para el resto de la partida (gasta un descarte) y vuelve a sacar opciones. */
export function banishChoice(w: World, index: number): boolean {
  const p = w.player;
  const choice = w.choices[index];
  if (w.phase !== 'levelup' || (p.banishes ?? 0) <= 0 || !choice || choice.bonus || (choice.kind !== 'weapon' && choice.kind !== 'passive')) return false;
  (p.banished ??= []).push(choice.id);
  p.banishes -= 1;
  w.choices = rollChoices(w);
  return true;
}

/**
 * Formas que se pueden elegir tras una evolución del bacalao: cada evolución desbloquea la siguiente (en orden, sin
 * saltarse ninguna) y las ya desbloqueadas se pueden repetir. Desde la sexta, también el Milagro.
 */
export function formChoices(w: World, index: number): UpgradeChoice[] {
  const evos = w.player.weapons[index]?.evos ?? 0;
  const ids = [...TUNA_IDS.slice(0, Math.min(TUNA_IDS.length, evos + 1)), ...(evos >= 6 ? ['miracle'] : [])];
  return ids.map((id) => {
    const def = WEAPON_BY_ID.get(id)!;
    return { kind: 'form', id, name: def.name, icon: def.icon, level: 1, text: def.description };
  });
}

/** Cambia el bacalao a la forma elegida: nivel 1, con las mejoras heredadas de todas las anteriores. */
export function applyForm(w: World, index: number, id: string) {
  const p = w.player;
  const old = p.weapons[index];
  if (!old) return;
  const next = newWeapon(id);
  Object.assign(next, { carry: old.carry, evos: old.evos, forms: old.forms, dealt: old.dealt, ...(old.bonus ? { bonus: true } : {}) });
  next.stats = statsAt(WEAPON_BY_ID.get(id)!, 1, old.carry);
  // El Milagro ya está al máximo (sube por encima solo con la build completa, como las evoluciones).
  if (id === 'miracle') {
    next.level = maxLevelOf(id);
    next.timers = (old.forms ?? []).map((_, i) => 0.3 + i * 0.2);
  }
  p.weapons[index] = next;
}

export function applyChoice(w: World, choice: UpgradeChoice) {
  const p = w.player;
  if (choice.kind === 'gold') w.gold += 30;
  else if (choice.kind === 'heal') heal(w, 40);
  else if (choice.kind === 'weapon') {
    const owned = p.weapons.find((x) => x.id === choice.id);
    if (!owned) p.weapons.push(choice.bonus ? Object.assign(newWeapon(choice.id), { bonus: true }) : newWeapon(choice.id));
    else {
      owned.level = choice.level;
      owned.stats = statsAt(WEAPON_BY_ID.get(owned.id)!, owned.level, owned.carry);
      // Sobremejora: estallido del color de su tramo, más grande en los hitos y al despertar un tramo nuevo.
      const extra = overLevels(owned.id, owned.level);
      if (extra > 0) {
        const tier = overTier(extra);
        const big = extra % OVERLEVEL.milestone === 0 || tier > overTier(extra - 1);
        emit(w, { type: 'surge', x: p.x, y: p.y, color: OVER_TIER_COLORS[tier], power: big ? 2 : 1 });
        if (big) emit(w, { type: 'hitstop', seconds: 0.12 });
      }
    }
  } else if (choice.kind === 'evolution') {
    // Arma evolucionada extra, en un hueco extra (no ocupa ninguno de los normales).
    p.weapons.push(Object.assign(newWeapon(choice.id), { bonus: true }));
  } else if (choice.kind === 'passive') {
    const owned = p.passives.find((x) => x.id === choice.id);
    if (owned) owned.level = choice.level;
    else p.passives.push({ id: choice.id, level: 1, ...(choice.bonus ? { bonus: true } : {}) });
    recomputeStats(w);
  }
}

/**
 * Opciones de una elección de santuario (no ocupan hueco de arma ni de pasiva). Pasiva y arma: el catálogo entero de
 * las que aún no se tienen en la partida, para escoger una. Evolución: tres al azar.
 */
export function pickChoices(w: World, kind: PickKind): UpgradeChoice[] {
  const p = w.player;
  const skip = (id: string) => p.banished?.includes(id) || p.spentPassives?.includes(id);
  if (kind === 'passive')
    return PASSIVES.filter((def) => !skip(def.id) && !p.passives.some((x) => x.id === def.id)).map((def) => ({
      kind,
      id: def.id,
      name: def.name,
      icon: def.icon,
      level: 1,
      text: def.text,
      bonus: true,
    }));
  if (kind === 'weapon')
    return WEAPONS.filter((def) => !skip(def.id) && !p.weapons.some((x) => x.id === def.id) && canAddWeapon(w, def)).map((def) => ({
      kind,
      id: def.id,
      name: def.name,
      icon: def.icon,
      level: 1,
      text: def.description,
      bonus: true,
    }));
  // Cualquier evolución que aún no se tenga: no hace falta el arma base ni sus pasivas.
  const options: { choice: UpgradeChoice; weight: number }[] = [];
  for (const evo of EVOLUTIONS) {
    if (p.weapons.some((x) => x.id === evo.def.id)) continue;
    options.push({ choice: { kind, id: evo.def.id, name: evo.def.name, icon: evo.def.icon, level: 1, text: evo.def.description, bonus: true }, weight: 1 });
  }
  const choices: UpgradeChoice[] = [];
  while (choices.length < 3 && options.length > 0) choices.push(pickWeighted(w, options));
  return choices;
}

/** Empieza la siguiente elección de santuario pendiente (si la hay): deja la partida en el menú de mejoras. */
export function startPicks(w: World): boolean {
  while ((w.pendingPicks?.length ?? 0) > 0) {
    const choices = pickChoices(w, w.pendingPicks![0]);
    if (choices.length > 0) {
      w.phase = 'levelup';
      w.choices = choices;
      return true;
    }
    w.pendingPicks!.shift();
  }
  return false;
}

/**
 * Cofres: la cantidad de oro es aleatoria y crece con las mejoras. Los rangos son para
 * nivel 1, modo normal y Greed 1; el nivel, el modo reflejo y Greed los escalan después.
 */
export const CHEST = {
  odds: [0.03, 0.05, 0.1, 0.17],
  // Rangos amplios (09/12/2026): un cofre de 5 mejoras puede dar el doble que otro igual.
  gold: [
    { min: 200, max: 1000 },
    { min: 1000, max: 2000 },
    { min: 2000, max: 4000 },
    { min: 3000, max: 6000 },
    { min: 4000, max: 8000 },
  ],
  /** Cofre de jefe de escenario: siempre más que el mejor cofre normal. */
  boss: { min: 8500, max: 10_000 },
  /** Cofre del jefe de nivel: su oro es fijo, sin los multiplicadores de los demás. */
  levelBoss: { min: 10_000, max: 15_000 },
  heal: 0.3,
};

/** Cofre: evoluciona las armas que lo tengan listo y, si no, mejora al azar objetos que ya tengas; da oro. */
export function openChest(w: World, boss = false, levelBoss = false) {
  const roll = rand(w);
  // Probabilidades acumuladas de 5, 4, 3 y 2 mejoras; si no, 1.
  let count = 1;
  let acc = 0;
  for (let i = 0; i < CHEST.odds.length; i++) {
    acc += CHEST.odds[i];
    if (roll < acc) {
      count = 5 - i;
      break;
    }
  }
  const rewards: UpgradeChoice[] = [];
  for (let i = 0; i < count; i++) {
    const ready = w.player.weapons.filter((ws) => evolutionReady(w, ws));
    if (ready.length > 0) {
      const ws = ready[Math.floor(rand(w) * ready.length)];
      rewards.push(evolve(w, ws, evolutionReady(w, ws)!));
      continue;
    }
    // Solo mejoras de lo que ya se tiene: un cofre nunca ocupa un hueco nuevo.
    const options = pool(w).filter((o) => o.choice.level > 1);
    const choice = options.length > 0 ? pickWeighted(w, options) : FALLBACKS[0];
    applyChoice(w, choice);
    rewards.push(choice);
  }
  heal(w, w.player.stats.maxHp * CHEST.heal);
  const range = levelBoss ? CHEST.levelBoss : boss ? CHEST.boss : CHEST.gold[count - 1];
  const baseGold = range.min + Math.floor(rand(w) * (range.max - range.min + 1));
  const gold = levelBoss ? baseGold : Math.round(baseGold * runGold(w.config) * w.player.stats.greed);
  w.gold += gold;
  w.chestGold = gold;
  w.chestRewards = rewards;
}
