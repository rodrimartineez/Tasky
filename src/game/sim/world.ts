import { CYCLE_BOSS_WINDOW } from '../content/bosses';
import { ENEMY_BY_ID } from '../content/enemies';
import { EGG_HATCH, fillCycleBosses, hatchPhoenix, reaperStrike, spawnCycleBoss, spawnReaper, updateBoss, updateHazards } from './bosses';
import { championChance, curseOf, detonateVolatile, emit, FURY_ACTIVE, heal, hurtPlayer, maxEnemies, near, normalDensity, queryNear, rand, rebuildGrid, ringPoint, seededRandom, seedRoll, spawnEnemy, WAVES, waveFactor } from './core';
import { runDensity } from './difficulty';
import { RUN_SECONDS, TIMELINE, type Enemy, type Hazard, type HazardLook, type Phase, type RunConfig, type RunResult, type World } from './types';
import { PASSIVE_BY_ID } from '../content/passives';
import { applyChoice, applyForm, formChoices, newWeapon, openChest, recomputeStats, rollChoices, startPicks, syncBeast } from './upgrades';
import { enemyShot, updateProjectiles, updateWeapons } from './weapons';
import { FURY } from '../content/variety';
import { initVariety, rollBossVariant, rollModifier, updateVariety, varietyDensity, withModifier } from './variety';

/** Una de cada cinco partidas ofrece la mejora de eliminar, una sola vez, entre los niveles 8 y 37. */
export const PURGE = { chance: 0.2, from: 8, span: 30 };
const purgeLevel = (seed: number) =>
  seedRoll(seed, 0x5bd1e995) < PURGE.chance ? PURGE.from + Math.floor(seedRoll(seed, 0x27d4eb2f) * PURGE.span) : undefined;

/**
 * Jefes del escenario: entre `count[0]` y `count[1]` por partida, en segundos reales al azar entre `from` y `to`. Antes
 * del minuto `early` no pueden coincidir dos (los de ese tramo van separados al menos `earlyGap` s); pasado ese minuto sí
 * pueden salir varios a la vez. No hay un reparto fijo antes/después: lo decide la semilla.
 */
export const MAP_BOSSES = {
  count: [4, 7],
  maxAlive: 2,
  from: 2 * 60,
  to: 14 * 60,
  early: 10 * 60,
  earlyGap: 60,
};

/** Momentos (segundos reales, ordenados) en que aparecen los jefes del escenario. */
export function bossSchedule(seed: number): number[] {
  const roll = seededRandom(seed, 0x68e31da4);
  const { early, earlyGap, from, to } = MAP_BOSSES;
  const [min, max] = MAP_BOSSES.count;
  const count = min + Math.floor(roll() * (max - min + 1));
  const times: number[] = [];
  for (let k = 0; k < count; k++) {
    let t = from + roll() * (to - from);
    // Antes del minuto 10 se busca un hueco libre; si no lo hay, el jefe pasa al tramo libre.
    for (let tries = 0; t < early && times.some((o) => o < early && Math.abs(o - t) < earlyGap); tries++) {
      t = tries < 20 ? from + roll() * (to - from) : early + roll() * (to - early);
    }
    times.push(t);
  }
  return times.sort((a, b) => a - b);
}

/** Segundo (real) en que aparece el jefe de nivel: al azar entre los minutos 9 y 12. */
export const cycleBossTime = (seed: number) =>
  CYCLE_BOSS_WINDOW.from + seededRandom(seed, 0x3c6ef372)() * (CYCLE_BOSS_WINDOW.to - CYCLE_BOSS_WINDOW.from);

/** Estado inicial de una partida. Con `variety`, el modificador sorteado ya cambia las estadísticas iniciales. */
export function createWorld(base: RunConfig): World {
  const modifier = base.variety ? rollModifier(base.seed) : undefined;
  const config = modifier ? withModifier(base, modifier) : base;
  const w: World = {
    purgeAt: purgeLevel(config.seed),
    config,
    rngState: config.seed | 0,
    phase: 'playing',
    time: 0,
    player: {
      x: 0,
      y: 0,
      hp: config.stats.maxHp,
      dirX: 1,
      dirY: 0,
      moving: false,
      hurtTimer: 0,
      level: 1,
      xp: 0,
      xpNext: xpForLevel(1),
      stats: { ...config.stats },
      weapons: [config.beast ? { ...newWeapon(config.startingWeapon), beast: true } : newWeapon(config.startingWeapon)],
      passives: [],
      rerolls: config.stats.rerolls ?? 0,
    },
    enemies: [],
    projectiles: [],
    pickups: [],
    fx: [],
    nextUid: 1,
    kills: 0,
    pendingLevels: 0,
    choices: [],
    chestRewards: [],
    spawnAcc: config.stage.spawns.map(() => 0),
    nextEvent: 0,
    bossTimes: bossSchedule(config.seed),
    bossesSpawned: 0,
    cycleBossAt: config.cycleBoss ? cycleBossTime(config.seed) : undefined,
    bossAlive: false,
  };
  if (modifier) initVariety(w, modifier);
  syncBeast(w);
  return w;
}

/**
 * Escala de la experiencia por nivel: ajustada para llegar a ~nivel 60 al final. Desde que
 * la partida dura 15 minutos se necesita la mitad (1,05 / `TIMELINE`) para mantener el ritmo de mejoras.
 */
export const XP_SCALE = 1.05 / TIMELINE;

/**
 * Cuanto más alto el nivel, más cuesta el siguiente: ×(1 + (nivel − 1) / XP_SLOWDOWN) (×1,9 en el nivel 60). Así no se
 * sube tan deprisa a mitad de partida y se llega a unos 70 al acabar los 15 minutos (antes pasaba de 80).
 */
export const XP_SLOWDOWN = 55;

/** Experiencia necesaria para pasar del nivel `level` al siguiente. */
export const xpForLevel = (level: number) =>
  Math.round((5 + (level - 1) * 5 + Math.floor(Math.pow(level - 1, 1.9) * 0.6)) * XP_SCALE * (1 + (level - 1) / XP_SLOWDOWN));

// ── Aparición de enemigos ───────────────────────────────────────────────────────────────────────

/** Fin de la última fase de aparición de los escenarios: si la partida pasa del final (jefe de nivel vivo), se repite desde aquí. */
const LOOP_FROM = 20;

/** Ritmo base de aparición sobre el de las tablas de cada escenario (partidas más frenéticas). */
export const SPAWN_RATE = 1.5;

function updateSpawns(w: World, dt: number) {
  const { stage } = w.config;
  // Minuto de las tablas (30 de largo). Pasado el final se repiten sus últimos 10 minutos de apariciones
  // (la dureza sigue subiendo).
  const real = (w.time * TIMELINE) / 60;
  const minute = real < 30 ? real : LOOP_FROM + ((real - LOOP_FROM) % 10);
  const cap = maxEnemies(w);
  const density = runDensity(w.config) * SPAWN_RATE * waveFactor(w) * normalDensity(w) * curseOf(w) * varietyDensity(w);
  // Comienzo de cada oleada: anillo del último enemigo en aparecer del escenario.
  const wave = Math.floor((w.time - WAVES.from) / 60);
  if (wave >= (w.waves ?? 0) && w.time >= WAVES.from) {
    w.waves = wave + 1;
    const rule = stage.spawns.filter((r) => minute >= r.from && minute < r.to).pop();
    const def = rule && ENEMY_BY_ID.get(rule.enemy);
    const count = Math.round((WAVES.ring + minute * WAVES.ringPerMinute) * runDensity(w.config));
    for (let i = 0; i < count && def && w.enemies.length < cap; i++) {
      const at = ringPoint(w, (i / count) * Math.PI * 2, 300);
      spawnEnemy(w, def, at.x, at.y);
    }
    emit(w, { type: 'shake', power: 2 });
  }
  for (let i = 0; i < stage.spawns.length; i++) {
    const rule = stage.spawns[i];
    if (minute < rule.from || minute >= rule.to) continue;
    const t = (minute - rule.from) / (rule.to - rule.from);
    w.spawnAcc[i] += (rule.rateStart + (rule.rateEnd - rule.rateStart) * t) * density * dt;
    const def = ENEMY_BY_ID.get(rule.enemy);
    while (w.spawnAcc[i] >= 1) {
      w.spawnAcc[i] -= 1;
      if (!def || w.enemies.length >= cap) continue; // con el mapa lleno la aparición se pierde
      const at = ringPoint(w);
      const chance = championChance(w);
      spawnEnemy(w, def, at.x, at.y, false, chance > 0 && rand(w) < chance);
    }
  }

  if (w.config.cycleBoss && !w.cycleBoss && w.time >= (w.cycleBossAt ?? CYCLE_BOSS_WINDOW.from)) spawnCycleBoss(w);
  fillCycleBosses(w);

  // Jefes del escenario en sus momentos sorteados; llegan por un punto al azar alrededor del jugador.
  const bossDef = ENEMY_BY_ID.get(stage.boss);
  const bossTimes = w.bossTimes ?? [];
  // Nunca más de `MAP_BOSSES.maxAlive` a la vez: si ya hay tantos vivos, el siguiente espera a que caiga uno.
  let alive = bossDef ? w.enemies.filter((e) => !e.dead && e.def === bossDef).length : 0;
  while (bossDef && alive < MAP_BOSSES.maxAlive && (w.bossesSpawned ?? 0) < bossTimes.length && bossTimes[w.bossesSpawned ?? 0] <= w.time) {
    alive += 1;
    w.bossesSpawned = (w.bossesSpawned ?? 0) + 1;
    const at = ringPoint(w);
    const boss = spawnEnemy(w, bossDef, at.x, at.y);
    if (w.config.variety) rollBossVariant(w, boss);
    w.bossAlive = true;
  }
  while (w.nextEvent < stage.events.length && stage.events[w.nextEvent].at <= w.time * TIMELINE) {
    const event = stage.events[w.nextEvent++];
    const def = ENEMY_BY_ID.get(event.enemy);
    if (!def) continue;
    for (let i = 0; i < event.count; i++) {
      // Los anillos rodean al jugador a intervalos iguales; élites y jefes llegan por un punto al azar.
      const at = event.kind === 'ring' ? ringPoint(w, (i / event.count) * Math.PI * 2, 300) : ringPoint(w);
      spawnEnemy(w, def, at.x, at.y, event.kind === 'elite');
    }
  }
}

// ── Enemigos ────────────────────────────────────────────────────────────────────────────────────

/**
 * Arqueros (ai `volley`): segundos que tensan el arco (puntería fija, con aviso), recarga entre andanadas, separación
 * mínima entre andanadas de arqueros distintos y tope de disparos blandos en el aire para empezar una nueva.
 */
export const VOLLEY = { draw: 0.6, reload: 5, gap: 0.3, cap: 40 };

function softShots(w: World): number {
  let n = 0;
  for (const p of w.projectiles) if (p.soft && !p.dead) n++;
  return n;
}

const PLAYER_RADIUS = 5;
/** Un enemigo que queda muy lejos (el jugador huyó) reaparece al otro lado en vez de perderse. */
const RECYCLE_DISTANCE = 480;

/** Élite aliado (poseído por un ánima): alcance para buscar enemigos y velocidad relativa a la suya. */
const ALLY_RANGE = 240;
const ALLY_SPEED = 1.2;

/**
 * Ataques propios de los enemigos de los mundos: segundos de aviso antes de cada golpe (siempre se ve venir con un
 * círculo, una corona o una línea) y tope de zonas en el mapa para los enemigos (las de los jefes nunca se pierden: con
 * cientos de enemigos, un ataque que no cabe simplemente no sale).
 */
export const FOE_AI = {
  /** Chispa de ceniza: se hincha y estalla. */
  fuse: 0.6,
  /** Escupebrasas: la bola cae este tiempo después de lanzarla. */
  lob: 1,
  /** Sabueso: se agazapa y vuela hasta el punto marcado. */
  crouch: 0.5,
  air: 0.45,
  /** Tortuga: fracción de su vida que tiene que perder para meterse en el caparazón, y segundos girando. */
  shellAt: 0.25,
  shellTime: 3,
  /** Tope de zonas de peligro para las de los enemigos. */
  hazards: 120,
};

function foeHazard(w: World, h: Hazard) {
  if ((w.hazards?.length ?? 0) < FOE_AI.hazards) (w.hazards ??= []).push(h);
}

/** Zona avisada (con la forma `look` y el color del elemento) que estalla `delay` segundos después. */
const foeBlast = (w: World, x: number, y: number, radius: number, delay: number, damage: number, color: number, look?: HazardLook) =>
  foeHazard(w, { x, y, radius, at: w.time + delay, damage, color, look });

/** Velocidad de trabajo de los que guardan la distancia (se reutiliza: sin crear arrays en cada paso). */
const keep: [number, number] = [0, 0];
/** Se aleja si el jugador está a menos de `inner` y lo rodea hasta `outer`; más lejos, se acerca. */
function keepAway(e: Enemy, nx: number, ny: number, dist: number, inner: number, outer: number): [number, number] {
  if (dist < inner) [keep[0], keep[1]] = [-nx * e.speed * 0.8, -ny * e.speed * 0.8];
  else if (dist < outer) [keep[0], keep[1]] = [-ny * e.speed * 0.6, nx * e.speed * 0.6];
  else [keep[0], keep[1]] = [nx * e.speed, ny * e.speed];
  return keep;
}

/** Ángulo `a` girado hacia `b` como mucho `max` radianes. */
function turnTowards(a: number, b: number, max: number) {
  const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + Math.max(-max, Math.min(max, diff));
}

function updateEnemy(w: World, e: Enemy, dt: number) {
  const { player } = w;
  e.flash -= dt;
  e.contactCd -= dt;
  if (e.chill) e.chill = Math.max(0, e.chill - dt);
  if ((e.freeze ?? 0) > 0 || (e.root ?? 0) > 0) {
    // Congelado o atrapado en raíces: ni se mueve ni hace daño; solo le afecta el retroceso.
    if (e.freeze) e.freeze -= dt;
    if (e.root) e.root -= dt;
    e.x += e.kx * dt;
    e.y += e.ky * dt;
    const decay = Math.exp(-9 * dt);
    e.kx *= decay;
    e.ky *= decay;
    return;
  }
  if (e.ally) {
    // Élite poseído: va a por el enemigo hostil más cercano y no hace daño al jugador (lo hace el ánima, sim/weapons.ts).
    let foe: Enemy | null = null;
    let best = ALLY_RANGE * ALLY_RANGE;
    for (const o of w.enemies) {
      if (o === e || o.dead || o.ally) continue;
      const d2 = (o.x - e.x) ** 2 + (o.y - e.y) ** 2;
      if (d2 < best) {
        best = d2;
        foe = o;
      }
    }
    if (foe) {
      const d = Math.hypot(foe.x - e.x, foe.y - e.y) || 1;
      e.x += ((foe.x - e.x) / d) * e.speed * ALLY_SPEED * dt + e.kx * dt;
      e.y += ((foe.y - e.y) / d) * e.speed * ALLY_SPEED * dt + e.ky * dt;
    }
    const decay = Math.exp(-9 * dt);
    e.kx *= decay;
    e.ky *= decay;
    return;
  }

  let dx = player.x - e.x;
  let dy = player.y - e.y;
  let dist = Math.hypot(dx, dy) || 1;

  if (dist > RECYCLE_DISTANCE) {
    const at = ringPoint(w);
    e.x = at.x;
    e.y = at.y;
    dx = player.x - e.x;
    dy = player.y - e.y;
    dist = Math.hypot(dx, dy) || 1;
  }
  const nx = dx / dist;
  const ny = dy / dist;
  let vx = nx * e.speed;
  let vy = ny * e.speed;
  /** Hace daño al tocar (no mientras está bajo tierra, en el aire o de paso en un picado). */
  let touch = true;
  const toPlayer = Math.atan2(dy, dx);

  switch (e.def.ai) {
    case 'waver':
    case 'splitter': {
      // Gotita (`splitter`): igual, y al morir se parte en dos (`splitsInto`, sim/core.ts).
      // Avanza serpenteando: difícil de alinear con armas rectas.
      const sway = Math.sin(w.time * 3 + e.uid) * 0.7;
      vx += -ny * e.speed * sway;
      vy += nx * e.speed * sway;
      break;
    }
    case 'charger':
      // 0 = se acerca · 1 = se detiene y avisa · 2 = embiste en línea recta.
      e.t2 -= dt;
      if (e.state === 0) {
        if (dist < 110 && e.t2 <= 0) {
          e.state = 1;
          e.t1 = 0.55;
        }
      } else if (e.state === 1) {
        vx = vy = 0;
        e.flash = 0.05;
        e.t1 -= dt;
        if (e.t1 <= 0) {
          e.state = 2;
          e.t1 = 0.5;
          e.vx = nx * e.speed * 4.5;
          e.vy = ny * e.speed * 4.5;
        }
      } else {
        vx = e.vx;
        vy = e.vy;
        e.t1 -= dt;
        if (e.t1 <= 0) {
          e.state = 0;
          e.t2 = 2;
        }
      }
      break;
    case 'shooter':
      // Mantiene la distancia y dispara espinas.
      if (dist < 90) {
        vx = -vx * 0.8;
        vy = -vy * 0.8;
      } else if (dist < 130) {
        vx = -ny * e.speed * 0.6;
        vy = nx * e.speed * 0.6;
      }
      e.t1 -= dt;
      if (e.t1 <= 0 && dist < 220) {
        e.t1 = 4;
        enemyShot(w, e.x, e.y, Math.atan2(dy, dx), 60, e.damage, 'x_thorn', true);
      }
      break;
    case 'volley':
      // Se mantiene lejos y dispara tres flechas en abanico, tras tensar el arco con la puntería fija (se ve venir).
      if (e.state === 1) {
        vx = 0;
        vy = 0;
        e.t2 -= dt;
        if (e.t2 <= 0) {
          e.state = 0;
          e.t1 = VOLLEY.reload;
          const aim = e.aim ?? Math.atan2(dy, dx);
          // La del centro apunta adonde estaba el jugador y las otras dos se abren a los lados. Las copias de los jefes
          // disparan lo suyo: las sombras del mago, tres saetas de maná; las cabezas de la hidra, dos chorros más abiertos.
          if (e.def.id === 'head') for (const side of [-1, 1]) enemyShot(w, e.x, e.y, aim + side * 0.3, 55, e.damage * 0.8, 'x_cataract', true, e.def.color);
          else {
            const sprite = e.def.id === 'clone' ? 'x_mana' : 'x_arrow';
            for (let i = -1; i <= 1; i++) enemyShot(w, e.x, e.y, aim + i * 0.22, 65, e.damage * 0.8, sprite, true, e.def.color);
          }
        }
        break;
      }
      if (dist < 100) {
        vx = -vx * 0.7;
        vy = -vy * 0.7;
      } else if (dist < 140) {
        vx = -ny * e.speed * 0.5;
        vy = nx * e.speed * 0.5;
      }
      e.t1 -= dt;
      if (e.t1 <= 0 && dist < 230) {
        // Los arqueros se turnan: nunca tensan dos a la vez ni se pasa del tope de flechas en el aire.
        if (w.time - (w.volleyAt ?? -Infinity) < VOLLEY.gap || softShots(w) >= VOLLEY.cap) {
          e.t1 = VOLLEY.gap;
          break;
        }
        w.volleyAt = w.time;
        e.state = 1;
        e.t2 = VOLLEY.draw;
        e.aim = Math.atan2(dy, dx);
      }
      break;
    // ── Fuego ──
    case 'kamikaze':
      // Chispa de ceniza: corre hacia el jugador; cerca se para, se hincha (círculo avisado) y estalla sin dejar botín.
      if (e.state === 0) {
        if (dist < 34) {
          e.state = 1;
          e.t1 = FOE_AI.fuse;
          foeBlast(w, e.x, e.y, 26, FOE_AI.fuse, e.damage * 2, 0xff7a3c);
        }
      } else {
        vx = vy = 0;
        e.flash = 0.05;
        e.t1 -= dt;
        if (e.t1 <= 0) {
          e.dead = true;
          emit(w, { type: 'puff', x: e.x, y: e.y, color: 0xff7a3c, count: 8 });
        }
      }
      break;
    case 'trail':
      // Babosa de lava: lenta; deja charcos de lava que queman unos segundos y cortan el paso.
      e.t1 -= dt;
      if (e.t1 <= 0) {
        e.t1 = 1.1;
        foeHazard(w, { kind: 'zone', x: e.x, y: e.y, radius: 12, at: w.time + 0.3, until: w.time + 3.3, damage: e.damage * 0.6, color: 0xff6a2a });
      }
      break;
    case 'lobber':
      // Escupebrasas: guarda la distancia y lanza bolas en parábola adonde está el jugador (círculo de aviso en el suelo).
      [vx, vy] = keepAway(e, nx, ny, dist, 90, 130);
      e.t1 -= dt;
      if (e.t1 <= 0 && dist < 220) {
        e.t1 = 3.5;
        e.flash = 0.1;
        foeBlast(w, player.x, player.y, 18, FOE_AI.lob, e.damage, 0xff8a3c, 'shadow');
      }
      break;
    case 'pounce':
      // Sabueso de magma: 0 se acerca · 1 se agazapa y marca el punto de caída · 2 salta hasta él (onda de fuego al caer).
      e.t2 -= dt;
      if (e.state === 0) {
        if (dist < 120 && e.t2 <= 0) {
          e.state = 1;
          e.t1 = FOE_AI.crouch;
          e.tx = player.x;
          e.ty = player.y;
          foeBlast(w, player.x, player.y, 28, FOE_AI.crouch + FOE_AI.air, e.damage * 1.5, 0xff5a1c, 'claw');
        }
      } else if (e.state === 1) {
        vx = vy = 0;
        e.flash = 0.05;
        e.t1 -= dt;
        if (e.t1 <= 0) {
          e.state = 2;
          e.t1 = FOE_AI.air;
          e.vx = ((e.tx ?? player.x) - e.x) / FOE_AI.air;
          e.vy = ((e.ty ?? player.y) - e.y) / FOE_AI.air;
        }
      } else {
        vx = e.vx;
        vy = e.vy;
        touch = false;
        e.t1 -= dt;
        if (e.t1 <= 0) {
          e.state = 0;
          e.t2 = 3;
        }
      }
      break;
    case 'nova':
      // Gólem de obsidiana: cerca, se agrieta y brilla, y suelta un anillo de bolas de fuego con un hueco por el que pasar.
      e.t2 -= dt;
      if (e.state === 0) {
        if (dist < 90 && e.t2 <= 0) {
          e.state = 1;
          e.t1 = 0.9;
        }
      } else {
        vx = vy = 0;
        e.flash = 0.05;
        e.t1 -= dt;
        if (e.t1 <= 0) {
          e.state = 0;
          e.t2 = 5;
          // 20 huecos menos 3 seguidos, en un lado al azar.
          const gap = rand(w) * Math.PI * 2;
          for (let i = 2; i < 19; i++) enemyShot(w, e.x, e.y, gap + (i / 20) * Math.PI * 2, 48, e.damage * 0.8, 'x_magma', true, 0xff7a3c);
          emit(w, { type: 'ring', x: e.x, y: e.y, radius: e.radius + 8, color: 0xff5a1c });
        }
      }
      break;

    // ── Agua ──
    case 'sidestep': {
      // Cangrejo: se acerca de lado describiendo arcos y, pegado al jugador, cierra la pinza (aviso corto y golpe fuerte).
      e.t2 -= dt;
      if (e.state === 0) {
        const side = Math.sin(w.time * 0.9 + e.uid) > 0 ? 1 : -1;
        vx = (nx * 0.55 - ny * side) * e.speed;
        vy = (ny * 0.55 + nx * side) * e.speed;
        if (dist < e.radius + 18 && e.t2 <= 0) {
          e.state = 1;
          e.t1 = 0.35;
          foeBlast(w, e.x + nx * 8, e.y + ny * 8, 16, 0.35, e.damage * 1.8, 0x5fb8ff, 'pincer');
        }
      } else {
        vx = vy = 0;
        e.flash = 0.05;
        e.t1 -= dt;
        if (e.t1 <= 0) {
          e.state = 0;
          e.t2 = 2;
        }
      }
      break;
    }
    case 'puffer':
      // Pez globo: cerca se hincha (aviso) y dispara 8 espinas en todas direcciones.
      if (e.state === 0) {
        if (dist < 60) [vx, vy] = [-vx * 0.5, -vy * 0.5];
        e.t1 -= dt;
        if (e.t1 <= 0 && dist < 100) {
          e.state = 1;
          e.t2 = 0.7;
        }
      } else {
        vx = vy = 0;
        e.flash = 0.05;
        e.t2 -= dt;
        if (e.t2 <= 0) {
          e.state = 0;
          e.t1 = 4.5;
          const offset = rand(w) * Math.PI;
          for (let i = 0; i < 8; i++) enemyShot(w, e.x, e.y, offset + (i / 8) * Math.PI * 2, 55, e.damage * 0.8, 'x_stinger', true, 0x7fd8ff).curve = 0.9;
        }
      }
      break;
    case 'diver':
      // Tiburón: 0 nada a la vista · 1 sumergido (solo la aleta, no recibe daño), persigue rápido · 2 la aleta se para:
      // aviso · 3 emerge mordiendo con una embestida corta.
      e.t1 -= dt;
      if (e.state === 0) {
        if (e.t1 <= 0) {
          e.state = 1;
          e.t1 = 2.5;
          e.hidden = true;
        }
      } else if (e.state === 1) {
        vx *= 1.8;
        vy *= 1.8;
        touch = false;
        if (dist < 16 || e.t1 <= 0) {
          e.state = 2;
          e.t1 = 0.6;
          foeBlast(w, e.x, e.y, 30, 0.6, e.damage * 1.6, 0x3d9bff, 'splash');
        }
      } else if (e.state === 2) {
        vx = vy = 0;
        touch = false;
        if (e.t1 <= 0) {
          e.state = 3;
          e.t1 = 0.35;
          e.hidden = false;
          e.vx = nx * e.speed * 3.5;
          e.vy = ny * e.speed * 3.5;
          emit(w, { type: 'puff', x: e.x, y: e.y, color: 0x9fd8ff, count: 8 });
        }
      } else {
        vx = e.vx;
        vy = e.vy;
        if (e.t1 <= 0) {
          e.state = 0;
          e.t1 = 3;
        }
      }
      break;
    case 'shell':
      // Tortuga de coral: al perder un cuarto de su vida se mete en el caparazón (no recibe daño) y gira rebotando por la
      // pantalla unos segundos; luego sale. `ref` = vida al salir la última vez.
      if (e.state === 0) {
        e.ref ??= e.hp;
        if (e.ref - e.hp >= e.maxHp * FOE_AI.shellAt) {
          e.state = 1;
          e.t1 = FOE_AI.shellTime;
          e.hidden = true;
          const a = rand(w) * Math.PI * 2;
          e.vx = Math.cos(a) * e.speed * 5;
          e.vy = Math.sin(a) * e.speed * 5;
        }
      } else {
        // Rebota en los bordes de una caja alrededor del jugador (lo que se ve de la pantalla).
        if (Math.abs(e.x - player.x) > 130 && (e.x - player.x) * e.vx > 0) e.vx = -e.vx;
        if (Math.abs(e.y - player.y) > 80 && (e.y - player.y) * e.vy > 0) e.vy = -e.vy;
        vx = e.vx;
        vy = e.vy;
        e.t1 -= dt;
        if (e.t1 <= 0) {
          e.state = 0;
          e.hidden = false;
          e.ref = e.hp;
        }
      }
      break;

    // ── Electricidad ──
    case 'blinker':
      // Chispita: avanza despacio y salta a destellos cortos hacia el jugador.
      // El salto es un dash corto y visible (0,22 s) con estela de chispas, no un teletransporte.
      if (e.state === 1) {
        vx = e.vx;
        vy = e.vy;
        e.flash = 0.05;
        e.t2 -= dt;
        emit(w, { type: 'puff', x: e.x, y: e.y, color: 0xfff06a, count: 1 });
        if (e.t2 <= 0) e.state = 0;
        break;
      }
      vx *= 0.3;
      vy *= 0.3;
      e.t1 -= dt;
      if (e.t1 <= 0 && dist > 20) {
        e.t1 = 1.1 + rand(w) * 0.4;
        const hop = Math.min(36, dist - 12);
        const side = (rand(w) - 0.5) * 16;
        e.state = 1;
        e.t2 = 0.22;
        e.vx = (nx * hop - ny * side) / 0.22;
        e.vy = (ny * hop + nx * side) / 0.22;
        emit(w, { type: 'ring', x: e.x, y: e.y, radius: 8, color: 0xfff06a });
      }
      break;
    case 'zigzag':
      // Escarabajo bobina: 0 se acerca · 1 carga · 2 embiste en tres tramos que tuercen a un lado y a otro (`ref`: tramos
      // que quedan).
      e.t2 -= dt;
      if (e.state === 0) {
        if (dist < 120 && e.t2 <= 0) {
          e.state = 1;
          e.t1 = 0.5;
        }
      } else if (e.state === 1) {
        vx = vy = 0;
        e.flash = 0.05;
        e.t1 -= dt;
        if (e.t1 <= 0) {
          e.state = 2;
          e.ref = 3;
        }
      } else {
        e.t1 -= dt;
        if (e.t1 <= 0) {
          const left = e.ref ?? 0;
          if (left <= 0) {
            e.state = 0;
            e.t2 = 2.2;
          } else {
            const a = toPlayer + (left % 2 ? 0.6 : -0.6);
            e.ref = left - 1;
            e.t1 = 0.25;
            e.vx = Math.cos(a) * e.speed * 4.5;
            e.vy = Math.sin(a) * e.speed * 4.5;
          }
        }
        if (e.state === 2) [vx, vy] = [e.vx, e.vy];
      }
      break;
    case 'pulse':
      // Orbe estático: flota quieto junto al jugador, se carga (brilla) y descarga en un círculo a su alrededor.
      if (e.state === 0) {
        if (dist < 28) vx = vy = 0;
        e.t1 -= dt;
        if (e.t1 <= 0 && dist < 80) {
          e.state = 1;
          e.t2 = 0.9;
          foeBlast(w, e.x, e.y, 40, 0.9, e.damage * 1.3, 0xffd23d, 'column');
        }
      } else {
        vx = vy = 0;
        e.flash = 0.05;
        e.t2 -= dt;
        if (e.t2 <= 0) {
          e.state = 0;
          e.t1 = 3.5;
        }
      }
      break;
    case 'swoop':
      // Halcón del trueno: 0 da vueltas alrededor a distancia · 1 fija una línea de aviso · 2 la cruza en picado (el daño
      // es el de la línea, activa mientras pasa).
      e.t2 -= dt;
      if (e.state === 0) {
        const pull = Math.max(-1, Math.min(1, (dist - 110) / 60));
        vx = (-ny + nx * pull) * e.speed;
        vy = (nx + ny * pull) * e.speed;
        if (e.t2 <= 0 && dist < 170) {
          e.state = 1;
          e.t1 = 0.6;
          const length = dist * 2 + 40;
          const [x2, y2] = [e.x + nx * length, e.y + ny * length];
          foeHazard(w, { kind: 'beam', x: e.x, y: e.y, x2, y2, at: w.time + 0.6, until: w.time + 1, radius: 6, damage: e.damage * 1.3, color: 0xffe14a });
          e.vx = (nx * length) / 0.4;
          e.vy = (ny * length) / 0.4;
        }
      } else if (e.state === 1) {
        vx = vy = 0;
        e.flash = 0.05;
        e.t1 -= dt;
        if (e.t1 <= 0) {
          e.state = 2;
          e.t1 = 0.4;
        }
      } else {
        vx = e.vx;
        vy = e.vy;
        touch = false;
        e.t1 -= dt;
        if (e.t1 <= 0) {
          e.state = 0;
          e.t2 = 4;
        }
      }
      break;
    case 'beam':
      // Gólem tesla: fija la puntería (línea fina de aviso) y dispara un rayo recto y largo.
      e.t2 -= dt;
      if (e.state === 0) {
        if (dist < 170 && e.t2 <= 0) {
          e.state = 1;
          e.t1 = 1.35;
          const [x2, y2] = [e.x + nx * 260, e.y + ny * 260];
          foeHazard(w, { kind: 'beam', x: e.x, y: e.y, x2, y2, at: w.time + 1, until: w.time + 1.35, radius: 5, damage: e.damage * 1.2, color: 0xfff06a });
        }
      } else {
        vx = vy = 0;
        if (e.t1 > 0.35) e.flash = 0.05;
        e.t1 -= dt;
        if (e.t1 <= 0) {
          e.state = 0;
          e.t2 = 4.5;
        }
      }
      break;

    // ── Piedra ──
    case 'roller': {
      // Guijarro: rueda en línea recta acelerando, sin girar para seguir al jugador; al pasarse de largo, o al chocar con
      // él, rebota y vuelve a apuntar.
      if (e.state === 0) {
        e.state = 1;
        e.aim = toPlayer;
        e.t1 = 0;
      }
      if (dist < e.radius + PLAYER_RADIUS + 1 && e.t1 > 0.3) {
        e.aim = (e.aim ?? 0) + Math.PI;
        e.t1 = 0;
      }
      const aim = e.aim ?? toPlayer;
      if (Math.cos(aim) * dx + Math.sin(aim) * dy < -90) {
        e.aim = toPlayer;
        e.t1 = 0;
        emit(w, { type: 'puff', x: e.x, y: e.y, color: 0xc9b38a, count: 3 });
      }
      e.t1 += dt;
      const k = Math.min(2.6, 0.5 + e.t1 * 1.1);
      vx = Math.cos(e.aim ?? aim) * e.speed * k;
      vy = Math.sin(e.aim ?? aim) * e.speed * k;
      break;
    }
    case 'burrow':
      // Topo minero: 0 a la vista · 1 enterrado (montículo que avanza, no recibe daño) · 2 marca dónde está el jugador y
      // sale justo ahí tras el aviso.
      e.t1 -= dt;
      if (e.state === 0) {
        if (e.t1 <= 0 && dist < 200) {
          e.state = 1;
          e.t1 = 3;
          e.hidden = true;
        }
      } else if (e.state === 1) {
        vx *= 1.5;
        vy *= 1.5;
        touch = false;
        if (dist < 40 || e.t1 <= 0) {
          e.state = 2;
          e.t1 = 0.6;
          e.tx = player.x;
          e.ty = player.y;
          foeBlast(w, player.x, player.y, 18, 0.6, e.damage * 1.5, 0xc9b38a, 'crack');
        }
      } else {
        vx = vy = 0;
        touch = false;
        if (e.t1 <= 0) {
          e.state = 0;
          e.t1 = 2.5;
          e.hidden = false;
          e.x = e.tx ?? e.x;
          e.y = e.ty ?? e.y;
          emit(w, { type: 'puff', x: e.x, y: e.y, color: 0x8a6a4a, count: 8 });
        }
      }
      break;
    case 'hitrun':
      // Murciélago de cuarzo: se lanza a morder y, tras el mordisco, se aleja volando antes de volver; no se queda pegado.
      if (e.state === 0) {
        vx *= 1.3;
        vy *= 1.3;
        if (dist < e.radius + PLAYER_RADIUS + 3) {
          e.state = 1;
          e.t1 = 1.1;
          const side = rand(w) < 0.5 ? -1 : 1;
          e.vx = (-nx * 0.8 - ny * side * 0.6) * e.speed * 1.6;
          e.vy = (-ny * 0.8 + nx * side * 0.6) * e.speed * 1.6;
        }
      } else {
        vx = e.vx;
        vy = e.vy;
        touch = false;
        e.t1 -= dt;
        if (e.t1 <= 0) e.state = 0;
      }
      break;
    case 'crystal':
      // Geoda viviente: quieta (solo se acerca si queda lejos); planta cristales en cruz alrededor del jugador y luego uno
      // debajo, que estallan tras su aviso.
      if (dist < 160) vx = vy = 0;
      e.t1 -= dt;
      if (e.t1 <= 0 && dist < 200) {
        e.t1 = 4;
        e.flash = 0.2;
        const offset = rand(w) * Math.PI * 2;
        for (let i = 0; i < 4; i++) {
          const a = offset + (i * Math.PI) / 2;
          foeBlast(w, player.x + Math.cos(a) * 36, player.y + Math.sin(a) * 36, 20, 1.2, e.damage, 0xe9c6ff, 'shard');
        }
        foeBlast(w, player.x, player.y, 14, 1.7, e.damage, 0xe9c6ff, 'shard');
      }
      break;
    case 'stomper':
      // Gólem de roca: se para, levanta los brazos y pisotea: tres coronas de onda que se abren desde él.
      e.t2 -= dt;
      if (e.state === 0) {
        if (dist < 100 && e.t2 <= 0) {
          e.state = 1;
          e.t1 = 0.8;
          for (let i = 0; i < 3; i++) {
            const inner = 14 + i * 34;
            foeHazard(w, { kind: 'ring', x: e.x, y: e.y, inner, radius: inner + 18, at: w.time + 0.8 + i * 0.3, damage: e.damage * 1.4, color: 0xa08a6a });
          }
        }
      } else {
        vx = vy = 0;
        e.flash = 0.05;
        e.t1 -= dt;
        if (e.t1 <= 0) {
          e.state = 0;
          e.t2 = 4.5;
          emit(w, { type: 'shake', power: 2 });
        }
      }
      break;

    // ── Planta ──
    case 'ambush':
      // Brote: 0 avanza enterrado (solo asoma el brote) · 1 espera quieto cerca · 2 brota al pasar el jugador · 3 salta
      // y muerde · después persigue como cualquiera.
      if (e.state === 0) {
        e.hidden = true;
        touch = false;
        vx *= 1.4;
        vy *= 1.4;
        if (dist < 60) {
          e.state = 1;
          e.t1 = 6;
        }
      } else if (e.state === 1) {
        vx = vy = 0;
        touch = false;
        e.t1 -= dt;
        if (dist < 34 || e.t1 <= 0) {
          e.state = 2;
          e.t1 = 0.3;
          e.hidden = false;
          emit(w, { type: 'puff', x: e.x, y: e.y, color: 0x5cc24a, count: 6 });
        }
      } else if (e.state === 2) {
        vx = vy = 0;
        e.flash = 0.05;
        e.t1 -= dt;
        if (e.t1 <= 0) {
          e.state = 3;
          e.t1 = 0.3;
          e.vx = nx * e.speed * 4.5;
          e.vy = ny * e.speed * 4.5;
        }
      } else if (e.t1 > 0) {
        e.t1 -= dt;
        [vx, vy] = [e.vx, e.vy];
      }
      break;
    case 'spore':
      // Vaina espinosa: guarda la distancia y lanza nubes de esporas que duran entre ella y el jugador; dispara poco.
      [vx, vy] = keepAway(e, nx, ny, dist, 80, 120);
      e.t1 -= dt;
      if (e.t1 <= 0 && dist < 200) {
        e.t1 = 3.2;
        e.flash = 0.15;
        const k = 0.5 + rand(w) * 0.3;
        foeHazard(w, { kind: 'zone', x: e.x + dx * k, y: e.y + dy * k, radius: 22, at: w.time + 0.6, until: w.time + 5.6, damage: e.damage * 0.5, color: 0xb06bff });
      }
      e.t2 -= dt;
      if (e.t2 <= 0 && dist < 200) {
        e.t2 = 7;
        enemyShot(w, e.x, e.y, toPlayer, 40, e.damage, 'x_plague', true, 0xb06bff).curve = (e.uid % 2 ? 1 : -1) * 0.6;
      }
      break;
    case 'snare':
      // Ent joven: hace brotar raíces bajo el jugador (aviso) que pinchan y lo frenan mucho mientras las pisa.
      e.t2 -= dt;
      if (e.t2 <= 0 && dist < 180) {
        e.t2 = 3.5;
        e.flash = 0.2;
        foeHazard(w, { kind: 'slow', x: player.x, y: player.y, radius: 26, at: w.time + 0.8, until: w.time + 3.8, damage: 0, color: 0x5cc24a });
        foeBlast(w, player.x, player.y, 26, 0.8, e.damage * 0.6, 0x5cc24a, 'closing');
      }
      break;
    case 'lure':
      // Planta carnívora: se arrastra despacio hasta tenerlo a tiro y allí se planta; atrae poco a poco al jugador y muerde
      // fuerte si llega a su lado (hay que tirar en dirección contraria).
      if (dist < 150) vx = vy = 0;
      if (dist < 150 && dist > e.radius + 6) {
        player.x -= nx * 20 * dt;
        player.y -= ny * 20 * dt;
        e.t1 -= dt;
        if (e.t1 <= 0) {
          e.t1 = 1.2;
          emit(w, { type: 'ring', x: e.x, y: e.y, radius: e.radius + 10, color: 0xb0ff6b });
        }
      }
      e.t2 -= dt;
      if (e.t2 <= 0 && dist < e.radius + 26) {
        e.t2 = 1.6;
        e.flash = 0.4;
        foeBlast(w, e.x, e.y, e.radius + 14, 0.4, e.damage * 2, 0xb0ff6b, 'petals');
      }
      break;

    // ── Viento ──
    case 'gust': {
      // Nubecilla: apenas hace daño, pero al tocar al jugador lo empuja lejos (incluso contra otros enemigos).
      const sway = Math.sin(w.time * 3 + e.uid) * 0.7;
      vx += -ny * e.speed * sway;
      vy += nx * e.speed * sway;
      e.t2 -= dt;
      if (dist < e.radius + PLAYER_RADIUS + 2 && e.t2 <= 0) {
        e.t2 = 1.5;
        player.kx = (player.kx ?? 0) + nx * 240;
        player.ky = (player.ky ?? 0) + ny * 240;
        emit(w, { type: 'puff', x: player.x, y: player.y, color: 0xffffff, count: 6 });
      }
      break;
    }
    case 'strafe':
      // Gaviota: 0 se acerca · 1 pasada rasante en línea recta a toda velocidad · 2 vira fuera y vuelve a pasar.
      if (e.state === 0) {
        if (dist < 170) {
          e.state = 1;
          e.t1 = 1;
          e.aim = toPlayer;
        }
      } else if (e.state === 1) {
        vx = Math.cos(e.aim ?? toPlayer) * e.speed * 3.2;
        vy = Math.sin(e.aim ?? toPlayer) * e.speed * 3.2;
        e.t1 -= dt;
        if (e.t1 <= 0) {
          e.state = 2;
          e.t1 = 0.7;
        }
      } else {
        e.aim = turnTowards(e.aim ?? toPlayer, toPlayer, 4 * dt);
        vx = Math.cos(e.aim) * e.speed;
        vy = Math.sin(e.aim) * e.speed;
        e.t1 -= dt;
        if (e.t1 <= 0) {
          e.state = 1;
          e.t1 = 1;
          e.aim = toPlayer;
          e.flash = 0.1;
        }
      }
      break;
    case 'boomerang':
      // Plumilla arquera: guarda la distancia y lanza dos plumas que llegan hasta el jugador y vuelven a ella.
      [vx, vy] = keepAway(e, nx, ny, dist, 90, 130);
      e.t1 -= dt;
      if (e.t1 <= 0 && dist < 200) {
        e.t1 = 3.5;
        // Frenada justa para pararse un poco más allá del jugador; vive lo que tarda en volver.
        const speed = 120;
        const back = (speed * speed) / (2 * (dist + 20));
        for (const spread of [-0.25, 0.25]) {
          const shot = enemyShot(w, e.x, e.y, toPlayer + spread, speed, e.damage * 0.8, 'x_arrow', true, 0xe6f2ff);
          shot.back = back;
          shot.life = (2 * speed) / back + 0.3;
        }
      }
      break;
    case 'tornado': {
      // Ciclón vivo: vaga serpenteando, aparta de lado lo que toca (enemigos y jugador) y deja corrientes que frenan.
      const sway = Math.sin(w.time * 2 + e.uid) * 0.9;
      vx = (nx * 0.7 - ny * sway) * e.speed;
      vy = (ny * 0.7 + nx * sway) * e.speed;
      const count = queryNear(e.x, e.y, e.radius + 4);
      for (let i = 0; i < count; i++) {
        const o = near[i];
        if (o === e || o.def.ai === 'boss') continue;
        const d = Math.hypot(o.x - e.x, o.y - e.y) || 1;
        o.kx -= ((o.y - e.y) / d) * 600 * dt;
        o.ky += ((o.x - e.x) / d) * 600 * dt;
      }
      if (dist < e.radius + PLAYER_RADIUS + 4) {
        player.kx = (player.kx ?? 0) + ny * 500 * dt;
        player.ky = (player.ky ?? 0) - nx * 500 * dt;
      }
      e.t1 -= dt;
      if (e.t1 <= 0) {
        e.t1 = 1.4;
        foeHazard(w, { kind: 'slow', x: e.x, y: e.y, radius: 18, at: w.time + 0.2, until: w.time + 3, damage: 0, color: 0xd8f4ff });
      }
      break;
    }
    case 'leap':
      // Grifo: 0 a pie · 1 alza el vuelo (solo se ve su sombra, no recibe daño) y sigue al jugador · 2 cae en picado sobre
      // el círculo de aviso, con una onda al tocar el suelo.
      e.t1 -= dt;
      if (e.state === 0) {
        if (e.t1 <= 0 && dist < 200) {
          e.state = 1;
          e.t1 = 1.6;
          e.hidden = true;
          emit(w, { type: 'puff', x: e.x, y: e.y, color: 0xe6f2ff, count: 6 });
        }
      } else if (e.state === 1) {
        vx *= 1.6;
        vy *= 1.6;
        touch = false;
        if (e.t1 <= 0) {
          e.state = 2;
          e.t1 = 0.7;
          foeBlast(w, e.x, e.y, 30, 0.7, e.damage * 1.6, 0xbfe8ff, 'shadow');
          foeHazard(w, { kind: 'ring', x: e.x, y: e.y, inner: 34, radius: 52, at: w.time + 0.95, damage: e.damage, color: 0xe6f2ff });
        }
      } else {
        vx = vy = 0;
        touch = false;
        if (e.t1 <= 0) {
          e.state = 0;
          e.t1 = 3.5;
          e.hidden = false;
          emit(w, { type: 'shake', power: 2 });
        }
      }
      break;

    case 'egg':
      // Si no se rompe a tiempo, eclosiona en esbirros del jefe (sin recompensa); el huevo del fénix, en el fénix renacido.
      vx = 0;
      vy = 0;
      e.t1 -= dt;
      if (e.t1 <= 0 && e.ref !== undefined) {
        e.dead = true;
        hatchPhoenix(w, e);
      } else if (e.t1 <= 0) {
        e.dead = true;
        const minion = ENEMY_BY_ID.get(w.enemies.find((x) => !x.dead && x.def.patterns)?.def.minion ?? 'f_cinder');
        for (let i = 0; i < EGG_HATCH.minions && minion; i++) spawnEnemy(w, minion, e.x + (i % 2) * 8 - 4, e.y + (i < 2 ? -4 : 4));
        emit(w, { type: 'puff', x: e.x, y: e.y, color: 0xe8e0c8, count: 10 });
      }
      break;
    case 'reaper':
      // Inmune a empujes: ni retroceso ni desplazamiento ajeno.
      e.kx = 0;
      e.ky = 0;
      e.t1 -= dt;
      if (dist < e.radius + PLAYER_RADIUS + 6) reaperStrike(w, e);
      break;
    case 'boss': {
      const velocity = updateBoss(w, e, dt, Math.atan2(dy, dx));
      if (velocity) [vx, vy] = velocity;
      if (e.def.patterns) break;
      // Jefes de escenario: además de sus dos ataques (sim/bosses.ts), invocan esbirros cada 9 s.
      e.t2 -= dt;
      if (e.t2 <= 0) {
        e.t2 = 9;
        const minion = ENEMY_BY_ID.get(e.def.minion ?? 'f_cinder');
        if (minion && w.enemies.length < maxEnemies(w))
          for (let i = 0; i < 6; i++) spawnEnemy(w, minion, e.x + Math.cos(i) * 26, e.y + Math.sin(i) * 26);
      }
      break;
    }
    case 'chase':
      break;
  }

  // Aterrado por un ánima: huye del jugador.
  if ((e.fear ?? 0) > 0) {
    e.fear! -= dt;
    if (e.def.ai !== 'boss' && e.def.ai !== 'egg' && e.def.ai !== 'reaper') {
      vx = -nx * e.speed * 0.5;
      vy = -ny * e.speed * 0.5;
    }
  }

  // Ralentización permanente (Partitura de Maná): acumulada en `sap`, hasta un 20 % de su velocidad.
  const slow = (e.chill ? 0.5 : 1) * (e.sap ?? 1);
  vx *= slow;
  vy *= slow;
  // Retroceso de los golpes, que se amortigua enseguida.
  e.x += (vx + e.kx) * dt;
  e.y += (vy + e.ky) * dt;
  const decay = Math.exp(-9 * dt);
  e.kx *= decay;
  e.ky *= decay;

  if (touch && !e.hidden && dist < e.radius + PLAYER_RADIUS) hurtPlayer(w, e.damage);
  // La tortuga en su caparazón sí golpea al chocar.
  else if (e.hidden && e.def.ai === 'shell' && dist < e.radius + PLAYER_RADIUS) hurtPlayer(w, e.damage);
}

/** Los enemigos se empujan entre sí para no apilarse en un solo punto. */
function separate(w: World) {
  for (const e of w.enemies) {
    if (e.dead || e.hidden || e.def.ai === 'boss' || e.def.ai === 'reaper') continue;
    const count = queryNear(e.x, e.y, e.radius * 0.6);
    for (let i = 0; i < count; i++) {
      const o = near[i];
      if (o === e) continue;
      const dx = e.x - o.x;
      const dy = e.y - o.y;
      const d = Math.hypot(dx, dy) || 1;
      const push = ((e.radius + o.radius) * 0.8 - d) * 0.08;
      if (push > 0) {
        e.x += (dx / d) * push;
        e.y += (dy / d) * push;
      }
    }
  }
}

/**
 * Los enemigos no atraviesan al jugador: al alcanzarlo se quedan pegados a él (siguen haciéndole daño por contacto),
 * nunca encima. La Muerte sí lo atraviesa: es inevitable.
 */
function collideWithPlayer(w: World) {
  const p = w.player;
  for (const e of w.enemies) {
    if (e.dead || e.ally || e.hidden || e.def.ai === 'reaper') continue;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const d = Math.hypot(dx, dy);
    const min = (e.radius + PLAYER_RADIUS) * 0.85;
    if (d >= min) continue;
    // Justo encima: se le aparta en la dirección en la que venía.
    const nx = d > 0.001 ? dx / d : 1;
    const ny = d > 0.001 ? dy / d : 0;
    e.x = p.x + nx * min;
    e.y = p.y + ny * min;
  }
}

// ── Objetos del suelo ───────────────────────────────────────────────────────────────────────────

function gainXp(w: World, amount: number) {
  const p = w.player;
  p.xp += amount * p.stats.growth;
  while (p.xp >= p.xpNext) {
    p.xp -= p.xpNext;
    p.level += 1;
    p.xpNext = xpForLevel(p.level);
    w.pendingLevels += 1;
    syncBeast(w);
  }
}

function updatePickups(w: World, dt: number) {
  const p = w.player;
  const reach = p.stats.pickup * p.stats.pickup;
  for (const item of w.pickups) {
    const dx = p.x - item.x;
    const dy = p.y - item.y;
    const d2 = dx * dx + dy * dy;
    if (!item.pulled && d2 < reach) item.pulled = true;
    if (!item.pulled) continue;
    const d = Math.sqrt(d2) || 1;
    if (d < 8) {
      item.dead = true;
      if (item.kind === 'xp') gainXp(w, item.value);
      else if (item.kind === 'heart') heal(w, p.stats.maxHp * item.value);
      else if (item.kind === 'chest') {
        openChest(w);
        if (item.value === 3) w.levelChestOpened = true;
      }
      else for (const other of w.pickups) if (other.kind === 'xp') other.pulled = true; // imán
      continue;
    }
    const speed = Math.max(180, p.stats.moveSpeed * 2.5);
    item.x += (dx / d) * speed * dt;
    item.y += (dy / d) * speed * dt;
  }
}

/** Quita los elementos muertos sin crear arrays nuevos. */
function compact<T extends { dead: boolean }>(list: T[]) {
  let kept = 0;
  for (let i = 0; i < list.length; i++) if (!list[i].dead) list[kept++] = list[i];
  list.length = kept;
}

// ── Paso de simulación ──────────────────────────────────────────────────────────────────────────

/**
 * Avanza la partida `dt` segundos. (moveX, moveY) es la dirección del jugador con módulo ≤ 1.
 * No hace nada si la partida está detenida (subida de nivel pendiente, muerte o victoria).
 */
export function step(w: World, dt: number, moveX: number, moveY: number) {
  if (w.phase !== 'playing') return;
  const p = w.player;
  p.hurtTimer = p.hurtTimer <= dt + 1e-9 ? 0 : p.hurtTimer - dt;
  const reviveTimer = p.reviveTimer ?? 0;
  p.reviveTimer = reviveTimer <= dt + 1e-9 ? 0 : reviveTimer - dt;
  if ((w.reviveFreeze ?? 0) > 0) {
    w.reviveFreeze! -= dt;
    return;
  }
  w.time += dt;
  // La furia empieza o acaba: el ataque de la bestia gana o pierde su refuerzo.
  if ((w.furyUntil ?? 0) > w.time !== !!w.beastFury) syncBeast(w);

  const length = Math.hypot(moveX, moveY);
  p.moving = length > 0.05;
  if (p.moving) {
    const scale = length > 1 ? 1 / length : 1;
    // Telarañas y burbujas de tiempo de los jefes: mitad de velocidad.
    // Furia de la racha: más rápido.
    const slow = (w.slowed ? 0.5 : 1) * (FURY_ACTIVE(w) ? FURY.speed : 1);
    p.x += moveX * scale * p.stats.moveSpeed * slow * dt;
    p.y += moveY * scale * p.stats.moveSpeed * slow * dt;
    p.dirX = moveX / length;
    p.dirY = moveY / length;
  }
  // Empujones (nubecillas, ciclones): se amortiguan enseguida.
  if (p.kx || p.ky) {
    p.x += (p.kx ?? 0) * dt;
    p.y += (p.ky ?? 0) * dt;
    const decay = Math.exp(-6 * dt);
    p.kx = Math.abs((p.kx ?? 0) * decay) < 1 ? 0 : (p.kx ?? 0) * decay;
    p.ky = Math.abs((p.ky ?? 0) * decay) < 1 ? 0 : (p.ky ?? 0) * decay;
  }
  p.moveTime = p.moving ? (p.moveTime ?? 0) + dt : 0;
  p.healPool = Math.min(p.stats.maxHp * 0.03, (p.healPool ?? 0) + p.stats.maxHp * 0.03 * dt);
  if (p.stats.regen > 0) heal(w, p.stats.regen * dt);
  if (p.stats.leech > 0) p.leechPool = Math.min(p.stats.maxHp * 0.01, (p.leechPool ?? 0) + p.stats.maxHp * 0.01 * dt);

  updateSpawns(w, dt);
  rebuildGrid(w);
  for (const e of w.enemies) if (!e.dead) updateEnemy(w, e, dt);
  separate(w);
  collideWithPlayer(w);
  updateWeapons(w, dt);
  updateProjectiles(w, dt);
  detonateVolatile(w);
  updateHazards(w);
  updatePickups(w, dt);
  if (w.config.variety) updateVariety(w, dt);
  compact(w.enemies);
  compact(w.projectiles);
  compact(w.pickups);

  if (p.hp <= 0 && (p.stats.revival ?? 0) > 0) revive(w);
  if (p.hp <= 0) {
    p.hp = 0;
    w.phase = 'dead';
    return;
  }
  // Santuario: la partida espera a que se elija su oferta.
  if ((w.phase as Phase) === 'shrine') return;
  // Minuto 15: llega La Muerte. La partida sigue hasta que alcanza al jugador. En los niveles
  // con jefe de nivel solo llega cuando ese jefe ha caído y se ha abierto su cofre (si no, la partida sigue sin ella).
  const reaperAllowed = !w.config.cycleBoss || w.levelChestOpened;
  if (!w.completed && w.time >= RUN_SECONDS && reaperAllowed) spawnReaper(w);
  if ((w.pendingForms?.length ?? 0) > 0 || w.pendingLevels > 0) continueLevelUps(w);
}

/** Segundos de invulnerabilidad tras revivir. */
const REVIVE_GRACE = 3;
/** Pausa de la simulación al revivir: da tiempo a ver la animación. */
const REVIVE_FREEZE = 0.8;
const REVIVE_RADIUS = 160;

/** Revive con media vida, aparta a los enemigos cercanos y da 3 s de invulnerabilidad. */
function revive(w: World) {
  const p = w.player;
  p.stats.revival -= 1;
  p.revivalsUsed = (p.revivalsUsed ?? 0) + 1;
  p.hp = p.stats.maxHp * 0.5;
  p.hurtTimer = REVIVE_GRACE;
  p.reviveTimer = REVIVE_GRACE;
  w.reviveFreeze = REVIVE_FREEZE;
  // Con la segunda (última) resurrección del Pastel de Miel, la pasiva se agota y libera su hueco; las evoluciones ya logradas se conservan.
  const tiramisu = PASSIVE_BY_ID.get('tiramisu');
  if (tiramisu && p.passives.some((x) => x.id === 'tiramisu') && p.revivalsUsed >= (w.config.stats.revival ?? 0) + tiramisu.maxLevel) {
    p.passives = p.passives.filter((x) => x.id !== 'tiramisu');
    p.spentPassives = [...(p.spentPassives ?? []), 'tiramisu'];
    recomputeStats(w);
  }
  for (const e of w.enemies) {
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d >= REVIVE_RADIUS || d === 0) continue;
    e.x = p.x + (dx / d) * REVIVE_RADIUS;
    e.y = p.y + (dy / d) * REVIVE_RADIUS;
  }
  w.fx.push({ type: 'ring', x: p.x, y: p.y, radius: REVIVE_RADIUS, color: 0xffe08a }, { type: 'ring', x: p.x, y: p.y, radius: REVIVE_RADIUS * 0.5, color: 0xffffff }, { type: 'shake', power: 6 }, { type: 'revive', x: p.x, y: p.y });
}

/** Elige una de las opciones de la subida de nivel y reanuda la partida (o abre la siguiente). */
export function chooseUpgrade(w: World, index: number) {
  if (w.phase !== 'levelup') return;
  const choice = w.choices[index];
  if (!choice) return;
  if (choice.kind === 'form') {
    applyForm(w, w.pendingForms!.shift()!, choice.id);
    graceAfterChoice(w);
    continueLevelUps(w);
    return;
  }
  if (choice.bonus) {
    w.pendingPicks?.shift();
    applyChoice(w, choice);
    graceAfterChoice(w);
    continueLevelUps(w);
    return;
  }
  if (w.choices.some((c) => c.kind === 'purge')) w.purgeAt = undefined;
  w.pendingLevels -= 1;
  if (choice.kind === 'purge') {
    w.choices = [];
    w.phase = 'purge';
    return;
  }
  applyChoice(w, choice);
  graceAfterChoice(w);
  continueLevelUps(w);
}

/** Salta la subida de nivel sin elegir mejora (nunca en la elección de forma del pez). */
export function skipUpgrade(w: World) {
  if (w.phase !== 'levelup' || w.choices.some((c) => c.kind === 'form')) return;
  if (w.choices.some((c) => c.bonus)) {
    w.pendingPicks?.shift();
    graceAfterChoice(w);
    continueLevelUps(w);
    return;
  }
  // La Purga se ofrece una sola vez: si se salta, no vuelve a salir.
  if (w.choices.some((c) => c.kind === 'purge')) w.purgeAt = undefined;
  w.pendingLevels -= 1;
  graceAfterChoice(w);
  continueLevelUps(w);
}

/** Segundos de inmunidad tras cada elección de mejora (también si vienen varias pantallas seguidas). */
export const UPGRADE_GRACE = 1;
const graceAfterChoice = (w: World) => void (w.player.hurtTimer = Math.max(w.player.hurtTimer, UPGRADE_GRACE));

/** Tras elegir: más subidas pendientes o vuelta a la partida. */
function continueLevelUps(w: World) {
  // Primero, la forma del pez que acaba de evolucionar.
  if ((w.pendingForms?.length ?? 0) > 0) {
    w.phase = 'levelup';
    w.choices = formChoices(w, w.pendingForms![0]);
  } else if (startPicks(w)) {
    // Elección de santuario (fuera del inventario) en curso.
  } else if (w.pendingLevels > 0) {
    w.phase = 'levelup';
    w.choices = rollChoices(w);
  } else {
    w.pendingPicks = [];
    w.choices = [];
    w.phase = 'playing';
  }
}

/**
 * Mejora de eliminar: quita las armas y pasivas elegidas (por su posición) y deja libres sus huecos. Sin red de
 * seguridad: se pueden quitar todas.
 */
export function purgeItems(w: World, weapons: number[], passives: number[]) {
  if (w.phase !== 'purge') return;
  const p = w.player;
  p.weapons = p.weapons.filter((x, i) => x.beast || !weapons.includes(i)); // el ataque de la bestia no se purga
  p.passives = p.passives.filter((_, i) => !passives.includes(i));
  recomputeStats(w);
  graceAfterChoice(w);
  if (weapons.length + passives.length > 0) {
    emit(w, { type: 'ring', x: p.x, y: p.y, radius: 60, color: 0xb58cff });
    emit(w, { type: 'shake', power: 4 });
  }
  continueLevelUps(w);
}

/** ¿Ha llegado al minuto 15? Llega La Muerte. */
export const reachedEnd = (w: World) => !!w.completed;

/** ¿Supera el nivel? Llegar al minuto 15 y, en los niveles de jefe, haberlo vencido. */
export const passed = (w: World) => reachedEnd(w) && (!w.config.cycleBoss || w.cycleBoss === 2);

export function runResult(w: World): RunResult {
  return {
    won: passed(w),
    completed: !!w.completed,
    time: w.time,
    level: w.player.level,
    kills: w.kills,
    dna: w.dna ?? 0,
    weapons: w.player.weapons.map((ws) => ({ id: ws.id, level: ws.level, dealt: ws.dealt })),
  };
}
