import { describe, expect, it } from 'vitest';
import { CYCLE_BOSSES, CYCLE_BOSS_AT, cycleBossFor, isBossLevel, REAPER } from '../content/bosses';
import { ENEMIES } from '../content/enemies';
import { WITHERED_WOODS } from '../content/stages';
import { SPRITES } from '../sprites/data';
import { EGG, EGG_HATCH, patternsOf, reaperStrike, spawnCycleBoss } from './bosses';
import { damageEnemy, hpScale, spawnEnemy } from './core';
import { BASE_STATS, RUN_SECONDS, TIMELINE, type RunConfig, type World } from './types';
import { chooseUpgrade, createWorld, purgeItems, runResult, step } from './world';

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
    expect(stageBosses.map((b) => b.hp)).toEqual([15_000, 16_000, 17_000, 18_500, 20_000]);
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
    expect(elite.maxHp).toBeCloseTo(def.hp * 15 * hpScale(w));
  });

  it('guardan su vida final en la definición y no la vuelven a multiplicar al aparecer', () => {
    expect(CYCLE_BOSSES.map((b) => b.hp)).toEqual([48_000, 49_500, 54_000, 49_500, 52_500, 51_000, 52_500, 57_000, 54_000, 60_000]);
    const w = createWorld(bossLevel(7));
    spawnCycleBoss(w);
    const boss = bossOf(w)!;
    const def = CYCLE_BOSSES.find((b) => b.id === boss.def.id)!;
    expect(boss.maxHp / (def.hp * hpScale(w))).toBeCloseTo(1);
  });

  it('aparece en el minuto 20; sin vencerlo, llegar al 30 no supera el nivel', () => {
    const w = createWorld(bossLevel(7, { ...BASE_STATS, maxHp: 1e12, might: 0.001 }));
    w.time = CYCLE_BOSS_AT / TIMELINE - 1;
    run(w, 3);
    expect(w.cycleBoss).toBe(1);
    expect(bossOf(w)).toBeDefined();
    w.time = RUN_SECONDS - 1;
    run(w, 20);
    expect(runResult(w)).toMatchObject({ completed: true, won: false });
  });

  it('venciéndolo y llegando al 30, el nivel queda superado', () => {
    const w = createWorld(bossLevel(7, { ...BASE_STATS, maxHp: 1e12 }));
    w.time = CYCLE_BOSS_AT / TIMELINE - 1;
    run(w, 2);
    damageEnemy(w, bossOf(w)!, 1e15, 0, 0, 0);
    expect(w.cycleBoss).toBe(2);
    w.time = RUN_SECONDS - 1;
    run(w, 20);
    expect(runResult(w)).toMatchObject({ completed: true, won: true });
  });

  it('en vueltas posteriores son más duros y suman ataques nuevos', () => {
    const first = createWorld(bossLevel(7));
    const third = createWorld({ ...bossLevel(7), cycleBoss: { id: cycleBossFor(7)!.id, round: 2 } });
    for (const w of [first, third]) {
      w.time = CYCLE_BOSS_AT / TIMELINE - 1;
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
      w.time = CYCLE_BOSS_AT / TIMELINE - 1;
      run(w, 45);
      const boss = bossOf(w);
      expect(boss, `nivel ${level}`).toBeDefined();
      expect([boss!.x, boss!.y, boss!.hp, w.player.x, w.player.y].every(Number.isFinite), `nivel ${level}`).toBe(true);
    }
  }, 300_000);
});

describe('ataques propios de los jefes', () => {
  it('los 10 jefes usan sus ataques sin romper la partida y aparecen todas las mecánicas', () => {
    const kinds = new Set<string>();
    const spawned = new Set<string>();
    for (let k = 1; k <= 20; k++) {
      const w = createWorld(bossLevel(7 * k, { ...BASE_STATS, maxHp: 1e12 }));
      w.time = CYCLE_BOSS_AT / TIMELINE - 1;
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
