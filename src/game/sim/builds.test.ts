import { describe, expect, it } from 'vitest';
import { ENEMY_BY_ID } from '../content/enemies';
import { EVOLUTIONS, passiveLevelNeeded, type EvolutionDef } from '../content/evolutions';
import { PASSIVE_BY_ID, PASSIVES } from '../content/passives';
import { WITHERED_WOODS } from '../content/stages';
import { UPGRADE_BY_ID, withUpgrades } from '../content/upgrades';
import { maxLevelOf, TUNA_FORMS, WEAPON_BY_ID, WEAPONS } from '../content/weapons';
import { SPRITES } from '../sprites/data';
import { botPlay, firstPick } from './bot';
import { damageEnemy, hurtPlayer, rebuildGrid, spawnEnemy } from './core';
import { levelHp } from './difficulty';
import { BASE_STATS, MAX_WEAPONS, type Stats, type World } from './types';
import {
  applyChoice,
  banishChoice,
  buildComplete,
  CHEST,
  evolutionReady,
  newWeapon,
  openChest,
  OVERLEVEL,
  recomputeStats,
  rerollChoices,
  rollChoices,
  statsAt,
  WEAPON_LEVEL_CAP,
} from './upgrades';
import { enemyShot, GALE, RITE, updateWeapons } from './weapons';
import { chooseUpgrade, createWorld, migrateWorld, purgeItems, skipUpgrade, step, UPGRADE_GRACE } from './world';

const config = (weapon = 'spark', stats: Stats = BASE_STATS, seed = 1) => ({
  seed,
  level: 1,
  stage: WITHERED_WOODS,
  stats,
  startingWeapon: weapon,
  sprite: 'hero',
});

const tough = { ...BASE_STATS, maxHp: 1e6 };
const passive = (w: World, id: string, level = 1) => {
  applyChoice(w, { kind: 'passive', id, name: '', icon: '', level: 1, text: '' });
  w.player.passives.find((x) => x.id === id)!.level = level;
  recomputeStats(w);
};

function put(w: World, id: string, level = maxLevelOf(id)) {
  const ws = newWeapon(id);
  ws.level = level;
  ws.stats = statsAt(WEAPON_BY_ID.get(id)!, level);
  w.player.weapons.push(ws);
  return ws;
}

const passiveMax = (id: string) => PASSIVE_BY_ID.get(id)!.maxLevel;

/**
 * Partida con el arma base de una evolución en el hueco 1 (al nivel indicado) y todo lo que pide su receta salvo
 * `skip`: la otra arma de la fusión al máximo y las pasivas (al máximo si la receta lo pide).
 */
function recipeWorld(evo: EvolutionDef, skip?: string, level = maxLevelOf(evo.weapon), passiveLevel?: number): World {
  const w = createWorld(config(evo.weapon === 'spark' ? 'lance' : 'spark'));
  put(w, evo.weapon, level);
  if (evo.union && evo.union !== skip) put(w, evo.union);
  for (const id of evo.passives) if (id !== skip) passive(w, id, passiveLevel ?? passiveLevelNeeded(evo, passiveMax(id)));
  return w;
}

/** Pone la partida en una subida de nivel con opciones. */
function levelUp(w: World) {
  w.pendingLevels = 1;
  w.choices = rollChoices(w);
  w.phase = 'levelup';
}

const slime = () => ENEMY_BY_ID.get('slime')!;
function dummy(w: World, x: number, y: number) {
  const e = spawnEnemy(w, slime(), x, y);
  e.hp = e.maxHp = 1e6;
  e.speed = 0;
  return e;
}

describe('catálogo cerrado', () => {
  it('solo las armas, evoluciones y pasivas de la lista, cada arma con una única evolución', () => {
    const bases = ['whip', 'spark', 'lance', 'axe', 'boomerang', 'orbs', 'firewand', 'ember', 'cloud', 'ricochet', 'storm', 'pentagram', 'mana', 'clock', 'laurel', 'vento', 'victory', 'misspell', 'phaser', 'wraith', 'ammo', 'chain', 'quake', 'vortex', 'tuna1'];
    expect(WEAPONS.map((x) => x.id)).toEqual(bases);
    expect(TUNA_FORMS.map((x) => x.id)).toEqual(['tuna1', 'tuna2', 'tuna3', 'tuna4', 'tuna5', 'tuna6']);
    expect(EVOLUTIONS).toHaveLength(24);
    expect(PASSIVES).toHaveLength(19);
    for (const weapon of WEAPONS.filter((x) => x.id !== 'tuna1'))
      expect(
        EVOLUTIONS.filter((e) => e.weapon === weapon.id || e.union === weapon.id),
        weapon.name,
      ).toHaveLength(1);
  });

  it('cada pasiva sirve para al menos una evolución y las recetas son las de la referencia', () => {
    for (const p of PASSIVES) expect(EVOLUTIONS.some((e) => e.passives.includes(p.id)), p.name).toBe(true);
    const recipe = (id: string) => {
      const e = EVOLUTIONS.find((x) => x.def.id === id)!;
      return [e.weapon, ...(e.union ? [e.union] : []), ...e.passives, ...(e.maxed ? ['max'] : []), ...(e.level ? [`nivel ${e.level}`] : [])];
    };
    expect(recipe('galewhip')).toEqual(['whip', 'oakheart']);
    expect(recipe('constellation')).toEqual(['spark', 'hourglass']);
    expect(recipe('dawnlance')).toEqual(['lance', 'feather']);
    expect(recipe('deathspiral')).toEqual(['axe', 'lens']);
    expect(recipe('scythe')).toEqual(['boomerang', 'clover']);
    expect(recipe('eclipse')).toEqual(['orbs', 'candle']);
    expect(recipe('hellfire')).toEqual(['firewand', 'whetstone']);
    expect(recipe('pyre')).toEqual(['ember', 'herb']);
    expect(recipe('plague')).toEqual(['cloud', 'lodestone']);
    expect(recipe('luckyblades')).toEqual(['ricochet', 'scales']);
    expect(recipe('tempest')).toEqual(['storm', 'horn']);
    expect(recipe('fullmoon')).toEqual(['pentagram', 'tome']);
    expect(recipe('cataract')).toEqual(['mana', 'skull']);
    expect(recipe('eternal')).toEqual(['clock', 'silverring', 'goldring', 'max']);
    expect(recipe('thornmail')).toEqual(['laurel', 'medalleft', 'medalright', 'max']);
    expect(recipe('galedance')).toEqual(['vento', 'galewhip']);
    expect(recipe('sole')).toEqual(['victory', 'puzzlebox', 'max']);
    expect(recipe('muspell')).toEqual(['misspell', 'puzzlebox', 'max']);
    expect(recipe('photonstorm')).toEqual(['phaser', 'hourglass', 'max']);
    expect(recipe('legion')).toEqual(['wraith', 'tiramisu', 'max']);
    expect(recipe('gunastrophe')).toEqual(['ammo', 'feather', 'max']);
    // Armas propias de Tasky (27/11/2026), con pasivas que ya existían.
    expect(recipe('judgement')).toEqual(['chain', 'horn']);
    expect(recipe('sunquake')).toEqual(['quake', 'scales']);
    expect(recipe('eventhorizon')).toEqual(['vortex', 'lodestone']);
    for (const e of EVOLUTIONS) {
      expect(WEAPONS.some((x) => x.id === e.def.id), e.def.name).toBe(false);
      expect(WEAPON_BY_ID.get(e.def.id)).toBe(e.def);
      expect(e.def.evolvedFrom).toBe(e.weapon);
      expect(e.def.levels).toHaveLength(0);
    }
  });

  it('las armas, formas, evoluciones y pasivas tienen todos sus sprites', () => {
    const names = [
      ...EVOLUTIONS.flatMap((e) => [e.def.icon, e.def.proj ?? e.def.icon]),
      ...[...WEAPONS, ...TUNA_FORMS].map((w) => w.icon),
      ...PASSIVES.map((p) => p.icon),
      ...['stinger', 'die', 'magma', 'ram', 'grain', 'flametongue', 'mana', 'vento', 'victory', 'finisher', 'flare', 'ashflame', 'bullet', 'slug', 'tuna', 'bigtuna', 'goldtuna', 'tornado', 'bubble', 'flask'].map((n) => `x_${n}`),
      ...['w_penshin', 'w_miracle', 'u_reroll', 'u_banish'],
    ];
    for (const name of names) expect(SPRITES[name], name).toBeDefined();
  });
});

describe('evoluciones', () => {
  for (const evo of EVOLUTIONS) {
    const base = WEAPON_BY_ID.get(evo.weapon)!;
    const missing = [...(evo.union ? [evo.union] : []), ...evo.passives];
    it(`${base.name} → ${evo.def.name}, solo con nivel máximo y toda su receta`, () => {
      // Sin cualquiera de sus ingredientes, sin el nivel máximo o (si la receta lo pide) sin las pasivas al máximo, no evoluciona.
      const incomplete = [...missing.map((id) => recipeWorld(evo, id)), recipeWorld(evo, undefined, maxLevelOf(evo.weapon) - 1)];
      if (evo.maxed || evo.level) incomplete.push(recipeWorld(evo, undefined, undefined, 1));
      for (const w of incomplete) {
        expect(evolutionReady(w, w.player.weapons[1])).toBeNull();
        openChest(w);
        expect(w.player.weapons.map((x) => x.id)).not.toContain(evo.def.id);
        expect(w.chestRewards.every((r) => r.kind !== 'evolution')).toBe(true);
      }
      // Con todo, el siguiente cofre la sustituye en el mismo hueco; una fusión libera el hueco de la otra arma.
      const w = recipeWorld(evo);
      w.player.weapons[1].dealt = 123;
      expect(evolutionReady(w, w.player.weapons[1])).toBe(evo);
      openChest(w);
      const ids = w.player.weapons.map((x) => x.id);
      expect(w.chestRewards[0]).toMatchObject({ kind: 'evolution', id: evo.def.id, name: evo.def.name });
      expect(w.player.weapons[1].id).toBe(evo.def.id);
      expect(w.player.weapons[1].dealt).toBe(123);
      expect(ids).not.toContain(evo.weapon);
      if (evo.union) expect(ids).not.toContain(evo.union);
      expect(w.player.weapons).toHaveLength(2);
      expect(w.player.weapons[1].stats).toEqual(statsAt(evo.def, 1));
    });
  }

  it('las evoluciones no se ofrecen al subir de nivel, y sus armas base tampoco vuelven a salir', () => {
    const evolvedIds = new Set(EVOLUTIONS.map((e) => e.def.id));
    for (const evo of EVOLUTIONS) {
      const w = recipeWorld(evo);
      openChest(w);
      for (let i = 0; i < 40; i++) {
        w.player.passives.splice(1);
        const ids = rollChoices(w).map((c) => c.id);
        expect(ids.some((id) => evolvedIds.has(id)), evo.def.name).toBe(false);
        expect(ids, evo.def.name).not.toContain(evo.weapon);
        if (evo.union) expect(ids, evo.def.name).not.toContain(evo.union);
      }
      expect(w.player.weapons.length).toBeLessThan(MAX_WEAPONS);
    }
  });

  it('avisa en la opción que completa una evolución', () => {
    const many = (w: World) => Array.from({ length: 300 }, () => rollChoices(w)).flat();
    const wand = EVOLUTIONS.find((e) => e.weapon === 'spark')!;
    const choices = many(recipeWorld(wand, undefined, 7));
    expect(choices.find((c) => c.id === 'spark')).toMatchObject({ level: 8, evolves: wand.def.name });
    expect(choices.filter((c) => c.id !== 'spark').every((c) => !c.evolves)).toBe(true);
    // Pasiva nueva que completa la receta.
    expect(many(recipeWorld(wand, 'hourglass')).find((c) => c.id === 'hourglass')).toMatchObject({ level: 1, evolves: wand.def.name });
    // Receta que pide la pasiva al máximo: solo avisa el nivel que la completa.
    const photon = EVOLUTIONS.find((e) => e.def.id === 'photonstorm')!;
    expect(many(recipeWorld(photon, undefined, undefined, 3)).find((c) => c.id === 'hourglass')?.evolves).toBeUndefined();
    expect(many(recipeWorld(photon, undefined, undefined, 4)).find((c) => c.id === 'hourglass')).toMatchObject({ level: 5, evolves: photon.def.name });
    // Fusión: Brisa Errante al máximo con el Flagelo Carmesí.
    const gale = EVOLUTIONS.find((e) => e.def.id === 'galedance')!;
    expect(many(recipeWorld(gale, undefined, 7)).find((c) => c.id === 'vento')).toMatchObject({ level: 8, evolves: gale.def.name });
  });
});

describe('Bacalao Cambiante', () => {
  function evolveTuna(w: World, pick: string) {
    w.player.weapons[0].level = maxLevelOf(w.player.weapons[0].id);
    openChest(w);
    step(w, 1 / 60, 0, 0);
    expect(w.phase).toBe('levelup');
    const index = w.choices.findIndex((c) => c.id === pick);
    expect(index, pick).toBeGreaterThanOrEqual(0);
    chooseUpgrade(w, index);
  }

  it('evoluciona sin pasiva, desbloquea las formas en orden y hereda sus mejoras de nivel', () => {
    const w = createWorld(config('tuna1', tough));
    expect(evolutionReady(w, w.player.weapons[0])).toBeNull();
    w.player.weapons[0].level = 6;
    expect(evolutionReady(w, w.player.weapons[0])).not.toBeNull();
    openChest(w);
    step(w, 1 / 60, 0, 0);
    // Solo la primera forma y la siguiente; no se puede repetir ni descartar en esta pantalla.
    expect(w.choices.map((c) => c.id)).toEqual(['tuna1', 'tuna2']);
    expect(rerollChoices(w)).toBe(false);
    chooseUpgrade(w, 1);
    const ws = w.player.weapons[0];
    expect(ws).toMatchObject({ id: 'tuna2', level: 1, evos: 1 });
    // Bacalao Exprés al máximo: +60 de velocidad, +21 de daño y un bacalao más, que pasan a la nueva forma.
    expect(ws.stats.speed).toBeCloseTo(WEAPON_BY_ID.get('tuna2')!.base.speed + 60);
    expect(ws.stats.damage).toBe(WEAPON_BY_ID.get('tuna2')!.base.damage + 21);
    expect(ws.stats.amount).toBe(2);
    // Las formas se desbloquean de una en una; desde la sexta evolución, también el Milagro.
    for (const id of ['tuna3', 'tuna4', 'tuna5', 'tuna6']) evolveTuna(w, id);
    evolveTuna(w, 'tuna1');
    expect(w.player.weapons[0].evos).toBe(6);
    evolveTuna(w, 'miracle');
    expect(w.player.weapons[0]).toMatchObject({ id: 'miracle', forms: ['tuna1', 'tuna2', 'tuna3', 'tuna4', 'tuna5', 'tuna6'] });
  });

  it('cada forma ataca a su manera y el Milagro las usa todas a la vez', () => {
    const kinds: Record<string, string> = { tuna1: 'bolt', tuna2: 'critter', tuna3: 'leap', tuna4: 'meteor', tuna5: 'meteor', tuna6: 'lance' };
    for (const [id, kind] of Object.entries(kinds)) {
      const w = createWorld(config(id, tough));
      dummy(w, 40, 0);
      for (let i = 0; i < 60; i++) step(w, 1 / 60, 0, 0);
      expect(w.projectiles.some((p) => p.kind === kind) || w.player.weapons[0].dealt > 0, id).toBe(true);
    }
    const w = createWorld(config('tuna1', tough));
    Object.assign(w.player.weapons[0], { evos: 6, forms: ['tuna2', 'tuna6'] });
    w.pendingForms = [0];
    step(w, 1 / 60, 0, 0);
    chooseUpgrade(w, w.choices.findIndex((c) => c.id === 'miracle'));
    dummy(w, 30, 0);
    for (let i = 0; i < 120; i++) step(w, 1 / 60, 0, 0);
    expect(w.projectiles.some((p) => p.kind === 'critter')).toBe(true);
    expect(w.projectiles.some((p) => p.sprite === 'x_goldtuna')).toBe(true);
  });

  it('solo se ofrece una vez (en cualquier forma)', () => {
    const w = createWorld(config('tuna3'));
    for (let i = 0; i < 100; i++) expect(rollChoices(w).map((c) => c.id)).not.toContain('tuna1');
  });
});

describe('mecánicas propias de las armas', () => {
  const run = (w: World, seconds: number, mx = 0, my = 0) => {
    for (let i = 0; i < seconds * 60 && w.phase === 'playing'; i++) step(w, 1 / 60, mx, my);
  };

  it('el Flagelo azota en horizontal: no toca lo que está justo encima', () => {
    const w = createWorld(config('whip', tough));
    const side = dummy(w, 25, 0);
    const above = dummy(w, 0, -40);
    run(w, 1.2);
    expect(side.hp).toBeLessThan(side.maxHp);
    expect(above.hp).toBe(above.maxHp);
  });

  it('el Reloj de Escarcha detiene el tiempo en una esfera: congela y el daño recibido vuelve como eco al reanudarse', () => {
    const w = createWorld(config('clock', tough));
    const ws = w.player.weapons[0];
    ws.timer = 0;
    const inside = dummy(w, 30, 0);
    const outside = dummy(w, 200, 0);
    run(w, 0.2);
    expect(inside.freeze).toBeGreaterThan(0);
    expect(inside.echo).toBeDefined();
    expect(outside.hp).toBe(outside.maxHp);
    expect(outside.echo).toBeUndefined();
    // Daño de otra fuente durante la parada: al terminar, el eco devuelve parte de él.
    const before = inside.hp;
    damageEnemy(w, inside, 100, -1, 0, 0, true);
    const dealt = before - inside.hp;
    const stopped = inside.hp;
    run(w, ws.stats.duration + 0.3);
    expect(inside.echo).toBeUndefined();
    expect(stopped - inside.hp).toBeGreaterThan(dealt * 0.3);
    expect(stopped - inside.hp).toBeLessThan(dealt);
  });

  it('Fin de los Tiempos devuelve más eco, hace estallar a los congelados y cura', () => {
    const v = createWorld(config('spark', tough));
    v.player.weapons = [];
    const end = put(v, 'eternal');
    end.timer = 0;
    const target = dummy(v, 40, 0);
    const neighbour = dummy(v, 60, 0);
    v.player.hp = 10;
    run(v, 0.2);
    expect(target.echo).toBeDefined();
    const entry = neighbour.maxHp - neighbour.hp;
    damageEnemy(v, target, 100, -1, 0, 0, true);
    run(v, end.stats.duration + 0.4);
    // El vecino recibe el golpe de hielo al entrar y, al reanudarse, el estallido del eco del primero.
    expect(neighbour.maxHp - neighbour.hp).toBeGreaterThan(entry + 20);
    expect(v.player.hp).toBeGreaterThan(10);
  });

  it('Grimorio Eclipsado lanza los libros hacia fuera cada pocos segundos: estallan y dejan fuego sagrado', () => {
    const w = createWorld(config('spark', tough));
    w.player.weapons = [];
    const ws = put(w, 'eclipse');
    ws.timer = 0;
    run(w, 0.1);
    const books = () => w.projectiles.filter((q) => q.kind === 'orbit');
    expect(books().length).toBe(ws.stats.amount);
    const base = books()[0].orbitR;
    w.time = RITE.every * 2;
    let far = 0;
    for (let i = 0; i < 90; i++) {
      step(w, 1 / 60, 0, 0);
      for (const b of books()) far = Math.max(far, Math.hypot(b.x - w.player.x, b.y - w.player.y));
    }
    expect(far).toBeGreaterThan(base * 1.7);
    expect(w.projectiles.some((q) => q.kind === 'cloud')).toBe(true);
    expect(books().length).toBe(ws.stats.amount);
  });

  it('la Danza del Vendaval suelta un ciclón cada cierto número de tajos que golpea a todo lo que hay alrededor', () => {
    const w = createWorld(config('spark', tough));
    w.player.weapons = [];
    const ws = put(w, 'galedance');
    ws.step = GALE.every - 1;
    ws.timer = 0;
    const e = dummy(w, 0, 90);
    step(w, 1 / 60, 0, 0);
    expect(e.maxHp - e.hp).toBeGreaterThanOrEqual(ws.stats.damage * GALE.damage);
    expect(w.projectiles.filter((q) => q.kind === 'slash').length).toBeGreaterThanOrEqual(GALE.cuts);
  });

  it('la Égida Espejo devuelve los disparos enemigos convertidos en disparos propios', () => {
    const w = createWorld(config('ricochet', tough));
    w.player.weapons[0].timer = 0;
    step(w, 1 / 60, 0, 0);
    enemyShot(w, w.player.x + 60, w.player.y, Math.PI, 60, 10);
    run(w, 1);
    expect(w.player.hp).toBe(w.player.stats.maxHp);
    expect(w.projectiles.some((p) => p.kind === 'bolt' && p.weapon === 0)).toBe(true);
  });

  it('la Égida Espejo empuja una sola vez a quien la toca y después le deja cruzarla', () => {
    const w = createWorld(config('ricochet', tough));
    w.player.dirX = 1;
    w.player.dirY = 0;
    const e = spawnEnemy(w, slime(), w.player.x + 60, w.player.y);
    e.hp = e.maxHp = 1e6;
    w.player.weapons[0].timer = 0;
    let pushedAt = -1;
    let closest = Infinity;
    for (let i = 0; i < 60 * 8; i++) {
      step(w, 1 / 60, 0, 0);
      closest = Math.min(closest, Math.hypot(e.x - w.player.x, e.y - w.player.y));
      if (pushedAt < 0 && e.shoveT) pushedAt = w.time;
    }
    expect(pushedAt).toBeGreaterThan(0);
    expect(closest).toBeLessThan(20); // llegó hasta el jugador: no queda atrapado
  });

  /** Mide cuánto retrocede un enemigo parado contra el espejo al primer contacto. */
  function pushDistance(weapon: string, level: number, make: (w: World) => ReturnType<typeof spawnEnemy>) {
    const w = createWorld(config('spark', tough));
    w.player.weapons = [];
    const ws = put(w, weapon, level);
    ws.timer = 0;
    w.player.dirX = 1;
    w.player.dirY = 0;
    const e = make(w);
    e.speed = 0;
    e.hp = e.maxHp = 1e6;
    let start = -1;
    let far = 0;
    for (let i = 0; i < 90; i++) {
      step(w, 1 / 60, 0, 0);
      if (start < 0 && e.shoveT) start = Math.hypot(e.x - w.player.x, e.y - w.player.y);
      if (start >= 0) far = Math.max(far, Math.hypot(e.x - w.player.x, e.y - w.player.y) - start);
    }
    return { far, e };
  }

  it('Égida Espejo: el empuje se nota, mejora con los niveles y la evolución solo aparta un poco a un élite', () => {
    const at = (w: World) => ({ x: w.player.x + 28, y: w.player.y });
    const normal = (w: World) => spawnEnemy(w, slime(), at(w).x, at(w).y);
    const elite = (w: World) => spawnEnemy(w, ENEMY_BY_ID.get('shroom')!, at(w).x, at(w).y, true);
    const lvl1 = pushDistance('ricochet', 1, normal).far;
    const max = pushDistance('ricochet', maxLevelOf('ricochet'), normal).far;
    const eliteBase = pushDistance('ricochet', maxLevelOf('ricochet'), elite).far;
    const eliteEvo = pushDistance('luckyblades', 1, elite).far;
    expect(lvl1).toBeGreaterThan(20);
    expect(max).toBeGreaterThan(lvl1 * 1.4);
    expect(eliteBase).toBeGreaterThan(20);
    // El Bastión solo aparta un poco (lo justo para que los élites no entren al círculo).
    expect(eliteEvo).toBeGreaterThan(5);
    expect(eliteEvo).toBeLessThan(32);
  });

  it('Égida Espejo: corta la embestida de un élite, lo repele y no mueve a los jefes', () => {
    const w = createWorld(config('spark', tough));
    w.player.weapons = [];
    put(w, 'ricochet').timer = 0;
    w.player.dirX = 1;
    w.player.dirY = 0;
    const charger = spawnEnemy(w, ENEMY_BY_ID.get('shroom')!, w.player.x + 30, w.player.y, true);
    charger.hp = charger.maxHp = 1e6;
    charger.state = 2;
    charger.t1 = 5;
    charger.vx = -90;
    charger.vy = 0;
    const boss = spawnEnemy(w, slime(), w.player.x + 30, w.player.y + 4);
    boss.def = { ...boss.def, ai: 'boss', knockResist: 1 };
    boss.hp = boss.maxHp = 1e6;
    boss.speed = 0;
    const [bx, by] = [boss.x, boss.y];
    run(w, 0.3);
    expect(charger.state).not.toBe(2);
    expect(charger.x - w.player.x).toBeGreaterThan(30);
    expect([boss.x, boss.y]).toEqual([bx, by]);
  });

  it('Égida Espejo: el daño es el del nivel máximo desde el nivel 1 y las mejoras dan espejos (4), empuje y tamaño', () => {
    const def = WEAPON_BY_ID.get('ricochet')!;
    const [first, last] = [statsAt(def, 1), statsAt(def, maxLevelOf('ricochet'))];
    expect(first.damage).toBe(last.damage);
    expect(last.amount).toBe(4);
    expect(last.knockback).toBeGreaterThan(first.knockback);
    expect(last.area).toBeGreaterThan(first.area);
  });

  it('el Ariete Rúnico no mueve a los jefes, sí a los normales, y detiene la embestida de un enemigo', () => {
    const w = createWorld(config('axe', tough));
    w.player.weapons[0].timer = 0;
    const normal = dummy(w, w.player.x + 40, w.player.y + 6);
    normal.def = { ...normal.def, knockResist: 0 };
    const boss = dummy(w, w.player.x + 40, w.player.y - 30);
    boss.def = { ...boss.def, ai: 'boss', knockResist: 0 };
    const charger = spawnEnemy(w, ENEMY_BY_ID.get('shroom')!, w.player.x + 25, w.player.y + 3);
    charger.hp = charger.maxHp = 1e6;
    charger.state = 2;
    charger.t1 = 5;
    charger.vx = charger.vy = 0;
    const [bx, by] = [boss.x, boss.y];
    const nx = normal.x;
    run(w, 1.5);
    expect(normal.x).not.toBe(nx);
    expect([boss.x, boss.y]).toEqual([bx, by]);
    expect(charger.state).not.toBe(2);
  });

  it('ningún ataque del jugador parte los proyectiles de los enemigos, flechas incluidas (solo la Égida los refleja)', () => {
    const w = createWorld(config('spark', tough));
    dummy(w, w.player.x + 90, w.player.y);
    w.player.weapons[0].timer = 0;
    enemyShot(w, w.player.x + 45, w.player.y, Math.PI, 65, 10, 'x_arrow', true);
    const arrow = w.projectiles[w.projectiles.length - 1];
    run(w, 0.4);
    expect(arrow.dead).toBe(false);
    enemyShot(w, w.player.x + 45, w.player.y, Math.PI, 65, 10);
    const hard = w.projectiles[w.projectiles.length - 1];
    w.player.weapons[0].timer = 0;
    run(w, 0.3);
    expect(hard.dead).toBe(false);
  });

  it('un aguijón clavado frena los disparos enemigos que lo tocan', () => {
    const w = createWorld(config('lance', tough));
    w.player.weapons[0].timer = 0;
    run(w, 3);
    const sting = w.projectiles.find((q) => q.kind === 'sting' && q.total === 2 && !q.dead)!;
    enemyShot(w, sting.x, sting.y, 0, 0, 10, 'x_arrow', true);
    const arrow = w.projectiles[w.projectiles.length - 1];
    run(w, 0.05);
    expect(arrow.dead).toBe(true);
  });

  it('los Aguijones de Ámbar se siembran alrededor, se quedan clavados y estallan al tercer pinchazo', () => {
    const w = createWorld(config('lance', tough));
    w.player.weapons[0].timer = 0;
    run(w, 3);
    const planted = w.projectiles.filter((q) => q.kind === 'sting' && q.total === 2 && !q.dead);
    expect(planted.length).toBeGreaterThan(2);
    expect(planted.every((q) => q.vx === 0 && q.vy === 0)).toBe(true);
    // Un grupo que camina hacia el jugador acaba pinchado y, al acumularse, estalla sobre los vecinos.
    const walkers = Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2;
      const e = spawnEnemy(w, slime(), w.player.x + Math.cos(a) * 60, w.player.y + Math.sin(a) * 60);
      e.hp = e.maxHp = 1e6;
      return e;
    });
    run(w, 8);
    expect(walkers.filter((e) => e.hp < e.maxHp).length).toBeGreaterThan(3);
  });

  it('la Báculo Arcano rebota entre enemigos y gana daño con cada rebote', () => {
    const w = createWorld(config('spark', tough));
    const targets = [60, 100, 140].map((dx) => dummy(w, w.player.x + dx, w.player.y + (dx % 3)));
    w.player.weapons[0].timer = 0;
    run(w, 2.5);
    const dealt = targets.map((e) => e.maxHp - e.hp);
    expect(dealt.every((d) => d > 0)).toBe(true);
    expect(dealt[2]).toBeGreaterThan(dealt[0]);
  });

  it('la Báculo Celeste traza constelaciones y remata con una supernova', () => {
    const w = createWorld(config('spark', tough));
    w.player.weapons = [];
    put(w, 'constellation').timer = 0;
    const targets = Array.from({ length: 6 }, (_, i) => dummy(w, w.player.x + 50 + i * 28, w.player.y + (i % 2) * 14));
    let rays = 0;
    for (let i = 0; i < 60 * 3; i++) {
      step(w, 1 / 60, 0, 0);
      rays = Math.max(rays, w.projectiles.filter((q) => q.kind === 'ray').length);
    }
    expect(rays).toBeGreaterThan(0);
    expect(targets.filter((e) => e.hp < e.maxHp).length).toBe(6);
  });

  it('Munición Espantosa: las balas rebotan en los bordes de la pantalla y ganan daño', () => {
    const w = createWorld(config('ammo', tough));
    w.player.dirX = 1;
    w.player.dirY = 0;
    w.player.weapons[0].timer = 0;
    run(w, 0.05);
    const bullet = w.projectiles.find((q) => q.kind === 'bounce')!;
    const damage = bullet.damage;
    for (let i = 0; i < 60 * 2 && !bullet.dead; i++) step(w, 1 / 60, 0, 0);
    expect(bullet.damage).toBeGreaterThan(damage);
  });

  it('el Círculo Infernal prende a los enemigos, el fuego salta y el que muere ardiendo estalla', () => {
    const w = createWorld(config('spark', tough));
    w.player.weapons = [];
    put(w, 'muspell').timer = 0;
    w.player.dirX = 1;
    w.player.dirY = 0;
    const front = spawnEnemy(w, slime(), w.player.x + 40, w.player.y);
    front.hp = front.maxHp = 1e6;
    front.speed = 0;
    const next = spawnEnemy(w, slime(), w.player.x + 60, w.player.y);
    next.hp = next.maxHp = 1e6;
    next.speed = 0;
    // Un tercero débil junto a los otros: arde por contagio y su muerte desata la erupción.
    const weak = spawnEnemy(w, slime(), w.player.x + 50, w.player.y + 10);
    weak.hp = weak.maxHp = 20;
    weak.speed = 0;
    run(w, 3);
    expect(front.burn).toBeGreaterThan(0);
    expect(weak.dead).toBe(true);
    expect(next.maxHp - next.hp).toBeGreaterThan(0);
  });

  it('el Himno Estelar arrastra a los enemigos hacia su centro y al apagarse implosiona', () => {
    const w = createWorld(config('spark', tough));
    w.player.weapons = [];
    const ws = put(w, 'cataract');
    ws.timer = 0;
    const e = dummy(w, w.player.x + 70, w.player.y + 20);
    const boss = dummy(w, w.player.x - 70, w.player.y + 20);
    boss.def = { ...boss.def, ai: 'boss', knockResist: 1 };
    run(w, 1.5);
    expect(Math.abs(e.x - w.player.x)).toBeLessThan(60);
    expect(Math.abs(boss.x - w.player.x)).toBeCloseTo(70, 0);
    const column = w.projectiles.find((q) => q.kind === 'column')!;
    expect(column).toBeDefined();
    e.x = w.player.x;
    const before = e.hp;
    run(w, ws.stats.duration + 0.5);
    expect(before - e.hp).toBeGreaterThan(ws.stats.damage * 2);
  });

  it('la Tempestad Láser lanza una estrella de seis haces que golpea una vez y estalla en el centro', () => {
    const w = createWorld(config('spark', tough));
    w.player.weapons = [];
    put(w, 'photonstorm').timer = 0;
    const e = dummy(w, w.player.x + 60, w.player.y + 20);
    let rays = 0;
    for (let i = 0; i < 30; i++) {
      step(w, 1 / 60, 0, 0);
      rays = Math.max(rays, w.projectiles.filter((q) => q.kind === 'ray').length);
    }
    const ws = w.player.weapons[0];
    expect(rays).toBeGreaterThanOrEqual(6);
    expect(e.maxHp - e.hp).toBeGreaterThan(ws.stats.damage);
  });

  it('la Lluvia de Plomo divide las postas al rebotar en los bordes', () => {
    const w = createWorld(config('spark', tough));
    w.player.weapons = [];
    put(w, 'gunastrophe').timer = 0;
    w.player.dirX = 1;
    w.player.dirY = 0;
    run(w, 0.05);
    const start = w.projectiles.filter((q) => q.kind === 'bounce').length;
    expect(start).toBe(10);
    run(w, 1.8);
    expect(w.projectiles.filter((q) => q.kind === 'bounce' && q.total > 0).length).toBeGreaterThan(0);
  });

  it('el Ariete Rúnico embiste hacia el enemigo más cercano (aunque esté a la espalda), lo daña y lo aparta', () => {
    const w = createWorld(config('axe', tough));
    w.player.weapons[0].timer = 0;
    // El jugador mira a la derecha; el enemigo más cercano está a su espalda y otro, más lejos, delante.
    expect(w.player.dirX).toBeGreaterThan(0);
    const closest = dummy(w, w.player.x - 50, w.player.y + 4);
    const farther = dummy(w, w.player.x + 140, w.player.y + 4);
    closest.def = { ...closest.def, knockResist: 0 };
    const [x0, y0] = [closest.x, closest.y];
    run(w, 1.2);
    expect(closest.hp).toBeLessThan(closest.maxHp);
    expect(closest.x).toBeLessThan(x0);
    expect(Math.abs(closest.y - y0)).toBeGreaterThan(1); // apartado hacia un lado
    expect(farther.hp).toBe(farther.maxHp);
  });

  it('el Oráculo hace estallar en luz cada carga del Corona de Olivo que se rompe; con otro personaje, el Corona de Olivo no daña', () => {
    for (const shieldBurst of [true, false]) {
      const w = createWorld({ ...config('laurel'), shieldBurst });
      w.player.weapons[0].timer = 0;
      run(w, 0.1);
      expect(w.player.shield).toBeGreaterThanOrEqual(1);
      const close = dummy(w, w.player.x + 20, w.player.y);
      rebuildGrid(w);
      hurtPlayer(w, 10);
      expect(close.hp < close.maxHp, `shieldBurst=${shieldBurst}`).toBe(shieldBurst);
      expect(w.player.hp).toBe(w.player.stats.maxHp);
    }
  });

  it('los Dados del Destino caen sobre un enemigo y sacan una cara del 1 al 6', () => {
    const w = createWorld(config('boomerang', tough));
    w.player.weapons[0].timer = 0;
    const target = dummy(w, w.player.x + 70, w.player.y);
    let faces = 0;
    for (let i = 0; i < 60; i++) {
      step(w, 1 / 60, 0, 0);
      for (const p of w.projectiles) if (p.kind === 'die' && p.orbitR >= 1 && p.orbitR <= 6) faces++;
    }
    expect(faces).toBeGreaterThan(0);
    expect(target.hp).toBeLessThan(target.maxHp);
  });

  it('la Mecha Detonante prende el rastro que deja al andar; quieto, suelta un barril a sus pies', () => {
    const walk = createWorld(config('firewand', tough));
    const start = dummy(walk, walk.player.x + 4, walk.player.y + 5);
    run(walk, 3, 1, 0);
    expect(start.hp).toBeLessThan(start.maxHp);
    const still = createWorld(config('firewand', tough));
    still.player.weapons[0].timer = 0;
    const feet = dummy(still, still.player.x + 12, still.player.y);
    run(still, 0.2);
    expect(feet.hp).toBeLessThan(feet.maxHp);
  });

  it('el Corona de Olivo absorbe golpes enteros con sus cargas y el Sudario limita el daño y devuelve el golpe', () => {
    const w = createWorld(config('laurel'));
    w.player.weapons[0].timer = 0;
    step(w, 1 / 60, 0, 0);
    expect(w.player.shield).toBe(1);
    const hp = w.player.hp;
    hurt(w, 30);
    expect(w.player.hp).toBe(hp);
    expect(w.player.shield).toBe(0);

    const v = createWorld(config('spark'));
    put(v, 'thornmail');
    const e = dummy(v, 25, 0);
    v.player.shield = 0;
    const before = v.player.hp;
    hurt(v, 50);
    expect(before - v.player.hp).toBe(8);
    v.player.shield = 1;
    v.player.hurtTimer = 0;
    hurt(v, 50);
    expect(e.hp).toBeLessThan(e.maxHp);
  });

  it('al romperse una carga, el Corona de Olivo aparta y aturde a los enemigos, y recupera cargas con las bajas', () => {
    const w = createWorld(config('laurel'));
    const ws = w.player.weapons[0];
    ws.timer = 999;
    w.player.shield = 1;
    const e = dummy(w, w.player.x + 20, w.player.y);
    e.def = { ...e.def, knockResist: 0 };
    rebuildGrid(w);
    hurtPlayer(w, 10);
    expect(w.player.shield).toBe(0);
    expect(e.freeze).toBeGreaterThan(0);
    expect(e.kx).toBeGreaterThan(0);
    expect(e.hp).toBe(e.maxHp);
    step(w, 1 / 60, 0, 0);
    w.kills += ws.stats.speed;
    step(w, 1 / 60, 0, 0);
    expect(w.player.shield).toBe(1);
  });

  it('la Hoja Triunfal contraataca al recibir un golpe', () => {
    const w = createWorld(config('victory'));
    w.player.weapons[0].timer = 99;
    const e = dummy(w, 20, 0);
    hurt(w, 5);
    step(w, 1 / 60, 0, 0);
    expect(e.hp).toBeLessThan(e.maxHp);
  });

  it('el Himno Estelar ralentiza para siempre (hasta un 20 %)', () => {
    const w = createWorld(config('spark', tough));
    put(w, 'cataract').timer = 0;
    const e = dummy(w, 5, 0);
    run(w, 30);
    expect(e.sap).toBeLessThan(1);
    expect(e.sap).toBeGreaterThanOrEqual(0.2);
  });

  it('el Láser Pulsante dispara cuatro haces por proyectil', () => {
    const v = createWorld(config('phaser', tough));
    dummy(v, 60, 0);
    v.player.weapons[0].timer = 0;
    run(v, 0.5);
    expect(v.player.weapons[0].step).toBe(4);
  });

  it('la Respuesta Definitiva vuelve intocable al jugador mientras dura', () => {
    const w = createWorld(config('spark', tough));
    put(w, 'sole').timer = 0;
    step(w, 1 / 60, 0, 0);
    expect(w.player.hurtTimer).toBeGreaterThan(9);
    expect(w.projectiles.some((p) => p.kind === 'galaxy')).toBe(true);
  });

  it('el Brisa Errante ataca más a menudo mientras se camina', () => {
    const count = (moving: boolean) => {
      const w = createWorld(config('vento', tough));
      for (let i = 0; i < 600; i++) step(w, 1 / 60, moving ? 1 : 0, 0);
      return w.player.weapons[0].step ?? 0;
    };
    expect(count(true)).toBeGreaterThan(count(false) * 1.5);
  });
});

/** Golpe directo al jugador (como el contacto de un enemigo). */
function hurt(w: World, amount: number, reset = true) {
  if (reset) w.player.hurtTimer = 0;
  // hurtPlayer vive en core; se usa a través de un disparo enemigo que toca al jugador.
  w.projectiles.push({ kind: 'enemyShot', sprite: 'x_thorn', weapon: -1, x: w.player.x, y: w.player.y, vx: 0, vy: 0, damage: amount, radius: 3, life: 1, pierce: 1, knockback: 0, angle: 0, orbitR: 0, sx: 0, sy: 0, tx: 0, ty: 0, total: 1, hit: [], dead: false });
  step(w, 1 / 600, 0, 0);
}

describe('pasivas, inmunidad y partidas guardadas', () => {
  it('el Pastel de Miel da resurrecciones que no vuelven al coger otra pasiva', () => {
    const w = createWorld(config('spark'));
    passive(w, 'tiramisu');
    expect(w.player.stats.revival).toBe(1);
    w.player.hp = 0;
    step(w, 1 / 60, 0, 0);
    expect(w.phase).toBe('playing');
    expect(w.player.hp).toBe(w.player.stats.maxHp / 2);
    expect(w.player.stats.revival).toBe(0);
    passive(w, 'whetstone');
    expect(w.player.stats.revival).toBe(0);
    // El segundo nivel da otra.
    passive(w, 'tiramisu', 2);
    expect(w.player.stats.revival).toBe(1);
  });

  it('el Pastel de Miel pausa la acción al revivir, da 3 s de inmunidad y se agota con la segunda resurrección', () => {
    const w = createWorld(config('spark'));
    passive(w, 'tiramisu');
    passive(w, 'tiramisu', 2);
    expect(w.player.stats.revival).toBe(2);
    w.player.hp = 0;
    step(w, 1 / 60, 0, 0);
    expect(w.reviveFreeze).toBeGreaterThan(0);
    expect(w.player.hurtTimer).toBe(3);
    const t = w.time;
    step(w, 1 / 60, 0, 0);
    expect(w.time).toBe(t); // pausa: la simulación no avanza
    expect(w.player.passives.some((x) => x.id === 'tiramisu')).toBe(true);
    w.reviveFreeze = 0;
    w.player.hp = 0;
    step(w, 1 / 60, 0, 0);
    expect(w.phase).toBe('playing');
    expect(w.player.passives.some((x) => x.id === 'tiramisu')).toBe(false);
    expect(w.player.stats.revival).toBe(0);
    expect(w.player.spentPassives).toEqual(['tiramisu']);
  });

  it('cada elección de mejora da 1 s de inmunidad, también con varias subidas seguidas', () => {
    const w = createWorld(config('spark'));
    w.pendingLevels = 2;
    step(w, 1 / 60, 0, 0);
    expect(w.phase).toBe('levelup');
    chooseUpgrade(w, 0);
    expect(w.player.hurtTimer).toBe(UPGRADE_GRACE);
    expect(w.phase).toBe('levelup');
    chooseUpgrade(w, 0);
    expect(w.phase).toBe('playing');
    expect(w.player.hurtTimer).toBe(UPGRADE_GRACE);
    // Durante ese segundo, un golpe no hace daño.
    const hp = w.player.hp;
    hurt(w, 20, false);
    expect(w.player.hp).toBe(hp);
  });

  it('una partida guardada con armas y pasivas retiradas se reanuda con sus sustitutas', () => {
    const w = createWorld(config('spark'));
    const old = JSON.parse(JSON.stringify(w)) as World;
    old.player.weapons.push({ ...newWeapon('spark'), id: 'flask', level: 7 }, { ...newWeapon('spark'), id: 'meteors', level: 3 });
    old.player.passives = [
      { id: 'boots', level: 7 },
      { id: 'whetstone', level: 7 },
    ];
    migrateWorld(old);
    expect(old.player.weapons.map((x) => [x.id, x.level])).toEqual([
      ['spark', 1],
      ['firewand', 7],
    ]);
    expect(old.player.passives).toEqual([{ id: 'whetstone', level: 5 }]);
    expect(old.player.stats.might).toBeCloseTo(1.5);
    for (let i = 0; i < 120; i++) step(old, 1 / 60, 0, 0);
  });

  it('una partida guardada antes del rediseño de armas toma los valores nuevos y pierde los proyectiles antiguos', () => {
    const old = JSON.parse(JSON.stringify(createWorld(config('axe')))) as World;
    const ws = old.player.weapons[0];
    ws.level = 4;
    ws.stats = { ...ws.stats, damage: 1, area: 1 };
    old.projectiles.push({ ...old.projectiles[0], kind: 'axe', sprite: 'x_axe', weapon: 0, dead: false } as never);
    old.projectiles.push({ kind: 'bolt', burst: { radius: 20, damage: 1, color: 0, shake: 0 } } as never);
    migrateWorld(old);
    expect(ws.stats).toEqual(statsAt(WEAPON_BY_ID.get('axe')!, 4));
    expect(old.projectiles).toHaveLength(0);
    for (let i = 0; i < 240; i++) step(old, 1 / 60, 0, 0);
  });
});

describe('Repetir y Descartar (C1)', () => {
  const withTools = (rerolls: number, banishes: number) => createWorld(config('spark', { ...BASE_STATS, rerolls, banishes }));

  it('las mejoras permanentes suben las estadísticas y cuestan lo previsto', () => {
    const stats = withUpgrades(BASE_STATS, { rerolls: 2, banishes: 3 });
    expect(stats).toMatchObject({ rerolls: 2, banishes: 3 });
    expect(BASE_STATS).toMatchObject({ rerolls: 0, banishes: 0 });
    expect([1, 2, 3].map(UPGRADE_BY_ID.get('rerolls')!.cost)).toEqual([37_500, 112_500, 337_500]);
    expect([1, 2, 3].map(UPGRADE_BY_ID.get('banishes')!.cost)).toEqual([50_000, 150_000, 450_000]);
  });

  it('se copian de las estadísticas al empezar y las partidas guardadas sin esos campos no fallan', () => {
    const w = withTools(2, 1);
    expect(w.player).toMatchObject({ rerolls: 2, banishes: 1, banished: [] });
    const old = JSON.parse(JSON.stringify(w)) as World;
    delete (old.player as Partial<World['player']>).rerolls;
    delete (old.player as Partial<World['player']>).banishes;
    delete (old.player as Partial<World['player']>).banished;
    levelUp(old);
    expect(() => rollChoices(old)).not.toThrow();
    expect(rerollChoices(old)).toBe(false);
    expect(banishChoice(old, 0)).toBe(false);
  });

  it('repetir gasta una repetición, cambia las opciones y es determinista', () => {
    const a = withTools(2, 0);
    const b = withTools(2, 0);
    levelUp(a);
    levelUp(b);
    expect(rerollChoices(a)).toBe(true);
    expect(rerollChoices(b)).toBe(true);
    expect(a.player.rerolls).toBe(1);
    expect(a.choices).toEqual(b.choices);
    expect(rerollChoices(a)).toBe(true);
    expect(a.player.rerolls).toBe(0);
    const before = a.choices;
    expect(rerollChoices(a)).toBe(false);
    expect(a.choices).toBe(before);
  });

  it('solo se puede repetir durante una subida de nivel', () => {
    const w = withTools(1, 1);
    expect(rerollChoices(w)).toBe(false);
    expect(banishChoice(w, 0)).toBe(false);
    expect(w.player).toMatchObject({ rerolls: 1, banishes: 1 });
  });

  it('descartar gasta un descarte, quita la opción para siempre y es determinista', () => {
    const a = withTools(0, 2);
    const b = withTools(0, 2);
    levelUp(a);
    levelUp(b);
    const target = a.choices[0];
    expect(banishChoice(a, 0)).toBe(true);
    expect(banishChoice(b, 0)).toBe(true);
    expect(a.player).toMatchObject({ banishes: 1, banished: [target.id] });
    expect(a.choices).toEqual(b.choices);
    for (let i = 0; i < 100; i++) expect(rollChoices(a).map((c) => c.id)).not.toContain(target.id);
    a.choices = [{ kind: 'gold', id: 'gold', name: '', icon: '', level: 1, text: '' }];
    expect(banishChoice(a, 0)).toBe(false);
    expect(banishChoice(a, 5)).toBe(false);
    expect(a.player.banishes).toBe(1);
  });

  it('una partida con repeticiones guardada y reanudada sigue igual', () => {
    const w = withTools(2, 1);
    levelUp(w);
    const copy = JSON.parse(JSON.stringify(w)) as World;
    rerollChoices(w);
    rerollChoices(copy);
    expect(copy.choices).toEqual(w.choices);
  });
});

/** Armas de apoyo sin daño propio (el escudo): fuera de las comparaciones de daño. */
const UTILITY = ['laurel'];

/**
 * Evoluciones sin el tope de 3 veces en la partida de 5 minutos. El Marea Sagrada: sus charcos siguen al jugador y en
 * esa partida su cifra depende mucho de qué otras armas coja el bot. En la medida de 90 s contra enemigos duros sí
 * respeta el tope.
 */
const UNCAPPED = ['plague'];

/** Dureza de los enemigos en la medida de daño de las armas (la que daba el nivel 20 000 en versiones anteriores). */
const SWARM_HARDNESS = 52.74;

describe('equilibrio de builds (daño)', () => {
  /**
   * Daño causado en 90 s por un arma sola, con un personaje casi inmortal que se mueve en círculo, a partir del minuto 10
   * y con enemigos ~50 veces más resistentes: así nadie limpia la pantalla y el daño mide la potencia real del arma.
   */
  function swarmDamage(id: string): number {
    const w = createWorld({ ...config(id, tough, 21), level: 1, difficultyScale: SWARM_HARDNESS / levelHp(1) });
    const def = WEAPON_BY_ID.get(id)!;
    const ws = w.player.weapons[0];
    ws.level = maxLevelOf(id);
    ws.stats = statsAt(def, ws.level);
    w.time = 300;
    w.nextEvent = WITHERED_WOODS.events.length;
    w.bossesSpawned = w.bossTimes!.length;
    while (w.time < 390 && w.phase !== 'dead') {
      if (w.phase === 'levelup') {
        w.pendingLevels = 0;
        w.pendingForms = [];
        w.phase = 'playing';
        continue;
      }
      step(w, 1 / 60, Math.cos(w.time * 0.5), Math.sin(w.time * 0.5));
    }
    return w.player.weapons.reduce((s, x) => s + x.dealt, 0);
  }

  it('cada evolución mejora claramente a su arma base al máximo sin pasar de 3 veces la mejor base', () => {
    const base = new Map(WEAPONS.filter((x) => !UTILITY.includes(x.id)).map((x) => [x.id, swarmDamage(x.id)]));
    const best = Math.max(...base.values());
    const wrong: string[] = [];
    for (const evo of EVOLUTIONS) {
      if (UTILITY.includes(evo.weapon)) continue;
      const evolved = swarmDamage(evo.def.id);
      const ratio = evolved / base.get(evo.weapon)!;
      if (ratio < 1.3 || evolved > best * 3) wrong.push(`${evo.def.name} (${evo.weapon}): ×${ratio.toFixed(2)}, ${(evolved / best).toFixed(2)} de la mejor`);
    }
    expect(wrong).toEqual([]);
  }, 900_000);

  it('en una partida de 5 minutos con el bot, todas las evoluciones hacen daño sin pasar de 3 veces la mejor base', () => {
    const dealt = (id: string) => {
      const w = createWorld(config(id, tough, 21));
      const def = WEAPON_BY_ID.get(id)!;
      w.player.weapons[0].level = maxLevelOf(id);
      w.player.weapons[0].stats = statsAt(def, maxLevelOf(id));
      botPlay(w, 300, undefined, firstPick);
      return w.player.weapons.find((x) => x.id === id)?.dealt ?? 0;
    };
    const best = Math.max(...WEAPONS.filter((x) => !UTILITY.includes(x.id)).map((x) => dealt(x.id)));
    for (const evo of EVOLUTIONS) {
      if (UTILITY.includes(evo.weapon)) continue;
      const d = dealt(evo.def.id);
      expect(d, evo.def.name).toBeGreaterThan(0);
      if (!UNCAPPED.includes(evo.def.id)) expect(d, evo.def.name).toBeLessThanOrEqual(best * 3);
    }
  }, 900_000);
});

describe('niveles de armas y pasivas (máximo propio + hasta 999)', () => {
  const offered = (w: World, id: string) => {
    levelUp(w);
    for (let i = 0; i < 40; i++) if (rollChoices(w).some((c) => c.id === id)) return true;
    return false;
  };
  const atMax = (id: string) => {
    const ws = newWeapon(id);
    ws.level = maxLevelOf(id);
    ws.stats = statsAt(WEAPON_BY_ID.get(id)!, ws.level);
    return ws;
  };

  it('un arma al máximo solo sigue subiendo con las 6 armas y las 6 pasivas al máximo; las pasivas no lo pasan', () => {
    const w = createWorld(config('spark'));
    w.purgeAt = undefined;
    w.player.weapons = [atMax('spark')];
    w.player.passives = [{ id: 'whetstone', level: 5 }];
    expect(buildComplete(w)).toBe(false);
    expect(offered(w, 'spark')).toBe(false);
    w.player.weapons = ['spark', 'lance', 'orbs', 'ember', 'storm', 'whip'].map(atMax);
    w.player.passives = ['whetstone', 'hourglass', 'lens', 'oakheart', 'tiramisu', 'clover'].map((id) => ({ id, level: passiveMax(id) }));
    w.player.passives[4].level = 1;
    expect(buildComplete(w)).toBe(false);
    expect(offered(w, 'spark')).toBe(false);
    w.player.passives[4].level = 2;
    expect(buildComplete(w)).toBe(true);
    expect(offered(w, 'spark')).toBe(true);
    expect(offered(w, 'whetstone')).toBe(false);
  });

  it('un cofre da de 1 a 5 mejoras y oro aleatorio dentro del rango de cada cofre', () => {
    const counts = [0, 0, 0, 0, 0];
    let gold = 0;
    for (let seed = 1; seed <= 600; seed++) {
      const w = createWorld(config('spark', BASE_STATS, seed));
      w.time = 300;
      w.player.passives = ['whetstone', 'hourglass'].map((id) => ({ id, level: 1 }));
      const before = w.gold;
      openChest(w);
      counts[w.chestRewards.length - 1] += 1;
      expect(w.gold - before).toBe(w.chestGold);
      const range = CHEST.gold[w.chestRewards.length - 1];
      expect(w.chestGold).toBeGreaterThanOrEqual(range.min);
      expect(w.chestGold).toBeLessThanOrEqual(range.max);
      gold += w.chestGold ?? 0;
    }
    expect(counts.every((n) => n > 0)).toBe(true);
    expect(gold / 600).toBeGreaterThan(200);
    expect(gold / 600).toBeLessThan(3000);
  });

  it('el cofre de un jefe da más oro que uno de 5 mejoras', () => {
    expect(CHEST.boss.min).toBeGreaterThan(CHEST.gold[4].max);
    const w = createWorld(config('spark', BASE_STATS, 1));
    w.time = 300;
    openChest(w, true);
    const normal = createWorld(config('spark', BASE_STATS, 1));
    normal.time = 300;
    openChest(normal);
    expect(normal.chestRewards.length).toBeGreaterThanOrEqual(1);
    expect(w.chestGold!).toBeGreaterThan(normal.chestGold!);
  });

  it('saltar una subida de nivel no da mejora y consume el nivel pendiente', () => {
    const w = createWorld(config('spark', BASE_STATS, 1));
    w.phase = 'levelup';
    w.pendingLevels = 1;
    w.choices = rollChoices(w);
    const weapons = w.player.weapons.map((x) => x.level);
    skipUpgrade(w);
    expect(w.phase).toBe('playing');
    expect(w.pendingLevels).toBe(0);
    expect(w.player.weapons.map((x) => x.level)).toEqual(weapons);
  });

  it('por encima del máximo cada nivel mejora el arma en porcentaje y el tope es el 999', () => {
    const def = WEAPON_BY_ID.get('spark')!;
    const max = maxLevelOf('spark');
    expect(max).toBe(8);
    const top = statsAt(def, max);
    expect(statsAt(def, max + 1).damage).toBeGreaterThan(top.damage);
    // La Varita alterna daño, cadencia y proyectiles; cada mejora toca una sola cosa.
    const one = statsAt(def, max + 1);
    expect(one.damage).toBeCloseTo(top.damage * (1 + OVERLEVEL.damage), 5);
    expect(one.cooldown).toBe(top.cooldown);
    expect(one.area).toBe(top.area);
    expect(statsAt(def, max + 2).cooldown).toBeLessThan(top.cooldown);
    expect(statsAt(def, max + 3).amount).toBe(top.amount + OVERLEVEL.amount);
    expect(statsAt(def, max + 300).amount).toBe(top.amount + OVERLEVEL.amountMax);
    expect(statsAt(def, max + 300).area).toBe(top.area);
    // Cada arma tiene las suyas: el Frasco Sagrado crece en área y el Corona de Olivo no gana daño.
    const water = WEAPON_BY_ID.get('cloud')!;
    expect(statsAt(water, 9 + 200).area).toBeCloseTo(statsAt(water, 8).area * OVERLEVEL.areaMax, 5);
    const laurel = WEAPON_BY_ID.get('laurel')!;
    expect(statsAt(laurel, maxLevelOf('laurel') + 1).cooldown).toBeLessThan(statsAt(laurel, maxLevelOf('laurel')).cooldown);
    expect(statsAt(def, 5000)).toEqual(statsAt(def, WEAPON_LEVEL_CAP));
    expect(statsAt(def, WEAPON_LEVEL_CAP).cooldown).toBeGreaterThan(0.1);
  });
});

describe('runa del vacío', () => {
  it('afecta a todos los enemigos visibles, incluidos los jefes de mapa, y la evolución también los daña', () => {
    for (const id of ['pentagram', 'fullmoon']) {
      const w = createWorld(config());
      const ws = put(w, id, id === 'pentagram' ? 1 : maxLevelOf(id));
      ws.timer = 0;
      const normal = spawnEnemy(w, slime(), w.player.x + 225, w.player.y);
      const corner = spawnEnemy(w, slime(), w.player.x + 225, w.player.y + 125);
      const offScreen = spawnEnemy(w, slime(), w.player.x + 260, w.player.y);
      const elite = spawnEnemy(w, slime(), w.player.x + 100, w.player.y, true);
      const mapBoss = spawnEnemy(w, ENEMY_BY_ID.get('elder')!, w.player.x + 200, w.player.y);
      const eliteHp = elite.hp;
      const bossHp = mapBoss.hp;
      w.pickups.push({ kind: 'xp', x: w.player.x, y: w.player.y, value: 1, pulled: false, dead: false });
      rebuildGrid(w);
      updateWeapons(w, 0);

      expect(normal.dead).toBe(true);
      expect(corner.dead).toBe(true);
      expect(offScreen.dead).toBe(false);
      expect(elite.hp).toBeLessThan(eliteHp);
      expect(mapBoss.hp).toBeLessThan(bossHp);
      if (id === 'fullmoon') expect(w.pickups[0].pulled).toBe(true);
      else expect(w.pickups[0].dead).toBe(true);
    }
  });

  it('conserva experiencia según el nivel y no baja de 40 s ni acelera con modificadores externos', () => {
    const retainedRanges = new Map([
      [1, [0, 0]],
      [3, [180, 320]],
      [5, [420, 580]],
      [7, [670, 830]],
      [8, [1000, 1000]],
    ]);
    for (const [level, [minimum, maximum]] of retainedRanges) {
      const w = createWorld(config());
      const ws = put(w, 'pentagram', level);
      ws.timer = 0;
      w.pickups = Array.from({ length: 1000 }, () => ({
        kind: 'xp' as const,
        x: w.player.x,
        y: w.player.y,
        value: 1,
        pulled: false,
        dead: false,
      }));
      rebuildGrid(w);
      updateWeapons(w, 0);
      const retained = w.pickups.filter((item) => !item.dead).length;
      expect(retained).toBeGreaterThanOrEqual(minimum);
      expect(retained).toBeLessThanOrEqual(maximum);
    }

    const w = createWorld(config());
    const ws = put(w, 'pentagram', 1);
    expect(ws.stats.cooldown).toBe(60);
    ws.level = 8;
    ws.stats = statsAt(WEAPON_BY_ID.get('pentagram')!, 8);
    expect(ws.stats.cooldown).toBe(40);
    expect(statsAt(WEAPON_BY_ID.get('pentagram')!, 999).cooldown).toBe(40);
    w.player.stats.cooldown = 0.1;
    w.player.moving = true;
    w.config.arcana = ['tragic'];
    ws.timer = 1;
    updateWeapons(w, 1);
    expect(ws.timer).toBe(40);
    ws.timer = 40;
    updateWeapons(w, 1);
    expect(ws.timer).toBe(39);

    const evolved = statsAt(WEAPON_BY_ID.get('fullmoon')!, 8);
    expect(evolved.cooldown).toBe(40);
  });
});

describe('purga', () => {
  it('sale en ~1 de cada 5 partidas y se ofrece una sola vez', () => {
    const runs = Array.from({ length: 2000 }, (_, seed) => createWorld(config('spark', BASE_STATS, seed + 1)));
    const share = runs.filter((w) => w.purgeAt !== undefined).length / runs.length;
    expect(share).toBeGreaterThan(0.16);
    expect(share).toBeLessThan(0.24);
  });

  it('si se salta la subida de nivel con la Purga, no vuelve a salir', () => {
    const w = createWorld(config('spark'));
    w.purgeAt = 1;
    levelUp(w);
    expect(w.choices.some((c) => c.kind === 'purge')).toBe(true);
    skipUpgrade(w);
    expect(w.purgeAt).toBeUndefined();
    levelUp(w);
    expect(w.choices.some((c) => c.kind === 'purge')).toBe(false);
  });

  it('quita las armas y pasivas elegidas, deja sus huecos libres y no protege de quedarse sin armas', () => {
    const w = createWorld(config('spark'));
    w.player.weapons.push(newWeapon('lance'));
    w.player.passives = [{ id: 'oakheart', level: 5 }];
    recomputeStats(w);
    w.purgeAt = 1;
    levelUp(w);
    const index = w.choices.findIndex((c) => c.kind === 'purge');
    expect(index).toBeGreaterThanOrEqual(0);
    chooseUpgrade(w, index);
    expect(w.phase).toBe('purge');
    expect(w.purgeAt).toBeUndefined();
    purgeItems(w, [0, 1], [0]);
    expect(w.player.weapons).toHaveLength(0);
    expect(w.player.passives).toHaveLength(0);
    expect(w.player.stats.maxHp).toBe(BASE_STATS.maxHp);
    expect(w.phase).toBe('playing');
    expect(w.player.hurtTimer).toBe(UPGRADE_GRACE);
  });
});

describe('ajustes de armas (02/12/2026)', () => {
  /** Partida solo con `id` (al nivel indicado) y sin proyectiles; devuelve su estado. */
  const only = (id: string, level = maxLevelOf(id)) => {
    const w = createWorld(config('spark', tough));
    w.player.weapons = [];
    w.projectiles = [];
    const ws = put(w, id, level);
    ws.timer = 0;
    return { w, ws };
  };
  const dir = (p: { vx: number; vy: number }) => Math.round(Math.atan2(p.vy, p.vx) / (Math.PI / 4));

  it('Prensa de Runas: dos bloques desde lados opuestos arrastran al enemigo y lo aplastan en el punto de choque', () => {
    const { w } = only('deathspiral');
    const target = dummy(w, w.player.x + 60, w.player.y);
    target.def = { ...target.def, knockResist: 0 };
    updateWeapons(w, 0);
    const blocks = w.projectiles.filter((p) => p.kind === 'ram');
    expect(blocks).toHaveLength(4); // dos pares
    expect(blocks[0].x + blocks[1].x).toBeCloseTo(2 * target.x, 3);
    expect(blocks[0].y + blocks[1].y).toBeCloseTo(2 * target.y, 3);
    for (let i = 0; i < 60; i++) step(w, 1 / 60, 0, 0);
    expect(target.maxHp - target.hp).toBeGreaterThanOrEqual(WEAPON_BY_ID.get('deathspiral')!.base.damage * 2.5);
  });

  it('Égida Espejo y Bastión: los proyectiles extra no cambian cuántos espejos hay; el Bastión lleva diez prismas y la Égida cuatro espejos al máximo', () => {
    const mirrors = (id: string, amount = 0) => {
      const { w } = only(id);
      w.player.stats.amount += amount;
      updateWeapons(w, 0);
      return w.projectiles.filter((p) => p.kind === 'mirror').length;
    };
    expect(mirrors('ricochet', 3)).toBe(mirrors('ricochet'));
    expect(mirrors('luckyblades')).toBe(10);
    expect(mirrors('ricochet')).toBe(4);
    expect(mirrors('luckyblades', 3)).toBe(mirrors('luckyblades'));
  });

  it('Mecha Detonante: las mejoras reparten daño, largo y área sin tocar la duración; la evolución iguala el largo máximo y conserva su área', () => {
    const def = WEAPON_BY_ID.get('firewand')!;
    const evo = WEAPON_BY_ID.get('hellfire')!;
    const first = statsAt(def, 1);
    const prev = statsAt(def, maxLevelOf('firewand'));
    // Las mejoras son distintas entre sí (no todas iguales) y ninguna toca la duración.
    const kinds = new Set<string>();
    for (const l of def.levels) {
      expect(l.mods.duration).toBeUndefined();
      kinds.add(Object.keys(l.mods).sort().join('+'));
    }
    expect(kinds.size).toBeGreaterThanOrEqual(3);
    expect(prev.damage).toBeGreaterThan(first.damage);
    expect(prev.pierce).toBeGreaterThan(first.pierce);
    expect(prev.area).toBeGreaterThan(first.area);
    expect(prev.duration).toBe(first.duration);
    expect(evo.base.pierce).toBe(prev.pierce);
    expect(evo.base.area).toBe(24);
    expect(statsAt(evo, maxLevelOf('hellfire')).area).toBe(24);
  });

  it('Almas en Pena: el ánima posee al enemigo, lo aterra, le hace daño y salta a otro al caer; la Legión levanta un espectro', () => {
    const run = (w: World, seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) step(w, 1 / 60, 0, 0);
    };
    for (const id of ['wraith', 'legion']) {
      const w = createWorld(config(id === 'wraith' ? 'wraith' : 'spark', tough));
      if (id === 'legion') put(w, 'legion');
      const ws = w.player.weapons[id === 'legion' ? 1 : 0];
      ws.timer = 0;
      const a = dummy(w, 60, 0);
      const b = dummy(w, 100, 0);
      a.speed = 40;
      run(w, 1.2);
      expect(a.hp).toBeLessThan(a.maxHp);
      expect(a.fear).toBeGreaterThan(0);
      const x0 = a.x;
      run(w, 0.5);
      expect(a.x, id).toBeGreaterThan(x0 - 0.01); // huye hacia fuera
      a.hp = 1;
      run(w, 1);
      expect(a.dead).toBe(true);
      run(w, 2);
      expect(b.hp).toBeLessThan(b.maxHp);
      if (id === 'legion') {
        const ghosts = w.projectiles.filter((p) => p.kind === 'wisp' && p.total === 2);
        expect(ghosts.length).toBeGreaterThan(0);
      }
    }
  });

  it('Colmena: los aguijones salen en ocho direcciones y luego persiguen al enemigo más cercano', () => {
    const { w } = only('dawnlance');
    const seen = new Set<object>();
    const dirs = new Set<number>();
    for (let t = 0; t < 0.6; t += 0.01) {
      updateWeapons(w, 0.01);
      for (const p of w.projectiles)
        if (p.kind === 'sting' && !seen.has(p)) {
          seen.add(p);
          dirs.add((dir(p) + 8) % 8);
        }
    }
    expect(dirs.size).toBe(8);
    // Un aguijón que sale hacia arriba gira hacia un enemigo a su derecha.
    const e = spawnEnemy(w, ENEMY_BY_ID.get('slime')!, w.player.x + 120, w.player.y - 60);
    e.speed = 0;
    rebuildGrid(w);
    w.projectiles = [];
    w.player.weapons[0].timer = 0;
    w.player.weapons[0].step = 0;
    updateWeapons(w, 0);
    const up = w.projectiles.find((p) => p.kind === 'sting' && dir(p) === -2)!;
    expect(up).toBeDefined();
    for (let i = 0; i < 20; i++) step(w, 1 / 60, 0, 0);
    expect(up.vx).toBeGreaterThan(0);
  });

  it('Gran Jackpot: los dados se reparten entre enemigos distintos y alejados', () => {
    const { w } = only('scythe');
    for (let x = -3; x <= 3; x++)
      for (let y = -2; y <= 2; y++) spawnEnemy(w, ENEMY_BY_ID.get('slime')!, w.player.x + x * 45, w.player.y + y * 45).speed = 0;
    rebuildGrid(w);
    updateWeapons(w, 0);
    const dice = w.projectiles.filter((p) => p.kind === 'die');
    expect(dice.length).toBeGreaterThanOrEqual(5);
    let closest = Infinity;
    for (const a of dice) for (const b of dice) if (a !== b) closest = Math.min(closest, Math.hypot(a.tx - b.tx, a.ty - b.ty));
    expect(closest).toBeGreaterThan(30);
  });
});
