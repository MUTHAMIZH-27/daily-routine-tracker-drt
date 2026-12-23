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
});
