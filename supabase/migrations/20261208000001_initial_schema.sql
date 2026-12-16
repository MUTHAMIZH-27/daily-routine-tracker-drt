-- DRT Initial Database Schema
-- Entities: profiles, tasks, subtasks, daily_progress, task_progress,
-- task_snapshots, daily_performance, theme_preferences, refresh_preferences,
-- invitations, auth_rate_limits

create extension if not exists pgcrypto with schema extensions;

-- 1. User Profiles (1:1 with auth.users)
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  email text not null,
  bio text not null default '',
  avatar_path text,
  role text not null default 'user' check (role in ('owner', 'user')),
  status text not null default 'active' check (status in ('active', 'disabled')),
  first_login_date date not null,
  timezone text not null default 'UTC',
  onboarding_completed boolean not null default false,
  must_change_password boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_length check (char_length(btrim(username)) between 1 and 64),
  constraint profiles_bio_length check (char_length(bio) <= 500)
);

create unique index profiles_username_unique_idx
  on public.profiles (lower(btrim(username)));

create unique index profiles_email_unique_idx
  on public.profiles (lower(btrim(email)));

-- Ensure at most one owner exists at the database level
create unique index profiles_single_owner_idx
  on public.profiles (role)
  where role = 'owner';

-- 2. Tasks (soft-deleted via deleted_date so history & task graphs remain intact)
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  task_type text not null check (task_type in ('target_time', 'target_count', 'checkbox')),
  target_value numeric(12, 4) not null check (target_value > 0),
  sort_order integer not null default 0,
  created_date date not null,
  deleted_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_name_length check (char_length(btrim(name)) between 1 and 120),
  constraint tasks_deleted_after_created check (deleted_date is null or deleted_date >= created_date)
);

create index tasks_user_order_idx
  on public.tasks (user_id, deleted_date, sort_order, created_at);

-- 3. Subtasks
create table public.subtasks (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  sort_order integer not null default 0,
  created_date date not null,
  deleted_date date,
  created_at timestamptz not null default now(),
  constraint subtasks_title_length check (char_length(btrim(title)) between 1 and 160)
);

create index subtasks_task_order_idx
  on public.subtasks (task_id, deleted_date, sort_order, created_at);

create index subtasks_user_idx
  on public.subtasks (user_id);

-- 4. Daily Progress Records (one per user per tracking date)
create table public.daily_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  tracking_date date not null,
  is_backfilled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, tracking_date)
);

create index daily_progress_user_date_idx
  on public.daily_progress (user_id, tracking_date);

-- 5. Task Progress Records (one per user per tracking date per task)
create table public.task_progress (
  id uuid primary key default gen_random_uuid(),
  daily_progress_id uuid not null references public.daily_progress (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  tracking_date date not null,
  task_id uuid not null references public.tasks (id) on delete cascade,
  own_value numeric(12, 4) not null default 0 check (own_value >= 0),
  subtask_states jsonb not null default '{}'::jsonb,
  own_percentage double precision not null default 0,
  final_percentage double precision not null default 0,
  marks double precision not null default 0,
  saved_at timestamptz not null default now(),
  unique (user_id, tracking_date, task_id)
);

create index task_progress_user_date_idx
  on public.task_progress (user_id, tracking_date);

create index task_progress_task_idx
  on public.task_progress (task_id, tracking_date);

-- 6. Historical Task Snapshots (preserves task definition on each date)
create table public.task_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  tracking_date date not null,
  task_id uuid not null references public.tasks (id) on delete cascade,
  name text not null,
  task_type text not null check (task_type in ('target_time', 'target_count', 'checkbox')),
  target_value numeric(12, 4) not null check (target_value > 0),
  sort_order integer not null default 0,
  subtasks jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, tracking_date, task_id)
);

create index task_snapshots_user_date_idx
  on public.task_snapshots (user_id, tracking_date);

-- 7. Daily Performance Records (one per user per tracking date)
create table public.daily_performance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  tracking_date date not null,
  overall_percentage double precision not null default 0,
  average_marks double precision not null default 0,
  task_count integer not null default 0 check (task_count >= 0),
  updated_at timestamptz not null default now(),
  unique (user_id, tracking_date)
);

create index daily_performance_user_date_idx
  on public.daily_performance (user_id, tracking_date);

-- 8. Theme Preferences
create table public.theme_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  theme_id text not null default 'white' check (
    theme_id in (
      'neon-developer',
      'white',
      'amber-charcoal',
      'sage-forest',
      'terracotta',
      'monochrome'
    )
  ),
  updated_at timestamptz not null default now()
);

-- 9. Refresh Time Preferences
create table public.refresh_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  current_minutes integer not null default 0 check (current_minutes >= 0 and current_minutes < 1440),
  pending_minutes integer check (pending_minutes is null or (pending_minutes >= 0 and pending_minutes < 1440)),
  effective_from_date date,
  updated_at timestamptz not null default now()
);

-- 10. Invitations (managed exclusively by Edge Functions via service_role)
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users (id) on delete cascade,
  code_hash text not null unique,
  code_hint text not null,
  max_uses integer check (max_uses is null or max_uses > 0),
  uses_count integer not null default 0 check (uses_count >= 0),
  expires_at timestamptz,
  revoked boolean not null default false,
  created_at timestamptz not null default now()
);

create index invitations_created_by_idx
  on public.invitations (created_by, created_at desc);

-- 11. Auth Rate Limits (managed exclusively by Edge Functions via service_role)
create table public.auth_rate_limits (
  key text primary key,
  attempts integer not null default 0,
  window_started_at timestamptz not null default now(),
  locked_until timestamptz
);

-- Updated_at trigger helper (SECURITY INVOKER)
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger tasks_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

create trigger daily_progress_updated_at
  before update on public.daily_progress
  for each row execute function public.set_updated_at();

create trigger daily_performance_updated_at
  before update on public.daily_performance
  for each row execute function public.set_updated_at();

create trigger theme_preferences_updated_at
  before update on public.theme_preferences
  for each row execute function public.set_updated_at();

create trigger refresh_preferences_updated_at
  before update on public.refresh_preferences
  for each row execute function public.set_updated_at();
