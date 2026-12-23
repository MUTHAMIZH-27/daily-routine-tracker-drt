import { Button } from './Button';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Yes',
  cancelLabel = 'No',
  danger = false,
  loading = false,
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      closeOnBackdropClick={!loading}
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
          disabled={loading}
        >
          {loading ? 'Working...' : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
