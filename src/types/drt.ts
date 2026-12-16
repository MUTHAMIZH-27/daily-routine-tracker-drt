export type UserRole = 'owner' | 'user';
export type AccountStatus = 'active' | 'disabled';

export type TaskType = 'target_time' | 'target_count' | 'checkbox';

export type ThemeId =
  | 'neon-developer'
  | 'white'
  | 'amber-charcoal'
  | 'sage-forest'
  | 'terracotta'
  | 'monochrome';

export type NavSection =
  | 'dashboard'
  | 'task'
  | 'overall-performance'
  | 'history'
  | 'statistic'
  | 'setting';

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  bio: string;
  avatarUrl: string | null;
  role: UserRole;
  status: AccountStatus;
  firstLoginDate: string; // YYYY-MM-DD in user's locked timezone
  timezone: string; // IANA timezone captured at first login
  onboardingCompleted: boolean;
  mustChangePassword: boolean;
  createdAt: string;
}

export interface Subtask {
  id: string;
  taskId: string;
  title: string;
  sortOrder: number;
  createdDate: string; // YYYY-MM-DD
  deletedDate: string | null; // YYYY-MM-DD or null if active
}

export interface TaskItem {
  id: string;
  userId: string;
  name: string;
  taskType: TaskType;
  targetValue: number; // minutes for target_time, count for target_count, 1 for checkbox
  sortOrder: number;
  createdDate: string; // YYYY-MM-DD
  deletedDate: string | null; // YYYY-MM-DD or null if active
  subtasks: Subtask[];
}

export interface SubtaskStateMap {
  [subtaskId: string]: boolean;
}

export interface TaskProgressRecord {
  id: string;
  userId: string;
  trackingDate: string; // YYYY-MM-DD
  taskId: string;
  ownValue: number; // minutes for target_time, count for target_count, 0/1 for checkbox
  subtaskStates: SubtaskStateMap;
  ownPercentage: number; // unrounded
  finalPercentage: number; // unrounded
  marks: number; // unrounded
  savedAt: string;
}

export interface TaskSnapshot {
  id: string;
  userId: string;
  trackingDate: string; // YYYY-MM-DD
  taskId: string;
  name: string;
  taskType: TaskType;
  targetValue: number;
  sortOrder: number;
  subtasks: Array<{
    id: string;
    title: string;
    sortOrder: number;
  }>;
}

export interface DailyPerformanceRecord {
  id: string;
  userId: string;
  trackingDate: string; // YYYY-MM-DD
  overallPercentage: number; // unrounded
  averageMarks: number; // unrounded
  taskCount: number;
  updatedAt: string;
}

export interface RefreshTimePreference {
  currentMinutes: number; // 0..1439 (default 0 = 12:00 AM)
  pendingMinutes: number | null; // takes effect on effectiveFromDate
  effectiveFromDate: string | null; // YYYY-MM-DD
}

export interface InvitationRecord {
  id: string;
  codeHint: string; // masked hint e.g. DRT-••••-9A2F (never raw password after creation)
  maxUses: number | null;
  usesCount: number;
  expiresAt: string | null;
  revoked: boolean;
  createdAt: string;
}

export interface ManagedUserSummary {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  status: AccountStatus;
  createdAt: string;
}

export interface HistoryDayView {
  date: string; // YYYY-MM-DD
  overallPercentage: number;
  averageMarks: number;
  taskCount: number;
  items: Array<{
    taskId: string;
    name: string;
    taskType: TaskType;
    targetValue: number;
    ownValue: number;
    ownPercentage: number;
    finalPercentage: number;
    marks: number;
    subtasks: Array<{
      id: string;
      title: string;
      completed: boolean;
    }>;
  }>;
}
