const STATIC_ALLOWED_ORIGINS = new Set([
  'https://daily-routine-tracker-drt.vercel.app',
  'http://localhost:5173',
  'http://localhost:4173',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173'
]);

const VERCEL_PREVIEW_ORIGIN_RE =
  /^https:\/\/daily-routine-tracker-[a-z0-9-]+-gms-f789\.vercel\.app$/;

function normalizeOrigin(origin: string | null | undefined): string {
  return (origin || '').trim().replace(/\/+$/, '');
}

export function getCorsHeaders(req: Request): Record<string, string> {
  const configuredOrigin = normalizeOrigin(Deno.env.get('APP_ORIGIN'));
  const requestOrigin = normalizeOrigin(req.headers.get('origin'));

  const isAllowed =
    requestOrigin.length > 0 &&
    (requestOrigin === configuredOrigin ||
      STATIC_ALLOWED_ORIGINS.has(requestOrigin) ||
      VERCEL_PREVIEW_ORIGIN_RE.test(requestOrigin));

  const allowOrigin = isAllowed
    ? requestOrigin
    : requestOrigin.length === 0
      ? configuredOrigin || 'https://daily-routine-tracker-drt.vercel.app'
      : 'null';

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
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
