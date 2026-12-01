import type { LocalDate, Timestamp } from '../../core/model';
import type { Habit, HabitsData, LedgerEntry } from './model';

/**
 * Hábito especial «Tiempo de uso del móvil» (ATAJO_TIEMPO_USO_IOS.md).
 *
 * iOS no deja leer el total de Tiempo de uso a ninguna app ni Atajo (Apple lo encierra en DeviceActivityReport, que
 * solo pinta en pantalla). Lo viable sin app nativa es medirlo con dos automatizaciones de Atajos («al abrir» y «al
 * cerrar» una app): cada sesión cerrada llega a Supabase (`ingest_screen_time`) como un asiento inmutable
 * `screen:<inicio>` con sus segundos en `points`. Si el total medido se desvía del de Ajustes, se puede fijar a mano:
 * un asiento `screen_total:<día>:<instante>` sustituye lo medido hasta ese momento (las sesiones posteriores se suman).
 *
 * Es un hábito de reducir diario con id fijo: siempre existe, no se borra ni se archiva y solo se cambia su límite
 * (en minutos). Un día sin ningún dato no se puede comprobar, así que no cuenta como cumplido ni da recompensa.
 */
export const SCREEN_HABIT_ID = '5c4ee71e-0000-4000-8000-000000000001';
export const SCREEN_DEFAULT_LIMIT = 6 * 60;
/** Puntos de habilidad de cada día cumplido (además de 1 intento, como cualquier diario). */
export const SCREEN_REWARD_POINTS = 2000;

/** Marca de un registro creado automáticamente: nunca pisa (última escritura gana) uno editado en otro dispositivo. */
const AUTO_STAMP = '2000-01-01T00:00:00.000Z';

export const isScreenHabit = (id: string | null | undefined) => id === SCREEN_HABIT_ID;

/** Crea el hábito la primera vez (o lo recupera si se hubiera borrado o archivado). */
export function ensureScreenHabit(data: HabitsData, today: LocalDate): HabitsData {
  const current = data.habits.find((h) => isScreenHabit(h.id));
  if (current) {
    if (current.deletedAt === null && current.archivedAt === null) return data;
    return { ...data, habits: data.habits.map((h) => (h === current ? { ...h, deletedAt: null, archivedAt: null } : h)) };
  }
  const habit: Habit = {
    id: SCREEN_HABIT_ID,
    name: 'Tiempo de uso del móvil',
    kind: 'reduce',
    period: 'daily',
    unit: 'min',
    step: 1,
    targets: [{ since: today, value: SCREEN_DEFAULT_LIMIT }],
    archivedAt: null,
    rank: null,
    createdAt: `${today}T00:00:00.000Z`,
    updatedAt: AUTO_STAMP,
    deletedAt: null,
  };
  return { ...data, habits: [...data.habits, habit] };
}

const isTotal = (e: LedgerEntry) => e.details?.total === true;

/** Minutos de uso de cada día con algún dato. */
export function screenMinutesByDay(data: HabitsData): Map<LocalDate, number> {
  const byDay = new Map<LocalDate, LedgerEntry[]>();
  for (const e of data.ledger) {
    if (e.kind !== 'screen_time' || e.deletedAt || !e.period || e.period.startsWith('W')) continue;
    const list = byDay.get(e.period) ?? [];
    list.push(e);
    byDay.set(e.period, list);
  }
  const minutes = new Map<LocalDate, number>();
  for (const [day, entries] of byDay) {
    const total = entries.filter(isTotal).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    let seconds = total ? total.points : 0;
    for (const e of entries) if (!isTotal(e) && (!total || e.createdAt > total.createdAt)) seconds += e.points;
    minutes.set(day, Math.round(seconds / 60));
  }
  return minutes;
}

/** Último dato recibido (para «actualizado hace…»). */
export function lastScreenUpdate(data: HabitsData): Timestamp | null {
  let last: Timestamp | null = null;
  for (const e of data.ledger) if (e.kind === 'screen_time' && !e.deletedAt && (!last || e.createdAt > last)) last = e.createdAt;
  return last;
}

/** Fija a mano el total de un día (p. ej. copiado de Ajustes → Tiempo de uso). */
export function setScreenTotal(data: HabitsData, day: LocalDate, minutes: number, now: Timestamp): HabitsData {
  if (!Number.isFinite(minutes) || minutes < 0 || minutes > 24 * 60) throw new Error('El tiempo tiene que estar entre 0 y 24 horas.');
  const entry: LedgerEntry = {
    id: `screen_total:${day}:${now}`,
    kind: 'screen_time',
    points: Math.round(minutes * 60),
    gold: 0,
    habitId: SCREEN_HABIT_ID,
    period: day,
    details: { total: true, source: 'manual' },
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  return { ...data, ledger: [...data.ledger, entry] };
}

/** «3 h 05 min», «45 min». */
export function formatMinutes(total: number): string {
  const m = Math.max(0, Math.round(total));
  const h = Math.floor(m / 60);
  return h === 0 ? `${m} min` : `${h} h ${String(m % 60).padStart(2, '0')} min`;
}
