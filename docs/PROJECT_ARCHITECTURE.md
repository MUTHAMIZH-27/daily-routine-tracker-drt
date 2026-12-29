# Daily Routine Tracker (DRT) — Project Architecture

**Developer:** GMS  
**Copyright:** © 2026 GMS — Proprietary / All Rights Reserved (see [LICENSE](../LICENSE))  
**Repository:** `MUTHAMIZH-27/daily-routine-tracker-drt` (`master`)  
**Production URL:** `https://daily-routine-tracker-drt.vercel.app`  
**Supabase Project Reference:** `zpeaxhunsevkngtkshqx`

---

## 1. High-Level System Architecture

Daily Routine Tracker (DRT) is a single-page React + TypeScript Progressive Web App (PWA) hosted on Vercel and backed by Supabase (PostgreSQL 17, Auth, Deno Edge Functions, and private Storage). It also includes a fully isolated, in-memory **View Only** interactive demo mode (`/demo`) that performs zero network calls and writes nothing to browser storage.

```mermaid
flowchart TD
    User["User Browser / Installed PWA"] -->|"HTTPS SPA"| Vercel["Vercel CDN & Static Hosting"]
    Vercel -->|"Serves dist/ + sw.js"| ReactApp["React 18 SPA (src/App.tsx)"]

    ReactApp -->|"mode = demo (/demo)"| DemoStore["In-Memory Demo Store (src/lib/data/demoStore.ts)"]
    ReactApp -->|"mode = auth"| SupabaseStore["Supabase Data Store (src/lib/data/supabaseStore.ts)"]

    SupabaseStore -->|"RLS-Protected Reads & Task/Pref Writes"| PostgREST["Supabase PostgREST & Storage"]
    SupabaseStore -->|"POST + Bearer JWT"| EdgeFns["Supabase Edge Functions (Deno)"]

    EdgeFns -->|"Service Role (Server Only)"| Postgres["PostgreSQL 17 + RLS"]
    EdgeFns -->|"Admin / Anon Auth Calls"| Auth["Supabase Auth"]
    PostgREST --> Postgres
    PostgREST --> Storage["Private Storage Bucket: avatars"]
```

---

## 2. Frontend vs Backend Responsibilities

| Layer | Location | Responsibilities |
| --- | --- | --- |
| **Presentation & Routing** | `src/App.tsx`, `src/components/` | Route dispatch (`/login`, `/register`, `/owner-login`, `/owner-setup`, `/set-password`, `/demo`), session restoration loader, authenticated workspace navigation (`dashboard`, `task`, `overall-performance`, `history`, `statistic`, `setting`), toast notifications, responsive shell (`Sidebar`, `MobileNav`). |
| **State Abstraction** | `src/lib/data/` | `DrtProvider` (`useDrtStore.tsx`) exposes a unified API (`DrtContextValue`) backed either by `demoStore.ts` (in-memory) or `supabaseStore.ts` (Supabase + Edge Functions). |
| **Domain Rules (Client)** | `src/lib/rules/` | Pure functions for task scoring, subtask averaging, overall daily averages, timezone wall-clock tracking dates, monthly graph anchoring, consecutive-zero graphing, validation, and CSV/JSON export. |
| **Theme & Motion System** | `src/lib/themes.ts`, `src/styles/themes.css`, `src/index.css` | Six CSS-variable themes, sequential logo animation (`LogoLoader`), static `DrtLogo`, sliding darker-shade button loader, replayable chart animations, and `prefers-reduced-motion` support. |
| **Server-Side Edge Functions** | `supabase/functions/` | Sensitive auth flows (`auth-login`, `auth-register`, `owner-setup`), owner-only account management (`admin-users`), server-authoritative progress calculation (`save-progress`), missed-day backfilling & snapshots (`sync-history`), validated profile updates (`profile-update`), and scoped data reset (`delete-user-data`). |
| **Database & Storage** | `supabase/migrations/` | 11 `public` tables with RLS enabled on every table, minimal role grants (`anon` revoked completely, `authenticated` denied `TRUNCATE`/`TRIGGER`/`REFERENCES`), atomic rate-limit RPC (`increment_rate_limit`), single-owner unique partial index, and private `avatars` Storage bucket. |

---

## 3. React Application Lifecycle & Routing

DRT uses lightweight History API routing inside `src/App.tsx` (no external router dependency).

### Public Routes
- `/login` — Normal user login (`LoginPage`) with entries to **View Only (Interactive Demo)**, **Create Account**, and **Owner Login**.
- `/register` — Public normal-user registration (`RegisterPage`).
- `/owner-login` — Dedicated owner login (`OwnerLoginPage`) with link to first-time setup.
- `/owner-setup` — One-time owner initialization (`OwnerSetupPage`).
- `/set-password` — Password update / recovery target (`SetPasswordPage`).
- `/demo` — Isolated in-memory demo workspace (`DrtProvider mode="demo"`).

### Authenticated Workspace Sections
Inside `WorkspaceRouter` (`src/App.tsx`), authenticated and demo sessions render `AppShell` with six sections:
- `dashboard` (`DashboardPage`)
- `task` (`TasksPage`)
- `overall-performance` (`PerformancePage`)
- `history` (`HistoryPage`)
- `statistic` (`StatisticsPage`)
- `setting` (`SettingsPage`)

A monotonically incrementing `sectionVisitKey` state triggers replayable chart animations whenever a user visits or revisits a section, even if the underlying data has not changed.

---

## 4. Application Initialization & Session Restoration

```mermaid
sequenceDiagram
    participant B as Browser
    participant App as App.tsx
    participant Loader as LogoLoader
    participant SB as Supabase Auth
    participant Store as DrtProvider / supabaseStore
    participant Sync as sync-history Edge Fn

    B->>App: Load URL
    alt path === /demo
        App->>Store: Mount mode="demo" (no Supabase calls)
        Store-->>App: Immediate sample data
    else Authenticated / public route
        App->>Loader: Show sequential DRT LogoLoader (checkingSession=true)
        App->>SB: supabase.auth.getSession()
        alt Active session found
            App->>Store: Mount mode="auth"
            Store->>Sync: POST /functions/v1/sync-history
            Sync-->>Store: currentTrackingDate + refreshPreference
            Store->>SB: Fetch own RLS-scoped rows
            Store-->>App: onBootReady() -> hide LogoLoader
        else No session / error
            App-->>B: Hide LogoLoader, show Login/Public route
        end
    end
```

---

## 5. Authentication & Progress Data Flow

```mermaid
sequenceDiagram
    participant UI as Login / Tasks UI
    participant Client as src/integrations/supabase/client.ts
    participant EF as Edge Function
    participant Auth as Supabase Auth
    participant DB as PostgreSQL

    UI->>Client: callEdgeFunction('auth-login', { username, password, expectedRole })
    Client->>EF: POST /functions/v1/auth-login
    EF->>DB: rpc('increment_rate_limit', ...)
    EF->>DB: Lookup profile by username (server-side)
    EF->>Auth: signInWithPassword(email, password)
    Auth-->>EF: Session tokens
    EF->>DB: Clear rate limit keys
    EF-->>Client: { session, mustChangePassword }
    Client->>Auth: supabase.auth.setSession(...)

    UI->>Client: callEdgeFunction('save-progress', payload, accessToken)
    Client->>EF: POST /functions/v1/save-progress (Bearer JWT)
    EF->>Auth: admin.auth.getUser(token)
    EF->>DB: Verify profile.status === 'active'
    EF->>DB: Validate date, task ownership, large entry check
    EF->>DB: Upsert daily_progress, task_progress, task_snapshots, daily_performance
    EF-->>Client: Updated progress & daily performance
```

---

## 6. PWA Architecture

- **Manifest:** `public/manifest.webmanifest` defines app metadata, icons (`icon-192.png`, `icon-512.png`, `icon-maskable.png`, `icon.svg`), and standalone display mode.
- **Service Worker:** `public/sw.js` (registered by `src/main.tsx` in production builds).
  - Cache name: `drt-app-shell-v4`.
  - Caches **only** static same-origin app shell files (`/`, `/index.html`, `/manifest.webmanifest`, `/icons/*`, `/assets/*`).
  - Explicitly bypasses cross-origin requests (Supabase APIs), non-`GET` requests, `/functions/`, and `/rest/`.
  - Uses network-first fallback to `/index.html` for SPA navigations and cache-first with background refresh for static assets.
- **Cache Control:** `vercel.json` serves `/sw.js` with `Cache-Control: no-cache, no-store, must-revalidate` so updates propagate reliably.

---

## 7. Deployment Architecture

- **Source Control:** GitHub repository `MUTHAMIZH-27/daily-routine-tracker-drt` (`master`).
- **CI Pipeline:** `.github/workflows/ci.yml` runs `npm ci`, `npm run typecheck`, `npm test`, `npm run build`, and `npm audit --omit=dev --audit-level=high` on every PR and push to `master` using SHA-pinned Actions and `permissions: contents: read`.
- **Frontend Hosting:** Vercel project `daily-routine-tracker-drt` (`framework: vite`, build command `npm run build`, output `dist/`), with SPA rewrite to `/index.html` and security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`).
- **Backend Hosting:** Supabase project `zpeaxhunsevkngtkshqx` (`ap-northeast-1`), running PostgreSQL 17.12, Auth, Storage, and 8 active Deno Edge Functions.
- **Build Optimization:** `vite.config.ts` splits third-party dependencies into `supabase-vendor`, `dnd-vendor`, and `icons-vendor` chunks with `sourcemap: false`.

---

## Related Documentation
- [Frontend Documentation](FRONTEND_DOCUMENTATION.md)
- [Backend Documentation](BACKEND_DOCUMENTATION.md)
- [Database Documentation](DATABASE_DOCUMENTATION.md)
- [Authentication Documentation](AUTHENTICATION_DOCUMENTATION.md)
- [Source Code Index](SOURCE_CODE_INDEX.md)
- [Development Guide](DEVELOPMENT_GUIDE.md)
- [Security Documentation](SECURITY_DOCUMENTATION.md)
- [DRT Specification](../DRT_SPECIFICATION.md)
