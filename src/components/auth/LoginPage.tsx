import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Play, Shield, UserPlus } from 'lucide-react';
import {
  callEdgeFunction,
  isSupabaseConfigured,
  supabase
} from '../../integrations/supabase/client';
import { Button } from '../ui/Button';
import { DrtLogo } from '../ui/DrtLogo';

interface LoginPageProps {
  onEnterDemo: () => void;
  onNavigate: (route: '/owner-login' | '/register' | '/owner-setup') => void;
  onAuthenticated: (mustChangePassword: boolean) => void;
  onAuthLoadingChange?: (loading: boolean) => void;
}

export function LoginPage({
  onEnterDemo,
  onNavigate,
  onAuthenticated,
  onAuthLoadingChange
}: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!username.trim() || !password) {
      setError('Please enter both username and password.');
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      setError(
        'Backend authentication is not configured yet. You can explore the full interactive app in View Only mode below.'
      );
      return;
    }

    if (submitting) return;
    setSubmitting(true);
    onAuthLoadingChange?.(true);
    try {
      const res = await callEdgeFunction<{
        session: { access_token: string; refresh_token: string };
        mustChangePassword: boolean;
      }>('auth-login', {
        username: username.trim(),
        password,
        expectedRole: 'user'
      });

      const { error: sessionErr } = await supabase.auth.setSession({
        access_token: res.session.access_token,
        refresh_token: res.session.refresh_token
      });

      if (sessionErr) throw sessionErr;
      onAuthenticated(res.mustChangePassword);
    } catch (err) {
      setError((err as Error).message || 'Invalid username or password.');
    } finally {
      onAuthLoadingChange?.(false);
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
            DAILY ROUTINE TRACKER
          </span>
          <h1 className="mt-3 text-3xl font-bold tracking-tight">Sign in to DRT</h1>
          <p className="mt-1.5 text-sm text-muted">
            Normal user sign-in with your unique username and password.
          </p>
        </div>

        <section className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="login-username" className="block text-sm font-medium text-text">
                Username
              </label>
              <input
                id="login-username"
                name="username"
                type="text"
                autoComplete="username"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError(null);
                }}
                className="mt-1.5 w-full"
                placeholder="Enter your username"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-text">
                Password
              </label>
              <div className="relative mt-1.5 flex items-center">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  className="w-full pr-12"
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1.5 inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-text"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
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
              loadingLabel="Signing in..."
              className="w-full"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              Sign In
            </Button>
          </form>

          <div className="mt-5 border-t border-border pt-4 space-y-3">
            <Button
              variant="secondary"
              onClick={onEnterDemo}
              className="w-full"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              View Only (Interactive Demo)
            </Button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <Button
                variant="outline"
                onClick={() => onNavigate('/register')}
                className="w-full"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Create Account
              </Button>
              <Button
                variant="outline"
                onClick={() => onNavigate('/owner-login')}
                className="w-full"
              >
                <Shield className="h-4 w-4" aria-hidden="true" />
                Owner Login
              </Button>
            </div>

            <p className="text-center text-xs text-muted">
              Forgot your password? Ask the DRT owner to send a single-use reset link to your
              registered email.
            </p>
          </div>
        </section>

        <p className="text-center text-xs font-semibold tracking-wider text-muted">
          DEVELOPED BY GMS ✨
        </p>
      </div>
    </main>
  );
}
