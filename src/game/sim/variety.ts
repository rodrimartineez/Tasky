import { ENEMY_BY_ID } from '../content/enemies';
import {
  BOSS_VARIANTS,
  ECLIPSE,
  ELITE_TRAITS,
  METEORS,
  MODIFIERS,
  RUN_EVENT_NAMES,
  RUN_EVENTS,
  SHRINE_BY_ID,
  SHRINE_OFFERS,
  SHRINES,
  TRAITS,
  type RunEventKind,
  type RunModifier,
} from '../content/variety';
import { damageScale, dropPickup, emit, heal, hpScale, modifierOf, near, queryNear, rand, relocateOffScreen, ringPoint, seededRandom, spawnEnemy } from './core';
import { TIMELINE, type Enemy, type EnemyDef, type RunConfig, type Stats, type World } from './types';
import { grantBonusWeapon, hasReadyEvolution, openChest, pickChoices, recomputeStats, startPicks } from './upgrades';

/**
 * Variedad de las partidas (content/variety.ts): modificador, sucesos por sorpresa, santuarios, variantes de los jefes
 * del escenario y rasgos de los élites. Solo con `config.variety`. Los sorteos de la partida (modificador, momentos de
 * los sucesos y santuarios) salen de la semilla sin consumir el azar de la partida.
 */

/** Modificador de una partida (siempre el mismo para la misma semilla). */
export const rollModifier = (seed: number): RunModifier => MODIFIERS[Math.floor(seededRandom(seed, 0x1f83d9ab)() * MODIFIERS.length)];

/** Configuración con las estadísticas del modificador aplicadas (createWorld la usa antes de crear al jugador). */
export function withModifier(config: RunConfig, mod: RunModifier): RunConfig {
  if (!mod.stats) return config;
  const stats: Stats = { ...config.stats };
  mod.stats(stats);
  return { ...config, stats };
}

/** `count` momentos al azar, uno en cada tramo igual entre `from` y `to` (nunca dos juntos). */
function slots(roll: () => number, count: number, from: number, to: number): number[] {
  const span = (to - from) / count;
  return Array.from({ length: count }, (_, i) => from + span * (i + 0.15 + roll() * 0.7));
}

/** Momentos de los sucesos: uno de cada tipo en su ventana, separados al menos `RUN_EVENTS.gap` s, en orden. */
export function eventSchedule(seed: number): { at: number; kind: RunEventKind }[] {
  const roll = seededRandom(seed, 0x2c1b3c6d);
  const { windows, gap } = RUN_EVENTS;
  const at = (kind: RunEventKind) => windows[kind].from + roll() * (windows[kind].to - windows[kind].from);
  const meteors = at('meteors');
  let eclipse = at('eclipse');
  // Si caen demasiado juntos se vuelve a sortear el eclipse (siempre hay sitio: su ventana es mucho más amplia).
  for (let i = 0; i < 20 && Math.abs(eclipse - meteors) < gap; i++) eclipse = at('eclipse');
  if (Math.abs(eclipse - meteors) < gap) eclipse = meteors + gap;
  return [
    { at: meteors, kind: 'meteors' as const },
    { at: eclipse, kind: 'eclipse' as const },
  ].sort((a, b) => a.at - b.at);
}

/** Sorteo inicial: modificador, sucesos, santuarios y el cofre de la Bendición. */
export function initVariety(w: World, mod: RunModifier) {
  const { seed } = w.config;
  w.modifier = mod.id;
  w.runEvents = eventSchedule(seed);
  w.runEventsDone = 0;
  w.shrineTimes = slots(seededRandom(seed, 0x297a2d39), SHRINES.count, SHRINES.from, SHRINES.to);
  w.shrinesSpawned = 0;
  if (mod.chest) dropPickup(w, 'chest', 0, 26, 1);
  w.notice = { text: `${mod.name}: ${mod.text}`, until: 6 };
}

/** Ritmo de aparición extra del modificador y del eclipse. */
export const varietyDensity = (w: World) => (modifierOf(w)?.density ?? 1) * ((w.eclipseUntil ?? 0) > w.time ? ECLIPSE.density : 1);

/** Enemigo que aparece ahora en el escenario (el último de las reglas activas): eclipses y escoltas. */
function currentEnemy(w: World): EnemyDef | undefined {
  const minute = Math.min(29.9, (w.time * TIMELINE) / 60);
  const rule = w.config.stage.spawns.filter((r) => minute >= r.from && minute < r.to).pop() ?? w.config.stage.spawns[0];
  return rule && ENEMY_BY_ID.get(rule.enemy);
}

const notify = (w: World, text: string, seconds = 3) => void (w.notice = { text, until: w.time + seconds });

/** Un punto a `distance` del jugador en una dirección al azar. */
function around(w: World, distance: number) {
  const a = rand(w) * Math.PI * 2;
  return { x: w.player.x + Math.cos(a) * distance, y: w.player.y + Math.sin(a) * distance };
}

function startEvent(w: World, kind: RunEventKind) {
  // Las partidas guardadas pueden traer sucesos retirados (mercader y estampida, 02/12/2026): se ignoran.
  if (!(kind in RUN_EVENT_NAMES)) return;
  notify(w, RUN_EVENT_NAMES[kind], 4);
  emit(w, { type: 'shake', power: 3 });
  if (kind === 'meteors') {
    w.meteorsUntil = w.time + METEORS.duration;
    w.meteorNext = w.time;
  } else {
    w.eclipseUntil = w.time + ECLIPSE.duration;
    const def = currentEnemy(w);
    for (let i = 0; i < ECLIPSE.elites && def; i++) {
      const at = ringPoint(w);
      spawnEnemy(w, def, at.x, at.y, true);
    }
  }
}

/** Meteorito: zona de aviso cerca del jugador que, al caer, daña al jugador y a los enemigos del círculo. */
function meteor(w: World) {
  const a = rand(w) * Math.PI * 2;
  const r = Math.sqrt(rand(w)) * METEORS.spread;
  (w.hazards ??= []).push({
    x: w.player.x + Math.cos(a) * r,
    y: w.player.y + Math.sin(a) * r,
    at: w.time + METEORS.warn,
    radius: METEORS.radius,
    damage: METEORS.damage * damageScale(w),
    enemyDamage: METEORS.enemyDamage * hpScale(w),
    color: 0xff8a3c,
  });
}

/** Jefe del escenario recién aparecido: a veces enfurecido o con escolta (nunca dos seguidos). */
export function rollBossVariant(w: World, boss: Enemy) {
  const roll = rand(w);
  const special = w.lastBossVariant || w.enemies.some((e) => e !== boss && !e.dead && e.variant);
  w.lastBossVariant = false;
  if (special) return;
  w.lastBossVariant = roll < BOSS_VARIANTS.enraged.chance + BOSS_VARIANTS.escort.chance;
  const { enraged, escort } = BOSS_VARIANTS;
  if (roll < enraged.chance) {
    boss.variant = 'enraged';
    boss.speed *= enraged.speed;
    boss.hp *= enraged.hp;
    boss.maxHp *= enraged.hp;
    notify(w, '¡Jefe enfurecido! Más fuerte, pero con doble botín');
  } else if (roll < enraged.chance + escort.chance) {
    boss.variant = 'escort';
    const def = currentEnemy(w);
    for (let i = 0; i < escort.count && def; i++) {
      const a = (i / escort.count) * Math.PI * 2;
      spawnEnemy(w, def, boss.x + Math.cos(a) * escort.distance, boss.y + Math.sin(a) * escort.distance, false, true);
    }
    notify(w, '¡Jefe con escolta!');
  }
}

/** Rasgos de los élites: charcos, saltos y curas (el escudo y la división van en sim/core.ts). */
function updateTraits(w: World, dt: number) {
  for (const e of w.enemies) {
    if (e.dead || !e.trait || e.trait === 'armored' || e.trait === 'splitter') continue;
    e.traitT = (e.traitT ?? 0) - dt;
    if (e.traitT > 0) continue;
    const color = ELITE_TRAITS[e.trait].color;
    if (e.trait === 'puddles') {
      e.traitT = TRAITS.puddleEvery;
      const { radius, life, damage } = TRAITS.puddle;
      (w.hazards ??= []).push({ x: e.x, y: e.y, at: w.time, until: w.time + life, radius, damage: e.damage * damage, kind: 'zone', color });
    } else if (e.trait === 'blink') {
      e.traitT = TRAITS.blinkEvery;
      relocateOffScreen(w, e);
    } else {
      e.traitT = TRAITS.healEvery;
      const count = queryNear(e.x, e.y, TRAITS.healRadius);
      for (let i = 0; i < count; i++) {
        const o = near[i];
        if (o.def.ai !== 'boss') o.hp = Math.min(o.maxHp, o.hp + o.maxHp * TRAITS.heal);
      }
      emit(w, { type: 'ring', x: e.x, y: e.y, radius: TRAITS.healRadius, color });
    }
  }
}

/** Santuarios: aparecen cerca del jugador; entrar en su círculo abre al momento la elección entre dos ofertas. */
function updateShrines(w: World) {
  const times = w.shrineTimes ?? [];
  if ((w.shrinesSpawned ?? 0) < times.length && times[w.shrinesSpawned ?? 0] <= w.time) {
    w.shrinesSpawned = (w.shrinesSpawned ?? 0) + 1;
    w.shrine = { ...around(w, SHRINES.distance), until: w.time + SHRINES.duration };
    notify(w, '¡Ha aparecido un santuario! Pasa por su círculo para usarlo');
  }
  const s = w.shrine;
  if (!s) return;
  if (w.time >= s.until) {
    w.shrine = undefined;
    return;
  }
  // Se activa en cuanto se entra en su círculo: sin quedarse quieto (y sin recibir golpes mientras tanto).
  if (Math.hypot(w.player.x - s.x, w.player.y - s.y) >= SHRINES.radius || w.player.hp <= 0) return;
  // Dos ofertas distintas (la ofrenda solo si hay oro que ofrecer).
  // Los huecos extra salen con poca probabilidad y solo mientras no se tengan.
  const taken = (id: string) =>
    id === 'slotweapon' ? !!w.extraWeaponSlot : id === 'slotpassive' ? !!w.extraPassiveSlot : (w.rareShrinesUsed ?? []).includes(id);
  const pool = SHRINE_OFFERS.filter(
    (o) =>
      (o.id !== 'offering' || w.gold >= 10) &&
      (o.id !== 'bonusevo' || hasReadyEvolution(w)) &&
      (o.id !== 'bonusweapon' || pickChoices(w, 'weapon').length > 0) &&
      (!o.rare || (!taken(o.id) && rand(w) < SHRINES.slotChance)),
  ).map((o) => o.id);
  const first = pool.splice(Math.floor(rand(w) * pool.length), 1)[0];
  const second = pool[Math.floor(rand(w) * pool.length)];
  w.shrineOffers = [first, second];
  w.shrine = undefined;
  w.phase = 'shrine';
}

/** Cambia las estadísticas base de la partida (las de `config`) y las recalcula con las pasivas. */
function changeStats(w: World, change: (s: Stats) => void) {
  const stats = { ...w.config.stats };
  change(stats);
  w.config = { ...w.config, stats };
  recomputeStats(w);
}

/** Ofertas de santuario que solo cambian estadísticas (ventaja y precio). */
const SHRINE_TRADES: Record<string, (s: Stats) => void> = {
  glass: (s) => {
    s.might *= 1.3;
    s.maxHp *= 0.75;
  },
  might: (s) => {
    s.might *= 1.15;
    s.maxHp *= 0.9;
  },
  vigor: (s) => {
    s.maxHp *= 1.25;
    s.might *= 0.85;
  },
  regen: (s) => {
    s.regen += 2;
    s.area *= 0.9;
  },
  iron: (s) => {
    s.armor += 2;
    s.moveSpeed *= 0.9;
  },
  haste: (s) => {
    s.cooldown *= 0.85;
    s.maxHp *= 0.85;
  },
  cadence: (s) => {
    s.cooldown *= 0.8;
    s.might *= 0.9;
  },
  bulwark: (s) => {
    s.armor += 1;
    s.maxHp *= 1.1;
    s.moveSpeed *= 0.9;
  },
  reach: (s) => {
    s.area *= 1.2;
    s.projSpeed *= 0.9;
  },
  eye: (s) => {
    s.critChance += 0.1;
    s.maxHp *= 0.9;
  },
  thirst: (s) => {
    s.leech += 0.03;
    s.moveSpeed *= 0.9;
  },
  fever: (s) => {
    s.greed *= 1.4;
    s.curse = (s.curse ?? 1) * 1.1;
  },
  scholar: (s) => {
    s.growth += 0.25;
    s.area *= 0.85;
  },
  phoenix: (s) => {
    s.revival += 1;
    s.maxHp *= 0.8;
  },
  magnet: (s) => {
    s.pickup *= 1.6;
    s.might *= 0.9;
  },
  volley: (s) => {
    s.amount += 1;
    s.might *= 0.8;
  },
  echo: (s) => {
    s.duration *= 1.25;
    s.projSpeed *= 0.85;
  },
  bloom: (s) => {
    s.regen += 1.5;
    s.might *= 0.9;
  },
  tithe: (s) => {
    s.rerolls += 2;
    s.growth -= 0.15;
  },
};

/** Aplica una oferta de santuario (content/variety.ts `SHRINE_OFFERS`). */
function applyShrine(w: World, id: string) {
  const p = w.player;
  const trade = SHRINE_TRADES[id];
  if (trade) changeStats(w, trade);
  // `rerolls` y `revival` también se llevan en el jugador: se ponen al día aquí.
  if (id === 'tithe') p.rerolls += 2;
  switch (id) {
    case 'arsenal': {
      // Siempre una arma nueva y adicional: no ocupa ninguno de los huecos.
      grantBonusWeapon(w);
      changeStats(w, (s) => void (s.maxHp *= 0.8));
      break;
    }
    case 'slotweapon':
      w.extraWeaponSlot = true;
      break;
    case 'slotpassive':
      w.extraPassiveSlot = true;
      break;
    case 'treasure':
      w.gold += 5000;
      changeStats(w, (s) => void (s.curse = (s.curse ?? 1) * 1.1));
      break;
    // Elecciones fuera del inventario: se abren en el menú de mejoras al terminar el santuario.
    case 'bonuspassive':
      (w.pendingPicks ??= []).push('passive');
      break;
    case 'bonusweapon':
      (w.pendingPicks ??= []).push('weapon');
      break;
    case 'bonusevo':
      (w.pendingPicks ??= []).push('evolution');
      break;
    case 'cursed':
      changeStats(w, (s) => void (s.curse = (s.curse ?? 1) * 1.15));
      openChest(w, true);
      break;
    case 'offering':
      w.gold -= Math.floor(w.gold / 2);
      openChest(w, true);
      break;
    case 'wisdom':
      w.pendingLevels += 2;
      changeStats(w, (s) => void (s.maxHp *= 0.9));
      break;
    case 'wind':
      changeStats(w, (s) => {
        s.moveSpeed *= 1.2;
        s.area *= 0.9;
      });
      break;
    case 'spring':
      changeStats(w, (s) => {
        s.maxHp *= 1.15;
        s.might *= 0.9;
      });
      heal(w, p.stats.maxHp);
      break;
  }
  emit(w, { type: 'surge', x: p.x, y: p.y, color: 0xb58cff, power: 2 });
}

/** Elige una de las ofertas del santuario (`index`) o ninguna (−1) y la partida sigue. */
export function chooseShrine(w: World, index: number) {
  if (w.phase !== 'shrine') return;
  const id = w.shrineOffers?.[index];
  if (id) {
    applyShrine(w, id);
    if (SHRINE_BY_ID.get(id)?.rare) (w.rareShrinesUsed ??= []).push(id);
  }
  w.shrineOffers = undefined;
  w.player.hurtTimer = Math.max(w.player.hurtTimer, 1);
  // Elección pendiente (pasiva, arma o evolución fuera del inventario): se abre ya; si no hay opciones, se pierde.
  if (startPicks(w)) return;
  w.pendingPicks = [];
  w.phase = 'playing';
}

/** Un paso de la variedad (tras los objetos del suelo). */
export function updateVariety(w: World, dt: number) {
  const events = w.runEvents ?? [];
  while ((w.runEventsDone ?? 0) < events.length && events[w.runEventsDone ?? 0].at <= w.time) {
    startEvent(w, events[w.runEventsDone ?? 0].kind);
    w.runEventsDone = (w.runEventsDone ?? 0) + 1;
  }
  if ((w.meteorsUntil ?? 0) > w.time && w.time >= (w.meteorNext ?? 0)) {
    w.meteorNext = (w.meteorNext ?? w.time) + METEORS.every;
    meteor(w);
  }
  updateTraits(w, dt);
  updateShrines(w);
}
