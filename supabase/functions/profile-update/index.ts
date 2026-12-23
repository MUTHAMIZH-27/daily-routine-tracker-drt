import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { createAdminClient, requireActiveUser } from '../_shared/supabaseAdmin.ts';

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
    const body = await req.json();
    const updates: Record<string, unknown> = {};

    if (body.username !== undefined) {
      const username = String(body.username).trim();
      if (!username || username.length > 64) {
        return jsonResponse(req, { error: 'Username must be 1 to 64 characters.' }, 400);
      }

      const { data: candidates } = await admin
        .from('profiles')
        .select('id, username')
        .ilike('username', username);

      const taken = (candidates || []).some(
        (c) => c.id !== uid && c.username.trim().toLowerCase() === username.toLowerCase()
      );
      if (taken) {
        return jsonResponse(req, { error: 'That username is already taken.' }, 409);
      }
      updates.username = username;
    }

    if (body.bio !== undefined) {
      const bio = String(body.bio);
      if (bio.length > 500) {
        return jsonResponse(req, { error: 'Bio must be 500 characters or fewer.' }, 400);
      }
      updates.bio = bio;
    }

    if (body.avatarPath !== undefined) {
      if (body.avatarPath === null) {
        updates.avatar_path = null;
      } else {
        const avatarPath = String(body.avatarPath);
        if (!avatarPath.startsWith(`${uid}/`)) {
          return jsonResponse(req, { error: 'Invalid avatar storage path.' }, 403);
        }
        updates.avatar_path = avatarPath;
      }
    }

    if (body.onboardingCompleted === true) {
      updates.onboarding_completed = true;
    }

    if (body.clearMustChangePassword === true) {
      updates.must_change_password = false;
    }

    if (Object.keys(updates).length === 0) {
      return jsonResponse(req, { profile: auth.profile });
    }

    const { data: updated, error } = await admin
      .from('profiles')
      .update(updates)
      .eq('id', uid)
      .select('*')
      .single();

    if (error) {
      return jsonResponse(req, { error: error.message }, 400);
    }

    return jsonResponse(req, { profile: updated });
  } catch (err) {
    return jsonResponse(req, { error: (err as Error).message }, 500);
  }
});
