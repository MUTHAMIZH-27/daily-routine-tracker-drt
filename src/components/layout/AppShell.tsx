import React, { useState } from 'react';
import type { NavSection } from '../../types/drt';
import { useDrtStore } from '../../lib/data/useDrtStore';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { MobileNav } from './MobileNav';
import { Sidebar } from './Sidebar';

interface AppShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  children: React.ReactNode;
}

export function AppShell({ activeSection, onSelectSection, children }: AppShellProps) {
  const { mode, profile, syncing, resetDemo, signOut } = useDrtStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  function handleRequestLogout() {
    setLogoutError(null);
    setLogoutConfirmOpen(true);
  }

  async function handleConfirmLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError(null);
    try {
      await signOut();
      setLogoutConfirmOpen(false);
    } catch (err) {
      setLogoutError(
        (err as Error).message || 'Could not log out. Please try again.'
      );
    } finally {
      setLoggingOut(false);
    }
  }

  const baseLogoutMessage =
    mode === 'demo'
      ? 'Exit the View Only sandbox and return to the login screen?'
      : 'Are you sure you want to log out of your DRT account?';

  return (
    <div className="min-h-dvh bg-bg text-text flex flex-col lg:flex-row">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={onSelectSection}
        mode={mode}
        role={profile.role}
        username={profile.username}
        onResetDemo={mode === 'demo' ? resetDemo : undefined}
        onSignOut={handleRequestLogout}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <MobileNav
          open={mobileOpen}
          onOpenChange={setMobileOpen}
          activeSection={activeSection}
          onSelectSection={onSelectSection}
          mode={mode}
          username={profile.username}
          onResetDemo={mode === 'demo' ? resetDemo : undefined}
          onSignOut={handleRequestLogout}
        />

        {mode === 'demo' && (
          <div className="border-b border-border bg-surface px-4 py-2 text-xs text-muted flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong className="text-text">View Only Sandbox:</strong> Interactive sample data held
              in memory only (resets on reload, reset, or after 24 hours).
            </span>
            <button
              type="button"
              onClick={resetDemo}
              className="font-semibold text-primary underline underline-offset-2 hover:opacity-80"
            >
              Restore Original Sample
            </button>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {syncing && (
            <div
              role="status"
              aria-live="polite"
              className="mb-4 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-medium text-muted"
            >
              Syncing with server...
            </div>
          )}
          {children}
        </main>
      </div>

      <ConfirmDialog
        open={logoutConfirmOpen}
        title={mode === 'demo' ? 'Confirm Exit' : 'Confirm Logout'}
        message={
          logoutError
            ? `${baseLogoutMessage}\n\n${logoutError}`
            : baseLogoutMessage
        }
        cancelLabel="Cancel"
        confirmLabel="Logout"
        loadingLabel="Logging out..."
        danger
        loading={loggingOut}
        onConfirm={() => void handleConfirmLogout()}
        onCancel={() => {
          if (!loggingOut) {
            setLogoutConfirmOpen(false);
            setLogoutError(null);
          }
        }}
      />
    </div>
  );
}
