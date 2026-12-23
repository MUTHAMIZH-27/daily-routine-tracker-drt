import { KeyRound } from 'lucide-react';
import { useDrtStore } from '../../lib/data/useDrtStore';
import { Button } from '../ui/Button';
import { DeleteDataSection } from './DeleteDataSection';
import { EditDashboardSection } from './EditDashboardModal';
import { OwnerAccountsSection } from './OwnerAccountsSection';
import { RefreshTimeSection } from './RefreshTimeSection';
import { ShareLinkSection } from './ShareLinkSection';
import { TaskSettingsSection } from './TaskSettingsSection';
import { ThemeSettingsSection } from './ThemeSettingsSection';

interface SettingsPageProps {
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
  onOpenChangePassword: () => void;
}

export function SettingsPage({ onNotify, onOpenChangePassword }: SettingsPageProps) {
  const { mode, profile } = useDrtStore();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Setting</h1>
        <p className="mt-0.5 text-xs text-muted">
          Manage your tasks, dashboard profile, theme, daily refresh time, exports, and account
          options.
        </p>
      </div>

      <TaskSettingsSection onNotify={onNotify} />
      <EditDashboardSection onNotify={onNotify} />
      <ThemeSettingsSection onNotify={onNotify} />
      <RefreshTimeSection onNotify={onNotify} />
      <DeleteDataSection onNotify={onNotify} />

      {mode === 'auth' && (
        <section className="rounded-2xl border border-border bg-surface p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-text">Account Password</h2>
            <p className="text-xs text-muted">
              Update your account password securely while signed in.
            </p>
          </div>
          <Button variant="outline" onClick={onOpenChangePassword}>
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            Change Password
          </Button>
        </section>
      )}

      {mode === 'auth' && profile.role === 'owner' && (
        <>
          <ShareLinkSection onNotify={onNotify} />
          <OwnerAccountsSection onNotify={onNotify} />
        </>
      )}
    </div>
  );
}
