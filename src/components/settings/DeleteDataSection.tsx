import { useMemo, useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { useDrtStore } from '../../lib/data/useDrtStore';
import { enumerateDates } from '../../lib/rules/dates';
import { buildCsvExport, buildJsonExport } from '../../lib/rules/export';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Modal } from '../ui/Modal';

interface DeleteDataSectionProps {
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function DeleteDataSection({ onNotify }: DeleteDataSectionProps) {
  const {
    profile,
    tasks,
    currentTrackingDate,
    historyByDate,
    deleteAllUserData
  } = useDrtStore();

  const [exportPromptOpen, setExportPromptOpen] = useState(false);
  const [confirmPermanentOpen, setConfirmPermanentOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const orderedHistory = useMemo(() => {
    const dates = enumerateDates(profile.firstLoginDate, currentTrackingDate);
    return dates.map(
      (d) =>
        historyByDate[d] ?? {
          date: d,
          overallPercentage: 0,
          averageMarks: 0,
          taskCount: 0,
          items: []
        }
    );
  }, [profile.firstLoginDate, currentTrackingDate, historyByDate]);

  function handleExportCsv() {
    const csv = buildCsvExport(tasks, orderedHistory);
    triggerDownload(`drt-export-${currentTrackingDate}.csv`, csv, 'text/csv;charset=utf-8');
    onNotify('CSV export downloaded.', 'success');
  }

  function handleExportJson() {
    const json = buildJsonExport(profile, tasks, orderedHistory);
    triggerDownload(
      `drt-export-${currentTrackingDate}.json`,
      json,
      'application/json;charset=utf-8'
    );
    onNotify('JSON export downloaded.', 'success');
  }

  async function handleConfirmDelete() {
    if (deleting) return;
    setDeleting(true);
    try {
      await deleteAllUserData();
      setConfirmPermanentOpen(false);
      setExportPromptOpen(false);
      onNotify(
        'All tasks and history were deleted. Your account, profile, theme, and refresh time were kept.',
        'success'
      );
    } catch (err) {
      onNotify((err as Error).message || 'Could not delete data.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section
      aria-labelledby="data-export-heading"
      className="rounded-2xl border border-border bg-surface p-5 shadow-sm space-y-4"
    >
      <div>
        <h2 id="data-export-heading" className="text-lg font-bold text-text">
          Export &amp; Delete Data
        </h2>
        <p className="text-xs text-muted">
          Download a complete CSV or JSON backup of your tasks, subtasks, and history, or
          permanently clear your routine data.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button variant="outline" onClick={handleExportCsv}>
          <Download className="h-4 w-4" aria-hidden="true" />
          Export CSV
        </Button>
        <Button variant="outline" onClick={handleExportJson}>
          <Download className="h-4 w-4" aria-hidden="true" />
          Export JSON
        </Button>
        <Button variant="danger" onClick={() => setExportPromptOpen(true)}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          Delete Data
        </Button>
      </div>

      {/* Step 1: Offer export before permanent deletion */}
      <Modal
        open={exportPromptOpen}
        onClose={() => setExportPromptOpen(false)}
        title="Export Before Deleting Data?"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-text">
            Deleting your data permanently removes all tasks, subtasks, and daily history for this
            account. Your account, profile, theme, and refresh time are preserved, and dates since
            your first login remain as empty days.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={handleExportCsv}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Download CSV
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportJson}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Download JSON
            </Button>
          </div>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button variant="outline" onClick={() => setExportPromptOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setExportPromptOpen(false);
                setConfirmPermanentOpen(true);
              }}
            >
              Continue to Delete
            </Button>
          </div>
        </div>
      </Modal>

      {/* Step 2: Final permanent confirmation */}
      <ConfirmDialog
        open={confirmPermanentOpen}
        title="Delete All Data?"
        message={'Are you sure you want to delete all tasks, subtasks, and history for your account?\nThis action cannot be undone.'}
        confirmLabel="Delete All Data"
        cancelLabel="Cancel"
        loadingLabel="Deleting..."
        danger
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) setConfirmPermanentOpen(false);
        }}
      />
    </section>
  );
}
