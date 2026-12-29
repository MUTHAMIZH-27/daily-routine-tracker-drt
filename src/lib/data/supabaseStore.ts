import { callEdgeFunction, supabase } from '../../integrations/supabase/client';
import type {
  DailyPerformanceRecord,
  HistoryDayView,
  RefreshTimePreference,
  Subtask,
  TaskItem,
  TaskProgressRecord,
  TaskSnapshot,
  TaskType,
  ThemeId,
  UserProfile
} from '../../types/drt';
import { calculateTaskResult } from '../rules/calculations';
import { addDays, enumerateDates } from '../rules/dates';
import type {
  AddTaskInput,
  DrtStoreState,
  EditTaskInput,
  SaveProgressInput,
  UpdateProfileInput
} from './types';

function assertSupabase() {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }
  return supabase;
}

async function getAccessToken(): Promise<string> {
  const client = assertSupabase();
  const { data } = await client.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Your session has expired. Please sign in again.');
  return token;
}

export async function loadSupabaseDrtState(): Promise<DrtStoreState> {
  const client = assertSupabase();
  const token = await getAccessToken();

  // 1. Sync missed days & resolve current tracking day on the server
  const syncRes = await callEdgeFunction<{
    trackingDate: string;
    refreshPreference: RefreshTimePreference;
  }>('sync-history', { action: 'sync' }, token);

  const { data: userRes, error: userErr } = await client.auth.getUser();
  if (userErr || !userRes.user) {
    throw new Error('Unable to verify authenticated user.');
  }
  const uid = userRes.user.id;

  // 2. Fetch own rows (protected by RLS)
  const [
    profileRes,
    themeRes,
    tasksRes,
    subtasksRes,
    progressRes,
    snapshotsRes,
    performanceRes
  ] = await Promise.all([
    client.from('profiles').select('*').eq('id', uid).single(),
    client.from('theme_preferences').select('theme_id').eq('user_id', uid).maybeSingle(),
    client.from('tasks').select('*').eq('user_id', uid).order('sort_order', { ascending: true }),
    client
      .from('subtasks')
      .select('*')
      .eq('user_id', uid)
      .order('sort_order', { ascending: true }),
    client.from('task_progress').select('*').eq('user_id', uid),
    client
      .from('task_snapshots')
      .select('*')
      .eq('user_id', uid)
      .order('sort_order', { ascending: true }),
    client.from('daily_performance').select('*').eq('user_id', uid)
  ]);

  if (profileRes.error || !profileRes.data) {
    throw new Error('Account is disabled or profile could not be loaded.');
  }

  const p = profileRes.data;
  let avatarUrl: string | null = null;
  if (p.avatar_path) {
    const { data: signed } = await client.storage
      .from('avatars')
      .createSignedUrl(p.avatar_path, 3600);
    avatarUrl = signed?.signedUrl ?? null;
  }

  const profile: UserProfile = {
    id: p.id,
    username: p.username,
    email: p.email,
    bio: p.bio || '',
    avatarUrl,
    role: p.role,
    status: p.status,
    firstLoginDate: p.first_login_date,
    timezone: p.timezone,
    onboardingCompleted: Boolean(p.onboarding_completed),
    mustChangePassword: Boolean(p.must_change_password),
    createdAt: p.created_at
  };

  const subtasksByTask = new Map<string, Subtask[]>();
  for (const s of subtasksRes.data || []) {
    const list = subtasksByTask.get(s.task_id) || [];
    list.push({
      id: s.id,
      taskId: s.task_id,
      title: s.title,
      sortOrder: s.sort_order,
      createdDate: s.created_date,
      deletedDate: s.deleted_date
    });
    subtasksByTask.set(s.task_id, list);
  }

  const tasks: TaskItem[] = (tasksRes.data || []).map((t) => ({
    id: t.id,
    userId: t.user_id,
    name: t.name,
    taskType: t.task_type as TaskType,
    targetValue: Number(t.target_value),
    sortOrder: t.sort_order,
    createdDate: t.created_date,
    deletedDate: t.deleted_date,
    subtasks: subtasksByTask.get(t.id) || []
  }));

  const currentTrackingDate = syncRes.trackingDate;
  const todayProgress: Record<string, TaskProgressRecord> = {};
  const progressByDateTask = new Map<string, TaskProgressRecord>();

  for (const row of progressRes.data || []) {
    const rec: TaskProgressRecord = {
      id: row.id,
      userId: row.user_id,
      trackingDate: row.tracking_date,
      taskId: row.task_id,
      ownValue: Number(row.own_value),
      subtaskStates: (row.subtask_states || {}) as Record<string, boolean>,
      ownPercentage: Number(row.own_percentage),
      finalPercentage: Number(row.final_percentage),
      marks: Number(row.marks),
      savedAt: row.saved_at
    };
    progressByDateTask.set(`${row.tracking_date}:${row.task_id}`, rec);
    if (row.tracking_date === currentTrackingDate) {
      todayProgress[row.task_id] = rec;
    }
  }

  const snapshotsByDate = new Map<string, TaskSnapshot[]>();
  for (const snap of snapshotsRes.data || []) {
    const list = snapshotsByDate.get(snap.tracking_date) || [];
    list.push({
      id: snap.id,
      userId: snap.user_id,
      trackingDate: snap.tracking_date,
      taskId: snap.task_id,
      name: snap.name,
      taskType: snap.task_type as TaskType,
      targetValue: Number(snap.target_value),
      sortOrder: snap.sort_order,
      subtasks: Array.isArray(snap.subtasks) ? snap.subtasks : []
    });
    snapshotsByDate.set(snap.tracking_date, list);
  }

  const dailyPerformance: Record<string, DailyPerformanceRecord> = {};
  for (const perf of performanceRes.data || []) {
    dailyPerformance[perf.tracking_date] = {
      id: perf.id,
      userId: perf.user_id,
      trackingDate: perf.tracking_date,
      overallPercentage: Number(perf.overall_percentage),
      averageMarks: Number(perf.average_marks),
      taskCount: perf.task_count,
      updatedAt: perf.updated_at
    };
  }

  const allDates = enumerateDates(profile.firstLoginDate, currentTrackingDate);
  const historyByDate: Record<string, HistoryDayView> = {};
  for (const date of allDates) {
    const snaps = (snapshotsByDate.get(date) || []).sort((a, b) => a.sortOrder - b.sortOrder);
    const perf = dailyPerformance[date];
    const items = snaps.map((snap) => {
      const prog = progressByDateTask.get(`${date}:${snap.taskId}`);
      const ownValue = prog ? prog.ownValue : 0;
      const subtaskStates = prog ? prog.subtaskStates : {};
      const calc = calculateTaskResult(
        snap.taskType,
        snap.targetValue,
        ownValue,
        snap.subtasks,
        subtaskStates
      );
      return {
        taskId: snap.taskId,
        name: snap.name,
        taskType: snap.taskType,
        targetValue: snap.targetValue,
        ownValue,
        ownPercentage: prog ? prog.ownPercentage : calc.ownPercentage,
        finalPercentage: prog ? prog.finalPercentage : calc.finalPercentage,
        marks: prog ? prog.marks : calc.marks,
        subtasks: snap.subtasks.map((s) => ({
          id: s.id,
          title: s.title,
          completed: Boolean(subtaskStates[s.id])
        }))
      };
    });

    historyByDate[date] = {
      date,
      overallPercentage: perf ? perf.overallPercentage : 0,
      averageMarks: perf ? perf.averageMarks : 0,
      taskCount: perf ? perf.taskCount : items.length,
      items
    };
  }

  return {
    mode: 'auth',
    loading: false,
    syncing: false,
    error: null,
    profile,
    theme: (themeRes.data?.theme_id as ThemeId) || 'white',
    refreshPreference: syncRes.refreshPreference,
    currentTrackingDate,
    tasks,
    todayProgress,
    dailyPerformance,
    historyByDate,
    demoExpiresAt: null
  };
}

export async function supabaseSaveProgress(input: SaveProgressInput): Promise<void> {
  const token = await getAccessToken();
  await callEdgeFunction(
    'save-progress',
    {
      taskId: input.taskId,
      ownValue: input.ownValue,
      subtaskStates: input.subtaskStates,
      confirmLargeEntry: input.confirmLargeEntry
    },
    token
  );
}

export async function supabaseAddTask(
  userId: string,
  currentTrackingDate: string,
  activeCount: number,
  input: AddTaskInput
): Promise<void> {
  const client = assertSupabase();
  const token = await getAccessToken();

  const { data: createdTask, error: taskErr } = await client
    .from('tasks')
    .insert({
      user_id: userId,
      name: input.name.trim(),
      task_type: input.taskType,
      target_value: input.taskType === 'checkbox' ? 1 : input.targetValue,
      sort_order: activeCount,
      created_date: currentTrackingDate
    })
    .select('id')
    .single();

  if (taskErr || !createdTask) {
    throw new Error(taskErr?.message || 'Failed to add task.');
  }

  if (input.subtaskTitles.length > 0) {
    const { error: subErr } = await client.from('subtasks').insert(
      input.subtaskTitles.map((title, idx) => ({
        task_id: createdTask.id,
        user_id: userId,
        title: title.trim(),
        sort_order: idx,
        created_date: currentTrackingDate
      }))
    );
    if (subErr) throw new Error(subErr.message);
  }

  await callEdgeFunction('sync-history', { action: 'sync' }, token);
}

export async function supabaseEditTask(
  userId: string,
  currentTrackingDate: string,
  existingTask: TaskItem,
  input: EditTaskInput
): Promise<void> {
  const client = assertSupabase();
  const token = await getAccessToken();

  const { error: taskErr } = await client
    .from('tasks')
    .update({
      name: input.name.trim(),
      task_type: input.taskType,
      target_value: input.taskType === 'checkbox' ? 1 : input.targetValue
    })
    .eq('id', existingTask.id)
    .eq('user_id', userId);

  if (taskErr) throw new Error(taskErr.message);

  // Sync subtasks: soft-delete removed historical subtasks; delete ones created today
  const incomingIds = new Set(input.subtasks.filter((s) => s.id).map((s) => s.id!));
  for (const oldSub of existingTask.subtasks) {
    if (!incomingIds.has(oldSub.id) && oldSub.deletedDate === null) {
      if (oldSub.createdDate < currentTrackingDate) {
        const { error: subDelErr } = await client
          .from('subtasks')
          .update({ deleted_date: addDays(currentTrackingDate, -1) })
          .eq('id', oldSub.id)
          .eq('user_id', userId);
        if (subDelErr) throw new Error(subDelErr.message);
      } else {
        const { error: subDelErr } = await client
          .from('subtasks')
          .delete()
          .eq('id', oldSub.id)
          .eq('user_id', userId);
        if (subDelErr) throw new Error(subDelErr.message);
      }
    }
  }

  for (let idx = 0; idx < input.subtasks.length; idx++) {
    const sub = input.subtasks[idx];
    if (sub.id) {
      const { error: subUpdErr } = await client
        .from('subtasks')
        .update({ title: sub.title.trim(), sort_order: idx, deleted_date: null })
        .eq('id', sub.id)
        .eq('user_id', userId);
      if (subUpdErr) throw new Error(subUpdErr.message);
    } else {
      const { error: subInsErr } = await client.from('subtasks').insert({
        task_id: existingTask.id,
        user_id: userId,
        title: sub.title.trim(),
        sort_order: idx,
        created_date: currentTrackingDate
      });
      if (subInsErr) throw new Error(subInsErr.message);
    }
  }

  if (input.clearTodayOwnEntry) {
    await callEdgeFunction(
      'sync-history',
      { action: 'clear_today_own_entry', taskId: existingTask.id },
      token
    );
  } else {
    await callEdgeFunction('sync-history', { action: 'sync' }, token);
  }
}

export async function supabaseDeleteTasks(
  userId: string,
  currentTrackingDate: string,
  tasks: TaskItem[],
  taskIds: string[]
): Promise<void> {
  const client = assertSupabase();
  const token = await getAccessToken();

  if (taskIds.length === 0) {
    throw new Error('Please select at least one task.');
  }

  for (const taskId of taskIds) {
    const task = tasks.find((t) => t.id === taskId);

    if (!task) {
      throw new Error(`Selected task was not found: ${taskId}`);
    }

    const { data, error } = await client
      .from('tasks')
      .update({ deleted_date: currentTrackingDate })
      .eq('id', taskId)
      .eq('user_id', userId)
      .select('id');

    if (error) {
      throw new Error(
        `Failed to delete task "${task.name}": ${error.message}`
      );
    }

    if (!data || data.length === 0) {
      throw new Error(
        `Task "${task.name}" was not updated. Check task ownership and database permissions.`
      );
    }
  }

  await callEdgeFunction('sync-history', { action: 'sync' }, token);
}

export async function supabaseReorderTasks(
  userId: string,
  orderedActiveTaskIds: string[]
): Promise<void> {
  const client = assertSupabase();
  const token = await getAccessToken();

  const results = await Promise.all(
    orderedActiveTaskIds.map((id, idx) =>
      client.from('tasks').update({ sort_order: idx }).eq('id', id).eq('user_id', userId)
    )
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  await callEdgeFunction('sync-history', { action: 'sync' }, token);
}

export async function supabaseUpdateProfile(
  userId: string,
  input: UpdateProfileInput
): Promise<void> {
  const client = assertSupabase();
  const token = await getAccessToken();

  let avatarPath: string | null | undefined = undefined;
  if (input.removeAvatar) {
    avatarPath = null;
  } else if (input.avatarFile) {
    const ext =
      input.avatarFile.type === 'image/png'
        ? 'png'
        : input.avatarFile.type === 'image/webp'
          ? 'webp'
          : input.avatarFile.type === 'image/gif'
            ? 'gif'
            : 'jpg';
    const path = `${userId}/avatar.${ext}`;
    const { error: uploadErr } = await client.storage
      .from('avatars')
      .upload(path, input.avatarFile, { upsert: true, contentType: input.avatarFile.type || 'image/jpeg' });
    if (uploadErr) throw new Error(uploadErr.message);
    avatarPath = path;
  }

  await callEdgeFunction(
    'profile-update',
    {
      username: input.username,
      bio: input.bio,
      avatarPath,
      onboardingCompleted: input.onboardingCompleted,
      clearMustChangePassword: input.clearMustChangePassword
    },
    token
  );
}

export async function supabaseChangeTheme(userId: string, themeId: ThemeId): Promise<void> {
  const client = assertSupabase();
  const { error } = await client
    .from('theme_preferences')
    .upsert({ user_id: userId, theme_id: themeId }, { onConflict: 'user_id' });
  if (error) throw new Error(error.message);
}

export async function supabaseChangeRefreshTime(
  userId: string,
  currentTrackingDate: string,
  minutesOfDay: number
): Promise<void> {
  const client = assertSupabase();
  const effectiveFromDate = addDays(currentTrackingDate, 1);
  const { error } = await client.from('refresh_preferences').upsert(
    {
      user_id: userId,
      pending_minutes: minutesOfDay,
      effective_from_date: effectiveFromDate
    },
    { onConflict: 'user_id' }
  );
  if (error) throw new Error(error.message);
}

export async function supabaseDeleteAllUserData(): Promise<void> {
  const token = await getAccessToken();
  await callEdgeFunction('delete-user-data', { confirm: true }, token);
}