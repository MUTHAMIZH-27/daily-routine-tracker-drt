import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import {
  checkAndIncrementRateLimit,
  createAdminClient
} from '../_shared/supabaseAdmin.ts';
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
    const body = await req.json();

    const clientIp =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const rateCheck = await checkAndIncrementRateLimit(
      admin,
      `register:${clientIp}`,
      10,
      15
    );
    if (!rateCheck.allowed) {
      return jsonResponse(
        req,
        { error: 'Too many registration attempts. Please wait 15 minutes and try again.' },
        429
      );
    }

    // Security: NEVER accept role/status/permissions from frontend input.
    const username = String(body.username || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const timezone = String(body.timezone || 'UTC').trim() || 'UTC';

    if (!username || username.length > 64) {
      return jsonResponse(
        req,
        { error: 'Username must be 1 to 64 characters.' },
        400
      );
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse(
        req,
        { error: 'A valid email address is required.' },
        400
      );
    }
    if (password.length < 8) {
      return jsonResponse(
        req,
        { error: 'Password must be at least 8 characters.' },
        400
      );
    }

    // Duplicate username check (case-insensitive, Unicode-safe)
    const { data: existingByUsername } = await admin
      .from('profiles')
      .select('id, username')
      .ilike('username', username);
    if (
      (existingByUsername || []).some(
        (u) => u.username.trim().toLowerCase() === username.toLowerCase()
      )
    ) {
      return jsonResponse(
        req,
        { error: 'That username is already taken.' },
        409
      );
    }

    // Duplicate email check
    const { data: existingByEmail } = await admin
      .from('profiles')
      .select('id')
      .eq('email', email)
      .maybeSingle();
    if (existingByEmail) {
      return jsonResponse(
        req,
        { error: 'That email address is already registered.' },
        409
      );
    }

    // Create Auth user with hardcoded normal-user role
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: 'user' }
    });

    if (createErr || !created.user) {
      const msg = createErr?.message || 'Unable to create account.';
      const isDup = /already|exists|registered/i.test(msg);
      return jsonResponse(
        req,
        {
          error: isDup
            ? 'That email address is already registered.'
            : msg
        },
        isDup ? 409 : 400
      );
    }

    const uid = created.user.id;
    const { date: firstLoginDate } = getWallClockInTimezone(new Date(), timezone);

    const { error: profileErr } = await admin.from('profiles').insert({
      id: uid,
      username,
      email,
      bio: '',
      role: 'user',
      status: 'active',
      first_login_date: firstLoginDate,
      timezone,
      onboarding_completed: false,
      must_change_password: false
    });

    if (profileErr) {
      await admin.auth.admin.deleteUser(uid);
      const isDup = /unique|duplicate/i.test(profileErr.message);
      return jsonResponse(
        req,
        {
          error: isDup
            ? 'Username or email is already registered.'
            : profileErr.message
        },
        isDup ? 409 : 400
      );
    }

    await admin.from('theme_preferences').insert({ user_id: uid, theme_id: 'white' });
    await admin.from('refresh_preferences').insert({ user_id: uid, current_minutes: 0 });

    return jsonResponse(req, {
      success: true,
      message: 'Account created successfully! You can now sign in with your username and password.'
    });
  } catch (err) {
    return jsonResponse(req, { error: (err as Error).message }, 500);
  }
});
