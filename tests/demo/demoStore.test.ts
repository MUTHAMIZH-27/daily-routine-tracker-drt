import { describe, expect, it, vi } from 'vitest';
import {
  DEMO_DURATION_MS,
  applyDemoAddTask,
  applyDemoDeleteAllData,
  applyDemoDeleteTasks,
  applyDemoEditTask,
  applyDemoSaveProgress,
  createInitialDemoData
} from '../../src/lib/data/demoStore';
import { addDays } from '../../src/lib/rules/dates';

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

  it('preserves past history snapshots when editing or deleting tasks today', () => {
    let demo = createInitialDemoData(new Date('2026-12-16T10:00:00Z'));
    const pastDate = addDays(demo.state.currentTrackingDate, -5);
    const pastBefore = JSON.stringify(demo.state.historyByDate[pastDate]);

    demo = applyDemoEditTask(demo, 'demo-task-problems', {
      name: 'Edited Problems',
      taskType: 'checkbox',
      targetValue: 1,
      subtasks: [],
      clearTodayOwnEntry: true
    });
    demo = applyDemoDeleteTasks(demo, ['demo-task-workout']);

    const pastAfter = JSON.stringify(demo.state.historyByDate[pastDate]);
    expect(pastAfter).toBe(pastBefore);
    expect(demo.state.todayProgress['demo-task-problems'].ownValue).toBe(0);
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
