import { behaviourOf, hitFxOf, isFireWeapon, WEAPON_BY_ID } from '../content/weapons';
import { damageEnemy, emit, heal, healPlayer, HOOKS, hurtPlayer, near, nearestEnemy, ON_HIT, queryNear, rand, weaponBoost } from './core';
import { statsAt } from './upgrades';
import type { Enemy, ProjKind, Projectile, WeaponState, World } from './types';

/**
 * Comportamiento de cada arma (clave = id en content/weapons.ts) y movimiento de los proyectiles. La referencia
 * mecánica es la del género survivors: cada arma conserva su patrón de ataque, alcance y efectos.
 */

/** Media pantalla visible alrededor del jugador (render/renderer.ts: lado corto 260 px, apaisada ~16:9). */
const VIEW = { hw: 230, hh: 130 };
const viewOf = (w: World) => w.view ?? VIEW;

function spawnProjectile(w: World, kind: ProjKind, sprite: string, weapon: number, x: number, y: number): Projectile {
  const p: Projectile = {
    kind,
    sprite,
    weapon,
    x,
    y,
    vx: 0,
    vy: 0,
    damage: 0,
    radius: 4,
    life: 1,
    pierce: 1,
    knockback: 0,
    angle: 0,
    orbitR: 0,
    sx: x,
    sy: y,
    tx: x,
    ty: y,
    total: 1,
    hit: [],
    dead: false,
  };
  w.projectiles.push(p);
  return p;
}

/** Dispara `n` proyectiles (1 si el arma los suelta en ráfaga, uno tras otro). */
type Fire = (w: World, ws: WeaponState, index: number, n: number) => void;

/** Sprite del proyectil de un arma: el de su evolución si lo tiene, y si no el de siempre. */
const look = (ws: WeaponState, fallback: string) => WEAPON_BY_ID.get(ws.id)?.proj ?? fallback;
const tint = (ws: WeaponState, fallback: number) => WEAPON_BY_ID.get(ws.id)?.color ?? fallback;
const facing = (w: World) => Math.atan2(w.player.dirY, w.player.dirX);
/** Lado horizontal al que mira el jugador (1 derecha, −1 izquierda). */
const side = (w: World) => (w.player.dirX < 0 ? -1 : 1);

/** Efectos que no pueden ejecutarse mientras se recorre `near` (explosiones de críticos, charcos): al final del paso. */
const deferred: (() => void)[] = [];
function flush() {
  for (let i = 0; i < deferred.length; i++) deferred[i]();
  deferred.length = 0;
}

/** Ángulo hacia el enemigo más cercano en pantalla o, si no hay, hacia donde mira el jugador. */
function aimAngle(w: World, range = 150): number {
  const { player } = w;
  const target = nearestEnemy(w, player.x, player.y, range);
  return target ? Math.atan2(target.y - player.y, target.x - player.x) : facing(w);
}

/** Enemigos en pantalla (copia: se puede usar después de otras consultas). */
function onScreen(w: World): Enemy[] {
  const { player } = w;
  const { hw, hh } = viewOf(w);
  const count = queryNear(player.x, player.y, Math.hypot(hw + 10, hh + 10));
  const out: Enemy[] = [];
  for (let i = 0; i < count; i++) {
    const e = near[i];
    if (Math.abs(e.x - player.x) < hw + 10 && Math.abs(e.y - player.y) < hh + 10 && e.def.ai !== 'reaper') out.push(e);
  }
  return out;
}

const pick = <T>(w: World, list: T[]): T | null => (list.length > 0 ? list[Math.floor(rand(w) * list.length)] : null);

/** Proyectil con los valores habituales del arma (daño, tamaño, vida, perforación y retroceso). */
function shot(w: World, ws: WeaponState, index: number, kind: ProjKind, sprite: string, angle: number, speed = ws.stats.speed * w.player.stats.projSpeed) {
  const { player } = w;
  const p = spawnProjectile(w, kind, look(ws, sprite), index, player.x, player.y);
  p.vx = Math.cos(angle) * speed;
  p.vy = Math.sin(angle) * speed;
  p.angle = angle;
  p.damage = ws.stats.damage;
  p.radius = ws.stats.area * player.stats.area;
  p.life = ws.stats.duration * player.stats.duration;
  p.pierce = ws.stats.pierce;
  p.knockback = ws.stats.knockback;
  return p;
}

/** Daño en círculo a todo lo que hay dentro. */
function blast(w: World, x: number, y: number, radius: number, damage: number, weapon: number, knockback: number, color: number, shake: number, secondary = false) {
  const fire = isFireWeapon(w.player.weapons[weapon]?.id ?? '');
  emit(w, { type: 'ring', x, y, radius, color, ...(fire ? { fire } : {}) });
  emit(w, { type: 'puff', x, y, color, count: 8 });
  if (shake) emit(w, { type: 'shake', power: shake });
  const count = queryNear(x, y, radius);
  const targets = near.slice(0, count);
  for (const e of targets) {
    const dx = e.x - x;
    const dy = e.y - y;
    const d = Math.hypot(dx, dy) || 1;
    damageEnemy(w, e, damage, weapon, (dx / d) * knockback, (dy / d) * knockback, secondary);
  }
}

/** Charco que daña cada `tick` segundos (Agua Bendita, formas del pez). */
function pool(w: World, weapon: number, sprite: string, x: number, y: number, radius: number, damage: number, life: number, tick: number, color: number) {
  const p = spawnProjectile(w, 'cloud', sprite, weapon, x, y);
  p.radius = radius;
  p.damage = damage;
  p.life = life;
  p.total = 0;
  p.vx = tick;
  p.color = color;
  return p;
}

/** Rayo o haz instantáneo: solo se dibuja (el daño lo hace quien lo lanza). */
function ray(w: World, weapon: number, x1: number, y1: number, x2: number, y2: number, width: number, color: number, life = 0.22, sprite = 'px') {
  const p = spawnProjectile(w, 'ray', sprite, weapon, x1, y1);
  p.tx = x2;
  p.ty = y2;
  p.radius = width;
  p.color = color;
  p.life = life;
  p.total = life;
  return p;
}

const FREEZE_TOUGH = 0.3;
const freezeFor = (e: Enemy, seconds: number) => {
  // La Muerte no se congela.
  if (e.def.ai === 'reaper') return;
  const tough = e.elite || e.def.ai === 'boss';
  e.freeze = Math.max(e.freeze ?? 0, seconds * (tough ? FREEZE_TOUGH : 1));
};

// ── Armas ───────────────────────────────────────────────────────────────────────────────────────

/** Látigo: tajo horizontal hacia donde mira; los siguientes, al otro lado y algo más arriba. */
const whip: Fire = (w, ws, index, n) => {
  const { player } = w;
  const reach = ws.stats.area * player.stats.area;
  const dir = side(w);
  for (let i = 0; i < n; i++) {
    const sx = i % 2 === 0 ? dir : -dir;
    const lift = -Math.floor(i / 2) * 10 - (i % 2) * 5;
    const cx = player.x + sx * reach * 0.5;
    const cy = player.y + lift;
    const count = queryNear(cx, cy, reach * 0.6);
    for (let j = 0; j < count; j++) {
      const e = near[j];
      if (Math.abs(e.y - cy) > 12 + e.radius || Math.abs(e.x - cx) > reach * 0.55 + e.radius) continue;
      damageEnemy(w, e, ws.stats.damage, index, sx * ws.stats.knockback, 0);
    }
    const p = spawnProjectile(w, 'slash', look(ws, 'x_slash'), index, cx, cy);
    p.angle = sx > 0 ? 0 : Math.PI;
    p.radius = reach;
    p.life = ws.stats.duration;
    p.total = ws.stats.duration;
  }
};

/**
 * Varita Arcana: el orbe rebota de enemigo en enemigo (tantas veces como la `pierce` del arma) y gana `ramp` de daño en
 * cada rebote; si no queda nadie nuevo cerca, vuelve a por el más cercano de los ya golpeados (`reach` px).
 * Varita Celeste: cada rebote traza una línea de constelación y estalla en estrella (`star`: radio y daño × el del orbe);
 * el último rebote lo remata una supernova (`nova`: radio y daño × el del orbe).
 */
export const WAND = { ramp: 0.2, reach: 220, star: { radius: 16, damage: 0.4 }, nova: { radius: 46, damage: 1.5 } };
const WAND_IDS = new Set(['spark', 'constellation']);
/** Varita: orbes lentos que rebotan al enemigo más cercano que no hayan golpeado y se hacen más fuertes con cada rebote. */
const wand: Fire = (w, ws, index, n) => {
  for (let i = 0; i < n; i++) {
    const p = shot(w, ws, index, 'bolt', 'x_spark', aimAngle(w) + (rand(w) - 0.5) * 0.08);
    p.pierce = 1; // el arma usa `pierce` como número de rebotes
    p.bounces = (p.bounces ?? 0) + ws.stats.pierce;
    p.color = ws.id === 'constellation' ? 0xfff0a0 : tint(ws, 0x9fd8ff);
  }
};

/**
 * Biblia Profana: cada `every` s los libros se lanzan hacia fuera (`reach` × su radio, girando más rápido) durante `span` s; en
 * el punto más lejano cada libro estalla (`blast` px, `damage` × su daño) y deja un charco de fuego sagrado que arde `fire` s.
 * Campos del libro: `tx` = cuánto está lanzado (0–1, para el dibujo) y `total` = último rito del que ya ha estallado.
 */
export const RITE = { every: 6, span: 1.4, reach: 1.9, spin: 1.8, blast: 30, damage: 1.2, fire: 2.5, fireDamage: 0.3 };

/** Avanza el rito de un libro de Biblia Profana y devuelve cuánto está lanzado (0–1). */
function riteStep(w: World, p: Projectile): number {
  const t = w.time % RITE.every;
  const k = t < RITE.span ? Math.sin((Math.PI * t) / RITE.span) : 0;
  p.tx = k;
  const rite = Math.floor(w.time / RITE.every) + 2;
  if (t >= RITE.span / 2 && t < RITE.span && p.total !== rite) {
    p.total = rite;
    const { x, y, damage, weapon } = p;
    deferred.push(() => {
      const radius = RITE.blast * Math.sqrt(w.player.stats.area);
      blast(w, x, y, radius, damage * RITE.damage, weapon, 60, 0x4fc8ff, 0.6, true);
      emit(w, { type: 'ring', x, y, radius: radius * 1.5, color: 0xffffff });
      pool(w, weapon, 'x_cloud', x, y, radius * 0.9, damage * RITE.fireDamage, RITE.fire * w.player.stats.duration, 0.5, 0x4fc8ff);
    });
  }
  return k;
}

/** Biblia: libros que orbitan un tiempo; luego descansan. Biblia Profana: no se acaban nunca y celebran un rito. */
const bible: Fire = (w, ws, index, n) => {
  const { player } = w;
  const forever = ws.id === 'eclipse';
  if (forever) {
    const live = w.projectiles.filter((q) => q.kind === 'orbit' && q.weapon === index && !q.dead);
    if (live.length === n) return;
    for (const q of live) q.dead = true;
  }
  const life = forever ? 1e6 : ws.stats.duration * player.stats.duration;
  for (let i = 0; i < n; i++) {
    const p = spawnProjectile(w, 'orbit', look(ws, 'x_orb'), index, player.x, player.y);
    p.angle = (i / n) * Math.PI * 2;
    p.orbitR = ws.stats.area * player.stats.area;
    p.vx = ws.stats.speed * w.player.stats.projSpeed;
    p.damage = ws.stats.damage;
    p.radius = 7 * Math.sqrt(player.stats.area);
    p.life = life;
    p.knockback = ws.stats.knockback;
  }
  if (!forever) ws.timer += life; // el descanso empieza cuando desaparecen
};

/** Aura: daño periódico a todo lo que esté dentro del radio, apartándolo. */
const garlic: Fire = (w, ws, index) => {
  const { player } = w;
  const radius = emberRadius(w, ws);
  emit(w, { type: 'ring', x: player.x, y: player.y, radius, color: tint(ws, 0xffd0e0) });
  const count = queryNear(player.x, player.y, radius);
  for (let i = 0; i < count; i++) {
    const e = near[i];
    const dx = e.x - player.x;
    const dy = e.y - player.y;
    const d = Math.hypot(dx, dy) || 1;
    damageEnemy(w, e, ws.stats.damage, index, (dx / d) * ws.stats.knockback, (dy / d) * ws.stats.knockback);
  }
};

export const emberRadius = (w: World, ws: WeaponState) => ws.stats.area * w.player.stats.area;

/** Agua Bendita: arroja un frasco a un punto al azar cerca del jugador; al romperse deja un charco. */
const holyWater: Fire = (w, ws, index, n) => {
  const { player } = w;
  for (let i = 0; i < n; i++) {
    const angle = rand(w) * Math.PI * 2;
    const dist = 20 + rand(w) * 60;
    const p = spawnProjectile(w, 'bomb', 'x_flask', index, player.x, player.y);
    p.tx = player.x + Math.cos(angle) * dist;
    p.ty = player.y + Math.sin(angle) * dist;
    p.total = 0.45;
    p.life = p.total;
    p.splash = ws.stats.area * player.stats.area;
    p.damage = ws.stats.damage;
  }
};

/** Tormenta Eléctrica: saltos de cada rayo a enemigos cercanos, su alcance y la parte del daño que hacen. */
export const TEMPEST = { arcs: 2, range: 70, damage: 0.35 };
/**
 * Anillo de Rayos: rayos del cielo sobre enemigos al azar, con daño en un área pequeña. Tormenta: caen dos veces y
 * cada rayo salta después a los enemigos más cercanos.
 */
const lightning: Fire = (w, ws, index, n) => {
  const { player } = w;
  const targets = onScreen(w);
  const strikes = ws.id === 'tempest' ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const t = pick(w, targets);
    if (!t) return;
    const x = t.x;
    const y = t.y;
    for (let k = 0; k < strikes; k++) {
      const area = ws.stats.area * player.stats.area;
      // El radio de la onda de impacto se dibuja según el área del arma (`orbitR`).
      ray(w, index, x + (rand(w) - 0.5) * 24, y - 160, x, y, 2.5, tint(ws, 0xbfe8ff), 0.3).orbitR = area;
      blast(w, x, y, area, ws.stats.damage, index, 0, tint(ws, 0xbfe8ff), 0.6);
    }
    if (ws.id !== 'tempest') continue;
    const hit = [t.uid];
    let from = { x, y };
    for (let k = 0; k < TEMPEST.arcs; k++) {
      const next = nearestEnemy(w, from.x, from.y, TEMPEST.range, hit);
      if (!next) break;
      hit.push(next.uid);
      ray(w, index, from.x, from.y, next.x, next.y, 1.5, tint(ws, 0xbfe8ff), 0.15);
      from = { x: next.x, y: next.y };
      damageEnemy(w, next, ws.stats.damage * TEMPEST.damage, index, 0, 0, true);
    }
  }
};

/** Segundos entre golpes de una columna a un mismo enemigo. */
const COLUMN_TICK = 1;
/** Media altura de las columnas (algo más que la pantalla). */
export const COLUMN_HALF = 150;
/** Haz de Maná: una columna vertical que sigue al jugador (ignora los proyectiles extra). */
const songOfMana: Fire = (w, ws, index) => {
  const { player } = w;
  const p = spawnProjectile(w, 'column', look(ws, 'x_mana'), index, player.x, player.y);
  p.radius = ws.stats.area * player.stats.area;
  p.damage = ws.stats.damage;
  p.life = ws.stats.duration * player.stats.duration;
  p.total = 0;
};

/**
 * Himno Estelar: la columna atrae hacia su centro (`pull` px/s; la mitad a los élites; los jefes no se mueven) lo que
 * hay a menos de `reach` × su anchura, y al apagarse implosiona: todo lo que queda dentro recibe `implode` × su daño.
 */
export const HYMN = { pull: 70, reach: 2.4, implode: 2.5 };

/**
 * Reloj de Escarcha: esfera de tiempo detenido. Quien entra recibe un golpe de hielo y se congela (élites y jefes, solo un
 * instante); todo el daño que recibe desde entonces se acumula y, al reanudarse el tiempo, vuelve como eco (`speed` % del
 * arma). Fin de los Tiempos: eco mayor y, al reanudarse, los `shards` congelados con más eco estallan (`shatter` × su eco, en
 * `shatterRadius` px) y curan `heal` cada uno (hasta `healCap`).
 * Campos del proyectil: `hit` = uids que han entrado, `knockback` = % de eco y `orbitR` = 1 si es Fin de los Tiempos.
 */
export const CLOCK = { shatter: 0.5, shatterRadius: 34, shards: 12, heal: 0.6, healCap: 6 };

/** Reloj de Escarcha: el primer reloj se activa sobre ti y los demás sobre enemigos en pantalla. */
const frostClock: Fire = (w, ws, index, n) => {
  const { player } = w;
  const evolved = ws.id === 'eternal';
  const targets = onScreen(w);
  for (let i = 0; i < n; i++) {
    const t = i === 0 ? null : pick(w, targets);
    const x = t ? t.x : player.x + (i === 0 ? 0 : (rand(w) - 0.5) * 80);
    const y = t ? t.y : player.y + (i === 0 ? 0 : (rand(w) - 0.5) * 60);
    const p = spawnProjectile(w, 'dial', 'px', index, x, y);
    p.radius = ws.stats.area * player.stats.area;
    p.damage = ws.stats.damage;
    p.life = p.total = ws.stats.duration * player.stats.duration;
    p.knockback = ws.stats.speed;
    p.orbitR = evolved ? 1 : 0;
    p.color = evolved ? 0xc9a2ff : 0x8fe3ff;
    emit(w, { type: 'ring', x, y, radius: p.radius, color: p.color });
    emit(w, { type: 'flash', color: p.color, power: 0.15 });
  }
};

/** Quien entra en la esfera: golpe de hielo, congelación hasta que se acabe y empieza a acumular eco. */
function dialEnter(w: World, p: Projectile, e: Enemy) {
  p.hit.push(e.uid);
  damageEnemy(w, e, p.damage, p.weapon, 0, 0);
  e.echo ??= 0;
  freezeFor(e, p.life);
  emit(w, { type: 'puff', x: e.x, y: e.y, color: 0xd8f6ff, count: 3 });
}

/** El tiempo se reanuda: cada enemigo de la esfera recibe su eco; en Fin de los Tiempos, además, estalla y cura. */
function thaw(w: World, p: Projectile) {
  const evolved = p.orbitR === 1;
  const ratio = p.knockback / 100;
  const color = p.color ?? 0x8fe3ff;
  emit(w, { type: 'ring', x: p.x, y: p.y, radius: p.radius * 1.15, color });
  emit(w, { type: 'ring', x: p.x, y: p.y, radius: p.radius * 0.6, color: evolved ? 0xf6c945 : 0xeafcff });
  emit(w, { type: 'flash', color, power: evolved ? 0.35 : 0.2 });
  emit(w, { type: 'shake', power: evolved ? 3 : 1.5 });
  const echoes: { e: Enemy; echo: number }[] = [];
  for (const uid of p.hit) {
    const e = enemyByUid(w, uid);
    if (!e || e.dead || !e.echo) continue;
    echoes.push({ e, echo: e.echo });
    e.echo = undefined;
  }
  echoes.sort((a, b) => b.echo - a.echo);
  const scale = 1 / (w.player.stats.might * weaponBoost(w));
  let healed = 0;
  echoes.forEach(({ e, echo }, i) => {
    const damage = Math.max(1, echo * ratio * scale);
    const { x, y } = e;
    damageEnemy(w, e, damage, p.weapon, 0, 0, true);
    if (i >= CLOCK.shards) return;
    emit(w, { type: 'puff', x, y, color: 0xd8f6ff, count: 5 });
    if (!evolved) return;
    blast(w, x, y, CLOCK.shatterRadius * Math.sqrt(w.player.stats.area), damage * CLOCK.shatter, p.weapon, 25, 0xc9a2ff, 0, true);
    healed = Math.min(CLOCK.healCap, healed + CLOCK.heal);
  });
  if (healed > 0) heal(w, healed);
}

/** Laurel y Sudario: recuperan una carga con el tiempo (sim/core.ts hurtPlayer las gasta) y otra cada `speed` bajas. */
function gainCharge(w: World, ws: WeaponState) {
  const { player } = w;
  player.shield = Math.min(ws.stats.amount, (player.shield ?? 0) + 1);
  emit(w, { type: 'ring', x: player.x, y: player.y, radius: 18, color: tint(ws, 0x9fe8a0) });
}
const laurel: Fire = (w, ws) => {
  if ((w.player.shield ?? 0) < ws.stats.amount) gainCharge(w, ws);
};
function laurelKills(w: World, ws: WeaponState) {
  const seen = ws.seen ?? w.kills;
  ws.seen = w.kills;
  if ((w.player.shield ?? 0) >= ws.stats.amount) {
    ws.step = 0;
    return;
  }
  ws.step = (ws.step ?? 0) + w.kills - seen;
  const need = Math.max(1, ws.stats.speed);
  while (ws.step >= need && (w.player.shield ?? 0) < ws.stats.amount) {
    ws.step -= need;
    gainCharge(w, ws);
  }
}

/**
 * Pulso al romperse una carga: el Laurel aparta a los enemigos (`knockback`, en `area` px) y ambos los aturden
 * (`stun` s; élites y jefes, menos). El Sudario ya los empuja con su represalia.
 */
export const PULSE = { laurel: 0.8, thornmail: 1.2 };
HOOKS.shieldBreak = (w, index) => {
  const { player } = w;
  const ws = player.weapons[index];
  if (!ws) return;
  const shroud = ws.id === 'thornmail';
  const radius = ws.stats.area * player.stats.area;
  const stun = (shroud ? PULSE.thornmail : PULSE.laurel) * player.stats.duration;
  const count = queryNear(player.x, player.y, radius);
  const targets = near.slice(0, count);
  for (const e of targets) {
    freezeFor(e, stun);
    if (shroud) continue;
    const d = Math.hypot(e.x - player.x, e.y - player.y) || 1;
    const resist = 1 - e.def.knockResist;
    e.kx += ((e.x - player.x) / d) * ws.stats.knockback * resist;
    e.ky += ((e.y - player.y) / d) * ws.stats.knockback * resist;
  }
  if (shroud) return;
  emit(w, { type: 'ring', x: player.x, y: player.y, radius, color: 0x9fe8a0 });
  emit(w, { type: 'ring', x: player.x, y: player.y, radius: radius * 0.6, color: 0xeaffd8 });
  emit(w, { type: 'puff', x: player.x, y: player.y, color: 0x9fe8a0, count: 10 });
  emit(w, { type: 'shake', power: 1.5 });
};

/** Daño extra de Viento Cortante por caminar sin parar: +8 por segundo, hasta 8 por nivel. */
/** Viento Cortante y Danza del Vendaval: daño extra mientras te mueves, `VENTO_RUN` por nivel (y por segundo andando). */
const VENTO_RUN: Record<string, number> = { vento: 4.5, galedance: 3.5 };
const ventoBonus = (w: World, ws: WeaponState) => {
  const run = VENTO_RUN[ws.id] ?? 0;
  return Math.min(run * Math.min(ws.level, 8), (w.player.moveTime ?? 0) * run);
};

/**
 * Danza del Vendaval: cada `every` tajos, un ciclón carmesí: `damage` × el daño del tajo a todo lo que hay a `reach` × su
 * alcance, con empuje hacia fuera; `cuts` tajos que se suceden en espiral lo dibujan y cura `heal`.
 */
export const GALE = { every: 16, cuts: 12, reach: 1.25, damage: 2.5, knockback: 70, heal: 4 };

function cyclone(w: World, ws: WeaponState, index: number, damage: number, reach: number) {
  const { player } = w;
  const radius = reach * GALE.reach;
  const count = queryNear(player.x, player.y, radius);
  for (let j = 0; j < count; j++) {
    const e = near[j];
    const d = Math.hypot(e.x - player.x, e.y - player.y) || 1;
    damageEnemy(w, e, damage * GALE.damage, index, ((e.x - player.x) / d) * GALE.knockback, ((e.y - player.y) / d) * GALE.knockback);
  }
  const spin = ws.step! * 0.37;
  for (let k = 0; k < GALE.cuts; k++) {
    const a = spin + (k / GALE.cuts) * Math.PI * 2;
    const p = spawnProjectile(w, 'slash', look(ws, 'x_vento'), index, player.x + Math.cos(a) * reach * 0.55, player.y + Math.sin(a) * reach * 0.55);
    p.angle = a + 1.1;
    p.radius = reach * 0.8;
    p.life = p.total = 0.16 + k * 0.025;
  }
  emit(w, { type: 'ring', x: player.x, y: player.y, radius, color: 0xff2d6e });
  emit(w, { type: 'ring', x: player.x, y: player.y, radius: radius * 0.6, color: 0xffd0e4 });
  emit(w, { type: 'puff', x: player.x, y: player.y, color: 0xff4f9a, count: 10 });
  emit(w, { type: 'flash', color: 0xff2d6e, power: 0.25 });
  emit(w, { type: 'shake', power: 2.5 });
  healPlayer(w, GALE.heal);
}

/** Viento Cortante: tajos horizontales delante; el Vendaval añade cortes alrededor y, de vez en cuando, un ciclón. */
const vento: Fire = (w, ws, index, n) => {
  const { player } = w;
  const reach = ws.stats.area * player.stats.area;
  const dir = side(w);
  const damage = ws.stats.damage + ventoBonus(w, ws);
  for (let i = 0; i < n; i++) {
    ws.step = (ws.step ?? 0) + 1;
    if (ws.id === 'galedance' && ws.step % GALE.every === 0) {
      cyclone(w, ws, index, damage, reach);
      continue;
    }
    const around = ws.id === 'galedance' && ws.step % 2 === 0;
    const angle = around ? (ws.step / 2) * 0.9 : dir > 0 ? 0 : Math.PI;
    const cx = player.x + Math.cos(angle) * reach * 0.45;
    const cy = player.y + Math.sin(angle) * reach * 0.45 + (around ? 0 : (rand(w) - 0.5) * 16);
    // Zona de daño: el abanico del dibujo (sale de `cx, cy` y se abre hasta ~0,72 × el alcance), cubierto con tres círculos.
    const length = reach * 0.72;
    const struck = new Set<Enemy>();
    for (const f of [0.25, 0.55, 0.85]) {
      const r = (0.2 + 0.75 * f) * length * 0.75;
      const count = queryNear(cx + Math.cos(angle) * f * length, cy + Math.sin(angle) * f * length, r);
      for (let j = 0; j < count; j++) struck.add(near[j]);
    }
    for (const e of struck) damageEnemy(w, e, damage, index, Math.cos(angle) * ws.stats.knockback, Math.sin(angle) * ws.stats.knockback);
    const p = spawnProjectile(w, 'slash', look(ws, 'x_vento'), index, cx, cy);
    p.angle = angle + (rand(w) - 0.5) * 0.4;
    p.radius = reach * 0.8;
    p.life = 0.18;
    p.total = 0.18;
  }
};

/** Espada Triunfal: tajos sobre los enemigos más cercanos; desde el nivel 8, cada cinco, un remate vertical. */
const victory: Fire = (w, ws, index, n) => {
  const { player } = w;
  const radius = ws.stats.area * player.stats.area;
  for (let i = 0; i < n; i++) {
    const close = onScreen(w)
      .map((e) => ({ e, d: Math.hypot(e.x - player.x, e.y - player.y) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 4);
    const t = pick(w, close)?.e;
    const x = t ? t.x : player.x + side(w) * 30;
    const y = t ? t.y : player.y;
    ws.step = (ws.step ?? 0) + 1;
    if (ws.level >= 8 && ws.step % 5 === 0) {
      // Remate: una franja vertical enorme sobre el objetivo.
      const count = queryNear(x, y, radius * 3);
      for (let j = 0; j < count; j++) {
        const e = near[j];
        if (Math.abs(e.x - x) < radius * 0.7 + e.radius && Math.abs(e.y - y) < radius * 3) damageEnemy(w, e, ws.stats.damage * 2, index, 0, -ws.stats.knockback);
      }
      const f = spawnProjectile(w, 'slash', 'x_finisher', index, x, y);
      f.angle = 0;
      f.radius = radius * 3;
      f.life = f.total = 0.3;
      emit(w, { type: 'shake', power: 2.5 });
      emit(w, { type: 'ring', x, y, radius: radius * 2.2, color: 0xffd86a });
      continue;
    }
    // Los tajos de un combo se dibujan cada vez más dorados y grandes (1 a 5) hasta el remate.
    slashAt(w, ws, index, x, y, radius, rand(w) * Math.PI * 2, ((ws.step - 1) % 5) + 1);
  }
};

/** `mark` (en `orbitR`, para el dibujo): 1–5 = tajo de un combo; −1 = contraataque. */
function slashAt(w: World, ws: WeaponState, index: number, x: number, y: number, radius: number, angle: number, mark: number) {
  const count = queryNear(x, y, radius);
  const fx = hitFxOf(ws.id);
  for (let j = 0; j < count; j++) {
    const e = near[j];
    damageEnemy(w, e, ws.stats.damage, index, Math.cos(angle) * ws.stats.knockback, Math.sin(angle) * ws.stats.knockback);
    if (fx && j < 4) emit(w, { type: 'hit', x: e.x, y: e.y, sprite: fx });
  }
  const p = spawnProjectile(w, 'slash', 'x_victory', index, x, y);
  p.angle = angle;
  p.radius = radius * 1.4;
  p.life = p.total = mark < 0 ? 0.32 : 0.26;
  p.orbitR = mark;
}

/** Contraataque de la Espada al recibir un golpe: seis tajos alrededor, como mucho cada 0,6 s. */
const RIPOSTE = { slashes: 6, every: 0.6 };
HOOKS.hurt = (w) => {
  const { player } = w;
  const index = player.weapons.findIndex((x) => x.id === 'victory');
  if (index < 0) return;
  const ws = player.weapons[index];
  if (w.time - (ws.comboT ?? -9) < RIPOSTE.every) return;
  ws.comboT = w.time;
  const radius = ws.stats.area * player.stats.area;
  deferred.push(() => {
    for (let k = 0; k < RIPOSTE.slashes; k++) {
      const a = (k / RIPOSTE.slashes) * Math.PI * 2;
      slashAt(w, ws, index, player.x + Math.cos(a) * radius, player.y + Math.sin(a) * radius, radius, a, -1);
    }
    emit(w, { type: 'ring', x: player.x, y: player.y, radius: radius * 2.6, color: 0x7fe4ff });
    emit(w, { type: 'ring', x: player.x, y: player.y, radius: radius * 1.6, color: 0xffffff });
    emit(w, { type: 'shake', power: 3 });
  });
};

/** Críticos propios según el estado del arma: la Espada Triunfal los gana en el nivel 8. */
HOOKS.crit = (w, weapon) => {
  const ws = w.player.weapons[weapon];
  return ws?.id === 'victory' && ws.level >= 8 ? 0.1 : 0;
};

/** Daño extra por cada 5000 muertes (Respuesta Definitiva y Cenizas de Exizografía). */
const killBonus = (w: World) => Math.floor(w.kills / 5000);

/** Ojo del Huracán (antes Respuesta Definitiva): un huracán que arrasa la pantalla durante 10 s; mientras, el jugador es intocable. */
const soleSolution: Fire = (w, ws, index) => {
  const { player } = w;
  const life = ws.stats.duration;
  const p = spawnProjectile(w, 'galaxy', 'x_victory', index, player.x, player.y);
  p.damage = ws.stats.damage + killBonus(w);
  p.life = life;
  p.total = 0;
  p.vx = 0.1; // segundos entre golpes
  p.sx = life; // duración inicial: la usa el dibujo para el fogonazo de entrada y el aviso del final
  player.hurtTimer = Math.max(player.hurtTimer, life);
  // Entrada a lo grande: ondas que barren la pantalla y un temblor fuerte.
  emit(w, { type: 'ring', x: player.x, y: player.y, radius: 340, color: 0xffffff });
  emit(w, { type: 'ring', x: player.x, y: player.y, radius: 240, color: 0x9ff0e6 });
  emit(w, { type: 'ring', x: player.x, y: player.y, radius: 140, color: 0x3fb8c8 });
  emit(w, { type: 'shake', power: 8 });
};

/**
 * Círculo Infernal: sus llamas prenden a los enemigos (`duration` s; cada `tick` s reciben `dot` × el daño de la
 * llama). Un enemigo en llamas prende a los que tiene a `spread` px y, si muere ardiendo, estalla en una erupción
 * (radio `eruption`, daño × `blow` el de la llama) que prende a todo lo de alrededor: la reacción en cadena.
 */
export const PYRE = { duration: 4, tick: 0.5, dot: 0.3, spread: 32, eruption: 58, blow: 1.2 };

/** Prende (o reaviva) a un enemigo: `damage` es el de la llama que lo prende. */
function ignite(e: Enemy, weapon: number, damage: number) {
  if (e.dead || e.def.ai === 'reaper') return;
  if (!(e.burn && e.burn > 0)) e.burnT = 0.15;
  e.burn = PYRE.duration;
  e.burnW = weapon;
  e.burnD = Math.max(e.burnD ?? 0, damage * PYRE.dot);
}

/** Quemaduras en curso: daño periódico, contagio a los vecinos y chispas. Se llama una vez por fotograma. */
function updateBurning(w: World, dt: number) {
  for (const e of w.enemies) {
    if (e.dead || !e.burn || e.burn <= 0) continue;
    e.burn -= dt;
    e.burnT = (e.burnT ?? 0) - dt;
    if (e.burnT > 0) continue;
    e.burnT += PYRE.tick;
    const { burnW = 0, burnD = 0 } = e;
    if (rand(w) < 0.6) emit(w, { type: 'puff', x: e.x, y: e.y - e.radius * 0.5, color: rand(w) < 0.5 ? 0xff7a1a : 0xffd24a, count: 2 });
    const count = queryNear(e.x, e.y, PYRE.spread);
    for (let i = 0; i < count; i++) if (near[i] !== e) ignite(near[i], burnW, burnD / PYRE.dot);
    damageEnemy(w, e, burnD, burnW, 0, 0, true);
  }
}

/** Himno Estelar: arrastra a los enemigos hacia el centro de la columna y, al apagarse, la hace implosionar. */
function hymn(w: World, p: Projectile, dt: number) {
  const reach = p.radius * HYMN.reach;
  const count = queryNear(p.x, p.y, COLUMN_HALF);
  for (let i = 0; i < count; i++) {
    const e = near[i];
    const dx = p.x - e.x;
    if (Math.abs(dx) > reach || Math.abs(dx) < 1) continue;
    shove(e, Math.sign(dx) * Math.min(Math.abs(dx), HYMN.pull * dt * (e.elite ? 0.5 : 1)), 0);
  }
  if (p.life > 0 || p.sy === 1) return;
  p.sy = 1;
  for (let i = 0; i < count; i++) {
    const e = near[i];
    if (!e.dead && Math.abs(e.x - p.x) <= p.radius + e.radius) damageEnemy(w, e, p.damage * HYMN.implode, p.weapon, 0, 0);
  }
  emit(w, { type: 'ring', x: p.x, y: p.y, radius: p.radius * 1.4, color: 0xd8b8ff });
  emit(w, { type: 'ring', x: p.x, y: p.y - 60, radius: p.radius, color: 0xffffff });
  emit(w, { type: 'ring', x: p.x, y: p.y + 60, radius: p.radius, color: 0xffffff });
  emit(w, { type: 'shake', power: 3 });
}

/** Un enemigo en llamas muere: erupción que daña y prende a su alrededor. */
HOOKS.burnt = (w, e) => {
  const { x, y, burnW = 0, burnD = 0 } = e;
  const ws = w.player.weapons[burnW];
  if (!ws) return;
  const radius = PYRE.eruption * Math.sqrt(w.player.stats.area);
  // Círculo Infernal: el fuego solo salta a los de alrededor, sin explosión.
  if (ws.id === 'muspell') {
    deferred.push(() => {
      const count = queryNear(x, y, radius);
      for (let i = 0; i < count; i++) ignite(near[i], burnW, burnD / PYRE.dot);
    });
    return;
  }
  deferred.push(() => {
    blast(w, x, y, radius, (burnD / PYRE.dot) * PYRE.blow, burnW, 80, 0xff7a1a, 0.5, true);
    const count = queryNear(x, y, radius);
    for (let i = 0; i < count; i++) ignite(near[i], burnW, burnD / PYRE.dot);
    emit(w, { type: 'ring', x, y, radius, color: 0xffd24a });
    emit(w, { type: 'ring', x, y, radius: radius * 0.55, color: 0xff5a1f });
    emit(w, { type: 'puff', x, y, color: 0xff7a1a, count: 10 });
  });
};

/** Llamas Rúnicas: llamaradas en abanico hacia donde camina; el Círculo Infernal sale en todas direcciones y prende a lo que alcanza. */
const misspell: Fire = (w, ws, index, n) => {
  // Círculo Infernal: un anillo de llamas lentas y de corto alcance en todas las direcciones, desfasado en cada disparo.
  const ring = ws.id === 'muspell';
  ws.step = (ws.step ?? 0) + 1;
  for (let i = 0; i < n; i++) {
    const angle = ring ? (i / n + (ws.step % 2) / (2 * n)) * Math.PI * 2 : facing(w) + (rand(w) - 0.5) * 0.9;
    const p = shot(w, ws, index, 'flare', 'x_flare', angle, ws.stats.speed * w.player.stats.projSpeed * 2); // alcance ×2
    p.damage = ws.stats.damage;
    p.orbitR = p.radius; // radio final de la llamarada
    p.total = p.life;
    p.pierce = 999;
  }
};

const PHASER_COLORS = [0xff5a4a, 0xf6c945, 0x6bc5ff, 0xff7ac3];
const PHOTON_COLORS = [0xff5a4a, 0xff9f3a, 0xf6c945, 0x5ee08a, 0x6bc5ff, 0xb58cff];
/**
 * Tempestad Láser: cada disparo es una estrella de `lines` haces de colores (separados 180°/`lines`, y la estrella gira
 * `turn` rad en cada disparo) que cruzan a un enemigo en todas las direcciones, `length` px a cada lado. Cada enemigo
 * recibe un solo golpe por estrella; el centro estalla (`flash` × el daño, radio `core`). Con probabilidad `extra` lanza de
 * 1 a 3 estrellas más.
 */
export const PHOTON = { lines: 3, length: 230, turn: 0.31, flash: 1.5, core: 24, extra: 0.1 };

function photonStar(w: World, ws: WeaponState, index: number) {
  const { player } = w;
  const stars = 1 + (rand(w) < PHOTON.extra ? 1 + Math.floor(rand(w) * 3) : 0);
  const half = ws.stats.area * player.stats.area;
  const { hw, hh } = viewOf(w);
  // Los rayos cruzan la pantalla entera, cada uno por un sitio distinto: no hay un centro visible de donde salgan.
  const length = Math.hypot(hw, hh) + 20;
  const spread = Math.min(hw, hh) * 0.9;
  for (let k = 0; k < stars; k++) {
    const i = (ws.step = (ws.step ?? 0) + 1) - 1;
    const t = pick(w, onScreen(w));
    const cx = t ? t.x : player.x + (rand(w) - 0.5) * hw;
    const cy = t ? t.y : player.y + (rand(w) - 0.5) * hh;
    const hit = new Set<Enemy>();
    for (let l = 0; l < PHOTON.lines; l++) {
      const a = i * PHOTON.turn + (l / PHOTON.lines) * Math.PI;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const off = (rand(w) - 0.5) * 2 * spread;
      const ox = player.x + (cx - player.x) * 0.5 - dy * off;
      const oy = player.y + (cy - player.y) * 0.5 + dx * off;
      const count = queryNear(ox, oy, length);
      for (let j = 0; j < count; j++) {
        const e = near[j];
        const rx = e.x - ox;
        const ry = e.y - oy;
        if (Math.abs(rx * dy - ry * dx) < half + e.radius && Math.abs(rx * dx + ry * dy) < length) hit.add(e);
      }
      ray(w, index, ox - dx * length, oy - dy * length, ox + dx * length, oy + dy * length, half, PHOTON_COLORS[(l + i) % PHOTON_COLORS.length], 0.35);
    }
    for (const e of hit) damageEnemy(w, e, ws.stats.damage, index, 0, 0);
    // Destello en el punto elegido: daño de área sin dibujo, para que no se vea de dónde parten los rayos.
    const flashRadius = PHOTON.core * Math.sqrt(player.stats.area);
    deferred.push(() => {
      const n = queryNear(cx, cy, flashRadius);
      for (let j = 0; j < n; j++) damageEnemy(w, near[j], ws.stats.damage * PHOTON.flash, index, 0, 0);
    });
  }
}
/**
 * Láser Pulsante: cada proyectil es una secuencia de cuatro haces horizontales (rojo, amarillo, azul y magenta) centrados en un
 * enemigo; el primero de cada secuencia busca uno lejano y es más grueso.
 */
const phaser: Fire = (w, ws, index) => {
  const { player } = w;
  const photon = ws.id === 'photonstorm';
  if (photon) return photonStar(w, ws, index);
  const beams = 4;
  for (let k = 0; k < 1; k++) {
    const i = (ws.step = (ws.step ?? 0) + 1) - 1;
    const first = i % beams === 0;
    const targets = onScreen(w);
    let t: Enemy | null = null;
    if (first) for (const e of targets) if (!t || Math.hypot(e.x - player.x, e.y - player.y) > Math.hypot(t.x - player.x, t.y - player.y)) t = e;
    t ??= pick(w, targets.sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y)).slice(0, 6));
    const y = t ? t.y : player.y + (rand(w) - 0.5) * viewOf(w).hh;
    const half = ws.stats.area * player.stats.area * (first ? 2 : 1);
    const hw = viewOf(w).hw;
    const count = queryNear(player.x, y, hw + 10);
    for (let j = 0; j < count; j++) {
      const e = near[j];
      if (Math.abs(e.y - y) < half + e.radius && Math.abs(e.x - player.x) < hw) damageEnemy(w, e, ws.stats.damage, index, 0, 0);
    }
    ray(w, index, player.x - hw, y, player.x + hw, y, half, PHASER_COLORS[i % PHASER_COLORS.length], first ? 0.3 : 0.2);
  }
};

/**
 * Almas en Pena y Legión de Ánimas. Un ánima (`kind: 'wisp'`) vuela hasta el enemigo más cercano y lo posee: durante
 * `duration` s le hace daño cada `tick` s y lo aterra (huye de ti). Si el poseído muere (de lo que sea) o se acaba la
 * posesión, el ánima salta al enemigo cercano más próximo que no haya poseído ya (`pierce` saltos); si no le quedan,
 * estalla. La Legión además levanta un espectro aliado de cada poseído que muere: persigue enemigos `phantomLife` s.
 * Campos del proyectil: `total` fase (0 vuela, 1 posee, 2 espectro), `sy` uid del poseído, `pierce` saltos que quedan,
 * `hit` uids ya poseídos, `radius` alcance de salto, `orbitR` segundos de posesión, `sx` los que quedan, `vx` velocidad
 * de vuelo, `vy` cuenta atrás del siguiente golpe (o espera antes de saltar: `jumpDelay`) y `tx`/`ty` última posición del poseído.
 */
export const WRAITH = { range: 170, cap: 12, tick: 0.5, allyChance: 0.5, haunt: 0.3, jumpDelay: 0.8, burst: 2, burstRadius: 16, phantoms: 4, phantomLife: 3, phantomSpeed: 95, phantomTick: 0.5, phantomDamage: 1.8, phantomRadius: 11, phantomFear: 0.4 };

let uidWorld: World | null = null;
let uidStamp = -1;
const uidMap = new Map<number, Enemy>();
/** Enemigo vivo con ese uid (o `undefined`): el mapa se rehace una vez por paso de simulación. */
function enemyByUid(w: World, uid: number): Enemy | undefined {
  if (uidWorld !== w || uidStamp !== w.time) {
    uidMap.clear();
    for (const e of w.enemies) uidMap.set(e.uid, e);
    uidWorld = w;
    uidStamp = w.time;
  }
  let e = uidMap.get(uid);
  if (!e) {
    e = w.enemies.find((x) => x.uid === uid);
    if (e) uidMap.set(uid, e);
  }
  return e && !e.dead ? e : undefined;
}

const wraith: Fire = (w, ws, index) => {
  const { player } = w;
  const taken = new Set<number>();
  let live = 0;
  for (const q of w.projectiles) {
    if (q.kind !== 'wisp' || q.dead || q.total === 2) continue;
    live++;
    taken.add(q.sy);
  }
  if (live >= WRAITH.cap) return;
  let t: Enemy | null = null;
  let best = Infinity;
  for (const e of onScreen(w)) {
    const d = Math.hypot(e.x - player.x, e.y - player.y);
    if (d < best && !taken.has(e.uid)) {
      best = d;
      t = e;
    }
  }
  if (!t) return;
  const p = spawnProjectile(w, 'wisp', 'px', index, player.x, player.y - 8);
  p.total = 0;
  p.vy = 0;
  p.sy = t.uid;
  p.hit = [t.uid];
  p.pierce = ws.stats.pierce;
  p.damage = ws.stats.damage;
  p.radius = ws.stats.area * player.stats.area;
  p.orbitR = ws.stats.duration * player.stats.duration;
  p.vx = ws.stats.speed * w.player.stats.projSpeed;
  p.life = 8;
  p.color = tint(ws, 0x9fc4ff);
  p.tx = t.x;
  p.ty = t.y;
};

/** Hacia dónde sigue un ánima: el enemigo cercano más próximo sin poseer (ni apuntado por otra); si no hay, se desvanece. */
function haunt(w: World, p: Projectile) {
  if (p.pierce <= 0) return void (p.dead = true);
  const skip = p.hit.slice();
  for (const q of w.projectiles) if (q !== p && q.kind === 'wisp' && !q.dead && q.total < 2) skip.push(q.sy);
  const t = nearestEnemy(w, p.tx, p.ty, p.radius, skip);
  if (!t) {
    emit(w, { type: 'puff', x: p.x, y: p.y, color: p.color ?? 0x9fc4ff, count: 4 });
    p.dead = true;
    return;
  }
  p.pierce--;
  p.sy = t.uid;
  p.hit.push(t.uid);
  p.total = 0;
  p.vy = WRAITH.jumpDelay;
  p.life = 6 + WRAITH.jumpDelay;
}

function updateWisp(w: World, p: Projectile, dt: number) {
  const ws = w.player.weapons[p.weapon];
  const legion = ws?.id === 'legion';
  if (!ws || (ws.id !== 'wraith' && !legion)) {
    p.dead = true;
    return;
  }
  p.angle += dt * 5;
  const color = p.color ?? 0x9fc4ff;
  if (p.total === 2) {
    // Espectro aliado: persigue al enemigo más cercano (o vuelve junto a ti), lo golpea y lo aterra.
    const t = nearestEnemy(w, p.x, p.y, WRAITH.range);
    const goalX = t ? t.x : w.player.x;
    const goalY = t ? t.y : w.player.y;
    const d = Math.hypot(goalX - p.x, goalY - p.y) || 1;
    if (t || d > 30) {
      const step = Math.min(d, WRAITH.phantomSpeed * dt);
      p.x += ((goalX - p.x) / d) * step;
      p.y += ((goalY - p.y) / d) * step;
    }
    p.vy -= dt;
    if (p.vy <= 0) {
      p.vy = WRAITH.phantomTick;
      const count = queryNear(p.x, p.y, p.radius);
      for (let i = 0; i < count; i++) {
        const e = near[i];
        if (!e.elite) e.fear = Math.max(e.fear ?? 0, WRAITH.phantomFear);
        damageEnemy(w, e, p.damage, p.weapon, 0, 0);
        if (i < 3) hitFx(w, p, e.x, e.y);
      }
    }
    return;
  }
  const e = enemyByUid(w, p.sy);
  if (e) {
    p.tx = e.x;
    p.ty = e.y;
  }
  if (!e && p.total === 3) return void (p.dead = true);
  if (!e) {
    // El poseído ha muerto: la Legión levanta un espectro y el ánima busca otro.
    if (p.total === 1 && legion) raise(w, p);
    haunt(w, p);
    return;
  }
  if (p.total === 0) {
    // Tras cada salto el ánima espera un instante antes de volar.
    if (p.vy > 0) {
      p.vy -= dt;
      return;
    }
    const dx = e.x - p.x;
    const dy = e.y - p.y - e.radius * 0.6;
    const d = Math.hypot(dx, dy) || 1;
    const step = p.vx * dt;
    if (d > step) {
      p.x += (dx / d) * step;
      p.y += (dy / d) * step;
      return;
    }
    // Llega: a un élite lo posee como aliado la mitad de las veces; si no, lo posee como a cualquier enemigo.
    if (e.elite && rand(w) < WRAITH.allyChance) {
      p.total = 3;
      e.ally = true;
      p.sx = p.orbitR;
      p.vy = WRAITH.tick;
    } else {
      p.total = 1;
      p.sx = p.orbitR;
      p.vy = 0.15;
    }
    emit(w, { type: 'ring', x: e.x, y: e.y, radius: 14, color });
    return;
  }
  p.x = e.x;
  p.y = e.y - e.radius * 0.6;
  if (p.total === 3) {
    // Élite aliado: el ánima dura lo que la posesión y golpea a los enemigos que tiene cerca.
    p.sx -= dt;
    p.vy -= dt;
    if (p.vy <= 0 || p.sx <= 0) {
      p.vy += WRAITH.tick;
      const count = queryNear(e.x, e.y, p.radius);
      for (let i = 0; i < count; i++) {
        const o = near[i];
        if (o === e || o.ally) continue;
        damageEnemy(w, o, p.damage, p.weapon, 0, 0);
        if (i < 3) hitFx(w, p, o.x, o.y);
      }
    }
    if (p.sx <= 0) {
      e.ally = false;
      emit(w, { type: 'puff', x: e.x, y: e.y, color, count: 6 });
      p.dead = true;
    }
    return;
  }
  if (!e.elite) e.fear = Math.max(e.fear ?? 0, WRAITH.haunt);
  p.sx -= dt;
  p.vy -= dt;
  if (p.vy <= 0) {
    p.vy += WRAITH.tick;
    damageEnemy(w, e, p.damage, p.weapon, 0, 0);
    if (!e.dead) hitFx(w, p, e.x, e.y);
  }
  if (p.sx <= 0 && !e.dead) {
    if (p.pierce > 0) haunt(w, p);
    else {
      // Último poseído: el ánima estalla al salir.
      const { x, y } = e;
      deferred.push(() => blast(w, x, y, WRAITH.burstRadius * w.player.stats.area, p.damage * WRAITH.burst, p.weapon, 4, color, 0, true));
      p.dead = true;
    }
  }
}

/** La Legión levanta un espectro aliado donde ha muerto un poseído (con tope). */
function raise(w: World, p: Projectile) {
  let live = 0;
  for (const q of w.projectiles) if (q.kind === 'wisp' && q.total === 2 && !q.dead) live++;
  if (live >= WRAITH.phantoms) return;
  const { tx, ty, damage, weapon, color } = p;
  deferred.push(() => {
    const g = spawnProjectile(w, 'wisp', 'px', weapon, tx, ty);
    g.total = 2;
    g.damage = damage * WRAITH.phantomDamage;
    g.radius = WRAITH.phantomRadius;
    g.life = WRAITH.phantomLife;
    g.color = color;
    emit(w, { type: 'ring', x: tx, y: ty, radius: 22, color: color ?? 0xc9a0ff });
    emit(w, { type: 'puff', x: tx, y: ty, color: color ?? 0xc9a0ff, count: 6 });
  });
}

/**
 * Munición Espantosa: escopetazo hacia donde camina. Las balas rebotan en los bordes de la pantalla (también las postas
 * de la Lluvia de Plomo) y ganan `ramp` de daño en cada rebote; `fan` = apertura máxima del abanico (rad).
 */
export const AMMO = { fan: 1.1, ramp: 0.25 };
const ammo: Fire = (w, ws, index, n) => {
  const centre = facing(w);
  for (let i = 0; i < n; i++) {
    const spread = n > 1 ? (i / (n - 1) - 0.5) * Math.min(AMMO.fan, 0.2 * (n - 1)) : 0;
    const p = shot(w, ws, index, 'bounce', 'x_bullet', centre + spread + (rand(w) - 0.5) * 0.06);
    p.radius = Math.max(2, p.radius);
  }
};

/**
 * Lluvia de Plomo: una descarga de `volley` postas en abanico (`spread` rad) hacia donde camina. Cada rebote en un borde
 * divide la posta en `split` hijas (`angle` rad de separación, `child` × su daño) hasta `generations` generaciones, sin
 * pasar de `cap` postas vivas.
 */
export const LEAD = { volley: 10, spread: 1.3, split: 2, angle: 0.4, generations: 2, child: 0.7, cap: 160 };
const gunastrophe: Fire = (w, ws, index, n) => {
  const centre = facing(w);
  for (let b = 0; b < n; b++)
    for (let i = 0; i < LEAD.volley; i++) {
      const angle = centre + (i / (LEAD.volley - 1) - 0.5) * LEAD.spread + (rand(w) - 0.5) * 0.08;
      const p = shot(w, ws, index, 'bounce', 'x_slug', angle);
      p.radius = Math.max(3, p.radius);
      p.total = 0; // generación
    }
};

/** Rebote de la Lluvia de Plomo: la posta se divide en dos hijas, más débiles. */
function splitSlug(w: World, p: Projectile) {
  if (p.total >= LEAD.generations) return;
  let live = 0;
  for (const q of w.projectiles) if (q.kind === 'bounce' && !q.dead) live++;
  if (live + LEAD.split > LEAD.cap) return;
  const speed = Math.hypot(p.vx, p.vy);
  const base = Math.atan2(p.vy, p.vx);
  const { x, y, sprite, weapon, damage, radius, life, pierce, knockback, color } = p;
  const generation = p.total + 1;
  deferred.push(() => {
    for (let k = 0; k < LEAD.split; k++) {
      const a = base + (k - (LEAD.split - 1) / 2) * LEAD.angle * 2;
      const c = spawnProjectile(w, 'bounce', sprite, weapon, x, y);
      c.vx = Math.cos(a) * speed;
      c.vy = Math.sin(a) * speed;
      c.angle = a;
      c.damage = damage * LEAD.child;
      c.radius = radius;
      c.life = life;
      c.pierce = pierce;
      c.knockback = knockback;
      c.color = color;
      c.total = generation;
    }
  });
}

// ── Pez Cambiante ──────────────────────────────────────────────────────────────────────────────

const BUBBLES = 0x9ad8ff;
/** Pez Veloz: al más cercano; al golpear estalla en un charco de burbujas. */
const tuna1: Fire = (w, ws, index, n) => {
  for (let i = 0; i < n; i++) {
    const p = shot(w, ws, index, 'bolt', 'x_tuna', aimAngle(w) + (rand(w) - 0.5) * 0.2);
    p.life = 1.6;
    p.radius = 6;
    p.splash = ws.stats.area * w.player.stats.area;
    p.total = ws.stats.duration * w.player.stats.duration; // vida del charco
  }
};

/** Remolino de Peces: un remolino que persigue a los enemigos y salta de uno a otro. */
const tuna2: Fire = (w, ws, index, n) => {
  for (let i = 0; i < n; i++) {
    const p = shot(w, ws, index, 'critter', 'x_tornado', rand(w) * Math.PI * 2);
    p.total = 0;
  }
};

/** Pez Saltarín: salta en diagonal desde abajo, rebota en los lados y se queda junto al jugador hasta acabar. */
const tuna3: Fire = (w, ws, index, n) => {
  const { player } = w;
  for (let i = 0; i < n; i++) {
    const from = -side(w); // desde el lado contrario al que mira
    const p = shot(w, ws, index, 'leap', 'x_tuna', -Math.PI / 2);
    p.x = player.x + from * (VIEW.hw - 30) * (0.5 + rand(w) * 0.5);
    p.y = player.y + VIEW.hh;
    p.vx = -from * ws.stats.speed * 0.45 * w.player.stats.projSpeed;
    p.vy = -ws.stats.speed * 1.4 * w.player.stats.projSpeed;
    p.radius = Math.max(8, p.radius);
    p.total = 0; // 0 = en el aire; 1 = anclado al jugador
    p.life += 2;
  }
};

/** Lluvia de Peces: caen en diagonal desde arriba a la derecha y dejan charcos de burbujas. */
const tuna4: Fire = (w, ws, index, n) => {
  const { player } = w;
  for (let i = 0; i < n; i++) {
    const p = spawnProjectile(w, 'meteor', 'x_tuna', index, 0, 0);
    p.tx = player.x + (rand(w) - 0.3) * 160;
    p.ty = player.y + (rand(w) - 0.5) * 140;
    p.sx = p.tx + 120;
    p.sy = p.ty - 160;
    p.x = p.sx;
    p.y = p.sy;
    p.total = p.life = 0.55 + i * 0.05;
    p.damage = ws.stats.damage;
    p.radius = ws.stats.area * player.stats.area;
    p.splash = p.radius;
    p.orbitR = ws.stats.duration * player.stats.duration; // vida del charco
    p.knockback = ws.stats.knockback;
  }
};

/** Pez Colosal: un pez gigante cae dando una voltereta sobre el jugador y deja un gran charco. */
const tuna5: Fire = (w, ws, index, n) => {
  const { player } = w;
  for (let i = 0; i < n; i++) {
    const p = spawnProjectile(w, 'meteor', 'x_bigtuna', index, 0, 0);
    p.tx = player.x + (i === 0 ? 0 : (rand(w) - 0.5) * 120);
    p.ty = player.y + (i === 0 ? 0 : (rand(w) - 0.5) * 90);
    p.sx = p.tx;
    p.sy = p.ty - 170;
    p.x = p.sx;
    p.y = p.sy;
    p.total = p.life = 0.7;
    p.damage = ws.stats.damage;
    p.radius = ws.stats.area * player.stats.area;
    p.splash = p.radius;
    p.orbitR = ws.stats.duration * player.stats.duration;
    p.knockback = ws.stats.knockback;
  }
};

/** Pez Dorado: peces dorados que salen de detrás del jugador y cruzan la pantalla en horizontal. */
const tuna6: Fire = (w, ws, index, n) => {
  const { player } = w;
  const dir = side(w);
  for (let i = 0; i < n; i++) {
    const p = shot(w, ws, index, 'lance', 'x_goldtuna', dir > 0 ? 0 : Math.PI);
    p.x = player.x - dir * 50;
    p.y = player.y + (rand(w) - 0.5) * 70;
    p.pierce = 999;
    p.radius = Math.max(7, p.radius);
  }
};

const TUNA_FIRE: Record<string, Fire> = { tuna1, tuna2, tuna3, tuna4, tuna5, tuna6 };

/** Milagro: cada forma usada ataca con su propio ritmo; las mejoras heredadas se reparten entre todas. */
function miracle(w: World, ws: WeaponState, index: number, dt: number) {
  const forms = ws.forms ?? [];
  ws.timers ??= forms.map(() => 0.5);
  const share: Record<string, number> = {};
  for (const key in ws.carry) share[key] = (ws.carry[key as keyof typeof ws.carry] ?? 0) / Math.max(1, forms.length);
  forms.forEach((id, k) => {
    ws.timers![k] -= dt;
    if (ws.timers![k] > 0) return;
    const def = WEAPON_BY_ID.get(id)!;
    const stats = statsAt(def, def.levels.length + 1, share);
    ws.timers![k] += stats.cooldown * w.player.stats.cooldown;
    TUNA_FIRE[id]?.(w, { ...ws, id, stats }, index, stats.amount + w.player.stats.amount);
  });
}

// ── Armas nuevas (27/11/2026) ───────────────────────────────────────────────────────────────────

/** Arco Voltaico: alcance del primer rayo y daño que conserva cada salto. */
const CHAIN = { range: 150, falloff: 0.9 };
/**
 * Arco Voltaico: rayo al enemigo más cercano que salta `pierce` veces de uno a otro (a `area` px como mucho), sin
 * repetir objetivo en el mismo disparo. Juicio en Cadena: cada salto se bifurca en dos.
 */
const chainArc: Fire = (w, ws, index, n) => {
  const { player } = w;
  const forks = ws.id === 'judgement' ? 2 : 1;
  const reach = ws.stats.area * player.stats.area;
  const color = tint(ws, 0x9fe6ff);
  const struck: number[] = [];
  const zap = (fx: number, fy: number, e: Enemy, damage: number) => {
    struck.push(e.uid);
    const d = Math.hypot(e.x - fx, e.y - fy) || 1;
    emit(w, { type: 'line', x: fx, y: fy, x2: e.x, y2: e.y, color });
    emit(w, { type: 'hit', x: e.x, y: e.y, sprite: 'fx_lightning_hit' });
    damageEnemy(w, e, damage, index, ((e.x - fx) / d) * ws.stats.knockback, ((e.y - fy) / d) * ws.stats.knockback);
  };
  for (let i = 0; i < n; i++) {
    const first = nearestEnemy(w, player.x, player.y, CHAIN.range, struck);
    if (!first) return;
    let damage = ws.stats.damage;
    zap(player.x, player.y - 4, first, damage);
    let jumps = ws.stats.pierce;
    let frontier: Enemy[] = [first];
    while (jumps > 0 && frontier.length > 0) {
      damage *= CHAIN.falloff;
      const next: Enemy[] = [];
      for (const from of frontier)
        for (let f = 0; f < forks && jumps > 0; f++) {
          const target = nearestEnemy(w, from.x, from.y, reach, struck);
          if (!target) break;
          zap(from.x, from.y, target, damage);
          jumps -= 1;
          next.push(target);
        }
      frontier = next;
    }
  }
};

/**
 * Martillo Sísmico: golpe al suelo que lanza una onda expansiva (caso `wave` de `updateProjectiles`). Cataclismo
 * Solar: las ondas aturden y al llegar a su borde estallan columnas de luz.
 */
const quake: Fire = (w, ws, index, n) => {
  const { player } = w;
  for (let i = 0; i < n; i++) {
    const p = spawnProjectile(w, 'wave', 'px', index, player.x, player.y);
    p.radius = 4;
    p.orbitR = ws.stats.area * player.stats.area;
    p.life = p.total = ws.stats.duration;
    p.damage = ws.stats.damage;
    p.knockback = ws.stats.knockback;
    p.color = tint(ws, 0xffc65a);
    emit(w, { type: 'shake', power: ws.id === 'sunquake' ? 1.8 : 1.4 });
    emit(w, { type: 'puff', x: player.x, y: player.y + 6, color: 0xd8c8a8, count: 6 });
  }
};
/** Columnas de luz del Cataclismo al llegar la onda a su borde. */
const SUNQUAKE = { pillars: 5, radius: 18, stun: 0.15 };

/** Singularidad: fuerza con que atrae (px/s), cada cuánto daña lo que hay dentro y multiplicador de la implosión. */
const VORTEX = { pull: 46, pullEvolved: 72, tick: 0.3, implosion: 2, implosionEvolved: 5 };
/** Singularidad: esfera hacia un enemigo en pantalla (o, si no hay, hacia delante) que se abre en un vórtice. */
const singularity: Fire = (w, ws, index, n) => {
  const { player } = w;
  const targets = onScreen(w);
  for (let i = 0; i < n; i++) {
    const t = pick(w, targets);
    const angle = t ? Math.atan2(t.y - player.y, t.x - player.x) : facing(w) + (i - (n - 1) / 2) * 0.6;
    const dist = t ? Math.hypot(t.x - player.x, t.y - player.y) : 90;
    const p = spawnProjectile(w, 'vortex', 'px', index, player.x, player.y);
    p.tx = player.x + Math.cos(angle) * dist;
    p.ty = player.y + Math.sin(angle) * dist;
    const speed = ws.stats.speed * w.player.stats.projSpeed;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed;
    p.radius = 5;
    p.orbitR = ws.stats.area * player.stats.area;
    p.damage = ws.stats.damage;
    // `sx` = segundos que dura abierto; `total` = cronómetro del daño.
    p.sx = ws.stats.duration * player.stats.duration;
    p.life = p.sx + dist / Math.max(1, speed);
    p.total = 0;
    p.color = tint(ws, 0xb58cff);
  }
};

// ── Armas rediseñadas (01/12/2026; conservan los ids históricos) ────────────────────────────────

/**
 * Aguijones de Ámbar: se siembran alrededor (`sow`: segundos de vuelo mínimo y máximo, y tope de aguijones sembrados) y
 * esperan clavados; aguijones clavados para que estalle (`stack`), multiplicador del estallido, segundos que tardan
 * en caerse, esquirlas de la Colmena por estallido y tope de aguijones vivos (para que las cadenas no se disparen). La
 * Colmena sale en `directions` direcciones, vuela recta `straight` s y luego gira (`homing` rad/s) hacia el enemigo más
 * cercano dentro de `seek` px.
 */
export const STING = { sow: { min: 0.1, max: 0.24, cap: 36 }, stack: 3, evolvedStack: 2, burst: 2.2, decay: 3, shards: 4, shardDamage: 0.5, shardCap: 140, homing: 7, directions: 8, straight: 0.15, seek: 260 };

/** Aguijón: recto al enemigo más cercano; se clava en el primero que no atraviesa. `orbitR` = radio del estallido. */
function sting(w: World, ws: WeaponState, index: number, x: number, y: number, angle: number, shard = false, planted = false) {
  const { player } = w;
  const p = spawnProjectile(w, 'sting', look(ws, 'x_stinger'), index, x, y);
  const speed = ws.stats.speed * w.player.stats.projSpeed;
  p.vx = Math.cos(angle) * speed;
  p.vy = Math.sin(angle) * speed;
  p.angle = angle;
  p.damage = ws.stats.damage * (shard ? STING.shardDamage : 1);
  p.radius = 4 * Math.sqrt(player.stats.area);
  p.orbitR = ws.stats.area * player.stats.area;
  p.life = shard ? 0.5 : ws.stats.duration * player.stats.duration;
  p.pierce = shard ? 1 : ws.stats.pierce;
  p.knockback = ws.stats.knockback;
  // `total` = 1 aguijón normal, 0 esquirla (no se clava ni encadena estallidos); `tx` = segundo en que sale.
  p.total = shard ? 0 : planted ? 2 : 1;
  p.tx = w.time;
  // Sembrado: vuela un instante y se clava en el suelo (`ty` = segundo en que se detiene).
  p.ty = w.time + STING.sow.min + rand(w) * (STING.sow.max - STING.sow.min);
  p.color = tint(ws, 0xffb02e);
}

const stinger: Fire = (w, ws, index, n) => {
  const { player } = w;
  if (ws.id === 'dawnlance') {
    // Colmena: cada aguijón de la ráfaga sale en la siguiente de las ocho direcciones (N, NE, E, SE, S, SO, O y NO).
    // Además siembra un aguijón clavado por cada uno, donde pasa el jugador (la misma cantidad que el arma base).
    let planted = 0;
    for (const q of w.projectiles) if (q.kind === 'sting' && q.total === 2 && !q.dead) planted++;
    for (let i = 0; i < n; i++) {
      const dir = (ws.step ?? 0) % STING.directions;
      ws.step = dir + 1;
      sting(w, ws, index, player.x, player.y - 2, -Math.PI / 2 + (dir / STING.directions) * Math.PI * 2);
      if (planted++ < STING.sow.cap) sting(w, ws, index, player.x, player.y - 2, rand(w) * Math.PI * 2, false, true);
    }
    return;
  }
  // Aguijones de Ámbar: se siembran alrededor del jugador (en espiral áurea, así se reparten) y esperan clavados.
  let live = 0;
  for (const q of w.projectiles) if (q.kind === 'sting' && q.total === 2 && !q.dead) live++;
  for (let i = 0; i < n && live < STING.sow.cap; i++, live++) {
    ws.step = (ws.step ?? 0) + 1;
    sting(w, ws, index, player.x, player.y - 2, ws.step * 2.399963 + rand(w) * 0.5, false, true);
  }
};

/** Clava un aguijón; al llegar al tope el enemigo estalla en ámbar (y, en la Colmena, suelta esquirlas). */
function stick(w: World, p: Projectile, e: Enemy) {
  const ws = w.player.weapons[p.weapon];
  if (!ws) return;
  const hive = ws.id === 'dawnlance';
  if ((e.stingT ?? 0) < w.time) e.stings = 0;
  e.stings = (e.stings ?? 0) + 1;
  e.stingT = w.time + STING.decay;
  if (e.stings < (hive ? STING.evolvedStack : STING.stack)) return;
  e.stings = 0;
  const { x, y } = e;
  const { orbitR, damage, weapon, color } = p;
  deferred.push(() => {
    blast(w, x, y, orbitR, damage * STING.burst, weapon, 24, color ?? 0xffb02e, hive ? 1 : 0.5, true);
    if (!hive) return;
    let live = 0;
    for (const q of w.projectiles) if (q.kind === 'sting' && !q.dead) live++;
    for (let k = 0; k < STING.shards && live < STING.shardCap; k++, live++)
      sting(w, ws, weapon, x, y, (k / STING.shards) * Math.PI * 2 + rand(w) * 0.6, true);
  });
}

/**
 * Ariete Rúnico: alcance con el que apunta al enemigo más cercano, separación de los arietes al lanzar varios (rad),
 * cada cuánto vuelve a golpear a un mismo enemigo, zona que desplaza (× su radio), empuje lateral con el que aparta lo que
 * encuentra (px/s) y golpe final (radio × el suyo, daño × el suyo).
 * Prensa de Runas: separación (px) de los dos bloques respecto al punto de choque, zona del aplastamiento (× el radio),
 * fracción de la distancia al centro que arrastra a los enemigos y daño del aplastamiento (× el del bloque).
 */
export const RAM = { aim: 400, spread: 0.5, rehit: 0.4, reach: 1.4, side: 110, burst: { radius: 2.2, damage: 0.6 } };
export const PRESS = { gap: 80, crush: 3, pull: 0.7, damage: 2.5 };

/** Desplaza a un enemigo sin dañarlo (lo que resista el retroceso, también lo resiste). Los jefes nunca se mueven. */
function shove(e: Enemy, dx: number, dy: number) {
  if (e.def.ai === 'boss') return;
  const k = 1 - e.def.knockResist;
  e.x += dx * k;
  e.y += dy * k;
}

/** Ariete Rúnico: embiste hacia el enemigo más cercano apartando lo que encuentra. */
const ram: Fire = (w, ws, index, n) => {
  const { player } = w;
  const target = nearestEnemy(w, player.x, player.y, RAM.aim);
  const base = target ? Math.atan2(target.y - player.y, target.x - player.x) : facing(w);
  // Los proyectiles extra del jugador solo cuentan a medias (si no, la pantalla se llena de arietes).
  const own = Math.min(n, ws.stats.amount);
  const count = own + Math.floor((n - own) / 2);
  if (ws.id === 'deathspiral') return press(w, ws, index, count, target);
  for (let i = 0; i < count; i++) {
    const angle = base + (i - (count - 1) / 2) * RAM.spread;
    const p = shot(w, ws, index, 'ram', 'x_ram', angle);
    p.pierce = 999;
    p.total = 0; // cronómetro para volver a golpear
    p.color = tint(ws, 0xffc46a);
    p.x += Math.cos(angle) * 8;
    p.y += Math.sin(angle) * 8;
  }
  emit(w, { type: 'shake', power: 0.5 });
};

/** Prensa de Runas: dos bloques cargan desde lados opuestos hacia un enemigo; el primero aplasta al llegar. */
function press(w: World, ws: WeaponState, index: number, pairs: number, first: Enemy | null) {
  const { player } = w;
  const taken: number[] = [];
  for (let i = 0; i < pairs; i++) {
    const t = i === 0 ? first : nearestEnemy(w, player.x, player.y, RAM.aim, taken);
    if (t) taken.push(t.uid);
    const cx = t ? t.x : player.x + Math.cos(facing(w)) * 70;
    const cy = t ? t.y : player.y + Math.sin(facing(w)) * 70;
    const axis = rand(w) * Math.PI;
    const life = ws.stats.duration * player.stats.duration;
    for (const dir of [1, -1]) {
      const p = shot(w, ws, index, 'ram', 'x_press', axis + (dir > 0 ? Math.PI : 0), 0);
      p.x = cx + Math.cos(axis) * PRESS.gap * dir;
      p.y = cy + Math.sin(axis) * PRESS.gap * dir;
      p.vx = ((cx - p.x) / life) * w.player.stats.projSpeed;
      p.vy = ((cy - p.y) / life) * w.player.stats.projSpeed;
      p.life = life;
      p.pierce = 999;
      p.total = 0;
      p.tx = cx;
      p.ty = cy;
      p.sx = dir > 0 ? 1 : 0; // el bloque que aplasta
      p.color = tint(ws, 0x8afff0);
    }
  }
  emit(w, { type: 'shake', power: 0.5 });
}

/**
 * Dados del Destino: segundos que el dado se queda en el suelo enseñando la cara, saltos de la cara 5, alcance del
 * salto y lluvia de monedas del Gran Jackpot (× daño). Caras: radio (× área) y daño (× el del arma).
 */
export const DICE = {
  /** Probabilidad de tirar otra vez y quedarse con la cara más alta. */
  reroll: 0.25,
  linger: 0.45,
  hops: 2,
  hopRange: 110,
  jackpot: 2.5,
  faces: [
    { radius: 0.5, damage: 1 },
    { radius: 0.65, damage: 1.3 },
    { radius: 0.85, damage: 1.7 },
    { radius: 1, damage: 2.1 },
    { radius: 0.8, damage: 1.5 },
    { radius: 1.6, damage: 3.5 },
  ],
};

/**
 * Gran Jackpot: los dados se reparten por la pantalla. Cada uno va al enemigo (de unos cuantos al azar) más alejado de
 * donde caen los anteriores; sin enemigos libres, a un punto al azar de la pantalla.
 */
function scatterTarget(w: World, targets: Enemy[], taken: { x: number; y: number }[]): { x: number; y: number } {
  const { player } = w;
  let best: Enemy | null = null;
  let bestD = -1;
  for (let k = 0; k < 8 && targets.length > 0; k++) {
    const e = targets[Math.floor(rand(w) * targets.length)];
    const d = taken.length ? Math.min(...taken.map((t) => Math.hypot(t.x - e.x, t.y - e.y))) : Math.hypot(e.x - player.x, e.y - player.y);
    if (d > bestD) {
      bestD = d;
      best = e;
    }
  }
  if (best && bestD > 24) return best;
  return { x: player.x + (rand(w) * 2 - 1) * VIEW.hw * 0.8, y: player.y + (rand(w) * 2 - 1) * VIEW.hh * 0.8 };
}

const dice: Fire = (w, ws, index, n) => {
  const { player } = w;
  const targets = onScreen(w);
  const scatter = ws.id === 'scythe';
  const taken: { x: number; y: number }[] = [];
  ws.rolls = [];
  for (let i = 0; i < n; i++) {
    const t = scatter ? scatterTarget(w, targets, taken) : pick(w, targets);
    if (t) taken.push(t);
    const angle = t ? 0 : facing(w) + (i - (n - 1) / 2) * 0.7;
    const p = spawnProjectile(w, 'die', look(ws, 'x_die'), index, player.x, player.y);
    p.tx = t ? t.x + (rand(w) - 0.5) * 10 : player.x + Math.cos(angle) * 80;
    p.ty = t ? t.y + (rand(w) - 0.5) * 10 : player.y + Math.sin(angle) * 80;
    p.total = ws.stats.duration;
    p.life = p.total + DICE.linger;
    p.damage = ws.stats.damage;
    p.radius = ws.stats.area * player.stats.area;
    p.knockback = ws.stats.knockback;
    p.orbitR = 0; // cara: 0 = aún en el aire
    p.color = tint(ws, 0xfff0c8);
  }
};

/** Tirada: una cara al azar del 1 al 6; a veces se tira otra vez y se queda con la mejor (`DICE.reroll`). */
function rollFace(w: World): number {
  const roll = () => 1 + Math.floor(rand(w) * 6);
  const face = roll();
  return rand(w) < DICE.reroll ? Math.max(face, roll()) : face;
}

/** El dado cae: estalla según su cara (el 5 salta a otros enemigos; el 6 hace temblar la pantalla). */
function land(w: World, p: Projectile) {
  const face = rollFace(w);
  p.orbitR = face;
  const f = DICE.faces[face - 1];
  const { tx, ty, damage, weapon, knockback, color } = p;
  const radius = p.radius * f.radius;
  const c = face === 6 ? 0xffd75e : (color ?? 0xfff0c8);
  deferred.push(() => {
    blast(w, tx, ty, radius, damage * f.damage, weapon, knockback, c, face === 6 ? 2 : 0);
    if (face === 5) {
      let x = tx;
      let y = ty;
      const hit: number[] = [];
      for (let k = 0; k < DICE.hops; k++) {
        const next = nearestEnemy(w, x, y, DICE.hopRange, hit);
        if (!next) break;
        hit.push(next.uid);
        emit(w, { type: 'line', x, y, x2: next.x, y2: next.y, color: c });
        x = next.x;
        y = next.y;
        blast(w, x, y, radius, damage * f.damage, weapon, knockback, c, 0, true);
      }
    }
    const ws = w.player.weapons[weapon];
    if (ws?.id !== 'scythe') return;
    // Jackpot Voltaico: tres caras iguales o dos seises en la misma tirada → descargas en toda la pantalla.
    const rolls = (ws.rolls ??= []);
    rolls.push(face);
    const same = rolls.filter((r) => r === face).length;
    if (same < 3 && rolls.filter((r) => r === 6).length < 2) return;
    ws.rolls = [];
    for (const e of onScreen(w)) {
      emit(w, { type: 'puff', x: e.x, y: e.y - 6, color: 0xffe14a, count: 3 });
      emit(w, { type: 'line', x: e.x + 6, y: e.y - 60, x2: e.x, y2: e.y - 4, color: 0x9fe6ff });
      damageEnemy(w, e, damage * DICE.jackpot, weapon, 0, 0, true);
    }
    emit(w, { type: 'shake', power: 2.5 });
  });
}

/**
 * Mecha Detonante: separación entre granos, mínimo de granos para prender, barril (radio × área y daño × el suyo) si no hay
 * reguero, retraso entre chispas, y en el Sendero Volcánico cada cuántos granos queda lava, su tic y su vida.
 */
export const POWDER = { spacing: 10, minGrains: 3, keg: { radius: 2, damage: 2.5 }, waveDelay: 0.2, lavaEvery: 4, lavaTick: 0.4, lavaLife: 2, lava: 0.35 };

/** Va dejando granos de pólvora al caminar (se borran al pasar `duration` segundos). */
function layPowder(w: World, ws: WeaponState) {
  const { player } = w;
  const trail = (ws.trail ??= []);
  const life = ws.stats.duration * player.stats.duration;
  const maxGrains = ws.stats.pierce;
  let old = 0;
  while (old < trail.length && (trail[old + 2] < w.time - life || trail.length - old > maxGrains * 3)) old += 3;
  if (old) trail.splice(0, old);
  const n = trail.length;
  if (n === 0 || Math.hypot(player.x - trail[n - 3], player.y - trail[n - 2]) >= POWDER.spacing) trail.push(player.x, player.y + 5, w.time);
}

const powder: Fire = (w, ws, index, n) => {
  const { player } = w;
  const trail = ws.trail ?? [];
  const area = ws.stats.area * player.stats.area;
  const color = tint(ws, 0xff8a3a);
  if (trail.length < POWDER.minGrains * 3) {
    // Sin reguero (quieto): barril a los pies.
    blast(w, player.x, player.y, area * POWDER.keg.radius, ws.stats.damage * POWDER.keg.damage, index, ws.stats.knockback, color, 1.5);
    return;
  }
  const path: number[] = [];
  for (let i = 0; i < trail.length; i += 3) path.push(trail[i], trail[i + 1]);
  ws.trail = [];
  for (let i = 0; i < n; i++) {
    const p = spawnProjectile(w, 'fuse', 'px', index, path[0], path[1]);
    p.path = path;
    p.damage = ws.stats.damage;
    p.radius = area;
    p.knockback = ws.stats.knockback;
    p.vx = ws.stats.speed * w.player.stats.projSpeed;
    p.total = -i * POWDER.waveDelay; // < 0: aún no ha prendido
    p.orbitR = 0; // siguiente grano
    p.life = 30;
    p.color = color;
  }
};

/**
 * Égida Espejo: arco del espejo (rad), daño del reflejo (× el suyo), velocidad del reflejo, haces del prisma, giro del Bastión
 * y su recarga: tras reflejar, cada prisma del Bastión tarda `prismRecharge` s en volver a reflejar (así una ráfaga densa
 * pasa en parte y quedarse quieto deja de ser invulnerable) y golpea a los enemigos cada `bastionBash` s.
 * Empuje: el retroceso es una velocidad que decae a `exp(-9 t)`, así que desplaza `velocidad / 9` px; por eso el empuje
 * del espejo se define en píxeles de desplazamiento (`push` px por punto de empuje del arma). Un enemigo recibe el
 * empujón al tocar el espejo y, durante `pass` s (`bastionPass` en el Bastión), puede cruzarlo sin que lo vuelva a empujar.
 * La embestida de un enemigo (normal o élite) se corta al chocar con un espejo y lo repele `dashBoost` veces más fuerte,
 * esté o no en su `pass`; tras el choque tarda `dashStun` s en volver a embestir.
 */
export const MIRROR = {
  arc: 0.75, bastionArc: 0.46, reflect: 2, reflectSpeed: 1.6, bastionPush: 1.2, prism: 3, prismSpread: 0.3, spin: 1.2, pulse: 1.6, prismRecharge: 0.6, bastionBash: 0.8,
  pass: 1.4, bastionPass: 1.0, push: 0.55, dashBoost: 1.5, dashStun: 2,
};

const mirror: Fire = (w, ws, index, n) => {
  const { player } = w;
  const bastion = ws.id === 'luckyblades';
  const radius = ws.stats.area * player.stats.area;
  // Bastión Prismático: en cada recarga, un pulso de luz.
  if (bastion) blast(w, player.x, player.y, radius * MIRROR.pulse, ws.stats.damage, index, ws.stats.knockback, tint(ws, 0xd8b8ff), 0.5);
  // Los espejos no se bajan nunca: en cada recarga se ponen al día con las mejoras y solo se rehacen si cambia cuántos hay.
  const live = w.projectiles.filter((q) => q.kind === 'mirror' && q.weapon === index && !q.dead);
  if (live.length !== n) {
    for (const q of live) q.dead = true;
    live.length = 0;
    for (let i = 0; i < n; i++) {
      const p = spawnProjectile(w, 'mirror', 'px', index, player.x, player.y);
      p.sx = (i / n) * Math.PI * 2; // desfase respecto a hacia donde se mira
      p.angle = facing(w) + p.sx;
      p.life = 1e6;
      p.total = p.life;
      p.ty = 0; // recarga del prisma
      p.color = tint(ws, 0xbfe8ff);
      live.push(p);
    }
  }
  for (const p of live) {
    p.orbitR = radius;
    p.damage = ws.stats.damage;
    p.knockback = ws.stats.knockback;
    // Los diez prismas del Bastión son más estrechos para encajar en el mismo círculo.
    p.radius = bastion ? radius * MIRROR.bastionArc * 0.5 + 4 : radius * MIRROR.arc * 0.5 + 6;
  }
};

/** Devuelve un disparo enemigo convertido en uno del jugador (la Égida y el Bastión lo reparten en un prisma). */
function reflect(w: World, m: Projectile, s: Projectile) {
  const { player } = w;
  const angle = Math.atan2(s.y - player.y, s.x - player.x);
  const speed = Math.max(150, Math.hypot(s.vx, s.vy) * MIRROR.reflectSpeed);
  const beams = weaponOf(w, m) === 'luckyblades' ? MIRROR.prism : 1;
  s.dead = true;
  emit(w, { type: 'puff', x: s.x, y: s.y, color: m.color ?? 0xbfe8ff, count: 4 });
  const { x, y, sprite } = s;
  deferred.push(() => {
    for (let k = 0; k < beams; k++) {
      const a = angle + (k - (beams - 1) / 2) * MIRROR.prismSpread;
      const p = spawnProjectile(w, 'bolt', sprite, m.weapon, x, y);
      p.vx = Math.cos(a) * speed;
      p.vy = Math.sin(a) * speed;
      p.angle = a;
      p.damage = m.damage * MIRROR.reflect;
      p.radius = 5;
      p.life = 1.5;
      p.knockback = 20;
      p.color = m.color;
    }
  });
}

// ── Efectos al golpear ──────────────────────────────────────────────────────────────────────────

const LIFESTEAL = 8;
ON_HIT.galewhip = (w, _e, _d, _i, crit) => crit && healPlayer(w, LIFESTEAL);
ON_HIT.galedance = (w, e, dmg, weapon, crit) => {
  if (!crit) return;
  healPlayer(w, LIFESTEAL);
  const { x, y } = e;
  deferred.push(() => blast(w, x, y, 24 * w.player.stats.area, dmg, weapon, 10, 0xff4f9a, 0, true));
};
ON_HIT.pyre = (w) => healPlayer(w, 0.4);
ON_HIT.cataract = (_w, e) => void (e.sap = Math.max(0.2, (e.sap ?? 1) * 0.95));

/** Comportamiento por id: el de la propia arma o evolución si lo tiene; si no, el de su arma base. */
// ── Ataques de bestia (propios: no copian ninguna arma del catálogo) ───────────────────────────────

const TAU = Math.PI * 2;
/** Gira `a` hacia `b` como mucho `max` radianes. */
function turnToward(a: number, b: number, max: number) {
  const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + Math.max(-max, Math.min(max, diff));
}
/** ¿Es un enemigo al que se puede inmovilizar o arrastrar? (la Muerte no) */
const movable = (e: Enemy) => e.def.ai !== 'reaper';

/**
 * Aliento de Brasa / del Volcán: chorro de fuego continuo (`breath`) pegado a la bestia que gira hacia el grupo más
 * cercano. Daña en el cono cada `tick` s (media apertura `half`, `halfVolcano` en el Volcán) y deja brasas en el suelo
 * (`patch`: segundos entre ellas; `patchLife`, `patchTick` y `patchDamage` × el daño del tick). Al apagarse, el Volcán
 * hace brotar `tongues` lenguas de lava en el extremo, de daño `tongueDamage` × el del tick.
 */
export const BREATH = { tick: 0.12, half: 0.4, halfVolcano: 0.5, turn: 4, patch: 0.4, patchLife: 2, patchTick: 0.4, patchDamage: 0.7, tongues: 5, tongueDamage: 4, tongueRadius: 20 };
const breath: Fire = (w, ws, index, n) => {
  const { player } = w;
  const volcano = ws.id === 'beast_fire_evo';
  const aim = aimAngle(w, 160);
  for (let i = 0; i < n; i++) {
    const p = spawnProjectile(w, 'breath', 'px', index, player.x, player.y);
    p.sy = (i / n) * TAU; // desfase respecto al grupo más cercano (los siguientes alientos, hacia otros lados)
    p.angle = aim + p.sy;
    p.orbitR = ws.stats.area * player.stats.area;
    p.life = p.sx = ws.stats.duration * player.stats.duration;
    p.damage = ws.stats.damage;
    p.knockback = ws.stats.knockback;
    p.tx = volcano ? BREATH.halfVolcano : BREATH.half;
    p.total = 0;
    p.color = tint(ws, 0xff7a24);
  }
};

/** Daño del chorro en su cono y, de vez en cuando, una brasa en el suelo bajo él. */
function breathTick(w: World, p: Projectile) {
  const { player } = w;
  const reach = p.orbitR;
  const [dx, dy] = [Math.cos(p.angle), Math.sin(p.angle)];
  const count = queryNear(player.x + dx * reach * 0.5, player.y + dy * reach * 0.5, reach * 0.62);
  const targets = near.slice(0, count);
  for (const e of targets) {
    const ex = e.x - player.x;
    const ey = e.y - player.y;
    const d = Math.hypot(ex, ey) || 1;
    if (d > reach + e.radius) continue;
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(ey, ex) - p.angle), Math.cos(Math.atan2(ey, ex) - p.angle)));
    if (off > p.tx + Math.atan2(e.radius, d)) continue;
    damageEnemy(w, e, p.damage, p.weapon, dx * p.knockback, dy * p.knockback);
    if (rand(w) < 0.25) hitFx(w, p, e.x, e.y);
  }
  if (rand(w) < BREATH.tick / BREATH.patch) {
    const a = p.angle + (rand(w) - 0.5) * p.tx * 1.3;
    const r = reach * (0.4 + rand(w) * 0.55);
    const { weapon, damage } = p;
    const [x, y] = [player.x + Math.cos(a) * r, player.y + Math.sin(a) * r];
    deferred.push(() => pool(w, weapon, 'x_magma', x, y, 11 + reach * 0.07, damage * BREATH.patchDamage, BREATH.patchLife, BREATH.patchTick, 0xff5a1f));
  }
}

/** Lenguas de lava del Aliento del Volcán al apagarse. */
function lavaTongues(w: World, p: Projectile) {
  const { player } = w;
  const radius = BREATH.tongueRadius * Math.sqrt(player.stats.area);
  for (let k = 0; k < BREATH.tongues; k++) {
    const a = p.angle + (k / (BREATH.tongues - 1) - 0.5) * p.tx * 1.7;
    const r = p.orbitR * (0.7 + (k % 2) * 0.28);
    const [x, y, damage, weapon] = [player.x + Math.cos(a) * r, player.y + Math.sin(a) * r, p.damage * BREATH.tongueDamage, p.weapon];
    deferred.push(() => {
      blast(w, x, y, radius, damage, weapon, 40, 0xff5a1f, 0.4, true);
      pool(w, weapon, 'x_magma', x, y, radius * 0.8, damage * 0.15, 2.4, 0.4, 0xff5a1f);
    });
  }
  emit(w, { type: 'shake', power: 1.6 });
}

/**
 * Gran Ola / Maremoto: frente de agua (`tide`) que nace `behind` px a la espalda de la bestia y cruza hacia el grupo
 * más cercano. Golpea una vez a cada enemigo que toca, lo arrastra con ella (`carry` × su velocidad) y lo daña cada
 * `tick` s por `drag` × su daño; al romper estalla en espuma (`end` × su daño). El Maremoto lanza otra ola de costado y
 * frena (`chill` s) a lo que golpea.
 */
export const TIDE = { behind: 36, body: 30, tick: 0.3, carry: 0.9, drag: 0.25, end: 0.6, chill: 2 };
const tide: Fire = (w, ws, index, n) => {
  const { player } = w;
  const evo = ws.id === 'beast_water_evo';
  const aim = aimAngle(w, 200);
  for (let i = 0; i < n; i++) {
    for (const turn of evo ? [0, Math.PI / 2] : [0]) {
      const angle = aim + turn;
      const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
      const p = spawnProjectile(w, 'tide', 'px', index, player.x - dx * TIDE.behind, player.y - dy * TIDE.behind);
      const speed = ws.stats.speed * player.stats.projSpeed;
      p.vx = dx * speed;
      p.vy = dy * speed;
      p.angle = angle;
      p.orbitR = ws.stats.area * player.stats.area;
      p.life = p.sx = ws.stats.duration * player.stats.duration;
      p.damage = ws.stats.damage;
      p.knockback = ws.stats.knockback;
      p.total = 0;
      p.color = tint(ws, 0x7fd0ff);
    }
  }
  emit(w, { type: 'shake', power: 0.8 });
};

function tideStep(w: World, p: Projectile, dt: number) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  const speed = Math.hypot(p.vx, p.vy) || 1;
  const [dx, dy] = [p.vx / speed, p.vy / speed];
  const half = p.orbitR;
  const evo = weaponOf(w, p) === 'beast_water_evo';
  const count = queryNear(p.x - dx * TIDE.body * 0.4, p.y - dy * TIDE.body * 0.4, half + TIDE.body);
  const band: Enemy[] = [];
  for (const e of near.slice(0, count)) {
    const ex = e.x - p.x;
    const ey = e.y - p.y;
    const along = ex * dx + ey * dy;
    const across = ey * dx - ex * dy;
    if (Math.abs(across) > half + e.radius || along < -TIDE.body || along > 8 + e.radius) continue;
    band.push(e);
  }
  p.total -= dt;
  const pulse = p.total <= 0;
  if (pulse) p.total += TIDE.tick;
  for (const e of band) {
    if (movable(e)) shove(e, p.vx * dt * TIDE.carry, p.vy * dt * TIDE.carry);
    if (!p.hit.includes(e.uid)) {
      p.hit.push(e.uid);
      damageEnemy(w, e, p.damage, p.weapon, dx * p.knockback, dy * p.knockback);
      hitFx(w, p, e.x, e.y);
      if (evo && movable(e)) e.chill = Math.max(e.chill ?? 0, TIDE.chill);
    } else if (pulse) damageEnemy(w, e, p.damage * TIDE.drag, p.weapon, 0, 0, true);
  }
  if (p.life <= 0) {
    const { x, y, damage, weapon } = p;
    deferred.push(() => {
      blast(w, x, y, half * 0.7, damage * TIDE.end, weapon, 30, p.color ?? 0x7fd0ff, 0.5, true);
      if (evo) for (const e of near.slice(0, queryNear(x, y, half * 0.7))) if (movable(e)) e.chill = Math.max(e.chill ?? 0, TIDE.chill);
    });
  }
}

/**
 * Jaula Tesla / de Tormenta: planta `amount` pilones (`pierce`) en círculo de radio `orbitR` alrededor de la bestia (`sx`,
 * `sy`: el centro, que la sigue despacio a `follow` por segundo) unidos por vallas de rayos. Cada `tick` s, lo que toca
 * una valla (`fence` px) recibe el daño y se frena `chill` s. Al acabar, cada pilón descarga (`discharge` × el daño en
 * `radius` px). El Tormenta gira a `speed` rad/s. `ty` = duración total, para el dibujo.
 */
export const CAGE = { tick: 0.25, fence: 7, chill: 0.7, follow: 1.5, discharge: 3, evoDischarge: 5, radius: 30, charge: 0.6 };
const cage: Fire = (w, ws, index) => {
  const { player } = w;
  const life = ws.stats.duration * player.stats.duration;
  // Si ya hay una jaula de esta arma, se renueva en vez de apilar otra.
  const live = w.projectiles.find((q) => q.kind === 'cage' && q.weapon === index && !q.dead);
  const p = live ?? spawnProjectile(w, 'cage', 'px', index, player.x, player.y);
  p.life = p.ty = life;
  p.orbitR = ws.stats.area * player.stats.area;
  p.pierce = Math.max(3, Math.round(ws.stats.amount));
  p.vx = ws.stats.speed;
  p.damage = ws.stats.damage;
  p.color = tint(ws, 0xffe14a);
  if (!live) {
    p.sx = player.x;
    p.sy = player.y;
    p.angle = facing(w);
    p.total = 0;
    emit(w, { type: 'ring', x: player.x, y: player.y, radius: p.orbitR, color: p.color });
    emit(w, { type: 'shake', power: 1 });
  }
};

/** Posición de cada pilón de una jaula. */
const cagePylons = (p: Projectile) => Array.from({ length: p.pierce }, (_, i) => [p.sx + Math.cos(p.angle + (i / p.pierce) * TAU) * p.orbitR, p.sy + Math.sin(p.angle + (i / p.pierce) * TAU) * p.orbitR] as const);

function cageStep(w: World, p: Projectile, dt: number) {
  const { player } = w;
  const k = Math.min(1, CAGE.follow * dt);
  p.sx += (player.x - p.sx) * k;
  p.sy += (player.y - p.sy) * k;
  p.x = p.sx;
  p.y = p.sy;
  p.angle += p.vx * dt;
  const nodes = cagePylons(p);
  p.total -= dt;
  if (p.total <= 0) {
    p.total += CAGE.tick;
    const zapped = new Set<Enemy>();
    for (let i = 0; i < nodes.length; i++) {
      const [ax, ay] = nodes[i];
      const [bx, by] = nodes[(i + 1) % nodes.length];
      const [mx, my] = [(ax + bx) / 2, (ay + by) / 2];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      for (const e of near.slice(0, queryNear(mx, my, len / 2 + CAGE.fence + 8))) {
        const u = Math.max(0, Math.min(1, ((e.x - ax) * (bx - ax) + (e.y - ay) * (by - ay)) / (len * len)));
        if (Math.hypot(e.x - (ax + (bx - ax) * u), e.y - (ay + (by - ay) * u)) <= CAGE.fence + e.radius * 0.6) zapped.add(e);
      }
    }
    for (const e of zapped) {
      damageEnemy(w, e, p.damage, p.weapon, 0, 0);
      if (movable(e)) e.chill = Math.max(e.chill ?? 0, CAGE.chill);
      if (rand(w) < 0.5) hitFx(w, p, e.x, e.y);
    }
  }
  if (p.life <= 0) {
    const evo = weaponOf(w, p) === 'beast_electric_evo';
    const radius = CAGE.radius * Math.sqrt(player.stats.area);
    const { damage, weapon, color } = p;
    nodes.forEach(([x, y], i) => {
      const [nx, ny] = nodes[(i + 1) % nodes.length];
      emit(w, { type: 'line', x, y: y - 9, x2: nx, y2: ny - 9, color: color ?? 0xffe14a });
      deferred.push(() => blast(w, x, y, radius, damage * (evo ? CAGE.evoDischarge : CAGE.discharge), weapon, 20, color ?? 0xffe14a, 0.4, true));
    });
    emit(w, { type: 'flash', color: color ?? 0xffe14a, power: 0.18 });
    emit(w, { type: 'shake', power: 1.8 });
  }
}

/**
 * Espinas de Cuarzo / Estrella de Cuarzo: cada línea (`quartz`) parte de la bestia (`sx`, `sy`) hacia `angle` y brota tramo
 * a tramo (uno cada `vx` s, cada `gap` px) hasta `orbitR`; cada espina golpea una vez a cada enemigo de la línea (`hit`
 * px). La Estrella sale en estrella (las líneas, repartidas en círculo) y, tras `pause` s, vuelve a brotar hacia dentro
 * golpeando de nuevo. `tx` = siguiente tramo por brotar, `total` = duración total.
 */
export const QUARTZ = { gap: 16, fan: 0.3, hit: 12, pause: 0.15 };
const quartzSegments = (p: Projectile) => Math.max(2, Math.round(p.orbitR / QUARTZ.gap));
const quartz: Fire = (w, ws, index, n) => {
  const { player } = w;
  const evo = ws.id === 'beast_stone_evo';
  const aim = aimAngle(w, 180);
  const reach = ws.stats.area * player.stats.area;
  const segs = Math.max(2, Math.round(reach / QUARTZ.gap));
  const stepT = QUARTZ.gap / Math.max(1, ws.stats.speed * player.stats.projSpeed);
  for (let i = 0; i < n; i++) {
    const p = spawnProjectile(w, 'quartz', 'px', index, player.x, player.y);
    p.angle = evo ? aim + (i / n) * TAU : aim + (i - (n - 1) / 2) * QUARTZ.fan;
    p.orbitR = reach;
    p.vx = stepT;
    p.tx = 0;
    p.radius = QUARTZ.hit * Math.sqrt(player.stats.area);
    p.life = p.total = segs * (evo ? 2 : 1) * stepT + (evo ? QUARTZ.pause : 0) + ws.stats.duration * player.stats.duration;
    p.damage = ws.stats.damage;
    p.knockback = ws.stats.knockback;
    p.color = tint(ws, 0xc9a06a);
  }
};

function quartzStep(w: World, p: Projectile) {
  const evo = weaponOf(w, p) === 'beast_stone_evo';
  const segs = quartzSegments(p);
  const last = evo ? segs * 2 : segs;
  const elapsed = p.total - p.life;
  while (p.tx < last && elapsed >= p.tx * p.vx + (p.tx >= segs ? QUARTZ.pause : 0)) {
    const k = p.tx++;
    const inward = k >= segs;
    if (k === segs) p.hit.length = 0; // la pasada hacia dentro vuelve a golpear
    const dist = ((inward ? last - 1 - k : k) + 1) * QUARTZ.gap;
    const [dx, dy] = [Math.cos(p.angle), Math.sin(p.angle)];
    const [x, y] = [p.sx + dx * dist, p.sy + dy * dist];
    const sign = inward ? -1 : 1;
    for (const e of near.slice(0, queryNear(x, y, p.radius + 6))) {
      if (p.hit.includes(e.uid) || Math.hypot(e.x - x, e.y - y) > p.radius + e.radius) continue;
      p.hit.push(e.uid);
      damageEnemy(w, e, p.damage, p.weapon, dx * p.knockback * sign, dy * p.knockback * sign);
      hitFx(w, p, e.x, e.y);
    }
    emit(w, { type: 'puff', x, y, color: p.color ?? 0xc9a06a, count: 2 });
    if (k === segs - 1 || k === last - 1) emit(w, { type: 'shake', power: 0.5 });
  }
}

/**
 * Raíces Voraces / Jardín Voraz: brotan bajo los `amount` enemigos más cercanos (a `range` px) y los inmovilizan
 * (`root`) mientras duran; cada `tick` s les drenan el daño del arma y curan `heal` a la bestia. Al soltar a su presa, el
 * Jardín florece (`bloom` × el daño de un tick, en `bloomRadius` × el tamaño de la raíz, durante `bloomTime` s). `hit[0]` =
 * uid de la presa, `tx` = duración total, `ty` = 1 mientras florece.
 */
export const ROOTS = { range: 170, tick: 0.35, heal: 0.9, bloom: 5, bloomRadius: 1.7, bloomTime: 0.4 };
const roots: Fire = (w, ws, index, n) => {
  const { player } = w;
  const evo = ws.id === 'beast_plant_evo';
  const hold = ws.stats.duration * player.stats.duration;
  // La Muerte no se atrapa; los jefes y élites, solo una fracción del tiempo.
  const skip = w.enemies.filter((e) => (e.root ?? 0) > 0 || e.def.ai === 'reaper').map((e) => e.uid);
  for (let i = 0; i < n; i++) {
    const e = nearestEnemy(w, player.x, player.y, ROOTS.range, skip);
    if (!e) break;
    skip.push(e.uid);
    const seconds = hold * (e.elite || e.def.ai === 'boss' ? FREEZE_TOUGH : 1);
    e.root = Math.max(e.root ?? 0, seconds);
    const p = spawnProjectile(w, 'roots', 'px', index, e.x, e.y);
    p.hit.push(e.uid);
    p.radius = ws.stats.area * player.stats.area + e.radius * 0.5;
    p.life = p.tx = seconds;
    p.ty = 0;
    p.total = 0;
    p.damage = ws.stats.damage;
    p.color = tint(ws, 0x7bd34a);
    p.angle = evo ? 1 : 0;
    emit(w, { type: 'puff', x: e.x, y: e.y, color: 0x6a4a2a, count: 5 });
  }
};

function rootsStep(w: World, p: Projectile, dt: number) {
  const prey = w.enemies.find((e) => e.uid === p.hit[0]);
  const gone = !prey || prey.dead;
  if (p.ty === 1) return; // floreciendo: solo se dibuja
  if (prey && !gone) {
    p.x = prey.x;
    p.y = prey.y;
    p.total -= dt;
    if (p.total <= 0) {
      p.total += ROOTS.tick;
      damageEnemy(w, prey, p.damage, p.weapon, 0, 0);
      healPlayer(w, ROOTS.heal);
    }
  }
  if (!gone && p.life > 0) return;
  // Suelta a su presa: el Jardín florece en espinas; las raíces normales se retiran.
  if (prey) prey.root = 0;
  if (p.angle === 1) {
    p.ty = 1;
    p.life = ROOTS.bloomTime;
    const { x, y, damage, weapon, radius, color } = p;
    deferred.push(() => blast(w, x, y, radius * ROOTS.bloomRadius, damage * ROOTS.bloom, weapon, 40, color ?? 0x7bd34a, 0.6, true));
  } else p.life = 0;
}

/**
 * Ojo del Tifón / Corazón del Tifón: cúpula de viento (`eye`) de radio `orbitR` pegada a la bestia. Mientras dura destruye
 * los proyectiles enemigos que entran y aparta (`knockback` px/s) a los enemigos, que además reciben su daño cada `tick`
 * s. Los últimos `close` s se cierra arrastrando hacia dentro (`pull` px/s) lo que hay a `reach` × su radio y, al
 * terminar, implosiona en `burst` × su radio con `implosion` × el daño. El Huracán deja `twisters` remolinos durante
 * `twisterLife` s, que atraen (`twisterPull` px/s) y trituran cada `twisterTick` s con `twisterDamage` × el daño.
 * `sx` = duración total (dibujo).
 */
export const EYE = { tick: 0.3, open: 0.25, close: 0.4, pull: 150, reach: 1.3, burst: 0.85, implosion: 6, twisters: 4, twisterLife: 3.2, twisterPull: 70, twisterTick: 0.35, twisterDamage: 0.6, twisterRadius: 17 };
const eye: Fire = (w, ws, index) => {
  const { player } = w;
  const p = spawnProjectile(w, 'eye', 'px', index, player.x, player.y);
  p.orbitR = ws.stats.area * player.stats.area;
  p.radius = p.orbitR * 0.3;
  p.life = p.sx = ws.stats.duration * player.stats.duration;
  p.damage = ws.stats.damage;
  p.knockback = ws.stats.knockback;
  p.total = 0;
  p.color = tint(ws, 0xe6f2ff);
  emit(w, { type: 'ring', x: player.x, y: player.y, radius: p.orbitR, color: p.color });
  emit(w, { type: 'shake', power: 0.8 });
};

function eyeStep(w: World, p: Projectile, dt: number) {
  const { player } = w;
  const evo = weaponOf(w, p) === 'beast_wind_evo';
  p.x = player.x;
  p.y = player.y;
  const age = p.sx - p.life;
  const closing = p.life < EYE.close;
  const open = Math.min(1, age / EYE.open);
  p.radius = p.orbitR * (closing ? 0.35 + 0.65 * (p.life / EYE.close) : 0.3 + 0.7 * (1 - (1 - open) * (1 - open)));
  // Proyectiles enemigos: la cúpula los destruye.
  for (const s of w.projectiles) {
    if (s.kind !== 'enemyShot' || s.dead) continue;
    if (Math.hypot(s.x - p.x, s.y - p.y) < p.radius + s.radius) {
      s.dead = true;
      emit(w, { type: 'puff', x: s.x, y: s.y, color: p.color ?? 0xe6f2ff, count: 4 });
    }
  }
  p.total -= dt;
  const pulse = p.total <= 0;
  if (pulse) p.total += EYE.tick;
  const reach = closing ? p.orbitR * EYE.reach : p.radius;
  for (const e of near.slice(0, queryNear(p.x, p.y, reach + 6))) {
    if (!movable(e)) continue;
    const ex = e.x - p.x;
    const ey = e.y - p.y;
    const d = Math.hypot(ex, ey) || 1;
    if (d > reach + e.radius) continue;
    if (closing) {
      // Lo arrastra al centro (sin amontonarse sobre la bestia).
      shove(e, (-ex / d) * Math.min(EYE.pull * dt, Math.max(0, d - 14)), (-ey / d) * Math.min(EYE.pull * dt, Math.max(0, d - 14)));
    } else {
      if (d < p.radius + e.radius) shove(e, (ex / d) * p.knockback * dt, (ey / d) * p.knockback * dt);
      if (pulse && d < p.radius + e.radius) {
        damageEnemy(w, e, p.damage, p.weapon, 0, 0);
        hitFx(w, p, e.x, e.y);
      }
    }
  }
  if (p.life <= 0) {
    const { x, y, damage, weapon, orbitR, color } = p;
    deferred.push(() => {
      blast(w, x, y, orbitR * EYE.burst, damage * EYE.implosion, weapon, 50, color ?? 0xe6f2ff, 1.8, true);
      if (evo)
        for (let k = 0; k < EYE.twisters; k++) {
          const t = spawnProjectile(w, 'twister', 'px', weapon, x, y);
          t.sx = x;
          t.sy = y;
          t.angle = (k / EYE.twisters) * TAU;
          t.orbitR = orbitR * 0.55;
          t.vx = 2.2;
          t.radius = EYE.twisterRadius;
          t.life = EYE.twisterLife;
          t.damage = damage * EYE.twisterDamage;
          t.total = 0;
          t.color = color;
        }
    });
  }
}

/** Remolino del Corazón del Tifón: gira alrededor de su centro, atrae a lo que tiene cerca y lo tritura. */
function twisterStep(w: World, p: Projectile, dt: number) {
  p.angle += p.vx * dt;
  p.x = p.sx + Math.cos(p.angle) * p.orbitR;
  p.y = p.sy + Math.sin(p.angle) * p.orbitR;
  p.total -= dt;
  const pulse = p.total <= 0;
  if (pulse) p.total += EYE.twisterTick;
  for (const e of near.slice(0, queryNear(p.x, p.y, p.radius * 2.2))) {
    if (!movable(e)) continue;
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    if (d > p.radius * 2.2 + e.radius) continue;
    if (d > 4) shove(e, ((p.x - e.x) / d) * Math.min(d - 3, EYE.twisterPull * dt), ((p.y - e.y) / d) * Math.min(d - 3, EYE.twisterPull * dt));
    if (pulse && d < p.radius + e.radius) {
      damageEnemy(w, e, p.damage, p.weapon, 0, 0);
      hitFx(w, p, e.x, e.y);
    }
  }
}

const FIRE: Record<string, Fire> = {
  whip,
  spark: wand,
  lance: stinger,
  axe: ram,
  boomerang: dice,
  orbs: bible,
  firewand: powder,
  ember: garlic,
  cloud: holyWater,
  ricochet: mirror,
  storm: lightning,
  mana: songOfMana,
  clock: frostClock,
  laurel,
  vento,
  victory,
  sole: soleSolution,
  misspell,
  phaser,
  wraith,
  ammo,
  gunastrophe,
  chain: chainArc,
  quake,
  vortex: singularity,
  beast_fire: breath,
  beast_water: tide,
  beast_electric: cage,
  beast_stone: quartz,
  beast_plant: roots,
  beast_wind: eye,
  ...TUNA_FIRE,
};

/** Armas que no usan los proyectiles extra del jugador. */
const OWN_AMOUNT = new Set(['mana', 'cataract', 'clock', 'eternal', 'laurel', 'thornmail', 'sole', 'ember', 'pyre', 'ricochet', 'luckyblades', 'beast_electric', 'beast_electric_evo', 'beast_wind', 'beast_wind_evo']);

/** Proyectiles de un disparo: los del arma, los del jugador y, en el Láser Pulsante, cuatro haces por cada uno. */
function amountOf(w: World, ws: WeaponState): number {
  if (OWN_AMOUNT.has(ws.id)) return ws.stats.amount;
  let n = ws.stats.amount + w.player.stats.amount;
  const behaviour = behaviourOf(ws.id);
  if (behaviour === 'phaser') n *= 4;
  // Colmena: al menos un aguijón por dirección.
  if (ws.id === 'dawnlance') n = Math.max(STING.directions, n);
  return n;
}

export function updateWeapons(w: World, dt: number) {
  const weapons = w.player.weapons;
  updateBurning(w, dt);
  for (let i = 0; i < weapons.length; i++) {
    const ws = weapons[i];
    if (ws.id === 'miracle') {
      miracle(w, ws, i, dt);
      continue;
    }
    const def = WEAPON_BY_ID.get(ws.id);
    const fire = FIRE[ws.id] ?? FIRE[behaviourOf(ws.id)];
    if (!def || !fire) continue;
    if (fire === powder) layPowder(w, ws);
    if (fire === laurel) laurelKills(w, ws);
    // Ráfaga en curso: un proyectil cada `interval` segundos.
    if (ws.burst && def.interval) {
      ws.burstT = (ws.burstT ?? 0) - dt;
      while (ws.burst > 0 && ws.burstT <= 0) {
        fire(w, ws, i, 1);
        ws.burst -= 1;
        ws.burstT += def.interval;
      }
    }
    // Viento Cortante ataca el doble de a menudo mientras se camina.
    const rate = behaviourOf(ws.id) === 'vento' && w.player.moving ? 2 : 1;
    ws.timer -= dt * rate;
    if (ws.timer > 0) continue;
    ws.timer += ws.stats.cooldown * (ws.id === 'sole' ? 1 : w.player.stats.cooldown);
    const n = amountOf(w, ws);
    if (def.interval && n > 1) {
      fire(w, ws, i, 1);
      ws.burst = (ws.burst ?? 0) + n - 1;
      ws.burstT = def.interval;
    } else fire(w, ws, i, n);
  }
  flush();
}

/** Impacto animado del arma (familia de su elemento, content/weapons.ts). */
function hitFx(w: World, p: Projectile, x: number, y: number) {
  const id = w.player.weapons[p.weapon]?.id;
  const sprite = id && hitFxOf(id);
  if (sprite) emit(w, { type: 'hit', x, y, sprite });
}

/** Golpea a los enemigos que toca un proyectil; muere al agotar los que puede atravesar. */
function hitLine(w: World, p: Projectile) {
  const count = queryNear(p.x, p.y, p.radius);
  for (let i = 0; i < count && !p.dead; i++) {
    const e = near[i];
    if (p.hit.includes(e.uid)) continue;
    p.hit.push(e.uid);
    const speed = Math.hypot(p.vx, p.vy) || 1;
    damageEnemy(w, e, p.damage, p.weapon, (p.vx / speed) * p.knockback, (p.vy / speed) * p.knockback);
    hitFx(w, p, e.x, e.y);
    if (weaponOf(w, p) === 'muspell') ignite(e, p.weapon, p.damage);
    if (p.splash) {
      // Pez Veloz: estalla en burbujas al primer golpe.
      const { x, y, splash, damage, weapon, total } = p;
      deferred.push(() => pool(w, weapon, 'x_bubble', x, y, splash, damage * 0.5, Math.max(0.4, total + 0.3), 0.35, BUBBLES));
      p.splash = undefined;
    }
    if (p.bounces && bounceToNext(w, p)) p.pierce += 1; // el rebote no gasta la perforación
    if (p.hit.length >= p.pierce) {
      p.dead = true;
      if (weaponOf(w, p) === 'constellation') nova(w, p, e.x, e.y);
    }
  }
}

/** Supernova de la Varita Celeste: remata el último rebote de cada estrella con un estallido grande. */
function nova(w: World, p: Projectile, x: number, y: number) {
  const { damage, weapon, color } = p;
  const radius = WAND.nova.radius * Math.sqrt(w.player.stats.area);
  deferred.push(() => {
    blast(w, x, y, radius, damage * WAND.nova.damage, weapon, 30, color ?? 0xfff0a0, 0.6, true);
    emit(w, { type: 'ring', x, y, radius, color: 0xffffff });
    emit(w, { type: 'ring', x, y, radius: radius * 0.6, color: color ?? 0xfff0a0 });
    emit(w, { type: 'puff', x, y, color: color ?? 0xfff0a0, count: 8 });
  });
}

/** Desvía el proyectil hacia el enemigo más cercano que aún no ha golpeado. Devuelve si ha rebotado. */
function bounceToNext(w: World, p: Projectile): boolean {
  const wandLike = WAND_IDS.has(behaviourOf(weaponOf(w, p) ?? ''));
  let prey = nearestEnemy(w, p.x, p.y, WAND.reach, p.hit);
  if (!prey && wandLike) {
    // La varita no se queda sin objetivos: olvida a los golpeados salvo al último y busca otro.
    const last = p.hit.slice(-1);
    prey = nearestEnemy(w, p.x, p.y, WAND.reach, last);
    if (prey) p.hit = last;
  }
  if (!prey) return false;
  if (wandLike) {
    const { x, y } = p;
    if (weaponOf(w, p) === 'constellation') {
      ray(w, p.weapon, x, y, prey.x, prey.y, 2.2, p.color ?? 0xfff0a0, 0.5);
      const { radius, damage, weapon, color } = p;
      deferred.push(() => blast(w, x, y, WAND.star.radius * (1 + radius * 0.03), damage * WAND.star.damage, weapon, 0, color ?? 0xfff0a0, 0, true));
    }
    p.damage *= 1 + WAND.ramp;
  }
  const speed = Math.hypot(p.vx, p.vy) || 1;
  const angle = Math.atan2(prey.y - p.y, prey.x - p.x);
  p.vx = Math.cos(angle) * speed;
  p.vy = Math.sin(angle) * speed;
  p.angle = angle;
  p.bounces = (p.bounces ?? 1) - 1;
  p.life = Math.max(p.life, 0.8);
  return true;
}

/** Rebota en los bordes de la pantalla (alrededor del jugador). Devuelve si ha rebotado. */
function bounceEdges(w: World, p: Projectile): boolean {
  const { player } = w;
  const { hw, hh } = viewOf(w);
  let bounced = false;
  if ((p.x < player.x - hw && p.vx < 0) || (p.x > player.x + hw && p.vx > 0)) {
    p.vx = -p.vx;
    bounced = true;
  }
  if ((p.y < player.y - hh && p.vy < 0) || (p.y > player.y + hh && p.vy > 0)) {
    p.vy = -p.vy;
    bounced = true;
  }
  return bounced;
}

const CLOUD_TICK = 0.5;
const BORRA = { speed: 8, growth: 2.5 };
const LEAP_GRAVITY = 230;
const TORNADO_TURN = 0.35;

export function updateProjectiles(w: World, dt: number) {
  const { player } = w;
  for (const p of w.projectiles) {
    p.life -= dt;
    switch (p.kind) {
      case 'bolt':
      case 'lance':
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        hitLine(w, p);
        break;
      case 'orbit': {
        const rite = weaponOf(w, p) === 'eclipse' ? riteStep(w, p) : 0;
        p.angle += p.vx * dt * (1 + RITE.spin * rite);
        const r = p.orbitR * (1 + (RITE.reach - 1) * rite);
        p.x = player.x + Math.cos(p.angle) * r;
        p.y = player.y + Math.sin(p.angle) * r;
        const count = queryNear(p.x, p.y, p.radius);
        for (let i = 0; i < count; i++) {
          const e = near[i];
          if (e.contactCd > 0) continue;
          e.contactCd = 0.45;
          const dx = e.x - player.x;
          const dy = e.y - player.y;
          const d = Math.hypot(dx, dy) || 1;
          damageEnemy(w, e, p.damage, p.weapon, (dx / d) * p.knockback, (dy / d) * p.knockback);
          hitFx(w, p, e.x, e.y);
        }
        break;
      }
      case 'bomb': {
        // Frasco de Agua Bendita: vuela en arco y, al romperse, deja un charco.
        const t = 1 - Math.max(0, p.life) / p.total;
        p.x = p.sx + (p.tx - p.sx) * t;
        p.y = p.sy + (p.ty - p.sy) * t;
        if (p.life <= 0) {
          const ws = w.player.weapons[p.weapon];
          const { x, y, damage, weapon } = p;
          const radius = p.splash ?? p.radius;
          const life = ws ? ws.stats.duration * player.stats.duration : 2;
          deferred.push(() => pool(w, weapon, ws ? look(ws, 'x_cloud') : 'x_cloud', x, y, radius, damage, life, CLOUD_TICK, 0x6bc5ff));
          emit(w, { type: 'puff', x, y, color: 0xd8f0ff, count: 6 });
        }
        break;
      }
      case 'meteor': {
        const t = 1 - Math.max(0, p.life) / p.total;
        p.x = p.sx + (p.tx - p.sx) * t;
        p.y = p.sy + (p.ty - p.sy) * t;
        p.angle += dt * 9;
        if (p.life <= 0) {
          const { x, y, radius, damage, weapon, knockback, orbitR, splash } = p;
          deferred.push(() => {
            blast(w, x, y, radius, damage, weapon, knockback, BUBBLES, 1.5);
            if (splash) pool(w, weapon, 'x_bubble', x, y, splash, damage * 0.5, orbitR, 0.75, BUBBLES);
          });
        }
        break;
      }
      case 'cloud': {
        if (weaponOf(w, p) === 'plague') {
          // Marea Sagrada: crece y se arrastra hacia el jugador.
          const dx = player.x - p.x;
          const dy = player.y - p.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d > 6) {
            p.x += (dx / d) * BORRA.speed * dt;
            p.y += (dy / d) * BORRA.speed * dt;
          }
          p.radius += BORRA.growth * dt;
        }
        p.total -= dt;
        if (p.total > 0) break;
        p.total += p.vx || CLOUD_TICK;
        const count = queryNear(p.x, p.y, p.radius);
        for (let i = 0; i < count; i++) damageEnemy(w, near[i], p.damage, p.weapon, 0, 0);
        break;
      }
      case 'bounce': {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const id = weaponOf(w, p);
        const bullet = id === 'ammo' || id === 'gunastrophe';
        if (!bullet) p.angle += dt * 12;
        // Al rebotar puede volver a golpear a los mismos y gana daño (Munición y Lluvia de Plomo).
        if (bounceEdges(w, p)) {
          p.hit.length = 0;
          p.damage *= 1 + AMMO.ramp;
          if (bullet) p.angle = Math.atan2(p.vy, p.vx);
          if (id === 'gunastrophe') splitSlug(w, p);
        }
        hitLine(w, p);
        break;
      }
      case 'dial': {
        const count = queryNear(p.x, p.y, p.radius);
        for (let i = 0; i < count; i++) if (!p.hit.includes(near[i].uid)) dialEnter(w, p, near[i]);
        if (p.life <= 0) deferred.push(() => thaw(w, p));
        break;
      }
      case 'critter': {
        // Remolino: persigue al enemigo más cercano y, tras golpear, salta al siguiente.
        p.total -= dt;
        if (p.total <= 0) {
          p.total = TORNADO_TURN;
          const speed = Math.hypot(p.vx, p.vy) || 1;
          const prey = nearestEnemy(w, p.x, p.y, 120, p.hit.slice(-3));
          const angle = prey ? Math.atan2(prey.y - p.y, prey.x - p.x) : rand(w) * Math.PI * 2;
          p.vx = Math.cos(angle) * speed;
          p.vy = Math.sin(angle) * speed;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const count = queryNear(p.x, p.y, p.radius);
        for (let i = 0; i < count; i++) {
          const e = near[i];
          if (e.contactCd > 0) continue;
          e.contactCd = 1;
          p.hit.push(e.uid);
          p.total = 0;
          damageEnemy(w, e, p.damage, p.weapon, 0, -p.knockback);
          hitFx(w, p, e.x, e.y);
        }
        break;
      }
      case 'column': {
        p.x = player.x;
        p.y = player.y;
        if (weaponOf(w, p) === 'cataract') hymn(w, p, dt);
        p.total -= dt;
        if (p.total > 0) break;
        p.total += COLUMN_TICK;
        const count = queryNear(p.x, p.y, COLUMN_HALF);
        for (let i = 0; i < count; i++) {
          const e = near[i];
          if (Math.abs(e.x - p.x) > p.radius + e.radius) continue;
          damageEnemy(w, e, p.damage, p.weapon, 0, 0);
        }
        break;
      }
      case 'flare': {
        // Llamarada: avanza frenando, crece y se apaga.
        const t = 1 - Math.max(0, p.life) / p.total;
        p.radius = p.orbitR * (0.5 + t);
        p.x += p.vx * dt * (1 - t * 0.6);
        p.y += p.vy * dt * (1 - t * 0.6);
        hitLine(w, p);
        break;
      }
      case 'leap': {
        if (p.total === 0) {
          p.vy += LEAP_GRAVITY * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if ((p.x < player.x - VIEW.hw && p.vx < 0) || (p.x > player.x + VIEW.hw && p.vx > 0)) {
            p.vx = -p.vx;
            p.hit.length = 0;
            emit(w, { type: 'puff', x: p.x, y: p.y, color: BUBBLES, count: 4 });
          }
          // Sin impulso hacia arriba: se queda junto al jugador hasta que acabe.
          if (p.vy >= 0) {
            p.total = 1;
            p.sx = p.x - player.x;
            p.sy = p.y - player.y;
            p.life = Math.min(p.life, 2);
          }
        } else {
          p.x = player.x + p.sx;
          p.y = player.y + p.sy;
          if (p.hit.length > 0 && rand(w) < dt * 2) p.hit.length = 0;
        }
        p.angle += dt * 6;
        hitLine(w, p);
        break;
      }
      case 'wisp':
        updateWisp(w, p, dt);
        break;
      case 'galaxy': {
        p.x = player.x;
        p.y = player.y;
        p.angle += dt * (p.life > 1 ? -2 : 3);
        p.total -= dt;
        if (p.total > 0) break;
        p.total += p.vx;
        for (const e of onScreen(w)) damageEnemy(w, e, p.damage, p.weapon, 0, 0);
        break;
      }
      case 'wave': {
        // El frente crece rápido y frena al llegar a su radio; golpea una vez a cada enemigo que alcanza.
        const t = 1 - Math.max(0, p.life) / p.total;
        p.radius = Math.max(4, p.orbitR * (1 - (1 - t) * (1 - t)));
        const evolved = weaponOf(w, p) === 'sunquake';
        const count = queryNear(p.sx, p.sy, p.radius);
        const targets = near.slice(0, count);
        for (const e of targets) {
          if (p.hit.includes(e.uid)) continue;
          p.hit.push(e.uid);
          const dx = e.x - p.sx;
          const dy = e.y - p.sy;
          const d = Math.hypot(dx, dy) || 1;
          damageEnemy(w, e, p.damage, p.weapon, (dx / d) * p.knockback, (dy / d) * p.knockback);
          if (evolved) freezeFor(e, SUNQUAKE.stun);
          hitFx(w, p, e.x, e.y);
        }
        if (p.life <= 0 && evolved) {
          const { sx, sy, orbitR, damage, weapon, color } = p;
          deferred.push(() => {
            for (let k = 0; k < SUNQUAKE.pillars; k++) {
              const a = (k / SUNQUAKE.pillars) * Math.PI * 2 + w.time;
              const x = sx + Math.cos(a) * orbitR;
              const y = sy + Math.sin(a) * orbitR;
              ray(w, weapon, x, y - 90, x, y, 6, color ?? 0xffe08a, 0.3).orbitR = SUNQUAKE.radius * player.stats.area;
              blast(w, x, y, SUNQUAKE.radius * player.stats.area, damage, weapon, 20, color ?? 0xffe08a, 0, true);
            }
            emit(w, { type: 'shake', power: 2 });
          });
        }
        break;
      }
      case 'vortex': {
        const evolved = weaponOf(w, p) === 'eventhorizon';
        if (p.vx !== 0 || p.vy !== 0) {
          // Viaje: al llegar a su destino se detiene y se abre.
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if ((p.tx - p.x) * p.vx + (p.ty - p.y) * p.vy <= 0 || p.life <= p.sx) {
            p.vx = p.vy = 0;
            p.life = Math.min(p.life, p.sx);
            emit(w, { type: 'ring', x: p.x, y: p.y, radius: p.orbitR, color: p.color ?? 0xb58cff });
          }
          break;
        }
        p.angle += dt * 6;
        p.radius = Math.min(p.orbitR, p.radius + p.orbitR * dt * 4);
        // Atrae a los enemigos (los jefes no se mueven; los resistentes y las élites, menos).
        const pull = (evolved ? VORTEX.pullEvolved : VORTEX.pull) * dt;
        const count = queryNear(p.x, p.y, p.radius);
        const targets = near.slice(0, count);
        for (const e of targets) {
          if (e.def.ai === 'boss' || e.def.ai === 'reaper') continue;
          const dx = p.x - e.x;
          const dy = p.y - e.y;
          const d = Math.hypot(dx, dy);
          if (d < 4) continue;
          const pullStep = Math.min(d - 3, pull * (1 - e.def.knockResist) * (e.elite ? 0.5 : 1));
          e.x += (dx / d) * pullStep;
          e.y += (dy / d) * pullStep;
        }
        // Horizonte de Sucesos: también engulle la experiencia del suelo y la envía al jugador.
        if (evolved)
          for (const item of w.pickups)
            if (item.kind === 'xp' && !item.pulled && Math.abs(item.x - p.x) < p.radius && Math.abs(item.y - p.y) < p.radius) item.pulled = true;
        p.total -= dt;
        if (p.total <= 0) {
          p.total += VORTEX.tick;
          for (const e of targets) damageEnemy(w, e, p.damage, p.weapon, 0, 0);
        }
        if (p.life <= 0) {
          const { x, y, orbitR, damage, weapon, color } = p;
          const mult = evolved ? VORTEX.implosionEvolved : VORTEX.implosion;
          deferred.push(() => blast(w, x, y, orbitR * 1.1, damage * mult, weapon, 60, color ?? 0xb58cff, evolved ? 3 : 1.5, true));
        }
        break;
      }
      case 'sting': {
        // La Colmena, tras salir en estrella, persigue al enemigo más cercano (no las esquirlas).
        if (p.total === 1 && weaponOf(w, p) === 'dawnlance' && w.time - p.tx >= STING.straight) {
          const prey = nearestEnemy(w, p.x, p.y, STING.seek, p.hit);
          if (prey) {
            const want = Math.atan2(prey.y - p.y, prey.x - p.x);
            const diff = Math.atan2(Math.sin(want - p.angle), Math.cos(want - p.angle));
            p.angle += Math.max(-STING.homing * dt, Math.min(STING.homing * dt, diff));
            const speed = Math.hypot(p.vx, p.vy);
            p.vx = Math.cos(p.angle) * speed;
            p.vy = Math.sin(p.angle) * speed;
          }
        }
        // Aguijón sembrado: tras su vuelo corto se queda clavado, esperando a quien pase.
        const stuck = p.total === 2 && w.time >= p.ty;
        if (stuck) p.vx = p.vy = 0;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        // Clavado, también frena los disparos enemigos que lo tocan (la otra excepción junto a la Égida Espejo).
        if (stuck) {
          for (const s of w.projectiles) {
            if (s.kind !== 'enemyShot' || s.dead) continue;
            const reach = p.radius + s.radius;
            if ((s.x - p.x) ** 2 + (s.y - p.y) ** 2 < reach * reach) {
              s.dead = true;
              emit(w, { type: 'puff', x: s.x, y: s.y, color: p.color ?? 0xffc46a, count: 3 });
            }
          }
        }
        const count = queryNear(p.x, p.y, p.radius);
        for (let i = 0; i < count && !p.dead; i++) {
          const e = near[i];
          if (p.hit.includes(e.uid)) continue;
          p.hit.push(e.uid);
          const speed = Math.hypot(p.vx, p.vy) || 1;
          damageEnemy(w, e, p.damage, p.weapon, (p.vx / speed) * p.knockback, (p.vy / speed) * p.knockback);
          hitFx(w, p, e.x, e.y);
          if (p.hit.length >= p.pierce) {
            p.dead = true;
            if (p.total >= 1 && !e.dead) stick(w, p, e);
          }
        }
        break;
      }
      case 'ram': {
        // Ariete Rúnico: embiste en línea recta apartando a los enemigos (Prensa de Runas: arrastrándolos al punto de choque).
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const speed = Math.hypot(p.vx, p.vy) || 1;
        const evolved = weaponOf(w, p) === 'deathspiral';
        p.total -= dt;
        if (p.total <= 0) {
          p.total += RAM.rehit;
          p.hit.length = 0;
        }
        const count = queryNear(p.x, p.y, p.radius * RAM.reach);
        for (let i = 0; i < count; i++) {
          const e = near[i];
          if (e.def.ai === 'reaper') continue;
          // Choca con la embestida de un enemigo (normal o élite) y la detiene.
          if ((e.def.ai === 'charger' || e.def.ai === 'zigzag') && e.state === 2) {
            e.state = 0;
            e.t2 = 2;
            e.vx = e.vy = 0;
            e.flash = 0.1;
            emit(w, { type: 'puff', x: e.x, y: e.y, color: p.color ?? 0xffc46a, count: 5 });
          }
          if (evolved) shove(e, p.vx * dt, p.vy * dt);
          else {
            // Lo aparta hacia el lado en que está y lo arrastra un poco hacia delante.
            const side = Math.sign((e.x - p.x) * p.vy - (e.y - p.y) * p.vx) || 1;
            shove(e, (-p.vy / speed) * side * RAM.side * dt + p.vx * dt * 0.5, (p.vx / speed) * side * RAM.side * dt + p.vy * dt * 0.5);
          }
          if (p.hit.includes(e.uid)) continue;
          p.hit.push(e.uid);
          const push = evolved || e.def.ai === 'boss' ? 0 : p.knockback * 0.3;
          damageEnemy(w, e, p.damage, p.weapon, (p.vx / speed) * push, (p.vy / speed) * push);
          hitFx(w, p, e.x, e.y);
        }
        if (p.life <= 0) {
          const { x, y, radius, damage, weapon, knockback, color } = p;
          if (!evolved)
            deferred.push(() => {
              // Golpe final: rechaza a los de alrededor (menos a los jefes, que reciben el daño sin moverse).
              const reach = radius * RAM.burst.radius;
              emit(w, { type: 'ring', x, y, radius: reach, color: color ?? 0xffc46a });
              emit(w, { type: 'puff', x, y, color: color ?? 0xffc46a, count: 8 });
              emit(w, { type: 'shake', power: 0.4 });
              const hits = queryNear(x, y, reach);
              for (const e of near.slice(0, hits)) {
                const d = Math.hypot(e.x - x, e.y - y) || 1;
                const push = e.def.ai === 'boss' ? 0 : knockback;
                damageEnemy(w, e, damage * RAM.burst.damage, weapon, ((e.x - x) / d) * push, ((e.y - y) / d) * push, true);
              }
            });
          else if (p.sx === 1) {
            // Aplastamiento: junta a los enemigos del choque y los golpea fuerte.
            const { tx, ty } = p;
            deferred.push(() => {
              const reach = radius * PRESS.crush;
              emit(w, { type: 'ring', x: tx, y: ty, radius: reach, color: color ?? 0x8afff0 });
              emit(w, { type: 'puff', x: tx, y: ty, color: color ?? 0x8afff0, count: 8 });
              emit(w, { type: 'shake', power: 1.5 });
              const hits = queryNear(tx, ty, reach);
              for (const e of near.slice(0, hits)) {
                shove(e, (tx - e.x) * PRESS.pull, (ty - e.y) * PRESS.pull);
                damageEnemy(w, e, damage * PRESS.damage, weapon, 0, 0, true);
              }
            });
          }
        }
        break;
      }
      case 'die': {
        const flight = p.life - DICE.linger;
        if (flight > 0) {
          // En el aire: arco de (sx, sy) a (tx, ty), girando.
          const t = 1 - flight / p.total;
          p.x = p.sx + (p.tx - p.sx) * t;
          p.y = p.sy + (p.ty - p.sy) * t - Math.sin(Math.PI * t) * 28;
          p.angle += dt * 16;
        } else if (p.orbitR === 0) {
          p.x = p.tx;
          p.y = p.ty;
          p.angle = 0;
          land(w, p);
        }
        break;
      }
      case 'fuse': {
        if (p.total < 0) {
          p.total += dt; // la siguiente chispa espera su turno
          break;
        }
        const path = p.path ?? [];
        const volcano = weaponOf(w, p) === 'hellfire';
        let step = p.vx * dt;
        while (step > 0 && p.orbitR * 2 < path.length) {
          const gx = path[p.orbitR * 2];
          const gy = path[p.orbitR * 2 + 1];
          const d = Math.hypot(gx - p.x, gy - p.y);
          if (d > step) {
            p.x += ((gx - p.x) / d) * step;
            p.y += ((gy - p.y) / d) * step;
            break;
          }
          step -= d;
          p.x = gx;
          p.y = gy;
          const grain = p.orbitR++;
          const { damage, weapon, knockback, radius, color } = p;
          deferred.push(() => {
            blast(w, gx, gy, radius, damage, weapon, knockback, color ?? 0xff8a3a, 0);
            if (volcano && grain % POWDER.lavaEvery === 0) pool(w, weapon, 'x_magma', gx, gy, Math.max(radius, POWDER.spacing * POWDER.lavaEvery * 0.6), damage * POWDER.lava, POWDER.lavaLife, POWDER.lavaTick, 0xff5a1f);
          });
        }
        if (p.orbitR * 2 >= path.length) p.dead = true;
        break;
      }
      case 'mirror': {
        const bastion = weaponOf(w, p) === 'luckyblades';
        if (bastion) p.sx += MIRROR.spin * dt;
        p.angle = (bastion ? 0 : facing(w)) + p.sx;
        p.x = player.x + Math.cos(p.angle) * p.orbitR;
        p.y = player.y + Math.sin(p.angle) * p.orbitR;
        // Golpea lo que toca el espejo y lo empuja al contacto (una vez por `pass`); después el enemigo puede cruzarlo.
        // Una embestida enemiga se corta siempre al chocar con él y recibe un empujón más fuerte.
        const count = queryNear(p.x, p.y, p.radius);
        for (let i = 0; i < count; i++) {
          const e = near[i];
          const dashing = (e.def.ai === 'charger' || e.def.ai === 'zigzag') && e.state === 2;
          const push = dashing || (e.shoveT ?? 0) <= w.time;
          let kb = 0;
          if (push) {
            e.shoveT = w.time + (bastion ? MIRROR.bastionPass : MIRROR.pass);
            kb = p.knockback * (bastion ? MIRROR.bastionPush : MIRROR.push) * 9 * (dashing ? MIRROR.dashBoost : 1);
            if (dashing) {
              e.state = 0;
              e.t2 = MIRROR.dashStun;
              e.vx = e.vy = 0;
              e.flash = 0.1;
            }
            if (e.def.ai !== 'boss') emit(w, { type: 'puff', x: e.x, y: e.y, color: p.color ?? 0xbfe8ff, count: dashing ? 8 : 4 });
          }
          if (e.contactCd > 0) {
            // `damageEnemy` ya aplica la resistencia al empuje; aquí hay que hacerlo a mano.
            e.kx += Math.cos(p.angle) * kb * (1 - e.def.knockResist);
            e.ky += Math.sin(p.angle) * kb * (1 - e.def.knockResist);
            continue;
          }
          e.contactCd = bastion ? MIRROR.bastionBash : 0.5;
          damageEnemy(w, e, p.damage, p.weapon, Math.cos(p.angle) * kb, Math.sin(p.angle) * kb);
          hitFx(w, p, e.x, e.y);
        }
        // Refleja los disparos enemigos (también los de los jefes); los prismas del Bastión se recargan tras cada reflejo
        // (`ty` lleva la cuenta atrás).
        if (bastion && p.ty > 0) {
          p.ty -= dt;
          break;
        }
        for (const s of w.projectiles) {
          if (s.kind !== 'enemyShot' || s.dead) continue;
          const dx = s.x - p.x;
          const dy = s.y - p.y;
          if (dx * dx + dy * dy < p.radius * p.radius) {
            reflect(w, p, s);
            if (bastion) {
              p.ty = MIRROR.prismRecharge;
              break;
            }
          }
        }
        break;
      }
      case 'breath': {
        p.x = player.x;
        p.y = player.y;
        p.angle = turnToward(p.angle, aimAngle(w, 160) + p.sy, BREATH.turn * dt);
        p.total -= dt;
        if (p.total <= 0) {
          p.total += BREATH.tick;
          breathTick(w, p);
        }
        if (p.life <= 0 && weaponOf(w, p) === 'beast_fire_evo') lavaTongues(w, p);
        break;
      }
      case 'tide':
        tideStep(w, p, dt);
        break;
      case 'cage':
        cageStep(w, p, dt);
        break;
      case 'quartz':
        quartzStep(w, p);
        break;
      case 'roots':
        rootsStep(w, p, dt);
        break;
      case 'eye':
        eyeStep(w, p, dt);
        break;
      case 'twister':
        twisterStep(w, p, dt);
        break;
      case 'enemyShot': {
        // Pluma bumerán: frena en contra de su rumbo inicial hasta pararse y volver por donde vino.
        if (p.back) {
          p.vx -= Math.cos(p.angle) * p.back * dt;
          p.vy -= Math.sin(p.angle) * p.back * dt;
        }
        // Disparo que tuerce: gira su velocidad (y su dibujo) a ritmo constante.
        if (p.curve) {
          const turn = p.curve * dt;
          const [c, s] = [Math.cos(turn), Math.sin(turn)];
          [p.vx, p.vy] = [p.vx * c - p.vy * s, p.vx * s + p.vy * c];
          p.angle += turn;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const dx = player.x - p.x;
        const dy = player.y - p.y;
        const r = p.radius + 5;
        if (dx * dx + dy * dy < r * r) {
          hurtPlayer(w, p.damage);
          p.dead = true;
        }
        break;
      }
    }
    if (p.life <= 0) p.dead = true;
  }
  flush();
}

/** Id del arma que lanzó un proyectil. */
const weaponOf = (w: World, p: Projectile) => w.player.weapons[p.weapon]?.id;

/**
 * Segundos que dura un proyectil enemigo: los de jefe cruzan la pantalla entera y siguen de largo; los blandos (de
 * enemigos normales) se apagan antes para que las andanadas no se acumulen fuera de pantalla.
 */
const ENEMY_SHOT_LIFE = { hard: 10, soft: 3.5 };

/** Disparo de un enemigo hacia un ángulo. `soft`: de enemigo normal (flechas, espinas): dura menos. Solo la Égida Espejo y su evolución (que los devuelven) y los aguijones clavados (que los frenan) pueden pararlos. `color` tiñe su halo y su estela (el del elemento de quien dispara). */
export function enemyShot(w: World, x: number, y: number, angle: number, speed: number, damage: number, sprite = 'x_thorn', soft = false, color?: number): Projectile {
  const p = spawnProjectile(w, 'enemyShot', sprite, -1, x, y);
  p.vx = Math.cos(angle) * speed;
  p.vy = Math.sin(angle) * speed;
  p.angle = angle;
  p.damage = damage;
  p.radius = 3;
  p.life = soft ? ENEMY_SHOT_LIFE.soft : ENEMY_SHOT_LIFE.hard;
  if (soft) p.soft = true;
  if (color !== undefined) p.color = color;
  return p;
}

