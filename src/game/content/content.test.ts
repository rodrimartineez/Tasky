import { FOE_ART } from '../foes/art';
import { describe, expect, it } from 'vitest';
import { botPlay, firstPick } from '../sim/bot';
import { BASE_STATS, MAX_PASSIVES, MAX_WEAPONS, type World } from '../sim/types';
import { createWorld } from '../sim/world';
import { SPRITES } from '../sprites/data';
import { CYCLE_BOSS_BY_ID, cycleBossFor } from './bosses';
import { ENEMY_BY_ID } from './enemies';
import { PASSIVES } from './passives';
import { islandLevel } from './island';
import { BEAST_HARDNESS, BOSS_HARDNESS, buildRunConfig } from './run';
import { WORLD_ENEMIES, WORLD_STAGES } from './worlds';
import { runHp } from '../sim/difficulty';
import { BEAST_ATTACKS, BEAST_EVOLUTIONS, WEAPON_BY_ID, WEAPONS } from './weapons';

const finite = (w: World) =>
  [w.player.x, w.player.y, w.player.hp, ...w.enemies.flatMap((e) => [e.x, e.y, e.hp])].every(Number.isFinite);

describe('contenido', () => {
  it('cada bestia empieza solo con su ataque propio (evolucionado si es adulta), más fuerte con forma y esencias', () => {
    const attacks = Object.values(BEAST_ATTACKS);
    expect(attacks).toHaveLength(6);
    expect(new Set(attacks.map((a) => a.name)).size).toBe(6);
    for (const [beast, def] of Object.entries(BEAST_ATTACKS)) {
      expect(SPRITES[def.icon], def.icon).toBeDefined();
      expect(WEAPONS.some((w) => w.id === def.id)).toBe(false);
      const world = createWorld(buildRunConfig(1, 'w_fire', {}, { beast }));
      expect(world.player.weapons.map((w) => [w.id, w.level, w.beast])).toEqual([[def.id, 1, true]]);
      const adult = createWorld(buildRunConfig(1, 'w_fire', {}, { beast, form: 'adulto' }));
      expect(adult.player.weapons[0].id).toBe(BEAST_EVOLUTIONS[beast].id);
    }
    const weak = createWorld(buildRunConfig(1, 'w_fire', {}, { beast: 'water' }));
    const strong = createWorld(buildRunConfig(1, 'w_fire', {}, { beast: 'water', form: 'joven' }));
    expect(strong.player.weapons[0].stats.damage / weak.player.weapons[0].stats.damage).toBeCloseTo(1.2);
  });

  it('cada mundo tiene 3 normales, 2 élites, jefe de nivel, de hito y del mundo, más fuertes en ese orden', () => {
    for (const stage of Object.values(WORLD_STAGES)) {
      const normals = [...new Set(stage.spawns.map((r) => r.enemy))].map((id) => ENEMY_BY_ID.get(id)!);
      const elites = [...new Set(stage.events.filter((e) => e.kind === 'elite').map((e) => e.enemy))].map((id) => ENEMY_BY_ID.get(id)!);
      const level = ENEMY_BY_ID.get(stage.boss)!;
      const milestone = CYCLE_BOSS_BY_ID.get(stage.cycleBoss!)!;
      const top = CYCLE_BOSS_BY_ID.get(stage.worldBoss!)!;
      expect(elites).toHaveLength(2);
      const small = normals.filter((e) => !elites.includes(e));
      expect(small).toHaveLength(3);
      for (const e of [...small, ...elites, level, milestone, top]) expect(FOE_ART[e.id], e.sprite).toBeDefined();
      expect(Math.max(...small.map((e) => e.hp))).toBeLessThan(Math.min(...elites.map((e) => e.hp)));
      expect(Math.max(...elites.map((e) => e.hp))).toBeLessThan(level.hp);
      expect(level.hp).toBeLessThan(milestone.hp);
      // El jefe del mundo sale en su vuelta 1 (+25 % de vida).
      expect(milestone.hp).toBeLessThan(top.hp * 1.25);
      // Jefe de hito en el 7, 14, 28…; el del mundo solo en el 21.
      expect(cycleBossFor(7, stage)?.id).toBe(milestone.id);
      expect(cycleBossFor(21, stage)).toEqual({ id: top.id, round: 1 });
      expect(cycleBossFor(28, stage)?.id).toBe(milestone.id);
      expect(cycleBossFor(22, stage)).toBeNull();
    }
  });

  it('cada enemigo normal o élite de los mundos tiene su mecánica propia, y las crías en que se parten existen', () => {
    const spawned = Object.values(WORLD_STAGES).flatMap((s) => [...s.spawns.map((r) => r.enemy), ...s.events.map((e) => e.enemy)]);
    const foes = [...new Set(spawned)].map((id) => ENEMY_BY_ID.get(id)!);
    expect(foes).toHaveLength(30);
    expect(new Set(foes.map((e) => e.ai)).size).toBe(30);
    const splits = WORLD_ENEMIES.filter((e) => e.splitsInto);
    expect(splits.map((e) => e.id).sort()).toEqual(['pl_beetle', 'wa_droplet']);
    for (const e of splits) expect(ENEMY_BY_ID.get(e.splitsInto!)!.hp, e.id).toBeLessThan(e.hp);
  });

  it('la dureza sube con el avance total, sin saltos entre mundos, y sigue subiendo en la Isla del Infinito', () => {
    const hp = (level: number, world: number) => runHp(buildRunConfig(level, 'w_fire', {}, { world }));
    const isle = (level: number) => runHp(buildRunConfig(1, 'w_fire', {}, { island: level, beast: 'fire' })) / (islandLevel(level).stage.hardness ?? 1);
    expect(hp(2, 0)).toBeGreaterThan(hp(1, 0));
    // El nivel 1 del segundo mundo sigue al 21 del primero, casi igual (el 21 es de jefe: se compara con el 20).
    expect(hp(1, 1) / hp(20, 0)).toBeGreaterThan(1);
    expect(hp(1, 1) / hp(20, 0)).toBeLessThan(1.05);
    // Del primer nivel al final del sexto mundo, ×3 aprox.; la isla sigue la curva.
    expect(hp(20, 5) / hp(1, 0)).toBeGreaterThan(2.5);
    expect(hp(20, 5) / hp(1, 0)).toBeLessThan(3.5);
    expect(isle(1)).toBeGreaterThan(hp(20, 5));
    expect(isle(999)).toBeGreaterThan(isle(500));
    // Los niveles con jefe se suavizan.
    expect(buildRunConfig(7, 'w_fire', {}).difficultyScale).toBe(BOSS_HARDNESS);
  });

  it('cada mundo y cada bestia ajustan la dureza (iguala lo que cuestan)', () => {
    expect(runHp(buildRunConfig(5, 'w_stone', {}, { beast: 'fire' })) / runHp(buildRunConfig(5, 'w_fire', {}, { beast: 'fire' }))).toBeCloseTo(
      WORLD_STAGES.stone.hardness!,
    );
    expect(runHp(buildRunConfig(5, 'w_fire', {}, { beast: 'stone' })) / runHp(buildRunConfig(5, 'w_fire', {}, { beast: 'fire' }))).toBeCloseTo(
      BEAST_HARDNESS.stone,
    );
  });

  it('hay 6 escenarios con enemigos, jefes y decoración que existen', () => {
    expect(Object.values(WORLD_STAGES)).toHaveLength(6);
    for (const stage of Object.values(WORLD_STAGES)) {
      for (const name of stage.props) expect(SPRITES[name], `${stage.name}: ${name}`).toBeDefined();
      for (const rule of stage.spawns) expect(ENEMY_BY_ID.has(rule.enemy), `${stage.name}: ${rule.enemy}`).toBe(true);
      expect(ENEMY_BY_ID.get(stage.boss)?.ai, `${stage.name}: jefe ${stage.boss}`).toBe('boss');
      for (const event of stage.events) expect(ENEMY_BY_ID.has(event.enemy), `${stage.name}: ${event.enemy}`).toBe(true);
      expect(stage.events.map((e) => e.at)).toEqual([...stage.events.map((e) => e.at)].sort((a, b) => a - b));
    }
  });

  it('todos los enemigos, armas y objetos tienen sprite', () => {
    for (const e of WORLD_ENEMIES) expect(FOE_ART[e.id], e.name).toBeDefined();
    for (const w of WEAPONS) expect(SPRITES[w.icon], w.name).toBeDefined();
    for (const p of PASSIVES) expect(SPRITES[p.icon], p.name).toBeDefined();
  });

  it('hay 4 huecos de armas y de pasivas y variedad de armas y pasivas', () => {
    expect(MAX_WEAPONS).toBe(4);
    expect(MAX_PASSIVES).toBe(4);
    expect(WEAPONS.length).toBeGreaterThanOrEqual(12);
    expect(PASSIVES.length).toBeGreaterThanOrEqual(10);
  });
});

describe('escenarios', () => {
  for (const stage of Object.values(WORLD_STAGES)) {
    it(`${stage.name}: 120 s de partida con el bot sin números inválidos`, () => {
      const stats = { ...BASE_STATS, maxHp: 1e5 };
      const w = createWorld({ seed: 5, level: 1, stage, stats, startingWeapon: 'spark', sprite: 'hero' });
      botPlay(w, 120);
      expect(w.time).toBeGreaterThanOrEqual(120);
      expect(w.kills).toBeGreaterThan(10);
      expect(finite(w)).toBe(true);
    }, 30_000);
  }

  it('los jefes de cada escenario aparecen a los 10 minutos', () => {
    for (const stage of Object.values(WORLD_STAGES)) {
      const w = createWorld({ seed: 9, level: 1, stage, stats: { ...BASE_STATS, maxHp: 1e9 }, startingWeapon: 'spark', sprite: 'hero' });
      w.time = 600 - 1;
      botPlay(w, 3);
      expect(w.bossAlive || w.kills > 0, stage.name).toBe(true);
      expect(
        w.enemies.some((e) => e.def.ai === 'boss'),
        stage.name,
      ).toBe(true);
      expect(finite(w)).toBe(true);
    }
  }, 30_000);
});

describe('equilibrio de armas', () => {
  // Daño de cada arma como inicial en 5 min con un personaje sin mejoras y casi inmortal: ninguna debe pasar de ~2× la mejor de las originales.
  const ORIGINAL = ['spark', 'lance', 'orbs', 'ember', 'storm', 'firewand'];
  const dealt = (weapon: string) => {
    const w = createWorld({
      seed: 21,
      level: 1,
      stage: WORLD_STAGES.fire,
      stats: { ...BASE_STATS, maxHp: 1e6 },
      startingWeapon: weapon,
      sprite: 'hero',
    });
    botPlay(w, 300, undefined, firstPick);
    // Si llega a evolucionar en estos 5 minutos, su daño incluye el de la evolución: solo cuenta que haga daño
    // (las evoluciones tienen su propia prueba en sim/builds.test.ts).
    const ws = w.player.weapons.find((x) => x.id === weapon || WEAPON_BY_ID.get(x.id)?.evolvedFrom === weapon);
    return { dealt: ws?.dealt ?? 0, evolved: ws?.id !== weapon };
  };

  // Margen ×2,25 (antes ×2): desde que las élites tienen ×10 de vida (12/11/2026) absorben más daño de las armas de
  // área, que ya no lo desperdician, y Nova sube a ~×2,2 en este total de 5 minutos.
  it('ninguna arma nueva supera 2,25 veces la mejor original', () => {
    // El Laurel (escudo) no hace daño.
    const results = new Map(WEAPONS.filter((w) => w.base.damage > 0).map((w) => [w.id, dealt(w.id)]));
    const best = Math.max(...ORIGINAL.map((id) => results.get(id)!.dealt));
    for (const [id, { dealt: d, evolved }] of results) {
      expect(d, id).toBeGreaterThan(0);
      if (!evolved) expect(d, id).toBeLessThan(best * 2.25);
    }
  }, 300_000);
});
