import { z } from 'zod';

export const SCHEMA_VERSION = 1;

/** Máximo de días de una tarea diaria (un año). */
export const MAX_DAILY_GOAL = 365;

/** Marca temporal ISO 8601 en UTC con milisegundos, p. ej. "2026-11-05T18:04:12.345Z". */
const timestamp = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
/** Día del calendario sin hora ni zona horaria, p. ej. "2026-11-13". */
const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const baseRecord = {
  id: z.string().min(1),
  createdAt: timestamp,
  updatedAt: timestamp,
  deletedAt: timestamp.nullable(),
};

/** upcoming = «Próximos»: aún no empezado, previsto para más adelante. */
export const projectStatusSchema = z.enum(['active', 'on_hold', 'upcoming', 'done']);
export const taskStatusSchema = z.enum(['todo', 'in_progress', 'done']);
/** Cuándo está previsto hacer la tarea dentro de su día. Los datos anteriores a este campo pasan a «Día completo». */
export const timeSlotSchema = z.enum(['morning', 'afternoon', 'evening', 'all_day']);

export const projectSchema = z.object({
  ...baseRecord,
  name: z.string().min(1),
  description: z.string(),
  status: projectStatusSchema,
  /** Orden manual en Inicio. null = aún no se ha ordenado a mano (va detrás, por actualización reciente). */
  rank: z.string().min(1).nullable().default(null),
});

/**
 * Grupo de un proyecto: agrupa fases (p. ej. una asignatura dentro de «Universidad»). Su `rank` comparte el orden del
 * primer nivel del proyecto con las fases sin grupo y las tareas sueltas.
 */
export const projectGroupSchema = z.object({
  ...baseRecord,
  projectId: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  rank: z.string().min(1),
});

/**
 * Fase de un proyecto: agrupa tareas. Sin grupo, su `rank` comparte el orden del primer nivel del proyecto con los
 * grupos y las tareas sueltas; dentro de un grupo, ordena las fases del grupo.
 */
export const phaseSchema = z.object({
  ...baseRecord,
  projectId: z.string().min(1),
  /** Grupo del proyecto al que pertenece. null = en el primer nivel (las fases anteriores a los grupos quedan así). */
  groupId: z.string().min(1).nullable().default(null),
  name: z.string().min(1),
  description: z.string(),
  rank: z.string().min(1),
});

export const taskSchema = z.object({
  ...baseRecord,
  projectId: z.string().min(1),
  /** Fase a la que pertenece. null = tarea suelta del proyecto (los datos anteriores a las fases quedan así). */
  phaseId: z.string().min(1).nullable().default(null),
  /** Sin fase: grupo del proyecto donde está suelta. null = primer nivel (las tareas anteriores a esto quedan así). */
  groupId: z.string().min(1).nullable().default(null),
  title: z.string().min(1),
  description: z.string(),
  status: taskStatusSchema,
  /** Fecha límite: cuándo debe estar terminada (independiente de la programación). */
  dueDate: localDate.nullable(),
  timeSlot: timeSlotSchema.default('all_day'),
  /** Programación: días en que se prevé hacerla (ordenados, sin repetir). Los datos anteriores quedan sin programar. */
  scheduledDays: z.array(localDate).default([]),
  /** Si está activa, se repite cada semana en los días de la semana de `scheduledDays`, desde el primero. */
  repeatWeekly: z.boolean().default(false),
  /**
   * Tarea diaria: días que hay que completarla (no hace falta que sean seguidos). null = tarea normal (los datos
   * anteriores quedan así). Mientras no se llega al objetivo aparece cada día en «Hoy» desde `dailyStart`.
   */
  dailyGoal: z.number().int().min(1).max(MAX_DAILY_GOAL).nullable().default(null),
  /** Primer día en que aparece una tarea diaria (null en las normales). */
  dailyStart: localDate.nullable().default(null),
  /** Días en que se ha hecho una tarea diaria (ordenados, sin repetir). */
  dailyLog: z.array(localDate).default([]),
  rank: z.string().min(1),
  completedAt: timestamp.nullable(),
});

export const ideaSchema = z.object({
  ...baseRecord,
  projectId: z.string().min(1),
  /** Grupo de ideas generales al que pertenece. null = suelta (las ideas anteriores a los grupos quedan así). */
  groupId: z.string().min(1).nullable().default(null),
  title: z.string().min(1),
  description: z.string(),
});

/** Grupo de ideas generales (solo de su dueño: no se comparte). `rank` = orden manual entre grupos. */
export const ideaGroupSchema = z.object({
  ...baseRecord,
  name: z.string().min(1),
  description: z.string(),
  rank: z.string().min(1),
});

export const taskyDataSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  projects: z.array(projectSchema),
  /** Los datos anteriores a los grupos de proyecto no tienen ninguno. */
  projectGroups: z.array(projectGroupSchema).default([]),
  /** Los datos anteriores a las fases no tienen ninguna. */
  phases: z.array(phaseSchema).default([]),
  tasks: z.array(taskSchema),
  ideas: z.array(ideaSchema),
  /** Los datos anteriores a los grupos de ideas no tienen ninguno. */
  ideaGroups: z.array(ideaGroupSchema).default([]),
});

export type Timestamp = string;
export type LocalDate = string;
export type ProjectStatus = z.infer<typeof projectStatusSchema>;
export type TaskStatus = z.infer<typeof taskStatusSchema>;
export type TimeSlot = z.infer<typeof timeSlotSchema>;
export type Project = z.infer<typeof projectSchema>;
export type ProjectGroup = z.infer<typeof projectGroupSchema>;
export type Phase = z.infer<typeof phaseSchema>;
export type Task = z.infer<typeof taskSchema>;
export type Idea = z.infer<typeof ideaSchema>;
export type IdeaGroup = z.infer<typeof ideaGroupSchema>;
export type TaskyData = z.infer<typeof taskyDataSchema>;
