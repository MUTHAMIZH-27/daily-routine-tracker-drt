export function getCorsHeaders(req: Request): Record<string, string> {
  const configuredOrigin = Deno.env.get('APP_ORIGIN');
  const requestOrigin = req.headers.get('origin') || '*';
  const allowOrigin = configuredOrigin ? configuredOrigin : requestOrigin;

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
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
