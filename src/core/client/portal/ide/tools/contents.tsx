/* What the contents list of a container looks like. */
import type { VNode } from 'preact';
import { ico } from '../../symbols';
import { iconColour, KINDS } from '../kinds';
import type { Item } from '../types';
import { icon, git } from './contents-shared';
import { present } from '../../../../platform/present';

/* selected is the selected item, whose row is marked when it is among them; open gets the
   item of the row that was clicked */
export const Contents = ({
  rows,
  selected,
  open,
}: {
  rows: readonly Item[];
  selected: Item;
  open: (item: Item) => void;
}): VNode => (
  <div class="tool">
    <div class="scroll">
      <table class="grid">
        <thead>
          <tr>
            <th>Name</th>
            <th>Kind</th>
            <th>ID</th>
            <th>Items</th>
            <th>Git</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr
              key={row.id}
              class={'clk' + (row === selected ? ' on' : '')}
              data-id={row.id}
              onClick={() => {
                open(row);
              }}
            >
              <td>
                {ico(icon(row), 'c-' + iconColour(row))}
                {row.name}
              </td>
              <td class="wait">{row.entries ? 'Folder' : present(KINDS[row.kind], 'KINDS[row.kind]').label}</td>
              <td class="mono wait">{row.id}</td>
              <td class="wait">
                {row.entries ? row.entries.length : row.children ? (row.childCount ?? row.children.length) : ''}
              </td>
              <td
                class={row.vcs === 'A' ? 'ok' : row.ignored ? 'wait' : ''}
                style={row.vcs === 'M' ? 'color:var(--blue)' : undefined}
              >
                {git(row)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);
