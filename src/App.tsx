import { useCallback, useEffect, useRef, useState } from 'react';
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
import { LogoLoader } from './components/ui/LogoLoader';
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
  onBootReady: () => void;
}

function WorkspaceRouter({
  onNotify,
  onForcePasswordChange,
  onBootReady
}: WorkspaceRouterProps) {
  const { mode, loading, error, profile, signOut, refreshAll } = useDrtStore();
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [sectionVisitKey, setSectionVisitKey] = useState<number>(0);

  const handleSelectSection = useCallback((section: NavSection) => {
    setActiveSection(section);
    setSectionVisitKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (!loading) {
      onBootReady();
    }
  }, [loading, onBootReady]);

  if (loading) {
    return null;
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
    <AppShell activeSection={activeSection} onSelectSection={handleSelectSection}>
      <div key={activeSection} className="drt-page-enter">
        {activeSection === 'dashboard' && (
          <DashboardPage onNavigateSection={handleSelectSection} visitKey={sectionVisitKey} />
        )}
        {activeSection === 'task' && (
          <TasksPage onNavigateSection={handleSelectSection} onNotify={onNotify} />
        )}
        {activeSection === 'overall-performance' && <PerformancePage visitKey={sectionVisitKey} />}
        {activeSection === 'history' && <HistoryPage />}
        {activeSection === 'statistic' && <StatisticsPage visitKey={sectionVisitKey} />}
        {activeSection === 'setting' && (
          <SettingsPage
            onNotify={onNotify}
            onOpenChangePassword={onForcePasswordChange}
          />
        )}
      </div>
    </AppShell>
  );
}

export function App() {
  const [route, setRoute] = useState<PublicRoute>(resolveInitialRoute);
  const [sessionMode, setSessionMode] = useState<'none' | 'demo' | 'auth'>(() =>
    resolveInitialRoute() === '/demo' ? 'demo' : 'none'
  );
  const [checkingSession, setCheckingSession] = useState<boolean>(
    () => Boolean(supabase) && resolveInitialRoute() !== '/demo'
  );
  const [authenticating, setAuthenticating] = useState<boolean>(false);
  const [authBootComplete, setAuthBootComplete] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastTimersRef = useRef<Map<string, number>>(new Map());

  const isBootLoading =
    checkingSession ||
    authenticating ||
    (sessionMode === 'auth' && !authBootComplete);

  const handleBootReady = useCallback(() => {
    setAuthBootComplete(true);
  }, []);

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const notify = useCallback(
    (message: string, tone: 'info' | 'success' | 'error' = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, message, tone }]);
      const timer = window.setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
      toastTimersRef.current.set(id, timer);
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

    let active = true;

    if (window.location.pathname === '/demo') {
      setCheckingSession(false);
    } else {
      supabase.auth
        .getSession()
        .then(({ data, error }) => {
          if (!active) return;
          if (error) {
            notify('Unable to restore your session. Please sign in again.', 'error');
          } else if (
            data.session &&
            window.location.pathname !== '/set-password' &&
            window.location.pathname !== '/demo'
          ) {
            setSessionMode('auth');
          }
          setCheckingSession(false);
        })
        .catch(() => {
          if (!active) return;
          notify('Unable to check your session. Please sign in again.', 'error');
          setCheckingSession(false);
        });
    }

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setSessionMode('none');
        setAuthBootComplete(false);
        navigate('/set-password');
        return;
      }
      if (event === 'SIGNED_OUT') {
        setSessionMode('none');
        setAuthBootComplete(false);
        applyThemeToDocument('white');
        return;
      }
      if (
        event === 'SIGNED_IN' &&
        session &&
        window.location.pathname !== '/set-password' &&
        window.location.pathname !== '/demo'
      ) {
        setSessionMode('auth');
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [navigate, notify]);

  return (
    <>
      {!checkingSession ? (
        sessionMode === 'demo' || sessionMode === 'auth' ? (
          <DrtProvider
            mode={sessionMode}
            onNotify={notify}
            onExitToLogin={() => {
              setSessionMode('none');
              setAuthBootComplete(false);
              navigate('/login');
            }}
          >
            <WorkspaceRouter
              onNotify={notify}
              onBootReady={handleBootReady}
              onForcePasswordChange={() => {
                setSessionMode('none');
                setAuthBootComplete(false);
                navigate('/set-password');
              }}
            />
          </DrtProvider>
        ) : route === '/owner-login' ? (
          <OwnerLoginPage
            onNavigate={navigate}
            onAuthLoadingChange={setAuthenticating}
            onAuthenticated={(mustChange) => {
              if (mustChange) {
                setAuthenticating(false);
                navigate('/set-password');
              } else {
                setAuthBootComplete(false);
                setSessionMode('auth');
                setAuthenticating(false);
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
                supabase.auth
                  .getSession()
                  .then(({ data, error }) => {
                    if (!error && data.session) {
                      setAuthBootComplete(false);
                      setSessionMode('auth');
                    } else {
                      navigate('/login');
                    }
                  })
                  .catch(() => {
                    notify('Unable to verify session. Please sign in.', 'error');
                    navigate('/login');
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
            onAuthLoadingChange={setAuthenticating}
            onAuthenticated={(mustChange) => {
              if (mustChange) {
                setAuthenticating(false);
                navigate('/set-password');
              } else {
                setAuthBootComplete(false);
                setSessionMode('auth');
                setAuthenticating(false);
              }
            }}
          />
        )
      ) : null}

      {isBootLoading ? (
        <LogoLoader
          message={
            checkingSession
              ? 'Checking session...'
              : authenticating
                ? 'Signing in...'
                : 'Loading your Daily Routine Tracker...'
          }
        />
      ) : null}

      <ToastContainer
        toasts={toasts}
        onDismiss={dismissToast}
      />
    </>
  );
}
