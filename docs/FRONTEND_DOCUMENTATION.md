# Daily Routine Tracker (DRT) — Frontend Documentation

**Developer:** GMS  
**Copyright:** © 2026 GMS — Proprietary / All Rights Reserved

---

## 1. Entry Point & Routing (`src/main.tsx`, `src/App.tsx`)

- `src/main.tsx` mounts `<App />` inside `React.StrictMode`, imports `src/styles/themes.css` and `src/index.css`, and registers `/sw.js` in production mode.
- `src/App.tsx` owns:
  - Client-side route state (`PublicRoute`: `/login`, `/owner-login`, `/owner-setup`, `/register`, `/set-password`, `/demo`) synchronized with `window.history.pushState` and `popstate`.
  - Session lifecycle state: `checkingSession`, `authenticating`, `authBootComplete`, `sessionMode` (`'none' | 'demo' | 'auth'`).
  - Full-screen `<LogoLoader />` displayed strictly during `checkingSession || authenticating || (sessionMode === 'auth' && !authBootComplete)`.
  - Toast notification queue (`toastTimersRef`) with explicit timer cleanup on dismiss and unmount.
  - `WorkspaceRouter`, which handles loading, error recovery (`Retry` / `Back to Sign In`), forced initial password change (`mustChangePassword`), first-login onboarding (`!onboardingCompleted`), and section switching with `sectionVisitKey`.

---

## 2. State Management (`src/lib/data/`)

All UI pages read and mutate state exclusively through `useDrtStore()` (`src/lib/data/useDrtStore.tsx`).

| File | Responsibility |
| --- | --- |
| `src/lib/data/types.ts` | Shared TypeScript interfaces: `SaveProgressInput`, `AddTaskInput`, `EditTaskInput`, `UpdateProfileInput`, `DrtStoreState`, `DrtStoreActions`, `DrtContextValue`. |
| `src/lib/data/useDrtStore.tsx` | Context provider switching seamlessly between `demoStore` (`mode === 'demo'`) and `supabaseStore` (`mode === 'auth'`). Manages 24-hour in-memory demo expiry check (`30_000ms` interval), optimistic task reordering, immediate theme application, and logout error propagation. |
| `src/lib/data/demoStore.ts` | Pure in-memory state reducers with realistic sample tasks, subtasks, and multi-day history. Zero `localStorage`, zero `sessionStorage`, zero Supabase calls. |
| `src/lib/data/supabaseStore.ts` | Authenticated backend adapter. Syncs history via `sync-history`, loads RLS-scoped tables in parallel via `Promise.all`, generates 1-hour signed URLs for private avatars, executes task/subtask CRUD (verifying every Supabase `error` return), and invokes Edge Functions (`save-progress`, `profile-update`, `delete-user-data`). |

---

## 3. Major Pages

### Auth Pages (`src/components/auth/`)
- **`LoginPage.tsx` (`/login`):** Normal user login calling `auth-login` with `expectedRole: 'user'`. Displays static `<DrtLogo />` and `DRT` reveal title, password visibility toggle, inline validation errors, and buttons for **View Only (Interactive Demo)**, **Create Account**, and **Owner Login**. Contains zero invitation UI.
- **`RegisterPage.tsx` (`/register`):** Public normal-user sign-up (`username`, `email`, `password`, `confirmPassword`). Validates client-side and calls `auth-register` **without sending any role**.
- **`OwnerLoginPage.tsx` (`/owner-login`):** Dedicated owner sign-in calling `auth-login` with `expectedRole: 'owner'`. Links back to `/login` and `/owner-setup`.
- **`OwnerSetupPage.tsx` (`/owner-setup`):** Checks owner existence via `owner-setup` (`action: 'status'`). Renders one-time initialization form only if no owner exists.
- **`SetPasswordPage.tsx` (`/set-password`):** Updates the authenticated user's password via `supabase.auth.updateUser({ password })` and clears `must_change_password` via `profile-update`. Handles both forced initial password change and email recovery links.
- **`FirstLoginOnboarding.tsx`:** Shown once when `profile.onboardingCompleted === false`. Collects optional bio/avatar and marks onboarding complete via `profile-update`.

### Workspace Pages
- **`DashboardPage.tsx` (`dashboard`):** Displays profile summary card (avatar/initials, username, bio), active tasks count, saved tasks count, average marks, and Today's Progression `CircularProgress` donut chart. Replays chart animation on every visit (`visitKey`).
- **`TasksPage.tsx` (`task`):** Displays active tasks in `SortableTaskList` (drag-and-drop powered by `@dnd-kit`). Each `TaskCard` provides live preview completion/marks without per-card save buttons. **One shared centered `Save Progress` button** sits at the bottom of the page, collects only dirty (modified) tasks, validates every changed entry, triggers `ConfirmDialog` for entries `>300%` or `>24 hours`, saves sequentially, and preserves unsaved drafts for any task that fails.
- **`PerformancePage.tsx` (`overall-performance`):** Horizontally scrollable cards displaying each active task's `CircularProgress` ring, uncapped percentage, and marks. Replays chart animations on every visit.
- **`HistoryPage.tsx` (`history`):** Lists every calendar day from `firstLoginDate` through `currentTrackingDate`, displaying `"No tasks were added on this date."` for empty days. Includes `HistoryDetailModal` (per-day task breakdown + donut chart) and `HistoryGraphModal` (per-date comparison line chart).
- **`StatisticsPage.tsx` (`statistic`):** Anchored monthly graph periods (`Graph 1`, `Graph 2`, …), custom date range modal, Main Graph (`average marks` across active tasks), and multi-task comparison charts rendered with `PerformanceLineChart`. Excludes the unfinished current day from completed-day zero-rule penalties.
- **`SettingsPage.tsx` (`setting`):** Hosts:
  - `TaskSettingsSection.tsx` (Add/Edit/Delete tasks and subtasks, task-type change confirmation preserving past history)
  - `EditDashboardModal.tsx` (exports `EditDashboardSection`: username, bio, `AvatarPicker`)
  - `ThemeSettingsSection.tsx` (6-theme selector)
  - `RefreshTimeSection.tsx` (schedules daily reset time effective next day)
  - `DeleteDataSection.tsx` (CSV/JSON export and Delete All Data confirmation)
  - Password change button (authenticated mode)
  - `OwnerAccountsSection.tsx` (owner-only: list minimal user metadata, create account via email setup link, enable/disable, send password reset email)

---

## 4. Layout & Reusable UI Components

### Layout (`src/components/layout/`)
- **`AppShell.tsx`:** Coordinates responsive desktop `Sidebar` and mobile `MobileNav`, View Only banner, and main content container.
- **`Sidebar.tsx`:** Exports `NAV_ITEMS` and memoized desktop navigation sidebar with logout confirmation dialog (`Logout`).
- **`MobileNav.tsx`:** Memoized sticky mobile top header bar with accessible `<dialog>` slide-out navigation drawer and logout/reset controls.

### UI Primitives (`src/components/ui/`)
- **`DrtLogo.tsx`:** Pure static SVG logo matching `public/icons/icon.svg` exactly (`#047857`, `#E8F5EC`, `#39FF88`, `#FFFFFF`), independent of loader CSS.
- **`LogoLoader.tsx`:** Full-screen loading overlay with exact sequential entrance:
  1. Circular neon-green arc draws (`0–1000ms`)
  2. White tick draws (`1000–1550ms`)
  3. `DRT` title reveals smoothly beneath the logo (`1550–4750ms`, 3.2s duration)
- **`Button.tsx`:** Supports `primary`, `secondary`, `outline`, `danger`, and `ghost` variants. When `loading={true}`, applies `.drt-btn-loading` — a continuous left-to-right darker-shade animated layer behind stationary, centered text (zero spinners). Disables duplicate clicks and sets `aria-busy="true"`.
- **`ConfirmDialog.tsx`:** Accessible confirmation modal using explicit action labels (`Logout`, `Delete Task`, `Delete Subtask`, `Delete All Data`, `Save Anyway`).
- **`CircularProgress.tsx`:** Memoized SVG donut/ring chart animating from `0%` to the exact target angle (`1350ms` ease-out) with a secondary overflow arc for values `>100%` (`1200ms`, `320ms` delay). Replays on `visitKey` or value change.
- **`Modal.tsx`:** Accessible overlay modal dialog with backdrop dismiss and Escape key handling.
- **`Toast.tsx`:** Toast message container (`info`, `success`, `error`).
- **`AvatarPicker.tsx`:** Image upload/removal control supporting JPEG, PNG, WebP, and GIF (client-side preview + upload to private `avatars` bucket).

### Chart Component (`src/components/statistics/PerformanceLineChart.tsx`)
- Memoized responsive SVG line chart with left-to-right CSS `clip-path` entrance (`1400ms` ease-out), staggered point markers (`0–1050ms`), distinct dash patterns and marker shapes per series, dynamic Y-axis ticks stepping by 10 (supporting negative values and uncapped highs), and a zero reference line. Respects `prefers-reduced-motion`.

---

## 5. Theme System (`src/lib/themes.ts`, `src/styles/themes.css`)

DRT defines six CSS-variable themes (no blue, violet, or purple primary accents):
1. `neon-developer` — Neon Developer
2. `white` — White (default)
3. `amber-charcoal` — Amber and Charcoal
4. `sage-forest` — Sage and Forest Green
5. `terracotta` — Terracotta
6. `monochrome` — Monochrome

`applyThemeToDocument(themeId)` sets `data-theme` on `document.documentElement`.

---

## 6. Validation & Export Utilities

- **`src/lib/rules/validation.ts`:** Validates username (`1–64` chars, Unicode/emoji supported), email syntax, password length (`8–128` chars), task name (`1–120` chars), positive target values, subtask titles (`1–160` chars), and non-negative progress entries.
- **`src/lib/rules/export.ts`:**
  - `buildJsonExport`: Generates structured JSON containing profile metadata, tasks, subtasks, and daily history.
  - `buildCsvExport`: Generates RFC-4180-escaped CSV with empty-day indicators and **CSV formula injection neutralization** (prefixes leading `=`, `+`, `-`, `@`, `\t`, `\r` in non-numeric strings with `'`).

---

## 7. Performance & Accessibility Notes

- **Memoization:** `CircularProgress`, `PerformanceLineChart`, `TaskCard`, `Sidebar`, and `MobileNav` use `React.memo`; derived lists and dirty checks use `useMemo`/`useCallback`.
- **Bundle Splitting:** Rollup separates `supabase-vendor`, `dnd-vendor`, and `icons-vendor`.
- **Reduced Motion:** `src/index.css` disables/minimizes animations under `@media (prefers-reduced-motion: reduce)`.
- **Error Handling:** Network failures in `callEdgeFunction` produce clear user-facing messages (`EdgeFunctionError` with status `0`). Forms display `role="alert"` inline feedback and restore buttons cleanly after success or failure.
