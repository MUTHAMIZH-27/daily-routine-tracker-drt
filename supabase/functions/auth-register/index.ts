import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import {
  checkAndIncrementRateLimit,
  createAdminClient,
  getClientIp,
  isValidTimezone,
  safeServerError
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
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonResponse(req, { error: 'Invalid request payload.' }, 400);
    }

    const clientIp = getClientIp(req);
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
    const payload = body as Record<string, unknown>;
    const username = String(payload.username || '').trim();
    const email = String(payload.email || '').trim().toLowerCase();
    const password = String(payload.password || '');
    const timezone = String(payload.timezone || 'UTC').trim() || 'UTC';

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
    if (password.length < 8 || password.length > 128) {
      return jsonResponse(
        req,
        { error: 'Password must be 8 to 128 characters.' },
        400
      );
    }
    if (!isValidTimezone(timezone)) {
      return jsonResponse(
        req,
        { error: 'Invalid timezone identifier.' },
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

    // Create Auth user with hardcoded normal-user role.
    // Note: email_confirm: true is retained until custom SMTP is configured on Supabase.
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: 'user' }
    });

    if (createErr || !created.user) {
      const msg = createErr?.message || '';
      const isDup = /already|exists|registered/i.test(msg);
      if (!isDup) {
        console.error('[auth-register] createUser failed:', msg);
      }
      return jsonResponse(
        req,
        {
          error: isDup
            ? 'That email address is already registered.'
            : 'Unable to create account. Please try again.'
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
      const isDup = profileErr.code === '23505' || /unique|duplicate/i.test(profileErr.message);
      if (!isDup) {
        console.error('[auth-register] profile insert failed:', profileErr.message);
      }
      return jsonResponse(
        req,
        {
          error: isDup
            ? 'Username or email is already registered.'
            : 'Unable to create account profile.'
        },
        isDup ? 409 : 400
      );
    }

    const [themeRes, refreshRes] = await Promise.all([
      admin.from('theme_preferences').insert({ user_id: uid, theme_id: 'white' }),
      admin.from('refresh_preferences').insert({ user_id: uid, current_minutes: 0 })
    ]);
    if (themeRes.error || refreshRes.error) {
      console.error('[auth-register] defaults insert warning:', themeRes.error?.message, refreshRes.error?.message);
    }

    return jsonResponse(req, {
      success: true,
      message: 'Account created successfully! You can now sign in with your username and password.'
    });
  } catch (err) {
    return safeServerError(req, err, 'auth-register');
  }
});
