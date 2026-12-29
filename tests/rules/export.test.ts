import { describe, expect, it } from 'vitest';
import { buildCsvExport, buildJsonExport } from '../../src/lib/rules/export';
import type { HistoryDayView, TaskItem, UserProfile } from '../../src/types/drt';

const sampleProfile: UserProfile = {
  id: 'u1',
  username: 'GMS_User',
  email: 'user@example.com',
  bio: 'Consistent daily habits',
  avatarUrl: null,
  role: 'user',
  status: 'active',
  firstLoginDate: '2026-12-01',
  timezone: 'UTC',
  onboardingCompleted: true,
  mustChangePassword: false,
  createdAt: '2026-12-01T00:00:00Z'
};

const sampleTasks: TaskItem[] = [
  {
    id: 't1',
    userId: 'u1',
    name: 'Study, Deep Work',
    taskType: 'target_time',
    targetValue: 60,
    sortOrder: 0,
    createdDate: '2026-12-01',
    deletedDate: null,
    subtasks: [
      {
        id: 's1',
        taskId: 't1',
        title: 'Morning',
        sortOrder: 0,
        createdDate: '2026-12-01',
        deletedDate: null
      }
    ]
  }
];

const sampleHistory: HistoryDayView[] = [
  {
    date: '2026-12-01',
    overallPercentage: 100,
    averageMarks: 10,
    taskCount: 1,
    items: [
      {
        taskId: 't1',
        name: 'Study, Deep Work',
        taskType: 'target_time',
        targetValue: 60,
        ownValue: 60,
        ownPercentage: 100,
        finalPercentage: 100,
        marks: 10,
        subtasks: [{ id: 's1', title: 'Morning', completed: true }]
      }
    ]
  },
  {
    date: '2026-12-02',
    overallPercentage: 0,
    averageMarks: 0,
    taskCount: 0,
    items: []
  }
];

describe('DRT Export Utilities (Spec §11.1)', () => {
  it('generates complete valid JSON export with profile, tasks, subtasks, and history', () => {
    const raw = buildJsonExport(sampleProfile, sampleTasks, sampleHistory);
    const parsed = JSON.parse(raw);
    expect(parsed.application).toBe('Daily Routine Tracker (DRT)');
    expect(parsed.profile.username).toBe('GMS_User');
    expect(parsed.tasks).toHaveLength(1);
    expect(parsed.history).toHaveLength(2);
  });

  it('generates CSV export with proper comma escaping and empty-day indicator', () => {
    const csv = buildCsvExport(sampleTasks, sampleHistory);
    expect(csv).toContain('"Study, Deep Work"');
    expect(csv).toContain('No tasks were added on this date.');
    expect(csv).toContain('Morning: Done (100%)');
  });

  it('neutralizes CSV formula injection in task and subtask names while preserving numbers', () => {
    const formulaTasks: TaskItem[] = [
      {
        ...sampleTasks[0],
        id: 't-formula',
        name: '=HYPERLINK("https://evil.example","Click")',
        subtasks: [
          {
            id: 's-formula',
            taskId: 't-formula',
            title: '+SUM(1,2)',
            sortOrder: 0,
            createdDate: '2026-12-01',
            deletedDate: null
          }
        ]
      }
    ];
    const csv = buildCsvExport(formulaTasks, []);
    expect(csv).toContain(`"'=HYPERLINK(""https://evil.example"",""Click"")"`);
    expect(csv).toContain("'+SUM(1,2)");
    expect(csv).not.toMatch(/(?:^|,)=HYPERLINK/);
  });
});
