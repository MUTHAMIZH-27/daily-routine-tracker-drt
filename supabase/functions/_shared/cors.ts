const DEFAULT_PRODUCTION_ORIGIN = 'https://daily-routine-tracker-drt.vercel.app';

const STATIC_ALLOWED_ORIGINS = new Set([
  DEFAULT_PRODUCTION_ORIGIN,
  'http://localhost:5173',
  'http://localhost:4173',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173'
]);

export function normalizeOrigin(origin: string | null | undefined): string {
  return (origin || '').trim().replace(/\/+$/, '');
}

export function isAllowedOrigin(origin: string | null | undefined): boolean {
  const configuredOrigin = normalizeOrigin(Deno.env.get('APP_ORIGIN'));
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;
  return (
    (configuredOrigin.length > 0 && normalized === configuredOrigin) ||
    STATIC_ALLOWED_ORIGINS.has(normalized)
  );
}

/**
 * Returns a strictly trusted application origin for email redirect links.
 * Never trusts an unvalidated Origin header.
 */
export function getTrustedAppOrigin(req: Request): string {
  const configuredOrigin = normalizeOrigin(Deno.env.get('APP_ORIGIN'));
  if (configuredOrigin) return configuredOrigin;
  const reqOrigin = normalizeOrigin(req.headers.get('origin'));
  if (isAllowedOrigin(reqOrigin)) return reqOrigin;
  return DEFAULT_PRODUCTION_ORIGIN;
}

export function getCorsHeaders(req: Request): Record<string, string> {
  const configuredOrigin = normalizeOrigin(Deno.env.get('APP_ORIGIN'));
  const requestOrigin = normalizeOrigin(req.headers.get('origin'));
  const allowOrigin = isAllowedOrigin(requestOrigin)
    ? requestOrigin
    : requestOrigin.length === 0
      ? configuredOrigin || DEFAULT_PRODUCTION_ORIGIN
      : 'null';

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    Vary: 'Origin'
  };
}

export function jsonResponse(
  req: Request,
  body: unknown,
  status = 200
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...getCorsHeaders(req),
      'Content-Type': 'application/json; charset=utf-8'
    }
  });
}
