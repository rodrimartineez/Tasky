import { describe, expect, it } from 'vitest';
import { emptyHabitsData } from './data';
import { economyOf } from './economy';
import { amountIn, amountsOf, archiveHabit, deleteHabit, ensureProfile, evaluateRewards, logHabit, updateHabit } from './habits';
import type { HabitsData, LedgerEntry } from './model';
import type { GameRelease } from './release';
import { ensureScreenHabit, screenMinutesByDay, SCREEN_HABIT_ID, SCREEN_REWARD_POINTS, setScreenTotal } from './screenTime';

const PROD: GameRelease = { testMode: false, season: 1, startsOn: null };
const DAY = '2026-11-10';
const NEXT = '2026-11-11';
const T = (h: number) => new Date(Date.UTC(2026, 10, 10, h)).toISOString();

const base = () => ensureScreenHabit(ensureProfile(emptyHabitsData(), 'UTC', DAY), DAY);
const session = (start: string, seconds: number, createdAt = start): LedgerEntry => ({
  id: `screen:${Date.parse(start)}`,
  kind: 'screen_time',
  points: seconds,
  gold: 0,
  habitId: SCREEN_HABIT_ID,
  period: start.slice(0, 10),
  details: { source: 'ios_shortcut' },
  createdAt,
  updatedAt: createdAt,
  deletedAt: null,
});
const withLedger = (d: HabitsData, ...e: LedgerEntry[]): HabitsData => ({ ...d, ledger: [...d.ledger, ...e] });

describe('hábito especial de tiempo de uso', () => {
  it('existe siempre, con límite de 6 h, y no se borra, archiva ni registra a mano', () => {
    let d = base();
    const habit = d.habits.find((h) => h.id === SCREEN_HABIT_ID)!;
    expect(habit.targets[0].value).toBe(360);
    expect(ensureScreenHabit(d, DAY)).toBe(d);
    expect(deleteHabit(d, SCREEN_HABIT_ID, T(1))).toBe(d);
    expect(archiveHabit(d, SCREEN_HABIT_ID, true, T(1))).toBe(d);
    expect(logHabit(d, SCREEN_HABIT_ID, 1, 'x', T(1), DAY)).toBe(d);
    d = updateHabit(d, SCREEN_HABIT_ID, { name: 'Otro', target: 240 }, T(1), DAY);
    const edited = d.habits.find((h) => h.id === SCREEN_HABIT_ID)!;
    expect(edited.name).toBe('Tiempo de uso del móvil');
    expect(edited.targets.at(-1)!.value).toBe(240);
  });

  it('suma las sesiones del día y un total a mano sustituye lo anterior', () => {
    let d = withLedger(base(), session(T(8), 1800), session(T(9), 600));
    expect(screenMinutesByDay(d).get(DAY)).toBe(40);
    d = setScreenTotal(d, DAY, 90, T(10));
    d = withLedger(d, session(T(11), 300, T(11)));
    expect(screenMinutesByDay(d).get(DAY)).toBe(95);
    expect(amountIn(amountsOf(d), SCREEN_HABIT_ID, DAY)).toBe(95);
  });

  it('bajo el límite da 1 intento y 2000 puntos al cerrar el día; por encima, nada', () => {
    const ok = evaluateRewards(withLedger(base(), session(T(8), 3 * 3600)), NEXT, T(30));
    const eco = economyOf(ok, NEXT, PROD);
    expect(eco.available).toBe(1);
    expect(eco.points).toBe(SCREEN_REWARD_POINTS);

    const over = evaluateRewards(withLedger(base(), session(T(1), 3 * 3600), session(T(5), 3 * 3600), session(T(9), 600)), NEXT, T(30));
    expect(economyOf(over, NEXT, PROD).available).toBe(0);
  });

  it('un día sin datos no se puede comprobar y no da recompensa', () => {
    const d = evaluateRewards(base(), NEXT, T(30));
    expect(d.ledger.filter((e) => e.kind === 'habit_reward')).toHaveLength(0);
  });
});
