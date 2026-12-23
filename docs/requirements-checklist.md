# DRT Requirements Checklist

Derived from the **DRT Master Development Specification** (7 December 2026) and **DRT Implementation Plan** (updated with Vercel + GitHub + Supabase final hosting architecture).
Status legend: `[ ]` Pending · `[~]` In Progress · `[x]` Complete & Verified Locally · `[!]` Implemented, Needs Live Supabase / SMTP / Vercel Verification

---

## 1. Project Foundation & Architecture
- [x] Fresh directory (`f:\final drt`), fresh Git repository, `.gitignore` protecting secrets/env/private data
- [x] Stack: React 18 + TypeScript + Vite + Tailwind CSS + Supabase (Auth, PostgreSQL, Edge Functions, Storage, RLS) + Vercel config (`vercel.json`)
- [x] Readable, beginner-friendly TypeScript: simple types, centralized rules (`src/lib/rules/`), data adapter (`src/lib/data/`), no complex generics
- [x] Shared calculation and graph rules usable by both frontend and Supabase Edge Functions (`tests/rules/sharedSync.test.ts` verified)
- [x] Environment template `.env.example` with placeholders only (no secrets in repo)
- [x] PWA manifest (`manifest.webmanifest`), PNG/SVG icons (`icon-192.png`, `icon-512.png`, `icon-maskable.png`, `icon.svg`), service worker caching app shell/assets only (never private or demo data)

## 2. Authentication, Accounts & Security (Spec §3, §12, §14)
- [x] Three entry experiences: Owner Login (`/owner-login`), Normal User Login (`/login`), View Only (`/demo`)
- [!] Separate Owner Login page (`OwnerLoginPage.tsx` + `auth-login` Edge Function validating `role = 'owner'`) — needs live Supabase deployment
- [!] Normal User Login page (`LoginPage.tsx` + `auth-login` Edge Function, generic error messages, rate-limited via `auth_rate_limits`) — needs live Supabase deployment
- [!] Server resolves username -> account email privately via `auth-login` Edge Function without exposing email addresses — needs live Supabase deployment
- [!] Unique email per account enforced in DB (`profiles_email_unique_idx`) and Auth — needs live Supabase deployment
- [!] Secure initial owner setup (`OwnerSetupPage.tsx` + `owner-setup` Edge Function using `OWNER_BOOTSTRAP_SECRET` + forced password change on first login) — needs live Supabase deployment
- [!] Owner-created account (`OwnerAccountsSection.tsx` + `admin-users` Edge Function emailing single-use setup link via `inviteUserByEmail`) — needs live Supabase + SMTP
- [!] Invitation self-registration (`RegisterPage.tsx` + `invitations` Edge Function + email verification) — needs live Supabase + SMTP
- [!] First-login onboarding (`FirstLoginOnboarding.tsx`: optional profile picture, bio, initial tasks, Skip, locked timezone) — needs live Supabase session
- [!] Persistent authenticated sessions (`supabase.auth` session handling in `App.tsx`) — needs live Supabase session
- [x] Unique usernames (supporting Unicode, different scripts, emojis) validated in `validation.ts` & DB index
- [!] Owner account management (`OwnerAccountsSection.tsx` + `admin-users`): shows ONLY username, email, account status, creation date — needs live Supabase deployment
- [!] Owner actions: create account, disable/enable account, trigger password reset email (never sees password or reset link, cannot change user email) — needs live Supabase + SMTP
- [!] Disabled account blocked from signing in, using reset links, or accessing data (Auth ban + RLS status check in `20261208000002_rls_and_storage.sql`) — structurally verified in `rlsAndPrivacy.test.ts`; needs live Supabase verification
- [!] Owner is a full DRT user (Dashboard, Task, Overall Performance, History, Statistic, Settings, plus owner controls & Share Link) — needs live Supabase session
- [x] Strict privacy via PostgreSQL RLS verified structurally in `tests/security/rlsAndPrivacy.test.ts` (no owner override on private tables, direct writes revoked on progress/snapshots/profiles)
- [x] Service-role key exists ONLY in Edge Function environment, never in frontend code (`tests/security/rlsAndPrivacy.test.ts` verified)

## 3. View Only Demo Mode (Spec §3.4)
- [x] Accessible directly from login screen (`View Only (Interactive Demo)`) and `/demo` route without authentication
- [x] Preloaded realistic sample data: tasks & subtasks covering all 3 task types, varied completion values, daily progress, percentages, marks, historical records, main & task graphs, overall performance cards
- [x] Full interactivity in demo: add/edit/delete sample tasks & subtasks, change time/count/checkbox entries, reorder tasks, explore all 6 sections & themes
- [x] Immediate recalculation of marks, performance cards, dashboard donut, history, and graphs (verified in Vitest + live browser)
- [x] Strict isolation: zero Supabase network calls, zero `localStorage`, zero `sessionStorage` — in-memory state only (verified in `demoStore.test.ts` and `rlsAndPrivacy.test.ts`)
- [x] Demo session expires after 24 hours (`DEMO_DURATION_MS`); expiry, manual reset, or exit restores original sample data

## 4. Layout & Navigation (Spec §4, §13)
- [x] Left sidebar on desktop in exact order: `Dashboard`, `Task`, `Overall Performance`, `History`, `Statistic`, `Setting`
- [x] Exact footer text at bottom of sidebar and mobile drawer: `DEVELOPED BY GMS ✨`
- [x] NO Local Mode indicator anywhere (verified in Vitest + live browser)
- [x] Clear active section indicator (`aria-current="page"`)
- [x] Responsive mobile navigation menu (`MobileNav.tsx`) on small screens; zero horizontal page overflow (verified at `390×844` in Chrome)
- [x] Adapted layouts for desktop (`1280×800`), tablet, and mobile (`390×844`) screens

## 5. Dashboard (Spec §5)
- [x] User profile display: profile picture, username (Unicode/emojis), bio
- [x] Today's progression: circular donut chart (`CircularProgress.tsx`) of today's overall completion %
- [x] Formula: `Overall Performance = sum(all active task completion %) / number of active tasks`
- [x] Untouched active tasks count as 0%; parent with subtasks enters average once using its final completion %
- [x] Never capped at 100% (e.g. 90, 80, 100, 110, 150 -> 106%, verified in `calculations.test.ts`)
- [x] Empty task list handled safely without division by zero
- [x] Donut updates immediately when saved daily progress changes (verified in Vitest + live browser)

## 6. Task Management (Spec §6)
- [x] Task cards show: task name, type, target, actual completion, completion %, marks, and `Save Progress` button (no individual Edit button on card)
- [x] Three task types verified (`Target Time`, `Target Count`, `Check Box`)
- [x] Universal marking: `marks = completionPercentage / 10`, uncapped
- [x] Subtasks: add, name, edit, delete any number of subtasks (done = 100%, not done = 0%)
- [x] Parent with subtasks keeps own completion control; displays subtasks
- [x] Parent formula: `final% = (parentOwn% + sum(subtask%)) / (1 + numSubtasks)`, `finalMarks = final% / 10`
- [x] Unrounded internal calculations; rounded to 2 decimals only for display (`formatDisplayNumber`)
- [x] Checkbox / subtask changes preview immediately, persisted only on `Save Progress`
- [x] Clear visual distinction between unsaved edits (`Unsaved changes`) and saved progress (`Saved`)
- [x] Confirmation dialog required when entry > 300% of target OR > 24 hours of time (verified in `calculations.test.ts` + `appFlows.test.tsx`)
- [!] Server-side Save Progress validation, tracking-day resolution, calculation, and atomic persistence (`supabase/functions/save-progress/index.ts`) — implemented & parity-tested; needs live Supabase deployment
- [x] Drag-and-drop ordering (`SortableTaskList.tsx` via `@dnd-kit`: mobile drag handles, pointer-following `DragOverlay`, room-making shifts, mouse + touch sensors, auto-scroll, persistent order)

## 7. Overall Performance (Spec §7)
- [x] Horizontally arranged task performance cards (`drt-hscroll`)
- [x] Each card shows: task name, completion %, marks, target, actual completion, circular progress indicator
- [x] Supports values > 100% (verified with `400%` / `40 marks` in `appFlows.test.tsx`)
- [x] Smooth mouse, touch, and keyboard-button horizontal scrolling; cards never shrink to squeeze onto one screen

## 8. History (Spec §8)
- [x] Lists every calendar date from first login date up to current tracking day, including dates with no tasks
- [!] Missed / unvisited dates backfilled via `sync-history` Edge Function (`supabase/functions/sync-history/index.ts`) — implemented; needs live Supabase verification
- [x] Clicking a date opens date details (`HistoryDetailModal.tsx`): date, overall performance donut, task cards with name, %, marks, parent own completion, each subtask's state, final result
- [x] Dates with no tasks show exact message: `"No tasks were added on this date."` (verified in Vitest + live browser)
- [x] Past dates are strictly read-only (enforced in UI + `save-progress` Edge Function + PostgreSQL privileges)
- [x] Historical task snapshots survive later task edits and deletions (verified in `demoStore.test.ts`)
- [x] `View Graph` button in date details opens `HistoryGraphModal.tsx`; closing returns to History (verified in Vitest + live browser)
- [x] No settings icon in History layout

## 9. Statistic & Graphs (Spec §9)
- [x] Main Graph daily value = `sum(marks of all active tasks) / number of active tasks` (0 if no tasks)
- [x] Individual Task Graph daily value = marks of selected task (active from creation date through deletion date inclusive)
- [x] X-axis: calendar dates across one monthly period; Graph 1 starts on first login date
- [x] Y-axis: steps of 10, dynamic min/max, extends below zero, no artificial maximum
- [x] Consecutive-zero rule verified in `statistics.test.ts` (Table 9.3, negative values, day-1 zero, unfinished today level, cross-boundary carryover)
- [x] Monthly periods anchored to first-login day-of-month verified in `dates.test.ts` (31 Jan -> 28 Feb -> 31 Mar -> 30 Apr, leap year Feb 29, zero gaps/overlaps)
- [x] Top left: `Graph 1`, `Graph 2`, ... with current clearly indicated
- [x] Top right: `Custom` button -> `Starting Date`, `Ending Date`, `Apply`, `Cancel`
- [x] Bottom: `All Tasks`, individual task buttons, `Cancel` (restores Main Graph)
- [x] Multi-task graphs distinguish series by labels AND line styles/marker shapes (`PerformanceLineChart.tsx`), not color alone

## 10. Themes & Visual Design (Spec §10)
- [x] Six exact themes with centralized CSS variable design tokens (no blue/violet/purple primary colors), verified in `validationAndThemes.test.ts` & live browser:
  1. Neon Developer (`#0B0F0C`, `#E8F5EC`, `#39FF88`, `#D4FF3F`)
  2. White (`#FFFFFF`, `#1C1917`, `#047857`, `#B45309`)
  3. Amber and Charcoal (`#1D1B19`, `#F7F1E6`, `#F5A524`, `#E76F2E`)
  4. Sage and Forest Green (`#F1F4EE`, `#1F2A22`, `#2F5D3A`, `#8AA67E`)
  5. Terracotta (`#FBF3EE`, `#3A241C`, `#A8472B`, `#D9895B`)
  6. Monochrome (`#FAFAFA`, `#111111`, `#111111`, `#6B6B6B`)
- [x] Theme change updates sidebar, cards, accents, text, borders, buttons, progress indicators, and charts immediately
- [!] Persisted per authenticated user in `theme_preferences` and restored on login — needs live Supabase verification

## 11. Settings (Spec §11)
- [x] **Delete Data**: offer CSV + JSON export before deletion; Yes/No permanent confirmation; deletes only user's tasks/subtasks/history/performance; preserves account, profile, theme, refresh time; dates since first login remain as empty days
- [x] **Task Settings**:
  - [x] `Add Task`: modal with name, type, target configuration, subtasks, Save Task
  - [x] `Delete Task`: checkboxes list; none selected -> `"Please select the task."`; otherwise confirm deletion; preserves saved history
  - [x] `Edit Task`: edit name/target/type/subtasks; past dates unchanged; today uses new target/subtasks; task-type change warns first then clears ONLY today's own entry
- [x] **Edit Dashboard**: edit username, bio, profile picture (`Remove Picture`, `Camera` with graceful fallback, `Choose from File Manager` with preview)
- [x] **Change Theme**: selector for all 6 themes, immediate preview + save
- [x] **Refreshing Time**: default 12:00 AM; change takes effect starting the following day; uses timezone saved at first login (verified in `dates.test.ts`)
- [x] **Export**: complete CSV and JSON export of tasks, subtasks, and history (verified in `export.test.ts`)
- [!] **Share Link & Owner Account Management (owner only)**: implemented in `ShareLinkSection.tsx`, `OwnerAccountsSection.tsx`, `invitations`, `admin-users` — needs live Supabase + SMTP verification
