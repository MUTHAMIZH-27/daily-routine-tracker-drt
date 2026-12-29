import React, { useEffect, useState } from 'react';
import { UserCog } from 'lucide-react';
import { useDrtStore } from '../../lib/data/useDrtStore';
import { validateUsername } from '../../lib/rules/validation';
import { AvatarPicker } from '../ui/AvatarPicker';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

interface EditDashboardModalProps {
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function EditDashboardSection({ onNotify }: EditDashboardModalProps) {
  const { profile, updateProfile } = useDrtStore();

  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const [avatarFile, setAvatarFile] = useState<Blob | File | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setUsername(profile.username);
      setBio(profile.bio);
      setAvatarFile(null);
      setRemoveAvatar(false);
      setError(null);
    }
  }, [open, profile.username, profile.bio]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setError(null);
    const uErr = validateUsername(username);
    if (uErr) return setError(uErr);
    if (bio.length > 500) return setError('Bio must be 500 characters or fewer.');

    setSaving(true);
    try {
      await updateProfile({
        username: username.trim(),
        bio,
        avatarFile: avatarFile ?? undefined,
        removeAvatar
      });
      setOpen(false);
      onNotify('Dashboard profile updated.', 'success');
    } catch (err) {
      const msg = (err as Error).message || 'Unable to update profile.';
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-labelledby="edit-dashboard-heading"
      className="rounded-2xl border border-border bg-surface p-5 shadow-sm flex flex-wrap items-center justify-between gap-4"
    >
      <div>
        <h2 id="edit-dashboard-heading" className="text-lg font-bold text-text">
          Edit Dashboard
        </h2>
        <p className="text-xs text-muted">
          Update your unique username (Unicode &amp; emojis supported), bio, and profile picture.
        </p>
      </div>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <UserCog className="h-4 w-4" aria-hidden="true" />
        Edit Dashboard
      </Button>

      <Modal
        open={open}
        onClose={() => {
          if (!saving) setOpen(false);
        }}
        title="Edit Dashboard"
        closeOnBackdropClick={!saving}
        dismissible={!saving}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className={saving ? 'pointer-events-none opacity-70' : undefined}>
            <p className="mb-2 text-sm font-medium">Edit Profile Picture</p>
            <AvatarPicker
              currentUrl={profile.avatarUrl}
              pendingFile={avatarFile}
              markedRemoved={removeAvatar}
              onSelectFile={(file) => {
                setAvatarFile(file);
                setRemoveAvatar(false);
              }}
              onRemove={() => {
                setAvatarFile(null);
                setRemoveAvatar(true);
              }}
            />
          </div>

          <div>
            <label htmlFor="edit-username" className="block text-sm font-medium">
              Username
            </label>
            <input
              id="edit-username"
              type="text"
              required
              disabled={saving}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="mt-1 w-full disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor="edit-bio" className="block text-sm font-medium">
              Bio
            </label>
            <textarea
              id="edit-bio"
              rows={3}
              maxLength={500}
              disabled={saving}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="mt-1 w-full disabled:opacity-60"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              disabled={saving}
              onClick={() => {
                if (!saving) setOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving} loadingLabel="Saving...">
              Save Profile
            </Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
