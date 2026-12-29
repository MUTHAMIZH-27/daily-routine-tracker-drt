import { Button } from './Button';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loadingLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  loadingLabel,
  danger = false,
  loading = false,
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
  const activeLoadingLabel = loadingLabel || 'Saving...';

  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      closeOnBackdropClick={!loading}
      dismissible={!loading}
      maxWidthClass="max-w-md"
    >
      <p className="text-sm leading-relaxed text-text whitespace-pre-line">{message}</p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        {/* Safe action first/autofocused per Modern Web Guidance */}
        <Button
          variant="outline"
          onClick={onCancel}
          disabled={loading}
          autoFocus
        >
          {cancelLabel}
        </Button>
        <Button
          variant={danger ? 'danger' : 'primary'}
          onClick={onConfirm}
          loading={loading}
          loadingLabel={
            <span role="status" aria-live="polite" aria-busy="true">
              {activeLoadingLabel}
            </span>
          }
          className="min-w-[128px]"
        >
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
