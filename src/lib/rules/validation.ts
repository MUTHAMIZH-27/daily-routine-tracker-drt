import type { TaskType } from '../../types/drt';

export function validateUsername(username: string): string | null {
  const trimmed = username.trim();
  if (trimmed.length === 0) {
    return 'Username is required.';
  }
  if (trimmed.length > 64) {
    return 'Username must be 64 characters or fewer.';
  }
  return null;
}

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return 'Email address is required.';
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(trimmed)) {
    return 'Please enter a valid email address.';
  }
  return null;
}

export function validatePassword(password: string): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (password.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  return null;
}

export function validateTaskInput(
  name: string,
  taskType: TaskType,
  targetValue: number,
  subtaskTitles: string[]
): string | null {
  const trimmedName = name.trim();
  if (!trimmedName) {
    return 'Task name is required.';
  }
  if (trimmedName.length > 120) {
    return 'Task name must be 120 characters or fewer.';
  }
  if (taskType !== 'checkbox') {
    if (!Number.isFinite(targetValue) || targetValue <= 0) {
      return taskType === 'target_time'
        ? 'Target time must be greater than 0 minutes.'
        : 'Target count must be greater than 0.';
    }
  }
  for (const title of subtaskTitles) {
    if (!title.trim()) {
      return 'Subtask titles cannot be blank.';
    }
    if (title.trim().length > 160) {
      return 'Subtask titles must be 160 characters or fewer.';
    }
  }
  return null;
}

export function validateProgressEntry(value: number): string | null {
  if (!Number.isFinite(value) || value < 0) {
    return 'Progress value must be 0 or greater.';
  }
  return null;
}
