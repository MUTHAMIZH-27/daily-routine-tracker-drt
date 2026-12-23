import { useCallback, useEffect, useState } from 'react';
import { FirstLoginOnboarding } from './components/auth/FirstLoginOnboarding';
import { LoginPage } from './components/auth/LoginPage';
import { OwnerLoginPage } from './components/auth/OwnerLoginPage';
import { OwnerSetupPage } from './components/auth/OwnerSetupPage';
import { RegisterPage } from './components/auth/RegisterPage';
import { SetPasswordPage } from './components/auth/SetPasswordPage';
import { DashboardPage } from './components/dashboard/DashboardPage';
import { HistoryPage } from './components/history/HistoryPage';
import { AppShell } from './components/layout/AppShell';
import { PerformancePage } from './components/performance/PerformancePage';
import { SettingsPage } from './components/settings/SettingsPage';
import { StatisticsPage } from './components/statistics/StatisticsPage';
import { TasksPage } from './components/tasks/TasksPage';
import { Button } from './components/ui/Button';
import { ToastContainer, type ToastMessage } from './components/ui/Toast';
import { supabase } from './integrations/supabase/client';
import { DrtProvider, useDrtStore } from './lib/data/useDrtStore';
import { applyThemeToDocument } from './lib/themes';
import type { NavSection } from './types/drt';

type PublicRoute =
  | '/login'
  | '/owner-login'
  | '/owner-setup'
  | '/register'
  | '/set-password'
  | '/demo';

function resolveInitialRoute(): PublicRoute {
  if (typeof window === 'undefined') return '/login';
  const path = window.location.pathname;
  if (
    path === '/owner-login' ||
    path === '/owner-setup' ||
    path === '/register' ||
    path === '/set-password' ||
    path === '/demo'
  ) {
    return path;
  }
  return '/login';
}

interface WorkspaceRouterProps {
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
  onForcePasswordChange: () => void;
}

function WorkspaceRouter({ onNotify, onForcePasswordChange }: WorkspaceRouterProps) {
  const { mode, loading, error, profile, signOut, refreshAll } = useDrtStore();
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');

  if (loading) {
    return (
      <main className="min-h-dvh bg-bg text-text flex items-center justify-center p-6">
        <div className="rounded-2xl border border-border bg-surface px-6 py-5 text-sm text-muted">
          Loading your Daily Routine Tracker...
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-dvh bg-bg text-text flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-danger bg-surface p-6 space-y-4">
          <h1 className="text-lg font-bold text-danger">Unable to Load Account</h1>
          <p className="text-sm text-text">{error}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void refreshAll()}>
              Retry
            </Button>
            <Button onClick={() => void signOut()}>Back to Sign In</Button>
          </div>
        </div>
      </main>
    );
  }

  if (mode === 'auth' && profile.mustChangePassword) {
    return (
      <SetPasswordPage
        isForcedChange
        onComplete={() => void refreshAll()}
        onBackToLogin={() => void signOut()}
      />
    );
  }

  if (mode === 'auth' && !profile.onboardingCompleted) {
    return <FirstLoginOnboarding />;
  }

  return (
    <AppShell activeSection={activeSection} onSelectSection={setActiveSection}>
      {activeSection === 'dashboard' && (
        <DashboardPage onNavigateSection={setActiveSection} />
      )}
      {activeSection === 'task' && (
        <TasksPage onNavigateSection={setActiveSection} onNotify={onNotify} />
      )}
      {activeSection === 'overall-performance' && <PerformancePage />}
      {activeSection === 'history' && <HistoryPage />}
      {activeSection === 'statistic' && <StatisticsPage />}
      {activeSection === 'setting' && (
        <SettingsPage
          onNotify={onNotify}
          onOpenChangePassword={onForcePasswordChange}
        />
      )}
    </AppShell>
  );
}

export function App() {
  const [route, setRoute] = useState<PublicRoute>(resolveInitialRoute);
  const [sessionMode, setSessionMode] = useState<'none' | 'demo' | 'auth'>(() =>
    resolveInitialRoute() === '/demo' ? 'demo' : 'none'
  );
  const [checkingSession, setCheckingSession] = useState<boolean>(Boolean(supabase));
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback(
    (message: string, tone: 'info' | 'success' | 'error' = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const navigate = useCallback((next: PublicRoute) => {
    setRoute(next);
    if (typeof window !== 'undefined' && window.location.pathname !== next) {
      window.history.pushState({}, '', next);
    }
  }, []);

  useEffect(() => {
    const onPop = () => {
      setRoute(resolveInitialRoute());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (!supabase) {
      setCheckingSession(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      if (data.session && window.location.pathname !== '/set-password') {
        setSessionMode('auth');
      }
      setCheckingSession(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setSessionMode('none');
        navigate('/set-password');
        return;
      }
      if (event === 'SIGNED_OUT') {
        setSessionMode('none');
        applyThemeToDocument('white');
        return;
      }
      if (event === 'SIGNED_IN' && session && window.location.pathname !== '/set-password') {
        setSessionMode('auth');
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [navigate]);

  if (checkingSession) {
    return (
      <main className="min-h-dvh bg-bg text-text flex items-center justify-center p-6">
        <div className="rounded-2xl border border-border bg-surface px-6 py-4 text-sm text-muted">
          Checking session...
        </div>
      </main>
    );
  }

  return (
    <>
      {sessionMode === 'demo' || sessionMode === 'auth' ? (
        <DrtProvider
          mode={sessionMode}
          onNotify={notify}
          onExitToLogin={() => {
            setSessionMode('none');
            navigate('/login');
          }}
        >
          <WorkspaceRouter
            onNotify={notify}
            onForcePasswordChange={() => {
              setSessionMode('none');
              navigate('/set-password');
            }}
          />
        </DrtProvider>
      ) : route === '/owner-login' ? (
        <OwnerLoginPage
          onNavigate={navigate}
          onAuthenticated={(mustChange) => {
            if (mustChange) {
              navigate('/set-password');
            } else {
              setSessionMode('auth');
            }
          }}
        />
      ) : route === '/owner-setup' ? (
        <OwnerSetupPage onNavigate={navigate} />
      ) : route === '/register' ? (
        <RegisterPage onNavigate={navigate} />
      ) : route === '/set-password' ? (
        <SetPasswordPage
          onComplete={() => {
            if (supabase) {
              supabase.auth.getSession().then(({ data }) => {
                if (data.session) setSessionMode('auth');
                else navigate('/login');
              });
            } else {
              navigate('/login');
            }
          }}
          onBackToLogin={() => navigate('/login')}
        />
      ) : (
        <LoginPage
          onEnterDemo={() => {
            navigate('/demo');
            setSessionMode('demo');
          }}
          onNavigate={navigate}
          onAuthenticated={(mustChange) => {
            if (mustChange) {
              navigate('/set-password');
            } else {
              setSessionMode('auth');
            }
          }}
        />
      )}

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </>
  );
}
