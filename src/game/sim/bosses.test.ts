import { describe, expect, it } from 'vitest';
import { CYCLE_BOSSES, CYCLE_BOSS_WINDOW, cycleBossFor, isBossLevel, REAPER } from '../content/bosses';
import { ENEMIES } from '../content/enemies';
import { WITHERED_WOODS } from '../content/stages';
import { SPRITES } from '../sprites/data';
import { EGG, EGG_HATCH, patternsOf, reaperStrike, spawnCycleBoss } from './bosses';
import { damageEnemy, ELITE_HP, hpScale, spawnEnemy } from './core';
import { BASE_STATS, RUN_SECONDS, type RunConfig, type World } from './types';
import { bossSchedule, chooseUpgrade, createWorld, MAP_BOSSES, mapBossCap, migrateWorld, purgeItems, runResult, step } from './world';

const DT = 1 / 60;
const run = (w: World, seconds: number) => {
  for (let i = 0; i < seconds / DT && w.phase !== 'dead'; i++) {
    if (w.phase === 'levelup')
      chooseUpgrade(
        w,
        Math.max(
          0,
          w.choices.findIndex((c) => c.kind !== 'purge'),
        ),
      );
    else if (w.phase === 'purge') purgeItems(w, [], []);
    else step(w, DT, Math.cos(i / 90), Math.sin(i / 90));
  }
};
const bossLevel = (level: number, stats = BASE_STATS): RunConfig => ({
  seed: 3,
  level,
  stage: WITHERED_WOODS,
  stats,
  startingWeapon: 'spark',
  sprite: 'hero',
  cycleBoss: cycleBossFor(level)!,
});
const bossOf = (w: World) => w.enemies.find((e) => e.def.patterns);

describe('jefes de ciclo', () => {
  it('cada 7 niveles hay un jefe; los 10 se alternan y luego vuelven con la vuelta siguiente', () => {
    expect([6, 7, 8, 13, 14].map(isBossLevel)).toEqual([false, true, false, false, true]);
    expect(CYCLE_BOSSES).toHaveLength(10);
    const ids = Array.from({ length: 10 }, (_, i) => cycleBossFor((i + 1) * 7)!.id);
    expect(new Set(ids).size).toBe(10);
    expect(cycleBossFor(77)).toEqual({ id: ids[0], round: 1 });
    expect(cycleBossFor(147)).toEqual({ id: ids[0], round: 2 });
    for (const b of CYCLE_BOSSES) expect(SPRITES[b.sprite], b.name).toBeDefined();
    expect(SPRITES.e_reaper).toBeDefined();
  });

  it('ningún ataque se repite entre jefes: los de ciclo tienen 3 + 1 avanzado y los de escenario, 2', () => {
    const stage = ENEMIES.filter((e) => e.ai === 'boss');
    const all = [...CYCLE_BOSSES, ...stage].flatMap((b) => [...(b.patterns ?? []), ...(b.advanced ?? []), ...(b.attacks ?? [])]);
    expect(new Set(all).size).toBe(all.length);
    for (const b of CYCLE_BOSSES) expect([b.patterns?.length, b.advanced?.length], b.name).toEqual([3, 1]);
    expect(stage).toHaveLength(5);
    for (const b of stage) expect(b.attacks?.length, b.name).toBe(2);
  });

  it('los jefes de escenario usan sus dos ataques sin valores inválidos', () => {
    const stageBosses = ENEMIES.filter((e) => e.ai === 'boss');
    expect(stageBosses.map((b) => b.hp)).toEqual([19_250, 20_500, 21_750, 23_500, 25_500]);
    for (const b of stageBosses) {
      const w = createWorld({ ...bossLevel(2, { ...BASE_STATS, maxHp: 1e12 }), cycleBoss: undefined });
      const boss = spawnEnemy(w, b, w.player.x + 120, w.player.y);
      expect(boss.maxHp).toBeCloseTo(b.hp * hpScale(w));
      run(w, 20);
      expect(boss.pattern ?? 0, b.name).toBeGreaterThanOrEqual(2);
      expect([boss.x, boss.y, w.player.x, w.player.y].every(Number.isFinite), b.name).toBe(true);
    }
  }, 120_000);

  it('las élites reciben su vida base reforzada, sin un multiplicador de dureza', () => {
    const w = createWorld({ ...bossLevel(2), cycleBoss: undefined });
    const def = ENEMIES.find((e) => e.id === 'slime')!;
    const elite = spawnEnemy(w, def, w.player.x + 120, w.player.y, true);
    expect(elite.maxHp).toBeCloseTo(def.hp * ELITE_HP * hpScale(w));
  });

  it('guardan su vida final en la definición y no la vuelven a multiplicar al aparecer', () => {
    expect(CYCLE_BOSSES.map((b) => b.hp)).toEqual([315_250, 326_500, 356_000, 326_500, 344_500, 336_500, 344_500, 375_500, 356_000, 395_000]);
    const w = createWorld(bossLevel(7));
    spawnCycleBoss(w);
    const boss = bossOf(w)!;
    const def = CYCLE_BOSSES.find((b) => b.id === boss.def.id)!;
    expect(boss.maxHp / (def.hp * hpScale(w))).toBeCloseTo(1);
  });

  /** Recoge el cofre del jefe de nivel (colocando al jugador encima). */
  const takeChest = (w: World) => {
    const chest = w.pickups.find((x) => x.kind === 'chest' && x.value === 3)!;
    w.player.x = chest.x;
    w.player.y = chest.y;
    run(w, 0.5);
  };

  it('aparece en su momento sorteado; sin vencerlo, La Muerte no llega y el nivel no se supera', () => {
    const w = createWorld(bossLevel(7, { ...BASE_STATS, maxHp: 1e12, might: 0.001 }));
    w.time = w.cycleBossAt! - 1;
    run(w, 3);
    expect(w.cycleBoss).toBe(1);
    expect(bossOf(w)).toBeDefined();
    w.time = RUN_SECONDS - 1;
    run(w, 20);
    expect(w.completed).toBeFalsy();
    expect(w.time).toBeGreaterThan(RUN_SECONDS);
    expect(runResult(w)).toMatchObject({ completed: false, won: false });
  }, 60_000);

  it('venciéndolo y abriendo su cofre (10.000–15.000 monedas), La Muerte llega en el minuto 15 y el nivel queda superado', () => {
    const w = createWorld(bossLevel(7, { ...BASE_STATS, maxHp: 1e12 }));
    w.time = w.cycleBossAt! - 1;
    run(w, 2);
    damageEnemy(w, bossOf(w)!, 1e15, 0, 0, 0);
    expect(w.cycleBoss).toBe(2);
    const gold = w.gold;
    takeChest(w);
    expect(w.gold - gold).toBeGreaterThanOrEqual(10_000);
    expect(w.gold - gold).toBeLessThanOrEqual(15_000 + 100); // + el oro suelto que se pueda recoger
    // Antes del minuto 15 no aparece nada.
    expect(w.completed).toBeFalsy();
    w.time = RUN_SECONDS - 1;
    run(w, 20);
    expect(runResult(w)).toMatchObject({ completed: true, won: true });
  });

  it('si el jefe cae después del minuto 15, La Muerte espera a que se abra su cofre', () => {
    const w = createWorld(bossLevel(7, { ...BASE_STATS, maxHp: 1e12 }));
    w.time = w.cycleBossAt! - 1;
    run(w, 2);
    w.time = RUN_SECONDS + 30;
    damageEnemy(w, bossOf(w)!, 1e15, 0, 0, 0);
    run(w, 1);
    expect(w.completed).toBeFalsy();
    takeChest(w);
    expect(w.completed).toBe(true);
  });

  it('en vueltas posteriores son más duros y suman ataques nuevos', () => {
    const first = createWorld(bossLevel(7));
    const third = createWorld({ ...bossLevel(7), cycleBoss: { id: cycleBossFor(7)!.id, round: 2 } });
    for (const w of [first, third]) {
      w.time = w.cycleBossAt! - 1;
      run(w, 2);
    }
    const a = bossOf(first)!;
    const b = bossOf(third)!;
    expect(b.maxHp).toBeGreaterThan(a.maxHp * 1.4);
    expect(patternsOf(b, 2).length).toBeGreaterThan(patternsOf(a, 0).length);
  });

  it('todos los jefes y sus ataques funcionan en todas las vueltas sin valores inválidos', () => {
    for (let i = 0; i < 30; i++) {
      const level = (i + 1) * 7;
      const w = createWorld(bossLevel(level, { ...BASE_STATS, maxHp: 1e12 }));
      w.time = w.cycleBossAt! - 1;
      run(w, 45);
      const boss = bossOf(w);
      expect(boss, `nivel ${level}`).toBeDefined();
      expect([boss!.x, boss!.y, boss!.hp, w.player.x, w.player.y].every(Number.isFinite), `nivel ${level}`).toBe(true);
    }
  }, 900_000);
});

describe('ataques propios de los jefes', () => {
  it('los 10 jefes usan sus ataques sin romper la partida y aparecen todas las mecánicas', () => {
    const kinds = new Set<string>();
    const spawned = new Set<string>();
    for (let k = 1; k <= 20; k++) {
      const w = createWorld(bossLevel(7 * k, { ...BASE_STATS, maxHp: 1e12 }));
      w.time = w.cycleBossAt! - 1;
      for (let s = 0; s < 45 && w.phase !== 'dead'; s++) {
        run(w, 1);
        for (const h of w.hazards ?? []) kinds.add(h.kind ?? 'blast');
        for (const e of w.enemies) spawned.add(e.def.id);
      }
      const p = w.player;
      expect([p.x, p.y, p.hp, ...w.enemies.map((e) => e.hp)].every(Number.isFinite)).toBe(true);
    }
    expect([...kinds].sort()).toEqual(['beam', 'blast', 'ring', 'slow', 'zone']);
    for (const id of ['egg', 'clone', 'head']) expect(spawned.has(id), id).toBe(true);
  }, 120_000);

  it('un huevo que no se rompe a tiempo eclosiona en esbirros', () => {
    const w = createWorld(bossLevel(14));
    const egg = spawnEnemy(w, EGG, w.player.x + 100, w.player.y);
    egg.t1 = 0.05;
    const before = w.enemies.length;
    for (let i = 0; i < 6; i++) step(w, DT, 0, 0);
    expect(w.enemies.includes(egg)).toBe(false);
    expect(w.enemies.length).toBeGreaterThanOrEqual(before - 1 + EGG_HATCH.minions);
  });
});

describe('La Muerte', () => {
  it('no puede atravesar la invulnerabilidad de una resurrección', () => {
    const w = createWorld({ ...bossLevel(2), cycleBoss: undefined, stats: { ...BASE_STATS, revival: 1 } });
    const e = spawnEnemy(w, REAPER, w.player.x + 100, w.player.y);
    e.t1 = 0;
    w.player.reviveTimer = 3;
    w.player.hurtTimer = 3;
    const hp = w.player.hp;

    expect(reaperStrike(w, e)).toBe(false);
    expect(w.player.hp).toBe(hp);
    expect(e.t1).toBe(0);
  });

  it('el primer tajo mata siempre, sin revivir y con regeneración muy alta', () => {
    const w = createWorld({ ...bossLevel(2), cycleBoss: undefined, stats: { ...BASE_STATS, maxHp: 500, revival: 2, regen: 1e6 } });
    w.time = RUN_SECONDS - 0.5;
    for (let i = 0; i < 60 / DT && w.phase !== 'dead'; i++) step(w, DT, 0, 0);
    expect(w.phase).toBe('dead');
    expect(runResult(w).won).toBe(true);
  });
});

describe('apariciones de los jefes al azar', () => {
  const seeds = Array.from({ length: 200 }, (_, i) => i * 7919 + 1);

  it('salen entre 4 y 7 jefes del escenario entre los minutos 2 y 14, sin un patrón fijo', () => {
    const schedules = seeds.map((seed) => bossSchedule(seed));
    for (const times of schedules) {
      expect(times.length).toBeGreaterThanOrEqual(MAP_BOSSES.count[0]);
      expect(times.length).toBeLessThanOrEqual(MAP_BOSSES.count[1]);
      expect(times).toEqual([...times].sort((a, b) => a - b));
      for (const t of times) expect(t >= 2 * 60 && t <= 14 * 60, `${t}`).toBe(true);
    }
    // Cada partida es distinta; antes del minuto 10 nunca coinciden dos, y después sí pueden salir casi a la vez.
    expect(new Set(schedules.map((t) => t.map(Math.round).join())).size).toBe(seeds.length);
    for (const times of schedules) {
      const early = times.filter((t) => t < MAP_BOSSES.early);
      early.slice(1).forEach((t, i) => expect(t - early[i]).toBeGreaterThanOrEqual(MAP_BOSSES.earlyGap));
    }
    const lateGaps = schedules.map((t) => t.filter((x) => x >= MAP_BOSSES.early)).filter((t) => t.length > 1);
    expect(lateGaps.some((t) => Math.min(...t.slice(1).map((x, i) => x - t[i])) < 15)).toBe(true);
    // La misma semilla repite los mismos momentos (partidas reproducibles).
    expect(bossSchedule(42)).toEqual(bossSchedule(42));
  });

  it('en la partida aparecen todos los jefes en sus momentos y nunca hay más de 3 vivos', () => {
    const w = createWorld({ ...bossLevel(1, { ...BASE_STATS, maxHp: 1e12 }), seed: 11 });
    const times = w.bossTimes!;
    expect(times.length).toBeGreaterThanOrEqual(MAP_BOSSES.count[0]);
    // Con todos vivos, el cuarto espera; al caer uno sale (los jefes se retiran de uno en uno cada 20 s).
    let step = 0;
    while (w.time < 14 * 60 + 2) {
      if (w.phase === 'levelup') chooseUpgrade(w, 0);
      run(w, 1);
      const bosses = w.enemies.filter((e) => !e.dead && e.def.ai === 'boss');
      expect(bosses.length).toBeLessThanOrEqual(MAP_BOSSES.maxAlive);
      if (++step % 20 === 0) bosses[0] && (bosses[0].dead = true);
      expect(w.bossesSpawned).toBeLessThanOrEqual(times.filter((t) => t <= w.time).length);
    }
    for (let i = 0; i < 12 && (w.bossesSpawned ?? 0) < times.length; i++) {
      w.enemies.filter((e) => e.def.ai === 'boss').forEach((e) => (e.dead = true));
      run(w, 1);
    }
    expect(w.bossesSpawned).toBe(times.length);
  }, 120_000);

  it('en el modo infinito, pasado el minuto 15 salen muchos más y hasta 3 a la vez', () => {
    for (const seed of seeds) {
      const times = bossSchedule(seed, 1);
      expect(times.length).toBeGreaterThanOrEqual(MAP_BOSSES.infinite.count[0]);
      expect(times.length).toBeLessThanOrEqual(MAP_BOSSES.infinite.count[1]);
      expect(times.every((t) => t >= RUN_SECONDS && t < 2 * RUN_SECONDS)).toBe(true);
    }
    const w = createWorld({ ...bossLevel(1), infinite: true });
    expect(mapBossCap(w)).toBe(MAP_BOSSES.maxAlive);
    w.time = RUN_SECONDS;
    expect(mapBossCap(w)).toBe(MAP_BOSSES.infinite.maxAlive);
    const normal = createWorld(bossLevel(1));
    normal.time = RUN_SECONDS;
    expect(mapBossCap(normal)).toBe(MAP_BOSSES.maxAlive);
  });

  it('el jefe de nivel aparece entre los minutos 9 y 12, en un momento distinto cada partida', () => {
    const times = seeds.map((seed) => createWorld({ ...bossLevel(7), seed }).cycleBossAt!);
    for (const t of times) expect(t >= CYCLE_BOSS_WINDOW.from && t <= CYCLE_BOSS_WINDOW.to, `${t}`).toBe(true);
    expect(new Set(times.map(Math.round)).size).toBeGreaterThan(100);
    expect(createWorld(bossLevel(1)).cycleBossAt).toBeUndefined();
  });

  it('una partida guardada con los jefes en las tablas se adapta sin repetir los que ya salieron', () => {
    const w = createWorld(bossLevel(7));
    const old = JSON.parse(JSON.stringify(w)) as World;
    // Así se guardaba antes: sin sorteo y con los jefes como eventos del escenario.
    delete old.bossTimes;
    delete old.bossesSpawned;
    delete old.cycleBossAt;
    old.time = 13 * 60;
    old.config = { ...old.config, stage: { ...WITHERED_WOODS, events: [...WITHERED_WOODS.events, { at: 1680, kind: 'elite', enemy: 'elder', count: 2 }] } };
    const m = migrateWorld(old);
    expect(m.config.stage).toBe(WITHERED_WOODS);
    expect(m.nextEvent).toBe(WITHERED_WOODS.events.filter((e) => e.at <= 13 * 60 * 2).length);
    expect(m.bossesSpawned).toBe(m.bossTimes!.filter((t) => t <= 13 * 60).length);
    expect(m.cycleBossAt).toBeGreaterThanOrEqual(13 * 60);
  });
});
