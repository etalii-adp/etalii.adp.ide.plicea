import type { VNode } from 'preact';
import { type ConfirmDialogProps, useConfirmDialog } from './confirm-dialog';

/* a yes or no question over the page, as the standalone IDE's dialog asks it: cancel is the default */
export function ConfirmDialog(props: ConfirmDialogProps): VNode | null {
  const {
    open,
    icon = 'mdi-help-circle-outline',
    title,
    message,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    confirmColor = 'primary',
    onConfirm,
    onCancel,
  } = props;
  const { dialogRef } = useConfirmDialog(props);
  if (!open) {
    return null;
  }
  return (
    <div
      class="dialog-overlay hs-tokens"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
    >
      <div class="dialog dialog-compact" role="dialog" aria-modal="true" ref={dialogRef}>
        <div class="dialog-header">
          <span class={`mdi ${icon} dialog-header-icon`} aria-hidden="true" />
          <span class="dialog-header-title">{title}</span>
        </div>
        <div class="dialog-body">
          <p class="dialog-message">{message}</p>
        </div>
        <div class="dialog-footer">
          <button type="button" class="dialog-button dialog-button-neutral" data-dialog-autofocus="" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button type="button" class={`dialog-button dialog-button-${confirmColor}`} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
