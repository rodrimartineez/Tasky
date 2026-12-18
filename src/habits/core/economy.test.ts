import { describe, expect, it } from 'vitest';
import { UPGRADE_BY_ID } from '../../game/content/upgrades';
import { emptyHabitsData } from './data';
import { buyUpgrade, economyOf, EconomyError, ENERGY_MAX, finishRun, startRun } from './economy';
import { setBeast, setBusyDay } from './beast';
import { createHabit, ensureProfile, logHabit } from './habits';
import type { HabitsData, LedgerEntry } from './model';
import { GAME_BUILD, GAME_RELEASE, releaseFor, type GameRelease } from './release';
import { mergeHabitsRemote, noHabitsRecords } from './sync';

/** Las reglas de producción (el modo de pruebas tiene sus propios tests). */
const PROD: GameRelease = { testMode: false, season: 1, startsOn: null };

const T = (n: number) => new Date(Date.UTC(2026, 10, 10, 10, 0, n)).toISOString();
const START = '2026-11-10';

const base = () => ensureProfile(emptyHabitsData(), 'Europe/Madrid', START);
/** Cuántos niveles se han superado en el mundo de fuego (el de las partidas de estos tests). */
const passed = (eco: ReturnType<typeof economyOf>) => eco.passedByStage.get('w_fire') ?? 0;
const rawEntry = (id: string): LedgerEntry => ({
  id,
  kind: 'habit_reward', // histórico: se acepta al cargar y se ignora
  points: 0,
  gold: 0,
  habitId: null,
  period: null,
  details: null,
  createdAt: T(0),
  updatedAt: T(0),
  deletedAt: null,
});
const outcome = (kills: number) => ({ time: 600, kills, won: false, xpLevel: 10 });

/** Da `n` de ADN (y de energía) el día de inicio: `n` hábitos diarios distintos cumplidos ese día (el ADN llega al cerrarse). */
const energize = (data: HabitsData, n: number): HabitsData => {
  let out = data;
  for (let i = 0; i < n; i++) out = logHabit(daily(out, `energy${i}`), `energy${i}`, 1, `log:energy${i}`, T(0), START);
  return out;
};
const won = (kills: number) => ({ ...outcome(kills), won: true, time: 1800 });
const play = (d: HabitsData, result: ReturnType<typeof outcome>, at = 1) => {
  const started = startRun(d, 'w_fire', START, T(at), 0, PROD);
  return { ...started, data: finishRun(started.data, started.attempt, result, T(at + 1), PROD) };
};

/** Un día cualquiera de noviembre (`nov(11)` = 2026-11-11) y una hora dentro de él. */
const nov = (day: number) => `2026-11-${String(day).padStart(2, '0')}`;
const novAt = (day: number) => `${nov(day)}T10:00:00.000Z`;
/** Día siguiente al de inicio: ahí ya está cerrado y gastable el ADN ganado el día de inicio. */
const NEXT = nov(11);
/** `n` partidas perdidas el día de inicio (cada una gasta 1 de energía ese día). */
const drain = (data: HabitsData, n: number) => {
  let out = data;
  for (let i = 0; i < n; i++) out = play(out, outcome(1), 1 + i * 2).data;
  return out;
};
const daily = (data: HabitsData, id: string, kind: 'build' | 'reduce' = 'build') =>
  createHabit(data, { name: id, kind, period: 'daily', unit: '', step: 1, target: 1 }, id, T(0), START);
const weekly = (data: HabitsData, id: string, kind: 'build' | 'reduce', target: number) =>
  createHabit(data, { name: id, kind, period: 'weekly', unit: 'veces', step: 1, target }, id, T(0), START);

describe('energía y ADN', () => {
  it('la temporada empieza con 3 de energía, sin hábitos, y los días no dan más', () => {
    for (const day of [START, '2026-12-31']) {
      const eco = economyOf(base(), day, PROD);
      expect([eco.energy, eco.available, eco.dna, eco.dnaEarned]).toEqual([ENERGY_MAX, ENERGY_MAX, 0, 0]);
    }
    expect(ENERGY_MAX).toBe(3);
    expect(() => startRun(base(), 'w_fire', START, T(1), 0, PROD)).not.toThrow();
  });

  it('cada partida empezada gasta 1 de energía y sin energía no se puede empezar otra', () => {
    let data = base();
    const run = startRun(data, 'w_fire', START, T(1), 0, PROD);
    expect(economyOf(run.data, START, PROD).energy).toBe(2);
    data = drain(base(), 3);
    const eco = economyOf(data, START, PROD);
    expect([eco.energy, eco.available, eco.attemptsUsed]).toEqual([0, 0, 3]);
    expect(() => startRun(data, 'w_fire', START, T(9), 0, PROD)).toThrow('No te queda energía');
    // Gastar energía no gasta ADN.
    expect(eco.dna).toBe(0);
  });

  it('un diario de construir da energía el mismo día y ADN al cerrarse; deshacerlo los quita', () => {
    let data = drain(daily(base(), 'read'), 3);
    expect(economyOf(data, START, PROD).energy).toBe(0);
    data = logHabit(data, 'read', 1, 'l1', T(30), START);
    let eco = economyOf(data, START, PROD);
    expect([eco.energy, eco.dna, eco.gains.get(START)]).toEqual([1, 0, 1]);
    expect(economyOf(data, NEXT, PROD).dna).toBe(1);
    data = logHabit(data, 'read', -1, 'l2', T(31), START);
    eco = economyOf(data, START, PROD);
    expect([eco.energy, eco.gains.size]).toEqual([0, 0]);
    expect(economyOf(data, NEXT, PROD).dna).toBe(0);
  });

  it('un diario de reducir solo cuenta cuando el día se cierra y si no se pasó del límite', () => {
    let data = drain(daily(base(), 'sugar', 'reduce'), 3);
    expect(economyOf(data, START, PROD).dna).toBe(0);
    let eco = economyOf(data, nov(11), PROD);
    expect([eco.energy, eco.dna, eco.gains.get(START)]).toEqual([1, 1, 1]);
    // Pasarse del límite (objetivo 1) no da nada.
    data = logHabit(logHabit(data, 'sugar', 1, 'l1', T(30), START), 'sugar', 1, 'l2', T(31), START);
    eco = economyOf(data, nov(11), PROD);
    expect([eco.energy, eco.dna]).toEqual([0, 0]);
  });

  it('un semanal de construir da 1 por cada día en que se registra alguna porción, hoy incluido', () => {
    let data = drain(weekly(base(), 'exercise', 'build', 3), 3);
    data = logHabit(data, 'exercise', 1, 'l1', T(30), START);
    data = logHabit(data, 'exercise', 1, 'l1b', T(31), START);
    let eco = economyOf(data, START, PROD);
    expect([eco.energy, eco.dna, eco.gains.get(START)]).toEqual([1, 0, 1]);
    data = logHabit(data, 'exercise', 1, 'l2', novAt(11), nov(11));
    eco = economyOf(data, nov(11), PROD);
    expect([eco.energy, eco.dna, eco.gains.get(START), eco.gains.get(nov(11))]).toEqual([2, 1, 1, 1]);
  });

  it('deshacer una porción semanal el mismo día la descuenta; dos porciones el mismo día dan 1 solo', () => {
    let data = weekly(base(), 'exercise', 'build', 3);
    data = logHabit(data, 'exercise', 1, 'l1', T(1), START);
    data = logHabit(data, 'exercise', -1, 'l2', T(2), START);
    expect(economyOf(data, NEXT, PROD).dna).toBe(0);
    data = logHabit(data, 'exercise', 1, 'l3', T(3), START);
    expect(economyOf(data, NEXT, PROD).dna).toBe(1);
    data = logHabit(data, 'exercise', 1, 'l4', T(4), START);
    expect(economyOf(data, NEXT, PROD).dna).toBe(1);
  });

  it('un semanal de reducir da 1 el día después de cerrar la semana, solo si se cumplió', () => {
    let data = drain(weekly(base(), 'sugar', 'reduce', 1), 3);
    data = logHabit(data, 'sugar', 1, 'l1', T(30), START);
    // La semana (9–15 de noviembre) aún no ha terminado el último día.
    expect([economyOf(data, nov(15), PROD).dna, economyOf(data, nov(15), PROD).energy]).toEqual([0, 0]);
    const eco = economyOf(data, nov(16), PROD);
    expect([eco.energy, eco.dna, eco.gains.get(nov(16))]).toEqual([1, 0, 1]);
    expect(economyOf(data, nov(17), PROD).dna).toBe(1);
    // Pasarse del límite no da nada.
    const over = logHabit(data, 'sugar', 1, 'l2', T(31), START);
    expect(economyOf(over, nov(17), PROD).dna).toBe(0);
  });

  it('la energía se acumula hasta 3 y se pierde lo que sobra; el ADN no tiene tope', () => {
    let data = drain(daily(base(), 'read'), 3);
    for (let day = 11; day <= 16; day++) {
      data = logHabit(data, 'read', 1, `l${day}`, novAt(day), nov(day));
      const eco = economyOf(data, nov(day), PROD);
      expect([eco.energy, eco.dna]).toEqual([Math.min(day - 10, ENERGY_MAX), day - 11]);
    }
    const eco = economyOf(data, nov(16), PROD);
    expect([eco.energy, eco.available, eco.dna, eco.dnaEarned]).toEqual([3, 3, 5, 5]);
  });

  it('el cierre semanal no da ADN adicional', () => {
    let data = weekly(base(), 'exercise', 'build', 1);
    data = logHabit(data, 'exercise', 1, 'l1', T(1), START);
    const eco = economyOf(data, nov(16), PROD);
    expect(eco.dna).toBe(1);
  });

  it('lo ganado antes del inicio de la temporada no cuenta', () => {
    let data = daily(base(), 'read');
    data = logHabit(data, 'read', 1, 'l1', T(1), START);
    const season: GameRelease = { ...PROD, startsOn: nov(12) };
    const eco = economyOf(data, nov(13), season);
    expect([eco.energy, eco.dna, eco.dnaEarned]).toEqual([ENERGY_MAX, 0, 0]);
  });

  it('ADN extra triangular por encima del reto diario (solo con bestia elegida y no en día ocupado)', () => {
    const setup8 = () => {
      let d = setBeast(base(), { egg: 'fire' }, T(0), PROD);
      for (let i = 0; i < 8; i++) d = daily(d, `h${i}`);
      return d;
    };
    const logN = (d: HabitsData, n: number) => {
      let out = d;
      for (let i = 0; i < n; i++) out = logHabit(out, `h${i}`, 1, `l${i}`, T(10 + i), START);
      return out;
    };
    // 8 hábitos → reto 60 % = 5
    expect(economyOf(logN(setup8(), 5), NEXT, PROD).dna).toBe(5);
    expect(economyOf(logN(setup8(), 6), NEXT, PROD).dna).toBe(7); // 6 + 1
    expect(economyOf(logN(setup8(), 7), NEXT, PROD).dna).toBe(10); // 7 + 3
    expect(economyOf(logN(setup8(), 8), NEXT, PROD).dna).toBe(14); // 8 + 6
    // Mientras el día sigue abierto el ADN extra aún no se suma al saldo
    expect(economyOf(logN(setup8(), 8), START, PROD).dna).toBe(0);
    // Día ocupado: no da ADN extra
    const busy = setBusyDay(logN(setup8(), 8), START, true, T(30));
    expect(economyOf(busy, NEXT, PROD).extraDna.size).toBe(0);
    expect(economyOf(busy, NEXT, PROD).dna).toBe(8);
  });
});

describe('niveles', () => {
  it('morir antes del minuto 30 no sube de nivel; superarlo sí', () => {
    let d = base();
    d = play(d, outcome(40)).data;
    expect(passed(economyOf(d, START, PROD)) + 1).toBe(1);
    const second = play(d, won(60), 3);
    expect(second.level).toBe(1);
    const eco = economyOf(second.data, START, PROD);
    expect([passed(eco) + 1, passed(eco), eco.available]).toEqual([2, 1, 1]);
  });

  it('no se puede empezar otra con una en curso, ni guardar dos resultados de la misma', () => {
    const { data, attempt } = startRun(base(), 'w_fire', START, T(1), 0, PROD);
    expect(() => startRun(data, 'w_fire', START, T(2), 0, PROD)).toThrow(EconomyError);
    expect(economyOf(data, START, PROD).openRun?.attempt).toBe(1);
    const once = finishRun(data, attempt, outcome(80), T(3), PROD);
    const twice = finishRun(once, attempt, outcome(999), T(4), PROD);
    expect(economyOf(twice, START, PROD).runs[0].result?.kills).toBe(80);
  });

  it('dos dispositivos que juegan el mismo intento sin conexión cuentan una sola partida y un solo resultado', () => {
    const funded = base();
    const a = startRun(funded, 'w_fire', START, T(1), 0, PROD);
    const b = startRun(funded, 'w_fire', START, T(5), 0, PROD);
    const doneA = finishRun(a.data, 1, won(100), T(2), PROD);
    const doneB = finishRun(b.data, 1, outcome(300), T(6), PROD);
    // El servidor se queda con lo que llegó primero (A); B lo recibe al sincronizar.
    const merged = mergeHabitsRemote(doneB, { ...noHabitsRecords(), ledger: doneA.ledger });
    const eco = economyOf(merged, START, PROD);
    expect([eco.runs.length, eco.runs[0].result?.kills, passed(eco) + 1, eco.available]).toEqual([1, 100, 2, 2]);
  });
});

describe('mejoras y desbloqueos', () => {
  it('las mejoras cuestan cada vez más, gastan ADN (no energía) y llevan la temporada en su id', () => {
    const might = UPGRADE_BY_ID.get('might')!;
    const [cost1, cost2] = [might.cost(1), might.cost(2)];
    expect(cost2).toBeGreaterThan(cost1);
    let d = energize(base(), cost1 + cost2);
    d = buyUpgrade(d, 'might', NEXT, T(1), PROD);
    d = buyUpgrade(d, 'might', NEXT, T(2), PROD);
    expect(d.ledger.filter((e) => e.kind === 'upgrade').map((e) => e.id)).toEqual(['upgrade:s1:might:1', 'upgrade:s1:might:2']);
    const eco = economyOf(d, NEXT, PROD);
    expect([eco.upgrades.might, eco.dna, eco.dnaEarned, eco.energy]).toEqual([2, 0, cost1 + cost2, ENERGY_MAX]);
    expect(() => buyUpgrade(d, 'might', NEXT, T(3), PROD)).toThrow('No tienes ADN suficiente');
  });

  it('sin ADN no se compra; y las compras sin temporada de antes se ignoran', () => {
    const cost = UPGRADE_BY_ID.get('might')!.cost(1);
    expect(() => buyUpgrade(base(), 'might', START, T(1), PROD)).toThrow(EconomyError);
    const legacy: LedgerEntry = { ...rawEntry('upgrade:might:1'), kind: 'upgrade', points: -cost };
    const eco = economyOf({ ...energize(base(), cost), ledger: [legacy] }, NEXT, PROD);
    expect([eco.upgrades, eco.dna, eco.rejected.size]).toEqual([{}, cost, 0]);
  });

  it('las mejoras llegan al nivel 999, con costes finitos y crecientes; la primera cuesta 8–20 de ADN', () => {
    // Las muy potentes (proyectiles, revivir, repeticiones) son caras desde el primer nivel.
    const premium = new Set(['amount', 'revival', 'rerolls']);
    for (const u of UPGRADE_BY_ID.values()) {
      expect(u.maxLevel).toBe(999);
      if (!premium.has(u.id)) expect(u.cost(1)).toBeGreaterThanOrEqual(8);
      if (!premium.has(u.id)) expect(u.cost(1)).toBeLessThanOrEqual(20);
      expect(u.cost(100)).toBeGreaterThan(u.cost(99));
    }
    const might = UPGRADE_BY_ID.get('might')!;
    expect(Number.isFinite(might.cost(999))).toBe(true);
  });

  it('del mismo día vale el mayor total enviado', () => {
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
    expect([...eco.steps]).toEqual([['2026-11-10', 7000], ['2026-11-11', 20000]]);
    // Los pasos no dan energía ni ADN: eso lo hacen los hábitos.
    expect([eco.available, eco.dna]).toEqual([ENERGY_MAX, 0]);
    // Y las mejoras no los gastan: se pagan con ADN.
    const cost = UPGRADE_BY_ID.get('might')!.cost(1);
    const bought = buyUpgrade(energize(d, cost), 'might', '2026-11-12', T(9), PROD);
    expect([...economyOf(bought, '2026-11-12', PROD).steps]).toEqual([...eco.steps]);
  });

  it('compras que juntas no se pueden pagar: la segunda se ignora al sincronizar', () => {
    const cost = UPGRADE_BY_ID.get('might')!.cost(1);
    expect(UPGRADE_BY_ID.get('maxHp')!.cost(1)).toBe(cost);
    const funded = energize(base(), cost);
    const a = buyUpgrade(funded, 'might', NEXT, T(1), PROD);
    const b = buyUpgrade(funded, 'maxHp', NEXT, T(2), PROD);
    const merged = mergeHabitsRemote(a, { ...noHabitsRecords(), ledger: b.ledger });
    const eco = economyOf(merged, NEXT, PROD);
    expect(eco.dna).toBe(0);
    expect(eco.upgrades).toEqual({ might: 1 });
    expect(eco.rejected.size).toBe(1);
  });
});

describe('modo de pruebas y temporadas', () => {
  const TEST: GameRelease = { testMode: true, season: 1, startsOn: null };

  it('en pruebas: partidas ilimitadas de nivel 1, todo disponible y nada se registra', () => {
    const eco = economyOf(base(), START, TEST);
    expect([eco.available, passed(eco) + 1]).toEqual([Infinity, 1]);
    expect(() => startRun(base(), 'w_fire', START, T(1), 0, TEST)).toThrow(EconomyError);
    expect(finishRun(base(), 1, outcome(500), T(2), TEST).ledger).toHaveLength(0);
  });

  it('las mejoras con ADN funcionan igual en pruebas y en producción', () => {
    const d = buyUpgrade(energize(base(), UPGRADE_BY_ID.get('might')!.cost(1)), 'might', NEXT, T(1), PROD);
    expect(economyOf(d, NEXT, PROD).upgrades).toEqual({ might: 1 });
    expect(economyOf(d, NEXT, TEST).upgrades).toEqual(economyOf(d, NEXT, PROD).upgrades);
  });

  it('al pasar a producción se ignoran las partidas de otra temporada, ', () => {
    const cost = UPGRADE_BY_ID.get('might')!.cost(1);
    let d = buyUpgrade(energize(base(), cost), 'might', NEXT, T(0), PROD);
    const run = startRun(d, 'w_fire', NEXT, T(1), 0, PROD);
    d = finishRun(run.data, 1, outcome(900), T(2), PROD);
    const next: GameRelease = { testMode: false, season: 2, startsOn: '2026-12-01' };
    const eco = economyOf(d, '2026-12-03', next);
    // El ADN y la energía ganados antes de la temporada tampoco cuentan: empieza con la energía llena y sin ADN ni mejoras.
    expect([eco.runs.length, passed(eco) + 1, eco.available]).toEqual([0, 1, ENERGY_MAX]);
    expect([eco.dna, eco.dnaEarned, eco.upgrades]).toEqual([0, 0, {}]);
  });

  it('alternar entre pruebas y progresión normal no crea, duplica ni pierde nada', () => {
    let d = energize(base(), UPGRADE_BY_ID.get('might')!.cost(1) + 10);
    d = buyUpgrade(d, 'might', NEXT, T(1), PROD);
    const run = startRun(d, 'w_fire', NEXT, T(2), 0, PROD);
    d = finishRun(run.data, 1, outcome(5_000), T(3), PROD);
    const before = d.ledger.length;
    const real = economyOf(d, '2026-11-12', PROD);

    // En pruebas: todo disponible y nada de lo que se haga se guarda…
    const test = economyOf(d, '2026-11-12', TEST);
    expect(test.dna).toBe(real.dna);
    expect(test.upgrades).toEqual(real.upgrades);
    expect(finishRun(d, 2, outcome(9_999), T(6), TEST).ledger).toHaveLength(before);

    // …y al volver, la progresión real sigue exactamente donde estaba.
    const back = economyOf(d, '2026-11-12', PROD);
    expect([back.runs.length, passed(back) + 1, back.available]).toEqual([real.runs.length, passed(real) + 1, real.available]);
    expect([back.dna, back.energy]).toEqual([real.dna, real.energy]);
  });

  it('releaseFor: la progresión normal es la de la temporada de la versión y el núcleo usa la normal por defecto', () => {
    expect(releaseFor(false)).toEqual({ ...GAME_RELEASE, testMode: false });
    expect(releaseFor(true).testMode).toBe(GAME_BUILD.devTools);
    expect(GAME_RELEASE.testMode).toBe(false);
  });

  it('los asientos anteriores a las temporadas (run:1, result:1) se ignoran', () => {
    const old: LedgerEntry = { ...rawEntry('run:1'), kind: 'run_start' };
    const eco = economyOf({ ...base(), ledger: [old] }, START, PROD);
    expect(eco.runs.length).toBe(0);
  });
});
