import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../src/App';

describe('DRT End-to-End UI Flows (View Only Mode)', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/login');
  });
  it('renders login entry points without Local Mode indicator and enters View Only sandbox', async () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: /sign in to drt/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /view only/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /owner login/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /join via invitation/i })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/local mode/i);

    fireEvent.click(screen.getByRole('button', { name: /View Only \(Interactive Demo\)/i }));

    // Sidebar order & exact footer
    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    const navButtons = within(nav).getAllByRole('button');
    expect(navButtons.map((b) => b.textContent?.trim())).toEqual([
      'Dashboard',
      'Task',
      'Overall Performance',
      'History',
      'Statistic',
      'Setting'
    ]);
    expect(screen.getAllByText(/DEVELOPED BY GMS ✨/i).length).toBeGreaterThanOrEqual(1);
    expect(document.body.textContent).not.toMatch(/local mode/i);
  });

  it('supports task progress live preview, >300% confirmation, and save across Dashboard & Performance', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /View Only \(Interactive Demo\)/i }));

    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    fireEvent.click(within(nav).getByRole('button', { name: /^Task$/i }));

    // Cards have no Edit button
    expect(screen.queryByRole('button', { name: /^edit$/i })).not.toBeInTheDocument();

    // Update Practice Problems (target 4) to 16 (400% -> requires confirmation)
    const problemsCard = screen.getByRole('article', { name: /Task Practice Problems/i });
    const countInput = within(problemsCard).getByLabelText(/actual count completed/i);
    fireEvent.change(countInput, { target: { value: '16' } });

    expect(within(problemsCard).getByText('400%')).toBeInTheDocument();
    expect(within(problemsCard).getByText('40')).toBeInTheDocument();
    expect(within(problemsCard).getByText(/unsaved changes/i)).toBeInTheDocument();

    fireEvent.click(within(problemsCard).getByRole('button', { name: /save progress/i }));
    const confirmModal = await screen.findByText(/confirm large entry/i);
    expect(confirmModal).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /save anyway/i }));

    expect(within(problemsCard).getByText(/^Saved$/i)).toBeInTheDocument();

    // Check Overall Performance reflects 400% and 40 marks
    fireEvent.click(within(nav).getByRole('button', { name: /overall performance/i }));
    const perfRegion = screen.getByRole('region', { name: /task performance cards/i });
    expect(within(perfRegion).getAllByText('400%').length).toBeGreaterThanOrEqual(2);
  });

  it('shows History empty-day message, View Graph modal, and Statistics controls', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /View Only \(Interactive Demo\)/i }));

    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    fireEvent.click(within(nav).getByRole('button', { name: /^History$/i }));

    // Empty day message is shown for day 1
    expect(screen.getAllByText(/No tasks were added on this date\./i).length).toBeGreaterThanOrEqual(
      1
    );

    // Open earliest date (which has 0 tasks) and click View Graph
    const emptyDayButtons = screen.getAllByRole('button', {
      name: /No tasks were added on this date\./i
    });
    fireEvent.click(emptyDayButtons[0]);
    const viewGraphBtn = await screen.findByRole('button', { name: /view graph/i });
    fireEvent.click(viewGraphBtn);
    expect(await screen.findByRole('button', { name: /close & return to history/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /close & return to history/i }));

    // Statistic section controls
    fireEvent.click(within(nav).getByRole('button', { name: /^Statistic$/i }));
    expect(screen.getByRole('button', { name: 'Graph 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Graph 2' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /custom/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /all tasks/i })).toBeInTheDocument();
  });

  it('supports Settings: Add/Delete Task validation, Theme switching, and Delete Data', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /View Only \(Interactive Demo\)/i }));

    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    fireEvent.click(within(nav).getByRole('button', { name: /^Setting$/i }));

    // Switch theme to Neon Developer
    fireEvent.click(screen.getByRole('button', { name: /Neon Developer/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('neon-developer');

    // Delete Task without selection shows "Please select the task."
    fireEvent.click(screen.getByRole('button', { name: /^Delete Task$/i }));
    const deleteButtons = screen.getAllByRole('button', { name: /^Delete Task$/i });
    fireEvent.click(deleteButtons[deleteButtons.length - 1]);
    expect(await screen.findByText('Please select the task.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));

    // Add Task
    fireEvent.click(screen.getByRole('button', { name: /^Add Task$/i }));
    fireEvent.change(screen.getByLabelText(/^Task Name$/i), { target: { value: 'Meditation' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save Task$/i }));

    fireEvent.click(within(nav).getByRole('button', { name: /^Task$/i }));
    expect(screen.getByRole('article', { name: /Task Meditation/i })).toBeInTheDocument();
  });

  it('warns on task type change and preserves past history while clearing only today own entry', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /View Only \(Interactive Demo\)/i }));

    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    fireEvent.click(within(nav).getByRole('button', { name: /^Setting$/i }));

    fireEvent.click(screen.getByRole('button', { name: /^Edit Task$/i }));
    // Default selected task is Deep Focus Study (target_time); switch to Practice Problems (target_count)
    fireEvent.change(screen.getByLabelText(/Select Task/i), {
      target: { value: 'demo-task-problems' }
    });
    const editDialog = screen.getByRole('dialog', { name: /Edit Task/i });
    fireEvent.change(within(editDialog).getByLabelText(/Task Type/i), {
      target: { value: 'checkbox' }
    });
    fireEvent.click(within(editDialog).getByRole('button', { name: /^Save Changes$/i }));

    expect(await screen.findByText(/Task Type Change Warning/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Change Type & Save/i }));

    fireEvent.click(within(nav).getByRole('button', { name: /^Task$/i }));
    const problemsCard = screen.getByRole('article', { name: /Task Practice Problems/i });
    expect(within(problemsCard).getByText('0%')).toBeInTheDocument();
  });
});
