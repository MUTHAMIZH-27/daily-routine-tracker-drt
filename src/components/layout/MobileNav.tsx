import { memo, useEffect, useRef } from 'react';
import { LogOut, Menu, RotateCcw, X } from 'lucide-react';
import type { NavSection } from '../../types/drt';
import { NAV_ITEMS } from './Sidebar';

interface MobileNavProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  mode: 'demo' | 'auth';
  username: string;
  onResetDemo?: () => void;
  onSignOut: () => void;
}

export const MobileNav = memo(function MobileNav({
  open,
  onOpenChange,
  activeSection,
  onSelectSection,
  mode,
  username,
  onResetDemo,
  onSignOut
}: MobileNavProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', 'true');
      }
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [open]);

  const currentLabel =
    NAV_ITEMS.find((i) => i.id === activeSection)?.label ?? 'Dashboard';

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-border bg-sidebar px-4 py-3 lg:hidden">
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          aria-label="Open navigation menu"
          aria-expanded={open}
          aria-controls="drt-mobile-drawer"
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface text-text hover:bg-surface-2"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
            DRT {mode === 'demo' ? '· View Only' : ''}
          </p>
          <h1 className="truncate text-base font-bold text-text">{currentLabel}</h1>
        </div>
        <span className="max-w-[120px] truncate text-xs font-medium text-muted">
          {username}
        </span>
      </header>

      <dialog
        ref={dialogRef}
        id="drt-mobile-drawer"
        aria-label="Mobile navigation menu"
        className="m-0 h-dvh max-h-none w-[min(20rem,84dvw)] max-w-none border-r border-border bg-sidebar p-0 text-text backdrop:bg-black/55"
        onCancel={(e) => {
          e.preventDefault();
          onOpenChange(false);
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) {
            onOpenChange(false);
          }
        }}
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-border px-4 py-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-widest text-primary">
                DRT
              </span>
              <p className="text-sm font-bold text-text">Daily Routine Tracker</p>
            </div>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close navigation menu"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-text"
              autoFocus
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <nav aria-label="Mobile sections" className="flex-1 overflow-y-auto px-3 py-4">
            <ul className="space-y-1.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSection(item.id);
                        onOpenChange(false);
                      }}
                      aria-current={isActive ? 'page' : undefined}
                      className={`flex w-full min-h-[46px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition ${
                        isActive
                          ? 'bg-primary text-primary-fg'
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
                onClick={() => {
                  onResetDemo();
                  onOpenChange(false);
                }}
                className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-text hover:bg-surface-2"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Reset Sample Data
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onSignOut();
              }}
              className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-text hover:bg-surface-2"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {mode === 'demo' ? 'Exit View Only' : 'Sign Out'}
            </button>
            <p className="pt-2 text-center text-[11px] font-semibold tracking-wider text-muted">
              DEVELOPED BY GMS ✨
            </p>
          </div>
        </div>
      </dialog>
    </>
  );
});
