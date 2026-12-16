import { createClient, type SupabaseClient, type User } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

export interface ActiveProfile {
  id: string;
  username: string;
  email: string;
  bio: string;
  avatar_path: string | null;
  role: 'owner' | 'user';
  status: 'active' | 'disabled';
  first_login_date: string;
  timezone: string;
  onboarding_completed: boolean;
  must_change_password: boolean;
  created_at: string;
}

export function createAdminClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

export function createAnonClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!url || !anonKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_ANON_KEY');
  }
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

export async function requireActiveUser(
  req: Request,
  admin: SupabaseClient
): Promise<{ user: User; profile: ActiveProfile } | { error: string; status: number }> {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return { error: 'Missing authentication token.', status: 401 };
  }

  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData?.user) {
    return { error: 'Invalid or expired session.', status: 401 };
  }

  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('*')
    .eq('id', userData.user.id)
    .single();

  if (profileError || !profile) {
    return { error: 'Account profile not found.', status: 403 };
  }

  if (profile.status !== 'active') {
    return { error: 'This account has been disabled.', status: 403 };
  }

  return { user: userData.user, profile: profile as ActiveProfile };
}

export async function hmacSha256Hex(secret: string, input: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(input));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function checkAndIncrementRateLimit(
  admin: SupabaseClient,
  key: string,
  maxAttempts = 10,
  windowMinutes = 15
): Promise<{ allowed: boolean }> {
  const now = new Date();
  const { data: existing } = await admin
    .from('auth_rate_limits')
    .select('*')
    .eq('key', key)
    .maybeSingle();

  if (existing?.locked_until && new Date(existing.locked_until) > now) {
    return { allowed: false };
  }

  const windowStart = existing?.window_started_at ? new Date(existing.window_started_at) : now;
  const elapsedMs = now.getTime() - windowStart.getTime();
  const inSameWindow = elapsedMs < windowMinutes * 60 * 1000;

  const nextAttempts = inSameWindow ? (existing?.attempts ?? 0) + 1 : 1;
  const nextWindowStart = inSameWindow ? windowStart.toISOString() : now.toISOString();
  const lockedUntil =
    nextAttempts >= maxAttempts
      ? new Date(now.getTime() + windowMinutes * 60 * 1000).toISOString()
      : null;

  await admin.from('auth_rate_limits').upsert({
    key,
    attempts: nextAttempts,
    window_started_at: nextWindowStart,
    locked_until: lockedUntil
  });

  return { allowed: nextAttempts <= maxAttempts };
}

export async function clearRateLimit(admin: SupabaseClient, key: string): Promise<void> {
  await admin.from('auth_rate_limits').delete().eq('key', key);
}
