/* What the difference viewer looks like: a bar that says how many differences there are and goes from one to the next,
   and both texts side by side or as one. */
import type { VNode } from 'preact';
import { ico } from '../../../symbols';
import { Across } from './across.tsx';
import { ChangedWords } from './changed-words.tsx';
import { type DiffShown, type DiffActions, type DiffLine, first, marked } from './diff-shared';
import { present } from '../../../../../platform/present';
import { Dropdown, REGION } from '../../../tool/kit';

const LineNumber = ({ line, kind }: { line: DiffLine | undefined; kind: string }): VNode => (
  <td class={'no' + (line ? ' ' + kind : ' none')}>{line?.number ?? ''}</td>
);

/* side by side a text is moved across by the scrollbar under its side, in a span of its own */
const Text = ({ line, kind }: { line: DiffLine | undefined; kind: string }): VNode => (
  <td class={'tx' + (line ? ' ' + kind : ' none')}>
    {line ? (
      <span class="ac">
        <ChangedWords text={line.text} pieces={line.pieces} />
      </span>
    ) : (
      ''
    )}
  </td>
);

export const Difference = ({ shown, on }: { shown: DiffShown; on: DiffActions }): VNode => (
  <div class="tool diff">
    <div class="diff-bar">
      <button
        class="ib"
        id="df-prev"
        title="Previous Difference"
        onClick={() => {
          on.go(-1);
        }}
      >
        {ico('up')}
      </button>
      <button
        class="ib"
        id="df-next"
        title="Next Difference"
        onClick={() => {
          on.go(1);
        }}
      >
        {ico('down')}
      </button>
      <Dropdown
        id="df-view"
        aria-label="Viewer"
        value={shown.unified ? 'unified' : 'side'}
        onChange={event => {
          on.view(event.currentTarget.value === 'unified');
        }}
      >
        <option value="side">Side-by-side viewer</option>
        <option value="unified">Unified viewer</option>
      </Dropdown>
      <span class="grow" />
      <span id="df-count">{shown.count}</span>
    </div>
    {shown.words ? (
      <div class="hint">{shown.words}</div>
    ) : (
      <div class="diff-body" id="df-body" role={REGION} aria-label="Differences" tabindex={0}>
        <table class={shown.unified ? 'unified' : 'side'}>
          {/* side by side each text has half of the width but for the numbers of its lines, which stand in the
              middle: a table of a fixed layout takes its widths from here, and from no row */}
          {shown.unified ? null : (
            <colgroup>
              <col />
              <col class="no" />
              <col class="no" />
              <col />
            </colgroup>
          )}
          <thead>
            {shown.unified ? (
              <tr>
                <th colSpan={3}>{`${shown.before} → ${shown.after}`}</th>
              </tr>
            ) : (
              <tr>
                <th colSpan={2}>{shown.before}</th>
                <th colSpan={2}>{shown.after}</th>
              </tr>
            )}
          </thead>
          <tbody>
            {shown.rows.map((row, at) =>
              shown.unified ? (
                <tr class={marked(shown, at)} data-d={row.kind && first(shown.rows, at) ? row.at : undefined}>
                  <td class={'no ' + row.kind}>{row.before?.number ?? ''}</td>
                  <td class={'no ' + row.kind}>{row.after?.number ?? ''}</td>
                  <td class={'tx ' + row.kind}>
                    <ChangedWords
                      text={present(row.after ?? row.before, '(row.after ?? row.before)').text}
                      pieces={present(row.after ?? row.before, '(row.after ?? row.before)').pieces}
                    />
                  </td>
                </tr>
              ) : (
                <tr class={marked(shown, at)} data-d={row.kind && first(shown.rows, at) ? row.at : undefined}>
                  <Text line={row.before} kind={row.kind} />
                  <LineNumber line={row.before} kind={row.kind} />
                  <LineNumber line={row.after} kind={row.kind} />
                  <Text line={row.after} kind={row.kind} />
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
    )}
    {/* side by side, a scrollbar under each text moves both across, as far as the widest line needs */}
    {shown.words || shown.unified ? null : (
      <div class="ac-row diff-across">
        <Across group="diff" room=".diff" />
        <span />
        <Across group="diff" room=".diff" />
      </div>
    )}
  </div>
);
