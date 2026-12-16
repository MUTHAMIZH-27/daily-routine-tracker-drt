-- DRT Row Level Security (RLS), Role Privileges, and Private Storage
-- Strict isolation:
-- 1. Every table in public has RLS enabled.
-- 2. Active users can access ONLY their own rows (no owner override on private tables).
-- 3. Disabled accounts lose data access immediately, even with an existing JWT.
-- 4. Historical & progress tables are read-only from the browser; mutations go through Edge Functions.
-- 5. Invitations & auth_rate_limits have zero client policies (Edge Functions only).

-- Enable RLS on all tables
alter table public.profiles enable row level security;
alter table public.tasks enable row level security;
alter table public.subtasks enable row level security;
alter table public.daily_progress enable row level security;
alter table public.task_progress enable row level security;
alter table public.task_snapshots enable row level security;
alter table public.daily_performance enable row level security;
alter table public.theme_preferences enable row level security;
alter table public.refresh_preferences enable row level security;
alter table public.invitations enable row level security;
alter table public.auth_rate_limits enable row level security;

-- Lock down direct mutations on server-managed tables
revoke all on public.invitations from anon, authenticated;
revoke all on public.auth_rate_limits from anon, authenticated;

revoke insert, update, delete on public.profiles from anon, authenticated;
revoke insert, update, delete on public.daily_progress from anon, authenticated;
revoke insert, update, delete on public.task_progress from anon, authenticated;
revoke insert, update, delete on public.task_snapshots from anon, authenticated;
revoke insert, update, delete on public.daily_performance from anon, authenticated;

-- Grant explicit minimal table privileges to authenticated
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant select, insert, update, delete on public.subtasks to authenticated;
grant select on public.daily_progress to authenticated;
grant select on public.task_progress to authenticated;
grant select on public.task_snapshots to authenticated;
grant select on public.daily_performance to authenticated;
grant select, insert, update on public.theme_preferences to authenticated;
grant select, insert, update on public.refresh_preferences to authenticated;

-- PROFILES: user reads own active profile only (no owner access to other users' rows via RLS)
create policy "profiles_select_own_active"
  on public.profiles
  for select
  to authenticated
  using (
    (select auth.uid()) = id
    and status = 'active'
  );

-- TASKS: own active account only
create policy "tasks_select_own_active"
  on public.tasks
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

create policy "tasks_insert_own_active"
  on public.tasks
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

create policy "tasks_update_own_active"
  on public.tasks
  for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

create policy "tasks_delete_own_active"
  on public.tasks
  for delete
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

-- SUBTASKS: own active account + belongs to own task
create policy "subtasks_select_own_active"
  on public.subtasks
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

create policy "subtasks_insert_own_active"
  on public.subtasks
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.tasks t
      where t.id = task_id and t.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

create policy "subtasks_update_own_active"
  on public.subtasks
  for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.tasks t
      where t.id = task_id and t.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

create policy "subtasks_delete_own_active"
  on public.subtasks
  for delete
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

-- DAILY PROGRESS, TASK PROGRESS, TASK SNAPSHOTS, DAILY PERFORMANCE: SELECT only for own active account
create policy "daily_progress_select_own_active"
  on public.daily_progress
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

create policy "task_progress_select_own_active"
  on public.task_progress
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

create policy "task_snapshots_select_own_active"
  on public.task_snapshots
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

create policy "daily_performance_select_own_active"
  on public.daily_performance
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

-- THEME PREFERENCES: own active account
create policy "theme_preferences_select_own_active"
  on public.theme_preferences
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

create policy "theme_preferences_insert_own_active"
  on public.theme_preferences
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

create policy "theme_preferences_update_own_active"
  on public.theme_preferences
  for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

-- REFRESH PREFERENCES: own active account
create policy "refresh_preferences_select_own_active"
  on public.refresh_preferences
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

create policy "refresh_preferences_insert_own_active"
  on public.refresh_preferences
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

create policy "refresh_preferences_update_own_active"
  on public.refresh_preferences
  for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

-- Private storage bucket for profile pictures
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

-- Storage policies: own active user folder only (SELECT + INSERT + UPDATE + DELETE for upsert)
create policy "avatars_select_own_active"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

create policy "avatars_insert_own_active"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

create policy "avatars_update_own_active"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );

create policy "avatars_delete_own_active"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.status = 'active'
    )
  );
