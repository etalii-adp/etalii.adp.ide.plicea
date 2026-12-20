/* What the designer of test suites, evaluation sets and validation procedures looks like. */
import type { VNode } from 'preact';
import { Side, type DeepReadonly } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { CheckDocument } from './document';
import { useCheck } from './check';

/* column is what a row is called for this kind of item; run starts every row */
export const Check = (props: { doc: DeepReadonly<CheckDocument> | null; column: string; run: () => void }): VNode => {
  const { rows, column, run } = useCheck(props);

  return (
    <div class="tool">
      <Side>
        <button class="btn" id="c-run" onClick={run}>
          {ico('play', 'c-green')}Run All
        </button>
      </Side>
      <div class="scroll">
        {rows.length ? (
          <table class="grid">
            <thead>
              <tr>
                <th>{column}</th>
                <th>Result</th>
                <th>Owner</th>
                <th>Duration</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr>
                  <td>{row[0]}</td>
                  <td>
                    <span class={'pill ' + (row[1] === 'Passed' ? 'ok' : row[1] === 'Failed' ? 'bad' : 'wait')}>
                      {row[1]}
                    </span>
                  </td>
                  <td>{row[2] ? row[2] : <span class="bad">No owner</span>}</td>
                  <td class="wait">{row[1] === 'Not run' ? '' : (1.2 + i * 0.7).toFixed(1) + ' s'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div class="hint">{`Nothing to check yet. Add the first ${column.toLowerCase()}.`}</div>
        )}
      </div>
    </div>
  );
};
