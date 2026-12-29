import React, { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { callEdgeFunction, supabase } from '../../integrations/supabase/client';
import { validatePassword } from '../../lib/rules/validation';
import { Button } from '../ui/Button';

interface SetPasswordPageProps {
  isForcedChange?: boolean;
  onComplete: () => void;
  onBackToLogin: () => void;
}

export function SetPasswordPage({
  isForcedChange = false,
  onComplete,
  onBackToLogin
}: SetPasswordPageProps) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const pErr = validatePassword(password);
    if (pErr) return setError(pErr);
    if (password !== confirm) {
      return setError('Passwords do not match.');
    }

    if (!supabase) {
      return setError('Supabase is not configured.');
    }

    setSubmitting(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        throw new Error(
          'Your password link is missing or expired. Request a new setup or reset link.'
        );
      }

      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) throw updateErr;

      await callEdgeFunction(
        'profile-update',
        { clearMustChangePassword: true },
        sessionData.session.access_token
      );

      setDone(true);
      onComplete();
    } catch (err) {
      setError((err as Error).message || 'Could not update password.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-dvh bg-bg text-text flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold tracking-tight">
            {isForcedChange ? 'Update Initial Password' : 'Set Your Password'}
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            {isForcedChange
              ? 'For security, please choose a new personal password before continuing.'
              : 'Create a strong personal password for your DRT account.'}
          </p>
        </div>

        <section className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
          {done ? (
            <div className="space-y-4 text-center">
              <p className="text-sm text-text">Your password has been updated.</p>
              <Button onClick={onComplete} className="w-full">
                Continue to DRT
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label htmlFor="set-pwd" className="block text-sm font-medium">
                  New Password
                </label>
                <div className="relative mt-1 flex items-center">
                  <input
                    id="set-pwd"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pr-12"
                    placeholder="At least 8 characters"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-surface-2"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="set-pwd-confirm" className="block text-sm font-medium">
                  Confirm Password
                </label>
                <input
                  id="set-pwd-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="mt-1 w-full"
                  placeholder="Re-enter new password"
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
                loadingLabel="Saving..."
                className="w-full"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                Save Password
              </Button>
            </form>
          )}

          {!isForcedChange && (
            <div className="mt-4 border-t border-border pt-4 text-center">
              <button
                type="button"
                onClick={onBackToLogin}
                className="text-xs font-medium text-muted hover:text-text"
              >
                Back to Sign In
              </button>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
