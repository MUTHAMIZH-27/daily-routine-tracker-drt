import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  getCorsHeaders,
  getTrustedAppOrigin,
  isAllowedOrigin,
  jsonResponse,
  normalizeOrigin
} from '../../supabase/functions/_shared/cors';

declare global {
  // Minimal ambient stub for typechecking Deno Edge Function helpers imported in Vitest.
  var Deno: { env: { get: (key: string) => string | undefined } };
}

type DenoLike = {
  env: {
    get: (key: string) => string | undefined;
  };
};

const originalDeno = (globalThis as { Deno?: DenoLike }).Deno;

function setMockDenoEnv(vars: Record<string, string | undefined>) {
  (globalThis as { Deno: DenoLike }).Deno = {
    env: {
      get: (key: string) => vars[key]
    }
  };
}

describe('Edge Function CORS & Security Header Helpers', () => {
  beforeEach(() => {
    setMockDenoEnv({});
  });

  afterEach(() => {
    if (originalDeno === undefined) {
      delete (globalThis as { Deno?: DenoLike }).Deno;
    } else {
      (globalThis as { Deno: DenoLike }).Deno = originalDeno;
    }
  });

  it('normalizes origins by trimming whitespace and trailing slashes', () => {
    expect(normalizeOrigin('  https://daily-routine-tracker-drt.vercel.app///  ')).toBe(
      'https://daily-routine-tracker-drt.vercel.app'
    );
    expect(normalizeOrigin(null)).toBe('');
    expect(normalizeOrigin(undefined)).toBe('');
  });

  it('allows production, localhost dev/preview, and configured APP_ORIGIN while blocking untrusted origins', () => {
    expect(isAllowedOrigin('https://daily-routine-tracker-drt.vercel.app')).toBe(true);
    expect(isAllowedOrigin('https://daily-routine-tracker-drt.vercel.app/')).toBe(true);
    expect(isAllowedOrigin('http://localhost:5173')).toBe(true);
    expect(isAllowedOrigin('http://localhost:4173')).toBe(true);
    expect(isAllowedOrigin('http://127.0.0.1:5173')).toBe(true);
    expect(isAllowedOrigin('http://127.0.0.1:4173')).toBe(true);

    // Must never allow arbitrary origins, subdomains, spoofing suffixes, or preview regexes
    expect(isAllowedOrigin('')).toBe(false);
    expect(isAllowedOrigin(null)).toBe(false);
    expect(isAllowedOrigin('https://evil.example')).toBe(false);
    expect(isAllowedOrigin('https://daily-routine-tracker-drt.vercel.app.evil.example')).toBe(
      false
    );
    expect(isAllowedOrigin('https://random-preview.vercel.app')).toBe(false);
    expect(isAllowedOrigin('*')).toBe(false);

    // Configured APP_ORIGIN is accepted
    setMockDenoEnv({ APP_ORIGIN: 'https://custom.drt.example/' });
    expect(isAllowedOrigin('https://custom.drt.example')).toBe(true);
    expect(isAllowedOrigin('https://other.drt.example')).toBe(false);
  });

  it('returns only trusted origins for redirect links via getTrustedAppOrigin', () => {
    const evilReq = new Request('https://example.com', {
      headers: { origin: 'https://phishing.example' }
    });
    expect(getTrustedAppOrigin(evilReq)).toBe('https://daily-routine-tracker-drt.vercel.app');

    const localReq = new Request('https://example.com', {
      headers: { origin: 'http://localhost:5173' }
    });
    expect(getTrustedAppOrigin(localReq)).toBe('http://localhost:5173');

    setMockDenoEnv({ APP_ORIGIN: 'https://app.drt.example/' });
    expect(getTrustedAppOrigin(localReq)).toBe('https://app.drt.example');
  });

  it('sets strict CORS and security headers without wildcards', () => {
    const allowedReq = new Request('https://example.com', {
      headers: { origin: 'https://daily-routine-tracker-drt.vercel.app' }
    });
    const allowedHeaders = getCorsHeaders(allowedReq);
    expect(allowedHeaders['Access-Control-Allow-Origin']).toBe(
      'https://daily-routine-tracker-drt.vercel.app'
    );
    expect(allowedHeaders['X-Content-Type-Options']).toBe('nosniff');
    expect(allowedHeaders['Cache-Control']).toBe('no-store');
    expect(allowedHeaders['Vary']).toBe('Origin');

    const blockedReq = new Request('https://example.com', {
      headers: { origin: 'https://evil.example' }
    });
    const blockedHeaders = getCorsHeaders(blockedReq);
    expect(blockedHeaders['Access-Control-Allow-Origin']).toBe('null');

    const serverReq = new Request('https://example.com');
    const serverHeaders = getCorsHeaders(serverReq);
    expect(serverHeaders['Access-Control-Allow-Origin']).toBe(
      'https://daily-routine-tracker-drt.vercel.app'
    );
  });

  it('constructs JSON responses with status, UTF-8 content type, and security headers', async () => {
    const req = new Request('https://example.com', {
      headers: { origin: 'https://daily-routine-tracker-drt.vercel.app' }
    });
    const res = jsonResponse(req, { ok: true }, 201);
    expect(res.status).toBe(201);
    expect(res.headers.get('Content-Type')).toBe('application/json; charset=utf-8');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(
      'https://daily-routine-tracker-drt.vercel.app'
    );
    expect(await res.json()).toEqual({ ok: true });
  });
});
