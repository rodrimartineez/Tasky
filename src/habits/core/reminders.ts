/**
 * Recordatorio de un hábito: hora local y días de la semana en que suena (ISO: 1 = lunes … 7 = domingo; vacío = todos
 * los días). Se guarda como texto: "13:30" o "13:00|1,3,5".
 */
export interface Reminder {
  time: string;
  days: number[];
}

export const REMINDER_PATTERN = /^([01]\d|2[0-3]):[0-5]\d(\|[1-7](,[1-7])*)?$/;

/** Iniciales de los días, de lunes a domingo. */
export const WEEKDAY_LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export function parseReminder(text: string): Reminder {
  const [time, days = ''] = text.split('|');
  return { time, days: days ? days.split(',').map(Number) : [] };
}

/** Texto normalizado: días ordenados y sin repetir; con los 7 días o ninguno, «todos los días». */
export function formatReminder({ time, days }: Reminder): string {
  const unique = [...new Set(days)].filter((d) => d >= 1 && d <= 7).sort();
  return unique.length === 0 || unique.length === 7 ? time : `${time}|${unique.join(',')}`;
}

/** ¿Suena este día de la semana (ISO)? */
export const remindsOn = (reminder: Reminder, isoWeekday: number) => reminder.days.length === 0 || reminder.days.includes(isoWeekday);

/** «L X V», o vacío si suena todos los días. */
export const daysLabel = (days: number[]) => days.map((d) => WEEKDAY_LETTERS[d - 1]).join(' ');
