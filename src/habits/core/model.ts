import { z } from 'zod';
import { REMINDER_PATTERN } from './reminders';

/**
 * Datos del modo Hábitos: un documento independiente del de Proyectos (TaskyData), con su propia versión.
 * Ver HABITS_GUIDE.md §3–§4.
 */
export const HABITS_SCHEMA_VERSION = 1;

const timestamp = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** "2026-11-10" (diario) o "W2026-11-09" (semanal, lunes de la semana). */
const periodKey = z.string().regex(/^W?\d{4}-\d{2}-\d{2}$/);

const baseRecord = {
  id: z.string().min(1),
  createdAt: timestamp,
  updatedAt: timestamp,
  deletedAt: timestamp.nullable(),
};

/** build = hábito positivo (llegar al objetivo); reduce = hábito de reducción (no pasar del límite). */
export const habitKindSchema = z.enum(['build', 'reduce']);
export const habitPeriodSchema = z.enum(['daily', 'weekly']);

/** Objetivo (o límite) vigente desde el periodo que empieza en `since`. Cambiarlo nunca reescribe el pasado. */
const targetSchema = z.object({ since: localDate, value: z.number().positive() });

export const habitSchema = z.object({
  ...baseRecord,
  name: z.string().min(1),
  kind: habitKindSchema,
  period: habitPeriodSchema,
  /** Unidad libre: «min», «vasos», «veces»… */
  unit: z.string(),
  /** Cantidad que suma cada pulsación del botón de registro. */
  step: z.number().positive(),
  targets: z.array(targetSchema).min(1),
  archivedAt: timestamp.nullable(),
  /** Orden manual (fractional-indexing). Sin rank = aún sin ordenar: van después, por antigüedad. */
  rank: z.string().min(1).nullable().default(null),
  /**
   * Avisos si el hábito aún no se ha cumplido: hora local y, opcionalmente, días de la semana (1 = lunes … 7 =
   * domingo): "13:30" (todos los días) o "13:00|1,3,5" (lunes, miércoles y viernes). Ver core/reminders.ts.
   */
  reminders: z.array(z.string().regex(REMINDER_PATTERN)).default([]),
});

/**
 * Registro de actividad: solo se añade, nunca se modifica. La cantidad de un periodo es la suma de sus `delta`,
 * así dos dispositivos que registran a la vez suman en lugar de pisarse. Deshacer = un registro negativo.
 */
export const habitLogSchema = z.object({
  ...baseRecord,
  habitId: z.string().min(1),
  period: periodKey,
  delta: z.number(),
});

/**
 * Asiento del ledger (economía). Inmutable y con id determinista (p. ej. `reward:<hábito>:<periodo>`):
 * si dos dispositivos generan el mismo asiento, es el mismo registro y solo cuenta una vez.
 */
export const ledgerKindSchema = z.enum([
  /** `reward:<hábito>:<periodo>` — hábito cumplido: da intentos (los asientos antiguos traían además puntos). */
  'habit_reward',
  /** `run:<nivel>` — se empieza la partida de ese nivel (la partida queda consumida). */
  'run_start',
  /** `result:<nivel>` — resultado de la partida: oro ganado y récords. */
  'run_result',
  /** `upgrade:<mejora>:<nivel>` — compra de un nivel de mejora permanente (puntos negativos). */
  'upgrade',
  /** `unlock:<tipo>:<id>` — desbloqueo de un personaje o escenario (oro negativo). */
  'unlock',
  /**
   * `steps:<día>:<total>` — pasos de un día enviados por el Atajo de iOS (supabase/schema.sql, `ingest_steps`).
   * `points` = total de pasos de ese día. Cada envío es un asiento nuevo; del mismo día solo vale el mayor, así
   * reenviar o enviar varias veces al día nunca suma dos veces los mismos pasos.
   */
  'steps',
]);
const detailValue = z.union([z.string(), z.number(), z.boolean()]);
export const ledgerEntrySchema = z.object({
  ...baseRecord,
  kind: ledgerKindSchema,
  /** Puntos de habilidad (mejoras permanentes): 1 por paso. */
  points: z.number().int(),
  /** Oro (contenido del juego). */
  gold: z.number().int(),
  habitId: z.string().nullable(),
  period: periodKey.nullable(),
  /** Datos del asiento: racha de la recompensa, personaje y escenario de la partida, tiempo, enemigos… */
  details: z.record(z.string(), detailValue).nullable().default(null),
});

/** Ajustes comunes a todos los dispositivos. Un único registro por usuario (id fijo `profile`). */
export const habitsProfileSchema = z.object({
  ...baseRecord,
  /** Zona horaria IANA con la que se calculan los periodos en todos los dispositivos. */
  timeZone: z.string().min(1),
  /** Día en que se empezó a usar el modo Hábitos: desde él se recibe una partida al día. */
  startedOn: localDate,
  /** Personaje y escenario elegidos para la próxima partida. */
  character: z.string().min(1).default('wanderer'),
  stage: z.string().min(1).default('withered_woods'),
});

export const habitsDataSchema = z.object({
  schemaVersion: z.literal(HABITS_SCHEMA_VERSION),
  profile: habitsProfileSchema.nullable(),
  habits: z.array(habitSchema),
  logs: z.array(habitLogSchema),
  ledger: z.array(ledgerEntrySchema),
});

export const PROFILE_ID = 'profile';

export type HabitKind = z.infer<typeof habitKindSchema>;
export type HabitPeriod = z.infer<typeof habitPeriodSchema>;
export type Habit = z.infer<typeof habitSchema>;
export type HabitLog = z.infer<typeof habitLogSchema>;
export type LedgerEntry = z.infer<typeof ledgerEntrySchema>;
export type HabitsProfile = z.infer<typeof habitsProfileSchema>;
export type HabitsData = z.infer<typeof habitsDataSchema>;
