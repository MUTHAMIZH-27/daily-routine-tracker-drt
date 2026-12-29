-- Add covering indexes for foreign keys reported by Supabase Performance Advisor.
-- Non-destructive, idempotent index creation only.

create index if not exists task_progress_daily_progress_id_idx
  on public.task_progress (daily_progress_id);

create index if not exists task_snapshots_task_id_idx
  on public.task_snapshots (task_id);
