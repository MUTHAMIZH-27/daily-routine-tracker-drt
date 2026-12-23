import { Palette } from 'lucide-react';
import { useDrtStore } from '../../lib/data/useDrtStore';
import { THEMES } from '../../lib/themes';
import type { ThemeId } from '../../types/drt';

interface ThemeSettingsSectionProps {
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function ThemeSettingsSection({ onNotify }: ThemeSettingsSectionProps) {
  const { theme, changeTheme } = useDrtStore();

  async function handleSelectTheme(id: ThemeId) {
    try {
      await changeTheme(id);
      onNotify('Theme applied and saved.', 'success');
    } catch (err) {
      onNotify((err as Error).message || 'Could not save theme.', 'error');
    }
  }

  return (
    <section
      aria-labelledby="theme-settings-heading"
      className="rounded-2xl border border-border bg-surface p-5 shadow-sm space-y-4"
    >
      <div className="flex items-center gap-2">
        <Palette className="h-5 w-5 text-primary" aria-hidden="true" />
        <div>
          <h2 id="theme-settings-heading" className="text-lg font-bold text-text">
            Change Theme
          </h2>
          <p className="text-xs text-muted">
            Select any of the six DRT themes. Your preference is restored automatically on login.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {THEMES.map((t) => {
          const isSelected = theme === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => void handleSelectTheme(t.id)}
              aria-pressed={isSelected}
              className={`rounded-xl border p-3.5 text-left transition ${
                isSelected
                  ? 'border-primary ring-2 ring-primary/40 bg-bg'
                  : 'border-border bg-bg hover:bg-surface-2'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm text-text">{t.name}</span>
                <div className="flex items-center gap-1" aria-hidden="true">
                  <span
                    className="h-4 w-4 rounded-full border border-border"
                    style={{ backgroundColor: t.bg }}
                  />
                  <span
                    className="h-4 w-4 rounded-full border border-border"
                    style={{ backgroundColor: t.primary }}
                  />
                  <span
                    className="h-4 w-4 rounded-full border border-border"
                    style={{ backgroundColor: t.secondary }}
                  />
                </div>
              </div>
              <p className="mt-1.5 text-xs text-muted">{t.description}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
