-- DRT Security Hardening Migration
-- 1. Remove unnecessary privileges granted by default to anon/authenticated.
-- 2. Revoke public/anon/authenticated EXECUTE on trigger/event-trigger functions.
-- 3. Add atomic rate-limiting RPC restricted strictly to service_role.
-- 4. Ensure single-owner partial unique index exists (idempotent guard).

-- Ensure at most one owner exists even under concurrent initialization requests
create unique index if not exists profiles_single_owner_idx
  on public.profiles (role)
  where role = 'owner';

-- Revoke ALL table privileges from anon on all application tables
revoke all on table public.profiles from anon;
revoke all on table public.tasks from anon;
revoke all on table public.subtasks from anon;
revoke all on table public.daily_progress from anon;
revoke all on table public.task_progress from anon;
revoke all on table public.task_snapshots from anon;
revoke all on table public.daily_performance from anon;
revoke all on table public.theme_preferences from anon;
revoke all on table public.refresh_preferences from anon;
revoke all on table public.invitations from anon;
revoke all on table public.auth_rate_limits from anon;

-- Revoke TRUNCATE, TRIGGER, and REFERENCES from authenticated (TRUNCATE bypasses RLS)
revoke truncate, trigger, references on table public.profiles from authenticated;
revoke truncate, trigger, references on table public.tasks from authenticated;
revoke truncate, trigger, references on table public.subtasks from authenticated;
revoke truncate, trigger, references on table public.daily_progress from authenticated;
revoke truncate, trigger, references on table public.task_progress from authenticated;
revoke truncate, trigger, references on table public.task_snapshots from authenticated;
revoke truncate, trigger, references on table public.daily_performance from authenticated;
revoke truncate, trigger, references on table public.theme_preferences from authenticated;
revoke truncate, trigger, references on table public.refresh_preferences from authenticated;
revoke all on table public.invitations from authenticated;
revoke all on table public.auth_rate_limits from authenticated;

-- Revoke direct RPC execution of internal trigger/event-trigger functions from public API roles
do $$
begin
  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'rls_auto_enable'
  ) then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;

  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'set_updated_at'
  ) then
    revoke execute on function public.set_updated_at() from public, anon, authenticated;
  end if;
end;
$$;

-- Atomic rate-limit increment RPC (service_role only; prevents SELECT-then-UPSERT race conditions).
-- Allows up to p_max_attempts within p_window_minutes; locks on the (p_max_attempts + 1)th attempt.
create or replace function public.increment_rate_limit(
  p_key text,
  p_max_attempts integer default 10,
  p_window_minutes integer default 15
)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_max integer := greatest(p_max_attempts, 1);
  v_window interval := make_interval(mins => greatest(p_window_minutes, 1));
  v_row public.auth_rate_limits%rowtype;
begin
  insert into public.auth_rate_limits (key, attempts, window_started_at, locked_until)
  values (p_key, 1, v_now, null)
  on conflict (key) do update set
    attempts = case
      when auth_rate_limits.locked_until is not null and auth_rate_limits.locked_until > v_now
        then auth_rate_limits.attempts + 1
      when auth_rate_limits.window_started_at + v_window <= v_now
        then 1
      else auth_rate_limits.attempts + 1
    end,
    window_started_at = case
      when auth_rate_limits.locked_until is not null and auth_rate_limits.locked_until > v_now
        then auth_rate_limits.window_started_at
      when auth_rate_limits.window_started_at + v_window <= v_now
        then v_now
      else auth_rate_limits.window_started_at
    end,
    locked_until = case
      when auth_rate_limits.locked_until is not null and auth_rate_limits.locked_until > v_now
        then auth_rate_limits.locked_until
      when auth_rate_limits.window_started_at + v_window <= v_now
        then null
      when auth_rate_limits.attempts + 1 > v_max
        then v_now + v_window
      else null
    end
  returning * into v_row;

  if v_row.locked_until is not null and v_row.locked_until > v_now then
    return false;
  end if;

  return v_row.attempts <= v_max;
end;
$$;

revoke all on function public.increment_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.increment_rate_limit(text, integer, integer) to service_role;
