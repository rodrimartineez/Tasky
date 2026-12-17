import { describe, expect, it } from 'vitest';
import { ENEMY_BY_ID } from '../content/enemies';
import { WORLD_ENEMIES, WORLD_STAGES } from '../content/worlds';
import { WEAPONS } from '../content/weapons';
import { botPlay } from './bot';
import { championChance, damageEnemy, damageScale, hpScale, hurtPlayer, killEnemy, near, queryNear, RAMP, rebuildGrid, spawnEnemy, timeHpScale } from './core';
import { BASE_STATS, RUN_SECONDS, type RunConfig, type EnemyDef, type Stats, type World } from './types';
import { weaponStatsAt } from './upgrades';
import { chooseUpgrade, createWorld, FOE_AI, purgeItems, runResult, step, xpForLevel } from './world';

const DT = 1 / 60;
const config = (seed: number, stats: Stats = BASE_STATS, weapon = 'spark'): RunConfig => ({
  seed,
  level: 1,
  stage: WORLD_STAGES.fire,
  stats,
  startingWeapon: weapon,
  sprite: 'hero',
});

/** Perseguidor sencillo (los valores del antiguo «Brote», que ahora se embosca). */
const PLAIN: EnemyDef = { ...ENEMY_BY_ID.get('pl_larva')!, hp: 8, speed: 32, damage: 6, radius: 5 };

const play = (w: World, seconds: number) => botPlay(w, seconds, DT);

const finite = (w: World) =>
  [w.player.x, w.player.y, w.player.hp, ...w.enemies.flatMap((e) => [e.x, e.y, e.hp])].every(Number.isFinite);

describe('simulación', () => {
  it('Corazón volátil: los enemigos abatidos estallan y dañan a los de alrededor, sin reacción en cadena', () => {
    const w = createWorld(config(3, { ...BASE_STATS, volatile: 1 }));
    w.player.weapons = [];
    const slime = PLAIN;
    const victim = spawnEnemy(w, slime, w.player.x + 80, w.player.y);
    const neighbour = spawnEnemy(w, slime, w.player.x + 90, w.player.y);
    neighbour.hp = neighbour.maxHp = 1e6;
    killEnemy(w, victim);
    expect(w.volatile).toHaveLength(1);
    step(w, DT, 0, 0);
    expect(neighbour.hp).toBeLessThan(1e6);
    // Lo que abate un estallido no vuelve a estallar.
    neighbour.hp = 1;
    killEnemy(w, victim);
    step(w, DT, 0, 0);
    expect(neighbour.dead).toBe(true);
    expect(w.volatile ?? []).toHaveLength(0);
  });

  it('los enemigos no se montan encima del jugador: se quedan pegados a él', () => {
    const w = createWorld(config(3));
    const e = spawnEnemy(w, PLAIN, w.player.x, w.player.y);
    for (let i = 0; i < 120; i++) step(w, DT, 0, 0);
    expect(Math.hypot(e.x - w.player.x, e.y - w.player.y)).toBeGreaterThanOrEqual((e.radius + 5) * 0.85 - 0.01);
  });

  it('es determinista: misma semilla, misma partida', () => {
    const a = createWorld(config(7));
    const b = createWorld(config(7));
    play(a, 90);
    play(b, 90);
    expect(runResult(a)).toEqual(runResult(b));
    const c = createWorld(config(8));
    play(c, 90);
    expect(runResult(c)).not.toEqual(runResult(a));
  }, 60_000);

  it('una partida guardada como JSON y reanudada sigue exactamente igual', () => {
    const original = createWorld(config(11));
    play(original, 60);
    const resumed = JSON.parse(JSON.stringify({ ...original, fx: [] })) as World;
    original.fx = [];
    play(original, 60);
    play(resumed, 60);
    expect(runResult(resumed)).toEqual(runResult(original));
  });

  it('aparecen enemigos, se gana experiencia y se sube de nivel', () => {
    const w = createWorld(config(1));
    play(w, 120);
    expect(w.kills).toBeGreaterThan(20);
    expect(w.player.level).toBeGreaterThan(2);
    expect(finite(w)).toBe(true);
  });

  it('sin mejoras la partida acaba en muerte; un personaje muy mejorado sobrevive más y gana más oro', () => {
    // El nivel 1 se puede superar sin mejoras: la prueba usa una dureza mayor.
    const weak = createWorld({ ...config(3), difficultyScale: 6 });
    play(weak, RUN_SECONDS);
    expect(weak.phase).toBe('dead');
    expect(finite(weak)).toBe(true);
    const strong = createWorld({
      ...config(3, { ...BASE_STATS, might: 2.5, maxHp: 300, armor: 4, regen: 1.5, moveSpeed: 75 }),
      difficultyScale: 6,
    });
    play(strong, RUN_SECONDS);
    expect(strong.time).toBeGreaterThan(weak.time);
    expect(runResult(strong).kills).toBeGreaterThan(runResult(weak).kills);
  }, 60_000);

  it('al minuto 30 llega La Muerte, que acaba la partida sin remedio: el nivel queda superado', () => {
    const w = createWorld(config(2, { ...BASE_STATS, maxHp: 1e9, might: 50, revival: 3 }));
    w.time = RUN_SECONDS - 1;
    play(w, 20);
    expect(w.completed).toBe(true);
    expect(w.phase).toBe('dead');
    expect(w.player.stats.revival).toBe(0);
    const r = runResult(w);
    expect([r.won, r.completed]).toEqual([true, true]);
  });

  it('morir antes del minuto 30 no supera el nivel', () => {
    const w = createWorld({ ...config(3), difficultyScale: 6 });
    play(w, RUN_SECONDS);
    expect(w.phase).toBe('dead');
    const r = runResult(w);
    expect([r.won, r.completed]).toEqual([false, false]);
  }, 60_000);

  it('todas las armas funcionan como arma inicial', () => {
    for (const weapon of WEAPONS) {
      const w = createWorld(config(11, { ...BASE_STATS, maxHp: 1e6 }, weapon.id));
      let shielded = false;
      // Camina en línea recta hacia los enemigos (las armas direccionales disparan hacia donde se mira).
      for (let i = 0; i < 60 / DT && w.phase !== 'dead'; i++) {
        shielded ||= (w.player.shield ?? 0) > 0;
        if (w.phase === 'levelup')
          chooseUpgrade(
            w,
            Math.max(
              0,
              w.choices.findIndex((c) => c.kind !== 'purge'),
            ),
          );
        else if (w.phase === 'purge') purgeItems(w, [], []);
        else step(w, DT, 1, 0);
      }
      // El Laurel no hace daño: protege con su escudo.
      if (weapon.id === 'laurel') expect(shielded, weapon.name).toBe(true);
      else expect(w.player.weapons[0].dealt, weapon.name).toBeGreaterThan(0);
      expect(finite(w)).toBe(true);
    }
  }, 60_000);

  it('las armas tienen sus niveles y sus valores son válidos', () => {
    for (const weapon of WEAPONS) {
      expect(weapon.levels.length).toBeGreaterThanOrEqual(5);
      const max = weaponStatsAt(weapon, weapon.levels.length + 1);
      expect(max.cooldown).toBeGreaterThan(0.1);
      if (weapon.base.damage === 0) expect(max.cooldown, weapon.name).toBeLessThan(weapon.base.cooldown);
      // La Égida Espejo ya empieza con el daño del nivel máximo (sus mejoras dan espejos, empuje y tamaño).
      else if (weapon.id !== 'ricochet') expect(max.damage, weapon.name).toBeGreaterThan(weapon.base.damage);
    }
  });

  it('la experiencia por nivel siempre crece', () => {
    for (let level = 1; level < 80; level++) expect(xpForLevel(level + 1)).toBeGreaterThan(xpForLevel(level));
  });
});

describe('revivir', () => {
  it('con revivir se vuelve con media vida en lugar de morir, una vez por carga', () => {
    const w = createWorld(config(3, { ...BASE_STATS, revival: 1 }));
    w.player.hp = -5;
    step(w, DT, 0, 0);
    expect(w.phase).not.toBe('dead');
    expect(w.player.hp).toBe(BASE_STATS.maxHp * 0.5);
    expect(w.player.stats.revival).toBe(0);
    w.reviveFreeze = 0;
    w.player.hp = -5;
    step(w, DT, 0, 0);
    expect(w.phase).toBe('dead');
  });

  it('la invulnerabilidad de cada resurrección dura exactamente 3 s', () => {
    const w = createWorld(config(3, { ...BASE_STATS, revival: 1 }));
    w.player.hp = 0;
    step(w, DT, 0, 0);
    expect(w.player.hurtTimer).toBe(3);
    const hp = w.player.hp;
    for (let i = 0; i < 179; i++) {
      hurtPlayer(w, 10);
      expect(w.player.hp).toBe(hp);
      step(w, DT, 0, 0);
    }
    expect(w.player.hurtTimer).toBeGreaterThan(0);
    step(w, DT, 0, 0);
    expect(w.player.hurtTimer).toBe(0);
    hurtPlayer(w, 10);
    expect(w.player.hp).toBeLessThan(hp);
  });
});

describe('escalada dentro de la partida', () => {
  const at = (minute: number) => {
    const w = createWorld(config(3));
    w.time = minute * 60;
    return w;
  };

  it('la vida y el daño de los enemigos suben con los minutos sobre la base del nivel', () => {
    expect(timeHpScale(at(0))).toBe(1);
    // Exponencial: el mismo porcentaje cada minuto, ×12 de vida y ×2,6 de daño en el minuto 15.
    expect(timeHpScale(at(15))).toBeCloseTo(RAMP.hp.normal, 5);
    expect(timeHpScale(at(6)) / timeHpScale(at(5))).toBeCloseTo(timeHpScale(at(11)) / timeHpScale(at(10)), 5);
    expect(damageScale(at(15)) / damageScale(at(0))).toBeCloseTo(RAMP.damage, 5);
    // El nivel siguiente empieza más arriba y vuelve a escalar igual.
    const next = { ...at(0), config: { ...config(3), level: 2 } };
    expect(hpScale(next)).toBeGreaterThan(hpScale(at(0)));
  });

  it('los veteranos aparecen desde el minuto 2,5 y cada vez más, reforzados', () => {
    expect(championChance(at(2))).toBe(0);
    expect(championChance(at(7.5))).toBeGreaterThan(0);
    expect(championChance(at(15))).toBeCloseTo(RAMP.champion.share, 5);
    const w = at(12);
    const normal = spawnEnemy(w, PLAIN, 0, 0);
    const champion = spawnEnemy(w, PLAIN, 0, 0, false, true);
    expect(champion.champion).toBe(true);
    expect(champion.maxHp).toBeCloseTo(normal.maxHp * RAMP.champion.hp, 5);
    expect(champion.damage).toBeGreaterThan(normal.damage);
  });
});

describe('mecánicas propias de los enemigos', () => {
  /** Mundo sin armas ni apariciones, con el jugador inmortal y un enemigo de los mundos junto a él. */
  const lone = (id: string, dx: number, elite = false) => {
    const w = createWorld({ ...config(3, { ...BASE_STATS, maxHp: 1e9 }), stage: { ...WORLD_STAGES.fire, spawns: [], events: [], boss: 'none' } });
    w.player.weapons = [];
    const e = spawnEnemy(w, ENEMY_BY_ID.get(id)!, w.player.x + dx, w.player.y, elite);
    return { w, e };
  };
  const steps = (w: World, seconds: number, mx = 0, my = 0) => {
    for (let t = 0; t < seconds; t += DT) step(w, DT, mx, my);
  };

  it('la chispa de ceniza se para, avisa con un círculo y estalla sola', () => {
    const { w, e } = lone('f_cinder', 20);
    step(w, DT, 0, 0);
    expect(e.state).toBe(1);
    expect(w.hazards?.some((h) => (h.kind ?? 'blast') === 'blast' && h.at > w.time)).toBe(true);
    steps(w, FOE_AI.fuse + 0.1);
    expect(w.enemies.includes(e)).toBe(false);
    expect(w.player.hp).toBeLessThan(w.player.stats.maxHp);
  });

  it('la gotita y el escarabajo hoja se parten en dos crías al morir', () => {
    for (const [id, child] of [['wa_droplet', 'wa_dropling'], ['pl_beetle', 'pl_larva']]) {
      const { w, e } = lone(id, 80);
      killEnemy(w, e);
      expect(w.enemies.filter((x) => x.def.id === child), id).toHaveLength(2);
    }
  });

  it('oculto (tiburón sumergido, tortuga en su caparazón) no recibe daño ni lo encuentran las armas', () => {
    const shark = lone('wa_shark', 80, true);
    shark.e.t1 = 0;
    step(shark.w, DT, 0, 0);
    expect(shark.e.hidden).toBe(true);
    const hp = shark.e.hp;
    damageEnemy(shark.w, shark.e, 1000, -1, 0, 0, true);
    expect(shark.e.hp).toBe(hp);
    rebuildGrid(shark.w);
    queryNear(shark.e.x, shark.e.y, 30);
    expect(near.includes(shark.e)).toBe(false);

    const turtle = lone('wa_turtle', 80, true);
    step(turtle.w, DT, 0, 0);
    damageEnemy(turtle.w, turtle.e, turtle.e.maxHp * (FOE_AI.shellAt + 0.05), -1, 0, 0, true);
    step(turtle.w, DT, 0, 0);
    expect(turtle.e.hidden).toBe(true);
    steps(turtle.w, FOE_AI.shellTime + 0.1);
    expect(turtle.e.hidden).toBe(false);
  });

  it('la plumilla lanza plumas que vuelven, la nubecilla empuja y la planta carnívora atrae', () => {
    const feather = lone('wi_feather', 110);
    feather.e.t1 = 0;
    step(feather.w, DT, 0, 0);
    const shot = feather.w.projectiles.find((p) => p.back);
    expect(shot).toBeDefined();
    const vx0 = shot!.vx;
    steps(feather.w, 2.5);
    expect(Math.sign(shot!.vx)).toBe(-Math.sign(vx0));

    const puff = lone('wi_puff', 6);
    puff.e.t2 = 0;
    const x0 = puff.w.player.x;
    steps(puff.w, 0.3);
    expect(Math.abs(puff.w.player.x - x0)).toBeGreaterThan(15);

    const trap = lone('pl_flytrap', 100, true);
    steps(trap.w, 1);
    expect(trap.w.player.x).toBeGreaterThan(10);
  });

  it('todos los enemigos de los mundos juegan 20 s sin números inválidos; sus avisos y disparos no se repiten', () => {
    const classic: string[] = [];
    const shots = new Map<string, string>();
    for (const def of WORLD_ENEMIES.filter((d) => d.ai !== 'boss')) {
      const { w } = lone(def.id, 60, def.hp >= 100);
      for (let i = 0; i < 20 / DT; i++) {
        step(w, DT, Math.cos(i / 50), Math.sin(i / 70));
        for (const h of w.hazards ?? []) if ((h.kind ?? 'blast') === 'blast' && !h.look && !classic.includes(def.id)) classic.push(def.id);
        for (const p of w.projectiles) {
          if (p.kind !== 'enemyShot') continue;
          const key = `${p.sprite}:${p.color}:${p.curve ?? 0}`;
          expect(shots.get(key) ?? def.id, key).toBe(def.id);
          shots.set(key, def.id);
        }
      }
      expect(finite(w), def.id).toBe(true);
    }
    // Solo la chispa de ceniza avisa con el círculo clásico; los demás, con la forma de su elemento.
    expect(classic).toEqual(['f_cinder']);
  });
});
