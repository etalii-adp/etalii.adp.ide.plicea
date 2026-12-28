/* What the conflicts look like, as a JetBrains IDE has them: the dialog "Conflicts" with the files in conflict and
   what is done with them, and the three panes a file is merged in: yours on the left, the result in the middle, which
   is typed in, and theirs on the right. */
import type { VNode } from 'preact';
import { ico } from '../../../symbols';
import { Across } from './across.tsx';
import { ChangedWords } from './changed-words.tsx';
import type { Piece } from '../../../../../git/diff/words';
import {
  type ConflictRow,
  type ConflictsActions,
  type MergeSide,
  type MergeBlock,
  type MergeShown,
  type MergeActions,
  usePane,
} from './merge-shared';
import { REGION } from '../../../tool/kit';

/* words says what the repository is in the middle of and how many files are in conflict; mergeable that the one file
   that is selected can be merged as text */
export const Conflicts = ({
  words,
  rows,
  selected,
  mergeable,
  on,
}: {
  words: string;
  rows: readonly ConflictRow[];
  selected: ReadonlySet<string>;
  mergeable: boolean;
  on: ConflictsActions;
}): VNode => (
  <div class="veil">
    <div class="dlg wide cf" role="dialog" aria-label="Conflicts">
      <h2>Conflicts</h2>
      <div class="cf-w">{words}</div>
      <div class="cf-b">
        <div class="cf-list">
          <table id="cf-files">
            <thead>
              <tr>
                <th>Name</th>
                <th>Yours</th>
                <th>Theirs</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr
                  class={selected.has(row.key) ? 'sel' : undefined}
                  aria-selected={selected.has(row.key)}
                  onClick={event => {
                    on.select(row.key, event.ctrlKey || event.metaKey);
                  }}
                  onDblClick={() => {
                    on.merge(row.key);
                  }}
                >
                  <td title={row.where}>
                    <span class="mono nm vC">{row.name}</span>
                    <small>{row.where}</small>
                  </td>
                  <td>{row.yours}</td>
                  <td>{row.theirs}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div class="cf-acts">
          <button type="button" class="btn" id="cf-yours" disabled={!selected.size} onClick={on.yours}>
            Accept Yours
          </button>
          <button type="button" class="btn" id="cf-theirs" disabled={!selected.size} onClick={on.theirs}>
            Accept Theirs
          </button>
          <button
            type="button"
            class="btn pri"
            id="cf-merge"
            disabled={!mergeable}
            onClick={() => {
              on.merge();
            }}
          >
            Merge
          </button>
        </div>
      </div>
      <div class="acts">
        <button type="button" class="btn" id="cf-close" data-x="" onClick={on.close}>
          Close
        </button>
      </div>
    </div>
  </div>
);

/* a side: its lines with their numbers toward the middle, and beside the first line of a change that waits what takes
   it into the result and what leaves it out */
const Pane = (props: {
  side: MergeSide;
  title: string;
  blocks: readonly MergeBlock[];
  at: number;
  on: MergeActions;
}): VNode => {
  const { side, title, blocks, at, on, left } = usePane(props);

  const does = (block: MergeBlock): VNode => (
    <span class="do">
      <button
        class="ib mg-skip"
        title="Ignore"
        aria-label="Ignore"
        style={left ? undefined : { order: 1 }}
        onClick={() => {
          on.ignore(block.change, side);
        }}
      >
        ✕
      </button>
      <button
        class="ib mg-take"
        title="Accept"
        aria-label="Accept"
        onClick={() => {
          on.take(block.change, side);
        }}
      >
        {left ? '»' : '«'}
      </button>
    </span>
  );
  const line = (
    block: MergeBlock,
    first: boolean,
    number: number | '',
    text: string,
    pieces?: readonly Piece[],
  ): VNode => (
    <div class={'mg-l' + (number === '' ? ' none' : '')}>
      <span class="tx">
        <span class="ac">
          <ChangedWords text={text} pieces={pieces} />
        </span>
      </span>
      <span class="no">{number}</span>
      {block.kind && block.waits && first ? does(block) : <span class="do" />}
    </div>
  );
  return (
    <div class={'mg-pane ' + side}>
      <div class="mg-t">{title}</div>
      <div class="mg-lines" id={'mg-' + side} role={REGION} aria-label={title} tabindex={0}>
        {blocks.map(block => (
          <div
            class={
              'mg-c' +
              (block.kind ? ' ' + block.kind : '') +
              (block.kind && !block.waits ? ' done' : '') +
              (block.change >= 0 && block.change === at ? ' at' : '')
            }
            data-c={block.change >= 0 ? block.change : undefined}
          >
            {block.lines.length
              ? block.lines.map((one, index) => line(block, !index, one.number, one.text, one.pieces))
              : block.kind
                ? line(block, true, '', '')
                : ''}
          </div>
        ))}
      </div>
      {/* moves the text of both sides across, together with the scrollbar under the other side */}
      <Across group="merge" room=".merge" />
    </div>
  );
};

export const Merge = ({ shown, on }: { shown: MergeShown; on: MergeActions }): VNode => (
  <div class="tool merge">
    <div class="diff-bar">
      <button
        class="ib"
        id="mg-prev"
        title="Previous Change"
        disabled={!!shown.words}
        onClick={() => {
          on.go(-1);
        }}
      >
        {ico('up')}
      </button>
      <button
        class="ib"
        id="mg-next"
        title="Next Change"
        disabled={!!shown.words}
        onClick={() => {
          on.go(1);
        }}
      >
        {ico('down')}
      </button>
      <span class="mg-all">Apply non-conflicting changes:</span>
      <button
        class="lnk"
        id="mg-all-left"
        disabled={!!shown.words}
        onClick={() => {
          on.all('yours');
        }}
      >
        Left
      </button>
      <button
        class="lnk"
        id="mg-all"
        disabled={!!shown.words}
        onClick={() => {
          on.all('all');
        }}
      >
        All
      </button>
      <button
        class="lnk"
        id="mg-all-right"
        disabled={!!shown.words}
        onClick={() => {
          on.all('theirs');
        }}
      >
        Right
      </button>
      <span class="grow" />
      <span id="mg-count">{shown.count}</span>
    </div>
    {shown.words ? (
      <div class="hint">{shown.words}</div>
    ) : (
      <div class="mg-panes">
        <Pane side="yours" title="Yours" blocks={shown.yours} at={shown.at} on={on} />
        <div class="mg-pane result">
          <div class="mg-t">Result</div>
          <div class="mg-res" id="mg-result">
            <div class="mg-gutter" id="mg-gutter" aria-hidden="true">
              {shown.marks.map((mark, index) => (
                <div class={mark || undefined}>{index + 1}</div>
              ))}
            </div>
            <textarea
              id="mg-text"
              aria-label="Result"
              spellcheck={false}
              wrap="off"
              value={shown.result}
              onInput={event => {
                on.typed(event.currentTarget.value);
              }}
              onScroll={event => {
                /* the numbers of the lines go along with the text */
                const gutter = event.currentTarget.previousElementSibling;
                if (gutter) {
                  gutter.scrollTop = event.currentTarget.scrollTop;
                }
              }}
            />
          </div>
        </div>
        <Pane side="theirs" title="Theirs" blocks={shown.theirs} at={shown.at} on={on} />
      </div>
    )}
    <div class="mg-foot">
      <button
        class="btn"
        id="mg-left"
        disabled={!!shown.words}
        onClick={() => {
          on.accept('yours');
        }}
      >
        Accept Left
      </button>
      <button
        class="btn"
        id="mg-right"
        disabled={!!shown.words}
        onClick={() => {
          on.accept('theirs');
        }}
      >
        Accept Right
      </button>
      <span class="grow" />
      <button class="btn" id="mg-cancel" onClick={on.cancel}>
        Cancel
      </button>
      <button class="btn pri" id="mg-apply" disabled={!!shown.words} onClick={on.apply}>
        Apply
      </button>
    </div>
  </div>
);
