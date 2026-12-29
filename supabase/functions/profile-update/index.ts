import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import {
  createAdminClient,
  requireActiveUser,
  safeServerError
} from '../_shared/supabaseAdmin.ts';

function isValidAvatarPathForUser(avatarPath: string, uid: string): boolean {
  if (avatarPath.includes('..') || avatarPath.includes('\\')) return false;
  const escapedUid = uid.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escapedUid}/[a-zA-Z0-9._-]+$`).test(avatarPath);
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
    const auth = await requireActiveUser(req, admin);
    if ('error' in auth) {
      return jsonResponse(req, { error: auth.error }, auth.status);
    }

    const uid = auth.user.id;
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonResponse(req, { error: 'Invalid request payload.' }, 400);
    }

    const payload = body as Record<string, unknown>;
    const updates: Record<string, unknown> = {};

    if (payload.username !== undefined) {
      const username = String(payload.username).trim();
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

    if (payload.bio !== undefined) {
      const bio = String(payload.bio);
      if (bio.length > 500) {
        return jsonResponse(req, { error: 'Bio must be 500 characters or fewer.' }, 400);
      }
      updates.bio = bio;
    }

    if (payload.avatarPath !== undefined) {
      if (payload.avatarPath === null) {
        updates.avatar_path = null;
      } else {
        const avatarPath = String(payload.avatarPath);
        if (!isValidAvatarPathForUser(avatarPath, uid)) {
          return jsonResponse(req, { error: 'Invalid avatar storage path.' }, 403);
        }
        updates.avatar_path = avatarPath;
      }
    }

    if (payload.onboardingCompleted === true) {
      updates.onboarding_completed = true;
    }

    if (payload.clearMustChangePassword === true) {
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
      console.error('[profile-update]', error.message);
      return jsonResponse(req, { error: 'Unable to update profile.' }, 400);
    }

    return jsonResponse(req, { profile: updated });
  } catch (err) {
    return safeServerError(req, err, 'profile-update');
  }
});
