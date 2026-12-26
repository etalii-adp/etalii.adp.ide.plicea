import type { VNode } from 'preact';
import { type SortMenuProps, useSortMenu } from './sort-menu';

/**
 * The order of the requirements within each item (FR-020): the file's, or by one of the keys, each a row of the panel
 * under the header's sort button, with a mark at the one applied. It changes the query's `sort:` word, so a stored
 * filter keeps it, and it writes nothing.
 */
export function SortMenu(props: SortMenuProps): VNode {
  const { keys, value, onChange } = props;
  const { known } = useSortMenu(props);
  const rows = [{ key: '', label: 'File order' }, ...keys, ...(known ? [] : [{ key: value, label: value }])];
  return (
    <ul class="hs-panel-list" role="listbox" aria-label="Sort">
      {rows.map(row => (
        <li key={row.key} role="option" aria-selected={row.key === value}>
          <button
            type="button"
            class="hs-panel-row"
            onClick={() => {
              onChange(row.key);
            }}
          >
            <span class={`mdi ${row.key === value ? 'mdi-check' : 'mdi-blank'}`} aria-hidden="true" />
            {row.label}
          </button>
        </li>
      ))}
    </ul>
  );
}
