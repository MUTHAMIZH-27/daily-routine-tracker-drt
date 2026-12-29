# Daily Routine Tracker (DRT) — Technical & Product Specification

**Project:** Daily Routine Tracker (DRT)  
**Developer:** GMS  
**Copyright:** © 2026 GMS — Proprietary / All Rights Reserved (see [LICENSE](LICENSE))  
**Repository:** `MUTHAMIZH-27/daily-routine-tracker-drt` (`master`)  
**Production URL:** `https://daily-routine-tracker-drt.vercel.app`  
**Supabase Project Reference:** `zpeaxhunsevkngtkshqx`

---

## 1. Project Overview & Purpose
Daily Routine Tracker (DRT) is a full-stack, mobile-responsive web application and Progressive Web App (PWA) for tracking daily habits and routines with uncapped percentage scoring, subtask averaging, immutable historical snapshots, consecutive-zero trend graphs, multi-theme customization, and strict per-user privacy.

**Scope Note (Dec 2026):** DRT is built primarily for one person's personal daily routine tracking and long-term self-improvement Training Arc beginning **January 1, 2027** (not a commercial public launch). Public-launch extras such as custom SMTP, self-service public onboarding expansion, and commercial legal pages are intentionally deferred while full database, RLS, CORS, and header security controls remain enforced.

## 2. Main Features & Application Sections
1. **Dashboard** — Profile card (avatar, Unicode/emoji username, bio), active/saved task summary, average marks, and Today's Progression circular donut chart.
2. **Task** — Daily active task list with drag-and-drop reordering, live completion/marks preview, subtask checklists, large-entry confirmation (`>300%` or `>24 hours`), and **one shared Save Progress button** at the bottom of the tab.
3. **Overall Performance** — Horizontally scrollable task performance cards with circular progress rings (including secondary overflow arc above `100%`).
4. **History** — Read-only calendar list for every date since first login (including empty days showing `"No tasks were added on this date."`), detail modal with daily summary donut, and per-date `View Graph` modal.
5. **Statistic** — Monthly anchored periods (`Graph 1`, `Graph 2`, …), custom date range modal, Main Graph and multi-task comparison line charts with distinct dash patterns and marker shapes, and consecutive-zero graphing rules.
6. **Setting** — Task Settings (Add/Edit/Delete tasks & subtasks), Edit Dashboard (username, bio, avatar picker), Change Theme (6 themes), Refreshing Time, CSV/JSON Export & Delete All Data, Account Password change, and Owner-only Account Management.

## 3. How Each Feature Works
- **View Only Mode (`/demo`):** Completely isolated in-memory interactive sandbox with realistic sample data, zero Supabase calls, and zero `localStorage`/`sessionStorage` usage. `DEMO_DURATION_MS` sets a true **24-hour** in-memory lifetime (`24 * 60 * 60 * 1000` ms); a lightweight `30_000` ms `setInterval` only polls `Date.now() >= demoExpiresAt` to reset expired sessions (it is not a 30-second expiry). Because no browser persistence is used, reloading `/demo` intentionally initializes a fresh sandbox.
- **Authenticated Mode:** Supabase Auth session backed by PostgreSQL tables protected by Row Level Security (RLS) and server-side Edge Functions.

## 4. Programming Languages
- TypeScript (`.ts`, `.tsx`)
- SQL (PostgreSQL DDL, constraints, triggers, RLS policies)
- CSS (Tailwind CSS + custom CSS design tokens & animations)
- HTML (`index.html`)
- JavaScript (`public/sw.js`, `postcss.config.js`, `tailwind.config.js`)

## 5. Frameworks & Libraries (Verified from `package.json`)
- **UI & Build:** React `18.3.1`, React DOM `18.3.1`, Vite `6.0.3`, TypeScript `5.7.2`, Tailwind CSS `3.4.17`, PostCSS, Autoprefixer
- **Backend SDK:** `@supabase/supabase-js` `2.49.1`
- **Drag & Drop:** `@dnd-kit/core` `6.3.1`, `@dnd-kit/sortable` `10.0.0`, `@dnd-kit/utilities` `3.2.2`
- **Icons:** `lucide-react` `0.468.0`
- **Testing:** Vitest `5.1.2`, `@testing-library/react` `16.1.0`, `@testing-library/jest-dom` `6.6.3`, `jsdom` `31.3.0`
- **Platform:** Supabase (Auth, PostgreSQL 17, Edge Functions, Storage), PWA (Manifest + Service Worker), GitHub, Vercel

## 6. Frontend Architecture
- Entry point: `src/main.tsx` (registers `/sw.js` in production).
- Root router & session lifecycle: `src/App.tsx` (`checkingSession` → `authenticating` → `authBootComplete` transitions with continuous `LogoLoader`).
- Shared state adapter: `src/lib/data/useDrtStore.tsx` switching seamlessly between `demoStore.ts` (in-memory) and `supabaseStore.ts` (Supabase + Edge Functions).
- Centralized pure domain rules: `src/lib/rules/` (`calculations.ts`, `dates.ts`, `statistics.ts`, `validation.ts`, `export.ts`).
- Performance optimizations: Rollup vendor chunk splitting (`supabase-vendor`, `dnd-vendor`, `icons-vendor`), `React.memo` on `CircularProgress`, `PerformanceLineChart`, `TaskCard`, `Sidebar`, and `MobileNav`, `useMemo`/`useCallback`, toast timer cleanup, and smooth CSS page transitions.

## 7. Backend Architecture
- Hosted on Supabase (`ap-northeast-1`, PostgreSQL 17.12).
- Sensitive operations run through Deno Edge Functions using `SUPABASE_SERVICE_ROLE_KEY` exclusively server-side.
- All Edge Functions deploy with `verify_jwt: false` at the gateway so unauthenticated endpoints (`auth-login`, `auth-register`, `owner-setup`) and modern publishable keys work properly; every authenticated function performs strict JWT verification and active-account status checks internally via `requireActiveUser()`.

## 8. Supabase & PostgreSQL Architecture
- `public` schema: 11 tables with RLS enabled on every table.
- `storage` schema: Private `avatars` bucket (5 MB limit, image MIME types only, per-user path scoping).
- `auth` schema: Supabase Auth managed identities, sessions, and users.

## 9. Database Tables & Relationships
| Table | Purpose |
| --- | --- |
| `profiles` | User profile, unique username/email, `role` (`owner`/`user`), `status` (`active`/`disabled`), `first_login_date`, locked `timezone`, onboarding/password flags. |
| `tasks` | User tasks (`target_time`, `target_count`, `checkbox`), `sort_order`, `created_date`, `deleted_date`. |
| `subtasks` | Subtasks linked to `tasks`, soft-deleted to preserve history. |
| `daily_progress` | Per-user, per-date tracking day record (tracks backfilled days). |
| `task_progress` | Per-task saved entries (`own_value`, `subtask_states`, `own_percentage`, `final_percentage`, `marks`). |
| `task_snapshots` | Immutable per-day task name/type/target/subtask snapshots preserving history after edits or deletions. |
| `daily_performance` | Aggregated daily `overall_percentage`, `average_marks`, and `task_count`. |
| `theme_preferences` | Selected theme ID per user. |
| `refresh_preferences` | Daily reset time (`current_minutes`, `pending_minutes`, `effective_from_date`). |
| `invitations` | Legacy table retained empty with zero client access (`revoke all`) to preserve schema history; invitation features are removed from the application. |
| `auth_rate_limits` | Server-only rate-limiting counters for login and registration. |

## 10. Authentication & Public Registration Flow
- **Public Sign-Up (`/register`):** Calls `auth-register` Edge Function with `username`, `email`, `password`, and detected `timezone`. Server validates inputs, enforces rate limits, checks case-insensitive duplicate username/email, **hardcodes `role = 'user'`** (never trusts frontend role values), creates the Auth user (`email_confirm: true` so registration works without custom SMTP) plus `profiles`, `theme_preferences`, and `refresh_preferences` rows.
- **Normal User Login (`/login`):** Calls `auth-login` with `expectedRole: 'user'`; server resolves username → email privately and returns a Supabase session.
- **Owner Login (`/owner-login`):** Calls `auth-login` with `expectedRole: 'owner'`.
- **One-Time Owner Setup (`/owner-setup`):** Calls `owner-setup` guarded by `OWNER_BOOTSTRAP_SECRET`; refuses setup with `409` if an owner already exists.
- **Forced/Optional Password Update (`/set-password`):** Updates password via Supabase Auth and clears `must_change_password` via `profile-update`.
- **Session Restoration:** `App.tsx` checks `supabase.auth.getSession()` on load while showing `LogoLoader`. `/demo` bypasses session checking.

## 11. Owner & Normal-User Permissions
- **Normal Users (`user`):** Full access strictly to their own routine data.
- **Owner (`owner`):** Normal DRT user plus Owner Account Management (`list` returning ONLY `id, username, email, role, status, created_at`; create account; enable/disable; send password-reset email). Owner **cannot** read normal users' tasks, progress, history, statistics, or passwords.
- **Disabled Accounts:** Blocked from signing in, using reset links, or accessing data via Auth ban + active-status checks in RLS and Edge Functions.

## 12. Row Level Security & Privacy
- Every table in `public` has RLS enabled.
- Zero owner overrides exist on private tables (`tasks`, `subtasks`, `daily_progress`, `task_progress`, `task_snapshots`, `daily_performance`, `theme_preferences`, `refresh_preferences`).
- Direct browser writes are revoked on `profiles`, `daily_progress`, `task_progress`, `task_snapshots`, and `daily_performance`.
- `invitations` and `auth_rate_limits` have zero client policies.

## 13. Edge Functions & Responsibilities
| Function | Auth | Responsibility |
| --- | --- | --- |
| `auth-register` | Public (rate-limited) | Public normal-user registration (`role` hardcoded to `'user'`). |
| `auth-login` | Public (rate-limited) | Private username → email resolution & role-scoped sign-in. |
| `owner-setup` | `OWNER_BOOTSTRAP_SECRET` | One-time owner initialization and status check. |
| `admin-users` | Active `owner` JWT | List account metadata, create user, enable/disable, send reset email. |
| `save-progress` | Active user JWT | Validates input, large-entry confirmation check, server-side calculation, atomic upsert of progress/snapshot/performance. |
| `sync-history` | Active user JWT | Promotes pending refresh time, backfills missed dates, recomputes today's summary, supports `clear_today_own_entry`. |
| `profile-update` | Active user JWT | Updates username, bio, avatar path (path-scoped to `uid/`), onboarding/password flags. |
| `delete-user-data` | Active user JWT | Deletes only the caller's tasks/subtasks/progress/snapshots/performance while preserving profile/theme/refresh time. |

*Shared modules:* `supabase/functions/_shared/cors.ts`, `supabaseAdmin.ts`, `rules.ts`.

## 14. Task Types & Calculations
- **Types:** `target_time` (minutes), `target_count` (count), `checkbox` (`0` or `1`).
- **Marks:** `marks = completionPercentage / 10` (uncapped).
- **Overall Performance:** `sum(all active task final %) / number of active tasks` (uncapped; untouched tasks count as `0%`; `0` tasks safely returns `0`).
- **Internal precision:** Unrounded internally; rounded to 2 decimal places only for display (`formatDisplayNumber`).

## 15. Subtask Behaviour
- Subtasks are `100%` (done) or `0%` (not done).
- Parent task keeps its own completion control.
- **Final percentage:** `(parentOwnPercentage + sum(subtaskPercentages)) / (1 + numberOfSubtasks)`.
- Parent enters the overall daily average once using its final percentage.

## 16. Progress Saving
- Users adjust any number of task inputs and subtask checkboxes with live preview.
- **One shared Save Progress button** sits centered at the bottom of the Tasks tab (no per-card save buttons).
- Only modified (dirty) tasks are validated and saved sequentially; failed tasks keep their unsaved drafts and show inline errors.
- Entries `>300%` of target or `>24 hours` require explicit confirmation.

## 17. History Snapshots
- Every calendar day since `first_login_date` through `currentTrackingDate` appears in History.
- Past dates are strictly read-only.
- Editing or deleting tasks preserves past snapshots intact.

## 18. Dashboard & Statistics
- Main Graph daily value = average marks across active tasks.
- Task Graph daily value = marks for selected task(s) from creation through deletion date inclusive.
- Consecutive-zero rule: first consecutive zero stays flat; each subsequent consecutive zero drops by `10` (can go below zero).
- Current unfinished day is excluded from completed-day graph calculations.
- Monthly periods anchor to `first_login_date` day-of-month (`Graph 1`, `Graph 2`, …).

## 19. Graph & Circular Chart Behaviour
- **CircularProgress:** Animates smoothly from `0%` to the exact target offset (`1350ms` ease-out); secondary overflow arc above `100%` animates with a `320ms` delay (`1200ms`). Exact percentage text remains readable and accurate.
- **PerformanceLineChart:** Left-to-right CSS `clip-path` reveal (`1400ms` ease-out) preserving accessible dash patterns, marker shapes, negative values, and zero line. Staggered marker fade-in (`0–1050ms`). All SVG point markers are keyboard-accessible (`role="button"`, `tabIndex={0}`, descriptive `aria-label`, visible theme-safe focus halo, and `Enter`/`Space` inspection updating the `aria-live="polite"` readout).
- **Replay:** Animations replay on every section visit (including re-clicking the active tab), page refresh, date selection, and series change. Respects `prefers-reduced-motion`.

## 20. Themes & UI Architecture
Six CSS-variable themes (`src/styles/themes.css`), no blue/violet/purple primary accents:
1. Neon Developer
2. White
3. Amber and Charcoal
4. Sage and Forest Green
5. Terracotta
6. Monochrome

## 21. Logo & Loading Animations
- **Static `DrtLogo` (`src/components/ui/DrtLogo.tsx`):** Exact artwork from `public/icons/icon.svg` (`#047857`, `#E8F5EC`, `#39FF88`, `#FFFFFF`) shown on Login, Owner Login, and Registration pages.
- **Animated `LogoLoader` (`src/components/ui/LogoLoader.tsx`):** Exact sequential entrance:
  1. Circular neon-green arc draws to its exact final endpoint (`0–1000ms`).
  2. White tick mark draws progressively (`1000–1550ms`).
  3. `DRT` title lifts and fades into view beneath the logo (`1550–4750ms`, **3.2-second duration**).
- **Universal Button Loading Animation (`Button.tsx`):** Darker shade of the button's original background color slides continuously left-to-right behind stationary, centered text (zero spinners).

## 22. Export Functionality
- Complete CSV and JSON exports of tasks, subtasks, and daily history from **Setting → Export & Delete Data**.

## 23. Environment Variables & Configuration
- **Frontend (safe for browser):** `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`.
- **Edge Functions (server-only, never prefix with `VITE_`):** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `OWNER_BOOTSTRAP_SECRET`, `APP_ORIGIN`.
- Never commit `.env` or `supabase/.env`. Use `.env.example` as a placeholder template only.

## 24. Local Development Setup
```sh
npm.cmd install
# Copy .env.example to .env and fill in your Supabase public keys
npm.cmd run dev
```

## 25. Build & Test Commands
```sh
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
```

## 26. GitHub Workflow
- Repository: `MUTHAMIZH-27/daily-routine-tracker-drt` (public, proprietary licence).
- Default branch: `master`.
- Never commit secrets, `.env` files, or backup directories (`F:\DRT_BACKUPS\`).

## 27. Vercel Deployment Process
- Connected to `MUTHAMIZH-27/daily-routine-tracker-drt` (`master`).
- Build command: `npm run build`, output directory: `dist` (`vercel.json`).
- SPA rewrites to `/index.html`, no-cache headers for `/sw.js`, and security headers (`Strict-Transport-Security`, `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`).

## 28. Security Considerations
- Strict CORS allowlist (`supabase/functions/_shared/cors.ts`) matching `APP_ORIGIN`, production domain (`https://daily-routine-tracker-drt.vercel.app`), and localhost dev/preview origins (no wildcard preview regex).
- Atomic PostgreSQL rate limiting (`public.increment_rate_limit`) on login, registration, and owner setup.
- Constant-time HMAC-SHA256 verification and HTTPS enforcement on `owner-setup`, plus `profiles_single_owner_idx` preventing concurrent owner creation.
- Minimal DB grants: `anon` has zero privileges on all 11 tables; `authenticated` has zero `TRUNCATE`, `TRIGGER`, or `REFERENCES`; internal functions revoked from public API roles.
- Public registration strictly assigns `role = 'user'`. Note: `email_confirm: true` is retained until custom SMTP is configured on Supabase.
- CSV formula injection neutralization (`CWE-1236`) and avatar path-traversal protection.
- Full details: [Security Documentation](docs/SECURITY_DOCUMENTATION.md).

## 29. Project Folder Structure & Detailed Documentation
```text
F:\final drt\
├── .github/workflows/     # SHA-pinned least-privilege CI (ci.yml) & CodeQL (codeql.yml)
├── docs/                  # Complete architecture, code, DB, auth, dev & security docs
├── public/                # PWA manifest, service worker (sw.js), icons
├── src/
│   ├── components/        # auth, dashboard, history, layout, performance, settings, statistics, tasks, ui
│   ├── integrations/      # Supabase client & Edge Function helper
│   ├── lib/               # Data adapters (demoStore, supabaseStore, useDrtStore), rules, themes
│   ├── styles/            # 6 theme CSS token definitions
│   └── types/             # TypeScript domain models
├── supabase/
│   ├── functions/         # 8 active Deno Edge Functions + _shared helpers
│   └── migrations/        # 4 ordered PostgreSQL schema, RLS, history & hardening migrations
├── tests/                 # Vitest unit, security/RLS, demo, and UI flow tests
├── DRT_SPECIFICATION.md   # This document
├── LICENSE                # Proprietary All Rights Reserved license
├── README.md              # Project overview & quick links
├── vercel.json            # Vercel build, rewrite & security header config
└── vite.config.ts         # Vite + Rollup vendor chunk splitting
```

### Companion Documentation
- [Project Architecture](docs/PROJECT_ARCHITECTURE.md)
- [Frontend Documentation](docs/FRONTEND_DOCUMENTATION.md)
- [Backend Documentation](docs/BACKEND_DOCUMENTATION.md)
- [Database Documentation](docs/DATABASE_DOCUMENTATION.md)
- [Authentication Documentation](docs/AUTHENTICATION_DOCUMENTATION.md)
- [Source Code Index](docs/SOURCE_CODE_INDEX.md)
- [Development Guide](docs/DEVELOPMENT_GUIDE.md)
- [Security Documentation](docs/SECURITY_DOCUMENTATION.md)
- [Setup and Deployment](docs/setup-and-deployment.md)
- [Requirements Checklist](docs/requirements-checklist.md)
