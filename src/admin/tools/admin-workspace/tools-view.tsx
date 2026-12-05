/* What the table of the repositories of a workspace looks like: a row for each with what is checked out, its last
   commit and what it takes on disk, and what counts that or stops the count. */
import type { VNode } from 'preact';
import { ico } from '../../../common/icons.tsx';

export interface RepositoryRow {
  id: string;
  name: string;
  checkedOut: string;
  /* the subject of the last commit and who made it when; empty where there is none */
  commit: string;
  by: string;
  size: string;
  counting: boolean;
  /* why it has no size to count, where it has none: a clone outside the data folder */
  noSize: string;
}

export const Repositories = ({
  rows,
  selected,
  pick,
  open,
  calculate,
  stop,
}: {
  rows: readonly RepositoryRow[];
  selected: string;
  pick: (id: string) => void;
  open: (id: string) => void;
  calculate: (id: string) => void;
  stop: (id: string) => void;
}): VNode => (
  <div class="tool">
    <div class="scroll">
      <table class="grid au">
        <thead>
          <tr>
            <th>Repository</th>
            <th>Checked out</th>
            <th>Last commit</th>
            <th>Size</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr
              key={row.id}
              class={'clk' + (row.id === selected ? ' on' : '')}
              data-id={row.id}
              onClick={() => pick(row.id)}
              onDblClick={() => open(row.id)}
            >
              <td>
                {ico('branch', 'c-orange')}
                {row.name}
              </td>
              <td class="mono">{row.checkedOut}</td>
              <td class="au-commit" title={row.by ? `${row.commit} · ${row.by}` : row.commit}>
                {row.commit}
                {row.by && <span class="wait"> · {row.by}</span>}
              </td>
              <td class={row.counting ? 'wait' : ''} data-size="">
                {row.noSize || row.size}
              </td>
              <td>
                {!row.noSize && (
                  <button
                    type="button"
                    class="lnk"
                    data-count=""
                    onClick={event => {
                      event.stopPropagation();
                      (row.counting ? stop : calculate)(row.id);
                    }}
                  >
                    {row.counting ? 'Stop' : 'Calculate Size'}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p class="au-none">No repositories in this workspace.</p>}
    </div>
  </div>
);
