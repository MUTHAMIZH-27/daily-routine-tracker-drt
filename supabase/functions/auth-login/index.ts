import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import {
  checkAndIncrementRateLimit,
  clearRateLimit,
  createAdminClient,
  createAnonClient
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
    const body = await req.json();

    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const expectedRole = body.expectedRole === 'owner' ? 'owner' : 'user';

    if (!username || !password) {
      return jsonResponse(req, { error: 'Username and password are required.' }, 400);
    }

    const clientIp =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const rateKey = `login:${expectedRole}:${username.toLowerCase()}:${clientIp}`;
    const rateCheck = await checkAndIncrementRateLimit(admin, rateKey, 10, 15);
    if (!rateCheck.allowed) {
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

    await clearRateLimit(admin, rateKey);

    return jsonResponse(req, {
      session: authData.session,
      mustChangePassword: Boolean(profile.must_change_password)
    });
  } catch (err) {
    return jsonResponse(req, { error: (err as Error).message }, 500);
  }
});
