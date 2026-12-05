import { daysBetween } from './dueDates';
import type { LocalDate, Task } from './model';

type DailyFields = Pick<Task, 'dailyGoal' | 'dailyStart' | 'dailyLog'>;

/** ¿Es una tarea diaria (con un objetivo de días)? */
export const isDaily = (task: Pick<Task, 'dailyGoal'>): boolean => task.dailyGoal !== null;

/** ¿Se hizo ese día? */
export const isDoneOn = (task: Pick<Task, 'dailyLog'>, day: LocalDate): boolean => task.dailyLog.includes(day);

/** ¿Llegó ya al objetivo de días? */
export const reachedGoal = (task: DailyFields): boolean => task.dailyGoal !== null && task.dailyLog.length >= task.dailyGoal;

export interface DailyProgress {
  done: number;
  goal: number;
  remaining: number;
  /** Días desde el inicio hasta hoy (incluido) en que no se hizo. */
  missed: number;
}

/** Progreso de una tarea diaria a fecha de hoy (null si no es diaria). */
export function dailyProgress(task: DailyFields, today: LocalDate): DailyProgress | null {
  if (task.dailyGoal === null || task.dailyStart === null) return null;
  const done = task.dailyLog.length;
  const elapsed = today < task.dailyStart ? 0 : daysBetween(task.dailyStart, today) + 1;
  // Hoy aún no cuenta como fallado: todavía se puede hacer.
  const doneToday = isDoneOn(task, today);
  const missed = Math.max(0, elapsed - done - (elapsed > 0 && !doneToday ? 1 : 0));
  return { done, goal: task.dailyGoal, remaining: Math.max(0, task.dailyGoal - done), missed };
}

/**
 * Campos diarios coherentes: sin objetivo no hay inicio ni registro; con objetivo, inicio obligatorio (por defecto
 * `fallbackStart`) y registro ordenado, sin repetir y sin días anteriores al inicio.
 */
export function cleanDaily(goal: number | null, start: LocalDate | null, log: LocalDate[], fallbackStart: LocalDate): DailyFields {
  if (goal === null) return { dailyGoal: null, dailyStart: null, dailyLog: [] };
  if (!Number.isInteger(goal) || goal < 1) throw new Error('Los días de una tarea diaria deben ser un número entero mayor que 0.');
  const dailyStart = start ?? fallbackStart;
  return { dailyGoal: goal, dailyStart, dailyLog: [...new Set(log)].filter((d) => d >= dailyStart).sort() };
}
