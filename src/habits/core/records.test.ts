import { describe, expect, it } from 'vitest';
import { setBeast } from './beast';
import { createHabit, ensureProfile, logHabit } from './habits';
import { addDays } from './periods';
import { ARCANA } from '../../game/content/arcana';
import { buildRunConfig } from '../../game/content/run';
import { emptyHabitsData } from './data';
import { economyOf, EconomyError, finishRun, priceOf, startRun } from './economy';
import type { HabitsData, LedgerEntry } from './model';
import { ACHIEVEMENTS, achieved, achievementsOf, recordsOf } from './records';
import type { GameRelease } from './release';

const PROD: GameRelease = { testMode: false, season: 1, startsOn: null };
const START = '2026-11-10';
const T = (n: number) => new Date(Date.UTC(2026, 10, 10, 10, 0, n)).toISOString();

const reward = (id: string, points: number, streak: number | null, gold = 0): LedgerEntry => ({
  id,
  kind: 'habit_reward',
  points,
  gold,
  habitId: null,
  period: START,
  details: streak === null ? null : { streak },
  createdAt: T(0),
  updatedAt: T(0),
  deletedAt: null,
});

/** Perfil con `n` recompensas diarias (racha creciente: 1…n), es decir, n intentos. */
function withRewards(n: number): HabitsData {
  const d = ensureProfile(emptyHabitsData(), 'Europe/Madrid', START);
  return { ...d, ledger: Array.from({ length: n }, (_, i) => reward(`reward:h:${i}`, 2, i + 1)) };
}

function play(
  d: HabitsData,
  at: number,
  result: { gold: number; time: number; kills: number; won: boolean; xpLevel: number },
  arcana: string[] = [],
) {
  const started = startRun(d, 'wanderer', 'withered_woods', { infinite: false, mirror: false }, START, T(at), 0, PROD, arcana);
  return finishRun(started.data, started.attempt, result, T(at + 1), PROD);
}

describe('estadísticas y logros', () => {
  it('suma partidas, récords y rachas desde el ledger', () => {
    let d = withRewards(8);
    d = play(d, 1, { gold: 100, time: 1800, kills: 900, won: true, xpLevel: 40 });
    d = play(d, 3, { gold: 50, time: 600, kills: 300, won: false, xpLevel: 20 });
    const r = recordsOf(economyOf(d, START, PROD), d);
    expect(r.totals).toMatchObject({
      runs: 2,
      wins: 1,
      kills: 1200,
      time: 2400,
      gold: 150,
      bestTime: 1800,
      bestKills: 900,
      bestXpLevel: 40,
    });
    expect(r.characters).toHaveLength(1);
    expect(r.characters[0]).toMatchObject({ id: 'wanderer', runs: 2, wins: 1 });
    expect(r.passedLevel).toBe(1);
    expect(r.habitsMet).toBe(8);
    expect(r.bestStreak).toBe(8);
    const done = achieved(r);
    expect(done.has('streak_7')).toBe(true);
    expect(done.has('streak_30')).toBe(false);
    expect(done.has('level_7')).toBe(false);
  });

  it('los logros tienen ids únicos', () => {
    const ids = ACHIEVEMENTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    // Sin datos, ninguno está hecho y el progreso nunca pasa de la meta.
    const empty = recordsOf(economyOf(withRewards(0), START, PROD), withRewards(0));
    expect(achievementsOf(empty).every((a) => !a.done && a.value <= a.def.goal)).toBe(true);
  });

  it('los aspectos ya no se venden', () => {
    expect(priceOf('skin:ember')).toBe(Infinity);
  });
});

describe('arcanas y arcanas oscuras', () => {
  it('cada carta se desbloquea con una racha distinta de la bestia, de menor a mayor', () => {
    const streaks = ARCANA.map((a) => a.streak);
    expect(new Set(streaks).size).toBe(ARCANA.length);
    expect([...streaks].sort((a, b) => a - b)).toEqual(streaks);
  });

  it('se configuran en la partida (hasta dos) y no se compran', () => {
    for (const a of ARCANA) {
      expect(buildRunConfig(10, 'wanderer', 'withered_woods', {}, { arcana: [a.id] }).arcana).toEqual([a.id]);
      expect(priceOf(`arcana:${a.id}`)).toBe(Infinity);
    }
    const config = buildRunConfig(10, 'wanderer', 'withered_woods', {}, { arcana: ['chaos', 'tragic', 'waltz'] });
    expect(config.arcana).toEqual(['chaos', 'tragic']);
  });

  it('solo se pueden llevar con la racha de la bestia y quedan registradas en la partida', () => {
    // Huevo elegido hace 8 días y el hábito cumplido los 8: racha 8 (Noche sin estrellas pide 5, Vals 20).
    const from = addDays(START, -8);
    let d = setBeast(ensureProfile(emptyHabitsData(), 'Europe/Madrid', from), { egg: 'fire' }, `${from}T07:00:00.000Z`, PROD);
    d = createHabit(d, { name: 'Leer', kind: 'build', period: 'daily', unit: 'min', step: 10, target: 10 }, 'h1', `${from}T07:00:00.000Z`, from);
    for (let i = 0; i < 8; i++) d = logHabit(d, 'h1', 1, `l${i}`, `${addDays(from, i)}T10:00:00.000Z`, addDays(from, i));
    expect(() => startRun(d, 'wanderer', 'withered_woods', { infinite: false, mirror: false }, START, T(1), 0, PROD, ['waltz'])).toThrow(EconomyError);
    expect(() => startRun(d, 'wanderer', 'withered_woods', { infinite: false, mirror: false }, START, T(1), 0, PROD, ['chaos', 'chaos'])).toThrow(EconomyError);
    const e = play(d, 1, { gold: 10, time: 60, kills: 1, won: false, xpLevel: 1 }, ['chaos']);
    expect(economyOf(e, START, PROD).runs.at(-1)?.arcana).toEqual(['chaos']);
  });
});
