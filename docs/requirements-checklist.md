# DRT Requirements Checklist

Derived from the **DRT Master Development Specification** (7 December 2026) and **DRT Implementation Plan**.
Status legend: `[ ]` Pending · `[~]` In Progress · `[x]` Complete & Verified · `[!]` Blocked / Needs External Config

---

## 1. Project Foundation & Architecture
- [ ] Fresh directory (`f:\final drt`), fresh Git repository, `.gitignore` protecting secrets/env/private data
- [ ] Stack: React + TypeScript + Vite + Tailwind CSS + Supabase (Auth, PostgreSQL, Edge Functions, Storage, RLS) + Netlify config
- [ ] Readable, beginner-friendly TypeScript: simple types, centralized rules (`src/lib/rules/`), data adapter (`src/lib/data/`), no complex generics
- [ ] Shared calculation and graph rules usable by both frontend and Supabase Edge Functions
- [ ] Environment template `.env.example` with placeholders only (no secrets in repo)
- [ ] PWA manifest (`manifest.webmanifest`), icons, service worker caching app shell/assets only (never private or demo data)

## 2. Authentication, Accounts & Security (Spec §3, §12, §14)
- [ ] Three entry experiences: Owner Login (`/owner-login`), Normal User Login (`/login`), View Only (`/demo`)
- [ ] Separate Owner Login page (username + password, server-validated for `role = 'owner'`)
- [ ] Normal User Login page (username + password, server-validated, generic error messages, rate-limited)
- [ ] Server resolves username -> account email privately via Edge Function without exposing email addresses
- [ ] Unique email per account (including owner) for setup and password recovery
- [ ] Secure initial owner setup (no hardcoded production password; one-time bootstrap/setup secret + forced password change on first login)
- [ ] Owner-created account: owner enters username + email -> user receives single-use expiring email link to set own password before first access (owner never sees password or link)
- [ ] Invitation self-registration (`/register`): validate invitation code/password -> user enters username, email, password -> email verification required
- [ ] First-login onboarding: optional profile picture, optional bio, optional initial tasks, with Skip; captures and saves device timezone permanently
- [ ] Persistent authenticated sessions across reloads; re-prompts after sign-out or cleared application data
- [ ] Unique usernames (supporting Unicode, different scripts, emojis); changeable in profile while staying unique
- [ ] Owner account management: shows ONLY username, email, account status, creation date
- [ ] Owner actions: create account, disable/enable account, trigger password reset email (never sees password or reset link, cannot change user email)
- [ ] Disabled account: blocked from signing in, using reset links, or accessing data (auth ban + RLS status check)
- [ ] Owner is a full DRT user (has Dashboard, Task, Overall Performance, History, Statistic, Settings, plus owner account controls & Share Link)
- [ ] Strict privacy via PostgreSQL RLS: owner CANNOT read or access any other user's tasks, subtasks, progress, history, statistics, theme, or refresh preferences (even via direct API requests)
- [ ] Service-role key exists ONLY in Edge Function environment, never in frontend code

## 3. View Only Demo Mode (Spec §3.4)
- [ ] Accessible directly from login screen without authentication
- [ ] Preloaded realistic sample data: tasks & subtasks covering all 3 task types, varied completion values, daily progress, percentages, marks, historical records, main & task graphs, overall performance cards
- [ ] Full interactivity in demo: add/edit/delete sample tasks & subtasks, change time/count/checkbox entries, reorder tasks, explore all 6 sections & themes
- [ ] Immediate recalculation of marks, performance cards, dashboard donut, history, and graphs
- [ ] Strict isolation: zero Supabase network calls, zero `localStorage`, zero `sessionStorage` — in-memory state only
- [ ] Demo session expires after 24 hours; expiry, manual reset, or session end restores original sample data

## 4. Layout & Navigation (Spec §4, §13)
- [ ] Left sidebar on desktop in exact order: `DASHBOARD`, `TASK`, `OVERALL PERFORMANCE`, `HISTORY`, `STATISTIC`, `SETTING`
- [ ] Exact footer text at bottom of sidebar: `DEVELOPED BY GMS ✨`
- [ ] NO Local Mode indicator anywhere
- [ ] Clear active section indicator
- [ ] Responsive mobile navigation menu on small screens; no horizontal page overflow
- [ ] Adapted layouts for desktop, laptop, tablet, Android, and iPhone-sized screens

## 5. Dashboard (Spec §5)
- [ ] User profile display: profile picture, username (Unicode/emojis), bio
- [ ] Today's progression: circular donut chart of today's overall completion %
- [ ] Formula: `Overall Performance = sum(all active task completion %) / number of active tasks`
- [ ] Untouched active tasks count as 0%; parent with subtasks enters average once using its final completion %
- [ ] Never capped at 100% (e.g. 90, 80, 100, 110, 150 -> 106%)
- [ ] Empty task list handled safely without division by zero
- [ ] Donut updates immediately when saved daily progress changes

## 6. Task Management (Spec §6)
- [ ] Task cards show: task name, type, target, actual completion, completion %, marks, and `Save Progress` button (no individual Edit button on card)
- [ ] Three task types:
  - [ ] Target Time: `actualTime / targetTime * 100`
  - [ ] Target Count: `actualCount / targetCount * 100`
  - [ ] Check Box: unchecked = `0%`, checked = `100%`
- [ ] Universal marking: `marks = completionPercentage / 10`, uncapped
- [ ] Subtasks: add, name, edit, delete any number of subtasks (done = 100%, not done = 0%)
- [ ] Parent with subtasks keeps own completion control; displays subtasks
- [ ] Parent formula: `final% = (parentOwn% + sum(subtask%)) / (1 + numSubtasks)`, `finalMarks = final% / 10`
- [ ] Unrounded internal calculations; round to 2 decimals only for display
- [ ] Checkbox / subtask changes preview immediately, persisted only on `Save Progress`
- [ ] Clear visual distinction between unsaved edits and saved progress
- [ ] Confirmation dialog required when entry > 300% of target OR > 24 hours of time
- [ ] Server-side Save Progress validation, tracking-day resolution, calculation, and atomic persistence (no duplicates; past dates rejected)
- [ ] Drag-and-drop ordering with mobile-friendly drag handles, pointer-following, room-making shifts, mouse + touch support, auto-scroll near top/bottom edges, persistent order across reload

## 7. Overall Performance (Spec §7)
- [ ] Horizontally arranged task performance cards
- [ ] Each card shows: task name, completion %, marks, target, actual completion, circular progress indicator (using final parent result for subtask parents)
- [ ] Supports values > 100%
- [ ] Smooth mouse and touch horizontal scrolling; cards never shrink to squeeze onto one screen

## 8. History (Spec §8)
- [ ] Lists every calendar date from first login date up to current tracking day, including dates with no tasks
- [ ] Missed / unvisited dates backfilled with active tasks at 0 (or empty if no tasks existed)
- [ ] Clicking a date opens date details: date, overall performance donut, task cards with name, %, marks, parent own completion, each subtask's state, final result
- [ ] Dates with no tasks show exact message: `"No tasks were added on this date."`
- [ ] Past dates are strictly read-only
- [ ] Historical task snapshots survive later task edits and deletions
- [ ] `View Graph` button in date details opens graph window for that date; closing returns to History
- [ ] No settings icon in History layout

## 9. Statistic & Graphs (Spec §9)
- [ ] Main Graph daily value = `sum(marks of all active tasks) / number of active tasks` (0 if no tasks)
- [ ] Individual Task Graph daily value = marks of selected task (active from creation date through deletion date inclusive)
- [ ] X-axis: calendar dates across one monthly period; Graph 1 starts on first login date
- [ ] Y-axis: steps of 10, dynamic min/max, extends below zero, no artificial maximum
- [ ] Consecutive-zero rule:
  - [ ] Day 1 zero of series -> plots at `0`
  - [ ] 1st consecutive zero after nonzero -> horizontal (previous plotted value)
  - [ ] 2nd consecutive zero -> drops 10 (`prev - 10`)
  - [ ] Each additional consecutive zero -> drops another 10
  - [ ] Nonzero day -> actual marks, streak resets
  - [ ] Never clamp negative values
  - [ ] Never penalize current unfinished tracking day (zero on today plots level with previous day)
  - [ ] Affects plotted values only; stored marks/averages unchanged
  - [ ] Plotted value & zero streak carry across monthly graph boundaries and custom ranges
- [ ] Monthly periods anchored to first-login day-of-month (handles short months e.g. Jan 31 -> Feb 28 -> Mar 31 -> Apr 30; no skipped/repeated dates; previous graphs accessible)
- [ ] Top left: `Graph 1`, `Graph 2`, ... with current clearly indicated
- [ ] Top right: `Custom` button -> `Starting Date`, `Ending Date`, `Apply`, `Cancel` (validated, zoomed-in dates with exact carried plotted values)
- [ ] Bottom: `All Tasks`, individual task buttons (all tasks existing during displayed period), `Cancel` (restores Main Graph)
- [ ] Multi-task graphs distinguish series by labels AND line styles (solid, dashed, dotted, etc.), not color alone

## 10. Themes & Visual Design (Spec §10)
- [ ] Six exact themes with centralized CSS variable design tokens (no blue/violet/purple primary colors):
  1. Neon Developer (`#0B0F0C`, `#E8F5EC`, `#39FF88`, `#D4FF3F`)
  2. White (`#FFFFFF`, `#1C1917`, `#047857`, `#B45309`)
  3. Amber and Charcoal (`#1D1B19`, `#F7F1E6`, `#F5A524`, `#E76F2E`)
  4. Sage and Forest Green (`#F1F4EE`, `#1F2A22`, `#2F5D3A`, `#8AA67E`)
  5. Terracotta (`#FBF3EE`, `#3A241C`, `#A8472B`, `#D9895B`)
  6. Monochrome (`#FAFAFA`, `#111111`, `#111111`, `#6B6B6B`)
- [ ] Theme change updates sidebar, cards, accents, text, borders, buttons, progress indicators, and charts
- [ ] Persisted per authenticated user and restored on login

## 11. Settings (Spec §11)
- [ ] **Delete Data**: offer CSV + JSON export before deletion; Yes/No permanent confirmation; deletes only signed-in user's tasks/subtasks/history/performance; preserves account, profile, theme, refresh time; dates since first login remain as empty days (zero rule applies)
- [ ] **Task Settings**:
  - [ ] `Add Task`: modal with name, type (Target Time / Target Count / Check Box), target configuration, subtasks, Save Task
  - [ ] `Delete Task`: checkboxes list; none selected -> `"Please select the task."`; otherwise confirm deletion; preserves saved history
  - [ ] `Edit Task`: list current tasks, edit name/target/type/subtasks; past dates unchanged; today uses new target/subtasks; task-type change warns first then clears ONLY today's own entry (keeps subtask states, other tasks, past records)
- [ ] **Edit Dashboard**: edit username (unique), bio, profile picture (`Remove Picture`, `Camera` with permission/capture/confirm/cancel & graceful fallback, `Choose from File Manager` with preview before saving)
- [ ] **Change Theme**: selector for all 6 themes, immediate preview + save
- [ ] **Refreshing Time**: default 12:00 AM; change takes effect starting the following day; uses timezone saved at first login (does not auto-shift during travel)
- [ ] **Export**: complete CSV and JSON export of tasks, subtasks, and history
- [ ] **Share Link (owner only)**: generate unique invitation password (hashed on server, never in URLs/frontend), optional expiry & usage limit, revoke invitations, share via WhatsApp, Telegram, Instagram (with copy link/invitation fallback), plus Owner Account Management panel
