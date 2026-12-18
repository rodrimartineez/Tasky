import { describe, expect, it } from 'vitest';
import { emptyHabitsData, parseHabitsData } from './data';
import {
  amountIn,
  amountsOf,
  compareHabits,
  createHabit,
  ensureProfile,
  history,
  logHabit,
  reorderHabits,
  streaks,
  targetFor,
  updateHabit,
  type HabitInput,
} from './habits';
import type { HabitsData } from './model';
import { dateInZone, periodKey, periodsBetween } from './periods';
import { SHIELD_EVERY } from './rewards';
import { busyDaysOf, setBusyDay } from './beast';
import { mergeHabitsRemote, noHabitsRecords, pendingHabitsChanges, rememberHabitsVersions } from './sync';

/** Periodos cerrados y cumplidos del hábito (los que dan energía y ADN), del más antiguo al más reciente. */
const metPeriods = (d: HabitsData, index: number, today: string) =>
  history(d.habits[index], amountsOf(d), TZ, today)
    .filter((r) => r.closed && r.met)
    .map((r) => r.key);

const TZ = 'Europe/Madrid';
const T0 = '2026-11-02T08:00:00.000Z'; // lunes 2 de noviembre, 09:00 en Madrid

const read: HabitInput = { name: 'Leer', kind: 'build', period: 'daily', unit: 'min', step: 10, target: 30 };
const face: HabitInput = { name: 'Tocarse la cara', kind: 'reduce', period: 'daily', unit: 'veces', step: 1, target: 10 };
const gym: HabitInput = { name: 'Ejercicio', kind: 'build', period: 'weekly', unit: 'veces', step: 1, target: 3 };

let seq = 0;
const id = () => `id-${++seq}`;

function setup(...inputs: HabitInput[]): { data: HabitsData; ids: string[] } {
  let data = ensureProfile(emptyHabitsData(), TZ, '2026-11-02');
  const ids: string[] = [];
  for (const input of inputs) {
    const habitId = id();
    ids.push(habitId);
    data = createHabit(data, input, habitId, T0, '2026-11-02');
  }
  return { data, ids };
}

const log = (data: HabitsData, habitId: string, day: string, times = 1, direction: 1 | -1 = 1) => {
  for (let i = 0; i < times; i++) data = logHabit(data, habitId, direction, id(), `${day}T10:00:00.000Z`, day);
  return data;
};

describe('periodos', () => {
  it('agrupa las semanas de lunes a domingo', () => {
    expect(periodKey('weekly', '2026-11-08')).toBe('W2026-11-02'); // domingo
    expect(periodKey('weekly', '2026-11-09')).toBe('W2026-11-09'); // lunes
    expect(periodKey('weekly', '2027-01-01')).toBe('W2026-12-28'); // cruza el año
  });

  it('respeta la zona horaria y los cambios de hora', () => {
    // 25 de octubre de 2026: cambio de hora en Madrid (día de 25 h).
    expect(dateInZone(new Date('2026-10-25T22:59:59.000Z'), TZ)).toBe('2026-10-25');
    expect(dateInZone(new Date('2026-10-25T23:00:00.000Z'), TZ)).toBe('2026-10-26');
    // 29 de marzo de 2026: día de 23 h.
    expect(dateInZone(new Date('2026-03-29T21:59:59.000Z'), TZ)).toBe('2026-03-29');
    expect(dateInZone(new Date('2026-03-29T22:00:00.000Z'), TZ)).toBe('2026-03-30');
    expect(periodsBetween('2026-03-28', '2026-03-31')).toEqual(['2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31']);
  });
});

describe('registro', () => {
  it('suma pasos y deshace sin bajar de cero', () => {
    const { data, ids } = setup(read);
    let d = log(data, ids[0], '2026-11-02', 2);
    expect(amountIn(amountsOf(d), ids[0], '2026-11-02')).toBe(20);
    d = log(d, ids[0], '2026-11-02', 5, -1);
    expect(amountIn(amountsOf(d), ids[0], '2026-11-02')).toBe(0);
    expect(d.logs.reduce((s, l) => s + l.delta, 0)).toBe(0);
  });

  it('suma decimales sin errores de coma flotante', () => {
    const { data, ids } = setup({ ...read, step: 0.1, target: 0.3 });
    const d = log(data, ids[0], '2026-11-02', 3);
    expect(amountIn(amountsOf(d), ids[0], '2026-11-02')).toBe(0.3);
  });
});

describe('periodos cumplidos', () => {
  it('cuenta el diario cumplido solo al cerrar el día', () => {
    const { data, ids } = setup(read);
    const d = log(data, ids[0], '2026-11-02', 3);
    expect(metPeriods(d, 0, '2026-11-02')).toEqual([]); // el día sigue abierto
    expect(metPeriods(d, 0, '2026-11-03')).toEqual(['2026-11-02']);
  });

  it('no cuenta nada si no se cumple el objetivo', () => {
    const { data, ids } = setup(read);
    const d = log(data, ids[0], '2026-11-02', 2);
    expect(metPeriods(d, 0, '2026-11-03')).toEqual([]);
  });

  it('recupera los días en los que no se abrió la app', () => {
    const { data, ids } = setup(read);
    let d = data;
    for (const day of ['2026-11-02', '2026-11-03', '2026-11-05']) d = log(d, ids[0], day, 3);
    expect(metPeriods(d, 0, '2026-11-10')).toHaveLength(3);
  });

  it('hábito de reducción: cumple sin pasarse del límite (llegar justo al límite cuenta)', () => {
    const { data, ids } = setup(face);
    let d = log(data, ids[0], '2026-11-02', 10); // justo el límite
    d = log(d, ids[0], '2026-11-03', 11); // se pasa
    // 4 de noviembre: sin registros → cumplido.
    expect(metPeriods(d, 0, '2026-11-05')).toEqual(['2026-11-02', '2026-11-04']);
  });

  it('semanal: cuenta al terminar el domingo, sin parciales', () => {
    const { data, ids } = setup(gym, { ...gym, name: 'Caminar', target: 4 });
    let d = log(data, ids[0], '2026-11-03', 2);
    d = log(d, ids[0], '2026-11-08', 1); // domingo
    d = log(d, ids[1], '2026-11-04', 3); // 3 de 4: nada
    expect(metPeriods(d, 0, '2026-11-08')).toEqual([]);
    expect(metPeriods(d, 0, '2026-11-09')).toEqual(['W2026-11-02']);
    expect(metPeriods(d, 1, '2026-11-09')).toEqual([]);
  });

  it('el domingo se cierran a la vez los diarios del domingo y la semana', () => {
    const { data, ids } = setup(read, gym);
    let d = log(data, ids[0], '2026-11-08', 3);
    d = log(d, ids[1], '2026-11-08', 3);
    expect(metPeriods(d, 0, '2026-11-09').length + metPeriods(d, 1, '2026-11-09').length).toBe(2);
  });

  it('cambiar el objetivo no reescribe el pasado', () => {
    const { data, ids } = setup(read);
    let d = log(data, ids[0], '2026-11-02', 1); // 10 de 30
    d = updateHabit(d, ids[0], { target: 10 }, '2026-11-03T08:00:00.000Z', '2026-11-03');
    d = log(d, ids[0], '2026-11-03', 1); // 10 de 10
    const habit = d.habits[0];
    expect(targetFor(habit, '2026-11-02')).toBe(30);
    expect(targetFor(habit, '2026-11-03')).toBe(10);
    expect(metPeriods(d, 0, '2026-11-04')).toEqual(['2026-11-03']);
  });

  it('registros simultáneos en dos dispositivos se suman', () => {
    const { data, ids } = setup(read);
    const a = log(data, ids[0], '2026-11-02', 2);
    const b = log(data, ids[0], '2026-11-02', 1);
    const merged = mergeHabitsRemote(a, { ...noHabitsRecords(), logs: b.logs });
    expect(amountIn(amountsOf(merged), ids[0], '2026-11-02')).toBe(30);
  });
});

describe('hábitos de reducción', () => {
  it('al cerrar el día cuentan si no se pasa del límite (9 o 10 de 10) y nada con 11', () => {
    const { data, ids } = setup(face);
    let d = log(data, ids[0], '2026-11-02', 9);
    d = log(d, ids[0], '2026-11-03', 10);
    d = log(d, ids[0], '2026-11-04', 11);
    for (let i = 5; i <= 12; i++) d = log(d, ids[0], `2026-11-${String(i).padStart(2, '0')}`, 2);
    // Antes de cerrar el día no cuenta.
    expect(metPeriods(log(data, ids[0], '2026-11-02', 3), 0, '2026-11-02')).toHaveLength(0);
    const met = metPeriods(d, 0, '2026-11-13');
    expect(met).not.toContain('2026-11-04');
    expect(met).toHaveLength(10);
  });
});

describe('racha tras un fallo', () => {
  it('romper la racha la deja en 1 al volver a cumplir, y se conserva la mejor', () => {
    const { data, ids } = setup(read);
    let d = data;
    // Falla dos días seguidos (5 y 6): el día libre ganado salva el primero, pero el segundo rompe la racha.
    for (const day of ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-07']) d = log(d, ids[0], day, 3);
    const results = history(d.habits[0], amountsOf(d), TZ, '2026-11-08');
    expect(streaks(results, 'build', true)).toMatchObject({ current: 1, best: 3 });
  });
});

describe('escudo de racha', () => {
  const days = (from: number, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 10, from + i)).toISOString().slice(0, 10));

  const dayN = (n: number) => days(n, 1)[0];
  const N = SHIELD_EVERY;

  it(`${SHIELD_EVERY} días cumplidos dan un día libre que salva un día fallado`, () => {
    const { data, ids } = setup(read);
    let d = data;
    // Cumple N días desde el 2 de noviembre, falla el siguiente y vuelve a cumplir N − 1 (aún sin otro día libre).
    for (const day of [...days(2, N), ...days(N + 3, N - 1)]) d = log(d, ids[0], day, 3);
    const today = dayN(N + 3 + N - 1);
    const results = history(d.habits[0], amountsOf(d), TZ, today);
    expect(results.find((r) => r.key === dayN(N + 2))).toMatchObject({ met: false, shielded: true });
    // El día salvado no cuenta para el siguiente día libre: solo los cumplidos después.
    expect(streaks(results, 'build', true)).toMatchObject({ current: N + N - 1, shield: false, charge: N - 1 });
  });

  it('no se acumula: con el doble de días seguidos sigue habiendo un solo día libre', () => {
    const { data, ids } = setup(read);
    let d = data;
    for (const day of days(2, N * 2)) d = log(d, ids[0], day, 3);
    const results = history(d.habits[0], amountsOf(d), TZ, dayN(N * 2 + 2));
    expect(streaks(results, 'build', true)).toMatchObject({ current: N * 2, shield: true, charge: 0 });
  });

  it('sin escudo (menos días) un fallo rompe la racha, y el escudo se gasta una sola vez', () => {
    const { data, ids } = setup(read);
    let d = data;
    for (const day of [...days(2, N - 1), ...days(N + 2, 2)]) d = log(d, ids[0], day, 3); // falla 1 día antes del escudo
    let results = history(d.habits[0], amountsOf(d), TZ, dayN(N + 4));
    expect(results.find((r) => r.key === dayN(N + 1))?.shielded).toBe(false);
    expect(streaks(results, 'build', true).current).toBe(2);
    let e = data;
    for (const day of [...days(2, N), ...days(N + 4, 2)]) e = log(e, ids[0], day, 3); // falla 2 días seguidos
    results = history(e.habits[0], amountsOf(e), TZ, dayN(N + 6));
    expect(results.find((r) => r.key === dayN(N + 2))?.shielded).toBe(true);
    expect(results.find((r) => r.key === dayN(N + 3))?.shielded).toBe(false);
    expect(streaks(results, 'build', true)).toMatchObject({ current: 2, best: N });
  });
});

describe('rachas', () => {
  it('cuenta la racha actual y la mejor', () => {
    const { data, ids } = setup(read);
    let d = data;
    for (const day of ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-06', '2026-11-07']) d = log(d, ids[0], day, 3);
    const results = history(d.habits[0], amountsOf(d), TZ, '2026-11-08');
    // Hoy (8) aún sin registrar: no rompe la racha.
    expect(streaks(results, 'build')).toMatchObject({ current: 2, best: 3 });
    const withToday = log(d, ids[0], '2026-11-08', 3);
    expect(streaks(history(withToday.habits[0], amountsOf(withToday), TZ, '2026-11-08'), 'build').current).toBe(3);
  });

  it('en reducción el día en curso solo cuenta al cerrarse', () => {
    const { data } = setup(face);
    const results = history(data.habits[0], amountsOf(data), TZ, '2026-11-04');
    expect(streaks(results, 'reduce')).toMatchObject({ current: 2, best: 2 });
  });

  it('un día ocupado congela el hábito diario sin romper racha, gastar escudo ni resetear su carga; si se cumple, suma', () => {
    const { data, ids } = setup(read);
    let d = data;
    // Cumple días 2, 3, 4 (gana escudo, carga 0) y día 5 (racha 4). Día 6 ocupado sin cumplir.
    for (const day of ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05']) d = log(d, ids[0], day, 3);
    d = setBusyDay(d, '2026-11-06', true, '2026-11-06T12:00:00.000Z');
    let results = history(d.habits[0], amountsOf(d), TZ, '2026-11-07', busyDaysOf(d));
    expect(results.find((r) => r.key === '2026-11-06')).toMatchObject({ met: false, shielded: false, frozen: true });
    expect(streaks(results, 'build', true)).toMatchObject({ current: 4, shield: true, charge: 0 });

    // Si sí se cumple en día ocupado, cuenta normal y suma racha
    const doneOnBusy = log(d, ids[0], '2026-11-06', 3);
    results = history(doneOnBusy.habits[0], amountsOf(doneOnBusy), TZ, '2026-11-07', busyDaysOf(doneOnBusy));
    expect(results.find((r) => r.key === '2026-11-06')).toMatchObject({ met: true, frozen: false });
    expect(streaks(results, 'build', true).current).toBe(5);
  });
});

describe('datos y sincronización', () => {
  it('valida y conserva el documento', () => {
    const { data, ids } = setup(read);
    const d = log(data, ids[0], '2026-11-02', 3);
    expect(parseHabitsData(JSON.parse(JSON.stringify(d)), T0)).toEqual(d);
    expect(() => parseHabitsData({ schemaVersion: 99 }, T0)).toThrow();
  });

  it('detecta lo pendiente de enviar', () => {
    const { data, ids } = setup(read);
    const d = log(data, ids[0], '2026-11-02');
    const versions = new Map<string, string>();
    const pending = pendingHabitsChanges(d, versions);
    expect([pending.profile.length, pending.habits.length, pending.logs.length]).toEqual([1, 1, 1]);
    rememberHabitsVersions(versions, pending);
    const after = pendingHabitsChanges(d, versions);
    expect(after.habits.length + after.logs.length + after.profile.length).toBe(0);
  });
});

describe('orden manual', () => {
  it('reordena un grupo y los hábitos nuevos sin rank van detrás', () => {
    const { data, ids } = setup(read, face, gym);
    const order = (d: HabitsData) => d.habits.slice().sort(compareHabits).map((h) => h.id);
    expect(order(data)).toEqual(ids);
    const moved = reorderHabits(data, [ids[2], ids[0], ids[1]], '2026-11-03T08:00:00.000Z');
    expect(order(moved)).toEqual([ids[2], ids[0], ids[1]]);
    const added = createHabit(moved, read, 'nuevo', T0, '2026-11-02');
    expect(order(added).at(-1)).toBe('nuevo');
  });
});
