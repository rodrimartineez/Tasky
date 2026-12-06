import { describe, expect, it } from 'vitest';
import { ENEMY_BY_ID } from '../content/enemies';
import { WITHERED_WOODS } from '../content/stages';
import { WEAPONS } from '../content/weapons';
import { botPlay } from './bot';
import { championChance, damageScale, hpScale, hurtPlayer, killEnemy, RAMP, spawnEnemy, timeHpScale } from './core';
import { runDamage, runGold, runHp } from './difficulty';
import { BASE_STATS, RUN_SECONDS, type RunConfig, type Stats, type World } from './types';
import { weaponStatsAt } from './upgrades';
import { chooseUpgrade, createWorld, purgeItems, runResult, step, xpForLevel } from './world';

const DT = 1 / 60;
const config = (seed: number, stats: Stats = BASE_STATS, weapon = 'spark'): RunConfig => ({
  seed,
  level: 1,
  stage: WITHERED_WOODS,
  stats,
  startingWeapon: weapon,
  sprite: 'hero',
});

const play = (w: World, seconds: number) => botPlay(w, seconds, DT);

const finite = (w: World) =>
  [w.player.x, w.player.y, w.player.hp, w.gold, ...w.enemies.flatMap((e) => [e.x, e.y, e.hp])].every(Number.isFinite);

describe('simulación', () => {
  it('Corazón volátil: los enemigos abatidos estallan y dañan a los de alrededor, sin reacción en cadena', () => {
    const w = createWorld(config(3, { ...BASE_STATS, volatile: 1 }));
    w.player.weapons = [];
    const slime = ENEMY_BY_ID.get('slime')!;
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
    const e = spawnEnemy(w, ENEMY_BY_ID.get('slime')!, w.player.x, w.player.y);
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
    expect(runResult(strong).gold).toBeGreaterThan(runResult(weak).gold);
  }, 60_000);

  it('al minuto 30 llega La Muerte, que acaba la partida sin remedio: el nivel queda superado', () => {
    const w = createWorld(config(2, { ...BASE_STATS, maxHp: 1e9, might: 50, revival: 3 }));
    w.time = RUN_SECONDS - 1;
    play(w, 20);
    expect(w.completed).toBe(true);
    expect(w.phase).toBe('dead');
    expect(w.player.stats.revival).toBe(0);
    const r = runResult(w);
    expect([r.won, r.completed, r.mods]).toEqual([true, true, { infinite: false, mirror: false }]);
  });

  it('morir antes del minuto 30 no supera el nivel, pero el oro se conserva en el resultado', () => {
    const w = createWorld({ ...config(3), difficultyScale: 6 });
    play(w, RUN_SECONDS);
    expect(w.phase).toBe('dead');
    const r = runResult(w);
    expect([r.won, r.completed]).toEqual([false, false]);
    expect(r.gold).toBe(Math.floor(w.gold) + r.survivalBonus);
  }, 60_000);

  it('modo infinito: sin La Muerte, la partida sigue y siguen apareciendo enemigos; el minuto 30 supera el nivel', () => {
    const w = createWorld({ ...config(4, { ...BASE_STATS, maxHp: 1e12, might: 200 }), infinite: true });
    w.time = RUN_SECONDS - 1;
    play(w, 60);
    expect(w.phase).not.toBe('dead');
    expect(w.completed).toBeFalsy();
    expect(w.enemies.some((e) => e.def.ai === 'reaper')).toBe(false);
    expect(w.enemies.length).toBeGreaterThan(0);
    expect(runResult(w).won).toBe(true);
    const early = createWorld({ ...config(4), infinite: true });
    early.time = RUN_SECONDS - 5;
    expect(runResult(early).won).toBe(false);
  });

  it('modificador reflejo: vida y daño ×2 y doble de oro; llegar al minuto 15 supera el nivel; se combina con el infinito', () => {
    const mirror = createWorld({ ...config(5), mirror: true });
    expect(runHp(mirror.config)).toBeCloseTo(runHp(config(5)) * 2, 10);
    expect(runDamage(mirror.config)).toBeCloseTo(runDamage(config(5)) * 2, 10);
    expect(runGold(mirror.config)).toBeCloseTo(runGold(config(5)) * 2, 10);
    mirror.player.hp = mirror.player.stats.maxHp = 1e12;
    mirror.time = RUN_SECONDS - 1;
    play(mirror, 20);
    expect(runResult(mirror).completed).toBe(true);
    expect(runResult(mirror).won).toBe(true);
    const both = createWorld({ ...config(5), mirror: true, infinite: true });
    both.time = RUN_SECONDS;
    expect(runResult(both).mods).toEqual({ infinite: true, mirror: true });
    expect(runResult(both).won).toBe(true);
  });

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

describe('escalada dentro de la partida (Fase 8)', () => {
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
    const normal = spawnEnemy(w, ENEMY_BY_ID.get('slime')!, 0, 0);
    const champion = spawnEnemy(w, ENEMY_BY_ID.get('slime')!, 0, 0, false, true);
    expect(champion.champion).toBe(true);
    expect(champion.maxHp).toBeCloseTo(normal.maxHp * RAMP.champion.hp, 5);
    expect(champion.damage).toBeGreaterThan(normal.damage);
  });
});
