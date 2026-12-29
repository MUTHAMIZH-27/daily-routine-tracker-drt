import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useDrtStore } from '../../lib/data/useDrtStore';
import type { TaskType } from '../../types/drt';
import { AvatarPicker } from '../ui/AvatarPicker';
import { Button } from '../ui/Button';

interface StarterTaskDraft {
  name: string;
  taskType: TaskType;
  targetValue: string;
}

export function FirstLoginOnboarding() {
  const { profile, updateProfile, addTask } = useDrtStore();

  const [bio, setBio] = useState(profile.bio || '');
  const [avatarFile, setAvatarFile] = useState<Blob | File | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [starterTasks, setStarterTasks] = useState<StarterTaskDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function addDraftRow() {
    setStarterTasks((prev) => [
      ...prev,
      { name: '', taskType: 'target_time', targetValue: '60' }
    ]);
  }

  async function handleFinish(skip: boolean) {
    if (saving) return;
    setError(null);
    setSaving(true);
    try {
      if (!skip) {
        for (const draft of starterTasks) {
          if (!draft.name.trim()) continue;
          const target = draft.taskType === 'checkbox' ? 1 : Number(draft.targetValue || 1);
          if (draft.taskType !== 'checkbox' && (!Number.isFinite(target) || target <= 0)) {
            throw new Error(`Invalid target for "${draft.name}".`);
          }
          await addTask({
            name: draft.name.trim(),
            taskType: draft.taskType,
            targetValue: target,
            subtaskTitles: []
          });
        }
        await updateProfile({
          bio: bio.trim(),
          avatarFile: avatarFile ?? undefined,
          removeAvatar,
          onboardingCompleted: true
        });
      } else {
        await updateProfile({ onboardingCompleted: true });
      }
    } catch (err) {
      setError((err as Error).message || 'Unable to save onboarding details.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-dvh bg-bg text-text flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-xl rounded-2xl border border-border bg-surface p-6 shadow-sm space-y-6">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-primary">
            Welcome, {profile.username}
          </span>
          <h1 className="mt-1 text-2xl font-bold">Personalize Your Routine</h1>
          <p className="mt-1 text-sm text-muted">
            Optionally add a profile picture, bio, and starter tasks. Your tracking timezone is
            locked to <strong>{profile.timezone}</strong>.
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <p className="mb-2 text-sm font-medium">Profile Picture (optional)</p>
            <AvatarPicker
              currentUrl={profile.avatarUrl}
              pendingFile={avatarFile}
              markedRemoved={removeAvatar}
              onSelectFile={(f) => {
                setAvatarFile(f);
                setRemoveAvatar(false);
              }}
              onRemove={() => {
                setAvatarFile(null);
                setRemoveAvatar(true);
              }}
            />
          </div>

          <div>
            <label htmlFor="onboard-bio" className="block text-sm font-medium">
              Bio (optional)
            </label>
            <textarea
              id="onboard-bio"
              rows={2}
              maxLength={500}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="mt-1 w-full"
              placeholder="Write a short goal or routine motto"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">Initial Tasks (optional)</p>
              <Button variant="outline" size="sm" onClick={addDraftRow}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Starter Task
              </Button>
            </div>
            {starterTasks.map((draft, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 rounded-xl border border-border bg-bg p-3"
              >
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setStarterTasks((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, name: val } : item))
                    );
                  }}
                  placeholder="Task name"
                  aria-label={`Starter task ${idx + 1} name`}
                  className="sm:col-span-5"
                />
                <select
                  value={draft.taskType}
                  onChange={(e) => {
                    const val = e.target.value as TaskType;
                    setStarterTasks((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, taskType: val } : item))
                    );
                  }}
                  aria-label={`Starter task ${idx + 1} type`}
                  className="sm:col-span-4"
                >
                  <option value="target_time">Target Time (min)</option>
                  <option value="target_count">Target Count</option>
                  <option value="checkbox">Check Box</option>
                </select>
                <div className="sm:col-span-3 flex gap-1.5">
                  {draft.taskType !== 'checkbox' ? (
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={draft.targetValue}
                      onChange={(e) => {
                        const val = e.target.value;
                        setStarterTasks((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, targetValue: val } : item))
                        );
                      }}
                      aria-label={`Starter task ${idx + 1} target`}
                      className="w-full"
                    />
                  ) : (
                    <span className="flex flex-1 items-center justify-center text-xs text-muted">
                      Done / Not
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setStarterTasks((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label={`Remove starter task ${idx + 1}`}
                    className="inline-flex h-11 w-10 shrink-0 items-center justify-center rounded-lg text-danger hover:bg-surface-2"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-danger bg-bg p-3 text-sm text-danger">
            {error}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-3 border-t border-border pt-4">
          <Button variant="outline" disabled={saving} onClick={() => void handleFinish(true)}>
            Skip
          </Button>
          <Button
            loading={saving}
            loadingLabel="Saving..."
            onClick={() => void handleFinish(false)}
          >
            Save &amp; Continue
          </Button>
        </div>
      </div>
    </main>
  );
}
