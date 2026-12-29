import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const supabaseKey =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() || '';

export const isSupabaseConfigured =
  supabaseUrl.length > 0 &&
  supabaseKey.length > 0 &&
  !supabaseUrl.includes('YOUR_PROJECT_REF') &&
  !supabaseKey.includes('YOUR_SUPABASE_PUBLISHABLE');

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    })
  : null;

export class EdgeFunctionError extends Error {
  status: number;
  requiresConfirmation?: boolean;

  constructor(message: string, status: number, requiresConfirmation?: boolean) {
    super(message);
    this.status = status;
    this.requiresConfirmation = requiresConfirmation;
  }
}

export async function callEdgeFunction<T>(
  functionName: string,
  payload: Record<string, unknown>,
  accessToken?: string
): Promise<T> {
  if (!isSupabaseConfigured) {
    throw new EdgeFunctionError(
      'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in your environment.',
      503
    );
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: supabaseKey
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  let response: Response;
  try {
    response = await fetch(`${supabaseUrl}/functions/v1/${functionName}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });
  } catch {
    throw new EdgeFunctionError(
      'Unable to reach the authentication server. Please check your internet connection and try again.',
      0
    );
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new EdgeFunctionError(
      (data as { error?: string }).error || `Request failed (${response.status}).`,
      response.status,
      Boolean((data as { requiresConfirmation?: boolean }).requiresConfirmation)
    );
  }

  return data as T;
}
