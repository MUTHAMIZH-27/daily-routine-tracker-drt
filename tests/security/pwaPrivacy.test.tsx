import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DrtStoreState } from '../../src/lib/data/types';

const ROOT = path.resolve(__dirname, '../..');

const { mockSignOut, mockLoadSupabaseDrtState } = vi.hoisted(() => ({
  mockSignOut: vi.fn(async () => ({ error: null })),
  mockLoadSupabaseDrtState: vi.fn<() => Promise<DrtStoreState>>()
}));

vi.mock('../../src/integrations/supabase/client', () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      signOut: mockSignOut
    }
  },
  EdgeFunctionError: class EdgeFunctionError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  },
  callEdgeFunction: vi.fn()
}));

vi.mock('../../src/lib/data/supabaseStore', async () => {
  const actual = await vi.importActual<typeof import('../../src/lib/data/supabaseStore')>(
    '../../src/lib/data/supabaseStore'
  );
  return {
    ...actual,
    loadSupabaseDrtState: mockLoadSupabaseDrtState
  };
});

import { DrtProvider, useDrtStore } from '../../src/lib/data/useDrtStore';

function buildAuthState(id: string, username: string, taskName: string, theme: DrtStoreState['theme']): DrtStoreState {
  return {
    mode: 'auth',
    loading: false,
    syncing: false,
    error: null,
    profile: {
      id,
      username,
      email: `${username}@example.com`,
      bio: '',
      avatarUrl: null,
      role: 'user',
      status: 'active',
      firstLoginDate: '2026-12-01',
      timezone: 'UTC',
      onboardingCompleted: true,
      mustChangePassword: false,
      createdAt: '2026-12-01T00:00:00.000Z'
    },
    theme,
    refreshPreference: { currentMinutes: 0, pendingMinutes: null, effectiveFromDate: null },
    currentTrackingDate: '2026-12-30',
    tasks: [
      {
        id: `task-${id}`,
        userId: id,
        name: taskName,
        taskType: 'checkbox',
        targetValue: 1,
        sortOrder: 0,
        createdDate: '2026-12-01',
        deletedDate: null,
        subtasks: []
      }
    ],
    todayProgress: {},
    dailyPerformance: {},
    historyByDate: {},
    demoExpiresAt: null
  };
}

function ProbeConsumer() {
  const { profile, tasks, theme, signOut } = useDrtStore();
  return (
    <div>
      <span data-testid="probe-user">{profile.username}</span>
      <span data-testid="probe-theme">{theme}</span>
      <span data-testid="probe-tasks">{tasks.map((t) => t.name).join(',')}</span>
      <button type="button" onClick={() => void signOut()}>
        Trigger SignOut
      </button>
    </div>
  );
}

describe('PWA Cache Privacy, Storage Hygiene & Logout/Account-Switch Isolation', () => {
  beforeEach(() => {
    mockSignOut.mockClear();
    mockLoadSupabaseDrtState.mockReset();
    document.documentElement.setAttribute('data-theme', 'white');
  });

  it('keeps public/sw.js restricted to static same-origin assets and purges stale caches', () => {
    const sw = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');
    expect(sw).toContain("if (request.method !== 'GET') return;");
    expect(sw).toContain('if (url.origin !== self.location.origin) return;');
    expect(sw).toContain("url.pathname.startsWith('/functions/')");
    expect(sw).toContain("url.pathname.startsWith('/rest/')");
    expect(sw).toContain("url.pathname.startsWith('/assets/')");
    expect(sw).toContain("url.pathname.startsWith('/icons/')");
    expect(sw).toContain("url.pathname === '/manifest.webmanifest'");
    expect(sw).toContain('caches.delete(key)');
  });

  it('never stores private tasks, progress, or history directly in browser storage or IndexedDB', () => {
    const srcDir = path.join(ROOT, 'src');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
      }
    };
    walk(srcDir);

    for (const file of files) {
      const code = fs
        .readFileSync(file, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      expect(code, file).not.toMatch(/\b(localStorage|sessionStorage|indexedDB)\s*\./);
      expect(code, file).not.toMatch(/\bcaches\.open\s*\(/);
    }
  });

  it('clears User A data immediately on signOut and exposes zero User A data when User B signs in', async () => {
    const onExit = vi.fn();
    mockLoadSupabaseDrtState.mockResolvedValueOnce(
      buildAuthState('user-a', 'alice', 'Alice Private Routine', 'neon-developer')
    );

    const { unmount } = render(
      <DrtProvider mode="auth" onExitToLogin={onExit}>
        <ProbeConsumer />
      </DrtProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('probe-user')).toHaveTextContent('alice');
    });
    expect(screen.getByTestId('probe-tasks')).toHaveTextContent('Alice Private Routine');
    expect(document.documentElement.getAttribute('data-theme')).toBe('neon-developer');

    fireEvent.click(screen.getByRole('button', { name: /Trigger SignOut/i }));
    await waitFor(() => {
      expect(mockSignOut).toHaveBeenCalledTimes(1);
      expect(onExit).toHaveBeenCalledTimes(1);
    });

    // User A state must be wiped immediately and theme reset to white
    expect(screen.getByTestId('probe-user')).toHaveTextContent('');
    expect(screen.getByTestId('probe-tasks')).toHaveTextContent('');
    expect(document.documentElement.getAttribute('data-theme')).toBe('white');

    unmount();

    // User B signs in on a fresh mount -> zero leakage from User A
    mockLoadSupabaseDrtState.mockResolvedValueOnce(
      buildAuthState('user-b', 'bob', 'Bob Separate Routine', 'terracotta')
    );

    render(
      <DrtProvider mode="auth" onExitToLogin={vi.fn()}>
        <ProbeConsumer />
      </DrtProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('probe-user')).toHaveTextContent('bob');
    });
    expect(screen.getByTestId('probe-tasks')).toHaveTextContent('Bob Separate Routine');
    expect(screen.getByTestId('probe-tasks').textContent).not.toContain('Alice');
    expect(document.documentElement.getAttribute('data-theme')).toBe('terracotta');
  });
});
