import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../..');

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Security, Privacy & RLS Structural Verification (Spec §3.3, §12, §14)', () => {
  it('never exposes service-role secrets or hardcoded owner passwords in frontend source', () => {
    const srcDir = path.join(ROOT, 'src');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else files.push(full);
      }
    };
    walk(srcDir);

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content).not.toContain('SUPABASE_SERVICE_ROLE_KEY');
      expect(content).not.toContain('service_role');
      expect(content).not.toContain('OWNER_BOOTSTRAP_SECRET');
    }
  });

  it('enforces per-user RLS with active status check and no owner override on private tables', () => {
    const rlsSql = readText('supabase/migrations/20261208000002_rls_and_storage.sql');

    const rlsTables = [
      'profiles',
      'tasks',
      'subtasks',
      'daily_progress',
      'task_progress',
      'task_snapshots',
      'daily_performance',
      'theme_preferences',
      'refresh_preferences',
      'invitations',
      'auth_rate_limits'
    ];
    for (const tbl of rlsTables) {
      expect(rlsSql).toContain(`alter table public.${tbl} enable row level security;`);
    }

    // No owner override in any RLS policy
    expect(rlsSql.toLowerCase()).not.toContain("role = 'owner'");
    // Blocks direct browser writes to historical/progress tables and profiles
    expect(rlsSql).toContain('revoke insert, update, delete on public.daily_progress from anon, authenticated;');
    expect(rlsSql).toContain('revoke insert, update, delete on public.task_progress from anon, authenticated;');
    expect(rlsSql).toContain('revoke insert, update, delete on public.task_snapshots from anon, authenticated;');
    expect(rlsSql).toContain('revoke insert, update, delete on public.daily_performance from anon, authenticated;');
    expect(rlsSql).toContain('revoke insert, update, delete on public.profiles from anon, authenticated;');
  });

  it('restricts admin-users list output to username, email, role, status, created_at only', () => {
    const adminFn = readText('supabase/functions/admin-users/index.ts');
    expect(adminFn).toContain("select('id, username, email, role, status, created_at')");
    expect(adminFn).not.toContain("from('tasks')");
    expect(adminFn).not.toContain("from('task_progress')");
    expect(adminFn).not.toContain("from('daily_performance')");
  });

  it('keeps View Only demo store free of localStorage, sessionStorage, and Supabase client calls', () => {
    const demoCode = readText('src/lib/data/demoStore.ts');
    const codeWithoutComments = demoCode
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    expect(codeWithoutComments).not.toContain('localStorage');
    expect(codeWithoutComments).not.toContain('sessionStorage');
    expect(codeWithoutComments).not.toContain('integrations/supabase');
  });

  it('enforces hardened Edge Function CORS, owner-setup, avatar path, and origin protections', () => {
    const cors = readText('supabase/functions/_shared/cors.ts');
    expect(cors).not.toContain('VERCEL_PREVIEW_ORIGIN_RE');
    expect(cors).toContain("'X-Content-Type-Options': 'nosniff'");
    expect(cors).toContain("'Cache-Control': 'no-store'");
    expect(cors).toContain('export function getTrustedAppOrigin');

    const ownerSetup = readText('supabase/functions/owner-setup/index.ts');
    expect(ownerSetup).toContain('constantTimeEqual');
    expect(ownerSetup).toContain('checkAndIncrementRateLimit');
    expect(ownerSetup).toContain('isInsecureHttpRequest');
    expect(ownerSetup).toContain('isValidTimezone');
    expect(ownerSetup).not.toContain("error: 'OWNER_BOOTSTRAP_SECRET is not configured");

    const authRegister = readText('supabase/functions/auth-register/index.ts');
    expect(authRegister).toContain("role: 'user'");
    expect(authRegister).toContain('checkAndIncrementRateLimit');
    expect(authRegister).toContain('isValidTimezone');

    const adminUsers = readText('supabase/functions/admin-users/index.ts');
    expect(adminUsers).toContain('getTrustedAppOrigin(req)');
    expect(adminUsers).not.toContain("req.headers.get('origin') || ''");

    const profileUpdate = readText('supabase/functions/profile-update/index.ts');
    expect(profileUpdate).toContain("avatarPath.includes('..')");
  });

  it('hardens database grants, internal function execution, and atomic rate limiting', () => {
    const hardening = readText('supabase/migrations/20261229000001_security_hardening.sql');
    expect(hardening).toContain('revoke all on table public.profiles from anon;');
    expect(hardening).toContain('revoke truncate, trigger, references on table public.tasks from authenticated;');
    expect(hardening).toContain('revoke execute on function public.rls_auto_enable() from public, anon, authenticated;');
    expect(hardening).toContain('grant execute on function public.increment_rate_limit(text, integer, integer) to service_role;');
  });

  it('excludes environment secrets, backups, and patch files in .gitignore', () => {
    const gitignore = readText('.gitignore');
    expect(gitignore).toContain('.env.*');
    expect(gitignore).toContain('!.env.example');
    expect(gitignore).toContain('supabase/.env');
    expect(gitignore).toContain('*.backup');
    expect(gitignore).toContain('*.patch');
  });

  it('restricts AvatarPicker MIME uploads to the avatars bucket allowlist and guards onboarding submit', () => {
    const avatarPicker = readText('src/components/ui/AvatarPicker.tsx');
    expect(avatarPicker).toContain('accept="image/jpeg,image/png,image/webp,image/gif"');
    expect(avatarPicker).toContain("allowedMimeTypes.has(file.type)");
    expect(avatarPicker).toContain("e.target.value = ''");

    const onboarding = readText('src/components/auth/FirstLoginOnboarding.tsx');
    expect(onboarding).toContain('if (saving) return;');

    const supabaseStore = readText('src/lib/data/supabaseStore.ts');
    expect(supabaseStore).toContain("'gif'");

    const fkMigration = readText('supabase/migrations/20261229000002_fk_covering_indexes.sql');
    expect(fkMigration).toContain('task_progress_daily_progress_id_idx');
    expect(fkMigration).toContain('task_snapshots_task_id_idx');
  });
});
