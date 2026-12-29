# Daily Routine Tracker (DRT) — Source Code Index

**Developer:** GMS  
**Copyright:** © 2026 GMS — Proprietary / All Rights Reserved

This index covers every source module, Edge Function, migration, test suite, public asset, and root configuration file verified in the repository.

---

## 1. Root Configuration & Metadata

| File | Purpose |
| --- | --- |
| `package.json` | Project scripts (`dev`, `build`, `preview`, `test`, `test:watch`, `typecheck`) and pinned dependency versions. |
| `package-lock.json` | Deterministic npm dependency lockfile. |
| `tsconfig.json` | TypeScript compiler config for `src/`. |
| `tsconfig.node.json` | TypeScript config for build/config files (`vite.config.ts`, etc.). |
| `vite.config.ts` | Vite React config, `sourcemap: false`, and Rollup `manualChunks` (`supabase-vendor`, `dnd-vendor`, `icons-vendor`). |
| `vitest.config.ts` | Vitest test runner config (`jsdom`, `globals: true`, `testTimeout: 15000`, `setupFiles: ['./tests/setup.ts']`). |
| `tailwind.config.js` | Tailwind CSS config mapping theme CSS custom properties. |
| `postcss.config.js` | PostCSS plugins (`tailwindcss`, `autoprefixer`). |
| `index.html` | Root HTML document with PWA manifest/icon links and viewport config. |
| `vercel.json` | Vercel build settings, SPA rewrite to `/index.html`, `/sw.js` no-cache header, manifest MIME type, and HTTP security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`). |
| `.env.example` | Safe placeholder template for frontend (`VITE_*`) and Edge Function (server-only) environment variable names. |
| `.gitignore` | Excludes `node_modules/`, `dist/`, `.env`, `.env.*` (keeping `!.env.example`), `supabase/.env`, `supabase/.temp/`, `*.backup`, `*.patch`, keys, and logs. |
| `.github/workflows/ci.yml` | Least-privilege SHA-pinned GitHub Actions CI (`typecheck`, `test`, `build`, production `npm audit`). |
| `LICENSE` | Proprietary All Rights Reserved licence © 2026 GMS (public viewing only). |
| `README.md` | Project overview, commands, documentation index, and licence summary. |
| `DRT_SPECIFICATION.md` | High-level product and technical specification. |

---

## 2. Frontend Entry, Styles & Types (`src/`)

| Path | Exports / Symbols | Purpose & Key Dependencies |
| --- | --- | --- |
| `src/main.tsx` | (entry script) | Mounts `<App />`, imports `themes.css` and `index.css`, registers `/sw.js` in production. |
| `src/App.tsx` | `App` | Root router (`PublicRoute`), session restoration, `LogoLoader` lifecycle, toast timers, `WorkspaceRouter`, and `sectionVisitKey` chart replay trigger. |
| `src/index.css` | CSS styles | Tailwind directives, base form rules, `.drt-btn-loading` sliding darker-shade animation, `.drt-logo-*` sequential intro keyframes, `.drt-title-reveal`, chart animations, page transitions, and `prefers-reduced-motion` overrides. |
| `src/styles/themes.css` | CSS variables | Design tokens for all 6 themes (`neon-developer`, `white`, `amber-charcoal`, `sage-forest`, `terracotta`, `monochrome`). |
| `src/lib/themes.ts` | `ThemeDefinition`, `THEMES`, `DEFAULT_THEME`, `getThemeDefinition`, `applyThemeToDocument` | Theme metadata and `data-theme` DOM application. |
| `src/types/drt.ts` | `UserRole`, `AccountStatus`, `TaskType`, `ThemeId`, `NavSection`, `UserProfile`, `Subtask`, `TaskItem`, `SubtaskStateMap`, `TaskProgressRecord`, `TaskSnapshot`, `DailyPerformanceRecord`, `RefreshTimePreference`, `ManagedUserSummary`, `HistoryDayView` | Core domain TypeScript types shared across UI, stores, and rules. |
| `src/vite-env.d.ts` | Vite client types | Type declarations for `import.meta.env`. |

---

## 3. Supabase Integration (`src/integrations/`)

| Path | Exports | Purpose & Security Notes |
| --- | --- | --- |
| `src/integrations/supabase/client.ts` | `isSupabaseConfigured`, `supabase`, `EdgeFunctionError`, `callEdgeFunction` | Initializes browser Supabase client using **only** `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. `callEdgeFunction` sends `POST` with `apikey` + optional `Bearer` token and converts network failures to clear `EdgeFunctionError(status=0)` messages. |

---

## 4. Data Stores (`src/lib/data/`)

| Path | Exports | Purpose |
| --- | --- | --- |
| `src/lib/data/types.ts` | `SaveProgressInput`, `AddTaskInput`, `EditTaskInput`, `UpdateProfileInput`, `DrtStoreState`, `DrtStoreActions`, `DrtContextValue` | Unified state and mutation contracts for both demo and authenticated modes. |
| `src/lib/data/useDrtStore.tsx` | `DrtProvider`, `useDrtStore` | React Context switching between `demoStore` and `supabaseStore`; handles 24h demo expiry, optimistic task reordering, immediate theme updates, and sign-out error propagation. |
| `src/lib/data/demoStore.ts` | `DEMO_DURATION_MS`, `DemoInternalData`, `rebuildDemoHistory`, `createInitialDemoData`, `applyDemoSaveProgress`, `applyDemoAddTask`, `applyDemoEditTask`, `applyDemoDeleteTasks`, `applyDemoReorderTasks`, `applyDemoUpdateProfile`, `applyDemoChangeTheme`, `applyDemoChangeRefreshTime`, `applyDemoDeleteAllData` | Isolated in-memory interactive demo reducers. Never touches `localStorage`, `sessionStorage`, or Supabase. |
| `src/lib/data/supabaseStore.ts` | `loadSupabaseDrtState`, `supabaseSaveProgress`, `supabaseAddTask`, `supabaseEditTask`, `supabaseDeleteTasks`, `supabaseReorderTasks`, `supabaseUpdateProfile`, `supabaseChangeTheme`, `supabaseChangeRefreshTime`, `supabaseDeleteAllUserData` | Authenticated persistence layer combining RLS-protected PostgREST/Storage calls with Edge Functions. Checks every mutation `error` return explicitly. |

---

## 5. Pure Domain Rules (`src/lib/rules/`)

| Path | Exports | Purpose |
| --- | --- | --- |
| `src/lib/rules/calculations.ts` | `TaskCalculationResult`, `formatDisplayNumber`, `calculateOwnPercentage`, `calculateTaskResult`, `calculateOverallPerformance`, `requiresLargeEntryConfirmation`, `getActiveSubtasksForDate`, `isTaskActiveOnDate` | Uncapped percentage, marks (`% / 10`), subtask averaging, overall daily average, and `>300%`/`>24h` confirmation rules. |
| `src/lib/rules/dates.ts` | `MonthlyPeriod`, `isValidIsoDate`, `parseIsoDate`, `formatUtcDate`, `daysInMonth`, `addDays`, `enumerateDates`, `getWallClockInTimezone`, `getEffectiveRefreshMinutes`, `getCurrentTrackingDate`, `generateMonthlyPeriods`, `formatMinutesAsClock`, `formatDateShort`, `formatDateLong`, `detectDeviceTimezone` | Timezone-aware tracking date calculations, refresh-time rollover, and monthly period anchoring. |
| `src/lib/rules/statistics.ts` | `PlottedPoint`, `PlottedSeries`, `computeZeroRuleSeries`, `sliceSeriesToWindow`, `computeYAxisTicks`, `validateCustomDateRange` | Consecutive-zero graphing rule, unfinished-day exclusion, dynamic Y-axis ticks (step 10, negative support), and custom date range validation. |
| `src/lib/rules/validation.ts` | `validateUsername`, `validateEmail`, `validatePassword`, `validateTaskInput`, `validateProgressEntry` | Input validation shared by auth, task, and progress forms. |
| `src/lib/rules/export.ts` | `DrtJsonExport`, `buildJsonExport`, `buildCsvExport` | Complete JSON/CSV export builders with CSV formula injection neutralization (`CWE-1236`). |

---

## 6. UI Components (`src/components/`)

### Auth (`src/components/auth/`)
| Path | Exports | Purpose |
| --- | --- | --- |
| `LoginPage.tsx` | `LoginPage` | Normal user login, View Only entry, Create Account & Owner Login links. |
| `RegisterPage.tsx` | `RegisterPage` | Public normal-user registration (`auth-register`, no role sent). |
| `OwnerLoginPage.tsx` | `OwnerLoginPage` | Owner sign-in (`expectedRole: 'owner'`) and link to Owner Setup. |
| `OwnerSetupPage.tsx` | `OwnerSetupPage` | One-time owner bootstrap UI checking `owner-setup` `status`. |
| `SetPasswordPage.tsx` | `SetPasswordPage` | Forced initial password update and email recovery password form. |
| `FirstLoginOnboarding.tsx` | `FirstLoginOnboarding` | One-time post-login profile setup screen. |

### Layout (`src/components/layout/`)
| Path | Exports | Purpose |
| --- | --- | --- |
| `AppShell.tsx` | `AppShell` | Responsive workspace wrapper with View Only banner. |
| `Sidebar.tsx` | `NAV_ITEMS`, `Sidebar` | Memoized desktop navigation sidebar and logout confirm dialog. |
| `MobileNav.tsx` | `MobileNav` | Memoized sticky mobile top header and accessible `<dialog>` navigation drawer. |

### Feature Pages & Modals
| Path | Exports | Purpose |
| --- | --- | --- |
| `dashboard/DashboardPage.tsx` | `DashboardPage` | Profile card, daily stats, and replayable Today's Progression donut chart. |
| `tasks/TasksPage.tsx` | `TasksPage` | Tasks tab with single shared centered `Save Progress` button, dirty tracking, and large-entry confirm dialog. |
| `tasks/SortableTaskList.tsx` | `TaskDraft`, `SortableTaskList` | `@dnd-kit` sortable wrapper managing task drag-and-drop order. |
| `tasks/TaskCard.tsx` | `TaskCard` | Memoized task progress card with live preview and subtask checkboxes (no per-card save button). |
| `performance/PerformancePage.tsx` | `PerformancePage` | Horizontally scrollable task cards with replayable `CircularProgress` rings. |
| `history/HistoryPage.tsx` | `HistoryPage` | Read-only chronological history list including empty days. |
| `history/HistoryDetailModal.tsx` | `HistoryDetailModal` | Per-day task breakdown and summary donut modal. |
| `history/HistoryGraphModal.tsx` | `HistoryGraphModal` | Per-date comparison chart modal. |
| `statistics/StatisticsPage.tsx` | `StatisticsPage` | Monthly graph selector, custom range modal, Main Graph, and task comparison charts. |
| `statistics/PerformanceLineChart.tsx` | `PerformanceLineChart` | Memoized SVG line chart with clip-path reveal, dash patterns, markers, and negative Y support. |
| `settings/SettingsPage.tsx` | `SettingsPage` | Settings container mounting all setting sections (including owner-only account management). |
| `settings/TaskSettingsSection.tsx` | `TaskSettingsSection` | Add/Edit/Delete tasks and subtasks; task-type change confirmation preserving past history. |
| `settings/EditDashboardModal.tsx` | `EditDashboardSection` | Profile username, bio, and avatar editor. |
| `settings/ThemeSettingsSection.tsx` | `ThemeSettingsSection` | Six-theme picker. |
| `settings/RefreshTimeSection.tsx` | `RefreshTimeSection` | Schedules next-day refresh time change. |
| `settings/DeleteDataSection.tsx` | `DeleteDataSection` | CSV/JSON export buttons and confirmed Delete All Data action. |
| `settings/OwnerAccountsSection.tsx` | `OwnerAccountsSection` | Owner-only account list (metadata only), create account, enable/disable, and reset email controls. |

### Shared UI Primitives (`src/components/ui/`)
| Path | Exports | Purpose |
| --- | --- | --- |
| `DrtLogo.tsx` | `DrtLogo` | Static official DRT SVG logo independent of loader CSS. |
| `LogoLoader.tsx` | `LogoLoader` | Sequential animated splash/auth loader (`arc → tick → 3.2s DRT title`). |
| `Button.tsx` | `Button` | Accessible button with universal sliding darker-shade loading animation. |
| `CircularProgress.tsx` | `CircularProgress` | Memoized animated circular/donut chart with overflow arc (`>100%`). |
| `ConfirmDialog.tsx` | `ConfirmDialog` | Confirmation dialog with specific action labels and loading state. |
| `Modal.tsx` | `Modal` | Reusable accessible modal overlay. |
| `Toast.tsx` | `ToastMessage`, `ToastContainer` | Dismissible notification banners. |
| `AvatarPicker.tsx` | `AvatarPicker` | Avatar image picker/remover restricted to JPEG, PNG, WebP, and GIF (5 MB limit) plus optional camera capture. |

---

## 7. Supabase Edge Functions & Migrations (`supabase/`)

| Path | Purpose |
| --- | --- |
| `supabase/config.toml` | Local Supabase project configuration. |
| `supabase/functions/_shared/cors.ts` | Strict origin allowlist, `getTrustedAppOrigin`, CORS & security headers. |
| `supabase/functions/_shared/supabaseAdmin.ts` | Admin/anon clients, `requireActiveUser`, `constantTimeEqual`, `getClientIp`, `isValidTimezone`, `safeServerError`, atomic rate limit RPC wrapper. |
| `supabase/functions/_shared/rules.ts` | Server-side mirror of calculation and tracking-date rules. |
| `supabase/functions/auth-register/index.ts` | Public registration (`role: 'user'` hardcoded). |
| `supabase/functions/auth-login/index.ts` | Username-based normal/owner login with dual-key rate limiting. |
| `supabase/functions/owner-setup/index.ts` | HTTPS, rate-limited, constant-time, one-time owner initialization. |
| `supabase/functions/admin-users/index.ts` | Owner-only account management (`list`, `create`, `set_status`, `send_reset`). |
| `supabase/functions/save-progress/index.ts` | Server-authoritative task progress save & daily performance aggregation. |
| `supabase/functions/sync-history/index.ts` | Refresh-time promotion, missed-day backfill, snapshot sync, `clear_today_own_entry`. |
| `supabase/functions/profile-update/index.ts` | Profile updates with avatar path-traversal protection. |
| `supabase/functions/delete-user-data/index.ts` | Scoped deletion of caller's tasks/history preserving account/preferences. |
| `supabase/migrations/20261208000001_initial_schema.sql` | Creates all 11 tables, constraints, indexes (`profiles_single_owner_idx`), and `set_updated_at()` triggers. |
| `supabase/migrations/20261208000002_rls_and_storage.sql` | Enables RLS on all tables, configures per-user policies, creates private `avatars` bucket and storage policies. |
| `supabase/migrations/20261223000001_preserve_task_history_on_delete.sql` | Revokes `DELETE` on `tasks` from `authenticated`; switches `task_progress`/`task_snapshots` FKs to `ON DELETE RESTRICT`. |
| `supabase/migrations/20261229000001_security_hardening.sql` | Revokes all `anon` grants, revokes `TRUNCATE`/`TRIGGER`/`REFERENCES` from `authenticated`, revokes public `EXECUTE` on internal functions, creates `service_role`-only `increment_rate_limit()` RPC. |
| `supabase/migrations/20261229000002_fk_covering_indexes.sql` | Adds covering indexes `task_progress_daily_progress_id_idx` and `task_snapshots_task_id_idx` resolving Supabase Performance Advisor FK notices. |

---

## 8. Tests (`tests/`) & Public Assets (`public/`)

| Path | Purpose |
| --- | --- |
| `tests/setup.ts` | Vitest / Testing Library DOM setup (`jest-dom`). |
| `tests/demo/demoStore.test.ts` | Tests in-memory demo store isolation, mutations, and reset. |
| `tests/rules/calculations.test.ts` | Tests task types, subtasks, uncapped marks/overall %, and `>300%`/`>24h` rules. |
| `tests/rules/dates.test.ts` | Tests timezone wall-clock dates, refresh rollovers, and monthly periods. |
| `tests/rules/export.test.ts` | Tests JSON/CSV exports, comma escaping, empty days, and CSV formula injection neutralization. |
| `tests/rules/sharedSync.test.ts` | Verifies Edge Function `_shared/rules.ts` stays in sync with `src/lib/rules/`. |
| `tests/rules/statistics.test.ts` | Tests consecutive-zero rule, unfinished-day exclusion, Y-axis ticks, and custom range validation. |
| `tests/rules/validationAndThemes.test.ts` | Tests input validators and 6-theme definitions. |
| `tests/security/rlsAndPrivacy.test.ts` | Structural security tests for secret isolation, RLS, Edge Function hardening, DB grants, and `.gitignore`. |
| `tests/ui/appFlows.test.tsx` | End-to-end UI flow tests with mocked Supabase client covering login, register, demo, tasks, history, statistics, settings, task-type changes, and sidebar exit confirm. |
| `public/manifest.webmanifest` | PWA manifest. |
| `public/sw.js` | Static app-shell service worker (`drt-app-shell-v4`). |
| `public/icons/icon.svg` | Canonical DRT vector logo artwork. |
| `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable.png` | PWA icon bitmaps. |
