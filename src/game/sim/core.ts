import { ENEMY_BY_ID } from '../content/enemies';
import { BOSS_VARIANTS, ELITE_TRAITS, FURY, MODIFIER_BY_ID, TRAITS, type EliteTrait } from '../content/variety';
import { WEAPON_BY_ID } from '../content/weapons';
import { runDamage, runDensity, runGold, runHp } from './difficulty';
import { TIMELINE, type Enemy, type EnemyDef, type Fx, type PickupKind, type World } from './types';

/** Utilidades compartidas por los sistemas de la simulación: azar, consulta espacial, daño y botín. */

/** Generador determinista (mulberry32): la misma semilla produce la misma partida. */
export function rand(w: World): number {
  w.rngState = (w.rngState + 0x6d2b79f5) | 0;
  let t = w.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Azar fijo por semilla que no consume el azar de la partida. */
export const seedRoll = (seed: number, salt: number) => (Math.imul((seed ^ salt) | 0, 2654435761) >>> 0) / 4294967296;

/** Azar propio (mulberry32 a partir de la semilla y una sal): sorteos de la partida que no consumen su azar. */
export function seededRandom(seed: number, salt: number) {
  let state = Math.floor(seedRoll(seed, salt) * 4294967296) | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Modificador de la partida (variedad), si lo hay. */
export const modifierOf = (w: World) => (w.modifier ? MODIFIER_BY_ID.get(w.modifier) : undefined);
/** ¿Está activa la furia de la racha? */
export const FURY_ACTIVE = (w: World) => (w.furyUntil ?? 0) > w.time;

const FX_LIMIT = 300;
/** Los efectos son solo visuales: si nadie los consume (sin pantalla) o hay demasiados, se descartan. */
export function emit(w: World, fx: Fx) {
  if (w.fx.length < FX_LIMIT) w.fx.push(fx);
}

// ── Rejilla espacial ────────────────────────────────────────────────────────────────────────────
// Tabla hash de celdas de 32 px reconstruida en cada paso. Es estado derivado: no forma parte del mundo.
const CELL = 32;
const BUCKETS = 1024;
const buckets: Enemy[][] = Array.from({ length: BUCKETS }, () => []);
const bucketOf = (cx: number, cy: number) => ((cx * 73856093) ^ (cy * 19349663)) & (BUCKETS - 1);
let stamp = 0;

export function rebuildGrid(w: World) {
  for (const b of buckets) b.length = 0;
  for (const e of w.enemies) {
    if (!e.dead) buckets[bucketOf(Math.floor(e.x / CELL), Math.floor(e.y / CELL))].push(e);
  }
}

/** Resultado de la última consulta (se reutiliza: copiar si se necesita conservar). */
export const near: Enemy[] = [];

/** Enemigos vivos cuyo círculo toca el círculo (x, y, r). Devuelve cuántos hay en `near`. */
export function queryNear(x: number, y: number, r: number): number {
  near.length = 0;
  stamp += 1;
  // Margen por el radio del enemigo más grande (jefe).
  const reach = r + 20;
  const x0 = Math.floor((x - reach) / CELL);
  const x1 = Math.floor((x + reach) / CELL);
  const y0 = Math.floor((y - reach) / CELL);
  const y1 = Math.floor((y + reach) / CELL);
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const bucket = buckets[bucketOf(cx, cy)];
      for (let i = 0; i < bucket.length; i++) {
        const e = bucket[i];
        if (e.dead || e.stamp === stamp) continue;
        const dx = e.x - x;
        const dy = e.y - y;
        const rr = r + e.radius;
        if (dx * dx + dy * dy <= rr * rr) {
          e.stamp = stamp;
          near.push(e);
        }
      }
    }
  }
  return near.length;
}

/** Enemigo vivo más cercano a un punto dentro de `range` (recorre todos: se usa pocas veces por segundo). */
export function nearestEnemy(w: World, x: number, y: number, range: number, skip?: number[]): Enemy | null {
  let best: Enemy | null = null;
  let bestD = range * range;
  for (const e of w.enemies) {
    if (e.dead || (skip && skip.includes(e.uid))) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

// ── Dificultad ──────────────────────────────────────────────────────────────────────────────────
// Depende del minuto de partida y del nivel (sim/difficulty.ts), nunca de las mejoras del jugador.
/** Minutos de las tablas (30 de largo); la partida real dura la mitad (`TIMELINE`). */
const minutes = (w: World) => (w.time * TIMELINE) / 60;
/**
 * Escalada dentro de cada partida (se multiplica por la dureza del nivel, así cada nivel empieza más arriba y vuelve
 * a subir durante sus 15 minutos). Ritmo del género (17/11/2026): los primeros minutos son un respiro para montar la
 * build, la presión llega sobre todo por número de enemigos y el personaje, bien mejorado, va por delante de la vida
 * de los enemigos a mitad de partida. Minutos reales, respecto al minuto 0:
 * - Vida: ×1,12 en el minuto 1, ×2,5 en el 7 y ×6 en el 15.
 * - Daño: ×1,1 / ×1,6 / ×2,5 (antes ×6 al final: un par de golpes bastaban para morir).
 * - Veteranos: desde el minuto 4, una parte creciente de las apariciones normales sale reforzada (hasta 1 de cada 8
 *   en el 15), con más vida y daño.
 */
export const RAMP = {
  hp: [0.05, 0.004],
  damage: [0.035, 0.0005],
  /** Veteranos: minuto en que empiezan, fracción en el 30 y refuerzo (vida, daño, tamaño, experiencia). */
  champion: { from: 8, share: 1 / 8, hp: 3, damage: 1.3, radius: 1.2, xp: 3 },
};
const ramp = ([a, b]: number[], m: number) => 1 + a * m + b * m * m;
/** Multiplicador de vida por los minutos de partida (sin el del nivel). */
export const timeHpScale = (w: World) => ramp(RAMP.hp, minutes(w));
export const hpScale = (w: World) => timeHpScale(w) * runHp(w.config);
export const damageScale = (w: World) => ramp(RAMP.damage, minutes(w)) * runDamage(w.config);
/**
 * Escalada extra de los enemigos normales (ni élites ni jefes), encima de `RAMP`: con la partida avanzada deben costar
 * de matar y hacer daño y salir en mucha más cantidad (los élites y jefes ya escalaban bien). Ambas curvas dependen solo del minuto,
 * sin techo: en el modo infinito siguen subiendo minuto a minuto (la cantidad en pantalla la frena `maxEnemies`).
 * - Vida extra: no sube hasta el minuto 5; luego ×1,1 en el 6, ×1,7 en el 9, ×2 en el 10 y ×4,2 en el 15.
 * - Daño extra (muy suave, para que no maten de un golpe): ×1,05 en el minuto 2, ×1,2 en el 9 y ×1,5 en el 15.
 * - Cantidad extra: ×1,5 en el minuto 5, ×2 en el 10, ×2,5 en el 15 y ×4 en el 30.
 */
/** `hpFrom`: minuto de tabla (10 = minuto real 5) desde el que empieza a subir la vida extra de los normales. */
export const NORMAL_RAMP = { hp: [0.04, 0.006], hpFrom: 10, damage: [0.006, 0.0003], density: 0.05 };
export const normalHpScale = (w: World) => ramp(NORMAL_RAMP.hp, Math.max(0, minutes(w) - NORMAL_RAMP.hpFrom));
/** Escalada extra de la vida de élites (los normales y los jefes tienen la suya): ×2 en el minuto 5, ×4,6 en el 10 y ×8 en el 15. */
export const BIG_HP_RAMP = [0.04, 0.007];
export const bigHpScale = (w: World) => ramp(BIG_HP_RAMP, minutes(w));
/** Escalada de la vida de los jefes: el más grande (30 000 de base) llega a ~1,5 M en el minuto 15 con el nivel 32. */
export const BOSS_HP_RAMP = [0.04, 0.0058];
export const bossHpScale = (w: World) => ramp(BOSS_HP_RAMP, minutes(w));
export const normalDamageScale = (w: World) => ramp(NORMAL_RAMP.damage, minutes(w));
export const normalDensity = (w: World) => 1 + minutes(w) * NORMAL_RAMP.density;
/** Los enemigos de la escalada normal: todos menos élites, jefes y la Parca. */
const isNormal = (def: EnemyDef, elite: boolean) => !elite && def.ai !== 'boss' && def.ai !== 'reaper';

/** Probabilidad de que una aparición normal sea un veterano. */
export const championChance = (w: World) =>
  Math.max(0, Math.min(1, (minutes(w) - RAMP.champion.from) / (30 - RAMP.champion.from))) * RAMP.champion.share;
/** Los enemigos aceleran poco a poco: al final ya no basta con huir. */
export const speedScale = (w: World) => 1 + minutes(w) * 0.01;
/** Máximo de enemigos vivos generados por aparición continua e invocaciones. */
/** Tope de enemigos en pantalla (más alto durante las oleadas; 450 como mucho por el rendimiento en móvil). */
export const maxEnemies = (w: World) => Math.min(450, (70 + minutes(w) * 16) * runDensity(w.config) * (inWave(w) ? WAVES.cap : 1));

/**
 * Oleadas: cada minuto tiene un tramo normal, una oleada (más apariciones y un anillo de enemigos alrededor) y un
 * respiro corto. Segundos dentro de cada minuto.
 */
export const WAVES = { from: 34, to: 50, surge: 2, lull: 0.5, cap: 1.25, ring: 10, ringPerMinute: 1 };
export const inWave = (w: World) => {
  const s = w.time % 60;
  return s >= WAVES.from && s < WAVES.to;
};
/** Ritmo de aparición según el momento del minuto. */
export const waveFactor = (w: World) => {
  const s = w.time % 60;
  return s < WAVES.from ? 1 : s < WAVES.to ? WAVES.surge : WAVES.lull;
};

// ── Enemigos ────────────────────────────────────────────────────────────────────────────────────
const SPAWN_RADIUS = 310;

/** Maldición del jugador (las partidas guardadas antes de ella no tienen el campo). */
export const curseOf = (w: World) => w.player.stats.curse ?? 1;

const TRAIT_IDS = Object.keys(ELITE_TRAITS) as EliteTrait[];

export function spawnEnemy(w: World, def: EnemyDef, x: number, y: number, elite = false, champion = false): Enemy {
  const c = champion && !elite ? RAMP.champion : null;
  const mod = modifierOf(w);
  const baseHp = elite ? def.hp * 45 : def.hp;
  // El jefe de ciclo (el que tiene `patterns`) solo escala con el nivel: su vida no depende del minuto.
  const timed = def.patterns ? runHp(w.config) : hpScale(w) * (isNormal(def, elite) ? normalHpScale(w) : def.ai === 'reaper' ? 1 : def.ai === 'boss' ? bossHpScale(w) : bigHpScale(w));
  const hp = baseHp * timed * curseOf(w) * (c?.hp ?? 1) * (mod?.enemyHp ?? 1);
  const e: Enemy = {
    uid: w.nextUid++,
    def,
    x,
    y,
    hp,
    maxHp: hp,
    damage: def.damage * damageScale(w) * (isNormal(def, elite) ? normalDamageScale(w) : 1) * (elite ? 1.5 : 1) * (c?.damage ?? 1) * (mod?.enemyDamage ?? 1),
    speed: def.speed * speedScale(w) * (1 + (curseOf(w) - 1) / 2) * (mod?.enemySpeed ?? 1),
    radius: def.radius * (elite ? 1.5 : c?.radius ?? 1) * (def.ai === 'boss' ? 1 : (mod?.enemySize ?? 1)),
    elite,
    ...(c ? { champion: true } : {}),
    kx: 0,
    ky: 0,
    flash: 0,
    t1: 1 + rand(w) * 2,
    t2: 5,
    state: 0,
    vx: 0,
    vy: 0,
    contactCd: 0,
    stamp: 0,
    dead: false,
  };
  // Variedad: cada élite sale con un rasgo al azar (content/variety.ts).
  if (elite && w.config.variety) {
    e.trait = TRAIT_IDS[Math.floor(rand(w) * TRAIT_IDS.length)];
    e.traitT = 1;
  }
  w.enemies.push(e);
  return e;
}

/** Punto justo fuera de la pantalla, alrededor del jugador. */
export function ringPoint(w: World, angle = rand(w) * Math.PI * 2, radius = SPAWN_RADIUS + rand(w) * 40) {
  return { x: w.player.x + Math.cos(angle) * radius, y: w.player.y + Math.sin(angle) * radius };
}

/** Distancia (en cada eje) a partir de la cual algo queda siempre fuera de la pantalla del jugador. */
const OFF_SCREEN = 300;

/**
 * Teletransporte de élites y jefes: solo si ya han salido de la pantalla (nunca a la vista del jugador). Entonces
 * reaparecen justo fuera de ella, alrededor del jugador. Devuelve si se movió.
 */
export function relocateOffScreen(w: World, e: Enemy): boolean {
  if (Math.max(Math.abs(e.x - w.player.x), Math.abs(e.y - w.player.y)) <= OFF_SCREEN) return false;
  const at = ringPoint(w);
  e.x = at.x;
  e.y = at.y;
  return true;
}

const MAX_PICKUPS = 500;
export const HEART_HEAL_FRACTION = 0.2;

export function dropPickup(w: World, kind: PickupKind, x: number, y: number, value: number) {
  if (kind === 'xp' && w.pickups.length >= MAX_PICKUPS) {
    // Demasiadas gemas en el suelo: la experiencia se suma a una existente en vez de crear otra.
    const start = Math.floor(rand(w) * w.pickups.length);
    for (let i = 0; i < w.pickups.length; i++) {
      const p = w.pickups[(start + i) % w.pickups.length];
      if (p.kind === 'xp' && !p.dead) {
        p.value += value;
        return;
      }
    }
  }
  w.pickups.push({ kind, x, y, value, pulled: false, dead: false });
}

export function killEnemy(w: World, e: Enemy) {
  e.dead = true;
  w.kills += 1;
  if (e.burn && e.burn > 0) HOOKS.burnt?.(w, e);
  const luck = w.player.stats.luck;
  const boss = e.def.ai === 'boss';
  // En niveles con más densidad salen más enemigos: cada uno da menos experiencia para que el ritmo de subida sea parecido.
  dropPickup(w, 'xp', e.x, e.y, (e.def.xp * (e.elite ? 10 : e.champion ? RAMP.champion.xp : 1)) / runDensity(w.config));
  if (boss) {
    w.bossAlive = w.enemies.some((o) => !o.dead && o.def.ai === 'boss');
    if (e.def.patterns) w.cycleBoss = 2;
    dropPickup(w, 'chest', e.x + 10, e.y, e.def.patterns ? 3 : 2); // valor 2 = cofre de jefe; 3 = el del jefe de nivel
    // Enfurecido: un segundo cofre de jefe y más oro.
    const enraged = e.variant === 'enraged';
    if (enraged) dropPickup(w, 'chest', e.x, e.y + 12, 2);
    dropPickup(w, 'coin', e.x - 10, e.y, (e.def.patterns ? 300 : 60) * runGold(w.config) * (enraged ? BOSS_VARIANTS.enraged.gold : 1));
    emit(w, { type: 'shake', power: 6 });
  } else if (e.elite) {
    dropPickup(w, 'chest', e.x, e.y + 6, 1);
  } else {
    const roll = rand(w);
    if (roll < 0.05 * luck) dropPickup(w, 'coin', e.x + 4, e.y, (1 + Math.floor(minutes(w) / 8)) * TIMELINE * runGold(w.config));
    else if (roll > 0.996) dropPickup(w, 'heart', e.x, e.y, HEART_HEAL_FRACTION);
    else if (roll > 0.9945) dropPickup(w, 'magnet', e.x, e.y, 1);
  }
  // Élite divisible: se parte en veteranos.
  if (e.trait === 'splitter') {
    for (let i = 0; i < TRAITS.splits; i++) {
      const a = (i / TRAITS.splits) * Math.PI * 2;
      spawnEnemy(w, e.def, e.x + Math.cos(a) * 10, e.y + Math.sin(a) * 10, false, true);
    }
  }
  gainStreak(w);
  // Corazón volátil: a veces estalla (sin cadena: lo que abate un estallido no vuelve a estallar).
  const volatile = detonating ? 0 : (w.player.stats.volatile ?? 0);
  if (volatile > 0 && rand(w) < volatile) {
    const power = VOLATILE.damage + Math.min(VOLATILE.cap, e.maxHp * VOLATILE.share);
    (w.volatile ??= []).push({ x: e.x, y: e.y, power, big: boss || e.elite });
  }
  if (e.def.splitsInto && !e.elite) {
    const child = ENEMY_BY_ID.get(e.def.splitsInto);
    if (child) {
      spawnEnemy(w, child, e.x - 6, e.y + 2);
      spawnEnemy(w, child, e.x + 6, e.y - 2);
    }
  }
  emit(w, { type: 'death', x: e.x, y: e.y, size: boss ? 2 : e.elite || e.champion ? 1 : 0 });
  if (boss) {
    emit(w, { type: 'flash', color: e.def.color ?? 0xffffff, power: 0.7 });
    emit(w, { type: 'hitstop', seconds: 0.5 });
  } else if (e.elite) emit(w, { type: 'hitstop', seconds: 0.08 });
}

/**
 * Corazón volátil (pasiva de id histórico «clover», estadística `volatile`): radio, daño fijo más una parte de la vida
 * máxima del enemigo abatido (con tope) y radio extra si era un élite o un jefe.
 */
export const VOLATILE = { radius: 30, damage: 10, share: 0.4, cap: 80, big: 1.6 };
let detonating = false;

/** Estallidos pendientes del Corazón volátil (se resuelven aquí, fuera de los recorridos de `near`). */
export function detonateVolatile(w: World) {
  const list = w.volatile;
  if (!list?.length) return;
  w.volatile = [];
  detonating = true;
  for (const b of list) {
    const radius = VOLATILE.radius * w.player.stats.area * (b.big ? VOLATILE.big : 1);
    emit(w, { type: 'ring', x: b.x, y: b.y, radius, color: 0xff9a3a });
    emit(w, { type: 'puff', x: b.x, y: b.y, color: 0xff6a2a, count: 6 });
    const count = queryNear(b.x, b.y, radius);
    const targets = near.slice(0, count);
    for (const e of targets) {
      const dx = e.x - b.x;
      const dy = e.y - b.y;
      const d = Math.hypot(dx, dy) || 1;
      damageEnemy(w, e, b.power, -1, (dx / d) * 30, (dy / d) * 30, true);
    }
  }
  detonating = false;
}

/**
 * Efectos propios de algunas armas al golpear (curar, ralentizar, estallar con los críticos…), por id del arma: los
 * registra sim/weapons.ts. No pueden consultar la rejilla (quien los llama puede estar recorriendo `near`).
 */
export const ON_HIT: Record<string, (w: World, e: Enemy, dmg: number, weapon: number, crit: boolean) => void> = {};

/** Ganchos que registra sim/weapons.ts: al recibir un golpe (contraataques) y críticos especiales por arma. */
export const HOOKS: {
  hurt?: (w: World, amount: number) => void;
  /** Un arma (índice en `player.weapons`) abate a un enemigo. */
  kill?: (w: World, weapon: number) => void;
  /** Muere un enemigo en llamas (Anillo Infernal). */
  burnt?: (w: World, e: Enemy) => void;
  /** Se rompe una carga del escudo del arma de ese índice (Laurel, Sudario). */
  shieldBreak?: (w: World, weapon: number) => void;
  /** Probabilidad de crítico extra del arma en su estado actual. */
  crit?: (w: World, weapon: number) => number;
} = {};

/** Cura de las armas (Látigo de Sangre, Engullealmas…): con tope por segundo, como el robo de vida. */
export function healPlayer(w: World, amount: number) {
  const p = w.player;
  const healed = Math.min(amount, p.healPool ?? 0);
  p.healPool = (p.healPool ?? 0) - healed;
  heal(w, healed);
}

/** ¿Lleva la partida esa arcana o darkana? */
export const hasArcana = (w: World, id: string) => w.config.arcana?.includes(id) ?? false;

/** Radio y umbral de la onda de la Sarabanda de la curación. */
const SARABANDE = { radius: 90, threshold: 4 };

/**
 * Toda la curación pasa por aquí. Con la Sarabanda de la curación se duplica y la vida recuperada se devuelve como
 * daño a los enemigos cercanos (acumulada, para que la regeneración continua no haga daño a cada fotograma).
 */
export function heal(w: World, amount: number) {
  const p = w.player;
  if (amount <= 0) return;
  const sarabande = hasArcana(w, 'sarabande');
  const before = p.hp;
  p.hp = Math.min(p.stats.maxHp, p.hp + (sarabande ? amount * 2 : amount));
  if (!sarabande) return;
  p.healBlast = (p.healBlast ?? 0) + (p.hp - before);
  if (p.healBlast < SARABANDE.threshold) return;
  const damage = p.healBlast;
  p.healBlast = 0;
  const count = queryNear(p.x, p.y, SARABANDE.radius * p.stats.area);
  const targets = near.slice(0, count);
  for (const e of targets) damageEnemy(w, e, damage / p.stats.might, -1, 0, 0, true);
  emit(w, { type: 'ring', x: p.x, y: p.y, radius: SARABANDE.radius * p.stats.area, color: 0xff7a9a });
}

/** Ajuste general de dificultad (02/12/2026): el daño de las armas sube un 4 %, y hasta un 12 % al empezar (baja hasta el minuto 10). */
export const WEAPON_BOOST = { base: 0.04, early: 0.08, until: 600 };
export const weaponBoost = (w: World) => 1 + WEAPON_BOOST.base + WEAPON_BOOST.early * Math.max(0, 1 - w.time / WEAPON_BOOST.until);

/** Sudario Carmesí: cada carga activa da `SHROUD.might` más de daño. */
const shroudMight = (w: World) => ((w.player.shield ?? 0) > 0 && w.player.weapons.some((x) => x.id === 'thornmail') ? 1 + SHROUD.might * (w.player.shield ?? 0) : 1);

/**
 * Daño de un arma a un enemigo: aplica poder y críticos, retroceso y, si muere, el botín.
 * (kx, ky) es la dirección del retroceso multiplicada por su fuerza. `secondary`: daño derivado (explosiones de un
 * crítico, represalias) que no vuelve a disparar los efectos al golpear.
 */
export function damageEnemy(w: World, e: Enemy, base: number, weapon: number, kx: number, ky: number, secondary = false) {
  // La Muerte no recibe daño.
  if (e.dead || e.def.ai === 'reaper') return;
  const stats = w.player.stats;
  const ws = w.player.weapons[weapon];
  const extra = ws && !secondary ? (WEAPON_BY_ID.get(ws.id)?.crit ?? 0) + (HOOKS.crit?.(w, weapon) ?? 0) : 0;
  const crit = rand(w) < stats.critChance * stats.luck + extra;
  const mult = crit ? stats.critMult : 1;
  // Élite acorazado: lo que le golpea de frente (empujándolo lejos del jugador) apenas le hace daño.
  const p = w.player;
  const front = e.trait === 'armored' && kx * (p.x - e.x) + ky * (p.y - e.y) < 0;
  const dmg = Math.max(1, Math.round(base * (weapon < 0 ? 1 : weaponBoost(w)) * stats.might * shroudMight(w) * mult * (FURY_ACTIVE(w) ? FURY.might : 1) * (front ? TRAITS.armored : 1)));
  e.hp -= dmg;
  if (e.echo !== undefined) e.echo += dmg; // Reloj de Escarcha: lo recibido en el tiempo detenido vuelve como eco
  e.flash = 0.1;
  if (stats.leech > 0) {
    const leeched = Math.min(dmg * stats.leech, w.player.leechPool ?? 0);
    w.player.leechPool = (w.player.leechPool ?? 0) - leeched;
    heal(w, leeched);
  }
  const resist = 1 - e.def.knockResist;
  e.kx += kx * resist;
  e.ky += ky * resist;
  if (ws) ws.dealt += dmg;
  const boss = e.def.ai === 'boss' ? (e.def.patterns ? 'cycle' : 'stage') : undefined;
  emit(w, { type: 'number', x: e.x, y: boss ? e.y : e.y - e.radius, value: dmg, crit, player: false, ...(boss ? { boss } : {}) });
  if (ws && !secondary) ON_HIT[ws.id]?.(w, e, dmg, weapon, crit);
  if (e.hp <= 0 && !e.dead) {
    killEnemy(w, e);
    if (ws) HOOKS.kill?.(w, weapon);
  }
}

/**
 * Estallido del Oráculo al romperse una carga del Laurel: daño (× daño del personaje y +`perLevel` por nivel del Laurel),
 * radio (× área) y empuje. Sin él, el Oráculo no tendría con qué abatir enemigos.
 */
export const SHIELD_BURST = { damage: 60, perLevel: 0.15, radius: 60, knockback: 90 };

/** Sudario Carmesí: tope de daño por golpe y represalia (daño recibido, con tope, +10 % por nivel de Coraza). */
const SHROUD = { cap: 8, retaliationCap: 150, armorBonus: 0.1, might: 0.08 };

/**
 * Golpe al jugador. El Laurel (y el Sudario) gastan una carga en vez de recibir el daño; el Sudario además limita el
 * daño y, con cada carga gastada, estalla devolviéndolo.
 */
export function hurtPlayer(w: World, amount: number) {
  const p = w.player;
  if (p.hurtTimer > 0 || w.phase !== 'playing' || FURY_ACTIVE(w)) return; // la furia vuelve inmune
  HOOKS.hurt?.(w, amount);
  const shroud = p.weapons.findIndex((x) => x.id === 'thornmail');
  const laurel = shroud >= 0 ? shroud : p.weapons.findIndex((x) => x.id === 'laurel');
  if (laurel >= 0 && (p.shield ?? 0) >= 1) {
    const ws = p.weapons[laurel];
    p.shield = (p.shield ?? 1) - 1;
    p.hurtTimer = 0.5 + ws.stats.duration * p.stats.duration;
    emit(w, { type: 'ring', x: p.x, y: p.y, radius: 16, color: shroud >= 0 ? 0xff5a6a : 0x9fe8a0 });
    HOOKS.shieldBreak?.(w, laurel);
    if (shroud >= 0) {
      const armor = p.passives.find((x) => x.id === 'scales')?.level ?? 0;
      const dmg = Math.min(SHROUD.retaliationCap, amount) * (1 + SHROUD.armorBonus * armor) * (p.stats.curse ?? 1);
      const radius = ws.stats.area * p.stats.area;
      for (let k = 0; k < 1 + p.stats.amount; k++) {
        const cx = p.x + (k === 0 ? 0 : (rand(w) - 0.5) * radius);
        const cy = p.y - 8 + (k === 0 ? 0 : (rand(w) - 0.5) * radius);
        const count = queryNear(cx, cy, radius);
        const targets = near.slice(0, count);
        for (const e of targets) {
          const d = Math.hypot(e.x - cx, e.y - cy) || 1;
          damageEnemy(w, e, dmg, laurel, ((e.x - cx) / d) * ws.stats.knockback, ((e.y - cy) / d) * ws.stats.knockback, true);
        }
        emit(w, { type: 'ring', x: cx, y: cy, radius, color: 0xff5a6a });
        emit(w, { type: 'ring', x: cx, y: cy, radius: radius * 0.55, color: 0xffd0d6 });
      }
      emit(w, { type: 'shake', power: 3 });
    } else if (w.config.shieldBurst) {
      const radius = SHIELD_BURST.radius * p.stats.area;
      const dmg = SHIELD_BURST.damage * p.stats.might * (1 + SHIELD_BURST.perLevel * (ws.level - 1));
      const count = queryNear(p.x, p.y, radius);
      const targets = near.slice(0, count);
      for (const e of targets) {
        const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
        damageEnemy(w, e, dmg, laurel, ((e.x - p.x) / d) * SHIELD_BURST.knockback, ((e.y - p.y) / d) * SHIELD_BURST.knockback);
      }
      emit(w, { type: 'ring', x: p.x, y: p.y, radius, color: 0xfff2b0 });
      emit(w, { type: 'ring', x: p.x, y: p.y, radius: radius * 0.6, color: 0x9fe8a0 });
      emit(w, { type: 'puff', x: p.x, y: p.y, color: 0xfff2b0, count: 10 });
      emit(w, { type: 'shake', power: 2 });
    }
    return;
  }
  let dmg = Math.max(1, Math.round(amount - p.stats.armor));
  if (shroud >= 0) dmg = Math.min(dmg, SHROUD.cap);
  p.hp -= dmg;
  w.streak = 0; // un golpe reinicia la racha
  w.furyBase = 0;
  p.hurtTimer = 0.5;
  emit(w, { type: 'number', x: p.x, y: p.y - 10, value: dmg, crit: false, player: true });
  emit(w, { type: 'shake', power: 3 });
}

/**
 * Racha: bajas seguidas sin recibir daño (el contador sigue subiendo sin tope). Con la variedad, al llegar a las bajas
 * que piden la furia (`furyKills`) se activa unos segundos (más daño y velocidad, e inmunidad al daño).
 */
/** Bajas seguidas que piden la furia, por tramos de minuto real (`FURY.steps`). */
export const furyKills = (w: World) => {
  const minute = Math.floor(w.time / 60);
  return FURY.steps.reduce((kills, step) => (minute >= step.from ? step.kills : kills), FURY.kills);
};

function gainStreak(w: World) {
  w.streak = (w.streak ?? 0) + 1;
  if (!w.config.variety) return;
  if (FURY_ACTIVE(w)) {
    w.furyBase = w.streak; // durante la furia las bajas no cuentan para la siguiente
    return;
  }
  if (w.streak - (w.furyBase ?? 0) < furyKills(w)) return;
  w.furyBase = w.streak;
  w.furyUntil = w.time + FURY.duration * (w.player.stats.furyTime ?? 1);
  w.notice = { text: '¡Furia!', until: w.time + 2 };
  emit(w, { type: 'surge', x: w.player.x, y: w.player.y, color: 0xff7a2e, power: 2 });
}
