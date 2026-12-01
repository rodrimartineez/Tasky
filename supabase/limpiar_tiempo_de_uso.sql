-- Limpieza única del hábito «Tiempo de uso del móvil» (retirado el 01/12/2026).
-- Supabase → SQL Editor → pegar → Run. Se puede ejecutar aunque nunca se aplicara aquella versión del esquema.

-- 1. Asientos del tiempo de uso y recompensas que hubiera dado ese hábito.
delete from public.habit_ledger
where kind = 'screen_time' or habit_id = '5c4ee71e-0000-4000-8000-000000000001';

-- 2. El hábito: borrado lógico con fecha nueva para que la sincronización lo elimine también en los dispositivos.
update public.habits
set deleted_at = now(), updated_at = now()
where id = '5c4ee71e-0000-4000-8000-000000000001' and deleted_at is null;

-- 3. La función del Atajo y los permisos/tipos que usaba.
drop function if exists public.ingest_screen_time(text, text, text);
alter table public.habit_ledger drop constraint if exists habit_ledger_kind_check;
alter table public.habit_ledger add constraint habit_ledger_kind_check
  check (kind in ('habit_reward', 'run_start', 'run_result', 'upgrade', 'unlock', 'steps'));
drop policy if exists tasky_steps_ingest on public.habit_ledger;
create policy tasky_steps_ingest on public.habit_ledger for insert to postgres with check (kind = 'steps');
