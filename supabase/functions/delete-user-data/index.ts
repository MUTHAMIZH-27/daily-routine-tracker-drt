import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { createAdminClient, requireActiveUser } from '../_shared/supabaseAdmin.ts';
import { enumerateDates, getCurrentTrackingDate, type RefreshTimePreference } from '../_shared/rules.ts';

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

    const body = await req.json().catch(() => ({}));
    if (body.confirm !== true) {
      return jsonResponse(req, { error: 'Explicit confirmation is required.' }, 400);
    }

    const uid = auth.user.id;

    // Delete only the signed-in user's tasks, subtasks, progress, snapshots, and daily performance.
    // Account, profile, theme_preferences, and refresh_preferences are preserved (Spec 11.1).
    await admin.from('task_snapshots').delete().eq('user_id', uid);
    await admin.from('task_progress').delete().eq('user_id', uid);
    await admin.from('daily_performance').delete().eq('user_id', uid);
    await admin.from('daily_progress').delete().eq('user_id', uid);
    await admin.from('subtasks').delete().eq('user_id', uid);
    await admin.from('tasks').delete().eq('user_id', uid);

    // Keep dates since first login as empty days (Spec 11.1)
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

    const allDates = enumerateDates(auth.profile.first_login_date, currentTrackingDate);
    if (allDates.length > 0) {
      await admin.from('daily_progress').insert(
        allDates.map((d) => ({
          user_id: uid,
          tracking_date: d,
          is_backfilled: d < currentTrackingDate
        }))
      );
      await admin.from('daily_performance').insert(
        allDates.map((d) => ({
          user_id: uid,
          tracking_date: d,
          overall_percentage: 0,
          average_marks: 0,
          task_count: 0
        }))
      );
    }

    return jsonResponse(req, {
      success: true,
      trackingDate: currentTrackingDate
    });
  } catch (err) {
    return jsonResponse(req, { error: (err as Error).message }, 500);
  }
});
