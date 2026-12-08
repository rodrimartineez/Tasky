import { isDaily, isDoneOn } from '../core/daily';
import { addDays, isScheduledOn, weekday } from '../core/dueDates';
import { parseReminder, remindsOn } from '../habits/core/reminders';
import type { LocalDate, TaskyData } from '../core/model';
import { todayTasks } from '../core/selectors';
import { active, isMet, targetFor } from '../habits/core/habits';
import type { Habit, HabitLog } from '../habits/core/model';
import { periodKey } from '../habits/core/periods';
import { dueTomorrowReminder, eveningReminder, habitReminder, hash, todayReminder, type Message, type TaskItem } from './messages';

/**
 * Qué notificaciones tocan ahora para un usuario. La Edge Function `tasky-notify` lo llama cada pocos minutos;
 * cada aviso tiene una clave única por día, y los ya enviados no se repiten.
 */

export interface Notice extends Message {
  /** Única por usuario: p. ej. `tasks-morning:2026-12-08` o `habit:<id>:2026-12-08:13:30`. */
  key: string;
  /** Ruta de la app (HashRouter) que abre la notificación al pulsarla. */
  url: string;
}

export interface UserSnapshot {
  userId: string;
  timeZone: string;
  tasks: Pick<TaskyData, 'projects' | 'projectGroups' | 'phases' | 'tasks'>;
  habits: Habit[];
  habitLogs: HabitLog[];
}

/** Franja (minutos desde medianoche) en la que se elige al azar, cada día, el momento de un aviso. */
interface Window {
  from: number;
  span: number;
}

/** Tareas de hoy: entre las 10:30 y las 13:30. */
export const MORNING: Window = { from: 10 * 60 + 30, span: 180 };
/** Tareas de hoy aún pendientes: entre las 18:00 y las 21:00. */
export const EVENING: Window = { from: 18 * 60, span: 180 };
/** Tareas que vencen mañana: entre las 16:00 y las 17:30, entre los otros dos avisos. */
export const DUE_TOMORROW: Window = { from: 16 * 60, span: 90 };
/** Si el aviso no pudo salir a su hora (servidor parado), aún se envía durante este margen; después, ya no. */
const GRACE_MINUTES = 60;

/** Fecha y minutos desde medianoche en una zona horaria. */
export function localClock(instant: Date, timeZone: string): { day: LocalDate; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(instant)
      .map((p) => [p.type, p.value]),
  );
  return { day: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** Minuto del día elegido para un aviso: distinto cada día y por usuario, siempre dentro de su franja. */
export const momentIn = (w: Window, seed: string) => w.from + (hash(seed) % w.span);

const isDue = (target: number, minutes: number) => minutes >= target && minutes < target + GRACE_MINUTES;

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Pendiente hoy: las diarias no hechas hoy y las normales sin completar. */
const pendingToday = (item: TaskItem, today: LocalDate) => (isDaily(item.task) ? !isDoneOn(item.task, today) : item.task.status !== 'done');

/** Completadas hoy entre las que eran para hoy (para decir «llevas 2 de 3»). */
function doneToday(data: UserSnapshot['tasks'], today: LocalDate, timeZone: string): number {
  return data.tasks.filter((t) => {
    if (t.deletedAt) return false;
    if (isDaily(t)) return isDoneOn(t, today);
    return t.status === 'done' && !!t.completedAt && localClock(new Date(t.completedAt), timeZone).day === today && (t.dueDate === today || isScheduledOn(t, today));
  }).length;
}

export function planNotices(user: UserSnapshot, now: Date, alreadySent: ReadonlySet<string>): Notice[] {
  const { day: today, minutes } = localClock(now, user.timeZone);
  const notices: Notice[] = [];
  const add = (key: string, url: string, message: () => Message) => {
    if (!alreadySent.has(key)) notices.push({ key, url, ...message() });
  };
  const seed = (kind: string) => `${user.userId}:${kind}:${today}`;
  const data: TaskyData = { schemaVersion: 1, ideas: [], ideaGroups: [], ...user.tasks };

  // Tareas de hoy: a mediodía, y por la tarde si aún queda alguna.
  const pending = todayTasks(data, today)
    .flatMap((g) => g.items)
    .filter((i) => pendingToday(i, today));
  if (pending.length > 0) {
    if (isDue(momentIn(MORNING, seed('morning')), minutes)) {
      add(`tasks-morning:${today}`, '/', () => todayReminder(seed('morning-text'), pending, today));
    }
    if (isDue(momentIn(EVENING, seed('evening')), minutes)) {
      add(`tasks-evening:${today}`, '/', () => eveningReminder(seed('evening-text'), pending, doneToday(user.tasks, today, user.timeZone)));
    }
  }

  // Fecha límite mañana: se avisa hoy para que dé tiempo.
  const tomorrow = addDays(today, 1);
  if (isDue(momentIn(DUE_TOMORROW, seed('due')), minutes)) {
    const projects = new Map(data.projects.filter((p) => !p.deletedAt).map((p) => [p.id, p]));
    const dueTomorrow = data.tasks
      .filter((t) => !t.deletedAt && t.status !== 'done' && t.dueDate === tomorrow && projects.has(t.projectId))
      .map((task) => ({ task, project: projects.get(task.projectId)! }));
    if (dueTomorrow.length > 0) add(`due-tomorrow:${today}`, '/', () => dueTomorrowReminder(seed('due-text'), dueTomorrow));
  }

  // Hábitos: a cada hora (y día de la semana) elegida, si aún no se ha cumplido (los de reducción, mientras no se haya
  // pasado del límite).
  const isoWeekday = weekday(today) || 7;
  for (const habit of user.habits) {
    if (!active(habit) || habit.reminders.length === 0) continue;
    const key = periodKey(habit.period, today);
    const done = Math.max(0, user.habitLogs.filter((l) => l.habitId === habit.id && l.period === key).reduce((sum, l) => sum + l.delta, 0));
    const target = targetFor(habit, key);
    const pendingHabit = habit.kind === 'build' ? !isMet('build', done, target) : done <= target;
    if (!pendingHabit) continue;
    for (const text of habit.reminders) {
      const reminder = parseReminder(text);
      if (!remindsOn(reminder, isoWeekday) || !isDue(toMinutes(reminder.time), minutes)) continue;
      const noticeKey = `habit:${habit.id}:${today}:${text}`;
      add(noticeKey, `/habits/habit/${habit.id}`, () => habitReminder(noticeKey, habit, done, target));
    }
  }

  return notices;
}
