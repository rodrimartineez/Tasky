import { describe, expect, it } from 'vitest';
import { emptyData, parseData } from './data';
import { addDays, daysBetween, dueState, endOfWeek, isScheduledOn, nextScheduledDay, weekday } from './dueDates';
import type { TaskyData } from './model';
import { createProject } from './projects';
import { projectSummariesByStatus, projectTasks, todayTasks } from './selectors';
import { createTask, deleteTask, moveTask, setDailyDay, updateTask } from './tasks';

const T0 = '2026-11-05T10:00:00.000Z';
const T1 = '2026-11-05T11:00:00.000Z';
const TODAY = '2026-11-05';

function setup(): TaskyData {
  let d = createProject(emptyData(), { name: 'P', description: '' }, 'p', T0);
  for (const id of ['a', 'b', 'c']) d = createTask(d, 'p', { title: id.toUpperCase(), description: '', dueDate: null }, id, T0);
  return d;
}
const openIds = (d: TaskyData) => projectTasks(d, 'p').open.map((t) => t.id);

describe('tareas', () => {
  it('se crean al final de la secuencia, pendientes y con título recortado', () => {
    const d = setup();
    expect(openIds(d)).toEqual(['a', 'b', 'c']);
    expect(d.tasks[0]).toMatchObject({ status: 'todo', completedAt: null, title: 'A' });
    expect(() => createTask(d, 'p', { title: ' ', description: '', dueDate: null }, 'x', T0)).toThrow();
  });

  it('moveTask solo cambia el rank de la tarea movida', () => {
    const d = setup();
    const moved = moveTask(d, 'c', null, 'a', T1);
    expect(openIds(moved)).toEqual(['c', 'a', 'b']);
    expect(moved.tasks.filter((t) => t.updatedAt === T1).map((t) => t.id)).toEqual(['c']);
    expect(openIds(moveTask(d, 'a', 'b', 'c', T1))).toEqual(['b', 'a', 'c']);
    expect(openIds(moveTask(d, 'a', 'c', null, T1))).toEqual(['b', 'c', 'a']);
  });

  it('completar fija completedAt, reabrir la limpia y vuelve a su lugar', () => {
    let d = updateTask(setup(), 'b', { status: 'done' }, T1);
    expect(projectTasks(d, 'p').done.map((t) => t.id)).toEqual(['b']);
    expect(d.tasks.find((t) => t.id === 'b')?.completedAt).toBe(T1);
    d = updateTask(d, 'b', { status: 'in_progress' }, T1);
    expect(d.tasks.find((t) => t.id === 'b')?.completedAt).toBeNull();
    expect(openIds(d)).toEqual(['a', 'b', 'c']);
  });

  it('no toca updatedAt si nada cambia y permite quitar la fecha límite', () => {
    let d = updateTask(setup(), 'a', { title: 'A', status: 'todo' }, T1);
    expect(d.tasks[0].updatedAt).toBe(T0);
    d = updateTask(d, 'a', { dueDate: '2026-11-10' }, T1);
    expect(d.tasks[0].dueDate).toBe('2026-11-10');
    expect(updateTask(d, 'a', { dueDate: null }, T1).tasks[0].dueDate).toBeNull();
  });

  it('deleteTask es un borrado lógico', () => {
    const d = deleteTask(setup(), 'a', T1);
    expect(openIds(d)).toEqual(['b', 'c']);
    expect(d.tasks[0].deletedAt).toBe(T1);
  });
});

describe('fechas límite', () => {
  it('clasifica por días de calendario', () => {
    expect(dueState('2026-11-04', TODAY)).toBe('overdue');
    expect(dueState(TODAY, TODAY)).toBe('today');
    expect(dueState('2026-11-06', TODAY)).toBe('tomorrow');
    expect(dueState('2026-11-12', TODAY)).toBe('soon');
    expect(dueState('2026-11-13', TODAY)).toBe('later');
    expect(daysBetween('2026-10-25', '2026-10-26')).toBe(1); // cambio de horario en Europa
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('el resumen del proyecto incluye la próxima fecha y las vencidas (ignorando completadas)', () => {
    let d = setup();
    d = updateTask(d, 'a', { dueDate: '2026-11-01' }, T1);
    d = updateTask(d, 'b', { dueDate: '2026-11-03', status: 'done' }, T1);
    d = updateTask(d, 'c', { dueDate: '2026-11-20' }, T1);
    const [s] = projectSummariesByStatus(d, 'active', TODAY);
    expect(s).toMatchObject({ pending: 2, completed: 1, overdue: 1, nextDue: '2026-11-01' });
  });
});

describe('franja horaria y vistas de la pantalla principal', () => {
  it('por defecto es «Día completo», se puede elegir al crear y se conserva al editar', () => {
    let d = setup();
    expect(d.tasks[0].timeSlot).toBe('all_day');
    d = createTask(d, 'p', { title: 'D', description: '', dueDate: TODAY, timeSlot: 'evening' }, 'd', T0);
    d = updateTask(d, 'd', { title: 'D2' }, T1);
    expect(d.tasks.find((t) => t.id === 'd')).toMatchObject({ title: 'D2', timeSlot: 'evening', updatedAt: T1 });
    const changed = updateTask(d, 'a', { timeSlot: 'morning' }, T1);
    expect(changed.tasks[0]).toMatchObject({ timeSlot: 'morning', updatedAt: T1 });
  });

  it('los datos guardados antes de existir la franja pasan a «Día completo»', () => {
    const legacy: Record<string, unknown> = { ...setup().tasks[0] };
    delete legacy.timeSlot;
    const parsed = parseData({ ...emptyData(), tasks: [legacy] }, T1);
    expect(parsed.tasks[0].timeSlot).toBe('all_day');
  });

  it('la siguiente tarea es la primera no completada según el orden manual', () => {
    let d = setup();
    d = moveTask(d, 'c', null, 'a', T1);
    d = updateTask(d, 'c', { status: 'done' }, T1);
    expect(projectSummariesByStatus(d, 'active', TODAY)[0].nextTask?.id).toBe('a');
    for (const id of ['a', 'b']) d = updateTask(d, id, { status: 'done' }, T1);
    expect(projectSummariesByStatus(d, 'active', TODAY)[0].nextTask).toBeNull();
  });

  it('hoy: solo tareas abiertas con fecha de hoy, agrupadas por franja en orden', () => {
    let d = setup();
    d = createProject(d, { name: 'Otro', description: '' }, 'q', T0);
    d = createTask(d, 'q', { title: 'Noche', description: '', dueDate: TODAY, timeSlot: 'evening' }, 'n', T0);
    d = updateTask(d, 'a', { dueDate: TODAY, timeSlot: 'morning' }, T1);
    d = updateTask(d, 'b', { dueDate: TODAY, status: 'in_progress' }, T1);
    d = updateTask(d, 'c', { dueDate: TODAY, timeSlot: 'morning', status: 'done' }, T1);
    d = createTask(d, 'q', { title: 'Mañana', description: '', dueDate: addDays(TODAY, 1) }, 'm', T0);
    const groups = todayTasks(d, TODAY);
    expect(groups.map((g) => [g.slot, g.items.map((i) => i.task.id)])).toEqual([
      ['morning', ['a']],
      ['evening', ['n']],
      ['all_day', ['b']],
    ]);
    expect(groups[1].items[0].project.name).toBe('Otro');
  });
});

describe('programación y repetición semanal', () => {
  // 2026-11-05 es jueves.
  it('días de la semana y fin de semana (domingo)', () => {
    expect(weekday('2026-11-05')).toBe(4);
    expect(endOfWeek('2026-11-05')).toBe('2026-11-08');
    expect(endOfWeek('2026-11-08')).toBe('2026-11-08');
    expect(endOfWeek('2026-11-09')).toBe('2026-11-15');
  });

  it('guarda los días ordenados y sin repetir; sin días no hay repetición', () => {
    let d = createTask(emptyData(), 'p', { title: 'X', description: '', dueDate: null, scheduledDays: ['2026-11-07', '2026-11-05', '2026-11-07'], repeatWeekly: true }, 'x', T0);
    expect(d.tasks[0]).toMatchObject({ scheduledDays: ['2026-11-05', '2026-11-07'], repeatWeekly: true, dueDate: null });
    d = updateTask(d, 'x', { scheduledDays: [] }, T1);
    expect(d.tasks[0]).toMatchObject({ scheduledDays: [], repeatWeekly: false, updatedAt: T1 });
  });

  it('cambiar solo los días cuenta como cambio; repetir los mismos no', () => {
    const d = createTask(emptyData(), 'p', { title: 'X', description: '', dueDate: null, scheduledDays: ['2026-11-05'] }, 'x', T0);
    expect(updateTask(d, 'x', { scheduledDays: ['2026-11-05'] }, T1).tasks[0].updatedAt).toBe(T0);
    expect(updateTask(d, 'x', { scheduledDays: ['2026-11-06'] }, T1).tasks[0].updatedAt).toBe(T1);
  });

  it('isScheduledOn y nextScheduledDay, con y sin repetición', () => {
    const once = { scheduledDays: ['2026-11-05', '2026-11-07'], repeatWeekly: false };
    expect(isScheduledOn(once, '2026-11-07')).toBe(true);
    expect(isScheduledOn(once, '2026-11-12')).toBe(false);
    expect(nextScheduledDay(once, '2026-11-06')).toBe('2026-11-07');
    expect(nextScheduledDay(once, '2026-11-08')).toBeNull();

    const weekly = { ...once, repeatWeekly: true }; // jueves y sábado
    expect(isScheduledOn(weekly, '2026-11-12')).toBe(true);
    expect(isScheduledOn(weekly, '2026-11-14')).toBe(true);
    expect(isScheduledOn(weekly, '2026-11-13')).toBe(false);
    expect(isScheduledOn(weekly, '2026-10-29')).toBe(false); // antes del primer día
    expect(nextScheduledDay(weekly, '2026-11-08')).toBe('2026-11-12');
  });

  it('«Hoy» incluye las programadas para hoy (también por repetición) y las que vencen hoy', () => {
    let d = createProject(emptyData(), { name: 'P', description: '' }, 'p', T0);
    d = createTask(d, 'p', { title: 'Programada', description: '', dueDate: null, scheduledDays: ['2026-10-29'], repeatWeekly: true }, 'w', T0);
    d = createTask(d, 'p', { title: 'Vence', description: '', dueDate: TODAY }, 'v', T0);
    d = createTask(d, 'p', { title: 'Otro día', description: '', dueDate: null, scheduledDays: ['2026-11-06'] }, 'o', T0);
    expect(todayTasks(d, TODAY).flatMap((g) => g.items.map((i) => i.task.id)).sort()).toEqual(['v', 'w']);
    expect(todayTasks(d, '2026-11-07')).toEqual([]);
  });
});

describe('tareas diarias', () => {
  const D1 = '2026-11-05';
  const D2 = '2026-11-06';
  const D3 = '2026-11-07';
  const daily = (goal: number, extra: Partial<Parameters<typeof createTask>[2]> = {}) =>
    createTask(
      createProject(emptyData(), { name: 'P', description: '' }, 'p', T0),
      'p',
      { title: 'Vocabulario', description: '', dueDate: null, dailyGoal: goal, dailyStart: D1, ...extra },
      'd',
      T0,
    );
  const get = (d: TaskyData) => d.tasks.find((t) => t.id === 'd')!;

  it('crear una diaria borra la programación y empieza hoy por defecto', () => {
    const d = daily(3, { scheduledDays: [D2], repeatWeekly: true, dailyStart: null });
    expect(get(d)).toMatchObject({ dailyGoal: 3, dailyStart: TODAY, dailyLog: [], scheduledDays: [], repeatWeekly: false });
  });

  it('setDailyDay marca, es idempotente y rechaza días futuros o anteriores al inicio', () => {
    const d = daily(3);
    const marked = setDailyDay(d, 'd', D1, true, D1, T1);
    expect(get(marked)).toMatchObject({ dailyLog: [D1], status: 'todo', completedAt: null, updatedAt: T1 });
    expect(setDailyDay(marked, 'd', D1, true, D1, T1)).toBe(marked);
    expect(setDailyDay(d, 'd', D1, false, D1, T1)).toBe(d);
    expect(() => setDailyDay(d, 'd', D2, true, D1, T1)).toThrow();
    expect(() => setDailyDay(d, 'd', '2026-11-04', true, D1, T1)).toThrow();
    expect(() => setDailyDay(setup(), 'a', D1, true, D1, T1)).toThrow();
  });

  it('al llegar al objetivo se completa con completedAt; desmarcar un día la reabre', () => {
    let d = daily(2);
    d = setDailyDay(d, 'd', D1, true, D2, T0);
    d = setDailyDay(d, 'd', D3, true, D3, T1); // días no seguidos
    expect(get(d)).toMatchObject({ status: 'done', completedAt: T1, dailyLog: [D1, D3] });
    d = setDailyDay(d, 'd', D3, false, D3, T1);
    expect(get(d)).toMatchObject({ status: 'todo', completedAt: null, dailyLog: [D1] });
  });

  it('bajar el objetivo a <= días hechos la completa; subirlo en una completada la reabre', () => {
    let d = setDailyDay(daily(5), 'd', D1, true, D1, T0);
    d = setDailyDay(d, 'd', D2, true, D2, T0);
    d = updateTask(d, 'd', { dailyGoal: 2 }, T1);
    expect(get(d)).toMatchObject({ status: 'done', completedAt: T1 });
    d = updateTask(d, 'd', { dailyGoal: 4 }, T1);
    expect(get(d)).toMatchObject({ status: 'todo', completedAt: null, dailyLog: [D1, D2] });
  });

  it('reabrir a mano una completada quita su último día hecho', () => {
    let d = setDailyDay(daily(2), 'd', D1, true, D1, T0);
    d = setDailyDay(d, 'd', D2, true, D2, T0);
    d = updateTask(d, 'd', { status: 'todo' }, T1);
    expect(get(d)).toMatchObject({ status: 'todo', completedAt: null, dailyLog: [D1] });
  });

  it('dailyGoal null la vuelve normal y borra el registro; una normal puede pasar a diaria', () => {
    let d = setDailyDay(daily(3), 'd', D1, true, D1, T0);
    d = updateTask(d, 'd', { dailyGoal: null }, T1);
    expect(get(d)).toMatchObject({ dailyGoal: null, dailyStart: null, dailyLog: [] });
    d = updateTask(setup(), 'a', { dailyGoal: 4, dailyStart: D2, scheduledDays: [D3] }, T1);
    expect(d.tasks.find((t) => t.id === 'a')).toMatchObject({ dailyGoal: 4, dailyStart: D2, scheduledDays: [] });
  });
});

