import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ideaGroupSchema,
  ideaSchema,
  phaseSchema,
  projectGroupSchema,
  projectSchema,
  taskSchema,
  type Idea,
  type IdeaGroup,
  type Phase,
  type Project,
  type ProjectGroup,
  type Task,
} from '../core/model';
import type { Authors } from '../core/collab';
import { noRecords, type SyncRecords } from '../core/sync';

/**
 * Lectura y escritura de registros de Tasky en Supabase, compartida por la app (adapters/supabaseSync.ts)
 * y el servidor MCP (src/mcp/). Recibe un cliente ya autenticado: las políticas RLS se aplican siempre.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SupabaseLike = SupabaseClient<any, any, any>;

/** Filas tal como están en Postgres (snake_case). Ver supabase/schema.sql. */
export type Row = Record<string, unknown> & { id: string; server_seq: number };
export type Table = keyof SyncRecords;

/** Nombre de cada colección en Postgres. */
export const TABLE_NAMES: Record<Table, string> = {
  projects: 'projects',
  projectGroups: 'project_groups',
  phases: 'phases',
  tasks: 'tasks',
  ideas: 'ideas',
  ideaGroups: 'idea_groups',
};

const PAGE = 1000;
const BATCH = 500;

/** Postgres devuelve "…+00:00" con microsegundos; Tasky usa ISO UTC con milisegundos. */
const ts = (v: unknown) => (v === null || v === undefined ? null : new Date(v as string).toISOString());

export const fromRow: { [K in Table]: (r: Row) => SyncRecords[K][number] } = {
  projects: (r) =>
    projectSchema.parse({
      id: r.id,
      name: r.name,
      description: r.description,
      status: r.status,
      rank: r.rank ?? null,
      createdAt: ts(r.created_at),
      updatedAt: ts(r.updated_at),
      deletedAt: ts(r.deleted_at),
    }),
  projectGroups: (r) =>
    projectGroupSchema.parse({
      id: r.id,
      projectId: r.project_id,
      name: r.name,
      description: r.description,
      rank: r.rank,
      createdAt: ts(r.created_at),
      updatedAt: ts(r.updated_at),
      deletedAt: ts(r.deleted_at),
    }),
  phases: (r) =>
    phaseSchema.parse({
      id: r.id,
      projectId: r.project_id,
      groupId: r.group_id ?? null,
      name: r.name,
      description: r.description,
      rank: r.rank,
      createdAt: ts(r.created_at),
      updatedAt: ts(r.updated_at),
      deletedAt: ts(r.deleted_at),
    }),
  tasks: (r) =>
    taskSchema.parse({
      id: r.id,
      projectId: r.project_id,
      phaseId: r.phase_id ?? null,
      groupId: r.group_id ?? null,
      title: r.title,
      description: r.description,
      status: r.status,
      dueDate: r.due_date ?? null,
      timeSlot: r.time_slot ?? undefined,
      scheduledDays: r.scheduled_days ?? undefined,
      repeatWeekly: r.repeat_weekly ?? undefined,
      dailyGoal: r.daily_goal ?? null,
      dailyStart: r.daily_start ?? null,
      dailyLog: r.daily_log ?? undefined,
      rank: r.rank,
      completedAt: ts(r.completed_at),
      createdAt: ts(r.created_at),
      updatedAt: ts(r.updated_at),
      deletedAt: ts(r.deleted_at),
    }),
  ideas: (r) =>
    ideaSchema.parse({
      id: r.id,
      projectId: r.project_id,
      groupId: r.group_id ?? null,
      title: r.title,
      description: r.description,
      createdAt: ts(r.created_at),
      updatedAt: ts(r.updated_at),
      deletedAt: ts(r.deleted_at),
    }),
  ideaGroups: (r) =>
    ideaGroupSchema.parse({
      id: r.id,
      name: r.name,
      description: r.description,
      rank: r.rank,
      createdAt: ts(r.created_at),
      updatedAt: ts(r.updated_at),
      deletedAt: ts(r.deleted_at),
    }),
};

const base = (r: Project | ProjectGroup | Phase | Task | Idea | IdeaGroup) => ({
  id: r.id,
  created_at: r.createdAt,
  updated_at: r.updatedAt,
  deleted_at: r.deletedAt,
});

export const toRow = {
  projects: (p: Project) => ({ ...base(p), name: p.name, description: p.description, status: p.status, rank: p.rank }),
  projectGroups: (g: ProjectGroup) => ({ ...base(g), project_id: g.projectId, name: g.name, description: g.description, rank: g.rank }),
  phases: (f: Phase) => ({
    ...base(f),
    project_id: f.projectId,
    group_id: f.groupId,
    name: f.name,
    description: f.description,
    rank: f.rank,
  }),
  tasks: (t: Task) => ({
    ...base(t),
    project_id: t.projectId,
    phase_id: t.phaseId,
    group_id: t.groupId,
    title: t.title,
    description: t.description,
    status: t.status,
    due_date: t.dueDate,
    time_slot: t.timeSlot,
    scheduled_days: t.scheduledDays,
    repeat_weekly: t.repeatWeekly,
    daily_goal: t.dailyGoal,
    daily_start: t.dailyStart,
    daily_log: t.dailyLog,
    rank: t.rank,
    completed_at: t.completedAt,
  }),
  ideas: (i: Idea) => ({ ...base(i), project_id: i.projectId, group_id: i.groupId, title: i.title, description: i.description }),
  ideaGroups: (g: IdeaGroup) => ({ ...base(g), name: g.name, description: g.description, rank: g.rank }),
};

export const TABLES: Table[] = ['projects', 'projectGroups', 'phases', 'tasks', 'ideas', 'ideaGroups'];

/** Errores de red y de servidor con un mensaje comprensible. */
export function fail(error: { message: string } | null): never {
  const offline =
    (typeof navigator !== 'undefined' && navigator.onLine === false) || /fetch|network|load failed/i.test(error?.message ?? '');
  throw new Error(offline ? 'Sin conexión.' : `Error del servidor: ${error?.message ?? 'desconocido'}`);
}

/** Convierte filas a registros validados; una fila inválida se descarta sin romper la sincronización. */
function collect(table: Table, rows: Row[], into: SyncRecords, authors?: Authors) {
  for (const row of rows) {
    try {
      const record = fromRow[table](row);
      (into[table] as unknown[]).push(record);
      // Creador (user_id) y último en modificar (updated_by, vacío en datos anteriores a las cuentas compartidas).
      if (authors && typeof row.user_id === 'string') {
        authors[record.id] = { createdBy: row.user_id, updatedBy: (row.updated_by as string | null) ?? row.user_id, version: record.updatedAt };
      }
    } catch (e) {
      console.error(`Fila de ${table} no válida, se ignora`, row.id, e);
    }
  }
}

export async function pullRecords(
  client: SupabaseLike,
  since: number,
): Promise<{ records: SyncRecords; cursor: number; authors: Authors }> {
  const records = noRecords();
  const authors: Authors = {};
  let cursor = since;
  for (const table of TABLES) {
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await client
        .from(TABLE_NAMES[table])
        .select('*')
        .gt('server_seq', since)
        .order('server_seq')
        .range(from, from + PAGE - 1);
      if (error) fail(error);
      const rows = (data ?? []) as Row[];
      collect(table, rows, records, authors);
      for (const r of rows) cursor = Math.max(cursor, Number(r.server_seq));
      if (rows.length < PAGE) break;
    }
  }
  return { records, cursor, authors };
}

export async function pushRecords(client: SupabaseLike, records: SyncRecords): Promise<SyncRecords> {
  const newerOnServer = noRecords();
  for (const table of TABLES) {
    const list = records[table] as (Project & ProjectGroup & Phase & Task & Idea & IdeaGroup)[];
    for (let i = 0; i < list.length; i += BATCH) {
      const rows = list.slice(i, i + BATCH).map((r) => toRow[table](r));
      // El trigger del servidor ignora (y no devuelve) las filas más antiguas que las suyas.
      const { data, error } = await client.from(TABLE_NAMES[table]).upsert(rows, { onConflict: 'id' }).select('id');
      if (error) fail(error);
      const accepted = new Set((data ?? []).map((r) => r.id as string));
      const rejected = rows.map((r) => r.id).filter((id) => !accepted.has(id));
      if (rejected.length === 0) continue;
      const fetched = await client.from(TABLE_NAMES[table]).select('*').in('id', rejected);
      if (fetched.error) fail(fetched.error);
      collect(table, (fetched.data ?? []) as Row[], newerOnServer);
    }
  }
  return newerOnServer;
}
