import type {
  DailyPerformanceRecord,
  HistoryDayView,
  RefreshTimePreference,
  Subtask,
  SubtaskStateMap,
  TaskItem,
  TaskProgressRecord,
  TaskSnapshot,
  ThemeId,
  UserProfile
} from '../../types/drt';
import {
  calculateOverallPerformance,
  calculateTaskResult,
  getActiveSubtasksForDate,
  isTaskActiveOnDate
} from '../rules/calculations';
import {
  addDays,
  detectDeviceTimezone,
  enumerateDates,
  getCurrentTrackingDate
} from '../rules/dates';
import type {
  AddTaskInput,
  DrtStoreState,
  EditTaskInput,
  SaveProgressInput,
  UpdateProfileInput
} from './types';

export const DEMO_DURATION_MS = 24 * 60 * 60 * 1000;

export interface DemoInternalData {
  state: DrtStoreState;
  snapshotsByDate: Record<string, Record<string, TaskSnapshot>>;
  progressByDate: Record<string, Record<string, TaskProgressRecord>>;
}

let idCounter = 1;
function nextDemoId(prefix: string): string {
  idCounter += 1;
  return `demo-${prefix}-${idCounter}-${Math.random().toString(36).slice(2, 7)}`;
}

function buildSnapshotFromTask(task: TaskItem, date: string): TaskSnapshot {
  const activeSubs = getActiveSubtasksForDate(task, date);
  return {
    id: `snap-${task.id}-${date}`,
    userId: task.userId,
    trackingDate: date,
    taskId: task.id,
    name: task.name,
    taskType: task.taskType,
    targetValue: task.targetValue,
    sortOrder: task.sortOrder,
    subtasks: activeSubs.map((s) => ({
      id: s.id,
      title: s.title,
      sortOrder: s.sortOrder
    }))
  };
}

export function rebuildDemoHistory(
  tasks: TaskItem[],
  snapshotsByDate: Record<string, Record<string, TaskSnapshot>>,
  progressByDate: Record<string, Record<string, TaskProgressRecord>>,
  firstLoginDate: string,
  currentTrackingDate: string
): {
  dailyPerformance: Record<string, DailyPerformanceRecord>;
  historyByDate: Record<string, HistoryDayView>;
  todayProgress: Record<string, TaskProgressRecord>;
} {
  const dates = enumerateDates(firstLoginDate, currentTrackingDate);
  const dailyPerformance: Record<string, DailyPerformanceRecord> = {};
  const historyByDate: Record<string, HistoryDayView> = {};

  for (const date of dates) {
    const snapMap = snapshotsByDate[date] || {};
    const progMap = progressByDate[date] || {};
    const snapList = Object.values(snapMap).sort((a, b) => a.sortOrder - b.sortOrder);

    const items = snapList.map((snap) => {
      const prog = progMap[snap.taskId];
      const ownValue = prog ? prog.ownValue : 0;
      const subtaskStates = prog ? prog.subtaskStates : {};
      const calc = calculateTaskResult(
        snap.taskType,
        snap.targetValue,
        ownValue,
        snap.subtasks,
        subtaskStates
      );

      return {
        taskId: snap.taskId,
        name: snap.name,
        taskType: snap.taskType,
        targetValue: snap.targetValue,
        ownValue,
        ownPercentage: prog ? prog.ownPercentage : calc.ownPercentage,
        finalPercentage: prog ? prog.finalPercentage : calc.finalPercentage,
        marks: prog ? prog.marks : calc.marks,
        subtasks: snap.subtasks.map((s) => ({
          id: s.id,
          title: s.title,
          completed: Boolean(subtaskStates[s.id])
        }))
      };
    });

    const overall = calculateOverallPerformance(items.map((i) => i.finalPercentage));
    dailyPerformance[date] = {
      id: `perf-${date}`,
      userId: 'demo-user',
      trackingDate: date,
      overallPercentage: overall.overallPercentage,
      averageMarks: overall.averageMarks,
      taskCount: overall.taskCount,
      updatedAt: new Date().toISOString()
    };

    historyByDate[date] = {
      date,
      overallPercentage: overall.overallPercentage,
      averageMarks: overall.averageMarks,
      taskCount: overall.taskCount,
      items
    };
  }

  // Ensure today's progress map reflects current active tasks
  const todayProgress: Record<string, TaskProgressRecord> = {};
  const todayProgMap = progressByDate[currentTrackingDate] || {};
  for (const task of tasks) {
    if (!isTaskActiveOnDate(task, currentTrackingDate)) continue;
    if (todayProgMap[task.id]) {
      todayProgress[task.id] = todayProgMap[task.id];
    }
  }

  return { dailyPerformance, historyByDate, todayProgress };
}

/**
 * Creates a fresh, isolated in-memory View Only demo state.
 * Never touches localStorage, sessionStorage, or Supabase.
 */
export function createInitialDemoData(now = new Date()): DemoInternalData {
  const timezone = detectDeviceTimezone();
  const refreshPreference: RefreshTimePreference = {
    currentMinutes: 0,
    pendingMinutes: null,
    effectiveFromDate: null
  };
  const currentTrackingDate = getCurrentTrackingDate(now, timezone, refreshPreference);
  const firstLoginDate = addDays(currentTrackingDate, -36);
  const taskStartDate = addDays(firstLoginDate, 1);
  const readingDeletedDate = addDays(firstLoginDate, 15);

  const profile: UserProfile = {
    id: 'demo-user',
    username: 'Alex_Demo ✨',
    email: 'demo@viewonly.local',
    bio: 'Exploring Daily Routine Tracker in View Only sandbox mode.',
    avatarUrl: null,
    role: 'user',
    status: 'active',
    firstLoginDate,
    timezone,
    onboardingCompleted: true,
    mustChangePassword: false,
    createdAt: `${firstLoginDate}T08:00:00.000Z`
  };

  const tasks: TaskItem[] = [
    {
      id: 'demo-task-study',
      userId: 'demo-user',
      name: 'Deep Focus Study',
      taskType: 'target_time',
      targetValue: 60,
      sortOrder: 0,
      createdDate: taskStartDate,
      deletedDate: null,
      subtasks: [
        {
          id: 'demo-sub-1',
          taskId: 'demo-task-study',
          title: 'Morning Review',
          sortOrder: 0,
          createdDate: taskStartDate,
          deletedDate: null
        },
        {
          id: 'demo-sub-2',
          taskId: 'demo-task-study',
          title: 'Evening Practice',
          sortOrder: 1,
          createdDate: taskStartDate,
          deletedDate: null
        }
      ]
    },
    {
      id: 'demo-task-problems',
      userId: 'demo-user',
      name: 'Practice Problems',
      taskType: 'target_count',
      targetValue: 4,
      sortOrder: 1,
      createdDate: taskStartDate,
      deletedDate: null,
      subtasks: []
    },
    {
      id: 'demo-task-workout',
      userId: 'demo-user',
      name: 'Daily Mobility Check',
      taskType: 'checkbox',
      targetValue: 1,
      sortOrder: 2,
      createdDate: taskStartDate,
      deletedDate: null,
      subtasks: []
    },
    {
      id: 'demo-task-reading',
      userId: 'demo-user',
      name: 'Morning Reading',
      taskType: 'target_time',
      targetValue: 30,
      sortOrder: 3,
      createdDate: taskStartDate,
      deletedDate: readingDeletedDate,
      subtasks: []
    }
  ];

  const snapshotsByDate: Record<string, Record<string, TaskSnapshot>> = {};
  const progressByDate: Record<string, Record<string, TaskProgressRecord>> = {};
  const allDates = enumerateDates(firstLoginDate, currentTrackingDate);

  allDates.forEach((date, idx) => {
    snapshotsByDate[date] = {};
    progressByDate[date] = {};

    const activeTasks = tasks.filter((t) => isTaskActiveOnDate(t, date));
    for (const task of activeTasks) {
      snapshotsByDate[date][task.id] = buildSnapshotFromTask(task, date);

      let ownValue = 0;
      let subtaskStates: SubtaskStateMap = {};

      if (date === currentTrackingDate) {
        // Today starts partially done so visitor sees live donut + can interact immediately
        if (task.id === 'demo-task-study') {
          ownValue = 60;
          subtaskStates = { 'demo-sub-1': true, 'demo-sub-2': false };
        } else if (task.id === 'demo-task-problems') {
          ownValue = 5;
        }
      } else {
        // Create realistic pattern including consecutive zero streak (days 10..12) and >100% days
        const isZeroStreak = idx >= 10 && idx <= 12;
        const isSecondZeroGap = idx >= 26 && idx <= 27;
        if (!isZeroStreak && !isSecondZeroGap) {
          if (task.id === 'demo-task-study') {
            ownValue = idx % 5 === 0 ? 90 : idx % 3 === 0 ? 45 : 60;
            subtaskStates = {
              'demo-sub-1': true,
              'demo-sub-2': idx % 2 === 0
            };
          } else if (task.id === 'demo-task-problems') {
            ownValue = idx % 4 === 0 ? 6 : idx % 2 === 0 ? 4 : 3;
          } else if (task.id === 'demo-task-workout') {
            ownValue = idx % 3 === 0 ? 0 : 1;
          } else if (task.id === 'demo-task-reading') {
            ownValue = idx % 2 === 0 ? 35 : 30;
          }
        }
      }

      const activeSubs = getActiveSubtasksForDate(task, date);
      const calc = calculateTaskResult(
        task.taskType,
        task.targetValue,
        ownValue,
        activeSubs,
        subtaskStates
      );

      progressByDate[date][task.id] = {
        id: `prog-${task.id}-${date}`,
        userId: 'demo-user',
        trackingDate: date,
        taskId: task.id,
        ownValue,
        subtaskStates,
        ownPercentage: calc.ownPercentage,
        finalPercentage: calc.finalPercentage,
        marks: calc.marks,
        savedAt: `${date}T18:00:00.000Z`
      };
    }
  });

  const { dailyPerformance, historyByDate, todayProgress } = rebuildDemoHistory(
    tasks,
    snapshotsByDate,
    progressByDate,
    firstLoginDate,
    currentTrackingDate
  );

  return {
    state: {
      mode: 'demo',
      loading: false,
      syncing: false,
      error: null,
      profile,
      theme: 'white',
      refreshPreference,
      currentTrackingDate,
      tasks,
      todayProgress,
      dailyPerformance,
      historyByDate,
      demoExpiresAt: now.getTime() + DEMO_DURATION_MS
    },
    snapshotsByDate,
    progressByDate
  };
}

export function applyDemoSaveProgress(
  data: DemoInternalData,
  input: SaveProgressInput
): DemoInternalData {
  const { currentTrackingDate, tasks, profile } = data.state;
  const task = tasks.find((t) => t.id === input.taskId);
  if (!task || !isTaskActiveOnDate(task, currentTrackingDate)) {
    throw new Error('Task not found for today.');
  }

  const activeSubs = getActiveSubtasksForDate(task, currentTrackingDate);
  const normalizedOwn =
    task.taskType === 'checkbox' ? (input.ownValue >= 1 ? 1 : 0) : input.ownValue;
  const subtaskStates: SubtaskStateMap = {};
  for (const sub of activeSubs) {
    subtaskStates[sub.id] = Boolean(input.subtaskStates[sub.id]);
  }

  const calc = calculateTaskResult(
    task.taskType,
    task.targetValue,
    normalizedOwn,
    activeSubs,
    subtaskStates
  );

  const nextProgressByDate = {
    ...data.progressByDate,
    [currentTrackingDate]: {
      ...(data.progressByDate[currentTrackingDate] || {}),
      [task.id]: {
        id: `prog-${task.id}-${currentTrackingDate}`,
        userId: profile.id,
        trackingDate: currentTrackingDate,
        taskId: task.id,
        ownValue: normalizedOwn,
        subtaskStates,
        ownPercentage: calc.ownPercentage,
        finalPercentage: calc.finalPercentage,
        marks: calc.marks,
        savedAt: new Date().toISOString()
      }
    }
  };

  const nextSnapshotsByDate = {
    ...data.snapshotsByDate,
    [currentTrackingDate]: {
      ...(data.snapshotsByDate[currentTrackingDate] || {}),
      [task.id]: buildSnapshotFromTask(task, currentTrackingDate)
    }
  };

  const rebuilt = rebuildDemoHistory(
    tasks,
    nextSnapshotsByDate,
    nextProgressByDate,
    profile.firstLoginDate,
    currentTrackingDate
  );

  return {
    snapshotsByDate: nextSnapshotsByDate,
    progressByDate: nextProgressByDate,
    state: {
      ...data.state,
      ...rebuilt
    }
  };
}

export function applyDemoAddTask(
  data: DemoInternalData,
  input: AddTaskInput
): DemoInternalData {
  const { currentTrackingDate, tasks, profile } = data.state;
  const activeCount = tasks.filter((t) => isTaskActiveOnDate(t, currentTrackingDate)).length;
  const taskId = nextDemoId('task');

  const subtasks: Subtask[] = input.subtaskTitles.map((title, idx) => ({
    id: nextDemoId('sub'),
    taskId,
    title: title.trim(),
    sortOrder: idx,
    createdDate: currentTrackingDate,
    deletedDate: null
  }));

  const newTask: TaskItem = {
    id: taskId,
    userId: profile.id,
    name: input.name.trim(),
    taskType: input.taskType,
    targetValue: input.taskType === 'checkbox' ? 1 : input.targetValue,
    sortOrder: activeCount,
    createdDate: currentTrackingDate,
    deletedDate: null,
    subtasks
  };

  const nextTasks = [...tasks, newTask];
  const nextSnapshotsByDate = {
    ...data.snapshotsByDate,
    [currentTrackingDate]: {
      ...(data.snapshotsByDate[currentTrackingDate] || {}),
      [taskId]: buildSnapshotFromTask(newTask, currentTrackingDate)
    }
  };

  const nextProgressByDate = {
    ...data.progressByDate,
    [currentTrackingDate]: {
      ...(data.progressByDate[currentTrackingDate] || {}),
      [taskId]: {
        id: `prog-${taskId}-${currentTrackingDate}`,
        userId: profile.id,
        trackingDate: currentTrackingDate,
        taskId,
        ownValue: 0,
        subtaskStates: {},
        ownPercentage: 0,
        finalPercentage: 0,
        marks: 0,
        savedAt: new Date().toISOString()
      }
    }
  };

  const rebuilt = rebuildDemoHistory(
    nextTasks,
    nextSnapshotsByDate,
    nextProgressByDate,
    profile.firstLoginDate,
    currentTrackingDate
  );

  return {
    snapshotsByDate: nextSnapshotsByDate,
    progressByDate: nextProgressByDate,
    state: {
      ...data.state,
      tasks: nextTasks,
      ...rebuilt
    }
  };
}

export function applyDemoEditTask(
  data: DemoInternalData,
  taskId: string,
  input: EditTaskInput
): DemoInternalData {
  const { currentTrackingDate, tasks, profile } = data.state;
  const existing = tasks.find((t) => t.id === taskId);
  if (!existing) throw new Error('Task not found.');

  const incomingIds = new Set(input.subtasks.filter((s) => s.id).map((s) => s.id!));
  const updatedSubtasks: Subtask[] = [];

  // Preserve soft-deleted historical subtasks
  for (const oldSub of existing.subtasks) {
    if (!incomingIds.has(oldSub.id)) {
      if (oldSub.createdDate < currentTrackingDate && oldSub.deletedDate === null) {
        updatedSubtasks.push({ ...oldSub, deletedDate: addDays(currentTrackingDate, -1) });
      }
    }
  }

  input.subtasks.forEach((subInput, idx) => {
    const oldSub = subInput.id ? existing.subtasks.find((s) => s.id === subInput.id) : undefined;
    if (oldSub) {
      updatedSubtasks.push({
        ...oldSub,
        title: subInput.title.trim(),
        sortOrder: idx,
        deletedDate: null
      });
    } else {
      updatedSubtasks.push({
        id: nextDemoId('sub'),
        taskId,
        title: subInput.title.trim(),
        sortOrder: idx,
        createdDate: currentTrackingDate,
        deletedDate: null
      });
    }
  });

  const updatedTask: TaskItem = {
    ...existing,
    name: input.name.trim(),
    taskType: input.taskType,
    targetValue: input.taskType === 'checkbox' ? 1 : input.targetValue,
    subtasks: updatedSubtasks
  };

  const nextTasks = tasks.map((t) => (t.id === taskId ? updatedTask : t));
  const todayProg = data.progressByDate[currentTrackingDate]?.[taskId];
  const ownVal = input.clearTodayOwnEntry ? 0 : todayProg?.ownValue ?? 0;
  const subStates = todayProg?.subtaskStates ?? {};
  const activeSubs = getActiveSubtasksForDate(updatedTask, currentTrackingDate);
  const calc = calculateTaskResult(
    updatedTask.taskType,
    updatedTask.targetValue,
    ownVal,
    activeSubs,
    subStates
  );

  // Only update TODAY's snapshot & progress; past dates remain untouched!
  const nextSnapshotsByDate = {
    ...data.snapshotsByDate,
    [currentTrackingDate]: {
      ...(data.snapshotsByDate[currentTrackingDate] || {}),
      [taskId]: buildSnapshotFromTask(updatedTask, currentTrackingDate)
    }
  };

  const nextProgressByDate = {
    ...data.progressByDate,
    [currentTrackingDate]: {
      ...(data.progressByDate[currentTrackingDate] || {}),
      [taskId]: {
        id: todayProg?.id || `prog-${taskId}-${currentTrackingDate}`,
        userId: profile.id,
        trackingDate: currentTrackingDate,
        taskId,
        ownValue: ownVal,
        subtaskStates: subStates,
        ownPercentage: calc.ownPercentage,
        finalPercentage: calc.finalPercentage,
        marks: calc.marks,
        savedAt: new Date().toISOString()
      }
    }
  };

  const rebuilt = rebuildDemoHistory(
    nextTasks,
    nextSnapshotsByDate,
    nextProgressByDate,
    profile.firstLoginDate,
    currentTrackingDate
  );

  return {
    snapshotsByDate: nextSnapshotsByDate,
    progressByDate: nextProgressByDate,
    state: {
      ...data.state,
      tasks: nextTasks,
      ...rebuilt
    }
  };
}

export function applyDemoDeleteTasks(
  data: DemoInternalData,
  taskIds: string[]
): DemoInternalData {
  const { currentTrackingDate, tasks, profile } = data.state;
  const targetSet = new Set(taskIds);

  // Soft-delete: if created before today, end at yesterday so today no longer includes it
  // while past snapshots remain untouched. If created today, remove from today's active list & snapshot.
  const nextTasks: TaskItem[] = [];
  for (const t of tasks) {
    if (!targetSet.has(t.id)) {
      nextTasks.push(t);
      continue;
    }
    if (t.createdDate < currentTrackingDate) {
      nextTasks.push({
        ...t,
        deletedDate: addDays(currentTrackingDate, -1)
      });
    }
  }

  const todaySnaps = { ...(data.snapshotsByDate[currentTrackingDate] || {}) };
  const todayProgs = { ...(data.progressByDate[currentTrackingDate] || {}) };
  for (const id of taskIds) {
    delete todaySnaps[id];
    delete todayProgs[id];
  }

  const nextSnapshotsByDate = {
    ...data.snapshotsByDate,
    [currentTrackingDate]: todaySnaps
  };
  const nextProgressByDate = {
    ...data.progressByDate,
    [currentTrackingDate]: todayProgs
  };

  const rebuilt = rebuildDemoHistory(
    nextTasks,
    nextSnapshotsByDate,
    nextProgressByDate,
    profile.firstLoginDate,
    currentTrackingDate
  );

  return {
    snapshotsByDate: nextSnapshotsByDate,
    progressByDate: nextProgressByDate,
    state: {
      ...data.state,
      tasks: nextTasks,
      ...rebuilt
    }
  };
}

export function applyDemoReorderTasks(
  data: DemoInternalData,
  orderedActiveTaskIds: string[]
): DemoInternalData {
  const { currentTrackingDate, tasks, profile } = data.state;
  const orderMap = new Map(orderedActiveTaskIds.map((id, idx) => [id, idx]));

  const nextTasks = tasks.map((t) =>
    orderMap.has(t.id) ? { ...t, sortOrder: orderMap.get(t.id)! } : t
  );

  const todaySnaps = { ...(data.snapshotsByDate[currentTrackingDate] || {}) };
  for (const task of nextTasks) {
    if (todaySnaps[task.id]) {
      todaySnaps[task.id] = { ...todaySnaps[task.id], sortOrder: task.sortOrder };
    }
  }

  const nextSnapshotsByDate = {
    ...data.snapshotsByDate,
    [currentTrackingDate]: todaySnaps
  };

  const rebuilt = rebuildDemoHistory(
    nextTasks,
    nextSnapshotsByDate,
    data.progressByDate,
    profile.firstLoginDate,
    currentTrackingDate
  );

  return {
    ...data,
    snapshotsByDate: nextSnapshotsByDate,
    state: {
      ...data.state,
      tasks: nextTasks,
      ...rebuilt
    }
  };
}

export function applyDemoUpdateProfile(
  data: DemoInternalData,
  input: UpdateProfileInput
): DemoInternalData {
  const prev = data.state.profile;
  let nextAvatar = prev.avatarUrl;
  if (input.removeAvatar) {
    nextAvatar = null;
  } else if (input.avatarFile) {
    nextAvatar = URL.createObjectURL(input.avatarFile);
  }

  return {
    ...data,
    state: {
      ...data.state,
      profile: {
        ...prev,
        username: input.username !== undefined ? input.username.trim() : prev.username,
        bio: input.bio !== undefined ? input.bio : prev.bio,
        avatarUrl: nextAvatar,
        onboardingCompleted: input.onboardingCompleted ?? prev.onboardingCompleted,
        mustChangePassword: input.clearMustChangePassword ? false : prev.mustChangePassword
      }
    }
  };
}

export function applyDemoChangeTheme(
  data: DemoInternalData,
  theme: ThemeId
): DemoInternalData {
  return {
    ...data,
    state: {
      ...data.state,
      theme
    }
  };
}

export function applyDemoChangeRefreshTime(
  data: DemoInternalData,
  minutesOfDay: number
): DemoInternalData {
  const tomorrow = addDays(data.state.currentTrackingDate, 1);
  return {
    ...data,
    state: {
      ...data.state,
      refreshPreference: {
        ...data.state.refreshPreference,
        pendingMinutes: minutesOfDay,
        effectiveFromDate: tomorrow
      }
    }
  };
}

export function applyDemoDeleteAllData(data: DemoInternalData): DemoInternalData {
  const { profile, currentTrackingDate } = data.state;
  const dates = enumerateDates(profile.firstLoginDate, currentTrackingDate);
  const nextSnapshotsByDate: Record<string, Record<string, TaskSnapshot>> = {};
  const nextProgressByDate: Record<string, Record<string, TaskProgressRecord>> = {};
  for (const d of dates) {
    nextSnapshotsByDate[d] = {};
    nextProgressByDate[d] = {};
  }
  const rebuilt = rebuildDemoHistory(
    [],
    nextSnapshotsByDate,
    nextProgressByDate,
    profile.firstLoginDate,
    currentTrackingDate
  );
  return {
    snapshotsByDate: nextSnapshotsByDate,
    progressByDate: nextProgressByDate,
    state: {
      ...data.state,
      tasks: [],
      ...rebuilt
    }
  };
}
