/* What the designer of test suites, evaluation sets and validation procedures looks like. */
import type { VNode } from 'preact';
import { Add, Dropdown, Remove, type Shown } from '../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { RESULTS, type CheckDocument, type CheckResult } from './document';
import { type DrawnRow, useCheck } from './check';

const TONES: Readonly<Record<CheckResult, string>> = { Passed: 'ok', Failed: 'bad', 'Not run': 'ld-open' };

const Row = ({
  row,
  at,
  column,
  locked,
  remove,
}: {
  row: DrawnRow;
  at: number;
  column: string;
  locked: boolean;
  remove: (at: number) => void;
}): VNode => (
  <tr class={row.on ? 'on' : ''} data-el={row.element} onFocusIn={row.pick} onClick={row.pick}>
    <td>
      <input
        class="in cell"
        aria-label={`${column} ${at + 1}`}
        disabled={locked}
        value={row.what}
        title={row.what}
        onChange={event => {
          row.set({ what: event.currentTarget.value });
          /* an empty one is not taken, and the field says what is still there */
          event.currentTarget.value = event.currentTarget.value.trim() || row.what;
        }}
      />
    </td>
    <td>
      <Dropdown
        class={'cell ' + TONES[row.result]}
        aria-label={`Result of ${row.what}`}
        disabled={locked}
        value={row.result}
        onChange={event => {
          row.set({ result: event.currentTarget.value as CheckResult });
        }}
      >
        {RESULTS.map(result => (
          <option value={result}>{result}</option>
        ))}
      </Dropdown>
    </td>
    <td>
      <input
        class="in cell"
        aria-label={`Owner of ${row.what}`}
        placeholder="No owner"
        disabled={locked}
        value={row.owner}
        onChange={event => {
          row.set({ owner: event.currentTarget.value });
        }}
      />
    </td>
    <td class="ld-end">
      <Remove at={at} what={column.toLowerCase()} locked={locked} remove={remove} />
    </td>
  </tr>
);

/* column is what a row is called for this kind of item */
const Check = (props: Shown<CheckDocument> & { column: string }): VNode => {
  const { rows, column, locked, tally, lastRun, said, newRun, add, remove } = useCheck(props);
  return (
    <div class="tool">
      <div class="scroll">
        <div class="ld-run">
          <b id="c-tally">{tally}</b>
          <label>
            Last run
            <input
              class="in"
              id="c-last"
              placeholder="Not run yet"
              disabled={locked}
              value={lastRun}
              onChange={event => {
                said(event.currentTarget.value);
              }}
            />
          </label>
          {locked ? null : (
            <button
              type="button"
              class="btn"
              id="c-run"
              disabled={!rows.length}
              title="Sets every result to Not run, to go through them again"
              onClick={newRun}
            >
              {ico('reset')}
              New Run
            </button>
          )}
        </div>
        {rows.length ? (
          <table class="grid ld-rows">
            <thead>
              <tr>
                <th>{column}</th>
                <th>Result</th>
                <th>Owner</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, at) => (
                <Row row={row} at={at} column={column} locked={locked} remove={remove} />
              ))}
            </tbody>
          </table>
        ) : (
          <div class="hint">{`Nothing to check yet. Add the first ${column.toLowerCase()}.`}</div>
        )}
        {locked ? null : (
          <div class="ld-foot">
            <Add id="c-add" what={column} add={add} />
          </div>
        )}
      </div>
    </div>
  );
};

/* the checklist of a tool whose rows are called so, as the document area draws it */
export const checkOf =
  (column: string) =>
  (shown: Shown<CheckDocument>): VNode => <Check {...shown} column={column} />;
