import { createClient, type SupabaseClient, type User } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { jsonResponse } from './cors.ts';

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
    throw new Error('Missing server database configuration');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

export function createAnonClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!url || !anonKey) {
    throw new Error('Missing server auth configuration');
  }
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

export function getClientIp(req: Request): string {
  const cfIp = req.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || 'unknown';
}

export function isValidTimezone(tz: string): boolean {
  if (!tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const keyBytes = crypto.getRandomValues(new Uint8Array(32));
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const [sigA, sigB] = await Promise.all([
    crypto.subtle.sign('HMAC', key, enc.encode(a)),
    crypto.subtle.sign('HMAC', key, enc.encode(b))
  ]);
  const bytesA = new Uint8Array(sigA);
  const bytesB = new Uint8Array(sigB);
  if (bytesA.length !== bytesB.length) return false;
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

export function safeServerError(req: Request, err: unknown, context: string): Response {
  console.error(`[${context}] internal error:`, err instanceof Error ? err.message : String(err));
  return jsonResponse(req, { error: 'An internal server error occurred. Please try again.' }, 500);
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
  const { data, error } = await admin.rpc('increment_rate_limit', {
    p_key: key,
    p_max_attempts: maxAttempts,
    p_window_minutes: windowMinutes
  });

  if (error) {
    console.error('[rate-limit] RPC error:', error.message);
    return { allowed: false };
  }

  return { allowed: Boolean(data) };
}

export async function clearRateLimit(admin: SupabaseClient, key: string): Promise<void> {
  const { error } = await admin.from('auth_rate_limits').delete().eq('key', key);
  if (error) {
    console.error('[rate-limit] clear error:', error.message);
  }
}
