# Daily Routine Tracker (DRT) — Development Guide

**Developer:** GMS  
**Copyright:** © 2026 GMS — Proprietary / All Rights Reserved

---

## 1. Required Software
- **Node.js:** `22.x` LTS recommended (CI uses Node `22`; local development tested on Node `26.15.0`).
- **npm:** Bundled with Node.js (tested with npm `11.21.3`).
- **Git:** For branch/PR workflows.
- **Optional:** Supabase CLI and Docker (only if running local Supabase PostgreSQL/Edge Functions emulators).

---

## 2. Installation & Local Setup

```powershell
# 1. Install dependencies from lockfile
npm.cmd ci

# 2. Create local environment file (never commit .env!)
Copy-Item .env.example .env
# Edit .env with your Supabase project URL and publishable/anon key

# 3. Start development server (http://localhost:5173)
npm.cmd run dev
```

Without `.env` configured, the app still runs cleanly in **View Only (Interactive Demo)** mode (`/demo`).

---

## 3. Environment Variable Names

### Frontend (`.env` / Vercel — safe to expose to browser)
- `VITE_SUPABASE_URL` — Supabase project URL.
- `VITE_SUPABASE_PUBLISHABLE_KEY` — Supabase publishable or anon key.

### Edge Functions (Supabase Dashboard → Edge Functions → Secrets — **server-only**)
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `OWNER_BOOTSTRAP_SECRET` — Long random secret used once for `/owner-setup`.
- `APP_ORIGIN` — Production origin (`https://daily-routine-tracker-drt.vercel.app`).

**Never** prefix server secrets with `VITE_` or commit `.env` / `supabase/.env`.

---

## 4. Database & Edge Function Development

- **Migrations:** Stored in chronological order in `supabase/migrations/`. Always create a new timestamped `.sql` migration file for schema, grant, or RLS changes rather than editing applied history.
- **Edge Functions:** Stored in `supabase/functions/<name>/index.ts` sharing `supabase/functions/_shared/`.
- **Deployment requirement:** Deploy all 8 active functions with `verify_jwt: false` because public auth endpoints run without JWTs and protected functions validate JWTs internally via `requireActiveUser()`.
- **Calculation parity:** Keep `supabase/functions/_shared/rules.ts` synchronized with `src/lib/rules/calculations.ts` and `src/lib/rules/dates.ts` (`tests/rules/sharedSync.test.ts` checks this automatically).

---

## 5. Verification Commands

```powershell
npm.cmd run typecheck                    # Strict TypeScript check (tsconfig.json + tsconfig.node.json)
npm.cmd test                             # Run all Vitest suites once
npm.cmd run test:watch                   # Watch mode during development
npm.cmd run build                        # Type-check + Vite production build into dist/
npm.cmd run preview                      # Preview production build locally (http://localhost:4173)
npm.cmd audit --audit-level=high            # Audit all dependencies (CI runs full audit)
npm.cmd audit --omit=dev --audit-level=high  # Audit production runtime dependencies
```

---

## 6. Git & Pull Request Workflow

1. Create a feature/fix branch from `master`:
   ```powershell
   git checkout -b fix/short-description
   ```
2. Make focused changes, update tests and docs as needed, and run `typecheck`, `test`, and `build`.
3. Verify `git status` and `git diff --cached` contain **no** `.env*`, `*.backup`, `*.patch`, or backup directories.
4. Commit and push the branch (never force-push to `master`):
   ```powershell
   git push -u origin fix/short-description
   ```
5. Open a Pull Request targeting `master`.
6. Wait for the **CI (`Typecheck, Test, Build & Audit`)** and **CodeQL (`javascript-typescript`)** workflow checks to pass. Both workflows use Node 24–native SHA-pinned GitHub Actions.
7. Review the PR diff and merge into `master`.

---

## 7. Vercel Deployment & Rollback Procedure

- Production deployments trigger automatically from pushes/merges to `master` on `MUTHAMIZH-27/daily-routine-tracker-drt`.
- `vercel.json` runs `npm run build`, publishes `dist/`, rewrites SPA routes to `/index.html`, disables caching on `/sw.js`, and sets HTTP security headers (`HSTS`, `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`).
- Verify the production deployment matches the exact merged `master` commit SHA and shows `READY`, then check `/login`, `/register`, `/owner-login`, `/owner-setup`, and console/network health.

### Rollback Procedure
1. **Frontend rollback (Vercel):** Open Vercel Dashboard → `daily-routine-tracker-drt` → **Deployments**, locate the previous healthy `READY` production deployment, and promote/instant-rollback.
2. **Git rollback:** Open a revert Pull Request (`git revert <bad-commit>`) targeting `master` so branch protection and CI checks remain enforced. Never force-push `master`.
3. **Database rollback:** Prefer forward-fix SQL migrations rather than destructive drops. Consult the latest backup manifest in `F:\DRT_BACKUPS\` before any recovery action.
4. **Edge Functions:** Redeploy the last known-good revision from `supabase/functions/` with `verify_jwt: false`.

### Practical Binary Backup & Recovery (Recommended Before Long-Term Use)
Because `pg_dump`, `psql`, `supabase`, and `docker` are not installed locally on this machine, existing exports in `F:\DRT_BACKUPS\` are catalog/source snapshots (`8/8`, `19/19`, `24/24` SHA-256 verified) rather than binary database dumps. To take a restorable backup later:
1. Export CSV/JSON regularly from **Setting → Export & Delete Data** inside DRT (for routine history).
2. Install PostgreSQL client tools (`pg_dump`/`psql`) or enable Supabase scheduled backups in the dashboard.
3. Take a timestamped dump outside the repository (`F:\DRT_BACKUPS\`) and test restoration only against a separate local/staging PostgreSQL database — never over production.

### User-Operated Owner Smoke-Test Checklist
Because owner credentials are never shared with agents, run this 2-minute check yourself before January 1, 2027:
1. Sign in at `/owner-login` and confirm Dashboard shows the `Owner` badge.
2. Create one temporary task (e.g., `Smoke Test`), edit it, save progress, refresh the page, and confirm persistence.
3. Switch theme, refresh, confirm persistence, then switch back to your preferred theme.
4. Open **History** and **Statistic** to confirm snapshots and charts render cleanly.
5. Delete the temporary task (soft delete), sign out, and sign back in to confirm clean logout and restoration.

---

## 8. Troubleshooting

| Symptom | Cause / Fix |
| --- | --- |
| `Unable to reach the authentication server` / `Failed to fetch` | Verify `VITE_SUPABASE_URL` & `VITE_SUPABASE_PUBLISHABLE_KEY`, ensure Edge Functions are deployed with `verify_jwt: false`, and confirm origin is allowed in `supabase/functions/_shared/cors.ts` / `APP_ORIGIN`. |
| Stuck on `Checking session...` | In Vitest, mock `src/integrations/supabase/client.ts` so isolated tests do not hit live Supabase. In production, verify network access to Supabase Auth. |
| Service worker serving old assets | Bump `CACHE_NAME` in `public/sw.js` (`drt-app-shell-vX`) and hard-refresh; `/sw.js` itself is served `no-store`. |
| `429 Too many attempts` during testing | Rate limits are stored in `public.auth_rate_limits` and expire automatically after 15 minutes. |
| `403 Invalid bootstrap secret` on `/owner-setup` | Confirm `OWNER_BOOTSTRAP_SECRET` is configured in Supabase Edge Function secrets and matches the entered value exactly. |
| CSV formulas execute in Excel | Already mitigated by `escapeCsvCell` in `src/lib/rules/export.ts` (prefixes non-numeric formula characters with `'`). |
