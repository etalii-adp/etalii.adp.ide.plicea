import type { VNode } from 'preact';
import type { CollapseToggleProps } from './collapse-toggle';

/**
 * The control to the left of every title (FR-010), in the shape of the table's `NestedRowToggle`: it folds the node
 * to its number, title, tags and note mark, and brings it back.
 */
export function CollapseToggle({ collapsed, title, onToggle }: CollapseToggleProps): VNode {
  return (
    <button
      type="button"
      class="hs-toggle"
      aria-expanded={!collapsed}
      aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${title}`}
      // The toggle is not the box: pressing it must not select the node as well.
      onClick={event => {
        event.stopPropagation();
        onToggle();
      }}
    >
      <span class={`mdi ${collapsed ? 'mdi-chevron-right' : 'mdi-chevron-down'}`} aria-hidden="true" />
    </button>
  );
}
