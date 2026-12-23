
-- Preserve task history when tasks are deleted.
-- Normal task deletion must use deleted_date (soft deletion).

-- Prevent authenticated users from physically deleting tasks.
revoke delete on public.tasks from authenticated;

-- Protect historical task progress from task deletion cascades.
alter table public.task_progress
  drop constraint if exists task_progress_task_id_fkey;

alter table public.task_progress
  add constraint task_progress_task_id_fkey
  foreign key (task_id)
  references public.tasks(id)
  on delete restrict;

-- Protect historical task snapshots from task deletion cascades.
alter table public.task_snapshots
  drop constraint if exists task_snapshots_task_id_fkey;

alter table public.task_snapshots
  add constraint task_snapshots_task_id_fkey
  foreign key (task_id)
  references public.tasks(id)
  on delete restrict;
