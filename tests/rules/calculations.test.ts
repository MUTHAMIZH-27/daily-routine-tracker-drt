import { describe, expect, it } from 'vitest';
import {
  calculateOverallPerformance,
  calculateOwnPercentage,
  calculateTaskResult,
  formatDisplayNumber,
  isTaskActiveOnDate,
  requiresLargeEntryConfirmation
} from '../../src/lib/rules/calculations';

describe('DRT Task & Overall Calculations (Spec §5, §6, §15)', () => {
  it('computes Target Time percentages and uncapped marks (30, 60, 90 of 60 min)', () => {
    expect(calculateOwnPercentage('target_time', 60, 30)).toBe(50);
    expect(calculateOwnPercentage('target_time', 60, 60)).toBe(100);
    expect(calculateOwnPercentage('target_time', 60, 90)).toBe(150);

    expect(calculateTaskResult('target_time', 60, 30, [], {}).marks).toBe(5);
    expect(calculateTaskResult('target_time', 60, 60, [], {}).marks).toBe(10);
    expect(calculateTaskResult('target_time', 60, 90, [], {}).marks).toBe(15);
  });

  it('computes Target Count identically (2, 4, 6 of 4)', () => {
    expect(calculateTaskResult('target_count', 4, 2, [], {})).toMatchObject({
      finalPercentage: 50,
      marks: 5
    });
    expect(calculateTaskResult('target_count', 4, 4, [], {})).toMatchObject({
      finalPercentage: 100,
      marks: 10
    });
    expect(calculateTaskResult('target_count', 4, 6, [], {})).toMatchObject({
      finalPercentage: 150,
      marks: 15
    });
  });

  it('computes Check Box (unchecked = 0%/0, checked = 100%/10)', () => {
    expect(calculateTaskResult('checkbox', 1, 0, [], {})).toMatchObject({
      finalPercentage: 0,
      marks: 0
    });
    expect(calculateTaskResult('checkbox', 1, 1, [], {})).toMatchObject({
      finalPercentage: 100,
      marks: 10
    });
  });

  it('computes Overall Performance average without capping at 100%', () => {
    const overall = calculateOverallPerformance([90, 80, 100, 110, 150]);
    expect(overall.overallPercentage).toBe(106);
    expect(overall.averageMarks).toBe(10.6);
    expect(overall.taskCount).toBe(5);
  });

  it('handles empty task list safely without division by zero', () => {
    expect(calculateOverallPerformance([])).toEqual({
      overallPercentage: 0,
      averageMarks: 0,
      taskCount: 0
    });
  });

  it('computes parent + subtasks equally weighted and unrounded internally', () => {
    // Spec 6.6 & 15: Study at 100% with subtasks 100% and 0% -> 66.6667% and 6.6667 marks
    const res1 = calculateTaskResult(
      'target_time',
      120,
      120,
      [{ id: 's1' }, { id: 's2' }],
      { s1: true, s2: false }
    );
    expect(formatDisplayNumber(res1.finalPercentage)).toBe('66.67');
    expect(formatDisplayNumber(res1.marks)).toBe('6.67');

    // Parent at 150% with two completed subtasks -> 116.67% and 11.67 marks
    const res2 = calculateTaskResult(
      'target_count',
      4,
      6,
      [{ id: 's1' }, { id: 's2' }],
      { s1: true, s2: true }
    );
    expect(formatDisplayNumber(res2.finalPercentage)).toBe('116.67');
    expect(formatDisplayNumber(res2.marks)).toBe('11.67');

    // Parent at 100% with 2 of 4 subtasks done -> 60% and 6 marks
    const res3 = calculateTaskResult(
      'checkbox',
      1,
      1,
      [{ id: 's1' }, { id: 's2' }, { id: 's3' }, { id: 's4' }],
      { s1: true, s2: true, s3: false, s4: false }
    );
    expect(res3.finalPercentage).toBe(60);
    expect(res3.marks).toBe(6);
  });

  it('requires confirmation for entries > 300% of target or > 24 hours of time', () => {
    expect(requiresLargeEntryConfirmation('target_time', 60, 180).required).toBe(false);
    expect(requiresLargeEntryConfirmation('target_time', 60, 181).required).toBe(true);
    expect(requiresLargeEntryConfirmation('target_time', 1000, 1441).required).toBe(true);
    expect(requiresLargeEntryConfirmation('target_count', 4, 12).required).toBe(false);
    expect(requiresLargeEntryConfirmation('target_count', 4, 13).required).toBe(true);
    expect(requiresLargeEntryConfirmation('checkbox', 1, 1).required).toBe(false);
  });

  it('treats tasks as active from createdDate through deletedDate inclusive', () => {
    const task = { createdDate: '2026-12-03', deletedDate: '2026-12-07' };
    expect(isTaskActiveOnDate(task, '2026-12-02')).toBe(false);
    expect(isTaskActiveOnDate(task, '2026-12-03')).toBe(true);
    expect(isTaskActiveOnDate(task, '2026-12-07')).toBe(true);
    expect(isTaskActiveOnDate(task, '2026-12-08')).toBe(false);
  });
});
