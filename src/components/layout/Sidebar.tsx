import { memo } from 'react';
import {
  BarChart3,
  CheckSquare,
  Gauge,
  History,
  LayoutDashboard,
  LogOut,
  RotateCcw,
  Settings,
  ShieldCheck
} from 'lucide-react';
import type { NavSection, UserRole } from '../../types/drt';

export const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'task', label: 'Task', icon: CheckSquare },
  { id: 'overall-performance', label: 'Overall Performance', icon: Gauge },
  { id: 'history', label: 'History', icon: History },
  { id: 'statistic', label: 'Statistic', icon: BarChart3 },
  { id: 'setting', label: 'Setting', icon: Settings }
];

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  mode: 'demo' | 'auth';
  role: UserRole;
  username: string;
  onResetDemo?: () => void;
  onSignOut: () => void;
}

export const Sidebar = memo(function Sidebar({
  activeSection,
  onSelectSection,
  mode,
  role,
  username,
  onResetDemo,
  onSignOut
}: SidebarProps) {
  return (
    <aside
      aria-label="Primary sidebar"
      className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col border-r border-border bg-sidebar min-h-dvh sticky top-0 h-dvh"
    >
      <div className="border-b border-border px-5 py-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-xs font-semibold uppercase tracking-widest text-primary">
              DRT
            </span>
            <h2 className="text-base font-bold text-text leading-tight">
              Daily Routine Tracker
            </h2>
          </div>
          {role === 'owner' && mode === 'auth' && (
            <span
              title="Owner account"
              className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-primary"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Owner
            </span>
          )}
        </div>
        <p className="mt-1.5 truncate text-xs text-muted">
          {mode === 'demo' ? 'View Only Sandbox' : username || 'Signed in'}
        </p>
      </div>

      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition ${
                    isActive
                      ? 'bg-primary text-primary-fg shadow-sm'
                      : 'text-text hover:bg-surface-2'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-border p-4 space-y-2">
        {mode === 'demo' && onResetDemo && (
          <button
            type="button"
            onClick={onResetDemo}
            className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-text hover:bg-surface-2"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset Sample Data
          </button>
        )}
        <button
          type="button"
          onClick={onSignOut}
          className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-text hover:bg-surface-2"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          {mode === 'demo' ? 'Exit View Only' : 'Sign Out'}
        </button>
        <p className="pt-2 text-center text-[11px] font-semibold tracking-wider text-muted">
          DEVELOPED BY GMS ✨
        </p>
      </div>
    </aside>
  );
});
