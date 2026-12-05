import { describe, expect, it } from 'vitest';
import { cleanDaily, dailyProgress, isDaily, isDoneOn, reachedGoal } from './daily';

const task = (dailyGoal: number | null, dailyStart: string | null, dailyLog: string[]) => ({ dailyGoal, dailyStart, dailyLog });

describe('tareas diarias (daily)', () => {
  it('isDaily, isDoneOn y reachedGoal', () => {
    expect(isDaily(task(null, null, []))).toBe(false);
    expect(isDaily(task(3, '2026-11-01', []))).toBe(true);
    expect(isDoneOn(task(3, '2026-11-01', ['2026-11-02']), '2026-11-02')).toBe(true);
    expect(isDoneOn(task(3, '2026-11-01', ['2026-11-02']), '2026-11-03')).toBe(false);
    expect(reachedGoal(task(2, '2026-11-01', ['2026-11-01']))).toBe(false);
    expect(reachedGoal(task(2, '2026-11-01', ['2026-11-01', '2026-11-03']))).toBe(true);
    expect(reachedGoal(task(null, null, []))).toBe(false);
  });

  it('dailyProgress cuenta hechos, restantes y días fallados (hoy aún no cuenta como fallado)', () => {
    expect(dailyProgress(task(null, null, []), '2026-11-05')).toBeNull();
    // Día 1 (hoy), sin hacer: aún no se ha fallado nada.
    expect(dailyProgress(task(5, '2026-11-05', []), '2026-11-05')).toEqual({ done: 0, goal: 5, remaining: 5, missed: 0 });
    // Empezó el 1, hecho el 1 y el 3; hoy es el 5 sin hacer: fallados el 2 y el 4.
    expect(dailyProgress(task(5, '2026-11-01', ['2026-11-01', '2026-11-03']), '2026-11-05')).toEqual({
      done: 2,
      goal: 5,
      remaining: 3,
      missed: 2,
    });
    // Hecho también hoy: solo el 2 y el 4 fallados.
    expect(dailyProgress(task(5, '2026-11-01', ['2026-11-01', '2026-11-03', '2026-11-05']), '2026-11-05')).toMatchObject({ done: 3, missed: 2 });
    // Aún no ha empezado.
    expect(dailyProgress(task(5, '2026-11-10', []), '2026-11-05')).toEqual({ done: 0, goal: 5, remaining: 5, missed: 0 });
  });

  it('cleanDaily: sin objetivo limpia todo; con objetivo ordena, deduplica y descarta días anteriores al inicio', () => {
    expect(cleanDaily(null, '2026-11-01', ['2026-11-02'], '2026-11-05')).toEqual({ dailyGoal: null, dailyStart: null, dailyLog: [] });
    expect(cleanDaily(3, null, [], '2026-11-05')).toEqual({ dailyGoal: 3, dailyStart: '2026-11-05', dailyLog: [] });
    expect(cleanDaily(3, '2026-11-02', ['2026-11-04', '2026-11-01', '2026-11-03', '2026-11-04'], '2026-11-05')).toEqual({
      dailyGoal: 3,
      dailyStart: '2026-11-02',
      dailyLog: ['2026-11-03', '2026-11-04'],
    });
    expect(() => cleanDaily(0, null, [], '2026-11-05')).toThrow();
    expect(() => cleanDaily(1.5, null, [], '2026-11-05')).toThrow();
  });
});
