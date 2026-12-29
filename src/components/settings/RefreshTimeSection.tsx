import React, { useState } from 'react';
import { Clock } from 'lucide-react';
import { useDrtStore } from '../../lib/data/useDrtStore';
import { formatMinutesAsClock } from '../../lib/rules/dates';
import { Button } from '../ui/Button';

interface RefreshTimeSectionProps {
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

function minutesToTimeInput(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function timeInputToMinutes(val: string): number {
  const [hStr, mStr] = val.split(':');
  return Number(hStr) * 60 + Number(mStr);
}

export function RefreshTimeSection({ onNotify }: RefreshTimeSectionProps) {
  const { profile, refreshPreference, changeRefreshTime } = useDrtStore();

  const initialMinutes =
    refreshPreference.pendingMinutes ?? refreshPreference.currentMinutes;
  const [timeStr, setTimeStr] = useState(minutesToTimeInput(initialMinutes));
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const mins = timeInputToMinutes(timeStr);
    if (!Number.isFinite(mins) || mins < 0 || mins >= 1440) return;

    setSaving(true);
    try {
      await changeRefreshTime(mins);
      onNotify(
        `Refresh time scheduled for ${formatMinutesAsClock(mins)} starting tomorrow.`,
        'success'
      );
    } catch (err) {
      onNotify((err as Error).message || 'Could not update refresh time.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-labelledby="refresh-time-heading"
      className="rounded-2xl border border-border bg-surface p-5 shadow-sm space-y-4"
    >
      <div className="flex items-start gap-2.5">
        <Clock className="mt-0.5 h-5 w-5 text-primary shrink-0" aria-hidden="true" />
        <div>
          <h2 id="refresh-time-heading" className="text-lg font-bold text-text">
            Refreshing Time
          </h2>
          <p className="text-xs text-muted">
            Current daily reset: <strong>{formatMinutesAsClock(refreshPreference.currentMinutes)}</strong>{' '}
            in locked timezone <strong>{profile.timezone}</strong>. Changes take effect starting
            the following day.
          </p>
          {refreshPreference.pendingMinutes !== null && refreshPreference.effectiveFromDate && (
            <p className="mt-1 text-xs font-medium text-primary">
              Scheduled change: {formatMinutesAsClock(refreshPreference.pendingMinutes)} effective on{' '}
              {refreshPreference.effectiveFromDate}.
            </p>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="refresh-time-input" className="block text-xs font-medium text-muted mb-1">
            Daily Refresh Time
          </label>
          <input
            id="refresh-time-input"
            type="time"
            disabled={saving}
            value={timeStr}
            onChange={(e) => setTimeStr(e.target.value)}
            required
            className="disabled:opacity-60"
          />
        </div>
        <Button type="submit" loading={saving} loadingLabel="Saving...">
          Save Refresh Time
        </Button>
      </form>
    </section>
  );
}
