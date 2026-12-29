import React, { useCallback, useEffect, useState } from 'react';
import { Copy, Link2, Share2, ShieldOff } from 'lucide-react';
import { callEdgeFunction, supabase } from '../../integrations/supabase/client';
import type { InvitationRecord } from '../../types/drt';
import { Button } from '../ui/Button';

interface ShareLinkSectionProps {
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function ShareLinkSection({ onNotify }: ShareLinkSectionProps) {
  const [invitations, setInvitations] = useState<InvitationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [maxUses, setMaxUses] = useState('1');
  const [expiresHours, setExpiresHours] = useState('72');
  const [latestPassword, setLatestPassword] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchInvitations = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;
      const res = await callEdgeFunction<{
        invitations: Array<{
          id: string;
          code_hint: string;
          max_uses: number | null;
          uses_count: number;
          expires_at: string | null;
          revoked: boolean;
          created_at: string;
        }>;
      }>('invitations', { action: 'list' }, token);

      setInvitations(
        res.invitations.map((row) => ({
          id: row.id,
          codeHint: row.code_hint,
          maxUses: row.max_uses,
          usesCount: row.uses_count,
          expiresAt: row.expires_at,
          revoked: row.revoked,
          createdAt: row.created_at
        }))
      );
    } catch (err) {
      setError((err as Error).message || 'Could not load invitations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchInvitations();
  }, [fetchInvitations]);

  async function handleCreateInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setError(null);
    setCreating(true);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error('Session expired.');

      const res = await callEdgeFunction<{ invitePassword: string }>(
        'invitations',
        {
          action: 'create',
          maxUses: maxUses.trim() ? Number(maxUses) : null,
          expiresInHours: expiresHours.trim() ? Number(expiresHours) : null
        },
        token
      );
      setLatestPassword(res.invitePassword);
      onNotify('Invitation generated. Share the invitation password securely.', 'success');
      await fetchInvitations();
    } catch (err) {
      setError((err as Error).message || 'Could not create invitation.');
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(invitationId: string) {
    if (!supabase || revokingId) return;
    setRevokingId(invitationId);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;
      await callEdgeFunction('invitations', { action: 'revoke', invitationId }, token);
      onNotify('Invitation revoked.', 'success');
      await fetchInvitations();
    } catch (err) {
      onNotify((err as Error).message || 'Could not revoke invitation.', 'error');
    } finally {
      setRevokingId(null);
    }
  }

  const registerUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/register` : '/register';

  function buildShareMessage(): string {
    return `You're invited to join Daily Routine Tracker (DRT).\nOpen: ${registerUrl}\nInvitation password: ${latestPassword || ''}`;
  }

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`${label} copied to clipboard.`, 'success');
    } catch {
      onNotify('Copy failed. Please copy the text manually.', 'error');
    }
  }

  return (
    <section
      aria-labelledby="share-link-heading"
      className="rounded-2xl border border-border bg-surface p-5 shadow-sm space-y-4"
    >
      <div className="flex items-start gap-2.5">
        <Share2 className="mt-0.5 h-5 w-5 text-primary shrink-0" aria-hidden="true" />
        <div>
          <h2 id="share-link-heading" className="text-lg font-bold text-text">
            Share Link &amp; Invitations (Owner Only)
          </h2>
          <p className="text-xs text-muted">
            Generate single-use or limited invitations. Passwords are hashed on the server and are
            never included in URLs.
          </p>
        </div>
      </div>

      <form onSubmit={handleCreateInvite} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <div>
          <label htmlFor="invite-max-uses" className="block text-xs font-medium text-muted mb-1">
            Usage Limit (blank = unlimited)
          </label>
          <input
            id="invite-max-uses"
            type="number"
            min="1"
            value={maxUses}
            onChange={(e) => setMaxUses(e.target.value)}
            className="w-full"
          />
        </div>
        <div>
          <label htmlFor="invite-expiry" className="block text-xs font-medium text-muted mb-1">
            Expires in Hours (blank = never)
          </label>
          <input
            id="invite-expiry"
            type="number"
            min="1"
            value={expiresHours}
            onChange={(e) => setExpiresHours(e.target.value)}
            className="w-full"
          />
        </div>
        <Button type="submit" loading={creating} loadingLabel="Creating..." className="w-full">
          <Link2 className="h-4 w-4" aria-hidden="true" />
          Generate Invitation
        </Button>
      </form>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {latestPassword && (
        <div className="rounded-xl border border-primary bg-bg p-4 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            New Invitation Password (shown once)
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface px-3 py-2 border border-border">
            <code className="text-sm font-bold text-text select-all">{latestPassword}</code>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void copyText(buildShareMessage(), 'Invitation details')}
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copy Invitation
            </Button>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(buildShareMessage())}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-text hover:bg-surface-2"
            >
              Share on WhatsApp
            </a>
            <a
              href={`https://t.me/share/url?url=${encodeURIComponent(registerUrl)}&text=${encodeURIComponent(
                `Join DRT using invitation password: ${latestPassword}`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-text hover:bg-surface-2"
            >
              Share on Telegram
            </a>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                void copyText(buildShareMessage(), 'Instagram DM invitation message')
              }
            >
              Copy for Instagram
            </Button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
          Existing Invitations
        </h3>
        {loading ? (
          <p className="text-xs text-muted">Loading invitations...</p>
        ) : invitations.length === 0 ? (
          <p className="text-xs text-muted">No invitations created yet.</p>
        ) : (
          <ul className="space-y-2">
            {invitations.map((inv) => (
              <li
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-bg px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-text">{inv.codeHint}</span>
                  <span className="ml-2 text-muted">
                    Uses: {inv.usesCount}
                    {inv.maxUses !== null ? `/${inv.maxUses}` : ' (unlimited)'}
                  </span>
                  {inv.expiresAt && (
                    <span className="ml-2 text-muted">
                      · Expires {new Date(inv.expiresAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
                {inv.revoked ? (
                  <span className="font-semibold text-danger">Revoked</span>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={revokingId === inv.id}
                    loadingLabel="Revoking..."
                    onClick={() => void handleRevoke(inv.id)}
                  >
                    <ShieldOff className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
                    Revoke
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
