import { fromRow, type Row, type SupabaseLike } from '../adapters/supabaseRows';
import { fromRow as habitFromRow } from '../habits/adapters/supabaseHabits';
import { periodKey } from '../habits/core/periods';
import { localClock, planNotices, type UserSnapshot } from './plan';
import { sendPush, type VapidKeys } from './webPush';

/**
 * Punto de entrada de la Edge Function `tasky-notify` (se empaqueta con `npm run notify:build`). La llama pg_cron cada
 * 5 minutos con la clave de servicio: lee los datos de cada usuario con el móvil suscrito, decide qué avisos tocan
 * (plan.ts) y los envía por Web Push. Solo lee; lo único que escribe es el registro de avisos enviados.
 */

interface SubscriptionRow {
  endpoint: string;
  user_id: string;
  p256dh: string;
  auth: string;
  time_zone: string;
  updated_at: string;
}

const DAY_MS = 86_400_000;

function check<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

function parse<T>(rows: Row[], parser: (r: Row) => T): T[] {
  const out: T[] = [];
  for (const row of rows) {
    try {
      out.push(parser(row));
    } catch (e) {
      console.error('Fila no válida, se ignora', row.id, e);
    }
  }
  return out;
}

async function loadUser(db: SupabaseLike, userId: string, timeZone: string, now: Date): Promise<UserSnapshot> {
  // Proyectos propios y compartidos con el usuario (función solo para la clave de servicio).
  const projectIds = check<string[] | null>(await db.rpc('tasky_push_project_ids', { p_user: userId })) ?? [];
  const recent = new Date(now.getTime() - 2 * DAY_MS).toISOString();
  const today = localClock(now, timeZone).day;
  const [projects, projectGroups, phases, tasks, habits, logs] = await Promise.all([
    db.from('projects').select('*').in('id', projectIds).is('deleted_at', null),
    db.from('project_groups').select('*').in('project_id', projectIds).is('deleted_at', null),
    db.from('phases').select('*').in('project_id', projectIds).is('deleted_at', null),
    // Las completadas solo hacen falta si son recientes («llevas 2 de 3 hechas hoy»).
    db.from('tasks').select('*').in('project_id', projectIds).is('deleted_at', null).or(`status.neq.done,completed_at.gte.${recent}`),
    db.from('habits').select('*').eq('user_id', userId).is('deleted_at', null).is('archived_at', null),
    db.from('habit_logs').select('*').eq('user_id', userId).in('period', [periodKey('daily', today), periodKey('weekly', today)]),
  ]);
  return {
    userId,
    timeZone,
    tasks: {
      projects: parse(check<Row[]>(projects), fromRow.projects),
      projectGroups: parse(check<Row[]>(projectGroups), fromRow.projectGroups),
      phases: parse(check<Row[]>(phases), fromRow.phases),
      tasks: parse(check<Row[]>(tasks), fromRow.tasks),
    },
    habits: parse(check<Row[]>(habits), habitFromRow.habits),
    habitLogs: parse(check<Row[]>(logs), habitFromRow.logs),
  };
}

export async function runNotifications(db: SupabaseLike, vapid: VapidKeys, now = new Date()): Promise<{ users: number; sent: number }> {
  const subscriptions = check<SubscriptionRow[]>(await db.from('push_subscriptions').select('*'));
  const byUser = new Map<string, SubscriptionRow[]>();
  for (const s of subscriptions) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);

  let sent = 0;
  for (const [userId, subs] of byUser) {
    try {
      // La zona horaria del dispositivo suscrito más reciente: los avisos siguen al usuario si viaja.
      const timeZone = subs.reduce((a, b) => (a.updated_at > b.updated_at ? a : b)).time_zone;
      const since = new Date(now.getTime() - 2 * DAY_MS).toISOString();
      const done = check<{ key: string }[]>(await db.from('push_log').select('key').eq('user_id', userId).gte('sent_at', since));
      const notices = planNotices(await loadUser(db, userId, timeZone, now), now, new Set(done.map((d) => d.key)));

      for (const notice of notices) {
        // Se reserva la clave antes de enviar: si otra ejecución se adelanta, el insert falla y no se duplica.
        const reserved = await db.from('push_log').insert({ user_id: userId, key: notice.key });
        if (reserved.error) continue;
        const payload = JSON.stringify({ title: notice.title, body: notice.body, url: notice.url, tag: notice.key });
        const results = await Promise.all(subs.map((s) => sendPush(s, payload, vapid).catch(() => 'failed' as const)));
        const gone = subs.filter((_, i) => results[i] === 'gone').map((s) => s.endpoint);
        if (gone.length > 0) await db.from('push_subscriptions').delete().in('endpoint', gone);
        if (results.includes('sent')) sent++;
        // Si no llegó a ningún dispositivo, se libera la clave para reintentarlo en la siguiente ejecución.
        else await db.from('push_log').delete().eq('user_id', userId).eq('key', notice.key);
      }
    } catch (e) {
      console.error('No se pudieron preparar los avisos de un usuario', userId, e);
    }
  }

  await db.from('push_log').delete().lt('sent_at', new Date(now.getTime() - 7 * DAY_MS).toISOString());
  return { users: byUser.size, sent };
}
