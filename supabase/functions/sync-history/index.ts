import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { createAdminClient, requireActiveUser, safeServerError } from '../_shared/supabaseAdmin.ts';
import {
  calculateOverallPerformance,
  calculateTaskResult,
  enumerateDates,
  getCurrentTrackingDate,
  getWallClockInTimezone,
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
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || 'sync');

    // 1. Promote pending refresh time if effective date has arrived
    const { data: refreshRow } = await admin
      .from('refresh_preferences')
      .select('current_minutes, pending_minutes, effective_from_date')
      .eq('user_id', uid)
      .maybeSingle();

    const now = new Date();
    const { date: wallDate } = getWallClockInTimezone(now, auth.profile.timezone);
    let refreshPref: RefreshTimePreference = {
      currentMinutes: refreshRow?.current_minutes ?? 0,
      pendingMinutes: refreshRow?.pending_minutes ?? null,
      effectiveFromDate: refreshRow?.effective_from_date ?? null
    };

    if (
      refreshPref.pendingMinutes !== null &&
      refreshPref.effectiveFromDate !== null &&
      wallDate >= refreshPref.effectiveFromDate
    ) {
      await admin
        .from('refresh_preferences')
        .update({
          current_minutes: refreshPref.pendingMinutes,
          pending_minutes: null,
          effective_from_date: null
        })
        .eq('user_id', uid);

      refreshPref = {
        currentMinutes: refreshPref.pendingMinutes,
        pendingMinutes: null,
        effectiveFromDate: null
      };
    }

    const currentTrackingDate = getCurrentTrackingDate(now, auth.profile.timezone, refreshPref);

    // 2. If action === 'clear_today_own_entry', clear ONLY today's own_value on taskId
    //    (Spec 11.2: task-type change clears only today's own entry, preserving subtask states & past dates)
    if (action === 'clear_today_own_entry') {
      const taskId = String(body.taskId || '');
      if (!taskId) {
        return jsonResponse(req, { error: 'Task ID is required.' }, 400);
      }

      const { data: task } = await admin
        .from('tasks')
        .select('*')
        .eq('id', taskId)
        .eq('user_id', uid)
        .maybeSingle();

      if (!task) {
        return jsonResponse(req, { error: 'Task not found.' }, 404);
      }

      const { data: existingProg } = await admin
        .from('task_progress')
        .select('*')
        .eq('user_id', uid)
        .eq('tracking_date', currentTrackingDate)
        .eq('task_id', taskId)
        .maybeSingle();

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

      if (existingProg) {
        const subtaskStates = (existingProg.subtask_states || {}) as SubtaskStateMap;
        const calc = calculateTaskResult(
          task.task_type as TaskType,
          Number(task.target_value),
          0,
          activeSubtasks,
          subtaskStates
        );

        await admin
          .from('task_progress')
          .update({
            own_value: 0,
            own_percentage: calc.ownPercentage,
            final_percentage: calc.finalPercentage,
            marks: calc.marks,
            saved_at: new Date().toISOString()
          })
          .eq('id', existingProg.id);
      }
    }

    // 3. Load all user tasks & subtasks
    const { data: allTasks } = await admin
      .from('tasks')
      .select('*')
      .eq('user_id', uid)
      .order('sort_order', { ascending: true });

    const { data: allSubtasks } = await admin
      .from('subtasks')
      .select('*')
      .eq('user_id', uid)
      .order('sort_order', { ascending: true });

    const subtasksByTask = new Map<string, typeof allSubtasks>();
    for (const s of allSubtasks || []) {
      const list = subtasksByTask.get(s.task_id) || [];
      list.push(s);
      subtasksByTask.set(s.task_id, list);
    }

    const { data: existingDaily } = await admin
      .from('daily_progress')
      .select('id, tracking_date')
      .eq('user_id', uid);

    const existingDateSet = new Set((existingDaily || []).map((d) => d.tracking_date));
    const allDates = enumerateDates(auth.profile.first_login_date, currentTrackingDate);

    // Backfill any missing dates since first_login_date (and always ensure today's summary is current)
    for (const date of allDates) {
      const needsBackfill = !existingDateSet.has(date);
      const isToday = date === currentTrackingDate;

      if (!needsBackfill && !isToday) {
        continue;
      }

      const activeTasksOnDate = (allTasks || []).filter(
        (t) => t.created_date <= date && (t.deleted_date === null || t.deleted_date >= date)
      );

      const { data: dailyRow } = await admin
        .from('daily_progress')
        .upsert(
          {
            user_id: uid,
            tracking_date: date,
            is_backfilled: needsBackfill && date < currentTrackingDate
          },
          { onConflict: 'user_id,tracking_date' }
        )
        .select('id')
        .single();

      if (!dailyRow) continue;

      if (needsBackfill || isToday) {
        const { data: existingTodayProgs } = await admin
          .from('task_progress')
          .select('*')
          .eq('user_id', uid)
          .eq('tracking_date', date);

        const progByTask = new Map(
          (existingTodayProgs || []).map((p) => [p.task_id, p])
        );

        const finalPercentages: number[] = [];

        for (const task of activeTasksOnDate) {
          const activeSubs = (subtasksByTask.get(task.id) || []).filter(
            (s) => s.created_date <= date && (s.deleted_date === null || s.deleted_date >= date)
          );

          const existingP = progByTask.get(task.id);
          if (existingP) {
            // Recompute today's result if task target/subtasks were edited today
            if (isToday) {
              const states = (existingP.subtask_states || {}) as SubtaskStateMap;
              const calc = calculateTaskResult(
                task.task_type as TaskType,
                Number(task.target_value),
                Number(existingP.own_value),
                activeSubs,
                states
              );
              await admin
                .from('task_progress')
                .update({
                  own_percentage: calc.ownPercentage,
                  final_percentage: calc.finalPercentage,
                  marks: calc.marks
                })
                .eq('id', existingP.id);
              finalPercentages.push(calc.finalPercentage);
            } else {
              finalPercentages.push(Number(existingP.final_percentage));
            }
          } else {
            await admin.from('task_progress').upsert(
              {
                daily_progress_id: dailyRow.id,
                user_id: uid,
                tracking_date: date,
                task_id: task.id,
                own_value: 0,
                subtask_states: {},
                own_percentage: 0,
                final_percentage: 0,
                marks: 0
              },
              { onConflict: 'user_id,tracking_date,task_id', ignoreDuplicates: true }
            );
            finalPercentages.push(0);
          }

          await admin.from('task_snapshots').upsert(
            {
              user_id: uid,
              tracking_date: date,
              task_id: task.id,
              name: task.name,
              task_type: task.task_type,
              target_value: task.target_value,
              sort_order: task.sort_order,
              subtasks: activeSubs.map((s) => ({
                id: s.id,
                title: s.title,
                sort_order: s.sort_order
              }))
            },
            { onConflict: 'user_id,tracking_date,task_id' }
          );
        }

        // If a task was deleted today, remove its untouched snapshot/progress for today if it is no longer active today
        if (isToday) {
          const activeIds = new Set(activeTasksOnDate.map((t) => t.id));
          for (const existingP of existingTodayProgs || []) {
            if (!activeIds.has(existingP.task_id)) {
              await admin.from('task_progress').delete().eq('id', existingP.id);
              await admin
                .from('task_snapshots')
                .delete()
                .eq('user_id', uid)
                .eq('tracking_date', date)
                .eq('task_id', existingP.task_id);
            }
          }
        }

        const overall = calculateOverallPerformance(finalPercentages);
        await admin.from('daily_performance').upsert(
          {
            user_id: uid,
            tracking_date: date,
            overall_percentage: overall.overallPercentage,
            average_marks: overall.averageMarks,
            task_count: overall.taskCount
          },
          { onConflict: 'user_id,tracking_date' }
        );
      }
    }

    return jsonResponse(req, {
      trackingDate: currentTrackingDate,
      refreshPreference: refreshPref
    });
  } catch (err) {
    return safeServerError(req, err, 'sync-history');
  }
});
