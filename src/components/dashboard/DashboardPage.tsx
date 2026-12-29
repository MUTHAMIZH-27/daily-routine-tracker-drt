import { useMemo } from 'react';
import { ArrowRight, Calendar, Clock, Sparkles, User } from 'lucide-react';
import { useDrtStore } from '../../lib/data/useDrtStore';
import {
  calculateOverallPerformance,
  formatDisplayNumber,
  isTaskActiveOnDate
} from '../../lib/rules/calculations';
import { formatDateLong, formatMinutesAsClock } from '../../lib/rules/dates';
import type { NavSection } from '../../types/drt';
import { Button } from '../ui/Button';
import { CircularProgress } from '../ui/CircularProgress';

interface DashboardPageProps {
  onNavigateSection: (section: NavSection) => void;
  visitKey?: number;
}

export function DashboardPage({ onNavigateSection, visitKey = 0 }: DashboardPageProps) {
  const {
    profile,
    tasks,
    todayProgress,
    currentTrackingDate,
    refreshPreference
  } = useDrtStore();

  const activeToday = useMemo(
    () => tasks.filter((t) => isTaskActiveOnDate(t, currentTrackingDate)),
    [tasks, currentTrackingDate]
  );
  const overall = useMemo(
    () =>
      calculateOverallPerformance(
        activeToday.map((t) => todayProgress[t.id]?.finalPercentage ?? 0)
      ),
    [activeToday, todayProgress]
  );
  const savedCount = useMemo(
    () => activeToday.filter((t) => Boolean(todayProgress[t.id])).length,
    [activeToday, todayProgress]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-muted">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              Tracking day: <strong className="text-text">{formatDateLong(currentTrackingDate)}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Day resets at {formatMinutesAsClock(refreshPreference.currentMinutes)} ({profile.timezone})
            </span>
          </p>
        </div>
        <Button onClick={() => onNavigateSection('task')}>
          Go to Tasks
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Profile Card */}
        <section
          aria-label="User profile"
          className="lg:col-span-7 rounded-2xl border border-border bg-surface p-6 shadow-sm flex flex-col justify-between gap-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <div className="h-24 w-24 shrink-0 overflow-hidden rounded-full border-2 border-primary bg-surface-2 flex items-center justify-center">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={`${profile.username} profile picture`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <User className="h-10 w-10 text-muted" aria-hidden="true" />
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-text break-words">
                  {profile.username}
                </h2>
                {profile.role === 'owner' && (
                  <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-semibold text-primary">
                    Owner
                  </span>
                )}
              </div>
              <p className="text-sm text-muted whitespace-pre-line break-words">
                {profile.bio.trim() ? profile.bio : 'No bio added yet. Customize it in Settings.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 border-t border-border pt-4">
            <div className="rounded-xl bg-bg p-3 border border-border">
              <p className="text-xs text-muted">Active Tasks</p>
              <p className="mt-1 text-xl font-bold text-text">{activeToday.length}</p>
            </div>
            <div className="rounded-xl bg-bg p-3 border border-border">
              <p className="text-xs text-muted">Saved Today</p>
              <p className="mt-1 text-xl font-bold text-text">
                {savedCount} / {activeToday.length}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1 rounded-xl bg-bg p-3 border border-border">
              <p className="text-xs text-muted">Average Marks</p>
              <p className="mt-1 text-xl font-bold text-primary">
                {formatDisplayNumber(overall.averageMarks)}
              </p>
            </div>
          </div>
        </section>

        {/* Today's Progression Donut */}
        <section
          aria-label="Today's progression"
          className="lg:col-span-5 rounded-2xl border border-border bg-surface p-6 shadow-sm flex flex-col items-center justify-center text-center"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Today&apos;s Progression
          </div>
          <div className="my-5">
            <CircularProgress
              percentage={overall.overallPercentage}
              size={188}
              strokeWidth={16}
              label="Today's overall completion"
              subtitle={`${formatDisplayNumber(overall.averageMarks)} marks`}
              animationKey={visitKey}
            />
          </div>
          <p className="text-xs text-muted max-w-xs">
            {activeToday.length === 0
              ? 'No active tasks today. Add tasks in Setting → Task Settings to begin tracking.'
              : `Calculated across all ${activeToday.length} active ${
                  activeToday.length === 1 ? 'task' : 'tasks'
                } today (uncapped).`}
          </p>
        </section>
      </div>
    </div>
  );
}
