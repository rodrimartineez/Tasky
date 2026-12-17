import { CYCLE_BOSS_BY_ID, REAPER } from '../content/bosses';
import { ENEMY_BY_ID } from '../content/enemies';
import { BOSS_VARIANTS } from '../content/variety';
import { damageEnemy, emit, hurtPlayer, maxEnemies, near, queryNear, rand, relocateOffScreen, ringPoint, spawnEnemy } from './core';
import type { BossPattern, Enemy, EnemyDef, Hazard, HazardLook, Projectile, World } from './types';
import { enemyShot } from './weapons';

/**
 * Jefes de ciclo y La Muerte. Todo es determinista (usa el azar de la partida) y se guarda en
 * el propio enemigo, así que una partida guardada con un jefe en pantalla se reanuda igual.
 */

/**
 * Ajuste de los jefes con el estudio de jefes: en la frontera de un jugador constante, un
 * nivel de jefe debe superarse en ~1 de cada 3 intentos (frente a ~1 de cada 2 en un nivel normal).
 */
export const BOSS_TUNING = {
  /** Daño de sus proyectiles y zonas respecto a su daño de contacto. */
  shot: 0.35,
  /** Segundos entre ataques en la primera vuelta. */
  cooldown: 4,
  /** Segundos entre ataques de los jefes de escenario. */
  stageCooldown: 5,
  /**
   * Los jefes de escenario avisan un 30 % antes: sus zonas y rayos tardan más en activarse y el ataque entero se estira
   * en la misma proporción (mismos patrones, más margen para leerlos entre tantos efectos).
   */
  stageWarn: 1.3,
};

/** Vuelta de la rotación de la partida (0 = primera). */
const roundOf = (w: World) => w.config.cycleBoss?.round ?? 0;

/** Ataques del jefe en esta vuelta: los suyos y, desde la segunda, también los avanzados. */
export function patternsOf(e: Enemy, round: number): BossPattern[] {
  const base = e.def.patterns ?? [];
  return round >= 1 ? [...base, ...(e.def.advanced ?? [])] : base;
}

/** Huevo de la Madre de la Nidada: si no se rompe a tiempo, eclosiona en esbirros. */
export const EGG: EnemyDef = {
  id: 'egg',
  name: 'Huevo',
  sprite: 'e_egg',
  hp: 90,
  speed: 0,
  damage: 0,
  radius: 7,
  xp: 2,
  ai: 'egg',
  knockResist: 1,
};
/** Segundos hasta que eclosiona un huevo y esbirros que salen. */
export const EGG_HATCH = { after: 4, minions: 4 };

/** Renacer del fénix: umbral de vida, segundos del huevo, vida del huevo y vida con la que renace (fracciones de la suya). */
export const REBIRTH = { at: 0.3, time: 6, eggHp: 0.05, heal: 0.6 };
/** Huevo ardiente del fénix (`ref` = uid del fénix): se dibuja con el sprite del huevo, teñido de fuego. */
export const PHOENIX_EGG: EnemyDef = { ...EGG, id: 'phoenix_egg', name: 'Huevo ardiente', xp: 10 };
/** Suelo de lava: alcance de la corona (más que la pantalla) y color del círculo seguro (el render lo pinta así). */
const LAVA_REACH = 420;
const SAFE_COLOR = 0x8aff8a;

/** El huevo del fénix eclosiona sin romperse: el fénix renace en él con vida. */
export function hatchPhoenix(w: World, egg: Enemy) {
  const boss = w.enemies.find((x) => x.uid === egg.ref && !x.dead);
  if (!boss) return;
  boss.hidden = false;
  boss.x = egg.x;
  boss.y = egg.y;
  boss.hp = Math.max(boss.hp, boss.maxHp * REBIRTH.heal);
  emit(w, { type: 'ring', x: egg.x, y: egg.y, radius: 70, color: boss.def.color ?? 0xff9a3c });
  emit(w, { type: 'flash', color: boss.def.color ?? 0xff9a3c, power: 0.5 });
  emit(w, { type: 'shake', power: 6 });
}

/** Copias del jefe (sombras y cabezas): disparan ráfagas y caen pronto. */
const copyOf = (e: Enemy, id: 'clone' | 'head'): EnemyDef => ({
  id,
  name: id === 'clone' ? 'Sombra' : 'Cabeza',
  sprite: e.def.sprite,
  hp: id === 'clone' ? 220 : 380,
  speed: id === 'clone' ? 34 : 0,
  damage: e.def.damage * 0.5,
  radius: id === 'clone' ? 12 : 10,
  xp: 5,
  ai: 'volley',
  knockResist: id === 'clone' ? 0.5 : 1,
  color: e.def.color,
});

/** Jefes de ciclo a la vez en pantalla, como mucho. */
export const MAX_CYCLE_BOSSES = 3;

/** Saca los jefes de la cola (`bossQueue`) que quepan mientras haya menos de `MAX_CYCLE_BOSSES` vivos. */
export function fillCycleBosses(w: World) {
  const queue = w.config.bossQueue ?? [];
  if (w.cycleBoss !== 1 || (w.bossQueued ?? 0) >= queue.length) return;
  let alive = w.enemies.filter((e) => !e.dead && e.def.patterns).length;
  while (alive < MAX_CYCLE_BOSSES && (w.bossQueued ?? 0) < queue.length) {
    spawnCycleBoss(w, queue[w.bossQueued ?? 0]);
    w.bossQueued = (w.bossQueued ?? 0) + 1;
    alive++;
  }
}

/** Saca al jefe de ciclo de la partida (o el que se pida, de la cola). */
export function spawnCycleBoss(w: World, ref = w.config.cycleBoss) {
  const def = ref && CYCLE_BOSS_BY_ID.get(ref.id);
  if (!def) return;
  const at = ringPoint(w);
  const e = spawnEnemy(w, def, at.x, at.y);
  const round = ref.round;
  // Varios jefes (Isla del Infinito) se reparten la vida: entre todos tienen 2·n/(n+1) veces la de uno (×1,7 con seis).
  const count = 1 + (w.config.bossQueue?.length ?? 0);
  e.hp *= ((1 + 0.25 * round) * 2) / (1 + count);
  e.maxHp = e.hp;
  e.damage *= 1 + 0.1 * round;
  e.t1 = 2;
  e.pattern = 0;
  e.sub = 0;
  e.aim = 0;
  w.cycleBoss = 1;
  w.bossAlive = true;
  emit(w, { type: 'shake', power: 8 });
}

/** Saca a La Muerte, que persigue al jugador más rápido de lo que puede huir. */
export function spawnReaper(w: World) {
  const at = ringPoint(w, undefined, 220);
  const e = spawnEnemy(w, REAPER, at.x, at.y);
  e.speed = Math.max(140, w.player.stats.moveSpeed * 2.2);
  e.t1 = 0;
  // Nada salva de La Muerte: sin revivir.
  w.player.stats.revival = 0;
  w.completed = true;
  emit(w, { type: 'shake', power: 10 });
}

/** Segundos entre tajos de La Muerte. Cada tajo mata (12/11/2026): ni regeneración, ni vida ni mejoras lo aguantan. */
export const REAPER_STRIKE = { every: 0.8 };

/** Tajo de guadaña: ignora todas las defensas salvo la protección posterior a una resurrección. */
export function reaperStrike(w: World, e: Enemy): boolean {
  if (e.t1 > 0 || (w.player.reviveTimer ?? 0) > 0) return false;
  const p = w.player;
  e.t1 = REAPER_STRIKE.every;
  const dmg = Math.ceil(Math.max(p.hp, p.stats.maxHp));
  p.stats.revival = 0;
  // Muy por debajo de 0: nada de lo que cura en el mismo paso (regeneración, robo de vida) puede salvarlo.
  p.hp = -1e12;
  p.hurtTimer = 0.3;
  emit(w, { type: 'number', x: p.x, y: p.y - 10, value: dmg, crit: true, player: true });
  emit(w, { type: 'ring', x: p.x, y: p.y, radius: 18, color: 0xe5484d });
  emit(w, { type: 'puff', x: p.x, y: p.y, count: 12, color: 0x9b2335 });
  emit(w, { type: 'shake', power: 7 });
  return true;
}

/** Contexto de un ataque: el mundo, el jefe y datos que casi todos necesitan. */
interface Ctx {
  w: World;
  e: Enemy;
  p: World['player'];
  round: number;
  /** Ángulo del jefe hacia el jugador en este paso. */
  toPlayer: number;
  color: number;
  /** Daño base de sus proyectiles y zonas. */
  dmg: number;
  /** Multiplicador del aviso de sus zonas y rayos (1 en los jefes de ciclo; `BOSS_TUNING.stageWarn` en los de escenario). */
  warn: number;
}

/**
 * Un ataque: `begin` prepara (avisos, zonas, invocaciones) y `tick` actúa cada paso mientras dura. `t` son los
 * segundos transcurridos; `tick` puede devolver la velocidad del jefe. Con `still` se queda quieto; si no, sigue
 * persiguiendo al jugador.
 */
interface Attack {
  duration: number;
  still?: boolean;
  begin?(c: Ctx): void;
  tick?(c: Ctx, t: number, dt: number): [number, number] | undefined;
}

/** `t` acaba de pasar por `when` en este paso. */
const at = (t: number, dt: number, when: number) => t >= when && t - dt < when;
/** `t` acaba de pasar por un múltiplo de `period` en este paso. */
const every = (t: number, dt: number, period: number) => Math.floor(t / period) > Math.floor((t - dt) / period);

const polar = (x: number, y: number, angle: number, d: number): [number, number] => [x + Math.cos(angle) * d, y + Math.sin(angle) * d];

function hazard(w: World, h: Hazard) {
  (w.hazards ??= []).push(h);
}

/** Zona que estalla una vez, `delay` segundos después, avisada con la forma `look` y el color del jefe. */
function blast(c: Ctx, x: number, y: number, radius: number, delay: number, mult = 2, look?: HazardLook) {
  hazard(c.w, { x, y, radius, at: c.w.time + delay * c.warn, damage: c.dmg * mult, color: c.color, look });
}

/** Zona que hace daño mientras dura, tras `delay` segundos de aviso. */
function zone(c: Ctx, x: number, y: number, radius: number, delay: number, lasts: number, mult = 1) {
  hazard(c.w, { kind: 'zone', x, y, radius, at: c.w.time + delay * c.warn, until: c.w.time + delay * c.warn + lasts, damage: c.dmg * mult, color: c.color });
}

/** Rayo de un punto a otro: aviso `delay` segundos y luego activo `lasts`. */
function segment(c: Ctx, x: number, y: number, x2: number, y2: number, delay: number, lasts: number, width = 8) {
  hazard(c.w, { kind: 'beam', x, y, x2, y2, at: c.w.time + delay * c.warn, until: c.w.time + delay * c.warn + lasts, radius: width, damage: c.dmg * 1.5, color: c.color });
}

/** Rayo desde el jefe en la dirección `angle`. */
function beam(c: Ctx, angle: number, delay: number, lasts: number, width = 8, length = 300) {
  const [x2, y2] = polar(c.e.x, c.e.y, angle, length);
  segment(c, c.e.x, c.e.y, x2, y2, delay, lasts, width);
}

/** Disparo del jefe, del color del jefe; con `curve` tuerce su rumbo (rad/s). */
function shoot(c: Ctx, angle: number, speed: number, sprite?: string, from: { x: number; y: number } = c.e, curve = 0): Projectile {
  const shot = enemyShot(c.w, from.x, from.y, angle, speed, c.dmg, sprite, false, c.color);
  if (curve) shot.curve = curve;
  return shot;
}

/** Corona de `count` disparos alrededor del jefe. */
function ring(c: Ctx, count: number, speed: number, offset = rand(c.w) * Math.PI, sprite?: string, curve = 0) {
  for (let i = 0; i < count; i++) shoot(c, offset + (i / count) * Math.PI * 2, speed, sprite, c.e, curve);
}

/** Línea de aviso sin daño (dura 0 s activa): marca por dónde pasará algo. */
function guide(c: Ctx, x: number, y: number, x2: number, y2: number, delay: number, width = 6) {
  hazard(c.w, { kind: 'beam', x, y, x2, y2, at: c.w.time + delay * c.warn, until: c.w.time + delay * c.warn, radius: width, damage: 0, color: c.color });
}

function pulse(c: Ctx, radius = c.e.radius + 10) {
  emit(c.w, { type: 'ring', x: c.e.x, y: c.e.y, radius, color: c.color });
}

/** Un esbirro del jefe junto a (x, y), si hay sitio. */
function spawnMinion(c: Ctx, x: number, y: number) {
  const minion = ENEMY_BY_ID.get(c.e.def.minion ?? 'f_cinder');
  if (minion && c.w.enemies.length < maxEnemies(c.w) + 20) spawnEnemy(c.w, minion, x, y);
}

/** Punto al azar a una distancia entre `min` y `max` del jugador. */
function aroundPlayer(c: Ctx, min: number, max: number): [number, number] {
  return polar(c.p.x, c.p.y, rand(c.w) * Math.PI * 2, min + rand(c.w) * (max - min));
}

/**
 * Ataques de los jefes de los mundos (content/worlds.ts). Cada jefe usa los de su elemento: cada uno juega con una idea
 * distinta y siempre se avisa antes de golpear.
 */
const ATTACKS: Record<BossPattern, Attack> = {
  // ── Jaula: corona alrededor del jugador ──
  cage: {
    // Corona alrededor del jugador: se salva quedándose en el centro (o huyendo lejos).
    duration: 1,
    begin(c) {
      hazard(c.w, { kind: 'ring', x: c.p.x, y: c.p.y, inner: 38, radius: 74, at: c.w.time + 0.9, damage: c.dmg * 2, color: c.color });
      if (c.round >= 1) hazard(c.w, { kind: 'ring', x: c.p.x, y: c.p.y, inner: 100, radius: 130, at: c.w.time + 1.4, damage: c.dmg * 2, color: c.color });
    },
  },
  // ── Nidada: huevos y crías ──
  eggs: {
    duration: 0.6,
    begin(c) {
      const count = 3 + c.round;
      for (let i = 0; i < count; i++) {
        const [x, y] = aroundPlayer(c, 60, 130);
        spawnEnemy(c.w, EGG, x, y).t1 = EGG_HATCH.after;
      }
    },
  },
  brood: {
    // Cría un murciélago tras otro mientras gime.
    duration: 2.4,
    still: true,
    tick(c, t, dt) {
      if (t <= 2.1 && every(t, dt, 0.35)) {
        spawnMinion(c, ...polar(c.e.x, c.e.y, rand(c.w) * Math.PI * 2, 24));
        pulse(c, c.e.radius + 4);
      }
      return undefined;
    },
  },
  nest: {
    // Un nido de zonas ponzoñosas alrededor de ella: nadie se acerca.
    duration: 0.6,
    begin(c) {
      const offset = rand(c.w) * Math.PI;
      for (let i = 0; i < 6; i++) zone(c, ...polar(c.e.x, c.e.y, offset + (i / 6) * Math.PI * 2, 64), 24, 0.8, 6.5, 0.8);
    },
  },

  // ── Coloso de Piedra: terremotos y piedras ──
  quake: {
    // Ondas que se abren desde el jefe: hay que cruzarlas por el hueco entre una y otra o alejarse.
    duration: 1.8,
    still: true,
    begin(c) {
      const waves = 3 + Math.min(2, c.round);
      for (let i = 0; i < waves; i++) {
        const inner = 26 + i * 62;
        hazard(c.w, { kind: 'ring', x: c.e.x, y: c.e.y, inner, radius: inner + 26, at: c.w.time + 0.7 + i * 0.35, damage: c.dmg * 2, color: c.color });
      }
      emit(c.w, { type: 'shake', power: 5 });
    },
  },
  stomp: {
    // Pisotones en cadena: una fila de golpes que avanza desde el jefe hacia el jugador.
    duration: 1.7,
    still: true,
    begin(c) {
      const count = 7 + Math.min(2, c.round);
      for (let i = 0; i < count; i++) blast(c, ...polar(c.e.x, c.e.y, c.toPlayer, 40 + i * 38), 30, 0.7 + i * 0.13, 2, 'crack');
    },
  },
  wall: {
    // Un anillo alrededor del jugador que se cierra, con un hueco por el que escapar.
    duration: 0.4,
    begin(c) {
      const count = 20;
      const gap = Math.floor(rand(c.w) * count);
      for (let i = 0; i < count; i++) {
        if (Math.abs(i - gap) <= 1 || Math.abs(i - gap) >= count - 1) continue;
        const a = (i / count) * Math.PI * 2;
        shoot(c, a + Math.PI, 40 + 4 * c.round, 'x_slug', { x: c.p.x + Math.cos(a) * 210, y: c.p.y + Math.sin(a) * 210 });
      }
    },
  },
  fist: {
    // Puñetazo enorme sobre el jugador y, justo después, cuatro golpes donde suele esquivar.
    duration: 1.6,
    still: true,
    begin(c) {
      blast(c, c.p.x, c.p.y, 62, 1.1, 2.5, 'shadow');
      const offset = rand(c.w) * Math.PI;
      for (let i = 0; i < 4; i++) blast(c, ...polar(c.p.x, c.p.y, offset + (i * Math.PI) / 2, 105), 28, 1.5, 2, 'crack');
    },
  },

  rockfall: {
    // Desprendimiento: filas de rocas que caen una tras otra cruzando la posición del jugador, cada una con un hueco.
    duration: 2.4,
    begin(c) {
      const rows = 4 + Math.min(2, c.round);
      for (let k = 0; k < rows; k++) {
        const [rx, ry] = polar(c.p.x, c.p.y, c.toPlayer, (k - (rows - 1) / 2) * 40);
        const gap = Math.floor(rand(c.w) * 7);
        for (let i = 0; i < 7; i++) {
          if (i === gap) continue;
          blast(c, ...polar(rx, ry, c.toPlayer + Math.PI / 2, (i - 3) * 30), 15, 0.9 + k * 0.35, 2.2, 'shadow');
        }
      }
      emit(c.w, { type: 'shake', power: 3 });
    },
  },

  // ── Mago de las Sombras: copias, saltos y magia ──
  clones: {
    duration: 0.6,
    begin(c) {
      const count = 2 + Math.min(2, c.round);
      const def = copyOf(c.e, 'clone');
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + rand(c.w);
        spawnEnemy(c.w, def, ...polar(c.e.x, c.e.y, a, 70)).t1 = 1 + i * 0.4;
      }
      pulse(c, 40);
    },
  },
  blink: {
    duration: 0.6,
    begin(c) {
      // Solo se teletransporta si está fuera de la pantalla; a la vista, dispara desde donde está.
      relocateOffScreen(c.w, c.e);
      emit(c.w, { type: 'ring', x: c.e.x, y: c.e.y, radius: 30, color: c.color });
      ring(c, 6 + c.round, 50, rand(c.w) * Math.PI * 2, 'x_constellation');
    },
  },
  snipe: {
    // Tres descargas puntería: cada una apunta al jugador en el momento de disparar.
    duration: 1.7,
    still: true,
    tick(c, t, dt) {
      if (at(t, dt, 0.4) || at(t, dt, 0.9) || at(t, dt, 1.4))
        for (let i = -1; i <= 1; i++) shoot(c, c.toPlayer + i * 0.09, 100, 'x_mana');
      return undefined;
    },
  },
  thunder: {
    // Rayos en cadena: cada 0,35 s cae uno (con aviso) un poco por delante de donde va el jugador; quedarse quieto o
    // seguir recto castiga igual: hay que cambiar de rumbo.
    duration: 2.6,
    still: true,
    tick(c, t, dt) {
      if (t <= 0.35 * (6 + c.round) && every(t, dt, 0.35)) {
        const lead = c.p.moving ? 22 : 0;
        blast(c, c.p.x + c.p.dirX * lead, c.p.y + c.p.dirY * lead, 22, 0.7, 2.2, 'bolt');
      }
      return undefined;
    },
  },

  // ── Hidra del Pantano: cabezas, mordiscos y zambullidas ──
  heads: {
    duration: 0.6,
    begin(c) {
      const count = 2 + Math.min(2, c.round);
      const def = copyOf(c.e, 'head');
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + rand(c.w);
        spawnEnemy(c.w, def, ...polar(c.e.x, c.e.y, a, 70)).t1 = 1 + i * 0.4;
      }
      pulse(c, 40);
    },
  },
  lash: {
    // Tres latigazos de cuello seguidos, cada uno hacia donde está el jugador en ese instante.
    duration: 2,
    still: true,
    tick(c, t, dt) {
      if (at(t, dt, 0.1) || at(t, dt, 0.65) || at(t, dt, 1.2)) beam(c, c.toPlayer, 0.5, 0.25, 9, 270);
      return undefined;
    },
  },
  dive: {
    // Se sumerge y, si está fuera de la pantalla, emerge en su borde; a la vista no se mueve. Siempre suelta la onda.
    duration: 1.6,
    still: true,
    begin(c) {
      blast(c, c.p.x, c.p.y, 40, 1.1, 2.5, 'splash');
    },
    tick(c, t, dt) {
      if (at(t, dt, 1.1)) {
        relocateOffScreen(c.w, c.e);
        ring(c, 8 + c.round, 60, undefined, 'x_cataract');
        pulse(c, 36);
        emit(c.w, { type: 'shake', power: 5 });
      }
      return undefined;
    },
  },
  fangs: {
    // Cinco colmillos en estrella: cada uno una hilera de proyectiles a distinta velocidad.
    duration: 0.6,
    begin(c) {
      const offset = rand(c.w) * Math.PI * 2;
      for (let arm = 0; arm < 5; arm++) for (const speed of [45, 62, 80]) shoot(c, offset + (arm / 5) * Math.PI * 2, speed, 'x_stinger');
      pulse(c);
    },
  },

  // ── Señor de la Plaga: charcos, contagio y miasma ──
  pools: {
    duration: 0.6,
    begin(c) {
      const count = 3 + 2 * c.round;
      for (let i = 0; i < count; i++) {
        const [x, y] = i === 0 ? [c.p.x, c.p.y] : aroundPlayer(c, 30, 120);
        zone(c, x, y, 28, 0.9, 5.1);
      }
    },
  },
  infect: {
    // Contagio: las ratas brotan alrededor del jugador, no del jefe.
    duration: 0.8,
    begin(c) {
      const count = 4 + c.round;
      const offset = rand(c.w) * Math.PI;
      for (let i = 0; i < count; i++) {
        const [x, y] = polar(c.p.x, c.p.y, offset + (i / count) * Math.PI * 2, 110);
        spawnMinion(c, x, y);
        emit(c.w, { type: 'puff', x, y, color: c.color, count: 6 });
      }
    },
  },
  miasma: {
    // Una nube enorme de plaga sobre sí mismo: obliga a mantener la distancia.
    duration: 1.4,
    begin(c) {
      zone(c, c.e.x, c.e.y, 85, 0.9, 5, 0.9);
      pulse(c, 85);
    },
  },
  spores: {
    // Dos coronas de esporas, una lenta y otra rápida, entrelazadas.
    duration: 0.6,
    begin(c) {
      const offset = rand(c.w) * Math.PI;
      // La lenta tuerce a un lado y la rápida al otro: se cruzan en remolino.
      ring(c, 12, 38, offset, 'x_plague', 0.5);
      ring(c, 12, 70, offset + Math.PI / 12, 'x_plague', -0.35);
      pulse(c);
    },
  },

  // ── Caballero Espectral: espadas y estocadas ──
  sweep: {
    // Un rayo gira media vuelta alrededor del jefe; se avisa la dirección de salida.
    duration: 3,
    still: true,
    begin(c) {
      const steps = 16;
      const dir = rand(c.w) < 0.5 ? -1 : 1;
      const start = c.toPlayer - dir * (Math.PI / 2);
      for (let i = 0; i < steps; i++) beam(c, start + dir * i * (Math.PI / steps) * (1 + 0.15 * c.round), 0.8 + i * 0.12, 0.2);
    },
  },
  lunge: {
    // Doble estocada: cada embestida se avisa con una línea y la segunda corrige el rumbo.
    duration: 2.2,
    begin(c) {
      c.e.aim = c.toPlayer;
      beam(c, c.toPlayer, 0.6, 0.3, 7, 270);
    },
    tick(c, t, dt) {
      if (at(t, dt, 1.1)) {
        c.e.aim = c.toPlayer;
        beam(c, c.toPlayer, 0.6, 0.3, 7, 270);
      }
      const dashing = (t >= 0.6 && t < 0.9) || (t >= 1.7 && t < 2);
      const aim = c.e.aim ?? 0;
      return dashing ? [Math.cos(aim) * 900, Math.sin(aim) * 900] : [0, 0];
    },
  },
  swords: {
    // Espadas fantasma que aparecen a su alrededor y convergen sobre el jugador.
    duration: 2,
    still: true,
    tick(c, t, dt) {
      if (t <= 0.18 * (6 + c.round) && every(t, dt, 0.18)) {
        const from = aroundPlayer(c, 150, 150);
        shoot(c, Math.atan2(c.p.y - from[1], c.p.x - from[0]), 120, 'x_slash', { x: from[0], y: from[1] });
        emit(c.w, { type: 'puff', x: from[0], y: from[1], color: c.color, count: 4 });
      }
      return undefined;
    },
  },
  cross: {
    // Líneas que se cruzan justo donde está el jugador: hay que salir del cruce.
    duration: 0.6,
    begin(c) {
      const lines = 2 + Math.min(2, c.round);
      const offset = rand(c.w) * Math.PI;
      for (let i = 0; i < lines; i++) {
        const a = offset + (i / lines) * Math.PI;
        segment(c, ...polar(c.p.x, c.p.y, a, -320), ...polar(c.p.x, c.p.y, a, 320), 1, 0.5, 7);
      }
    },
  },

  gale: {
    // Vendaval: un viento fuerte empuja al jugador hacia un lado mientras le caen plumas cortantes desde barlovento.
    duration: 3,
    still: true,
    begin(c) {
      c.e.aim = rand(c.w) * Math.PI * 2;
      pulse(c, 60);
    },
    tick(c, t, dt) {
      const aim = c.e.aim ?? 0;
      const push = (38 + 8 * c.round) * dt;
      c.p.x += Math.cos(aim) * push;
      c.p.y += Math.sin(aim) * push;
      if (every(t, dt, 0.22)) {
        const [x, y] = polar(...polar(c.p.x, c.p.y, aim + Math.PI, 170), aim + Math.PI / 2, (rand(c.w) - 0.5) * 220);
        shoot(c, aim, 95, 'x_arrow', { x, y });
      }
      if (every(t, dt, 0.5)) emit(c.w, { type: 'puff', x: c.p.x - Math.cos(aim) * 30, y: c.p.y - Math.sin(aim) * 30, color: 0xffffff, count: 4 });
      return undefined;
    },
  },

  // ── Fauces del Abismo: gravedad, vórtices y tentáculos ──
  gravity: {
    // Atrae al jugador hacia sus fauces mientras suelta anillos lentos.
    duration: 3,
    still: true,
    begin(c) {
      pulse(c, 120);
    },
    tick(c, t, dt) {
      const dx = c.e.x - c.p.x;
      const dy = c.e.y - c.p.y;
      const d = Math.hypot(dx, dy) || 1;
      const pull = (40 + 10 * c.round) * dt;
      c.p.x += (dx / d) * pull;
      c.p.y += (dy / d) * pull;
      if (every(t, dt, 0.5)) ring(c, 10 + 2 * c.round, 55, undefined, 'x_eclipse', 0.7);
      return undefined;
    },
  },
  spiral: {
    // Brazos de disparos que giran (más brazos en cada vuelta), una tanda cada 0,1 s.
    duration: 2.2,
    still: true,
    begin(c) {
      c.e.aim = rand(c.w) * Math.PI * 2;
    },
    tick(c, t, dt) {
      if (every(t, dt, 0.1)) {
        const arms = 2 + Math.min(3, c.round);
        for (let i = 0; i < arms; i++) shoot(c, (c.e.aim ?? 0) + (i / arms) * Math.PI * 2, 55, 'x_orb');
        c.e.aim = (c.e.aim ?? 0) + 0.32;
      }
      return undefined;
    },
  },
  tentacles: {
    // Una estrella de rayos que gira un cuarto de vuelta barriendo el suelo.
    duration: 2.8,
    still: true,
    begin(c) {
      const arms = Math.min(6, 4 + c.round);
      const steps = 10;
      const dir = rand(c.w) < 0.5 ? -1 : 1;
      const offset = rand(c.w) * Math.PI * 2;
      for (let i = 0; i < steps; i++)
        for (let k = 0; k < arms; k++) beam(c, offset + (k / arms) * Math.PI * 2 + (dir * i * Math.PI) / 2 / steps, 0.8 + i * 0.15, 0.3, 7);
    },
  },

  // ── Tejedora del Tiempo: burbujas, relojes y ecos ──
  slow: {
    // Burbujas de tiempo: ralentizan mientras se pisan.
    duration: 0.5,
    begin(c) {
      const count = 3 + c.round;
      for (let i = 0; i < count; i++) {
        const [x, y] = i === 0 ? [c.p.x, c.p.y] : aroundPlayer(c, 40, 120);
        hazard(c.w, { kind: 'slow', x, y, radius: 40, at: c.w.time + 0.6, until: c.w.time + 7, damage: 0, color: c.color });
      }
    },
  },
  clockwork: {
    // Doce estallidos en círculo que se encienden como las horas de un reloj.
    duration: 3.4,
    begin(c) {
      const offset = rand(c.w) * Math.PI * 2;
      for (let i = 0; i < 12; i++) blast(c, ...polar(c.e.x, c.e.y, offset + (i / 12) * Math.PI * 2, 125), 26, 0.7 + i * 0.2);
    },
  },
  echo: {
    // Eco: cada 0,2 s marca donde está el jugador y estalla ahí poco después; castiga quedarse quieto.
    duration: 2.2,
    still: true,
    tick(c, t, dt) {
      if (t <= 2 && every(t, dt, 0.2)) blast(c, c.p.x, c.p.y, 24, 1.2, 2, 'closing');
      return undefined;
    },
  },
  rewind: {
    // Rebobina: tras dos segundos devuelve al jugador al punto donde estaba al empezar.
    duration: 2.2,
    still: true,
    begin(c) {
      c.e.tx = c.p.x;
      c.e.ty = c.p.y;
    },
    tick(c, t, dt) {
      const [x, y] = [c.e.tx ?? c.p.x, c.e.ty ?? c.p.y];
      if (every(t, dt, 0.3) && t < 2) emit(c.w, { type: 'ring', x, y, radius: 16, color: c.color });
      if (at(t, dt, 2)) {
        emit(c.w, { type: 'ring', x: c.p.x, y: c.p.y, radius: 20, color: c.color });
        [c.p.x, c.p.y] = [x, y];
        emit(c.w, { type: 'ring', x, y, radius: 26, color: c.color });
        emit(c.w, { type: 'shake', power: 4 });
      }
      return undefined;
    },
  },

  // ── Dragón del Eclipse: aliento, meteoros y fuego ──
  laser: {
    // Rayos avisados hacia el jugador y a sus lados; se disparan todos a la vez.
    duration: 1.5,
    still: true,
    begin(c) {
      const count = 3 + c.round;
      for (let i = 0; i < count; i++) beam(c, c.toPlayer + (i - (count - 1) / 2) * 0.45, 0.9, 0.5, 10, 340);
    },
  },
  meteors: {
    // Meteoros enormes que caen uno tras otro (el primero, justo encima del jugador).
    duration: 0.6,
    begin(c) {
      const count = Math.min(9, 5 + c.round);
      for (let i = 0; i < count; i++) {
        const [x, y] = i === 0 ? [c.p.x, c.p.y] : aroundPlayer(c, 25, 150);
        blast(c, x, y, 34, 0.9 + i * 0.22, 2.2, 'shadow');
      }
    },
  },
  flame: {
    // Llamarada: un chorro de fuego que barre de un lado a otro delante de él.
    duration: 2.2,
    still: true,
    tick(c, t, dt) {
      if (t <= 2 && every(t, dt, 0.07)) shoot(c, c.toPlayer + Math.sin(t * 2.6) * 0.8, 90, 'x_ashflame');
      return undefined;
    },
  },
  embers: {
    // Rescoldos: fuegos que arden un buen rato repartidos alrededor del jugador.
    duration: 0.6,
    begin(c) {
      const count = Math.min(14, 8 + 2 * c.round);
      for (let i = 0; i < count; i++) zone(c, ...aroundPlayer(c, 30, 170), 26, 0.8, 5.5, 0.8);
    },
  },

  phoenixdive: {
    // Fénix: cruza en picado por una línea avisada que pasa por el jugador y deja una estela ardiente a su paso.
    duration: 1.6,
    begin(c) {
      c.e.aim = c.toPlayer;
      c.e.tx = Math.hypot(c.p.x - c.e.x, c.p.y - c.e.y) * 2 + 80;
      beam(c, c.toPlayer, 0.7, 0.5, 12, c.e.tx);
    },
    tick(c, t, dt) {
      const aim = c.e.aim ?? 0;
      const diving = t >= 0.7 && t < 1.2;
      if (diving && every(t, dt, 0.08)) zone(c, c.e.x, c.e.y, 16, 0.1, 3, 0.7);
      if (c.round >= 1 && at(t, dt, 1.2)) ring(c, 10, 55, undefined, 'x_flare');
      const speed = (c.e.tx ?? 300) / 0.5;
      return diving ? [Math.cos(aim) * speed, Math.sin(aim) * speed] : [0, 0];
    },
  },
  rebirth: {
    // Fénix, una vez por combate al bajar del 30 % de vida: se convierte en un huevo ardiendo; si no se rompe a tiempo,
    // renace con vida (`hatchPhoenix`). No entra en la rotación: lo dispara `updateBoss` al cruzar el umbral.
    duration: 0,
    begin(c) {
      const egg = spawnEnemy(c.w, PHOENIX_EGG, c.e.x, c.e.y);
      egg.hp = egg.maxHp = c.e.maxHp * REBIRTH.eggHp;
      egg.t1 = REBIRTH.time;
      egg.ref = c.e.uid;
      c.e.ref = egg.uid;
      c.e.hidden = true;
      emit(c.w, { type: 'ring', x: c.e.x, y: c.e.y, radius: 50, color: c.color });
      emit(c.w, { type: 'puff', x: c.e.x, y: c.e.y, color: c.color, count: 16 });
      emit(c.w, { type: 'shake', power: 5 });
    },
  },
  lavafloor: {
    // Magmarca: el suelo entero se vuelve lava tres veces seguidas; solo se salva quien está dentro del círculo seguro
    // marcado (cada uno a un paso del anterior).
    duration: 3.6,
    begin(c) {
      let [x, y] = aroundPlayer(c, 40, 80);
      for (let k = 0; k < 3; k++) {
        hazard(c.w, { kind: 'ring', x, y, inner: 32, radius: LAVA_REACH, at: c.w.time + (1.4 + k) * c.warn, damage: c.dmg * 2, color: SAFE_COLOR, look: 'safe' });
        [x, y] = polar(x, y, rand(c.w) * Math.PI * 2, 50);
      }
      emit(c.w, { type: 'shake', power: 4 });
    },
  },

  // ── Jefes de escenario (content/enemies.ts): dos ataques cada uno ──
  roots: {
    // Roble Anciano: raíces que brotan en radios hacia el jugador; se esquivan en el centro o entre dos raíces.
    duration: 1.2,
    still: true,
    begin(c) {
      const offset = rand(c.w) * Math.PI * 2;
      for (let i = 0; i < 6; i++) {
        const a = offset + (i / 6) * Math.PI * 2;
        segment(c, ...polar(c.p.x, c.p.y, a, 105), ...polar(c.p.x, c.p.y, a, 28), 1, 0.4, 6);
      }
    },
  },
  acorn: {
    // Roble Anciano: una bellota enorme cae sobre el jugador y se parte en astillas.
    duration: 1.3,
    begin(c) {
      c.e.tx = c.p.x;
      c.e.ty = c.p.y;
      blast(c, c.p.x, c.p.y, 30, 1, 2, 'shadow');
    },
    tick(c, t, dt) {
      if (at(t, dt, 1)) {
        const from = { x: c.e.tx ?? c.p.x, y: c.e.ty ?? c.p.y };
        const offset = rand(c.w) * Math.PI;
        for (let i = 0; i < 8; i++) shoot(c, offset + (i / 8) * Math.PI * 2, 60, 'x_grain', from);
      }
      return undefined;
    },
  },
  bubbles: {
    // Rey del Pantano: burbujas lentísimas que quedan flotando como un campo de minas.
    duration: 0.6,
    begin(c) {
      for (let i = 0; i < 10; i++) shoot(c, rand(c.w) * Math.PI * 2, 18 + rand(c.w) * 16, 'x_bubble');
      pulse(c);
    },
  },
  tide: {
    // Rey del Pantano: una ola, una fila de proyectiles hombro con hombro que avanza hacia el jugador; se rodea.
    duration: 0.6,
    still: true,
    begin(c) {
      for (let i = -5; i <= 5; i++) {
        const [x, y] = polar(c.e.x, c.e.y, c.toPlayer + Math.PI / 2, i * 16);
        shoot(c, c.toPlayer, 55, 'x_cataract', { x, y });
      }
    },
  },
  corridor: {
    // Señor de los Huesos: dos filas de huesos encierran al jugador en un pasillo y luego cae otra por el centro.
    duration: 0.6,
    begin(c) {
      for (const side of [-28, 28, 0]) {
        const [x, y] = polar(c.p.x, c.p.y, c.toPlayer + Math.PI / 2, side);
        const center = side === 0;
        segment(c, ...polar(x, y, c.toPlayer, -200), ...polar(x, y, c.toPlayer, 200), center ? 1.5 : 1, center ? 0.4 : 0.9, 6);
      }
    },
  },
  prism: {
    // Titán de Cristal: dos rayos refractados en zigzag que se abren hacia el jugador.
    duration: 1.5,
    still: true,
    begin(c) {
      for (const bend of [-0.5, 0.5]) {
        let [x, y] = [c.e.x, c.e.y];
        for (let k = 0; k < 3; k++) {
          const [x2, y2] = polar(x, y, c.toPlayer + (k % 2 === 0 ? bend : -bend), 130);
          segment(c, x, y, x2, y2, 1, 0.4, 7);
          [x, y] = [x2, y2];
        }
      }
    },
  },
  shards: {
    // Titán de Cristal: cuatro cristales en rombo alrededor del jugador que estallan y lanzan esquirlas hacia fuera.
    duration: 1.3,
    begin(c) {
      c.e.tx = c.p.x;
      c.e.ty = c.p.y;
      c.e.aim = rand(c.w) * Math.PI;
      for (let i = 0; i < 4; i++) blast(c, ...polar(c.p.x, c.p.y, c.e.aim + (i * Math.PI) / 2, 50), 22, 1, 2, 'shard');
    },
    tick(c, t, dt) {
      if (at(t, dt, 1))
        for (let i = 0; i < 4; i++) {
          const a = (c.e.aim ?? 0) + (i * Math.PI) / 2;
          const [x, y] = polar(c.e.tx ?? c.p.x, c.e.ty ?? c.p.y, a, 50);
          for (const spread of [-0.35, 0, 0.35]) shoot(c, a + spread, 75, 'x_thorn', { x, y });
        }
      return undefined;
    },
  },
  firewall: {
    // Señor de la Ceniza: un muro de fuego entre él y el jugador que corta el paso unos segundos.
    duration: 0.6,
    begin(c) {
      const [mx, my] = [(c.e.x + c.p.x) / 2, (c.e.y + c.p.y) / 2];
      for (let i = -3; i <= 3; i++) zone(c, ...polar(mx, my, c.toPlayer + Math.PI / 2, i * 30), 18, 0.7, 5);
    },
  },
  eruption: {
    // Señor de la Ceniza: erupción en espiral, estallidos que se alejan de él girando.
    duration: 2,
    still: true,
    begin(c) {
      const offset = rand(c.w) * Math.PI * 2;
      for (let i = 0; i < 14; i++) blast(c, ...polar(c.e.x, c.e.y, offset + i * 0.7, 30 + i * 12), 22, 0.6 + i * 0.1, 2, 'column');
      emit(c.w, { type: 'shake', power: 4 });
    },
  },
  thornring: {
    // Silvaterra: un anillo de espinas lejos de ella que se cierra hacia su tronco, con un hueco por el que salir.
    duration: 0.6,
    begin(c) {
      const count = 24;
      const gap = Math.floor(rand(c.w) * count);
      for (let i = 0; i < count; i++) {
        if (Math.abs(i - gap) <= 1 || Math.abs(i - gap) >= count - 1) continue;
        const a = (i / count) * Math.PI * 2;
        shoot(c, a + Math.PI, 48 + 4 * c.round, 'x_thorn', { x: c.e.x + Math.cos(a) * 220, y: c.e.y + Math.sin(a) * 220 });
      }
      pulse(c, 40);
    },
  },

  // ── Fuego: géiseres y ríos de lava (Magmarca) ──
  geyser: {
    // Tres géiseres que persiguen al jugador: una columna avisada bajo sus pies y, al reventar, cinco gotas de magma
    // que salen girando en abanico.
    duration: 2.4,
    tick(c, t, dt) {
      const step = 0.6 * c.warn;
      for (let k = 0; k <= 3; k++) {
        if (!at(t, dt, 0.05 + k * step)) continue;
        if (k > 0) {
          const from = { x: c.e.tx ?? c.p.x, y: c.e.ty ?? c.p.y };
          const offset = rand(c.w) * Math.PI * 2;
          for (let i = 0; i < 5; i++) shoot(c, offset + (i / 5) * Math.PI * 2, 58, 'x_magma', from, k % 2 ? 1.1 : -1.1);
        }
        if (k < 3) {
          [c.e.tx, c.e.ty] = [c.p.x, c.p.y];
          blast(c, c.p.x, c.p.y, 26, 0.55, 2.2, 'column');
        }
      }
      return undefined;
    },
  },
  fissure: {
    // Ríos de lava: tres regueros que serpentean desde Magmarca hacia el jugador, charco a charco, y arden un rato.
    duration: 1.6,
    still: true,
    begin(c) {
      for (const bend of [-0.45, 0, 0.45]) {
        for (let i = 1; i <= 8; i++) {
          const a = c.toPlayer + bend + Math.sin(i * 1.3 + bend * 4) * 0.25;
          zone(c, ...polar(c.e.x, c.e.y, a, 24 + i * 26), 15, 0.5 + i * 0.09, 3.5, 0.8);
        }
      }
      emit(c.w, { type: 'shake', power: 3 });
    },
  },

  // ── Cuarzo: agujas en damero y rocas rodantes (Gólmorak) ──
  spire: {
    // Damero de agujas de cuarzo alrededor del jugador: primero caen las casillas de un color y luego las del otro;
    // hay que saltar a la casilla que ya cayó.
    duration: 2,
    begin(c) {
      const cell = 34;
      for (let gx = -2; gx <= 2; gx++)
        for (let gy = -2; gy <= 2; gy++) {
          const late = (gx + gy + 4) % 2;
          blast(c, c.p.x + gx * cell, c.p.y + gy * cell, 15, 0.9 + late * 0.7, 2, 'shard');
        }
    },
  },
  boulder: {
    // Rodadero: tres rocas enormes entran desde fuera de la pantalla por líneas avisadas que pasan cerca del jugador.
    duration: 1.2,
    begin(c) {
      // Las líneas se fijan ahora (centro y rumbo) y las rocas salen por ellas al acabar el aviso.
      c.e.aim = rand(c.w) * Math.PI * 2;
      [c.e.tx, c.e.ty] = [c.p.x, c.p.y];
      for (let i = 0; i < 3; i++) {
        const a = c.e.aim + (i * Math.PI * 2) / 3;
        guide(c, ...polar(c.p.x, c.p.y, a, 240), ...polar(c.p.x, c.p.y, a + Math.PI, 240), 0.8, 12);
      }
    },
    tick(c, t, dt) {
      if (at(t, dt, 0.8 * c.warn))
        for (let i = 0; i < 3; i++) {
          const a = (c.e.aim ?? 0) + (i * Math.PI * 2) / 3;
          const [sx, sy] = polar(c.e.tx ?? c.p.x, c.e.ty ?? c.p.y, a, 240);
          shoot(c, a + Math.PI, 110, 'x_slug', { x: sx, y: sy }).radius = 11;
        }
      return undefined;
    },
  },

  // ── Agua: aguacero (Leviaria) ──
  rain: {
    // Aguacero: gotas gordas caen alrededor del jugador (ondas que se abren en el suelo) y dejan charcos que frenan.
    duration: 2.2,
    tick(c, t, dt) {
      if (t <= 1.8 && every(t, dt, 0.15)) {
        const [x, y] = aroundPlayer(c, 0, 90);
        blast(c, x, y, 16, 0.6, 1.8, 'splash');
        hazard(c.w, { kind: 'slow', x, y, radius: 18, at: c.w.time + 0.6 * c.warn, until: c.w.time + 2.6 * c.warn, damage: 0, color: c.color });
      }
      return undefined;
    },
  },

  // ── Rayo: pararrayos y arco voltaico ──
  chain: {
    // Pararrayos: tres postes alrededor del jugador; el rayo salta de uno a otro cerrando un triángulo y luego cae en
    // los tres a la vez.
    duration: 1.8,
    still: true,
    begin(c) {
      const offset = rand(c.w) * Math.PI * 2;
      const posts = [0, 1, 2].map((i) => polar(c.p.x, c.p.y, offset + (i * Math.PI * 2) / 3, 60));
      posts.forEach(([x, y], i) => {
        const [x2, y2] = posts[(i + 1) % 3];
        segment(c, x, y, x2, y2, 0.7 + i * 0.2, 0.25, 6);
        blast(c, x, y, 20, 1.4, 2, 'bolt');
      });
    },
  },
  arc: {
    // Arco voltaico: dos bobinas a los lados del jugador; el arco entre ellas barre de un lado a otro.
    duration: 2.6,
    still: true,
    begin(c) {
      [c.e.tx, c.e.ty] = [c.p.x, c.p.y];
      c.e.aim = c.toPlayer;
    },
    tick(c, t, dt) {
      if (t <= 2.2 && every(t, dt, 0.2)) {
        const across = (c.e.aim ?? 0) + Math.PI / 2;
        const [mx, my] = polar(c.e.tx ?? c.p.x, c.e.ty ?? c.p.y, c.e.aim ?? 0, Math.sin(t * 2.4) * 70);
        segment(c, ...polar(mx, my, across, -110), ...polar(mx, my, across, 110), 0.45, 0.2, 6);
      }
      return undefined;
    },
  },

  // ── Viento: torbellinos, corrientes y tempestad ──
  cyclone: {
    // Torbellino de cuchillas de viento: tres brazos que salen torciendo su rumbo, como un remolino que se abre.
    duration: 1.6,
    still: true,
    begin(c) {
      c.e.aim = rand(c.w) * Math.PI * 2;
    },
    tick(c, t, dt) {
      if (t <= 1.2 && every(t, dt, 0.12)) {
        for (let i = 0; i < 3; i++) shoot(c, (c.e.aim ?? 0) + (i * Math.PI * 2) / 3, 70, 'x_vento', c.e, 1.3);
        c.e.aim = (c.e.aim ?? 0) + 0.18;
      }
      return undefined;
    },
  },
  downdraft: {
    // Corriente descendente: el aire se comprime en una fila de anillos que barre el campo y, al caer, empuja al jugador.
    duration: 2,
    begin(c) {
      const across = c.toPlayer + Math.PI / 2;
      for (let k = 0; k < 4; k++) {
        const [rx, ry] = polar(c.p.x, c.p.y, c.toPlayer, (k - 1.5) * 44);
        for (let i = -2; i <= 2; i++) blast(c, ...polar(rx, ry, across, i * 44), 20, 0.8 + k * 0.25, 1.8, 'closing');
      }
    },
    tick(c, t, dt) {
      if (at(t, dt, 1.55 * c.warn)) {
        c.p.kx = (c.p.kx ?? 0) + Math.cos(c.toPlayer) * 260;
        c.p.ky = (c.p.ky ?? 0) + Math.sin(c.toPlayer) * 260;
        emit(c.w, { type: 'puff', x: c.p.x, y: c.p.y, color: 0xffffff, count: 8 });
      }
      return undefined;
    },
  },
  tempest: {
    // Tempestad: cuatro tornados lentos entran por los lados y se curvan hacia el centro, barriendo el campo.
    duration: 1,
    begin(c) {
      const base = rand(c.w) * Math.PI * 2;
      for (let i = 0; i < 4; i++) {
        const a = base + (i * Math.PI) / 2;
        const from = polar(c.p.x, c.p.y, a, 230);
        shoot(c, a + Math.PI - 0.5, 45, 'x_tornado', { x: from[0], y: from[1] }, 0.35).radius = 9;
      }
      pulse(c, 50);
    },
  },
};

/**
 * Ataques de un jefe (de ciclo o de escenario). Devuelve la velocidad que debe llevar este paso, o null para que siga
 * persiguiendo al jugador como cualquier enemigo.
 */
export function updateBoss(w: World, e: Enemy, dt: number, toPlayer: number): [number, number] | null {
  const cycle = !!e.def.patterns;
  const round = cycle ? roundOf(w) : 0;
  const all = cycle ? patternsOf(e, round) : (e.def.attacks ?? []);
  // El renacer no va en la rotación: salta una sola vez al bajar del umbral.
  const patterns = all.filter((x) => x !== 'rebirth');
  if (patterns.length === 0) return null;
  if (e.hidden) {
    // Dentro del huevo: si lo rompen, sale tal cual (y tarda un poco en volver a atacar).
    const egg = w.enemies.find((x) => x.uid === e.ref);
    if (!egg || egg.dead) {
      e.hidden = false;
      e.state = 0;
      e.t1 = 1.5;
      emit(w, { type: 'puff', x: e.x, y: e.y, color: e.def.color ?? 0xffffff, count: 10 });
    }
    return [0, 0];
  }
  const enraged = round >= 1 && e.hp < e.maxHp * 0.5;
  // Jefe del escenario enfurecido (variedad): ataca más a menudo.
  const fury = e.variant === 'enraged' ? BOSS_VARIANTS.enraged.cooldown : 1;
  const cooldown = cycle ? Math.max(1, (BOSS_TUNING.cooldown / (1 + 0.15 * round)) * (enraged ? 0.7 : 1)) : BOSS_TUNING.stageCooldown * fury;
  const attack = ATTACKS[patterns[(e.pattern ?? 0) % patterns.length]];
  const warn = cycle ? 1 : BOSS_TUNING.stageWarn;
  const c: Ctx = { w, e, p: w.player, round, toPlayer, color: e.def.color ?? 0xffffff, dmg: e.damage * BOSS_TUNING.shot, warn };
  if (e.ref === undefined && e.hp < e.maxHp * REBIRTH.at && all.includes('rebirth')) {
    ATTACKS.rebirth.begin?.(c);
    e.state = 0;
    e.t1 = 0;
    return [0, 0];
  }

  if (e.state === 0) {
    e.t1 -= dt;
    if (e.t1 > 0) return null;
    e.state = 1;
    e.sub = attack.duration * warn;
    attack.begin?.(c);
  }

  e.sub = (e.sub ?? 0) - dt;
  // El reloj del ataque va más lento en la misma proporción que el aviso: lo que sale al estallar una zona sigue a tiempo.
  const velocity = attack.tick?.(c, attack.duration - e.sub / warn, dt / warn) ?? (attack.still ? ([0, 0] as [number, number]) : null);

  if (e.sub <= 0) {
    e.state = 0;
    e.pattern = (e.pattern ?? 0) + 1;
    e.t1 = cooldown;
  }
  return velocity;
}

/** Distancia de un punto a un segmento. */
function segmentDistance(px: number, py: number, h: Hazard) {
  const dx = (h.x2 ?? h.x) - h.x;
  const dy = (h.y2 ?? h.y) - h.y;
  const t = Math.max(0, Math.min(1, ((px - h.x) * dx + (py - h.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (h.x + dx * t), py - (h.y + dy * t));
}

/** Zonas de los ataques de los jefes: estallan al llegar su momento o actúan mientras duran. */
/** Impacto de un estallido o una onda, con el color y la forma de su aviso: polvo, salpicadura, chispas o llamas. */
function impact(w: World, h: Hazard) {
  const color = h.color ?? 0xff5a3c;
  emit(w, { type: 'ring', x: h.x, y: h.y, radius: h.radius, color });
  if ((h.kind ?? 'blast') === 'ring') return;
  switch (h.look) {
    case 'shadow':
    case 'crack':
      // Golpe contra el suelo: polvo del color de lo que cae y uno oscuro de tierra.
      emit(w, { type: 'puff', x: h.x, y: h.y, color, count: 6 });
      emit(w, { type: 'puff', x: h.x, y: h.y, color: 0x5a4a3a, count: 4 });
      break;
    case 'bolt':
    case 'column':
      // Descarga: un trazo de luz que baja del cielo (o sube del suelo) y chispas.
      emit(w, { type: 'line', x: h.x, y: h.y - 90, x2: h.x, y2: h.y, color });
      emit(w, { type: 'puff', x: h.x, y: h.y, color: 0xffffff, count: 4 });
      break;
    case 'splash':
      emit(w, { type: 'puff', x: h.x, y: h.y, color, count: 8 });
      emit(w, { type: 'ring', x: h.x, y: h.y, radius: h.radius * 1.4, color: 0xffffff });
      break;
    default:
      emit(w, { type: 'puff', x: h.x, y: h.y, color, count: 5 });
  }
}

export function updateHazards(w: World) {
  w.slowed = false;
  if (!w.hazards?.length) return;
  const p = w.player;
  let kept = 0;
  for (const h of w.hazards) {
    if (w.time < h.at) {
      w.hazards[kept++] = h;
      continue;
    }
    const d = Math.hypot(p.x - h.x, p.y - h.y);
    const kind = h.kind ?? 'blast';
    if (kind === 'blast' || kind === 'ring') {
      const hit = kind === 'blast' ? d < h.radius + 5 : d > (h.inner ?? 0) - 5 && d < h.radius + 5;
      if (hit) hurtPlayer(w, h.damage);
      if (h.look !== 'safe') impact(w, h);
      // Meteoritos: también aplastan a los enemigos (daño fijo, sin el del personaje); el impacto, a lo grande.
      if (h.enemyDamage) {
        const count = queryNear(h.x, h.y, h.radius);
        const targets = near.slice(0, count);
        for (const e of targets) if (e.def.ai !== 'boss') damageEnemy(w, e, h.enemyDamage / p.stats.might, -1, 0, 0, true);
        emit(w, { type: 'ring', x: h.x, y: h.y, radius: h.radius * 1.6, color: 0xffd25a });
        emit(w, { type: 'puff', x: h.x, y: h.y, color: h.color ?? 0xff8a3c, count: 16 });
        emit(w, { type: 'puff', x: h.x, y: h.y, color: 0x3a2a2a, count: 6 });
        emit(w, { type: 'death', x: h.x, y: h.y, size: 1 });
        emit(w, { type: 'shake', power: 2.5 });
      }
      continue;
    }
    if (w.time >= (h.until ?? h.at)) continue;
    w.hazards[kept++] = h;
    if (kind === 'slow') {
      if (d < h.radius) w.slowed = true;
    } else if (kind === 'zone') {
      if (d < h.radius) hurtPlayer(w, h.damage);
    } else if (segmentDistance(p.x, p.y, h) < h.radius + 4) hurtPlayer(w, h.damage);
  }
  w.hazards.length = kept;
}
