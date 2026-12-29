import React, { useCallback, useEffect, useState } from 'react';
import { Ban, CheckCircle, KeyRound, ShieldCheck, UserPlus } from 'lucide-react';
import { callEdgeFunction, supabase } from '../../integrations/supabase/client';
import { detectDeviceTimezone } from '../../lib/rules/dates';
import { validateEmail, validateUsername } from '../../lib/rules/validation';
import type { ManagedUserSummary } from '../../types/drt';
import { Button } from '../ui/Button';

interface OwnerAccountsSectionProps {
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function OwnerAccountsSection({ onNotify }: OwnerAccountsSectionProps) {
  const [users, setUsers] = useState<ManagedUserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [creating, setCreating] = useState(false);
  const [busyAction, setBusyAction] = useState<{ id: string; kind: 'reset' | 'status' } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;
      const res = await callEdgeFunction<{
        users: Array<{
          id: string;
          username: string;
          email: string;
          role: 'owner' | 'user';
          status: 'active' | 'disabled';
          created_at: string;
        }>;
      }>('admin-users', { action: 'list' }, token);

      setUsers(
        res.users.map((u) => ({
          id: u.id,
          username: u.username,
          email: u.email,
          role: u.role,
          status: u.status,
          createdAt: u.created_at
        }))
      );
    } catch (err) {
      setError((err as Error).message || 'Could not load accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const uErr = validateUsername(username);
    if (uErr) return setError(uErr);
    const eErr = validateEmail(email);
    if (eErr) return setError(eErr);

    if (!supabase) return;
    setCreating(true);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error('Session expired.');

      const res = await callEdgeFunction<{ message: string }>(
        'admin-users',
        {
          action: 'create',
          username: username.trim(),
          email: email.trim().toLowerCase(),
          timezone: detectDeviceTimezone()
        },
        token
      );

      setUsername('');
      setEmail('');
      onNotify(res.message, 'success');
      await loadUsers();
    } catch (err) {
      setError((err as Error).message || 'Could not create user account.');
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleStatus(target: ManagedUserSummary) {
    if (!supabase || busyAction) return;
    setBusyAction({ id: target.id, kind: 'status' });
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;
      const nextStatus = target.status === 'active' ? 'disabled' : 'active';
      await callEdgeFunction(
        'admin-users',
        { action: 'set_status', targetUserId: target.id, status: nextStatus },
        token
      );
      onNotify(
        `${target.username} is now ${nextStatus}.`,
        nextStatus === 'disabled' ? 'info' : 'success'
      );
      await loadUsers();
    } catch (err) {
      onNotify((err as Error).message || 'Could not update status.', 'error');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSendReset(target: ManagedUserSummary) {
    if (!supabase || busyAction) return;
    setBusyAction({ id: target.id, kind: 'reset' });
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;
      const res = await callEdgeFunction<{ message: string }>(
        'admin-users',
        { action: 'send_reset', targetUserId: target.id },
        token
      );
      onNotify(res.message, 'success');
    } catch (err) {
      onNotify((err as Error).message || 'Could not send reset email.', 'error');
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <section
      aria-labelledby="owner-accounts-heading"
      className="rounded-2xl border border-border bg-surface p-5 shadow-sm space-y-4"
    >
      <div className="flex items-start gap-2.5">
        <ShieldCheck className="mt-0.5 h-5 w-5 text-primary shrink-0" aria-hidden="true" />
        <div>
          <h2 id="owner-accounts-heading" className="text-lg font-bold text-text">
            Owner Account Management
          </h2>
          <p className="text-xs text-muted">
            Create accounts, enable/disable access, or email password-reset links. Only username,
            email, status, and creation date are shown—private tasks and history remain strictly
            inaccessible.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleCreateUser}
        className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end border-b border-border pb-4"
      >
        <div>
          <label htmlFor="admin-new-username" className="block text-xs font-medium text-muted mb-1">
            Username
          </label>
          <input
            id="admin-new-username"
            type="text"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full"
            placeholder="Unique username"
          />
        </div>
        <div>
          <label htmlFor="admin-new-email" className="block text-xs font-medium text-muted mb-1">
            Email (receives setup link)
          </label>
          <input
            id="admin-new-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full"
            placeholder="user@example.com"
          />
        </div>
        <Button type="submit" loading={creating} loadingLabel="Creating..." className="w-full">
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          Create Account
        </Button>
      </form>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-xs text-muted">Loading accounts...</p>
      ) : (
        <div className="space-y-2">
          {users.map((u) => (
            <div
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-bg p-3.5 text-sm"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-text">{u.username}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      u.status === 'active'
                        ? 'bg-surface-2 text-success'
                        : 'bg-surface-2 text-danger'
                    }`}
                  >
                    {u.status}
                  </span>
                  {u.role === 'owner' && (
                    <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-primary">
                      owner
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted">
                  {u.email} · Created {new Date(u.createdAt).toLocaleDateString()}
                </p>
              </div>

              {u.role !== 'owner' && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyAction?.id === u.id || u.status !== 'active'}
                    loading={busyAction?.id === u.id && busyAction.kind === 'reset'}
                    loadingLabel="Sending..."
                    onClick={() => void handleSendReset(u)}
                  >
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    Send Reset Email
                  </Button>
                  <Button
                    variant={u.status === 'active' ? 'danger' : 'primary'}
                    size="sm"
                    disabled={busyAction?.id === u.id}
                    loading={busyAction?.id === u.id && busyAction.kind === 'status'}
                    loadingLabel="Saving..."
                    onClick={() => void handleToggleStatus(u)}
                  >
                    {u.status === 'active' ? (
                      <>
                        <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                        Disable
                      </>
                    ) : (
                      <>
                        <CheckCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Enable
                      </>
                    )}
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
