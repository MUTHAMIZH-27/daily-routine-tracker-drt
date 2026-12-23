import type {
  DailyPerformanceRecord,
  HistoryDayView,
  RefreshTimePreference,
  SubtaskStateMap,
  TaskItem,
  TaskProgressRecord,
  TaskType,
  ThemeId,
  UserProfile
} from '../../types/drt';

export interface SaveProgressInput {
  taskId: string;
  ownValue: number;
  subtaskStates: SubtaskStateMap;
  confirmLargeEntry?: boolean;
}

export interface AddTaskInput {
  name: string;
  taskType: TaskType;
  targetValue: number;
  subtaskTitles: string[];
}

export interface EditTaskInput {
  name: string;
  taskType: TaskType;
  targetValue: number;
  subtasks: Array<{
    id?: string;
    title: string;
  }>;
  clearTodayOwnEntry?: boolean;
}

export interface UpdateProfileInput {
  username?: string;
  bio?: string;
  avatarFile?: Blob | File | null;
  removeAvatar?: boolean;
  onboardingCompleted?: boolean;
  clearMustChangePassword?: boolean;
}

export interface DrtStoreState {
  mode: 'demo' | 'auth';
  loading: boolean;
  syncing: boolean;
  error: string | null;
  profile: UserProfile;
  theme: ThemeId;
  refreshPreference: RefreshTimePreference;
  currentTrackingDate: string;
  tasks: TaskItem[];
  todayProgress: Record<string, TaskProgressRecord>;
  dailyPerformance: Record<string, DailyPerformanceRecord>;
  historyByDate: Record<string, HistoryDayView>;
  demoExpiresAt: number | null;
}

export interface DrtStoreActions {
  saveTaskProgress: (input: SaveProgressInput) => Promise<void>;
  addTask: (input: AddTaskInput) => Promise<void>;
  editTask: (taskId: string, input: EditTaskInput) => Promise<void>;
  deleteTasks: (taskIds: string[]) => Promise<void>;
  reorderTasks: (orderedActiveTaskIds: string[]) => Promise<void>;
  updateProfile: (input: UpdateProfileInput) => Promise<void>;
  changeTheme: (themeId: ThemeId) => Promise<void>;
  changeRefreshTime: (minutesOfDay: number) => Promise<void>;
  deleteAllUserData: () => Promise<void>;
  resetDemo: () => void;
  refreshAll: () => Promise<void>;
  signOut: () => Promise<void>;
}

export type DrtContextValue = DrtStoreState & DrtStoreActions;
