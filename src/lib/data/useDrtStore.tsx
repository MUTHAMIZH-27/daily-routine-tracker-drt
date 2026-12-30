
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from '../../integrations/supabase/client';
import { isTaskActiveOnDate } from '../rules/calculations';
import { applyThemeToDocument } from '../themes';
import {
  applyDemoAddTask,
  applyDemoChangeRefreshTime,
  applyDemoChangeTheme,
  applyDemoDeleteAllData,
  applyDemoDeleteTasks,
  applyDemoEditTask,
  applyDemoReorderTasks,
  applyDemoSaveProgress,
  applyDemoUpdateProfile,
  createInitialDemoData,
  type DemoInternalData
} from './demoStore';
import {
  loadSupabaseDrtState,
  supabaseAddTask,
  supabaseChangeRefreshTime,
  supabaseChangeTheme,
  supabaseDeleteAllUserData,
  supabaseDeleteTasks,
  supabaseEditTask,
  supabaseReorderTasks,
  supabaseSaveProgress,
  supabaseUpdateProfile
} from './supabaseStore';
import type {
  AddTaskInput,
  DrtContextValue,
  DrtStoreState,
  EditTaskInput,
  SaveProgressInput,
  UpdateProfileInput
} from './types';
import type { ThemeId } from '../../types/drt';

const DrtContext = createContext<DrtContextValue | null>(null);

interface DrtProviderProps {
  mode: 'demo' | 'auth';
  onExitToLogin: () => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
  children: React.ReactNode;
}

export function DrtProvider({ mode, onExitToLogin, onNotify, children }: DrtProviderProps) {
  const [demoData, setDemoData] = useState<DemoInternalData>(() => createInitialDemoData());
  const [authState, setAuthState] = useState<DrtStoreState | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(mode === 'auth');
  const [authSyncing, setAuthSyncing] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadAuth = useCallback(async (isInitial = false) => {
    if (mode !== 'auth') return;
    if (isInitial) setAuthLoading(true);
    else setAuthSyncing(true);
    setAuthError(null);
    try {
      const loaded = await loadSupabaseDrtState();
      setAuthState(loaded);
      applyThemeToDocument(loaded.theme);
    } catch (err) {
      const message = (err as Error).message || 'Failed to load account data.';
      setAuthError(message);
    } finally {
      setAuthLoading(false);
      setAuthSyncing(false);
    }
  }, [mode]);

  useEffect(() => {
    if (mode === 'demo') {
      const fresh = createInitialDemoData();
      setDemoData(fresh);
      applyThemeToDocument(fresh.state.theme);
      return;
    }
    void loadAuth(true);
  }, [mode, loadAuth]);

  // Enforce 24-hour View Only expiry in memory
  useEffect(() => {
    if (mode !== 'demo') return;
    const checkExpiry = () => {
      const expiresAt = demoData.state.demoExpiresAt;
      if (expiresAt !== null && Date.now() >= expiresAt) {
        const fresh = createInitialDemoData();
        setDemoData(fresh);
        applyThemeToDocument(fresh.state.theme);
        onNotify?.('View Only 24-hour session expired. Original sample data restored.', 'info');
      }
    };
    const timer = window.setInterval(checkExpiry, 30_000);
    return () => window.clearInterval(timer);
  }, [mode, demoData.state.demoExpiresAt, onNotify]);

  const checkDemoExpiryBeforeMutation = useCallback(
    (current: DemoInternalData): DemoInternalData => {
      if (current.state.demoExpiresAt !== null && Date.now() >= current.state.demoExpiresAt) {
        const fresh = createInitialDemoData();
        applyThemeToDocument(fresh.state.theme);
        onNotify?.('View Only 24-hour session expired. Sample data restored.', 'info');
        return fresh;
      }
      return current;
    },
    [onNotify]
  );

  const saveTaskProgress = useCallback(
    async (input: SaveProgressInput) => {
      if (mode === 'demo') {
        setDemoData((prev) => applyDemoSaveProgress(checkDemoExpiryBeforeMutation(prev), input));
        return;
      }
      setAuthSyncing(true);
      try {
        await supabaseSaveProgress(input);
        await loadAuth(false);
      } finally {
        setAuthSyncing(false);
      }
    },
    [mode, checkDemoExpiryBeforeMutation, loadAuth]
  );

  const addTask = useCallback(
    async (input: AddTaskInput) => {
      if (mode === 'demo') {
        setDemoData((prev) => applyDemoAddTask(checkDemoExpiryBeforeMutation(prev), input));
        return;
      }
      if (!authState) return;
      setAuthSyncing(true);
      try {
        const activeCount = authState.tasks.filter((t) =>
          isTaskActiveOnDate(t, authState.currentTrackingDate)
        ).length;
        await supabaseAddTask(
          authState.profile.id,
          authState.currentTrackingDate,
          activeCount,
          input
        );
        await loadAuth(false);
      } finally {
        setAuthSyncing(false);
      }
    },
    [mode, authState, checkDemoExpiryBeforeMutation, loadAuth]
  );

  const editTask = useCallback(
    async (taskId: string, input: EditTaskInput) => {
      if (mode === 'demo') {
        setDemoData((prev) =>
          applyDemoEditTask(checkDemoExpiryBeforeMutation(prev), taskId, input)
        );
        return;
      }
      if (!authState) return;
      const existing = authState.tasks.find((t) => t.id === taskId);
      if (!existing) throw new Error('Task not found.');
      setAuthSyncing(true);
      try {
        await supabaseEditTask(
          authState.profile.id,
          authState.currentTrackingDate,
          existing,
          input
        );
        await loadAuth(false);
      } finally {
        setAuthSyncing(false);
      }
    },
    [mode, authState, checkDemoExpiryBeforeMutation, loadAuth]
  );

  const deleteTasks = useCallback(
    async (taskIds: string[]) => {
      if (mode === 'demo') {
        setDemoData((prev) =>
          applyDemoDeleteTasks(checkDemoExpiryBeforeMutation(prev), taskIds)
        );
        return;
      }
      if (!authState) return;
      setAuthSyncing(true);
      try {
        await supabaseDeleteTasks(
          authState.profile.id,
          authState.currentTrackingDate,
          authState.tasks,
          taskIds
        );
        await loadAuth(false);
      } finally {
        setAuthSyncing(false);
      }
    },
    [mode, authState, checkDemoExpiryBeforeMutation, loadAuth]
  );

  const reorderTasks = useCallback(
    async (orderedActiveTaskIds: string[]) => {
      if (mode === 'demo') {
        setDemoData((prev) =>
          applyDemoReorderTasks(checkDemoExpiryBeforeMutation(prev), orderedActiveTaskIds)
        );
        return;
      }
      if (!authState) return;
      // Optimistically update task sortOrder in state for smooth drag UX
      const orderMap = new Map(orderedActiveTaskIds.map((id, idx) => [id, idx]));
      setAuthState((prev) =>
        prev
          ? {
              ...prev,
              tasks: prev.tasks.map((t) =>
                orderMap.has(t.id) ? { ...t, sortOrder: orderMap.get(t.id)! } : t
              )
            }
          : prev
      );
      await supabaseReorderTasks(authState.profile.id, orderedActiveTaskIds);
      await loadAuth(false);
    },
    [mode, authState, checkDemoExpiryBeforeMutation, loadAuth]
  );

  const updateProfile = useCallback(
    async (input: UpdateProfileInput) => {
      if (mode === 'demo') {
        setDemoData((prev) =>
          applyDemoUpdateProfile(checkDemoExpiryBeforeMutation(prev), input)
        );
        return;
      }
      if (!authState) return;
      setAuthSyncing(true);
      try {
        await supabaseUpdateProfile(authState.profile.id, input);
        await loadAuth(false);
      } finally {
        setAuthSyncing(false);
      }
    },
    [mode, authState, checkDemoExpiryBeforeMutation, loadAuth]
  );

  const changeTheme = useCallback(
    async (themeId: ThemeId) => {
      applyThemeToDocument(themeId);
      if (mode === 'demo') {
        setDemoData((prev) =>
          applyDemoChangeTheme(checkDemoExpiryBeforeMutation(prev), themeId)
        );
        return;
      }
      if (!authState) return;
      setAuthState((prev) => (prev ? { ...prev, theme: themeId } : prev));
      await supabaseChangeTheme(authState.profile.id, themeId);
    },
    [mode, authState, checkDemoExpiryBeforeMutation]
  );

  const changeRefreshTime = useCallback(
    async (minutesOfDay: number) => {
      if (mode === 'demo') {
        setDemoData((prev) =>
          applyDemoChangeRefreshTime(checkDemoExpiryBeforeMutation(prev), minutesOfDay)
        );
        return;
      }
      if (!authState) return;
      setAuthSyncing(true);
      try {
        await supabaseChangeRefreshTime(
          authState.profile.id,
          authState.currentTrackingDate,
          minutesOfDay
        );
        await loadAuth(false);
      } finally {
        setAuthSyncing(false);
      }
    },
    [mode, authState, checkDemoExpiryBeforeMutation, loadAuth]
  );

  const deleteAllUserData = useCallback(async () => {
    if (mode === 'demo') {
      setDemoData((prev) => applyDemoDeleteAllData(checkDemoExpiryBeforeMutation(prev)));
      return;
    }
    setAuthSyncing(true);
    try {
      await supabaseDeleteAllUserData();
      await loadAuth(false);
    } finally {
      setAuthSyncing(false);
    }
  }, [mode, checkDemoExpiryBeforeMutation, loadAuth]);

  const resetDemo = useCallback(() => {
    if (mode !== 'demo') return;
    const fresh = createInitialDemoData();
    setDemoData(fresh);
    applyThemeToDocument(fresh.state.theme);
  }, [mode]);

  const refreshAll = useCallback(async () => {
    if (mode === 'demo') {
      setDemoData((prev) => checkDemoExpiryBeforeMutation(prev));
      return;
    }
    await loadAuth(false);
  }, [mode, checkDemoExpiryBeforeMutation, loadAuth]);

  const signOut = useCallback(async () => {
    if (mode === 'demo') {
      const fresh = createInitialDemoData();
      setDemoData(fresh);
      applyThemeToDocument('white');
      onExitToLogin();
      return;
    }

    if (supabase) {
      const { error } = await supabase.auth.signOut();

      if (error) {
        throw error;
      }
    }

    setAuthState(null);
    applyThemeToDocument('white');
    onExitToLogin();
  }, [mode, onExitToLogin]);

  const baseState: DrtStoreState =
    mode === 'demo'
      ? demoData.state
      : authState ?? {
          mode: 'auth',
          loading: authLoading,
          syncing: authSyncing,
          error: authError,
          profile: {
            id: '',
            username: '',
            email: '',
            bio: '',
            avatarUrl: null,
            role: 'user',
            status: 'active',
            firstLoginDate: '2026-12-01',
            timezone: 'UTC',
            onboardingCompleted: true,
            mustChangePassword: false,
            createdAt: ''
          },
          theme: 'white',
          refreshPreference: {
            currentMinutes: 0,
            pendingMinutes: null,
            effectiveFromDate: null
          },
          currentTrackingDate: '2026-12-01',
          tasks: [],
          todayProgress: {},
          dailyPerformance: {},
          historyByDate: {},
          demoExpiresAt: null
        };

  const value: DrtContextValue = {
    ...baseState,
    loading: mode === 'demo' ? false : authLoading,
    syncing: mode === 'demo' ? false : authSyncing,
    error: mode === 'demo' ? null : authError,
    saveTaskProgress,
    addTask,
    editTask,
    deleteTasks,
    reorderTasks,
    updateProfile,
    changeTheme,
    changeRefreshTime,
    deleteAllUserData,
    resetDemo,
    refreshAll,
    signOut
  };

  return <DrtContext.Provider value={value}>{children}</DrtContext.Provider>;
}

export function useDrtStore(): DrtContextValue {
  const ctx = useContext(DrtContext);
  if (!ctx) {
    throw new Error('useDrtStore must be used inside DrtProvider.');
  }
  return ctx;
}
