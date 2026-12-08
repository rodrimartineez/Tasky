-- Notificaciones push (iPhone/PWA). Pegar en el SQL editor de Supabase (idempotente).
-- Antes, desplegar la función: npm run notify:deploy (y sus secretos VAPID, ver TASKY_GUIDE.md).

-- ── Recordatorios de los hábitos: horas locales "HH:MM" ─────────────────────────────────────────
alter table public.habits add column if not exists reminders text[] not null default '{}';

-- ── Dispositivos suscritos (uno por navegador/app instalada) ──────────────────────────────────
create table if not exists public.push_subscriptions (
  endpoint   text primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  p256dh     text not null,
  auth       text not null,
  time_zone  text not null check (length(time_zone) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
alter table public.push_subscriptions force row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

drop policy if exists push_own on public.push_subscriptions;
create policy push_own on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid()) and (select private.is_allowed()))
  with check (user_id = (select auth.uid()) and (select private.is_allowed()));

-- ── Avisos ya enviados (para no repetirlos). Solo la clave de servicio: sin políticas ─────────
create table if not exists public.push_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  key     text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.push_log enable row level security;
revoke all on public.push_log from anon, authenticated;

-- Proyectos de un usuario (propios y compartidos con él), para la función de avisos.
create or replace function public.tasky_push_project_ids(p_user uuid)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(id), '{}') from (
    select p.id from public.projects p where p.user_id = p_user and p.deleted_at is null
    union
    select m.project_id from private.project_members m where m.user_id = p_user
  ) s;
$$;
revoke all on function public.tasky_push_project_ids(uuid) from public, anon, authenticated;
grant execute on function public.tasky_push_project_ids(uuid) to service_role;

-- ── Ejecución cada 5 minutos (pg_cron + pg_net) ───────────────────────────────────────────────
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Secreto compartido entre pg_cron y la función (se genera aquí y no sale de la base de datos).
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'tasky_notify_secret')
where not exists (select 1 from vault.secrets where name = 'tasky_notify_secret');

-- La función comprueba con esto que la llamada viene de pg_cron.
create or replace function public.tasky_notify_secret_ok(p_secret text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'tasky_notify_secret' and decrypted_secret = p_secret);
$$;
revoke all on function public.tasky_notify_secret_ok(text) from public, anon, authenticated;
grant execute on function public.tasky_notify_secret_ok(text) to service_role;

select cron.unschedule('tasky-notify') where exists (select 1 from cron.job where jobname = 'tasky-notify');
select cron.schedule('tasky-notify', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://yfcidccclkndbqhqpmzp.supabase.co/functions/v1/tasky-notify',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'tasky_notify_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
$$);
