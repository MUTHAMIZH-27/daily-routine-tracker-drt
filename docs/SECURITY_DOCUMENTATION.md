# Daily Routine Tracker (DRT) — Security Documentation

**Developer:** GMS  
**Copyright:** © 2026 GMS — Proprietary / All Rights Reserved  
**Last Hardening Audit:** December 2026 (`supabase/migrations/20261229000001_security_hardening.sql`)

---

## 1. Security Architecture & Boundaries

```mermaid
flowchart LR
    Browser["Browser (VITE_SUPABASE_URL + Publishable Key)"]
    Vercel["Vercel Headers (HSTS, CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy)"]
    EF["Supabase Edge Functions (CORS Allowlist + Rate Limits + JWT Verification)"]
    DB["PostgreSQL 17 (RLS on 11 tables + Minimal Grants + No Owner Override)"]
    Secrets["Server-Only Secrets (SERVICE_ROLE, OWNER_BOOTSTRAP_SECRET)"]

    Browser --> Vercel
    Browser --> EF
    Browser -->|"RLS-scoped SELECT & tasks/prefs"| DB
    EF --> Secrets
    EF -->|"Service Role"| DB
```

---

## 2. Authentication & Authorization Matrix

| Edge Function | Access Level | Gateway `verify_jwt` | Internal Auth Mechanism | Rate Limiting |
| --- | --- | --- | --- | --- |
| `auth-register` | Public | `false` | Input validation; ignores frontend `role`; hardcodes `role = 'user'` | `register:<ip>` (10 / 15 min) |
| `auth-login` | Public | `false` | Server-side username→email lookup; `expectedRole` check; active check | `login:<role>:<user>:<ip>` (10 / 15 min) + `login-user:<role>:<user>` (25 / 15 min) |
| `owner-setup` | Public (`status`) / Secret (`setup`) | `false` | HTTPS enforcement; constant-time HMAC secret comparison; `profiles_single_owner_idx` | `owner-setup:ip:<ip>` (5 / 15 min) + `owner-setup:global` (15 / 15 min) |
| `admin-users` | Owner only | `false` | `requireActiveUser()` + `profile.role === 'owner'` | Trusted Auth JWT required |
| `save-progress` | Authenticated active user | `false` | `requireActiveUser()` + `task.user_id === uid` | Trusted Auth JWT required |
| `sync-history` | Authenticated active user | `false` | `requireActiveUser()` + scoped strictly to `uid` | Trusted Auth JWT required |
| `profile-update` | Authenticated active user | `false` | `requireActiveUser()` + strict avatar path regex (no `..` / `\`) | Trusted Auth JWT required |
| `delete-user-data` | Authenticated active user | `false` | `requireActiveUser()` + `confirm: true` + scoped strictly to `uid` | Trusted Auth JWT required |

> **Why `verify_jwt: false`?** Public endpoints (`auth-login`, `auth-register`, `owner-setup`) have no user JWT, and modern Supabase publishable keys work reliably when JWT verification is executed inside the Edge Function via `admin.auth.getUser(token)` rather than legacy gateway checks.

---

## 3. Database Privacy & Hardening

- **RLS Enabled:** All 11 tables in `public` have `rowsecurity = true`.
- **Zero Owner Override:** No RLS policy grants `owner` access to another user's `tasks`, `subtasks`, `daily_progress`, `task_progress`, `task_snapshots`, `daily_performance`, `theme_preferences`, or `refresh_preferences`.
- **Minimal Role Grants (Hardened Dec 2026):**
  - `anon` has **zero** privileges on all 11 `public` tables.
  - `authenticated` has **zero** `TRUNCATE`, `TRIGGER`, or `REFERENCES` privileges (`TRUNCATE` bypasses RLS).
  - `authenticated` cannot `DELETE` from `public.tasks` (soft delete preserves history; child FKs use `ON DELETE RESTRICT`).
  - `public.rls_auto_enable()`, `public.set_updated_at()`, and `public.increment_rate_limit()` are revoked from `public`, `anon`, and `authenticated`.
- **Storage Privacy:** `avatars` bucket is private (`public: false`), capped at `5 MB`, restricted to JPEG/PNG/WebP/GIF, and path-scoped to `<auth.uid()>/...`.
- **Atomic Rate Limiting:** `public.increment_rate_limit()` runs inside PostgreSQL with `INSERT ... ON CONFLICT DO UPDATE`, eliminating race conditions and failing closed on error.

---

## 4. CORS, Headers & Redirect Safety

- **Edge Function CORS (`supabase/functions/_shared/cors.ts`):**
  - Strict allowlist: `APP_ORIGIN`, `https://daily-routine-tracker-drt.vercel.app`, and `localhost`/`127.0.0.1` ports `5173`/`4173`.
  - No wildcard (`*`) origin and no preview-domain regex.
  - Disallowed origins receive `Access-Control-Allow-Origin: null`.
  - Responses include `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, and `Vary: Origin`.
- **Email Redirect Protection:** `admin-users` calls `getTrustedAppOrigin(req)` so untrusted `Origin` headers cannot poison password reset or setup email links.
- **Vercel HTTP Headers (`vercel.json`):** `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`, and a strict `Content-Security-Policy` (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.supabase.co; connect-src 'self' https://*.supabase.co wss://*.supabase.co; font-src 'self' data:; media-src 'self' blob:; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests`).

---

## 5. Application & Export Security

- **XSS / Code Injection:** Static scan confirms zero usage of `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `eval`, `new Function`, or `window.open`.
- **CSV Formula Injection (`CWE-1236`):** `escapeCsvCell()` in `src/lib/rules/export.ts` neutralizes non-numeric strings starting with `=`, `+`, `-`, `@`, `\t`, or `\r`.
- **Avatar Path Traversal:** `profile-update` rejects `..`, `\`, and paths outside `^<uid>/[a-zA-Z0-9._-]+$`.
- **Error Sanitization:** Edge Functions log full exceptions server-side and return generic error messages on HTTP `500` (and avoid echoing raw env var names such as `OWNER_BOOTSTRAP_SECRET`).
- **Session Storage Tradeoff:** Supabase JS client persists auth tokens in browser `localStorage` (`persistSession: true`). Combined with XSS hygiene and `sourcemap: false`, this follows standard Supabase SPA practice.

---

## 6. Secret Management & Public Repository Hygiene

- **Git History Audit:** Full regex scan across `git log -p --all` found **zero** real secrets (only safe placeholders in `.env.example`).
- **`.gitignore` Protections:** Excludes `.env`, `.env.*` (with `!.env.example`), `supabase/.env`, `supabase/.temp/`, `*.pem`, `*.key`, `*.backup`, and `*.patch`.
- **Frontend Bundle Safety:** `tests/security/rlsAndPrivacy.test.ts` asserts `src/` never references `SUPABASE_SERVICE_ROLE_KEY`, `service_role`, or `OWNER_BOOTSTRAP_SECRET`.
- **GitHub Security Status (Public Repo):**
  - `default_workflow_permissions` is `"read"`.
  - `.github/workflows/ci.yml` and `.github/workflows/codeql.yml` pin third-party Actions to exact Node 24–native commit SHAs (`actions/checkout` `v7.0.1`, `actions/setup-node` `v7.2.0`, `github/codeql-action` `v4.39.7`).
  - **Enabled (verified Dec 29, 2026):** Secret Scanning, Secret Scanning Push Protection, Dependabot Security Updates, and `master` Branch Protection (requires PR + `Typecheck, Test, Build & Audit` check, `strict: true`, `enforce_admins: true`, `allow_force_pushes: false`, `allow_deletions: false`).
  - **Static Analysis:** `.github/workflows/codeql.yml` runs free CodeQL `javascript-typescript` (`build-mode: none`) analysis on PRs, pushes to `master`, and weekly schedules with least-privilege permissions (`contents: read`, `security-events: write`, `actions: read`).
  - **CodeQL Alert Triage (Dec 30, 2026):** Alert #1 (`js/xss-through-dom`, `src/components/ui/AvatarPicker.tsx:137 → 166`) was reviewed and **dismissed as a false positive** (not globally suppressed): input is strictly limited to `image/jpeg`, `image/png`, `image/webp`, and `image/gif` (SVG rejected, `5 MB` cap) on both client and Storage bucket, converted via `URL.createObjectURL`, revoked on cleanup, and rendered strictly in `<img src>` under CSP `img-src 'self' data: blob: https://*.supabase.co`.
  - **Note:** Supabase Auth Leaked Password Protection (HaveIBeenPwned check, surfaced as `auth_leaked_password_protection` `WARN` by Supabase Security Advisor) remains disabled until enabled in the Supabase Dashboard (where supported by the account plan).

---

## 7. Known Limitations & Backup Caveats

1. **Email Verification (`email_confirm: true`) & Personal-Use Scope:** DRT is operated primarily as a single-user personal daily routine tracker for a Training Arc beginning January 1, 2027 (not a commercial multi-user public launch). Custom SMTP, email ownership verification, and public legal pages (Privacy Policy / Terms) are intentionally deferred; backend isolation and RLS remain fully enforced.
2. **Legacy Remote `invitations` Edge Function:** Confirmed obsolete (verified Dec 30, 2026: zero references in `src/`, `supabase/functions/`, or `public` DB functions; `public.invitations` has `0` rows, `0` policies, and `0` client grants). The legacy v1 deployment (`b61aa04d-e9de-468c-b2ac-44a18fe0703a`, `verify_jwt: true`) remains deployed and requires manual approval-gated deletion in the Supabase Dashboard (no delete tool available in MCP).
3. **Backup Coverage (`F:\DRT_BACKUPS\`, all checksums re-verified Dec 30, 2026):**
   - `DRT_Pre_Reset_2026-12-29_12-35-44`: Verified via SHA-256 checksums (`8/8` files match).
   - `DRT_Pre_Final_2026-12-29_15-09-22`: Fresh pre-hardening catalog/RLS/index/function snapshot + copied SQL migrations + Edge Function source + CI/Vercel configs (`19/19` files match; zero secrets/emails/hashes).
   - `DRT_Pre_Release_2026-12-29_17-53-20`: Pre-release source/config/migration/Edge Function snapshot (`24/24` files match SHA-256 checksums; zero secrets).
   - **Limitation:** These are non-binary catalog/JSON + source exports — **not** binary `pg_dump` archives (`pg_dump`, `psql`, `supabase`, and `docker` are unavailable locally), and have **not** been restore-tested against an isolated PostgreSQL server.
4. **Dependency Vulnerabilities:** Resolved all previously reported dev-only advisories by upgrading `vitest` to `^5.1.2` and `jsdom` to `^31.3.0`. Both `npm audit --omit=dev` and full `npm audit` report **0 vulnerabilities**.
5. **Public Git Metadata:** Commit author email addresses remain visible per Git design.

---

## 8. Security Testing

Run automated security checks locally:
```powershell
npm.cmd test -- tests/security/rlsAndPrivacy.test.ts
npm.cmd test -- tests/security/corsAndEdges.test.ts
npm.cmd test -- tests/rules/export.test.ts
npm.cmd audit --audit-level=high
```
