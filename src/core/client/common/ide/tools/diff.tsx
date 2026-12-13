/* What the difference viewer looks like: a bar that says how many differences there are and goes from one to the next,
   and both texts side by side or as one. */
import type { VNode } from 'preact';
import { ico } from '../../../../../tools/ide/ide-symbols/client/icon.tsx';
import { Across } from './across.tsx';

/* A line of the viewer. Side by side it is a line of each text, or of one alone; unified it is a line of one. kind
   says what it is: the same in both, changed, added, or deleted; at is the difference it is of, counted from 0. */
export interface DiffRow {
  kind: '' | 'changed' | 'added' | 'deleted';
  at: number;
  /* the line's number and text before, and after: nothing where that text has no such line */
  before?: { number: number; text: string };
  after?: { number: number; text: string };
}
export interface DiffShown {
  /* what each text is called */
  before: string;
  after: string;
  /* in the place of the texts: why they are not shown, or that they are read */
  words: string;
  rows: readonly DiffRow[];
  /* how many differences there are, in words */
  count: string;
  unified: boolean;
  /* the difference that was gone to, counted from 0, or -1 where none was */
  at: number;
}
export interface DiffActions {
  view: (unified: boolean) => void;
  /* goes to the difference before or after the one that shows */
  go: (by: -1 | 1) => void;
}

type Line = { number: number; text: string } | undefined;
const Number = ({ line, kind }: { line: Line; kind: string }): VNode => (
  <td class={'no' + (line ? ' ' + kind : ' none')}>{line?.number ?? ''}</td>
);
/* side by side a text is moved across by the scrollbar under its side, in a span of its own */
const Text = ({ line, kind }: { line: Line; kind: string }): VNode => (
  <td class={'tx' + (line ? ' ' + kind : ' none')}>{line ? <span class="ac">{line.text}</span> : ''}</td>
);
/* the first row of a difference is found by its number: between two differences is a line both texts have */
const first = (rows: readonly DiffRow[], at: number): boolean => at === 0 || !rows[at - 1].kind;
/* the first row of the difference that was gone to is marked */
const marked = (shown: DiffShown, at: number): string | undefined =>
  shown.rows[at].kind && shown.rows[at].at === shown.at && first(shown.rows, at) ? 'at' : undefined;

export const Difference = ({ shown, on }: { shown: DiffShown; on: DiffActions }): VNode => (
  <div class="tool diff">
    <div class="diff-bar">
      <button class="ib" id="df-prev" title="Previous Difference" onClick={() => on.go(-1)}>
        {ico('up')}
      </button>
      <button class="ib" id="df-next" title="Next Difference" onClick={() => on.go(1)}>
        {ico('down')}
      </button>
      <select
        id="df-view"
        aria-label="Viewer"
        value={shown.unified ? 'unified' : 'side'}
        onChange={event => on.view(event.currentTarget.value === 'unified')}
      >
        <option value="side">Side-by-side viewer</option>
        <option value="unified">Unified viewer</option>
      </select>
      <span class="grow" />
      <span id="df-count">{shown.count}</span>
    </div>
    {shown.words ? (
      <div class="hint">{shown.words}</div>
    ) : (
      <div class="diff-body" id="df-body" tabindex={0}>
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
                  <td class={'tx ' + row.kind}>{(row.after ?? row.before)!.text}</td>
                </tr>
              ) : (
                <tr class={marked(shown, at)} data-d={row.kind && first(shown.rows, at) ? row.at : undefined}>
                  <Text line={row.before} kind={row.kind} />
                  <Number line={row.before} kind={row.kind} />
                  <Number line={row.after} kind={row.kind} />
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
