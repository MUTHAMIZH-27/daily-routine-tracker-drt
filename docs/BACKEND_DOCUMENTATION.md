# Daily Routine Tracker (DRT) — Backend Documentation

**Developer:** GMS  
**Copyright:** © 2026 GMS — Proprietary / All Rights Reserved  
**Supabase Project Reference:** `zpeaxhunsevkngtkshqx`  
**Runtime:** Supabase Edge Functions (Deno)

---

## 1. Overview

All privileged backend operations run inside **8 active Supabase Edge Functions** under `supabase/functions/`. Every function is deployed with `verify_jwt: false` at the Supabase gateway so public auth endpoints and modern publishable keys function cleanly; every protected endpoint verifies the caller's JWT and active profile status internally via `requireActiveUser()`.

> **Legacy Note:** The obsolete `invitations` Edge Function has been removed from this repository and is not called anywhere by the app. If the historical v1 deployment (`b61aa04d-e9de-468c-b2ac-44a18fe0703a`) is still listed on Supabase (`verify_jwt: true`), delete it manually in the Supabase Dashboard (see [Security Documentation](SECURITY_DOCUMENTATION.md)).

---

## 2. Shared Modules (`supabase/functions/_shared/`)

### `cors.ts`
- **`DEFAULT_PRODUCTION_ORIGIN`:** `https://daily-routine-tracker-drt.vercel.app`
- **`STATIC_ALLOWED_ORIGINS`:** Exact allowlist containing production origin plus `localhost`/`127.0.0.1` ports `5173` and `4173`. No wildcard preview-domain regex is allowed.
- **`normalizeOrigin(origin)`:** Trims whitespace and strips trailing slashes.
- **`isAllowedOrigin(origin)`:** Matches configured `APP_ORIGIN` or `STATIC_ALLOWED_ORIGINS`.
- **`getTrustedAppOrigin(req)`:** Returns configured `APP_ORIGIN`, validated allowlisted origin, or `DEFAULT_PRODUCTION_ORIGIN` for email redirect links (never trusts arbitrary `Origin` headers).
- **`getCorsHeaders(req)`:** Returns `Access-Control-Allow-Origin` (`requestOrigin` if allowed, `APP_ORIGIN`/default if no `Origin` header, `'null'` if disallowed), `Vary: Origin`, `X-Content-Type-Options: nosniff`, and `Cache-Control: no-store`.
- **`jsonResponse(req, body, status)`:** Standard JSON helper attaching CORS and security headers.

### `supabaseAdmin.ts`
- **`createAdminClient()`:** Uses `SUPABASE_URL` and server-only `SUPABASE_SERVICE_ROLE_KEY`.
- **`createAnonClient()`:** Uses `SUPABASE_URL` and `SUPABASE_ANON_KEY` (used for password sign-in and reset emails).
- **`getClientIp(req)`:** Prefers `cf-connecting-ip`, then `x-real-ip`, then first trimmed entry of `x-forwarded-for`.
- **`isValidTimezone(tz)`:** Validates IANA timezone identifiers via `Intl.DateTimeFormat`.
- **`constantTimeEqual(a, b)`:** Computes HMAC-SHA256 digests under a fresh ephemeral key and XOR-compares every byte (eliminates timing and length side-channels).
- **`safeServerError(req, err, context)`:** Logs full details server-side via `console.error` and returns a generic HTTP `500` message without leaking database or stack internals.
- **`requireActiveUser(req, admin)`:** Extracts `Bearer` token, validates via `admin.auth.getUser(token)`, loads `profiles` row, and rejects missing/invalid JWTs (`401`), missing profiles (`403`), or disabled accounts (`403`).
- **`checkAndIncrementRateLimit(admin, key, maxAttempts, windowMinutes)`:** Calls PostgreSQL RPC `public.increment_rate_limit` atomically (fails closed on RPC error).
- **`clearRateLimit(admin, key)`:** Deletes rate-limit counter on successful authentication.
- **`hmacSha256Hex(secret, input)`:** Utility HMAC-SHA256 hex digest helper.

### `rules.ts`
Mirrors `src/lib/rules/calculations.ts` and `src/lib/rules/dates.ts` for authoritative server-side calculation: `calculateOwnPercentage`, `calculateTaskResult`, `calculateOverallPerformance`, `addDays`, `getWallClockInTimezone`, `getCurrentTrackingDate`, and `enumerateDates`.

---

## 3. Edge Function Reference

### 3.1 `auth-register`
- **Methods:** `POST`, `OPTIONS`
- **Access:** Public (rate-limited)
- **Rate Limit:** `register:<ip>` — `10` attempts / `15` minutes (atomic RPC)
- **Request Body:** `{ username, email, password, timezone? }`
  - Any frontend-supplied `role`, `status`, or permissions field is **ignored**.
- **Validation:** Username `1–64` chars, valid email regex, password `8–128` chars, valid IANA timezone (`UTC` default).
- **Database Operations:** Case-insensitive duplicate username check → duplicate email check → `admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { role: 'user' } })` → insert `profiles` (`role: 'user'`, `status: 'active'`, `must_change_password: false`) → rollback auth user on profile insert failure → insert default `theme_preferences` (`'white'`) and `refresh_preferences` (`current_minutes: 0`).
- **Responses:** `200 { success: true, message }`, `400` validation error, `409` duplicate username/email, `429` rate limited, `500` generic server error.
- **Limitation:** Uses `email_confirm: true` because custom SMTP is not yet configured on Supabase. See [Authentication Documentation](AUTHENTICATION_DOCUMENTATION.md).

### 3.2 `auth-login`
- **Methods:** `POST`, `OPTIONS`
- **Access:** Public (rate-limited)
- **Rate Limit:** Dual keys — `login:<expectedRole>:<username>:<ip>` (`10` / `15` min) AND `login-user:<expectedRole>:<username>` (`25` / `15` min) to mitigate IP-spoofing brute force.
- **Request Body:** `{ username, password, expectedRole?: 'user' | 'owner' }`
- **Behavior:** Resolves username → email privately server-side (never exposes emails on failed login), enforces `profile.role === expectedRole`, rejects disabled accounts (`403`), calls `anon.auth.signInWithPassword`, clears both rate-limit keys on success.
- **Responses:** `200 { session, mustChangePassword }`, `400` missing input, `401` invalid credentials or unconfirmed email, `403` disabled account, `429` rate limited, `500` generic server error.

### 3.3 `owner-setup`
- **Methods:** `POST`, `OPTIONS`
- **Access:** Public for `action: 'status'`; `OWNER_BOOTSTRAP_SECRET` required for `action: 'setup'`
- **Transport Check:** Rejects plain HTTP requests (`x-forwarded-proto: http` / `http:` URL) except `localhost`/`127.0.0.1` (`400`).
- **Rate Limit (on `setup`):** `owner-setup:ip:<ip>` (`5` / `15` min) AND `owner-setup:global` (`15` / `15` min).
- **Request Body:** `{ action: 'status' }` or `{ action: 'setup', bootstrapSecret, username, email, password, timezone? }`
- **Security Checks:** Compares `bootstrapSecret` to `OWNER_BOOTSTRAP_SECRET` using `constantTimeEqual()`; returns generic `503` without leaking env var name if unconfigured; relies on both pre-check and DB partial unique index `profiles_single_owner_idx` (`23505` → `409`) to prevent concurrent double initialization; rolls back Auth user if profile insert fails; sets `must_change_password: true`.
- **Responses:** `200 { ownerExists }` (`status`), `200 { success: true, message }` (`setup`), `400` invalid input/HTTP, `403` invalid secret, `409` owner already exists or duplicate username/email, `429` rate limited, `503` not configured, `500` generic server error.

### 3.4 `admin-users`
- **Methods:** `POST`, `OPTIONS`
- **Access:** Active JWT + `profile.role === 'owner'` (`403` for normal users)
- **Trusted Redirects:** Uses `getTrustedAppOrigin(req)` for `/set-password` links in emails.
- **Actions:**
  - `list`: Returns **only** `id, username, email, role, status, created_at` (never reads private tasks, progress, history, or statistics).
  - `create`: Validates username/email/timezone, checks duplicates, calls `admin.auth.admin.inviteUserByEmail`, inserts `profiles` (`role: 'user'`, `must_change_password: true`) + default theme/refresh rows. Rolls back Auth user on failure.
  - `set_status`: Blocks self-modification and targeting `owner`; updates `profiles.status` and calls `admin.auth.admin.updateUserById` with `ban_duration: '876000h'` (`disabled`) or `'none'` (`active`).
  - `send_reset`: Blocks disabled accounts (`403`); calls `anon.auth.resetPasswordForEmail` without ever returning the link to the owner.

### 3.5 `save-progress`
- **Methods:** `POST`, `OPTIONS`
- **Access:** Active authenticated user JWT (`requireActiveUser`)
- **Request Body:** `{ taskId, ownValue, subtaskStates?, confirmLargeEntry?, trackingDate? }`
- **Security & Validation:** Rejects non-current `trackingDate` (`403`), non-finite/negative `ownValue` (`400`), tasks not owned by caller (`404`), and inactive tasks (`400`). Normalizes checkbox values to `0`/`1`. Enforces server-side `>300%` or `>1440` min confirmation (`409 { requiresConfirmation: true }`).
- **Database Operations:** Recomputes `own_percentage`, `final_percentage`, and `marks` server-side; upserts `daily_progress`, `task_progress`, `task_snapshots`, and recomputes `daily_performance` across all active tasks today.

### 3.6 `sync-history`
- **Methods:** `POST`, `OPTIONS`
- **Access:** Active authenticated user JWT (`requireActiveUser`)
- **Request Body:** `{ action?: 'sync' | 'clear_today_own_entry', taskId? }`
- **Behavior:**
  1. Promotes pending `refresh_preferences` if `wallDate >= effective_from_date`.
  2. If `action === 'clear_today_own_entry'`, resets only today's `own_value` to `0` on caller's `taskId` while preserving subtask states and past dates.
  3. Backfills every missing calendar date from `first_login_date` through `currentTrackingDate` with `0%` rows and snapshots.
  4. Recomputes today's progress percentages and removes today's untouched entries for tasks soft-deleted today.
  5. Upserts `daily_performance`.

### 3.7 `profile-update`
- **Methods:** `POST`, `OPTIONS`
- **Access:** Active authenticated user JWT (`requireActiveUser`)
- **Request Body:** `{ username?, bio?, avatarPath?, onboardingCompleted?, clearMustChangePassword? }`
- **Security & Validation:** Case-insensitive duplicate username check excluding caller; bio max `500` chars; `avatarPath` must be `null` or match `^<uid>/[a-zA-Z0-9._-]+$` (rejects `..` and `\` path traversal with `403`); cannot modify `role`, `status`, `email`, `first_login_date`, or `timezone`.

### 3.8 `delete-user-data`
- **Methods:** `POST`, `OPTIONS`
- **Access:** Active authenticated user JWT (`requireActiveUser`)
- **Request Body:** `{ confirm: true }` (rejected with `400` otherwise)
- **Behavior:** Deletes **only the caller's** rows in dependency order (`task_snapshots`, `task_progress`, `daily_performance`, `daily_progress`, `subtasks`, `tasks`) while preserving `profiles`, `theme_preferences`, and `refresh_preferences`. Recreates empty `daily_progress` and `daily_performance` rows from `first_login_date` through `currentTrackingDate`.
