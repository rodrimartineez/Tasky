import { describe, expect, it } from 'vitest';
import { ENEMY_BY_ID } from '../content/enemies';
import { WORLD_STAGES } from '../content/worlds';
import { BOSS_VARIANTS, FURY, MODIFIER_BY_ID, MODIFIERS, RUN_EVENTS, SHRINES, TRAITS, type EliteTrait } from '../content/variety';
import { botPlay } from './bot';
import { damageEnemy, FURY_ACTIVE, furyDuration, furyKills, hurtPlayer, killEnemy, rebuildGrid, spawnEnemy } from './core';
import { BASE_STATS, passiveLimit, weaponLimit, type RunConfig, type EnemyDef, type World } from './types';
import { newWeapon, slotsUsed } from './upgrades';
import { chooseShrine, rollBossVariant, rollModifier } from './variety';
import { createWorld, step } from './world';

const DT = 1 / 60;
const config = (seed: number, variety = true): RunConfig => ({
  seed,
  level: 1,
  stage: WORLD_STAGES.fire,
  stats: { ...BASE_STATS, maxHp: 1e9 },
  startingWeapon: 'spark',
  sprite: 'hero',
  ...(variety ? { variety: true } : {}),
});
const run = (w: World, seconds: number) => {
  for (let t = 0; t < seconds; t += DT) step(w, DT, 0, 0);
};
/** Perseguidor sencillo (los valores del antiguo «Brote», que ahora se embosca). */
const slime = (): EnemyDef => ({ ...ENEMY_BY_ID.get('pl_larva')!, hp: 8, speed: 32, damage: 6, radius: 5 });
/** Mundo con variedad sin sucesos ni santuarios propios (cada test pone los suyos). */
const quiet = (seed = 5) => {
  const w = createWorld(config(seed));
  w.runEvents = [];
  w.shrineTimes = [];
  w.notice = undefined;
  return w;
};

describe('variedad: modificadores de partida', () => {
  it('solo con la variedad activada; la misma semilla da el mismo modificador y salen todos', () => {
    expect(createWorld(config(1, false)).modifier).toBeUndefined();
    expect(createWorld(config(1)).modifier).toBe(rollModifier(1).id);
    const seen = new Set(Array.from({ length: 300 }, (_, i) => createWorld(config(i * 31 + 7)).modifier));
    expect(seen).toEqual(new Set(MODIFIERS.map((m) => m.id)));
  });

  it('cambian las estadísticas y los enemigos según su riesgo y su recompensa', () => {
    const seedOf = (id: string) => Array.from({ length: 500 }, (_, i) => i + 1).find((s) => rollModifier(s).id === id)!;
    const glass = createWorld(config(seedOf('glass')));
    expect(glass.player.stats.might).toBeCloseTo(1.3);
    expect(glass.player.hp).toBeCloseTo(1e9 * 0.7);
    const blood = createWorld(config(seedOf('bloodmoon')));
    const plain = createWorld({ ...config(seedOf('bloodmoon'), false) });
    expect(spawnEnemy(blood, slime(), 0, 0).damage).toBeCloseTo(spawnEnemy(plain, slime(), 0, 0).damage * 1.3);
    // Bendición: empieza con un cofre a los pies.
    expect(createWorld(config(seedOf('blessing'))).pickups.some((p) => p.kind === 'chest')).toBe(true);
    expect(MODIFIER_BY_ID.get('fog')?.fog).toBeGreaterThan(0);
  });
});

describe('variedad: sucesos por sorpresa', () => {
  it('un suceso de cada tipo: meteoritos hacia la mitad, eclipse entre los minutos 3 y 13, separados y nunca en el primer minuto', () => {
    for (let seed = 1; seed < 200; seed++) {
      const events = createWorld(config(seed)).runEvents!;
      expect(events.map((e) => e.kind).sort()).toEqual(['eclipse', 'meteors']);
      for (const e of events) {
        const { from, to } = RUN_EVENTS.windows[e.kind];
        expect(e.at >= from && e.at <= to + RUN_EVENTS.gap && e.at > 60).toBe(true);
      }
      expect(Math.abs(events[1].at - events[0].at)).toBeGreaterThanOrEqual(RUN_EVENTS.gap - 1e-9);
      expect(events[0].at).toBeLessThanOrEqual(events[1].at);
    }
  });

  it('lluvia de meteoritos: zonas marcadas que también aplastan a los enemigos', () => {
    const w = quiet();
    w.runEvents = [{ at: 0.1, kind: 'meteors' }];
    run(w, 0.2);
    const first = w.hazards!.find((h) => h.enemyDamage)!;
    expect(first).toBeDefined();
    const e = spawnEnemy(w, slime(), first.x, first.y);
    e.speed = 0;
    run(w, 1.5);
    expect(e.hp < e.maxHp || e.dead).toBe(true);
  });

  it('eclipse: oscuridad, más enemigos y élites con rasgo', () => {
    const w = quiet();
    w.runEvents = [{ at: 0.1, kind: 'eclipse' }];
    run(w, 0.2);
    expect(w.eclipseUntil).toBeGreaterThan(w.time);
    const elites = w.enemies.filter((e) => e.elite);
    expect(elites).toHaveLength(3);
    for (const e of elites) expect(e.trait).toBeDefined();
  });
});

describe('variedad: santuarios', () => {
  it('repartidos por la partida, nunca en el primer minuto', () => {
    for (let seed = 1; seed < 60; seed++) {
      const times = createWorld(config(seed)).shrineTimes!;
      expect(times).toHaveLength(SHRINES.count);
      for (const t of times) expect(t > 60 && t < SHRINES.to).toBe(true);
      expect(times[times.length - 1]).toBeGreaterThan(SHRINES.to / 2);
    }
  });

  it('pasar por su círculo abre al momento dos ofertas distintas; elegir aplica la oferta', () => {
    const w = quiet();
    w.shrineTimes = [0.1];
    run(w, 0.2);
    const s = w.shrine!;
    w.player.x = s.x;
    w.player.y = s.y;
    step(w, DT, 0, 0);
    expect(w.phase).toBe('shrine');
    expect(new Set(w.shrineOffers).size).toBe(2);
    w.shrineOffers = ['wind', 'spring'];
    const speed = w.player.stats.moveSpeed;
    chooseShrine(w, 0);
    expect(w.phase).toBe('playing');
    expect(w.player.stats.moveSpeed).toBeCloseTo(speed * 1.2);
    expect(w.shrine).toBeUndefined();
  });

  it('cada oferta tiene su precio', () => {
    const offer = (id: string, prepare?: (w: World) => void) => {
      const w = quiet();
      prepare?.(w);
      w.phase = 'shrine';
      w.shrineOffers = [id];
      chooseShrine(w, 0);
      return w;
    };
    const arsenal = offer('arsenal');
    expect(arsenal.player.weapons.length).toBe(2);
    expect(arsenal.player.stats.maxHp).toBeCloseTo(1e9 * 0.8);
    // Pacto de sangre: el arma es adicional, no ocupa ninguno de los cuatro huecos (con los cuatro llenos, llega a cinco).
    expect(arsenal.player.weapons.filter((x) => x.bonus)).toHaveLength(1);
    const full = offer('arsenal', (w) => {
      for (const id of ['whip', 'lance', 'boomerang']) w.player.weapons.push(newWeapon(id));
    });
    expect(full.player.weapons).toHaveLength(5);
    expect(slotsUsed(full)).toBe(4);
    // Huecos extra: independientes entre sí y válidos aunque queden huecos normales.
    const slotWeapon = offer('slotweapon');
    expect(weaponLimit(slotWeapon)).toBe(5);
    expect(passiveLimit(slotWeapon)).toBe(4);
    const slotPassive = offer('slotpassive');
    expect(weaponLimit(slotPassive)).toBe(4);
    expect(passiveLimit(slotPassive)).toBe(5);
    const cursed = offer('cursed');
    expect(cursed.player.stats.curse).toBeCloseTo(1.15);
    expect(cursed.chestRewards.length).toBeGreaterThan(0);
    expect(offer('wisdom').pendingLevels).toBe(2);
    // Ofertas de ventaja y precio: cada una cambia estadísticas y deja la partida en marcha.
    expect(offer('glass').player.stats.might).toBeGreaterThan(quiet().player.stats.might);
    expect(offer('phoenix').player.stats.revival).toBe(quiet().player.stats.revival + 1);
    expect(offer('tithe').player.rerolls).toBe(quiet().player.rerolls + 2);
    expect(offer('volley').player.stats.amount).toBe(quiet().player.stats.amount + 1);
    // Saltar no cambia nada.
    const skip = quiet();
    skip.phase = 'shrine';
    skip.shrineOffers = ['wisdom', 'wind'];
    chooseShrine(skip, -1);
    expect(skip.pendingLevels).toBe(0);
    expect(skip.phase).toBe('playing');
  });
});

describe('variedad: variantes de los jefes', () => {
  it('a veces enfurecido (más rápido, ataca más y da doble cofre) o con escolta', () => {
    const variants = new Set<string | undefined>();
    for (let seed = 1; seed < 60; seed++) {
      const w = quiet(seed);
      const boss = spawnEnemy(w, ENEMY_BY_ID.get(WORLD_STAGES.fire.boss)!, 100, 0);
      const speed = boss.speed;
      const before = w.enemies.length;
      rollBossVariant(w, boss);
      variants.add(boss.variant);
      if (boss.variant === 'enraged') {
        expect(boss.speed).toBeCloseTo(speed * BOSS_VARIANTS.enraged.speed);
        killEnemy(w, boss);
        expect(w.pickups.filter((p) => p.kind === 'chest' && p.value === 2)).toHaveLength(2);
      }
      if (boss.variant === 'escort') expect(w.enemies.length - before).toBe(BOSS_VARIANTS.escort.count);
    }
    expect(variants).toEqual(new Set([undefined, 'enraged', 'escort']));
  });

  it('nunca salen dos jefes especiales seguidos', () => {
    for (let seed = 1; seed < 40; seed++) {
      const w = quiet(seed);
      let previous: string | undefined;
      for (let i = 0; i < 8; i++) {
        const boss = spawnEnemy(w, ENEMY_BY_ID.get(WORLD_STAGES.fire.boss)!, 100, 0);
        rollBossVariant(w, boss);
        if (previous) expect(boss.variant).toBeUndefined();
        previous = boss.variant;
        killEnemy(w, boss);
      }
    }
  });
});

describe('variedad: rasgos de los élites', () => {
  const elite = (trait: EliteTrait) => {
    const w = quiet();
    const e = spawnEnemy(w, slime(), 60, 0, true);
    e.trait = trait;
    e.traitT = 0;
    e.speed = 0;
    return { w, e };
  };

  it('todos los élites con variedad llevan un rasgo; sin ella, ninguno', () => {
    expect(spawnEnemy(quiet(), slime(), 0, 0, true).trait).toBeDefined();
    expect(spawnEnemy(createWorld(config(5, false)), slime(), 0, 0, true).trait).toBeUndefined();
  });

  it('acorazado: de frente apenas recibe daño; por la espalda, entero', () => {
    const { w, e } = elite('armored');
    w.player.stats.critChance = 0;
    const hp = e.hp;
    damageEnemy(w, e, 100, -1, 10, 0, true); // empujado lejos del jugador: golpe de frente
    expect(hp - e.hp).toBe(Math.round(100 * TRAITS.armored));
    const mid = e.hp;
    damageEnemy(w, e, 100, -1, -10, 0, true); // empujado hacia el jugador: por la espalda
    expect(mid - e.hp).toBe(100);
  });

  it('divisible, charcos, saltarín y sanador', () => {
    const split = elite('splitter');
    killEnemy(split.w, split.e);
    expect(split.w.enemies.filter((x) => !x.dead && x.champion)).toHaveLength(TRAITS.splits);

    const puddles = elite('puddles');
    run(puddles.w, 0.1);
    expect(puddles.w.hazards?.some((h) => h.kind === 'zone')).toBe(true);

    const blink = elite('blink');
    blink.e.x = 250; // a la vista: nunca salta
    run(blink.w, TRAITS.blinkEvery * 2);
    expect(Math.abs(blink.e.x - 250)).toBeLessThan(40);
    blink.e.x = 600; // fuera de la pantalla: reaparece junto a su borde
    run(blink.w, TRAITS.blinkEvery + 0.1);
    expect(Math.hypot(blink.e.x - blink.w.player.x, blink.e.y - blink.w.player.y)).toBeLessThan(400);

    const healer = elite('healer');
    const hurt = spawnEnemy(healer.w, slime(), 70, 0);
    hurt.speed = 0;
    hurt.hp = hurt.maxHp * 0.5;
    rebuildGrid(healer.w);
    run(healer.w, 0.05);
    expect(hurt.hp).toBeGreaterThan(hurt.maxHp * 0.5);
  });
});

describe('variedad: rachas y furia', () => {
  it('las bajas suben la racha; al llegar a la meta, furia (más daño e inmunidad); un golpe la reinicia', () => {
    const w = quiet();
    w.config.stage = { ...w.config.stage, spawns: [], events: [] }; // solo cuentan las bajas del test
    w.player.stats.critChance = 0;
    for (let i = 0; i < 10; i++) killEnemy(w, spawnEnemy(w, slime(), 200, 0));
    expect(w.streak).toBe(10);
    run(w, 5); // no baja sola
    expect(w.streak).toBe(10);
    w.player.hurtTimer = 0;
    hurtPlayer(w, 5);
    expect(w.streak).toBe(0);
    const need = furyKills(w);
    expect(need).toBeGreaterThanOrEqual(FURY.kills);
    for (let i = 0; i < need - 1; i++) killEnemy(w, spawnEnemy(w, slime(), 200, 0));
    expect(FURY_ACTIVE(w)).toBe(false);
    killEnemy(w, spawnEnemy(w, slime(), 200, 0));
    expect(FURY_ACTIVE(w)).toBe(true);
    const e = spawnEnemy(w, slime(), 200, 0);
    e.hp = e.maxHp = 1000;
    damageEnemy(w, e, 10, -1, 0, 0, true);
    expect(1000 - e.hp).toBe(Math.round(10 * FURY.might));
    run(w, FURY.duration + 0.1);
    expect(FURY_ACTIVE(w)).toBe(false);
    // Las bajas hechas durante la furia no cuentan, y a partir del minuto 7 piden 350.
    w.furyUntil = w.time + 5;
    for (let i = 0; i < need; i++) killEnemy(w, spawnEnemy(w, slime(), 200, 0));
    w.furyUntil = 0;
    killEnemy(w, spawnEnemy(w, slime(), 200, 0));
    expect(FURY_ACTIVE(w)).toBe(false);
    w.time += 600;
    expect(furyKills(w)).toBe(350);
    // Cada furia encadenada en la racha dura un 10 % más, hasta el doble; un golpe reinicia la cadena.
    expect(w.furyChain).toBe(1);
    expect(furyDuration(1)).toBe(FURY.duration);
    expect(furyDuration(2)).toBeCloseTo(FURY.duration * 1.1);
    expect(furyDuration(3)).toBeCloseTo(FURY.duration * 1.2);
    expect(furyDuration(50)).toBe(FURY.duration * FURY.chainMax);
    w.player.hurtTimer = 0;
    hurtPlayer(w, 5);
    expect(w.furyChain).toBe(0);
  });
});

describe('variedad: partida completa', () => {
  it('el bot juega una partida con sucesos y santuarios sin errores', () => {
    const w = createWorld(config(9));
    // Todo pronto para no simular 13 minutos.
    w.runEvents = w.runEvents!.map((e, i) => ({ ...e, at: 5 + i * 25 }));
    w.shrineTimes = [10, 60];
    botPlay(w, 100, DT);
    expect(w.runEventsDone).toBe(2);
    expect(w.shrinesSpawned).toBe(2);
    expect(['playing', 'levelup']).toContain(w.phase);
    expect([w.player.x, w.player.y, w.player.hp].every(Number.isFinite)).toBe(true);
  });
});
