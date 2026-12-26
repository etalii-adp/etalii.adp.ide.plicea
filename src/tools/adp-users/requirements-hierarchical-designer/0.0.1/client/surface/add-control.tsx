import type { VNode } from 'preact';
import type { AddControlProps } from './add-control';

/**
 * The place a node is added: at the end of every level's content, and at the end of the page (FR-012), each control
 * its icon alone with its label as the tooltip. It asks nothing:
 * the node is added at once under the operation's own title, and the page opens that title for typing, as the table's
 * `NewRow` adds a row without a dialog.
 */
export function AddControl({ adds, within, onAdd }: AddControlProps): VNode {
  return (
    <div class="hs-add" role="group" aria-label={within === '' ? 'Add' : `Add to ${within}`}>
      {adds.map(add => (
        <button
          key={add.operation}
          type="button"
          class="hs-add-button"
          aria-label={within === '' ? add.label : `${add.label} in ${within}`}
          title={add.label}
          onClick={event => {
            event.stopPropagation();
            onAdd(add);
          }}
        >
          <span class={`mdi ${add.icon}`} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
