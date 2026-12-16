import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import {
  createAdminClient,
  createAnonClient,
  requireActiveUser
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
    const auth = await requireActiveUser(req, admin);
    if ('error' in auth) {
      return jsonResponse(req, { error: auth.error }, auth.status);
    }

    if (auth.profile.role !== 'owner') {
      return jsonResponse(req, { error: 'Owner permissions required.' }, 403);
    }

    const body = await req.json();
    const action = String(body.action || '');
    const appOrigin = Deno.env.get('APP_ORIGIN') || req.headers.get('origin') || '';

    // 1. List accounts: strictly return ONLY username, email, status, role, created_at
    if (action === 'list') {
      const { data, error } = await admin
        .from('profiles')
        .select('id, username, email, role, status, created_at')
        .order('created_at', { ascending: false });

      if (error) return jsonResponse(req, { error: error.message }, 400);
      return jsonResponse(req, { users: data ?? [] });
    }

    // 2. Create user account: sends one-time setup email directly to user (owner never sees link/password)
    if (action === 'create') {
      const username = String(body.username || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const timezone = String(body.timezone || auth.profile.timezone || 'UTC');

      if (!username || username.length > 64) {
        return jsonResponse(req, { error: 'Username must be 1 to 64 characters.' }, 400);
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse(req, { error: 'Valid email address is required.' }, 400);
      }

      const { data: existingByUsername } = await admin
        .from('profiles')
        .select('id, username')
        .ilike('username', username);
      if (
        (existingByUsername || []).some(
          (u) => u.username.trim().toLowerCase() === username.toLowerCase()
        )
      ) {
        return jsonResponse(req, { error: 'That username is already taken.' }, 409);
      }

      const { data: existingByEmail } = await admin
        .from('profiles')
        .select('id')
        .eq('email', email)
        .maybeSingle();
      if (existingByEmail) {
        return jsonResponse(req, { error: 'That email address is already registered.' }, 409);
      }

      const redirectTo = appOrigin ? `${appOrigin}/set-password` : undefined;
      const { data: invited, error: inviteErr } = await admin.auth.admin.inviteUserByEmail(
        email,
        { redirectTo }
      );

      if (inviteErr || !invited.user) {
        return jsonResponse(
          req,
          { error: inviteErr?.message || 'Failed to invite user.' },
          400
        );
      }

      const uid = invited.user.id;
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
        message: 'Account created. A one-time password setup link was emailed to the user.'
      });
    }

    // 3. Enable or disable user account
    if (action === 'set_status') {
      const targetUserId = String(body.targetUserId || '');
      const status = body.status === 'disabled' ? 'disabled' : 'active';

      if (!targetUserId || targetUserId === auth.user.id) {
        return jsonResponse(req, { error: 'Cannot change status of this account.' }, 400);
      }

      const { data: targetProfile } = await admin
        .from('profiles')
        .select('id, role')
        .eq('id', targetUserId)
        .maybeSingle();

      if (!targetProfile || targetProfile.role === 'owner') {
        return jsonResponse(req, { error: 'Target account not found.' }, 404);
      }

      const { error: updateErr } = await admin
        .from('profiles')
        .update({ status })
        .eq('id', targetUserId);

      if (updateErr) return jsonResponse(req, { error: updateErr.message }, 400);

      // Ban/unban in Supabase Auth so sign-in and reset links are blocked immediately
      await admin.auth.admin.updateUserById(targetUserId, {
        ban_duration: status === 'disabled' ? '876000h' : 'none'
      });

      return jsonResponse(req, { success: true, status });
    }

    // 4. Trigger password reset email (never returns link to owner; blocked for disabled accounts)
    if (action === 'send_reset') {
      const targetUserId = String(body.targetUserId || '');
      const { data: targetProfile } = await admin
        .from('profiles')
        .select('id, email, status')
        .eq('id', targetUserId)
        .maybeSingle();

      if (!targetProfile) {
        return jsonResponse(req, { error: 'User not found.' }, 404);
      }
      if (targetProfile.status !== 'active') {
        return jsonResponse(
          req,
          { error: 'Disabled accounts cannot use password reset links.' },
          403
        );
      }

      const anon = createAnonClient();
      const redirectTo = appOrigin ? `${appOrigin}/set-password` : undefined;
      const { error: resetErr } = await anon.auth.resetPasswordForEmail(
        targetProfile.email,
        { redirectTo }
      );

      if (resetErr) return jsonResponse(req, { error: resetErr.message }, 400);

      return jsonResponse(req, {
        success: true,
        message: 'A single-use password reset link has been emailed to the user.'
      });
    }

    return jsonResponse(req, { error: 'Unsupported admin action.' }, 400);
  } catch (err) {
    return jsonResponse(req, { error: (err as Error).message }, 500);
  }
});
