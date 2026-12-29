import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import {
  checkAndIncrementRateLimit,
  constantTimeEqual,
  createAdminClient,
  getClientIp,
  isValidTimezone,
  safeServerError
} from '../_shared/supabaseAdmin.ts';
import { getWallClockInTimezone } from '../_shared/rules.ts';

function isInsecureHttpRequest(req: Request): boolean {
  const forwardedProto = req.headers.get('x-forwarded-proto')?.toLowerCase();
  const host = (req.headers.get('host') || '').toLowerCase();
  const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1');
  if (isLocal) return false;
  if (forwardedProto === 'http') return true;
  return new URL(req.url).protocol === 'http:' && !forwardedProto;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed.' }, 405);
  }

  try {
    if (isInsecureHttpRequest(req)) {
      return jsonResponse(req, { error: 'HTTPS is required for owner setup.' }, 400);
    }

    const admin = createAdminClient();
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonResponse(req, { error: 'Invalid request payload.' }, 400);
    }

    const action = String((body as Record<string, unknown>).action || 'setup');

    if (action === 'status') {
      const { data: existingOwner, error: statusErr } = await admin
        .from('profiles')
        .select('id')
        .eq('role', 'owner')
        .maybeSingle();
      if (statusErr) {
        return safeServerError(req, statusErr, 'owner-setup:status');
      }
      return jsonResponse(req, { ownerExists: Boolean(existingOwner) });
    }

    if (action !== 'setup') {
      return jsonResponse(req, { error: 'Unsupported action.' }, 400);
    }

    const clientIp = getClientIp(req);
    const [ipRate, globalRate] = await Promise.all([
      checkAndIncrementRateLimit(admin, `owner-setup:ip:${clientIp}`, 5, 15),
      checkAndIncrementRateLimit(admin, 'owner-setup:global', 15, 15)
    ]);

    if (!ipRate.allowed || !globalRate.allowed) {
      return jsonResponse(
        req,
        { error: 'Too many owner setup attempts. Please wait 15 minutes and try again.' },
        429
      );
    }

    const expectedSecret = Deno.env.get('OWNER_BOOTSTRAP_SECRET');
    if (!expectedSecret) {
      return jsonResponse(
        req,
        { error: 'Owner initialization is not configured on the server.' },
        503
      );
    }

    const { data: existingOwner } = await admin
      .from('profiles')
      .select('id')
      .eq('role', 'owner')
      .maybeSingle();

    if (existingOwner) {
      return jsonResponse(req, { error: 'Owner account is already initialized.' }, 409);
    }

    const payload = body as Record<string, unknown>;
    const bootstrapSecret = String(payload.bootstrapSecret || '');
    const secretMatches =
      bootstrapSecret.length > 0 && (await constantTimeEqual(bootstrapSecret, expectedSecret));
    if (!secretMatches) {
      return jsonResponse(req, { error: 'Invalid bootstrap secret.' }, 403);
    }

    const username = String(payload.username || '').trim();
    const email = String(payload.email || '').trim().toLowerCase();
    const password = String(payload.password || '');
    const timezone = String(payload.timezone || 'UTC').trim() || 'UTC';

    if (!username || username.length > 64) {
      return jsonResponse(req, { error: 'Username must be 1 to 64 characters.' }, 400);
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse(req, { error: 'Valid email address is required.' }, 400);
    }
    if (password.length < 8 || password.length > 128) {
      return jsonResponse(req, { error: 'Password must be 8 to 128 characters.' }, 400);
    }
    if (!isValidTimezone(timezone)) {
      return jsonResponse(req, { error: 'Invalid timezone identifier.' }, 400);
    }

    const { date: firstLoginDate } = getWallClockInTimezone(new Date(), timezone);

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: 'owner' }
    });

    if (createErr || !created.user) {
      const isDup = /already|exists|registered/i.test(createErr?.message || '');
      return jsonResponse(
        req,
        { error: isDup ? 'That email address is already registered.' : 'Unable to create owner account.' },
        isDup ? 409 : 400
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
      const isOwnerConflict =
        profileErr.code === '23505' && /owner/i.test(profileErr.message);
      if (isOwnerConflict) {
        return jsonResponse(req, { error: 'Owner account is already initialized.' }, 409);
      }
      if (profileErr.code === '23505') {
        return jsonResponse(req, { error: 'Username or email is already in use.' }, 409);
      }
      console.error('[owner-setup] profile insert failed:', profileErr.message);
      return jsonResponse(req, { error: 'Unable to initialize owner profile.' }, 400);
    }

    const [themeRes, refreshRes] = await Promise.all([
      admin.from('theme_preferences').insert({ user_id: uid, theme_id: 'white' }),
      admin.from('refresh_preferences').insert({ user_id: uid, current_minutes: 0 })
    ]);
    if (themeRes.error || refreshRes.error) {
      console.error('[owner-setup] defaults insert warning:', themeRes.error?.message, refreshRes.error?.message);
    }

    return jsonResponse(req, {
      success: true,
      message: 'Owner initialized. Sign in on Owner Login and change your initial password.'
    });
  } catch (err) {
    return safeServerError(req, err, 'owner-setup');
  }
});
