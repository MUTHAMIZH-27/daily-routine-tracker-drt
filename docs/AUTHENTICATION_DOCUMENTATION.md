# Daily Routine Tracker (DRT) — Authentication Documentation

**Developer:** GMS  
**Copyright:** © 2026 GMS — Proprietary / All Rights Reserved

---

## 1. Authentication Overview

DRT uses **Supabase Auth** (`@supabase/supabase-js` v2.49.1) combined with dedicated server-side Deno Edge Functions (`auth-register`, `auth-login`, `owner-setup`, `admin-users`, `profile-update`) so usernames resolve privately on the server, public registration cannot escalate roles, and owner initialization is strictly one-time.

Browser sessions use Supabase's standard auth storage (`persistSession: true`, `autoRefreshToken: true`, `detectSessionInUrl: true`) in `src/integrations/supabase/client.ts`. Note that this stores session tokens in browser `localStorage` as standard for Supabase SPAs.

---

## 2. Public Registration (`/register` → `auth-register`)

- **Fields:** `username`, `email`, `password`, `confirmPassword`.
- **Client Validation:** `validateUsername`, `validateEmail`, `validatePassword` (`8–128` chars), confirm password equality.
- **Server Role Enforcement:** Frontend sends **no role**. `auth-register` ignores any role/status fields and hardcodes `role: 'user'` in both `app_metadata` and `public.profiles`.
- **Duplicate Checks:** Case-insensitive Unicode-safe username check and exact lowercase email check, backed by unique DB indexes (`profiles_username_unique_idx`, `profiles_email_unique_idx`).
- **Rollback Safety:** If inserting the `profiles` row fails after `auth.admin.createUser()`, the server deletes the newly created Auth user (`admin.auth.admin.deleteUser(uid)`).
- **Rate Limiting:** `register:<ip>` — `10` attempts / `15` minutes via atomic PostgreSQL RPC `public.increment_rate_limit`.

### Email Verification (`email_confirm: true`) & SMTP Requirement
- `auth-register` currently sets `email_confirm: true` so public registration works reliably without a configured custom SMTP provider.
- **Risk & Limitation:** Because email ownership is not verified prior to sign-in, an unverified user could register with an email address they do not control (subject to rate limiting and duplicate checks).
- **Enabling Verification Later:**
  1. Configure a custom SMTP provider (e.g., Resend, Postmark, AWS SES) in **Supabase Dashboard → Authentication → SMTP Settings** (never commit SMTP credentials to Git).
  2. Enable email confirmation in Supabase Auth settings.
  3. Change `email_confirm: true` to `email_confirm: false` in `supabase/functions/auth-register/index.ts` and update the confirmation UI message in `RegisterPage.tsx`.
  4. Redeploy `auth-register` and test signup + confirmation end-to-end.

---

## 3. Normal User Login (`/login` → `auth-login`)

- Submits `{ username, password, expectedRole: 'user' }` to `auth-login`.
- Server resolves username → email privately (emails are never returned on failed logins).
- Verifies `profile.role === 'user'` and `profile.status === 'active'`.
- Authenticates via `anon.auth.signInWithPassword({ email, password })`.
- Returns `{ session, mustChangePassword }`; frontend calls `supabase.auth.setSession(...)`.
- Failed attempts return generic `401 Invalid username or password.` (or email-verification reminder if Auth reports unconfirmed email).
- Rate limiting uses **dual keys**: `login:user:<username>:<ip>` (`10` / `15` min) and `login-user:user:<username>` (`25` / `15` min). Both are cleared on successful login.

---

## 4. Owner Login (`/owner-login` → `auth-login`)

- Submits `{ username, password, expectedRole: 'owner' }`.
- Uses the exact same private username resolution, status check, and dual-key rate limiting (`login:owner:...` and `login-user:owner:...`).
- Normal users cannot sign in on `/owner-login`, and owners cannot sign in on `/login`.

---

## 5. One-Time Owner Initialization (`/owner-setup` → `owner-setup`)

- Page checks `{ action: 'status' }` to display the form only when `ownerExists === false`.
- Initialization (`action: 'setup'`) enforces:
  1. HTTPS required (`x-forwarded-proto !== 'http'`, localhost allowed for dev).
  2. Strict rate limiting: `owner-setup:ip:<ip>` (`5` / `15` min) AND `owner-setup:global` (`15` / `15` min).
  3. Server secret `OWNER_BOOTSTRAP_SECRET` required (returns generic `503` if unset).
  4. Constant-time HMAC-SHA256 secret comparison (`constantTimeEqual`).
  5. Pre-insert owner existence check **plus** database partial unique index `profiles_single_owner_idx` (`UNIQUE (role) WHERE role = 'owner'`) blocking concurrent race conditions (`409`).
  6. `must_change_password: true` forces immediate password change on first Owner login.
  7. Auth user rollback on profile insert failure.

---

## 6. JWT Validation, Session Restoration & Logout

- **Protected Edge Functions:** `admin-users`, `save-progress`, `sync-history`, `profile-update`, and `delete-user-data` deploy with `verify_jwt: false` at the gateway and enforce strict internal validation through `requireActiveUser()`:
  - Parses `Authorization: Bearer <token>`.
  - Calls `admin.auth.getUser(token)` (trusted Supabase Auth validation — never decodes JWTs blindly).
  - Loads `profiles` row and rejects missing profiles or `status !== 'active'` with `403`.
- **Session Restoration (`App.tsx`):** Checks `supabase.auth.getSession()` on startup while showing `<LogoLoader />`. `/demo` bypasses session checks entirely.
- **Logout (`useDrtStore.tsx`):** Calls `supabase.auth.signOut()`, throws errors so failures are never masked, resets theme to `'white'`, and returns to `/login`.

---

## 7. Password Update, Password Reset & Account Status

- **Forced/Manual Password Update (`/set-password`):** Requires an active or recovery Supabase session (`PASSWORD_RECOVERY` auth event routes directly to `/set-password`). Calls `supabase.auth.updateUser({ password })` and clears `must_change_password` via `profile-update`.
- **Owner-Triggered Reset Email (`admin-users` `send_reset`):** Uses `getTrustedAppOrigin(req)` for the `/set-password` redirect URL. Never exposes the link to the owner. Blocked for disabled accounts (`403`).
- **Disabled Accounts:** `admin-users` `set_status` updates `profiles.status = 'disabled'` AND applies `ban_duration: '876000h'` in Supabase Auth. Disabled accounts lose access immediately across Edge Functions, PostgREST RLS, and Auth sign-in/reset flows.

---

## 8. Role-Based Authorization Summary

| Capability | Anonymous | Normal User (`user`) | Owner (`owner`) | Disabled User |
| --- | --- | --- | --- | --- |
| View Only Demo (`/demo`) | Yes | Yes | Yes | Yes |
| Register (`auth-register`) | Yes (rate-limited) | — | — | — |
| Own tasks, progress, history, statistics | No | Yes | Yes (own only) | No |
| Other users' private tasks/history/stats | No | No | **No** | No |
| Owner Account Management (`admin-users`) | No | No (`403`) | Yes (metadata only) | No (`403`) |
| Initialize Owner (`owner-setup`) | Secret + once only | No (`409` after init) | No (`409` after init) | No |
