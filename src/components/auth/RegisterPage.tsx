import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Ticket, UserPlus } from 'lucide-react';
import { callEdgeFunction, isSupabaseConfigured } from '../../integrations/supabase/client';
import { detectDeviceTimezone } from '../../lib/rules/dates';
import { validateEmail, validatePassword, validateUsername } from '../../lib/rules/validation';
import { Button } from '../ui/Button';

interface RegisterPageProps {
  onNavigate: (route: '/login') => void;
}

export function RegisterPage({ onNavigate }: RegisterPageProps) {
  const [step, setStep] = useState<'invite' | 'details' | 'done'>('invite');
  const [invitePassword, setInvitePassword] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneMessage, setDoneMessage] = useState('');

  async function handleValidateInvite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!invitePassword.trim()) {
      setError('Please enter your invitation password.');
      return;
    }
    if (!isSupabaseConfigured) {
      setError('Supabase environment variables are not configured.');
      return;
    }

    setSubmitting(true);
    try {
      await callEdgeFunction('invitations', {
        action: 'validate',
        invitePassword: invitePassword.trim()
      });
      setStep('details');
    } catch (err) {
      setError((err as Error).message || 'Invalid or expired invitation password.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const uErr = validateUsername(username);
    if (uErr) return setError(uErr);
    const eErr = validateEmail(email);
    if (eErr) return setError(eErr);
    const pErr = validatePassword(password);
    if (pErr) return setError(pErr);

    setSubmitting(true);
    try {
      const res = await callEdgeFunction<{ message: string }>('invitations', {
        action: 'register',
        invitePassword: invitePassword.trim(),
        username: username.trim(),
        email: email.trim().toLowerCase(),
        password,
        timezone: detectDeviceTimezone()
      });
      setDoneMessage(res.message);
      setStep('done');
    } catch (err) {
      setError((err as Error).message || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-dvh bg-bg text-text flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <span className="inline-block rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold tracking-wider text-primary">
            INVITATION REGISTRATION
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight">Create Your DRT Account</h1>
        </div>

        <section className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
          {step === 'invite' && (
            <form onSubmit={handleValidateInvite} className="space-y-4" noValidate>
              <div>
                <label htmlFor="reg-invite" className="block text-sm font-medium">
                  Invitation Password
                </label>
                <input
                  id="reg-invite"
                  type="text"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  value={invitePassword}
                  onChange={(e) => {
                    setInvitePassword(e.target.value);
                    if (error) setError(null);
                  }}
                  className="mt-1.5 w-full"
                  placeholder="Enter invitation password shared by owner"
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
                loadingLabel="Checking..."
                className="w-full"
              >
                <Ticket className="h-4 w-4" aria-hidden="true" />
                Validate Invitation
              </Button>
            </form>
          )}

          {step === 'details' && (
            <form onSubmit={handleRegister} className="space-y-4" noValidate>
              <div>
                <label htmlFor="reg-username" className="block text-sm font-medium">
                  Username (Unicode and emojis supported)
                </label>
                <input
                  id="reg-username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="mt-1 w-full"
                  placeholder="Choose a unique username"
                />
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-sm font-medium">
                  Email Address (verification required)
                </label>
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full"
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
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pr-12"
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

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-danger bg-bg px-3.5 py-2.5 text-sm text-danger"
                >
                  {error}
                </div>
              )}

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setError(null);
                    setStep('invite');
                  }}
                >
                  Back
                </Button>
                <Button
                  type="submit"
                  loading={submitting}
                  loadingLabel="Creating..."
                  className="flex-1"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  Register Account
                </Button>
              </div>
            </form>
          )}

          {step === 'done' && (
            <div className="space-y-4 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-success" aria-hidden="true" />
              <p className="text-sm text-text">{doneMessage}</p>
              <Button onClick={() => onNavigate('/login')} className="w-full">
                Return to Sign In
              </Button>
            </div>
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
      </div>
    </main>
  );
}
