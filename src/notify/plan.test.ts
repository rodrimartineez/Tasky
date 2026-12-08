import { describe, expect, it } from 'vitest';
import type { Project, Task } from '../core/model';
import type { Habit, HabitLog } from '../habits/core/model';
import { DUE_TOMORROW, EVENING, MORNING, momentIn, planNotices, type UserSnapshot } from './plan';

const stamp = '2026-01-01T00:00:00.000Z';
const TODAY = '2026-12-08';
const USER = 'user-1';
const TZ = 'Europe/Madrid';

const project: Project = { id: 'p1', name: 'Wynot', description: '', status: 'active', rank: null, createdAt: stamp, updatedAt: stamp, deletedAt: null };

const task = (id: string, patch: Partial<Task> = {}): Task => ({
  id,
  projectId: 'p1',
  phaseId: null,
  groupId: null,
  title: `Tarea ${id}`,
  description: '',
  status: 'todo',
  dueDate: null,
  timeSlot: 'all_day',
  scheduledDays: [],
  repeatWeekly: false,
  dailyGoal: null,
  dailyStart: null,
  dailyLog: [],
  rank: 'a0',
  completedAt: null,
  createdAt: stamp,
  updatedAt: stamp,
  deletedAt: null,
  ...patch,
});

const habit = (patch: Partial<Habit> = {}): Habit => ({
  id: 'h1',
  name: 'Beber agua',
  kind: 'build',
  period: 'daily',
  unit: 'vasos',
  step: 1,
  targets: [{ since: '2026-01-01', value: 8 }],
  archivedAt: null,
  rank: null,
  reminders: ['13:30', '21:30'],
  createdAt: stamp,
  updatedAt: stamp,
  deletedAt: null,
  ...patch,
});

const log = (delta: number): HabitLog => ({ id: `l${delta}`, habitId: 'h1', period: TODAY, delta, createdAt: stamp, updatedAt: stamp, deletedAt: null });

const snapshot = (tasks: Task[], habits: Habit[] = [], habitLogs: HabitLog[] = []): UserSnapshot => ({
  userId: USER,
  timeZone: TZ,
  tasks: { projects: [project], projectGroups: [], phases: [], tasks },
  habits,
  habitLogs,
});

/** Instante de hoy a esa hora en Madrid (UTC+1 en diciembre). */
const at = (minutes: number) => new Date(Date.UTC(2026, 11, 8, 0, minutes) - 3600_000);
const seed = (kind: string) => `${USER}:${kind}:${TODAY}`;
const keys = (s: UserSnapshot, minutes: number, sent: string[] = []) => planNotices(s, at(minutes), new Set(sent)).map((n) => n.key);

describe('planNotices', () => {
  const todayTask = task('1', { dueDate: TODAY });
  const morning = momentIn(MORNING, seed('morning'));
  const evening = momentIn(EVENING, seed('evening'));

  it('elige cada día un momento dentro de cada franja', () => {
    expect(morning).toBeGreaterThanOrEqual(10 * 60 + 30);
    expect(morning).toBeLessThan(13 * 60 + 30);
    expect(evening).toBeGreaterThanOrEqual(18 * 60);
    expect(evening).toBeLessThan(21 * 60);
  });

  it('avisa de las tareas de hoy a su hora, no antes, y no repite lo ya enviado', () => {
    const s = snapshot([todayTask]);
    expect(keys(s, morning - 1)).toEqual([]);
    expect(keys(s, morning)).toEqual([`tasks-morning:${TODAY}`]);
    expect(keys(s, morning + 10, [`tasks-morning:${TODAY}`])).toEqual([]);
    // Pasado el margen ya no se envía (p. ej. si el servidor estuvo parado).
    expect(keys(s, morning + 61)).toEqual([]);
  });

  it('por la tarde solo avisa si queda algo pendiente', () => {
    expect(keys(snapshot([todayTask]), evening)).toEqual([`tasks-evening:${TODAY}`]);
    expect(keys(snapshot([{ ...todayTask, status: 'done', completedAt: at(600).toISOString() }]), evening)).toEqual([]);
    // Las diarias ya hechas hoy no cuentan como pendientes.
    const daily = task('2', { dailyGoal: 10, dailyStart: '2026-12-01', dailyLog: [TODAY] });
    expect(keys(snapshot([daily]), evening)).toEqual([]);
  });

  it('el mensaje de la tarde dice cuánto llevas hecho y qué falta', () => {
    const done = task('3', { scheduledDays: [TODAY], status: 'done', completedAt: at(600).toISOString() });
    const [notice] = planNotices(snapshot([todayTask, done]), at(evening), new Set());
    expect(notice.body).toContain('Llevas 1 de 2');
    expect(`${notice.title} ${notice.body}`).toContain('Tarea 1');
  });

  it('el día antes de la fecha límite avisa de que mañana es el último día', () => {
    const due = momentIn(DUE_TOMORROW, seed('due'));
    const [notice] = planNotices(snapshot([task('4', { dueDate: '2026-12-09' })]), at(due), new Set());
    expect(notice.key).toBe(`due-tomorrow:${TODAY}`);
    expect(`${notice.title} ${notice.body}`).toMatch(/mañana/i);
  });

  it('recuerda un hábito a cada hora elegida mientras no esté cumplido', () => {
    const s = snapshot([], [habit()], [log(3)]);
    const [notice] = planNotices(s, at(13 * 60 + 30), new Set());
    expect(notice.key).toBe(`habit:h1:${TODAY}:13:30`);
    expect(notice.url).toBe('/habits/habit/h1');
    expect(notice.title).toContain('💧');
    expect(keys(s, 21 * 60 + 35)).toEqual([`habit:h1:${TODAY}:21:30`]);
    // Cumplido: ya no se avisa.
    expect(keys(snapshot([], [habit()], [log(8)]), 21 * 60 + 30)).toEqual([]);
    // Archivado o sin recordatorios: tampoco.
    expect(keys(snapshot([], [habit({ archivedAt: stamp })]), 13 * 60 + 30)).toEqual([]);
  });

  it('los recordatorios con días solo suenan esos días de la semana, mientras la semana no esté cumplida', () => {
    // 2026-12-08 es martes (2).
    const weekly = (reminders: string[]) =>
      habit({ name: 'Ir al gimnasio', period: 'weekly', unit: 'veces', reminders, targets: [{ since: '2026-01-01', value: 3 }] });
    const weekLog = (delta: number): HabitLog => ({ ...log(delta), period: 'W2026-12-07' });
    expect(keys(snapshot([], [weekly(['13:00|1,3,5'])]), 13 * 60)).toEqual([]);
    expect(keys(snapshot([], [weekly(['13:00|2,4'])], [weekLog(1)]), 13 * 60)).toEqual([`habit:h1:${TODAY}:13:00|2,4`]);
    expect(keys(snapshot([], [weekly(['13:00|2,4'])], [weekLog(3)]), 13 * 60)).toEqual([]);
  });

  it('en los hábitos de reducción solo avisa mientras no se haya pasado del límite', () => {
    const reduce = habit({ name: 'Fumar', kind: 'reduce', unit: 'cigarros', targets: [{ since: '2026-01-01', value: 3 }] });
    expect(keys(snapshot([], [reduce], [log(2)]), 13 * 60 + 30)).toHaveLength(1);
    expect(keys(snapshot([], [reduce], [log(4)]), 13 * 60 + 30)).toEqual([]);
  });
});
