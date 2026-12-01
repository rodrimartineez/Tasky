import { ENEMY_BY_ID } from '../content/enemies';
import {
  BOSS_VARIANTS,
  ECLIPSE,
  ELITE_TRAITS,
  FURY,
  MERCHANT,
  METEORS,
  MODIFIERS,
  RUN_EVENT_NAMES,
  RUN_EVENTS,
  SHRINE_OFFERS,
  SHRINES,
  STAMPEDE,
  TRAITS,
  type RunEventKind,
  type RunModifier,
} from '../content/variety';
import { damageScale, dropPickup, emit, FURY_ACTIVE, heal, hpScale, modifierOf, near, queryNear, rand, ringPoint, seededRandom, spawnEnemy } from './core';
import { runGold } from './difficulty';
import { TIMELINE, type Enemy, type EnemyDef, type RunConfig, type Stats, type World } from './types';
import { applyChoice, openChest, recomputeStats, rollChoices } from './upgrades';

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

/** Sorteo inicial: modificador, sucesos (sin repetir tipo), santuarios y el cofre de la Bendición. */
export function initVariety(w: World, mod: RunModifier) {
  const { seed } = w.config;
  w.modifier = mod.id;
  const roll = seededRandom(seed, 0x2c1b3c6d);
  const kinds: RunEventKind[] = ['meteors', 'stampede', 'eclipse', 'merchant'];
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(roll() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  w.runEvents = slots(roll, RUN_EVENTS.count, RUN_EVENTS.from, RUN_EVENTS.to).map((at, i) => ({ at, kind: kinds[i] }));
  w.runEventsDone = 0;
  w.shrineTimes = slots(seededRandom(seed, 0x297a2d39), SHRINES.count, SHRINES.from, SHRINES.to);
  w.shrinesSpawned = 0;
  w.fury = 0;
  if (mod.chest) dropPickup(w, 'chest', 0, 26, 1);
  w.notice = { text: `${mod.name}: ${mod.text}`, until: 6 };
}

/** Ritmo de aparición extra del modificador y del eclipse. */
export const varietyDensity = (w: World) => (modifierOf(w)?.density ?? 1) * ((w.eclipseUntil ?? 0) > w.time ? ECLIPSE.density : 1);

/** Enemigo que aparece ahora en el escenario (el último de las reglas activas): estampidas, eclipses y escoltas. */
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
  notify(w, RUN_EVENT_NAMES[kind], 4);
  emit(w, { type: 'shake', power: 3 });
  if (kind === 'meteors') {
    w.meteorsUntil = w.time + METEORS.duration;
    w.meteorNext = w.time;
  } else if (kind === 'eclipse') {
    w.eclipseUntil = w.time + ECLIPSE.duration;
    const def = currentEnemy(w);
    for (let i = 0; i < ECLIPSE.elites && def; i++) {
      const at = ringPoint(w);
      spawnEnemy(w, def, at.x, at.y, true);
    }
  } else if (kind === 'merchant') {
    const at = around(w, MERCHANT.distance);
    const price = Math.round((MERCHANT.price + MERCHANT.perMinute * (w.time / 60)) * runGold(w.config));
    w.merchant = { ...at, until: w.time + MERCHANT.duration, price, hold: 0 };
  } else stampede(w);
}

/** Una fila de enemigos muy rápidos cruza la pantalla en línea recta por un lado, con un hueco para pasar. */
function stampede(w: World) {
  const def = currentEnemy(w);
  if (!def) return;
  const a = rand(w) * Math.PI * 2;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  const gap = (rand(w) - 0.5) * STAMPEDE.width * 0.6;
  const start = ringPoint(w, a + Math.PI, 330);
  for (let i = 0; i < STAMPEDE.count; i++) {
    const offset = -STAMPEDE.width / 2 + (i / (STAMPEDE.count - 1)) * STAMPEDE.width;
    if (Math.abs(offset - gap) < STAMPEDE.gap / 2) continue;
    const e = spawnEnemy(w, def, start.x - dy * offset, start.y + dx * offset);
    e.rush = true;
    const speed = Math.max(e.speed, 40) * STAMPEDE.speed;
    e.vx = dx * speed;
    e.vy = dy * speed;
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

/** Jefe del escenario recién aparecido: a veces enfurecido o con escolta. */
export function rollBossVariant(w: World, boss: Enemy) {
  const roll = rand(w);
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
  const p = w.player;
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
      emit(w, { type: 'puff', x: e.x, y: e.y, color, count: 8 });
      const a = rand(w) * Math.PI * 2;
      e.x = p.x + Math.cos(a) * TRAITS.blinkDistance;
      e.y = p.y + Math.sin(a) * TRAITS.blinkDistance;
      emit(w, { type: 'puff', x: e.x, y: e.y, color, count: 8 });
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

/** Mercader: quedarse a su lado compra un cofre si llega el oro de la partida. */
function updateMerchant(w: World, dt: number) {
  const m = w.merchant;
  if (!m) return;
  if (w.time >= m.until) {
    w.merchant = undefined;
    return;
  }
  const near = Math.hypot(w.player.x - m.x, w.player.y - m.y) < MERCHANT.radius;
  m.hold = near && w.gold >= m.price ? m.hold + dt : 0;
  if (m.hold < MERCHANT.hold) return;
  w.gold -= m.price;
  w.merchant = undefined;
  openChest(w, false);
  emit(w, { type: 'ring', x: m.x, y: m.y, radius: 30, color: 0xffd25a });
}

/** Santuarios: aparecen cerca del jugador; quedarse en su círculo abre la elección entre dos ofertas. */
function updateShrines(w: World, dt: number) {
  const times = w.shrineTimes ?? [];
  if ((w.shrinesSpawned ?? 0) < times.length && times[w.shrinesSpawned ?? 0] <= w.time) {
    w.shrinesSpawned = (w.shrinesSpawned ?? 0) + 1;
    w.shrine = { ...around(w, SHRINES.distance), until: w.time + SHRINES.duration, hold: 0 };
    notify(w, '¡Ha aparecido un santuario! Quédate en su círculo para usarlo');
  }
  const s = w.shrine;
  if (!s) return;
  if (w.time >= s.until) {
    w.shrine = undefined;
    return;
  }
  const inside = Math.hypot(w.player.x - s.x, w.player.y - s.y) < SHRINES.radius;
  s.hold = inside ? s.hold + dt : Math.max(0, s.hold - dt * 2);
  if (s.hold < SHRINES.hold || w.player.hp <= 0) return;
  // Dos ofertas distintas (la ofrenda solo si hay oro que ofrecer).
  const pool = SHRINE_OFFERS.filter((o) => o.id !== 'offering' || w.gold >= 10).map((o) => o.id);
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

/** Aplica una oferta de santuario (content/variety.ts `SHRINE_OFFERS`). */
function applyShrine(w: World, id: string) {
  const p = w.player;
  switch (id) {
    case 'arsenal': {
      // Un arma nueva si hay hueco; si no, una mejora de un arma que ya se lleva.
      const weapons = rollChoices(w).filter((c) => c.kind === 'weapon');
      const pick = weapons.find((c) => c.level === 1) ?? weapons[0];
      if (pick) applyChoice(w, pick);
      changeStats(w, (s) => void (s.maxHp *= 0.8));
      break;
    }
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
  if (id) applyShrine(w, id);
  w.shrineOffers = undefined;
  w.phase = 'playing';
  w.player.hurtTimer = Math.max(w.player.hurtTimer, 1);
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
  updateMerchant(w, dt);
  updateShrines(w, dt);
  if (!FURY_ACTIVE(w)) w.fury = Math.max(0, (w.fury ?? 0) - FURY.decay * dt);
}
