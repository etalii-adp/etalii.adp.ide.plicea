import type { VNode } from 'preact';
import { ConfirmDialog } from './confirm-dialog.tsx';
import type { ConfirmDeleteProps } from './confirm-delete';

/** The question a delete asks first, when something concerns the node (FR-014): cancel is the default. */
export function ConfirmDelete({ question, onConfirm, onCancel }: ConfirmDeleteProps): VNode {
  return (
    <ConfirmDialog
      open={question !== ''}
      icon="mdi-delete-outline"
      title="Delete"
      message={question}
      confirmLabel="Delete"
      confirmColor="danger"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
