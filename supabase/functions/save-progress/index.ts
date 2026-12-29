import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { createAdminClient, requireActiveUser, safeServerError } from '../_shared/supabaseAdmin.ts';
import {
  calculateOverallPerformance,
  calculateTaskResult,
  getCurrentTrackingDate,
  type RefreshTimePreference,
  type SubtaskStateMap,
  type TaskType
} from '../_shared/rules.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed.' }, 405);
  }

  try {
    const admin = createAdminClient();
    const auth = await requireActiveUser(req, admin);
    if ('error' in auth) {
      return jsonResponse(req, { error: auth.error }, auth.status);
    }

    const uid = auth.user.id;
    const body = await req.json();
    const taskId = String(body.taskId || '');
    const ownValue = Number(body.ownValue ?? 0);
    const rawSubtaskStates =
      body.subtaskStates && typeof body.subtaskStates === 'object' ? body.subtaskStates : {};
    const confirmLargeEntry = Boolean(body.confirmLargeEntry);

    if (!taskId) {
      return jsonResponse(req, { error: 'Task ID is required.' }, 400);
    }
    if (!Number.isFinite(ownValue) || ownValue < 0) {
      return jsonResponse(req, { error: 'Progress value must be 0 or greater.' }, 400);
    }

    const { data: refreshRow } = await admin
      .from('refresh_preferences')
      .select('current_minutes, pending_minutes, effective_from_date')
      .eq('user_id', uid)
      .maybeSingle();

    const refreshPref: RefreshTimePreference = {
      currentMinutes: refreshRow?.current_minutes ?? 0,
      pendingMinutes: refreshRow?.pending_minutes ?? null,
      effectiveFromDate: refreshRow?.effective_from_date ?? null
    };

    const currentTrackingDate = getCurrentTrackingDate(
      new Date(),
      auth.profile.timezone,
      refreshPref
    );

    if (body.trackingDate && String(body.trackingDate) !== currentTrackingDate) {
      return jsonResponse(
        req,
        { error: 'Past or future dates are read-only and cannot be modified.' },
        403
      );
    }

    const { data: task, error: taskErr } = await admin
      .from('tasks')
      .select('*')
      .eq('id', taskId)
      .eq('user_id', uid)
      .maybeSingle();

    if (taskErr || !task) {
      return jsonResponse(req, { error: 'Task not found.' }, 404);
    }

    if (
      task.created_date > currentTrackingDate ||
      (task.deleted_date !== null && task.deleted_date < currentTrackingDate)
    ) {
      return jsonResponse(req, { error: 'Task is not active on today’s tracking date.' }, 400);
    }

    const taskType = task.task_type as TaskType;
    const targetValue = Number(task.target_value);
    const normalizedOwnValue = taskType === 'checkbox' ? (ownValue >= 1 ? 1 : 0) : ownValue;

    // Spec 6.5 large-entry confirmation check (>300% or >24 hours)
    const exceeds300 = taskType !== 'checkbox' && targetValue > 0 && normalizedOwnValue > targetValue * 3;
    const exceeds24Hours = taskType === 'target_time' && normalizedOwnValue > 1440;
    if ((exceeds300 || exceeds24Hours) && !confirmLargeEntry) {
      return jsonResponse(
        req,
        {
          requiresConfirmation: true,
          error: exceeds24Hours
            ? 'Time entry exceeds 24 hours and requires confirmation.'
            : 'Entry exceeds 300% of target and requires confirmation.'
        },
        409
      );
    }

    const { data: subtaskRows } = await admin
      .from('subtasks')
      .select('id, title, sort_order, created_date, deleted_date')
      .eq('task_id', taskId)
      .eq('user_id', uid)
      .order('sort_order', { ascending: true });

    const activeSubtasks = (subtaskRows || []).filter(
      (s) =>
        s.created_date <= currentTrackingDate &&
        (s.deleted_date === null || s.deleted_date >= currentTrackingDate)
    );

    const subtaskStates: SubtaskStateMap = {};
    for (const sub of activeSubtasks) {
      subtaskStates[sub.id] = Boolean(rawSubtaskStates[sub.id]);
    }

    const calc = calculateTaskResult(
      taskType,
      targetValue,
      normalizedOwnValue,
      activeSubtasks,
      subtaskStates
    );

    // Upsert daily_progress row
    const { data: dailyRow, error: dailyErr } = await admin
      .from('daily_progress')
      .upsert(
        {
          user_id: uid,
          tracking_date: currentTrackingDate,
          is_backfilled: false
        },
        { onConflict: 'user_id,tracking_date' }
      )
      .select('id')
      .single();

    if (dailyErr || !dailyRow) {
      console.error('[save-progress] daily upsert failed:', dailyErr?.message);
      return jsonResponse(req, { error: 'Failed to save daily record.' }, 500);
    }

    const { data: savedProgress, error: progErr } = await admin
      .from('task_progress')
      .upsert(
        {
          daily_progress_id: dailyRow.id,
          user_id: uid,
          tracking_date: currentTrackingDate,
          task_id: taskId,
          own_value: normalizedOwnValue,
          subtask_states: subtaskStates,
          own_percentage: calc.ownPercentage,
          final_percentage: calc.finalPercentage,
          marks: calc.marks,
          saved_at: new Date().toISOString()
        },
        { onConflict: 'user_id,tracking_date,task_id' }
      )
      .select('*')
      .single();

    if (progErr) {
      console.error('[save-progress] task_progress upsert failed:', progErr.message);
      return jsonResponse(req, { error: 'Failed to save task progress.' }, 500);
    }

    await admin.from('task_snapshots').upsert(
      {
        user_id: uid,
        tracking_date: currentTrackingDate,
        task_id: taskId,
        name: task.name,
        task_type: task.task_type,
        target_value: task.target_value,
        sort_order: task.sort_order,
        subtasks: activeSubtasks.map((s) => ({
          id: s.id,
          title: s.title,
          sort_order: s.sort_order
        }))
      },
      { onConflict: 'user_id,tracking_date,task_id' }
    );

    // Recompute daily_performance across ALL active tasks today (untouched tasks count as 0)
    const { data: allTasks } = await admin
      .from('tasks')
      .select('id, name, task_type, target_value, sort_order, created_date, deleted_date')
      .eq('user_id', uid);

    const activeTodayTasks = (allTasks || []).filter(
      (t) =>
        t.created_date <= currentTrackingDate &&
        (t.deleted_date === null || t.deleted_date >= currentTrackingDate)
    );

    const { data: todayProgressRows } = await admin
      .from('task_progress')
      .select('task_id, final_percentage')
      .eq('user_id', uid)
      .eq('tracking_date', currentTrackingDate);

    const progressMap = new Map<string, number>();
    for (const row of todayProgressRows || []) {
      progressMap.set(row.task_id, Number(row.final_percentage));
    }

    const percentages = activeTodayTasks.map((t) => progressMap.get(t.id) ?? 0);
    const overall = calculateOverallPerformance(percentages);

    const { data: dailyPerformance } = await admin
      .from('daily_performance')
      .upsert(
        {
          user_id: uid,
          tracking_date: currentTrackingDate,
          overall_percentage: overall.overallPercentage,
          average_marks: overall.averageMarks,
          task_count: overall.taskCount
        },
        { onConflict: 'user_id,tracking_date' }
      )
      .select('*')
      .single();

    return jsonResponse(req, {
      trackingDate: currentTrackingDate,
      taskProgress: savedProgress,
      dailyPerformance
    });
  } catch (err) {
    return safeServerError(req, err, 'save-progress');
  }
});
