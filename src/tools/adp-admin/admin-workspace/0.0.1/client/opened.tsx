/* What the table of the repositories of a workspace looks like: a row for each with what is checked out, its last
   commit and what it takes on disk, and what counts that or stops the count. */
import type { VNode } from 'preact';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { viewWith, type RepositoryRow } from './opened';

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
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr
              key={row.id}
              class={'clk' + (row.id === selected ? ' on' : '')}
              data-id={row.id}
              onClick={() => {
                pick(row.id);
              }}
              onDblClick={() => {
                open(row.id);
              }}
            >
              <td>
                {ico('branch', 'c-orange')}
                {row.name}
              </td>
              <td class="mono au-ref" title={row.checkedOut}>
                {row.checkedOut}
              </td>
              <td class="au-commit" title={row.by ? `${row.commit} · ${row.by}` : row.commit}>
                {row.commit}
                {row.by && <span class="wait"> · {row.by}</span>}
              </td>
              <td>
                <span class={'au-size' + (row.counting ? ' wait' : '')} data-size="">
                  {row.noSize || row.size}
                </span>
                {!row.noSize && (
                  <button
                    type="button"
                    class="ib"
                    data-count=""
                    title={row.counting ? 'Stop' : 'Calculate Size'}
                    aria-label={row.counting ? 'Stop' : 'Calculate Size'}
                    onClick={event => {
                      event.stopPropagation();
                      (row.counting ? stop : calculate)(row.id);
                    }}
                  >
                    {ico(row.counting ? 'x' : 'clock')}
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

/* the tool, drawn with this template */
export const view = viewWith({ Repositories });
