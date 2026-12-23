
import { describe, expect, it, vi } from 'vitest';
import {
  DEMO_DURATION_MS,
  applyDemoAddTask,
  applyDemoDeleteAllData,
  applyDemoDeleteTasks,
  applyDemoSaveProgress,
  createInitialDemoData
} from '../../src/lib/data/demoStore';
import { addDays } from '../../src/lib/rules/dates';
import { isTaskActiveOnDate } from '../../src/lib/rules/calculations';

describe('View Only Demo Isolation & Sandbox Behavior (Spec §3.4)', () => {
  it('initializes realistic multi-month sample data purely in memory without touching storage', () => {
    const localSetSpy = vi.spyOn(Storage.prototype, 'setItem');
    const localGetSpy = vi.spyOn(Storage.prototype, 'getItem');

    const now = new Date('2026-12-16T10:00:00Z');
    const demo = createInitialDemoData(now);

    expect(localSetSpy).not.toHaveBeenCalled();
    expect(localGetSpy).not.toHaveBeenCalled();
    expect(demo.state.mode).toBe('demo');
    expect(demo.state.tasks.length).toBeGreaterThanOrEqual(4);
    expect(demo.state.demoExpiresAt).toBe(now.getTime() + DEMO_DURATION_MS);

    // Day 1 has no tasks -> empty history day exists
    const firstDayHistory = demo.state.historyByDate[demo.state.profile.firstLoginDate];
    expect(firstDayHistory).toBeDefined();
    expect(firstDayHistory.items).toHaveLength(0);

    localSetSpy.mockRestore();
    localGetSpy.mockRestore();
  });

  it('recalculates marks and overall performance immediately when saving progress in memory', () => {
    let demo = createInitialDemoData(new Date('2026-12-16T10:00:00Z'));
    demo = applyDemoSaveProgress(demo, {
      taskId: 'demo-task-problems',
      ownValue: 8, // target 4 -> 200%, 20 marks
      subtaskStates: {}
    });

    const todayProg = demo.state.todayProgress['demo-task-problems'];
    expect(todayProg.finalPercentage).toBe(200);
    expect(todayProg.marks).toBe(20);
    expect(demo.state.dailyPerformance[demo.state.currentTrackingDate].overallPercentage).toBeGreaterThan(
      0
    );
  });

  it('preserves today and past history when deleting existing and newly created tasks', () => {
    let demo = createInitialDemoData(new Date('2026-12-16T10:00:00Z'));

    const today = demo.state.currentTrackingDate;
    const tomorrow = addDays(today, 1);
    const pastDate = addDays(today, -5);

    const pastBefore = JSON.stringify(demo.state.historyByDate[pastDate]);

    // Save today's progress for an existing task.
    demo = applyDemoSaveProgress(demo, {
      taskId: 'demo-task-workout',
      ownValue: 1,
      subtaskStates: {}
    });

    const oldTaskProgress = demo.progressByDate[today]['demo-task-workout'];
    const oldTaskSnapshot = demo.snapshotsByDate[today]['demo-task-workout'];

    // Add a task created today.
    demo = applyDemoAddTask(demo, {
      name: 'Today Only Task',
      taskType: 'checkbox',
      targetValue: 1,
      subtaskTitles: []
    });

    const newTask = demo.state.tasks.find((task) => task.name === 'Today Only Task');
    expect(newTask).toBeDefined();

    const newTaskId = newTask!.id;
    const newTaskProgress = demo.progressByDate[today][newTaskId];
    const newTaskSnapshot = demo.snapshotsByDate[today][newTaskId];

    // Delete both the existing task and the task created today.
    demo = applyDemoDeleteTasks(demo, ['demo-task-workout', newTaskId]);

    const deletedOldTask = demo.state.tasks.find((task) => task.id === 'demo-task-workout');
    const deletedNewTask = demo.state.tasks.find((task) => task.id === newTaskId);

    expect(deletedOldTask?.deletedDate).toBe(today);
    expect(deletedNewTask?.deletedDate).toBe(today);

    // Today's saved progress and snapshots must remain unchanged.
    expect(demo.progressByDate[today]['demo-task-workout']).toEqual(oldTaskProgress);
    expect(demo.snapshotsByDate[today]['demo-task-workout']).toEqual(oldTaskSnapshot);
    expect(demo.progressByDate[today][newTaskId]).toEqual(newTaskProgress);
    expect(demo.snapshotsByDate[today][newTaskId]).toEqual(newTaskSnapshot);

    // Both tasks remain active on today.
    expect(isTaskActiveOnDate(deletedOldTask!, today)).toBe(true);
    expect(isTaskActiveOnDate(deletedNewTask!, today)).toBe(true);

    // Neither task should be active tomorrow.
    expect(isTaskActiveOnDate(deletedOldTask!, tomorrow)).toBe(false);
    expect(isTaskActiveOnDate(deletedNewTask!, tomorrow)).toBe(false);

    // Both tasks remain in today's history and performance.
    const todayHistory = demo.state.historyByDate[today];
    expect(todayHistory.items.some((item) => item.taskId === 'demo-task-workout')).toBe(true);
    expect(todayHistory.items.some((item) => item.taskId === newTaskId)).toBe(true);

    // Earlier history must remain unchanged.
    expect(JSON.stringify(demo.state.historyByDate[pastDate])).toBe(pastBefore);
  });

  it('supports adding tasks and deleting all data while keeping dates since first login', () => {
    let demo = createInitialDemoData(new Date('2026-12-16T10:00:00Z'));
    demo = applyDemoAddTask(demo, {
      name: 'New Habit',
      taskType: 'checkbox',
      targetValue: 1,
      subtaskTitles: ['Step A']
    });
    expect(demo.state.tasks.some((t) => t.name === 'New Habit')).toBe(true);

    demo = applyDemoDeleteAllData(demo);
    expect(demo.state.tasks).toHaveLength(0);
    expect(Object.keys(demo.state.historyByDate).length).toBeGreaterThanOrEqual(37);
    expect(demo.state.profile.username).toBe('Alex_Demo ✨');
  });
});
