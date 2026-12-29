import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import {
  checkAndIncrementRateLimit,
  clearRateLimit,
  createAdminClient,
  createAnonClient,
  getClientIp,
  safeServerError
} from '../_shared/supabaseAdmin.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed.' }, 405);
  }

  try {
    const admin = createAdminClient();
    const anon = createAnonClient();
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonResponse(req, { error: 'Invalid request payload.' }, 400);
    }

    const payload = body as Record<string, unknown>;
    const username = String(payload.username || '').trim();
    const password = String(payload.password || '');
    const expectedRole = payload.expectedRole === 'owner' ? 'owner' : 'user';

    if (!username || !password) {
      return jsonResponse(req, { error: 'Username and password are required.' }, 400);
    }

    const clientIp = getClientIp(req);
    const ipUserKey = `login:${expectedRole}:${username.toLowerCase()}:${clientIp}`;
    const userOnlyKey = `login-user:${expectedRole}:${username.toLowerCase()}`;

    const [ipUserRate, userRate] = await Promise.all([
      checkAndIncrementRateLimit(admin, ipUserKey, 10, 15),
      checkAndIncrementRateLimit(admin, userOnlyKey, 25, 15)
    ]);

    if (!ipUserRate.allowed || !userRate.allowed) {
      return jsonResponse(
        req,
        { error: 'Too many login attempts. Please wait 15 minutes and try again.' },
        429
      );
    }

    // Resolve username -> email privately on server without exposing emails
    const { data: candidates } = await admin
      .from('profiles')
      .select('id, username, email, role, status, must_change_password')
      .ilike('username', username);

    const profile = (candidates || []).find(
      (p) => p.username.trim().toLowerCase() === username.toLowerCase()
    );

    if (!profile || profile.role !== expectedRole) {
      return jsonResponse(req, { error: 'Invalid username or password.' }, 401);
    }

    if (profile.status !== 'active') {
      return jsonResponse(
        req,
        { error: 'This account has been disabled. Contact the owner.' },
        403
      );
    }

    const { data: authData, error: authError } = await anon.auth.signInWithPassword({
      email: profile.email,
      password
    });

    if (authError || !authData.session) {
      const msg =
        authError?.message?.toLowerCase().includes('email not confirmed')
          ? 'Please verify your email address before signing in.'
          : 'Invalid username or password.';
      return jsonResponse(req, { error: msg }, 401);
    }

    await Promise.all([
      clearRateLimit(admin, ipUserKey),
      clearRateLimit(admin, userOnlyKey)
    ]);

    return jsonResponse(req, {
      session: authData.session,
      mustChangePassword: Boolean(profile.must_change_password)
    });
  } catch (err) {
    return safeServerError(req, err, 'auth-login');
  }
});
