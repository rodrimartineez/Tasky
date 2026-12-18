import type { LocalDate, Timestamp } from '../../core/model';
import { newStreak, stepStreak, type StreakState } from './rewards';
import { ranksFor } from '../../core/rank';
import { PROFILE_ID, type Habit, type HabitKind, type HabitPeriod, type HabitsData } from './model';
import { formatReminder, parseReminder, REMINDER_PATTERN } from './reminders';
import { addDays, dateInZone, isClosed, periodKey, periodStart, periodsBetween, previousPeriod, type PeriodKey } from './periods';


/** Evita restos de coma flotante al sumar pasos como 0,25. */
const round = (n: number) => Math.round(n * 1e6) / 1e6;

export const live = (h: Habit) => h.deletedAt === null;
export const active = (h: Habit) => h.deletedAt === null && h.archivedAt === null;

// ── Perfil ──────────────────────────────────────────────────────────────────────────────────────

/**
 * Marca de un perfil creado automáticamente: más antigua que cualquier cambio real, así un dispositivo nuevo
 * nunca pisa (última escritura gana) el perfil que ya existe en el servidor.
 */
const DEFAULT_PROFILE_STAMP = '2000-01-01T00:00:00.000Z';

/** Crea el perfil la primera vez (zona horaria del dispositivo, día de inicio). No cambia uno existente. */
export function ensureProfile(data: HabitsData, timeZone: string, today: LocalDate): HabitsData {
  if (data.profile) return data;
  const stamp = DEFAULT_PROFILE_STAMP;
  return {
    ...data,
    profile: { id: PROFILE_ID, timeZone, startedOn: today, createdAt: stamp, updatedAt: stamp, deletedAt: null },
  };
}

// ── Hábitos ─────────────────────────────────────────────────────────────────────────────────────

export interface HabitInput {
  name: string;
  kind: HabitKind;
  period: HabitPeriod;
  unit: string;
  step: number;
  target: number;
}

/** Al editar no se cambian el tipo ni la periodicidad (cambiarían el significado del historial). */
export type HabitPatch = Partial<Pick<HabitInput, 'name' | 'unit' | 'step' | 'target'>>;

const clean = (s: string) => s.trim().replace(/\s+/g, ' ');

function validNumber(n: number, what: string) {
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${what} debe ser un número mayor que cero.`);
  return round(n);
}

export function createHabit(data: HabitsData, input: HabitInput, id: string, now: Timestamp, today: LocalDate): HabitsData {
  const name = clean(input.name);
  if (!name) throw new Error('El hábito necesita un nombre.');
  const habit: Habit = {
    id,
    name,
    kind: input.kind,
    period: input.period,
    unit: clean(input.unit),
    step: validNumber(input.step, 'El incremento'),
    targets: [{ since: periodStart(periodKey(input.period, today)), value: validNumber(input.target, 'El objetivo') }],
    archivedAt: null,
    rank: null,
    reminders: [],
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  return { ...data, habits: [...data.habits, habit] };
}

function changeHabit(data: HabitsData, id: string, change: (h: Habit) => Habit): HabitsData {
  let changed = false;
  const habits = data.habits.map((h) => {
    if (h.id !== id || !live(h)) return h;
    const next = change(h);
    if (next !== h) changed = true;
    return next;
  });
  return changed ? { ...data, habits } : data;
}

export function updateHabit(data: HabitsData, id: string, patch: HabitPatch, now: Timestamp, today: LocalDate): HabitsData {
  return changeHabit(data, id, (h) => {
    const name = patch.name === undefined ? h.name : clean(patch.name);
    if (!name) throw new Error('El hábito necesita un nombre.');
    const unit = patch.unit === undefined ? h.unit : clean(patch.unit);
    const step = patch.step === undefined ? h.step : validNumber(patch.step, 'El incremento');
    let targets = h.targets;
    if (patch.target !== undefined) {
      const value = validNumber(patch.target, 'El objetivo');
      // El nuevo objetivo vale desde el periodo actual; los periodos anteriores conservan el suyo.
      const since = periodStart(periodKey(h.period, today));
      const last = targets[targets.length - 1];
      if (last.value !== value) {
        targets = last.since >= since ? [...targets.slice(0, -1), { since: last.since, value }] : [...targets, { since, value }];
      }
    }
    if (name === h.name && unit === h.unit && step === h.step && targets === h.targets) return h;
    return { ...h, name, unit, step, targets, updatedAt: now };
  });
}

/** Máximo de recordatorios por hábito. */
export const MAX_REMINDERS = 8;

/** Fija los avisos de un hábito ("HH:MM" o "HH:MM|días"): se normalizan, se ordenan y se quitan los repetidos. */
export function setReminders(data: HabitsData, id: string, times: string[], now: Timestamp): HabitsData {
  if (times.some((t) => !REMINDER_PATTERN.test(t))) throw new Error('Hora no válida.');
  const reminders = [...new Set(times.map((t) => formatReminder(parseReminder(t))))].sort();
  if (reminders.length > MAX_REMINDERS) throw new Error(`Como mucho ${MAX_REMINDERS} recordatorios por hábito.`);
  return changeHabit(data, id, (h) => (h.reminders.join() === reminders.join() ? h : { ...h, reminders, updatedAt: now }));
}

/** Orden de los hábitos: por `rank`; los que aún no lo tienen, después y por antigüedad. */
export const compareHabits = (a: Habit, b: Habit) =>
  (a.rank ?? '￿').localeCompare(b.rank ?? '￿', 'en') || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);

/** Fija el orden manual de un grupo de hábitos (ids en el orden deseado). Solo toca los que cambian de rank. */
export function reorderHabits(data: HabitsData, orderedIds: string[], now: Timestamp): HabitsData {
  const keys = ranksFor(orderedIds.length);
  const ranks = new Map(orderedIds.map((id, i) => [id, keys[i]]));
  return {
    ...data,
    habits: data.habits.map((h) => (ranks.has(h.id) && live(h) && h.rank !== ranks.get(h.id) ? { ...h, rank: ranks.get(h.id)!, updatedAt: now } : h)),
  };
}

/** Borrado lógico. Las recompensas ya ganadas se conservan. */
export const deleteHabit = (data: HabitsData, id: string, now: Timestamp) =>
  changeHabit(data, id, (h) => ({ ...h, deletedAt: now, updatedAt: now }));

// ── Registro de actividad ───────────────────────────────────────────────────────────────────────

/** Cantidad registrada por hábito y periodo. */
export type Amounts = Map<string, number>;
const amountKey = (habitId: string, key: PeriodKey) => `${habitId}|${key}`;

export function amountsOf(data: HabitsData): Amounts {
  const amounts: Amounts = new Map();
  for (const log of data.logs) {
    const k = amountKey(log.habitId, log.period);
    amounts.set(k, round((amounts.get(k) ?? 0) + log.delta));
  }
  return amounts;
}

export const amountIn = (amounts: Amounts, habitId: string, key: PeriodKey) => Math.max(0, amounts.get(amountKey(habitId, key)) ?? 0);

/**
 * Registra actividad en el periodo actual (solo se puede registrar en el periodo en curso).
 * `direction` −1 deshace un paso, sin bajar nunca de cero.
 */
export function logHabit(
  data: HabitsData,
  habitId: string,
  direction: 1 | -1,
  id: string,
  now: Timestamp,
  today: LocalDate,
): HabitsData {
  const habit = data.habits.find((h) => h.id === habitId);
  if (!habit || !active(habit)) return data;
  const key = periodKey(habit.period, today);
  const current = amountIn(amountsOf(data), habitId, key);
  const delta = direction === 1 ? habit.step : -Math.min(habit.step, current);
  if (delta === 0) return data;
  return { ...data, logs: [...data.logs, { id, habitId, period: key, delta, createdAt: now, updatedAt: now, deletedAt: null }] };
}

// ── Cumplimiento ────────────────────────────────────────────────────────────────────────────────

/** Objetivo (o límite) vigente en un periodo. */
export function targetFor(habit: Habit, key: PeriodKey): number {
  const start = periodStart(key);
  let value = habit.targets[0].value;
  for (const t of habit.targets) if (t.since <= start) value = t.value;
  return value;
}

/** Positivo: llegar al objetivo. Reducción: no pasar del límite (llegar justo al límite cuenta como cumplido). */
export const isMet = (kind: HabitKind, amount: number, target: number) => (kind === 'build' ? amount >= target : amount <= target);

/** Primer periodo del hábito y último en el que cuenta (null = sigue activo). */
function lifespan(habit: Habit, timeZone: string): { first: PeriodKey; lastDay: LocalDate | null } {
  const first = periodKey(habit.period, dateInZone(new Date(habit.createdAt), timeZone));
  // Archivado o borrado: el periodo en el que ocurrió ya no cuenta (se dejó a medias).
  const end = habit.deletedAt ?? habit.archivedAt;
  return { first, lastDay: end ? dateInZone(new Date(end), timeZone) : null };
}

/** Periodos cerrados en los que el hábito existía completo, del más antiguo al más reciente. */
function closedPeriods(habit: Habit, timeZone: string, today: LocalDate): PeriodKey[] {
  const { first, lastDay } = lifespan(habit, timeZone);
  const last = previousPeriod(periodKey(habit.period, lastDay && lastDay < today ? lastDay : today));
  return periodsBetween(first, last).filter((k) => isClosed(k, today));
}

interface ClosedPeriod {
  key: PeriodKey;
  met: boolean;
  shielded: boolean;
  frozen: boolean;
}

/** Un día ocupado congela los hábitos diarios; un semanal solo si los 7 días de la semana fueron ocupados. */
function isFrozenPeriod(habit: Habit, key: PeriodKey, busyDays?: ReadonlySet<LocalDate>): boolean {
  if (!busyDays || busyDays.size === 0) return false;
  if (habit.period === 'daily') return busyDays.has(key);
  const monday = periodStart(key);
  for (let i = 0; i < 7; i++) if (!busyDays.has(addDays(monday, i))) return false;
  return true;
}

/** Recorre los periodos cerrados del hábito aplicando rachas, escudos y días ocupados. */
function walkClosed(
  habit: Habit,
  amounts: Amounts,
  timeZone: string,
  today: LocalDate,
  busyDays?: ReadonlySet<LocalDate>,
): { periods: ClosedPeriod[]; state: StreakState } {
  let state = newStreak();
  const periods = closedPeriods(habit, timeZone, today).map((key) => {
    const met = isMet(habit.kind, amountIn(amounts, habit.id, key), targetFor(habit, key));
    if (!met && isFrozenPeriod(habit, key, busyDays)) {
      return { key, met: false, shielded: false, frozen: true };
    }
    const { next, shielded } = stepStreak(state, met, true);
    state = next;
    return { key, met, shielded, frozen: false };
  });
  return { periods, state };
}

// ── Rachas e historial ──────────────────────────────────────────────────────────────────────────

export interface PeriodResult {
  key: PeriodKey;
  amount: number;
  target: number;
  met: boolean;
  /** false = periodo en curso (aún puede cambiar). */
  closed: boolean;
  /** Periodo fallado en el que un escudo salvó la racha. */
  shielded: boolean;
  /** Periodo congelado por modo «Día ocupado» (ni suma ni rompe ni gasta escudo). */
  frozen: boolean;
}

/** Historial completo del hábito, del periodo más antiguo al actual. */
export function history(
  habit: Habit,
  amounts: Amounts,
  timeZone: string,
  today: LocalDate,
  busyDays?: ReadonlySet<LocalDate>,
): PeriodResult[] {
  const { first, lastDay } = lifespan(habit, timeZone);
  const last = periodKey(habit.period, lastDay && lastDay < today ? lastDay : today);
  const shielded = new Set(walkClosed(habit, amounts, timeZone, today, busyDays).periods.filter((p) => p.shielded).map((p) => p.key));
  return periodsBetween(first, last).map((key) => {
    const amount = amountIn(amounts, habit.id, key);
    const target = targetFor(habit, key);
    const met = isMet(habit.kind, amount, target);
    return {
      key,
      amount,
      target,
      met,
      closed: isClosed(key, today),
      shielded: shielded.has(key),
      frozen: !met && isFrozenPeriod(habit, key, busyDays),
    };
  });
}

/**
 * Racha actual: periodos cumplidos seguidos hasta hoy (un día salvado por un escudo o congelado por día ocupado no la
 * rompe). El periodo en curso suma si ya está cumplido (en reducción solo cuenta al cerrarse, porque aún puede pasarse)
 * y nunca la rompe mientras sigue abierto. `shield`: escudo guardado; `charge`: días acumulados hacia el próximo.
 */
export function streaks(results: PeriodResult[], kind: HabitKind, shields = false): { current: number; best: number; shield: boolean; charge: number } {
  let best = 0;
  let state = newStreak();
  let current = 0;
  for (const r of results) {
    if (r.closed) {
      if (!r.met && r.frozen) {
        current = state.streak;
      } else {
        state = stepStreak(state, r.met, shields).next;
        current = state.streak;
      }
    } else if (r.met && kind === 'build') current = state.streak + 1;
    best = Math.max(best, current);
  }
  return { current, best, shield: state.shield, charge: state.charge };
}
