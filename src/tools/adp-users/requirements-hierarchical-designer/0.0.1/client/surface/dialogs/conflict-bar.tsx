import type { VNode } from 'preact';
import { CONFLICT_BAR, type ConflictBarProps, useConflictBar } from './conflict-bar';

/**
 * The bar over the page when another program changed the file while a title or description was being typed (spec 029
 * R10, R11, FR-023), in the shape of the text editors' conflict bar. It offers both sides and never drops the text by
 * itself.
 */
export function ConflictBar(props: ConflictBarProps): VNode {
  const { onShowFile, onKeepText } = props;
  const { keepFocus } = useConflictBar();
  return (
    <div class={CONFLICT_BAR} role="alert">
      <span>This file was changed outside the designer.</span>
      <button type="button" onMouseDown={keepFocus} onClick={onShowFile}>
        Show the file
      </button>
      <button type="button" onMouseDown={keepFocus} onClick={onKeepText}>
        Keep my text
      </button>
    </div>
  );
}
