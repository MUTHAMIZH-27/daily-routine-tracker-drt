import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { createAdminClient } from '../_shared/supabaseAdmin.ts';
import { getWallClockInTimezone } from '../_shared/rules.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed.' }, 405);
  }

  try {
    const admin = createAdminClient();
    const expectedSecret = Deno.env.get('OWNER_BOOTSTRAP_SECRET');
    if (!expectedSecret) {
      return jsonResponse(
        req,
        { error: 'OWNER_BOOTSTRAP_SECRET is not configured on the server.' },
        503
      );
    }

    const body = await req.json();
    const action = String(body.action || 'setup');

    if (action === 'status') {
      const { data: existingOwner } = await admin
        .from('profiles')
        .select('id')
        .eq('role', 'owner')
        .maybeSingle();
      return jsonResponse(req, { ownerExists: Boolean(existingOwner) });
    }

    const { data: existingOwner } = await admin
      .from('profiles')
      .select('id')
      .eq('role', 'owner')
      .maybeSingle();

    if (existingOwner) {
      return jsonResponse(req, { error: 'Owner account is already initialized.' }, 409);
    }

    const bootstrapSecret = String(body.bootstrapSecret || '');
    if (!bootstrapSecret || bootstrapSecret !== expectedSecret) {
      return jsonResponse(req, { error: 'Invalid bootstrap secret.' }, 403);
    }

    const username = String(body.username || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const timezone = String(body.timezone || 'UTC').trim() || 'UTC';

    if (!username || username.length > 64) {
      return jsonResponse(req, { error: 'Username must be 1 to 64 characters.' }, 400);
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse(req, { error: 'Valid email address is required.' }, 400);
    }
    if (password.length < 8) {
      return jsonResponse(req, { error: 'Password must be at least 8 characters.' }, 400);
    }

    const { date: firstLoginDate } = getWallClockInTimezone(new Date(), timezone);

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: 'owner' }
    });

    if (createErr || !created.user) {
      return jsonResponse(
        req,
        { error: createErr?.message || 'Unable to create owner user.' },
        400
      );
    }

    const uid = created.user.id;
    const { error: profileErr } = await admin.from('profiles').insert({
      id: uid,
      username,
      email,
      bio: '',
      role: 'owner',
      status: 'active',
      first_login_date: firstLoginDate,
      timezone,
      onboarding_completed: false,
      must_change_password: true
    });

    if (profileErr) {
      await admin.auth.admin.deleteUser(uid);
      return jsonResponse(req, { error: profileErr.message }, 400);
    }

    await admin.from('theme_preferences').insert({ user_id: uid, theme_id: 'white' });
    await admin.from('refresh_preferences').insert({ user_id: uid, current_minutes: 0 });

    return jsonResponse(req, {
      success: true,
      message: 'Owner initialized. Sign in on Owner Login and change your initial password.'
    });
  } catch (err) {
    return jsonResponse(req, { error: (err as Error).message }, 500);
  }
});
