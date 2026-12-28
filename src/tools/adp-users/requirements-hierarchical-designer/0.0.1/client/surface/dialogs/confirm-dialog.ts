import type { RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { ReactNode } from '../events';

export type DialogButtonColor = 'primary' | 'danger' | 'neutral';

export interface ConfirmDialogProps {
  open: boolean;
  icon?: string;
  title: ReactNode;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmColor?: DialogButtonColor;
  onConfirm: () => void;
  onCancel: () => void;
}

/* what the question holds while it is asked: Cancel has the focus, Escape cancels, and the focus goes back after */
export function useConfirmDialog(props: ConfirmDialogProps): { dialogRef: RefObject<HTMLDivElement | null> } {
  const { open, onCancel } = props;
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) {
      return;
    }
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.querySelector<HTMLElement>('[data-dialog-autofocus]')?.focus();
    const keyed = (event: globalThis.KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onCancel();
      }
    };
    document.addEventListener('keydown', keyed);
    return () => {
      document.removeEventListener('keydown', keyed);
      before?.focus();
    };
  }, [open, onCancel]);
  return { dialogRef };
}
