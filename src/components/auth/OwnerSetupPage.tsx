import React, { useEffect, useState } from 'react';
import { ArrowLeft, ShieldPlus } from 'lucide-react';
import { callEdgeFunction, isSupabaseConfigured } from '../../integrations/supabase/client';
import { detectDeviceTimezone } from '../../lib/rules/dates';
import { validateEmail, validatePassword, validateUsername } from '../../lib/rules/validation';
import { Button } from '../ui/Button';

interface OwnerSetupPageProps {
  onNavigate: (route: '/owner-login' | '/login') => void;
}

export function OwnerSetupPage({ onNavigate }: OwnerSetupPageProps) {
  const [checking, setChecking] = useState(true);
  const [ownerExists, setOwnerExists] = useState(false);
  const [bootstrapSecret, setBootstrapSecret] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setChecking(false);
      return;
    }
    callEdgeFunction<{ ownerExists: boolean }>('owner-setup', { action: 'status' })
      .then((res) => setOwnerExists(res.ownerExists))
      .catch(() => {
        // Leave form available if status endpoint wasn't reached yet
      })
      .finally(() => setChecking(false));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!bootstrapSecret.trim()) {
      setError('Bootstrap secret is required.');
      return;
    }
    const uErr = validateUsername(username);
    if (uErr) return setError(uErr);
    const eErr = validateEmail(email);
    if (eErr) return setError(eErr);
    const pErr = validatePassword(password);
    if (pErr) return setError(pErr);

    setSubmitting(true);
    try {
      const res = await callEdgeFunction<{ message: string }>('owner-setup', {
        action: 'setup',
        bootstrapSecret: bootstrapSecret.trim(),
        username: username.trim(),
        email: email.trim().toLowerCase(),
        password,
        timezone: detectDeviceTimezone()
      });
      setSuccessMsg(res.message);
      setOwnerExists(true);
    } catch (err) {
      setError((err as Error).message || 'Unable to initialize owner account.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-dvh bg-bg text-text flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold tracking-tight">Initial Owner Setup</h1>
          <p className="mt-1 text-sm text-muted">
            One-time secure initialization using your server bootstrap secret.
          </p>
        </div>

        <section className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
          {!isSupabaseConfigured ? (
            <p className="text-sm text-muted">
              Supabase environment variables are not configured yet.
            </p>
          ) : checking ? (
            <p className="text-sm text-muted">Checking owner status...</p>
          ) : successMsg ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-success bg-bg p-3.5 text-sm text-text">
                {successMsg}
              </div>
              <Button onClick={() => onNavigate('/owner-login')} className="w-full">
                Proceed to Owner Login
              </Button>
            </div>
          ) : ownerExists ? (
            <div className="space-y-4">
              <p className="text-sm text-text">
                An owner account is already initialized for this DRT instance.
              </p>
              <Button onClick={() => onNavigate('/owner-login')} className="w-full">
                Go to Owner Login
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label htmlFor="setup-secret" className="block text-sm font-medium">
                  Bootstrap Secret
                </label>
                <input
                  id="setup-secret"
                  type="password"
                  required
                  value={bootstrapSecret}
                  onChange={(e) => setBootstrapSecret(e.target.value)}
                  className="mt-1 w-full"
                  placeholder="Enter server bootstrap secret"
                />
              </div>
              <div>
                <label htmlFor="setup-username" className="block text-sm font-medium">
                  Owner Username
                </label>
                <input
                  id="setup-username"
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="mt-1 w-full"
                  placeholder="Choose owner username"
                />
              </div>
              <div>
                <label htmlFor="setup-email" className="block text-sm font-medium">
                  Owner Email
                </label>
                <input
                  id="setup-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full"
                  placeholder="owner@example.com"
                />
              </div>
              <div>
                <label htmlFor="setup-password" className="block text-sm font-medium">
                  Initial Password (you will be asked to change this after login)
                </label>
                <input
                  id="setup-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full"
                  placeholder="At least 8 characters"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-danger bg-bg px-3.5 py-2.5 text-sm text-danger"
                >
                  {error}
                </div>
              )}

              <Button
                type="submit"
                loading={submitting}
                loadingLabel="Creating..."
                className="w-full"
              >
                <ShieldPlus className="h-4 w-4" aria-hidden="true" />
                Initialize Owner Account
              </Button>
            </form>
          )}

          <div className="mt-4 border-t border-border pt-4">
            <button
              type="button"
              onClick={() => onNavigate('/owner-login')}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-text"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Owner Login
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
