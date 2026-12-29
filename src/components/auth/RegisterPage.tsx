import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, UserPlus } from 'lucide-react';
import { callEdgeFunction, isSupabaseConfigured } from '../../integrations/supabase/client';
import { detectDeviceTimezone } from '../../lib/rules/dates';
import { validateEmail, validatePassword, validateUsername } from '../../lib/rules/validation';
import { Button } from '../ui/Button';
import { DrtLogo } from '../ui/DrtLogo';

interface RegisterPageProps {
  onNavigate: (route: '/login') => void;
}

export function RegisterPage({ onNavigate }: RegisterPageProps) {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const uErr = validateUsername(username);
    if (uErr) return setError(uErr);
    const eErr = validateEmail(email);
    if (eErr) return setError(eErr);
    const pErr = validatePassword(password);
    if (pErr) return setError(pErr);
    if (password !== confirmPassword) {
      return setError('Passwords do not match.');
    }

    if (!isSupabaseConfigured) {
      return setError('Backend registration is not configured yet. Try View Only mode from the login screen.');
    }

    setSubmitting(true);
    try {
      // Public registration NEVER sends a role — the server always assigns normal-user role ('user').
      const res = await callEdgeFunction<{ message: string }>('auth-register', {
        username: username.trim(),
        email: email.trim().toLowerCase(),
        password,
        timezone: detectDeviceTimezone()
      });
      setDoneMessage(
        res.message || 'Account created! You can now sign in with your username and password.'
      );
    } catch (err) {
      setError((err as Error).message || 'Registration failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-dvh bg-bg text-text flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <DrtLogo size={64} className="mx-auto mb-2 h-16 w-16" />
          <p className="drt-title-reveal mb-2 text-lg font-extrabold tracking-[0.28em] text-primary pl-[0.28em]">
            DRT
          </p>
          <span className="inline-block rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold tracking-wider text-primary">
            CREATE ACCOUNT
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight">Join Daily Routine Tracker</h1>
          <p className="mt-1 text-sm text-muted">
            Create your free personal account to track daily routines and progress.
          </p>
        </div>

        <section className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
          {doneMessage ? (
            <div className="space-y-4 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-success" aria-hidden="true" />
              <p className="text-sm text-text">{doneMessage}</p>
              <Button onClick={() => onNavigate('/login')} className="w-full">
                Sign In to Your Account
              </Button>
            </div>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4" noValidate>
              <div>
                <label htmlFor="reg-username" className="block text-sm font-medium">
                  Username (Unicode and emojis supported)
                </label>
                <input
                  id="reg-username"
                  type="text"
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  disabled={submitting}
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (error) setError(null);
                  }}
                  className="mt-1 w-full disabled:opacity-60"
                  placeholder="Choose a unique username"
                />
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-sm font-medium">
                  Email Address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  required
                  disabled={submitting}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  className="mt-1 w-full disabled:opacity-60"
                  placeholder="you@example.com"
                />
              </div>

              <div>
                <label htmlFor="reg-password" className="block text-sm font-medium">
                  Password (at least 8 characters)
                </label>
                <div className="relative mt-1 flex items-center">
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    disabled={submitting}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    className="w-full pr-12 disabled:opacity-60"
                    placeholder="Create a strong password"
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
                <label htmlFor="reg-confirm-password" className="block text-sm font-medium">
                  Confirm Password
                </label>
                <input
                  id="reg-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  disabled={submitting}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  className="mt-1 w-full disabled:opacity-60"
                  placeholder="Re-enter your password"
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
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Create Account
              </Button>
            </form>
          )}

          <div className="mt-5 border-t border-border pt-4">
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-text"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Sign In
            </button>
          </div>
        </section>

        <p className="text-center text-xs font-semibold tracking-wider text-muted">
          DEVELOPED BY GMS ✨
        </p>
      </div>
    </main>
  );
}
