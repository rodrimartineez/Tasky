-- Tareas diarias. Pegar en el SQL editor de Supabase (idempotente).
alter table public.tasks add column if not exists daily_goal integer check (daily_goal between 1 and 365);
alter table public.tasks add column if not exists daily_start date;
alter table public.tasks add column if not exists daily_log date[] not null default '{}';

create or replace function public.tasky_log_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  k text; pid uuid; iid uuid; subj text; pname text;
  alive boolean; shared boolean;
begin
  if actor is null then return null; end if;
  if tg_table_name = 'tasks' then
    pid := new.project_id; subj := new.title;
    if tg_op = 'INSERT' then k := 'task_added';
    elsif old.deleted_at is null and new.deleted_at is not null then k := 'task_deleted';
    elsif old.status <> 'done' and new.status = 'done' then k := 'task_done';
    elsif (old.title, old.description, old.status, old.due_date, old.time_slot, old.scheduled_days, old.repeat_weekly, old.daily_goal, old.daily_start, old.phase_id)
          is distinct from (new.title, new.description, new.status, new.due_date, new.time_slot, new.scheduled_days, new.repeat_weekly, new.daily_goal, new.daily_start, new.phase_id)
      then k := 'task_updated';
    else return null; end if;
    if new.deleted_at is not null and k <> 'task_deleted' then return null; end if;
  else
    pid := case when new.project_id = '00000000-0000-0000-0000-000000000000' then null else new.project_id end;
    iid := new.id; subj := new.title;
    if tg_op = 'INSERT' then k := 'idea_added';
    elsif old.deleted_at is null and new.deleted_at is not null then k := 'idea_deleted';
    elsif (old.title, old.description) is distinct from (new.title, new.description) then k := 'idea_updated';
    else return null; end if;
    if new.deleted_at is not null and k <> 'idea_deleted' then return null; end if;
  end if;

  -- Solo lo compartido genera avisos; en proyectos borrados enteros no se detalla cada tarea.
  if pid is not null then
    select p.name, p.deleted_at is null into pname, alive from public.projects p where p.id = pid;
    if pname is null or not alive then return null; end if;
    shared := exists (select 1 from private.project_members m where m.project_id = pid);
  else
    shared := exists (select 1 from private.idea_members m where m.idea_id = iid);
  end if;
  if not shared then return null; end if;

  -- Una ráfaga de ediciones de lo mismo cuenta como un solo aviso.
  if k in ('task_updated', 'idea_updated') and exists (
    select 1 from public.activity a
    where a.actor_id = actor and a.kind = k and a.subject = subj and a.created_at > now() - interval '2 minutes'
      and a.project_id is not distinct from pid and a.idea_id is not distinct from iid) then
    return null;
  end if;

  insert into public.activity (actor_id, kind, project_id, idea_id, subject, context)
  values (actor, k, pid, case when tg_table_name = 'ideas' then iid end, subj, coalesce(pname, ''));
  return null;
end;
$$;
