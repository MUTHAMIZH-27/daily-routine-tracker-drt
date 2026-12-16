import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import {
  checkAndIncrementRateLimit,
  createAdminClient,
  createAnonClient,
  hmacSha256Hex,
  requireActiveUser
} from '../_shared/supabaseAdmin.ts';
import { getWallClockInTimezone } from '../_shared/rules.ts';

function generateInvitePassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  return `DRT-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

function maskInviteHint(code: string): string {
  const clean = code.trim();
  if (clean.length <= 4) return '••••';
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

async function hashInviteCode(code: string): Promise<string> {
  const secret =
    Deno.env.get('INVITE_PEPPER') ||
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ||
    'drt-fallback';
  return hmacSha256Hex(secret, code.trim());
}

async function findValidInvitation(admin: ReturnType<typeof createAdminClient>, invitePassword: string) {
  const codeHash = await hashInviteCode(invitePassword);
  const { data: invite } = await admin
    .from('invitations')
    .select('*')
    .eq('code_hash', codeHash)
    .maybeSingle();

  if (!invite) return { valid: false as const, reason: 'Invalid invitation password.' };
  if (invite.revoked) return { valid: false as const, reason: 'This invitation has been revoked.' };
  if (invite.expires_at && new Date(invite.expires_at) <= new Date()) {
    return { valid: false as const, reason: 'This invitation has expired.' };
  }
  if (invite.max_uses !== null && invite.uses_count >= invite.max_uses) {
    return { valid: false as const, reason: 'This invitation has reached its usage limit.' };
  }
  return { valid: true as const, invite };
}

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
    const action = String(body.action || '');
    const clientIp =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const appOrigin = Deno.env.get('APP_ORIGIN') || req.headers.get('origin') || '';

    // Public: validate invitation password
    if (action === 'validate') {
      const rateCheck = await checkAndIncrementRateLimit(
        admin,
        `invite-validate:${clientIp}`,
        20,
        15
      );
      if (!rateCheck.allowed) {
        return jsonResponse(req, { error: 'Too many attempts. Try again later.' }, 429);
      }

      const invitePassword = String(body.invitePassword || '').trim();
      if (!invitePassword) {
        return jsonResponse(req, { valid: false, error: 'Invitation password is required.' }, 400);
      }
      const check = await findValidInvitation(admin, invitePassword);
      if (!check.valid) {
        return jsonResponse(req, { valid: false, error: check.reason }, 400);
      }
      return jsonResponse(req, { valid: true });
    }

    // Public: self-register with valid invitation password
    if (action === 'register') {
      const rateCheck = await checkAndIncrementRateLimit(
        admin,
        `invite-register:${clientIp}`,
        10,
        15
      );
      if (!rateCheck.allowed) {
        return jsonResponse(req, { error: 'Too many registration attempts. Try again later.' }, 429);
      }

      const invitePassword = String(body.invitePassword || '').trim();
      const username = String(body.username || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const timezone = String(body.timezone || 'UTC').trim() || 'UTC';

      const check = await findValidInvitation(admin, invitePassword);
      if (!check.valid) {
        return jsonResponse(req, { error: check.reason }, 403);
      }

      if (!username || username.length > 64) {
        return jsonResponse(req, { error: 'Username must be 1 to 64 characters.' }, 400);
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse(req, { error: 'Valid email address is required.' }, 400);
      }
      if (password.length < 8) {
        return jsonResponse(req, { error: 'Password must be at least 8 characters.' }, 400);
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

      // Atomically reserve one use of the invitation before creating auth user
      let updateQuery = admin
        .from('invitations')
        .update({ uses_count: check.invite.uses_count + 1 })
        .eq('id', check.invite.id)
        .eq('uses_count', check.invite.uses_count)
        .eq('revoked', false);

      const { data: reservedInvite, error: reserveErr } = await updateQuery.select().maybeSingle();
      if (reserveErr || !reservedInvite) {
        return jsonResponse(req, { error: 'Invitation could not be redeemed. Please retry.' }, 409);
      }

      const anon = createAnonClient();
      const emailRedirectTo = appOrigin ? `${appOrigin}/login` : undefined;
      const { data: signUpData, error: signUpErr } = await anon.auth.signUp({
        email,
        password,
        options: { emailRedirectTo }
      });

      if (signUpErr || !signUpData.user) {
        await admin
          .from('invitations')
          .update({ uses_count: check.invite.uses_count })
          .eq('id', check.invite.id);
        return jsonResponse(
          req,
          { error: signUpErr?.message || 'Registration failed.' },
          400
        );
      }

      const uid = signUpData.user.id;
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
        await admin
          .from('invitations')
          .update({ uses_count: check.invite.uses_count })
          .eq('id', check.invite.id);
        return jsonResponse(req, { error: profileErr.message }, 400);
      }

      await admin.from('theme_preferences').insert({ user_id: uid, theme_id: 'white' });
      await admin.from('refresh_preferences').insert({ user_id: uid, current_minutes: 0 });

      return jsonResponse(req, {
        success: true,
        message: 'Account registered! Please verify your email address before signing in.'
      });
    }

    // Owner-only actions: list, create, revoke
    const auth = await requireActiveUser(req, admin);
    if ('error' in auth) {
      return jsonResponse(req, { error: auth.error }, auth.status);
    }
    if (auth.profile.role !== 'owner') {
      return jsonResponse(req, { error: 'Owner permissions required.' }, 403);
    }

    if (action === 'list') {
      const { data, error } = await admin
        .from('invitations')
        .select('id, code_hint, max_uses, uses_count, expires_at, revoked, created_at')
        .order('created_at', { ascending: false });

      if (error) return jsonResponse(req, { error: error.message }, 400);
      return jsonResponse(req, { invitations: data ?? [] });
    }

    if (action === 'create') {
      const invitePassword = generateInvitePassword();
      const codeHash = await hashInviteCode(invitePassword);
      const codeHint = maskInviteHint(invitePassword);

      const maxUsesRaw = body.maxUses;
      const maxUses =
        maxUsesRaw !== null && maxUsesRaw !== undefined && Number(maxUsesRaw) > 0
          ? Math.floor(Number(maxUsesRaw))
          : null;

      const expiresInHoursRaw = body.expiresInHours;
      const expiresAt =
        expiresInHoursRaw !== null &&
        expiresInHoursRaw !== undefined &&
        Number(expiresInHoursRaw) > 0
          ? new Date(Date.now() + Number(expiresInHoursRaw) * 3600 * 1000).toISOString()
          : null;

      const { data, error } = await admin
        .from('invitations')
        .insert({
          created_by: auth.user.id,
          code_hash: codeHash,
          code_hint: codeHint,
          max_uses: maxUses,
          expires_at: expiresAt
        })
        .select('id, code_hint, max_uses, uses_count, expires_at, revoked, created_at')
        .single();

      if (error) return jsonResponse(req, { error: error.message }, 400);

      // Return plaintext invitePassword ONCE so owner can share it
      return jsonResponse(req, {
        invitation: data,
        invitePassword
      });
    }

    if (action === 'revoke') {
      const invitationId = String(body.invitationId || '');
      const { error } = await admin
        .from('invitations')
        .update({ revoked: true })
        .eq('id', invitationId)
        .eq('created_by', auth.user.id);

      if (error) return jsonResponse(req, { error: error.message }, 400);
      return jsonResponse(req, { success: true });
    }

    return jsonResponse(req, { error: 'Unsupported invitation action.' }, 400);
  } catch (err) {
    return jsonResponse(req, { error: (err as Error).message }, 500);
  }
});
