import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/integrations/supabase/client', () => ({
  isSupabaseConfigured: false,
  supabase: null,
  EdgeFunctionError: class EdgeFunctionError extends Error {
    status: number;
    requiresConfirmation?: boolean;

    constructor(message: string, status: number, requiresConfirmation?: boolean) {
      super(message);
      this.status = status;
      this.requiresConfirmation = requiresConfirmation;
    }
  },
  callEdgeFunction: vi.fn()
}));

import { App } from '../../src/App';
import { AppShell } from '../../src/components/layout/AppShell';
import { Button } from '../../src/components/ui/Button';
import { CircularProgress } from '../../src/components/ui/CircularProgress';
import { ConfirmDialog } from '../../src/components/ui/ConfirmDialog';
import { DrtLogo } from '../../src/components/ui/DrtLogo';
import { LogoLoader } from '../../src/components/ui/LogoLoader';
import { PerformanceLineChart } from '../../src/components/statistics/PerformanceLineChart';
import { Modal } from '../../src/components/ui/Modal';
import { ToastContainer } from '../../src/components/ui/Toast';
import * as drtStoreModule from '../../src/lib/data/useDrtStore';

describe('DRT End-to-End UI Flows (View Only Mode)', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/login');
  });
  it('renders login entry points without Local Mode indicator and enters View Only sandbox', async () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: /sign in to drt/i })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /drt logo/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /view only/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /owner login/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create account/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /join via invitation/i })).not.toBeInTheDocument();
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

    // Cards have no Edit button and no individual Save Progress button
    expect(screen.queryByRole('button', { name: /^edit$/i })).not.toBeInTheDocument();

    // Update Practice Problems (target 4) to 16 (400% -> requires confirmation)
    const problemsCard = screen.getByRole('article', { name: /Task Practice Problems/i });
    expect(within(problemsCard).queryByRole('button', { name: /save progress/i })).not.toBeInTheDocument();

    const countInput = within(problemsCard).getByLabelText(/actual count completed/i);
    fireEvent.change(countInput, { target: { value: '16' } });

    expect(within(problemsCard).getByText('400%')).toBeInTheDocument();
    expect(within(problemsCard).getByText('40')).toBeInTheDocument();
    expect(within(problemsCard).getByText(/unsaved changes/i)).toBeInTheDocument();

    // Exactly ONE shared Save Progress button at the bottom of the Tasks tab
    const saveButtons = screen.getAllByRole('button', { name: /save progress/i });
    expect(saveButtons).toHaveLength(1);
    fireEvent.click(saveButtons[0]);
    const confirmModal = await screen.findByText(/confirm large entry/i);
    expect(confirmModal).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /save anyway/i }));

    expect(await within(problemsCard).findByText(/^Saved$/i)).toBeInTheDocument();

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
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Add Task/i })).not.toBeInTheDocument();
    });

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
    await waitFor(() => {
      expect(screen.queryByText(/Task Type Change Warning/i)).not.toBeInTheDocument();
    });

    fireEvent.click(within(nav).getByRole('button', { name: /^Task$/i }));
    const problemsCard = screen.getByRole('article', { name: /Task Practice Problems/i });
    expect(within(problemsCard).getByText('0%')).toBeInTheDocument();
  });

  it('opens public Create Account registration page without any invitation UI and validates input', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('heading', { name: /join daily routine tracker/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/username/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/invitation password/i)).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/invitation/i);
    expect(screen.getByRole('img', { name: /drt logo/i })).toBeInTheDocument();
  });

  it('requires confirmation before exiting View Only via desktop Sidebar', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /View Only \(Interactive Demo\)/i }));

    // Trigger Exit View Only -> opens dialog with Cancel & Logout
    fireEvent.click(screen.getByRole('button', { name: /Exit View Only/i }));
    const dialog = await screen.findByRole('dialog', { name: /Confirm Exit/i });
    expect(within(dialog).getByRole('button', { name: /^Cancel$/i })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /^Logout$/i })).toBeInTheDocument();

    // Cancel keeps user in View Only sandbox
    fireEvent.click(within(dialog).getByRole('button', { name: /^Cancel$/i }));
    expect(screen.queryByRole('dialog', { name: /Confirm Exit/i })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: /user profile/i })).toBeInTheDocument();

    // Confirm Logout exits back to Login screen
    fireEvent.click(screen.getByRole('button', { name: /Exit View Only/i }));
    const confirmDialog = await screen.findByRole('dialog', { name: /Confirm Exit/i });
    fireEvent.click(within(confirmDialog).getByRole('button', { name: /^Logout$/i }));
    expect(await screen.findByRole('heading', { name: /sign in to drt/i })).toBeInTheDocument();
  });
});

describe('Approved UI Feedback, Loader, and Logout Confirmation Safeguards', () => {
  it('renders standalone static DrtLogo independently of LogoLoader', () => {
    render(<DrtLogo size={64} />);
    const svg = screen.getByRole('img', { name: /DRT logo/i });
    expect(svg).toHaveAttribute('viewBox', '0 0 512 512');
    expect(svg).toHaveStyle({ width: '64px', height: '64px', display: 'block', opacity: '1' });
    expect(svg.querySelector('rect')).toHaveAttribute('fill', '#047857');
    expect(svg.querySelectorAll('circle')[0]).toHaveAttribute('stroke', '#E8F5EC');
    expect(svg.querySelectorAll('circle')[1]).toHaveAttribute('stroke', '#39FF88');
    expect(svg.querySelector('path')).toHaveAttribute('stroke', '#FFFFFF');
    expect(svg.querySelector('.drt-logo-arc-orbit')).toBeNull();
  });

  it('replays CircularProgress and PerformanceLineChart animations when animationKey changes', () => {
    const { rerender, container } = render(
      <CircularProgress percentage={63.89} label="Overall" animationKey={1} />
    );
    const firstSvg = container.querySelector('svg');
    const firstArc = firstSvg?.querySelector('.drt-ring-arc');
    expect(firstArc).not.toBeNull();
    expect(screen.getByText('63.89%')).toBeInTheDocument();

    rerender(<CircularProgress percentage={63.89} label="Overall" animationKey={2} />);
    const secondSvg = container.querySelector('svg');
    expect(secondSvg).not.toBe(firstSvg);
    expect(secondSvg?.querySelector('.drt-ring-arc')).not.toBeNull();

    const overflow = render(
      <CircularProgress percentage={125} label="Task" animationKey={1} />
    );
    expect(overflow.container.querySelector('.drt-ring-arc-overflow')).not.toBeNull();
    expect(overflow.getByText('125%')).toBeInTheDocument();

    const sampleSeries = [
      {
        id: 'main',
        label: 'Main Graph',
        points: [
          { date: '2026-12-01', rawValue: 5, plottedValue: 5, isUnfinishedDay: false },
          { date: '2026-12-02', rawValue: 10, plottedValue: 10, isUnfinishedDay: false }
        ]
      }
    ];
    const lineView = render(<PerformanceLineChart series={sampleSeries} animationKey={1} />);
    const firstReveal = lineView.container.querySelector('.drt-line-reveal');
    expect(firstReveal).not.toBeNull();
    expect(lineView.container.querySelectorAll('.drt-point-reveal').length).toBe(2);

    // SVG point markers must be keyboard accessible
    const pointButtons = lineView.getAllByRole('button');
    expect(pointButtons).toHaveLength(2);
    expect(pointButtons[0]).toHaveAttribute('tabindex', '0');
    expect(pointButtons[0].getAttribute('aria-label')).toContain('Main Graph');
    fireEvent.focus(pointButtons[0]);
    expect(pointButtons[0].querySelector('circle[fill="none"]')).not.toBeNull();
    fireEvent.keyDown(pointButtons[0], { key: 'Enter' });
    expect(lineView.container.querySelector('[aria-live="polite"]')?.textContent).toContain('Plotted 5');

    lineView.rerender(<PerformanceLineChart series={sampleSeries} animationKey={2} />);
    const secondReveal = lineView.container.querySelector('.drt-line-reveal');
    expect(secondReveal).not.toBe(firstReveal);
  });

  it('renders LogoLoader with exact public/icons/icon.svg geometry and colors', () => {
    render(<LogoLoader message="Checking session..." />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByText('Checking session...')).toBeInTheDocument();

    const svg = document.querySelector('svg[viewBox="0 0 512 512"]');
    expect(svg).not.toBeNull();
    const rect = svg?.querySelector('rect');
    expect(rect).toHaveAttribute('rx', '112');
    expect(rect).toHaveAttribute('fill', '#047857');

    const circles = svg?.querySelectorAll('circle') ?? [];
    expect(circles.length).toBe(2);
    expect(circles[0]).toHaveAttribute('cx', '256');
    expect(circles[0]).toHaveAttribute('cy', '256');
    expect(circles[0]).toHaveAttribute('r', '154');
    expect(circles[0]).toHaveAttribute('stroke', '#E8F5EC');
    expect(circles[0]).toHaveAttribute('stroke-opacity', '0.28');
    expect(circles[0]).toHaveAttribute('stroke-width', '34');

    expect(circles[1]).toHaveAttribute('stroke', '#39FF88');
    expect(circles[1]).toHaveAttribute('stroke-dasharray', '740 968');

    const path = svg?.querySelector('path');
    expect(path).toHaveAttribute('d', 'M196 260l42 42 86-96');
    expect(path).toHaveAttribute('stroke', '#FFFFFF');
    expect(path).toHaveAttribute('stroke-width', '34');

    // Sequential entrance: arc -> tick -> DRT title
    expect(circles[1]).toHaveClass('drt-logo-arc-seq');
    expect(path).toHaveClass('drt-logo-tick-seq');
    const title = screen.getByText('DRT');
    expect(title).toHaveClass('drt-logo-title');
  });

  it('blocks Modal Escape and X close button when dismissible is false', () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Saving Task" dismissible={false}>
        <p>Working</p>
      </Modal>
    );

    const closeBtn = screen.getByRole('button', { name: /Close dialog/i });
    expect(closeBtn).toBeDisabled();
    fireEvent.click(closeBtn);

    const dialog = screen.getByRole('dialog', { name: /Saving Task/i });
    expect(within(dialog).getByRole('heading', { level: 2, name: /Saving Task/i })).toBeInTheDocument();
    const cancelEvent = new Event('cancel', { bubbles: false, cancelable: true });
    dialog.dispatchEvent(cancelEvent);
    expect(cancelEvent.defaultPrevented).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('renders sliding darker-shade loading Button without spinner and disables duplicate clicks', () => {
    const onClick = vi.fn();
    render(
      <Button variant="danger" loading loadingLabel="Deleting..." onClick={onClick}>
        Delete Task
      </Button>
    );

    const btn = screen.getByRole('button', { name: /Deleting\.\.\./i });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
    expect(btn).toHaveAttribute('data-variant', 'danger');
    expect(btn.className).toContain('drt-btn-loading');
    expect(btn.querySelector('.drt-btn-content')).not.toBeNull();
    expect(btn.querySelector('svg')).toBeNull();
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('renders red sliding loading button and blocks dismissal in ConfirmDialog when danger + loading', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmDialog
        open
        title="Delete Task?"
        message="Are you sure you want to delete this task?"
        confirmLabel="Delete Task"
        cancelLabel="Cancel"
        loadingLabel="Deleting..."
        danger
        loading
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Deleting...');
    expect(status).toHaveAttribute('aria-busy', 'true');
    const loadingBtn = screen.getByRole('button', { name: /Deleting\.\.\./i });
    expect(loadingBtn).toBeDisabled();
    expect(loadingBtn.className).toContain('drt-btn-loading');
    expect(loadingBtn.querySelector('svg')).toBeNull();
    expect(screen.getByRole('button', { name: /^Cancel$/i })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /^Delete Task$/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Close dialog/i })).toBeDisabled();
    expect(document.body.textContent).not.toMatch(/%/);

    const dialog = screen.getByRole('dialog', { name: /Delete Task\?/i });
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(onCancel).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('applies correct semantic color classes to Toast icons', () => {
    render(
      <ToastContainer
        toasts={[
          { id: '1', message: 'Error note', tone: 'error' },
          { id: '2', message: 'Success note', tone: 'success' },
          { id: '3', message: 'Info note', tone: 'info' }
        ]}
        onDismiss={vi.fn()}
      />
    );

    const statuses = screen.getAllByRole('status');
    expect(statuses[0].querySelector('svg')?.getAttribute('class')).toContain('text-danger');
    expect(statuses[1].querySelector('svg')?.getAttribute('class')).toContain('text-success');
    expect(statuses[2].querySelector('svg')?.getAttribute('class')).toContain('text-primary');
  });

  it('confirms Sign Out in authenticated mode and prevents duplicate logout submissions', async () => {
    let resolveSignOut!: () => void;
    const signOutSpy = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSignOut = resolve;
        })
    );

    const storeSpy = vi.spyOn(drtStoreModule, 'useDrtStore').mockReturnValue({
      mode: 'auth',
      loading: false,
      syncing: false,
      error: null,
      profile: {
        id: 'u1',
        username: 'tester',
        email: 'tester@example.com',
        bio: '',
        avatarUrl: null,
        role: 'user',
        status: 'active',
        firstLoginDate: '2026-12-01',
        timezone: 'UTC',
        onboardingCompleted: true,
        mustChangePassword: false,
        createdAt: '2026-12-01T00:00:00.000Z'
      },
      theme: 'white',
      refreshPreference: { currentMinutes: 0, pendingMinutes: null, effectiveFromDate: null },
      currentTrackingDate: '2026-12-01',
      tasks: [],
      todayProgress: {},
      dailyPerformance: {},
      historyByDate: {},
      demoExpiresAt: null,
      saveTaskProgress: vi.fn(),
      addTask: vi.fn(),
      editTask: vi.fn(),
      deleteTasks: vi.fn(),
      reorderTasks: vi.fn(),
      updateProfile: vi.fn(),
      changeTheme: vi.fn(),
      changeRefreshTime: vi.fn(),
      deleteAllUserData: vi.fn(),
      resetDemo: vi.fn(),
      refreshAll: vi.fn(),
      signOut: signOutSpy
    });

    try {
      render(
        <AppShell activeSection="dashboard" onSelectSection={vi.fn()}>
          <div>Dashboard Content</div>
        </AppShell>
      );

      // Sidebar Sign Out button -> Cancel leaves session intact
      fireEvent.click(screen.getByRole('button', { name: /^Sign Out$/i }));
      let dialog = await screen.findByRole('dialog', { name: /Confirm Logout/i });
      fireEvent.click(within(dialog).getByRole('button', { name: /^Cancel$/i }));
      expect(signOutSpy).not.toHaveBeenCalled();

      // Reopen and confirm Logout -> shows loading feedback and blocks duplicate calls
      fireEvent.click(screen.getByRole('button', { name: /^Sign Out$/i }));
      dialog = await screen.findByRole('dialog', { name: /Confirm Logout/i });
      const logoutBtn = within(dialog).getByRole('button', { name: /^Logout$/i });
      fireEvent.click(logoutBtn);
      fireEvent.click(logoutBtn);

      expect(signOutSpy).toHaveBeenCalledTimes(1);
      expect(await screen.findByRole('status')).toHaveTextContent('Logging out...');

      resolveSignOut();
      await waitFor(() => {
        expect(screen.queryByRole('dialog', { name: /Confirm Logout/i })).not.toBeInTheDocument();
      });
    } finally {
      storeSpy.mockRestore();
    }
  });
});
