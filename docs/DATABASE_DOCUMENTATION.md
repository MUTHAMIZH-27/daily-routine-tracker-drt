# Daily Routine Tracker (DRT) — Database Documentation

**Engine:** PostgreSQL 17 (`17.12.0.002`) on Supabase (`zpeaxhunsevkngtkshqx`)  
**Migrations:**
1. `supabase/migrations/20261208000001_initial_schema.sql` *(applied live; predates MCP migration tracking)*
2. `supabase/migrations/20261208000002_rls_and_storage.sql` *(applied live; predates MCP migration tracking)*
3. `supabase/migrations/20261223000001_preserve_task_history_on_delete.sql` *(applied live; `confdeltype='r'` verified on `task_progress` & `task_snapshots`; predates MCP tracking)*
4. `supabase/migrations/20261229000001_security_hardening.sql` *(tracked as `20261229075442`)*
5. `supabase/migrations/20261229000002_fk_covering_indexes.sql` *(tracked as `20261229094123`)*

> **Migration Tracking Note (Verified Dec 30, 2026):** `list_migrations` records only the last 2 versions (`20261229075442`, `20261229094123`). All schema objects from the 3 earlier local SQL files (11 RLS-enabled tables, `profiles_single_owner_idx`, `ON DELETE RESTRICT` foreign keys, `task_progress_daily_progress_id_idx`, `task_snapshots_task_id_idx`) are confirmed present live. This is a **historical tracking inconsistency**, not schema drift. Never reset production or fabricate migration rows solely to alter tracking output.

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    auth_users ||--|| profiles : "id"
    auth_users ||--o| theme_preferences : "user_id"
    auth_users ||--o| refresh_preferences : "user_id"
    auth_users ||--o{ tasks : "user_id"
    tasks ||--o{ subtasks : "task_id"
    auth_users ||--o{ daily_progress : "user_id"
    daily_progress ||--o{ task_progress : "daily_progress_id"
    tasks ||--o{ task_progress : "task_id (RESTRICT)"
    tasks ||--o{ task_snapshots : "task_id (RESTRICT)"
    auth_users ||--o{ daily_performance : "user_id"
    auth_users ||--o{ invitations : "created_by (legacy empty)"
```

---

## 2. Tables, Columns, Keys & Constraints

### 2.1 `public.profiles`
- **Columns:** `id` (`uuid`, PK → `auth.users(id) ON DELETE CASCADE`), `username` (`text`, NOT NULL, `1–64` trimmed chars), `email` (`text`, NOT NULL), `bio` (`text`, default `''`, `≤ 500` chars), `avatar_path` (`text`, nullable), `role` (`text`, `'owner' | 'user'`, default `'user'`), `status` (`text`, `'active' | 'disabled'`, default `'active'`), `first_login_date` (`date`, NOT NULL), `timezone` (`text`, default `'UTC'`), `onboarding_completed` (`boolean`, default `false`), `must_change_password` (`boolean`, default `false`), `created_at` (`timestamptz`), `updated_at` (`timestamptz`).
- **Indexes:** `profiles_pkey`, `profiles_username_unique_idx` (`lower(btrim(username))`), `profiles_email_unique_idx` (`lower(btrim(email))`), **`profiles_single_owner_idx`** (`UNIQUE (role) WHERE role = 'owner'`).
- **Triggers:** `profiles_updated_at` → `public.set_updated_at()`.

### 2.2 `public.tasks`
- **Columns:** `id` (`uuid`, PK), `user_id` (`uuid`, FK → `auth.users ON DELETE CASCADE`), `name` (`text`, `1–120` trimmed chars), `task_type` (`'target_time' | 'target_count' | 'checkbox'`), `target_value` (`numeric(12,4)`, `> 0`), `sort_order` (`integer`, default `0`), `created_date` (`date`), `deleted_date` (`date`, nullable, `>= created_date`), `created_at`, `updated_at`.
- **Indexes:** `tasks_pkey`, `tasks_user_order_idx (user_id, deleted_date, sort_order, created_at)`.
- **Triggers:** `tasks_updated_at` → `public.set_updated_at()`.
- **Deletion rule:** Soft-deleted via `deleted_date`. `DELETE` privilege is revoked from `authenticated`, and child foreign keys use `ON DELETE RESTRICT`.

### 2.3 `public.subtasks`
- **Columns:** `id` (`uuid`, PK), `task_id` (`uuid`, FK → `tasks ON DELETE CASCADE`), `user_id` (`uuid`, FK → `auth.users ON DELETE CASCADE`), `title` (`text`, `1–160` trimmed chars), `sort_order` (`integer`), `created_date` (`date`), `deleted_date` (`date`, nullable), `created_at`.
- **Indexes:** `subtasks_pkey`, `subtasks_task_order_idx`, `subtasks_user_idx`.

### 2.4 `public.daily_progress`
- **Columns:** `id` (`uuid`, PK), `user_id` (`uuid`, FK → `auth.users ON DELETE CASCADE`), `tracking_date` (`date`), `is_backfilled` (`boolean`, default `false`), `created_at`, `updated_at`.
- **Unique:** `(user_id, tracking_date)`.
- **Indexes:** `daily_progress_pkey`, `daily_progress_user_date_idx`, `daily_progress_user_id_tracking_date_key`.
- **Triggers:** `daily_progress_updated_at` → `public.set_updated_at()`.

### 2.5 `public.task_progress`
- **Columns:** `id` (`uuid`, PK), `daily_progress_id` (`uuid`, FK → `daily_progress ON DELETE CASCADE`), `user_id` (`uuid`, FK → `auth.users ON DELETE CASCADE`), `tracking_date` (`date`), `task_id` (`uuid`, FK → `tasks ON DELETE RESTRICT`), `own_value` (`numeric(12,4)`, `>= 0`), `subtask_states` (`jsonb`, default `'{}'`), `own_percentage` (`double precision`), `final_percentage` (`double precision`), `marks` (`double precision`), `saved_at` (`timestamptz`).
- **Unique:** `(user_id, tracking_date, task_id)`.
- **Indexes:** `task_progress_pkey`, `task_progress_daily_progress_id_idx`, `task_progress_task_idx`, `task_progress_user_date_idx`, `task_progress_user_id_tracking_date_task_id_key`.

### 2.6 `public.task_snapshots`
- **Columns:** `id` (`uuid`, PK), `user_id` (`uuid`, FK → `auth.users ON DELETE CASCADE`), `tracking_date` (`date`), `task_id` (`uuid`, FK → `tasks ON DELETE RESTRICT`), `name` (`text`), `task_type` (`'target_time' | 'target_count' | 'checkbox'`), `target_value` (`numeric(12,4)`, `> 0`), `sort_order` (`integer`), `subtasks` (`jsonb`, default `'[]'`), `created_at`.
- **Unique:** `(user_id, tracking_date, task_id)`.
- **Indexes:** `task_snapshots_pkey`, `task_snapshots_task_id_idx`, `task_snapshots_user_date_idx`, `task_snapshots_user_id_tracking_date_task_id_key`.

### 2.7 `public.daily_performance`
- **Columns:** `id` (`uuid`, PK), `user_id` (`uuid`, FK → `auth.users ON DELETE CASCADE`), `tracking_date` (`date`), `overall_percentage` (`double precision`), `average_marks` (`double precision`), `task_count` (`integer`, `>= 0`), `updated_at`.
- **Unique:** `(user_id, tracking_date)`.
- **Indexes:** `daily_performance_pkey`, `daily_performance_user_date_idx`, `daily_performance_user_id_tracking_date_key`.
- **Triggers:** `daily_performance_updated_at` → `public.set_updated_at()`.

### 2.8 `public.theme_preferences`
- **Columns:** `user_id` (`uuid`, PK → `auth.users ON DELETE CASCADE`), `theme_id` (`'neon-developer' | 'white' | 'amber-charcoal' | 'sage-forest' | 'terracotta' | 'monochrome'`, default `'white'`), `updated_at`.
- **Triggers:** `theme_preferences_updated_at`.

### 2.9 `public.refresh_preferences`
- **Columns:** `user_id` (`uuid`, PK → `auth.users ON DELETE CASCADE`), `current_minutes` (`integer`, `0..1439`, default `0`), `pending_minutes` (`integer`, nullable, `0..1439`), `effective_from_date` (`date`, nullable), `updated_at`.
- **Triggers:** `refresh_preferences_updated_at`.

### 2.10 `public.invitations` *(Legacy Retained Empty)*
- **Columns:** `id` (`uuid`, PK), `created_by` (`uuid`, FK → `auth.users ON DELETE CASCADE`), `code_hash` (`text`, UNIQUE), `code_hint` (`text`), `max_uses` (`integer > 0`), `uses_count` (`integer >= 0`), `expires_at` (`timestamptz`), `revoked` (`boolean`), `created_at`.
- **Status:** Retained empty (`0` rows) to preserve schema history. Zero client grants, zero client RLS policies.

### 2.11 `public.auth_rate_limits`
- **Columns:** `key` (`text`, PK), `attempts` (`integer`, default `0`), `window_started_at` (`timestamptz`), `locked_until` (`timestamptz`, nullable).
- **Status:** Managed exclusively by Edge Functions via `service_role` and `public.increment_rate_limit()`. Zero client grants, zero client RLS policies.

---

## 3. Database Functions

| Function | Security | `search_path` | `anon` / `authenticated` / `public` EXECUTE | `service_role` EXECUTE | Purpose |
| --- | --- | --- | --- | --- | --- |
| `public.set_updated_at()` | `INVOKER` | `public` | **false** (revoked) | true | `BEFORE UPDATE` trigger helper keeping `updated_at` current. |
| `public.rls_auto_enable()` | `DEFINER` | `pg_catalog` | **false** (revoked) | true | Supabase event trigger (`ensure_rls`) auto-enabling RLS on new `public` tables. |
| `public.increment_rate_limit(p_key, p_max_attempts, p_window_minutes)` | `INVOKER` | `public` | **false** (revoked) | true | Atomic `INSERT ... ON CONFLICT DO UPDATE` rate-limit counter preventing race conditions. |

---

## 4. Grants & Row Level Security (RLS) Access Matrix

Every table in `public` has `rowsecurity = true`. **`anon` has zero privileges on all 11 tables.** `authenticated` has **zero `TRUNCATE`, `TRIGGER`, or `REFERENCES`** privileges on any table.

| Table | `anon` | `authenticated` Grants | RLS Policies (all `TO authenticated`, require `profiles.status = 'active'`) | Owner Override? |
| --- | --- | --- | --- | --- |
| `profiles` | None | `SELECT` | `SELECT` own row only (`auth.uid() = id AND status = 'active'`) | **No** |
| `tasks` | None | `SELECT, INSERT, UPDATE` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` own rows (`auth.uid() = user_id`) *(Note: hard `DELETE` blocked by missing grant)* | **No** |
| `subtasks` | None | `SELECT, INSERT, UPDATE, DELETE` | Own rows + parent task must belong to `auth.uid()` on `INSERT`/`UPDATE` | **No** |
| `daily_progress` | None | `SELECT` | `SELECT` own rows only | **No** |
| `task_progress` | None | `SELECT` | `SELECT` own rows only | **No** |
| `task_snapshots` | None | `SELECT` | `SELECT` own rows only | **No** |
| `daily_performance` | None | `SELECT` | `SELECT` own rows only | **No** |
| `theme_preferences` | None | `SELECT, INSERT, UPDATE, DELETE` *(no DELETE policy)* | `SELECT`, `INSERT`, `UPDATE` own row only | **No** |
| `refresh_preferences` | None | `SELECT, INSERT, UPDATE, DELETE` *(no DELETE policy)* | `SELECT`, `INSERT`, `UPDATE` own row only | **No** |
| `invitations` | None | None | None (server-only, legacy empty) | **No** |
| `auth_rate_limits` | None | None | None (server-only) | **No** |

---

## 5. Storage Bucket & Access Rules

- **Bucket:** `avatars` (`public: false`, `file_size_limit: 5242880` bytes / 5 MB, `allowed_mime_types: ['image/jpeg', 'image/png', 'image/webp', 'image/gif']`).
- **Policies on `storage.objects`:** `avatars_select_own_active`, `avatars_insert_own_active`, `avatars_update_own_active`, `avatars_delete_own_active` — all restricted to `authenticated`, `bucket_id = 'avatars'`, first path segment equal to `auth.uid()::text`, and active profile status.
- **Access URLs:** Frontend requests 1-hour signed URLs (`createSignedUrl(p.avatar_path, 3600)`).
