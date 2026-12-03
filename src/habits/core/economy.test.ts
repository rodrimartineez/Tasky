import { describe, expect, it } from 'vitest';
import { CHARACTER_BY_ID } from '../../game/content/characters';
import { UPGRADE_BY_ID } from '../../game/content/upgrades';
import { emptyHabitsData } from './data';
import type { RunMods } from '../../game/sim/types';
import { buyUpgrade, economyOf, EconomyError, finishRun, isUnlocked, randomStage, startRun, unlock } from './economy';
import { createHabit, ensureProfile, evaluateRewards, logHabit } from './habits';
import type { HabitsData, LedgerEntry } from './model';
import { GAME_BUILD, GAME_RELEASE, releaseFor, type GameRelease } from './release';
import { mergeHabitsRemote, noHabitsRecords } from './sync';

/** Las reglas de producción (el modo de pruebas tiene sus propios tests). */
const PROD: GameRelease = { testMode: false, season: 1, startsOn: null };

const T = (n: number) => new Date(Date.UTC(2026, 10, 10, 10, 0, n)).toISOString();
const START = '2026-11-10';

const base = () => ensureProfile(emptyHabitsData(), 'Europe/Madrid', START);
const grant = (data: HabitsData, points: number): HabitsData => {
  const reward: LedgerEntry = {
    id: `reward:test:${data.ledger.length}`,
    kind: 'habit_reward',
    points,
    gold: 0,
    habitId: null,
    period: null,
    details: null,
    createdAt: T(0),
    updatedAt: T(0),
    deletedAt: null,
  };
  return { ...data, ledger: [...data.ledger, reward] };
};
const grantEntry = (id: string): LedgerEntry => ({
  id,
  kind: 'habit_reward',
  points: 0,
  gold: 0,
  habitId: null,
  period: null,
  details: null,
  createdAt: T(0),
  updatedAt: T(0),
  deletedAt: null,
});
const outcome = (gold: number) => ({ gold, time: 600, kills: 100, won: false, xpLevel: 10 });

/** `n` intentos ganados: recompensas de hábitos diarios ya cerradas (1 intento cada una). */
const attempts = (data: HabitsData, n: number, period = START): HabitsData => ({
  ...data,
  ledger: [
    ...data.ledger,
    ...Array.from({ length: n }, (_, i) => ({ ...grantEntry(`reward:a${data.ledger.length + i}:${period}`), period })),
  ],
});
const won = (gold: number) => ({ ...outcome(gold), won: true, time: 1800 });
const NONE: RunMods = { infinite: false, mirror: false };
const INF: RunMods = { ...NONE, infinite: true };
const MIR: RunMods = { ...NONE, mirror: true };
const play = (d: HabitsData, result: ReturnType<typeof outcome>, mods: RunMods = NONE, at = 1) => {
  const started = startRun(d, 'wanderer', 'withered_woods', mods, START, T(at), 0, PROD);
  return { ...started, data: finishRun(started.data, started.attempt, result, T(at + 1), PROD) };
};

describe('intentos', () => {
  it('sin hábitos cumplidos no hay intentos, y no llegan por pasar los días', () => {
    expect(economyOf(base(), START, PROD).available).toBe(0);
    expect(economyOf(base(), '2026-12-31', PROD).available).toBe(0);
    expect(() => startRun(base(), 'wanderer', 'withered_woods', NONE, START, T(1), 0, PROD)).toThrow(EconomyError);
  });

  it('los hábitos diarios conceden el intento al cerrar el día', () => {
    let d = createHabit(base(), { name: 'Leer', kind: 'build', period: 'daily', unit: '', step: 1, target: 1 }, 'read', T(0), START);
    d = createHabit(d, { name: 'Azúcar', kind: 'reduce', period: 'daily', unit: '', step: 1, target: 1 }, 'sugar', T(0), START);
    expect(economyOf(d, START, PROD).available).toBe(0);
    d = logHabit(d, 'read', 1, 'l1', T(1), START);
    expect(economyOf(d, START, PROD).available).toBe(0);
    // Al cerrar el día se conceden las recompensas y ambos hábitos suman su intento.
    const next = evaluateRewards(d, '2026-11-11', T(2));
    expect(economyOf(next, '2026-11-11', PROD).available).toBe(2);
  });

  it('cada porción añadida a un hábito semanal da un intento al cerrar el día', () => {
    let d = createHabit(base(), { name: 'Ejercicio', kind: 'build', period: 'weekly', unit: 'veces', step: 1, target: 3 }, 'exercise', T(0), START);
    expect(economyOf(d, START, PROD).available).toBe(0);
    d = logHabit(d, 'exercise', 1, 'l1', T(1), START);
    expect(economyOf(d, START, PROD).available).toBe(0);
    const nextDay = '2026-11-11';
    expect(economyOf(d, nextDay, PROD).available).toBe(1);
    d = logHabit(d, 'exercise', 1, 'l2', '2026-11-11T10:00:00.000Z', nextDay);
    expect(economyOf(d, nextDay, PROD).available).toBe(1);
  });

  it('deshacer una porción semanal el mismo día la descuenta (1 intento por porción neta)', () => {
    let d = createHabit(base(), { name: 'Ejercicio', kind: 'build', period: 'weekly', unit: 'veces', step: 1, target: 3 }, 'exercise', T(0), START);
    d = logHabit(d, 'exercise', 1, 'l1', T(1), START);
    d = logHabit(d, 'exercise', -1, 'l2', T(2), START);
    d = logHabit(d, 'exercise', 1, 'l3', T(3), START);
    expect(economyOf(d, '2026-11-11', PROD).available).toBe(1);
    d = logHabit(d, 'exercise', 1, 'l4', T(4), START);
    expect(economyOf(d, '2026-11-11', PROD).available).toBe(2);
  });

  it('el cierre semanal no da puntos ni intentos adicionales', () => {
    let d = createHabit(base(), { name: 'Ejercicio', kind: 'build', period: 'weekly', unit: 'veces', step: 1, target: 1 }, 'exercise', T(0), START);
    d = logHabit(d, 'exercise', 1, 'l1', T(1), START);
    const next = evaluateRewards(d, '2026-11-16', T(2));
    const eco = economyOf(next, '2026-11-16', PROD);
    expect(eco.available).toBe(1);
    expect(eco.points).toBe(0);
  });

  it('un hábito semanal de reducir da el intento al cerrar la semana si se cumple', () => {
    const weeklyStart = '2026-11-09';
    let d = ensureProfile({ ...base(), profile: null }, 'UTC', weeklyStart);
    d = createHabit(d, { name: 'Azúcar', kind: 'reduce', period: 'weekly', unit: 'veces', step: 1, target: 1 }, 'sugar', T(0), weeklyStart);
    d = logHabit(d, 'sugar', 1, 'l1', T(1), weeklyStart);
    expect(economyOf(d, weeklyStart, PROD).available).toBe(0);
    const next = evaluateRewards(d, '2026-11-16', T(2));
    const eco = economyOf(next, '2026-11-16', PROD);
    expect(eco.available).toBe(1);
    expect(eco.points).toBe(0);
  });

  it('los intentos no caducan: se acumulan y cada partida gasta uno, gane o pierda', () => {
    let d = attempts(base(), 3);
    expect(economyOf(d, '2027-06-01', PROD).available).toBe(3);
    d = play(d, outcome(10)).data;
    d = play(d, outcome(10), NONE, 3).data;
    const eco = economyOf(d, '2027-06-01', PROD);
    expect([eco.available, eco.attemptsUsed, eco.gold]).toEqual([1, 2, 20]);
  });
});

describe('niveles', () => {
  it('morir antes del minuto 30 no sube de nivel (pero el oro se queda); superarlo sí', () => {
    let d = attempts(base(), 3);
    d = play(d, outcome(40)).data;
    expect([economyOf(d, START, PROD).nextLevel, economyOf(d, START, PROD).gold]).toEqual([1, 40]);
    const second = play(d, won(60), NONE, 3);
    expect(second.level).toBe(1);
    const eco = economyOf(second.data, START, PROD);
    expect([eco.nextLevel, eco.passedLevel, eco.gold, eco.available]).toEqual([2, 1, 100, 1]);
  });

  it('los modificadores infinito y reflejo se desbloquean al superar los niveles 30 y 60', () => {
    let d = attempts(base(), 62);
    expect(() => startRun(d, 'wanderer', 'withered_woods', INF, START, T(1), 0, PROD)).toThrow(EconomyError);
    for (let i = 1; i <= 19; i++) d = play(d, won(0), NONE, i * 2).data;
    expect(economyOf(d, START, PROD).unlocks).toEqual({ infinite: false, mirror: false });
    d = play(d, won(0), NONE, 40).data;
    for (let i = 21; i <= 30; i++) d = play(d, won(0), NONE, i * 2).data;
    expect(economyOf(d, START, PROD).unlocks).toEqual({ infinite: true, mirror: false });
    // Con el infinito se supera el nivel como siempre; el reflejo sigue bloqueado.
    d = play(d, won(500), INF, 70).data;
    expect(economyOf(d, START, PROD).nextLevel).toBe(32);
    expect(() => startRun(d, 'wanderer', 'withered_woods', MIR, START, T(80), 0, PROD)).toThrow(EconomyError);
  });

  it('no se puede empezar otra con una en curso, ni guardar dos resultados de la misma', () => {
    const { data, attempt } = startRun(attempts(base(), 2), 'wanderer', 'withered_woods', NONE, START, T(1), 0, PROD);
    expect(() => startRun(data, 'wanderer', 'withered_woods', NONE, START, T(2), 0, PROD)).toThrow(EconomyError);
    expect(economyOf(data, START, PROD).openRun?.attempt).toBe(1);
    const once = finishRun(data, attempt, outcome(80), T(3), PROD);
    const twice = finishRun(once, attempt, outcome(999), T(4), PROD);
    expect(economyOf(twice, START, PROD).gold).toBe(80);
  });

  it('dos dispositivos que juegan el mismo intento sin conexión cuentan una sola partida y un solo resultado', () => {
    const funded = attempts(base(), 2);
    const a = startRun(funded, 'wanderer', 'withered_woods', NONE, START, T(1), 0, PROD);
    const b = startRun(funded, 'wanderer', 'withered_woods', NONE, START, T(5), 0, PROD);
    const doneA = finishRun(a.data, 1, won(100), T(2), PROD);
    const doneB = finishRun(b.data, 1, outcome(300), T(6), PROD);
    // El servidor se queda con lo que llegó primero (A); B lo recibe al sincronizar.
    const merged = mergeHabitsRemote(doneB, { ...noHabitsRecords(), ledger: doneA.ledger });
    const eco = economyOf(merged, START, PROD);
    expect([eco.runs.length, eco.gold, eco.nextLevel, eco.available]).toEqual([1, 100, 2, 1]);
  });
});

describe('mejoras y desbloqueos', () => {
  it('las mejoras cuestan cada vez más y gastan puntos', () => {
    const might = UPGRADE_BY_ID.get('might')!;
    const [cost1, cost2] = [might.cost(1), might.cost(2)];
    expect(cost2).toBeGreaterThan(cost1);
    let d = grant(base(), cost1 + cost2);
    d = buyUpgrade(d, 'might', START, T(1));
    d = buyUpgrade(d, 'might', START, T(2));
    const eco = economyOf(d, START, PROD);
    expect([eco.upgrades.might, eco.points]).toEqual([2, 0]);
    expect(() => buyUpgrade(d, 'might', START, T(3))).toThrow(EconomyError);
  });

  it('las mejoras llegan al nivel 999, con costes finitos y crecientes; la primera cuesta 500–1.500 puntos', () => {
    // Las muy potentes (proyectiles, revivir, repeticiones, descartes) son caras desde el primer nivel.
    const premium = new Set(['amount', 'revival', 'rerolls', 'banishes']);
    for (const u of UPGRADE_BY_ID.values()) {
      expect(u.maxLevel).toBe(999);
      if (!premium.has(u.id)) expect(u.cost(1)).toBeGreaterThanOrEqual(500);
      if (!premium.has(u.id)) expect(u.cost(1)).toBeLessThanOrEqual(1500);
      expect(u.cost(100)).toBeGreaterThan(u.cost(99));
    }
    const might = UPGRADE_BY_ID.get('might')!;
    expect(Number.isFinite(might.cost(999))).toBe(true);
  });

  it('cada paso es un punto de habilidad; del mismo día vale el mayor total enviado', () => {
    const steps = (day: string, total: number, at: number): LedgerEntry => ({
      id: `steps:${day}:${total}`,
      kind: 'steps',
      points: total,
      gold: 0,
      habitId: null,
      period: day,
      details: null,
      createdAt: T(at),
      updatedAt: T(at),
      deletedAt: null,
    });
    const d = {
      ...base(),
      ledger: [steps('2026-11-10', 3000, 1), steps('2026-11-10', 7000, 2), steps('2026-11-10', 7000, 3), steps('2026-11-10', 5000, 4), steps('2026-11-11', 20000, 5)],
    };
    const eco = economyOf(d, '2026-11-12', PROD);
    expect(eco.points).toBe(27000);
    expect(eco.totalPointsEarned).toBe(27000);
    expect([...eco.steps]).toEqual([['2026-11-10', 7000], ['2026-11-11', 20000]]);
    // Los pasos no dan intentos: eso lo hacen los hábitos.
    expect(eco.available).toBe(0);
    // Se pueden gastar como cualquier punto.
    const bought = buyUpgrade(d, 'might', '2026-11-12', T(9));
    expect(economyOf(bought, '2026-11-12', PROD).points).toBe(27000 - UPGRADE_BY_ID.get('might')!.cost(1));
  });

  it('compras que juntas no se pueden pagar: la segunda se ignora al sincronizar', () => {
    const cost = UPGRADE_BY_ID.get('might')!.cost(1);
    expect(UPGRADE_BY_ID.get('maxHp')!.cost(1)).toBe(cost);
    const funded = grant(base(), cost);
    const a = buyUpgrade(funded, 'might', START, T(1));
    const b = buyUpgrade(funded, 'maxHp', START, T(2));
    const merged = mergeHabitsRemote(a, { ...noHabitsRecords(), ledger: b.ledger });
    const eco = economyOf(merged, START, PROD);
    expect(eco.points).toBe(0);
    expect(eco.upgrades).toEqual({ might: 1 });
    expect(eco.rejected.size).toBe(1);
  });

  it('los personajes se desbloquean con oro y el inicial es gratis', () => {
    let d = attempts(base(), 2);
    expect(isUnlocked(economyOf(d, START, PROD), 'character:wanderer')).toBe(true);
    expect(() => unlock(d, 'character:warden', START, T(1), PROD)).toThrow(EconomyError);
    const run = startRun(d, 'wanderer', 'withered_woods', NONE, START, T(1), 0, PROD);
    d = finishRun(run.data, 1, outcome(700), T(2), PROD);
    d = unlock(d, 'character:warden', START, T(3), PROD);
    const eco = economyOf(d, START, PROD);
    expect(isUnlocked(eco, 'character:warden')).toBe(true);
    expect(eco.gold).toBe(700 - CHARACTER_BY_ID.get('warden')!.price);
    expect(() => startRun(d, 'mystic', 'withered_woods', NONE, '2026-11-11', T(4), 0, PROD)).toThrow(EconomyError);
  });

  it('el Pangolín Espejo y el Ojo del Oráculo intercambian su desbloqueo (precios y compras antiguas)', () => {
    expect(CHARACTER_BY_ID.get('oracle')!.price).toBe(15_000);
    expect(CHARACTER_BY_ID.get('mirrorist')!.price).toBe(260_000);
    // Una compra anterior al cambio de 02/12/2026 cuenta para el otro personaje.
    let d = attempts(base(), 2);
    const run = startRun(d, 'wanderer', 'withered_woods', NONE, START, T(1), 0, PROD);
    d = finishRun(run.data, 1, outcome(20_000), T(2), PROD);
    const at = '2026-11-20T10:00:00.000Z';
    const old: LedgerEntry = { id: 'unlock:s1:character:mirrorist', kind: 'unlock', points: 0, gold: -15_000, habitId: null, period: null, details: null, createdAt: at, updatedAt: at, deletedAt: null };
    d = { ...d, ledger: [...d.ledger, old] };
    const eco = economyOf(d, START, PROD);
    expect(isUnlocked(eco, 'character:oracle')).toBe(true);
    expect(isUnlocked(eco, 'character:mirrorist')).toBe(false);
  });

  it('el escenario de cada partida sale al azar entre los desbloqueados', () => {
    let d = attempts(base(), 2);
    const rolls = [0, 0.25, 0.5, 0.75, 0.99];
    expect(new Set(rolls.map((r) => randomStage(economyOf(d, START, PROD), r)))).toEqual(new Set(['withered_woods']));
    const run = startRun(d, 'wanderer', 'withered_woods', NONE, START, T(1), 0, PROD);
    d = finishRun(run.data, 1, outcome(5000), T(2), PROD);
    d = unlock(d, 'stage:gloom_bog', START, T(3), PROD);
    expect(new Set(rolls.map((r) => randomStage(economyOf(d, START, PROD), r)))).toEqual(new Set(['withered_woods', 'gloom_bog']));
  });
});

describe('modo de pruebas y temporadas', () => {
  const TEST: GameRelease = { testMode: true, season: 1, startsOn: null };

  it('en pruebas: partidas ilimitadas de nivel 1, todo disponible y nada se registra', () => {
    const eco = economyOf(base(), START, TEST);
    expect([eco.available, eco.nextLevel]).toEqual([Infinity, 1]);
    expect(isUnlocked(eco, 'character:warden') && isUnlocked(eco, 'stage:ash_wastes')).toBe(true);
    expect(() => startRun(base(), 'wanderer', 'withered_woods', NONE, START, T(1), 0, TEST)).toThrow(EconomyError);
    expect(finishRun(base(), 1, outcome(500), T(2), TEST).ledger).toHaveLength(0);
  });

  it('las mejoras con puntos funcionan igual en pruebas y en producción', () => {
    const d = buyUpgrade(grant(base(), 5_000), 'might', START, T(1));
    expect(economyOf(d, START, TEST).upgrades).toEqual(economyOf(d, START, PROD).upgrades);
  });

  it('al pasar a producción se ignoran partidas, oro y desbloqueos de otra temporada, pero no los puntos', () => {
    let d = attempts(grant(base(), 50), 2);
    const run = startRun(d, 'wanderer', 'withered_woods', NONE, START, T(1), 0, PROD);
    d = finishRun(run.data, 1, outcome(900), T(2), PROD);
    d = unlock(d, 'character:warden', START, T(3), PROD);
    const next: GameRelease = { testMode: false, season: 2, startsOn: '2026-12-01' };
    const eco = economyOf(d, '2026-12-03', next);
    // Los intentos ganados antes de la temporada tampoco cuentan.
    expect([eco.runs.length, eco.gold, eco.nextLevel, eco.available, eco.points, eco.legacy]).toEqual([0, 0, 1, 0, 50, 3]);
    expect(isUnlocked(eco, 'character:warden')).toBe(false);
  });

  it('alternar entre pruebas y progresión normal no crea, duplica ni pierde nada', () => {
    let d = attempts(grant(base(), 5_000), 3);
    d = buyUpgrade(d, 'might', START, T(1));
    const run = startRun(d, 'wanderer', 'withered_woods', NONE, START, T(2), 0, PROD);
    d = finishRun(run.data, 1, outcome(5_000), T(3), PROD);
    d = unlock(d, 'character:warden', START, T(4), PROD);
    const before = d.ledger.length;
    const real = economyOf(d, '2026-11-12', PROD);

    // En pruebas: todo disponible y nada de lo que se haga se guarda…
    const test = economyOf(d, '2026-11-12', TEST);
    expect(test.points).toBe(real.points);
    expect(test.upgrades).toEqual(real.upgrades);
    expect(unlock(d, 'character:mystic', START, T(5), TEST).ledger).toHaveLength(before);
    expect(finishRun(d, 2, outcome(9_999), T(6), TEST).ledger).toHaveLength(before);

    // …y al volver, la progresión real sigue exactamente donde estaba.
    const back = economyOf(d, '2026-11-12', PROD);
    expect([back.gold, back.runs.length, back.nextLevel, back.available, back.points]).toEqual([
      real.gold,
      real.runs.length,
      real.nextLevel,
      real.available,
      real.points,
    ]);
    expect(isUnlocked(back, 'character:warden')).toBe(true);
    expect(isUnlocked(back, 'character:mystic')).toBe(false);
    expect([...back.unlocked]).toEqual([...real.unlocked]);
  });

  it('releaseFor: la progresión normal es la de la temporada de la versión y el núcleo usa la normal por defecto', () => {
    expect(releaseFor(false)).toEqual({ ...GAME_RELEASE, testMode: false });
    expect(releaseFor(true).testMode).toBe(GAME_BUILD.devTools);
    expect(GAME_RELEASE.testMode).toBe(false);
  });

  it('los asientos anteriores a las temporadas (run:1, result:1) se ignoran', () => {
    const old: LedgerEntry = { ...grantEntry('run:1'), kind: 'run_start' };
    const eco = economyOf({ ...base(), ledger: [old] }, START, PROD);
    expect([eco.runs.length, eco.legacy]).toEqual([0, 1]);
  });
});
