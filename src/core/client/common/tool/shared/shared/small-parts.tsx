/* Small parts the tools share: a required field, the buttons that add and remove, and what shows while nothing is
   there. */
import type { ComponentChildren, VNode } from 'preact';
import { ico } from '../../../symbols';

/* The parts of a designer that edits a table of rows, where a row is named by its place. mark is how the designer tells
   the controls of a row apart. */
/* the box that says whether a row is required */
export const Required = ({
  at,
  mark,
  on,
  locked,
  change,
}: {
  at: number;
  mark: Record<string, string>;
  on: boolean;
  locked: boolean;
  change: (at: number, on: boolean) => void;
}): VNode => (
  <input
    type="checkbox"
    data-i={at}
    {...mark}
    aria-label="Required"
    checked={on}
    disabled={locked}
    onChange={event => {
      change(at, event.currentTarget.checked);
    }}
  />
);

/* the button that removes a row, of which what says what it is; there is none where nothing can be changed */
export const Remove = ({
  at,
  what,
  locked,
  remove,
}: {
  at: number;
  what: string;
  locked: boolean;
  remove: (at: number) => void;
}): VNode | '' =>
  locked ? (
    ''
  ) : (
    <button
      class="ib"
      data-del={at}
      title={`Remove ${what}`}
      onClick={() => {
        remove(at);
      }}
    >
      {ico('x')}
    </button>
  );

/* the button under the table that adds a row */
export const Add = ({ id, what, add }: { id: string; what: string; add: () => void }): VNode => (
  <button class="btn" id={id} onClick={add}>
    {ico('plus')}
    {`Add ${what}`}
  </button>
);

/* the arrowhead the lines of a diagram end with; it goes first in the svg that draws them */
export const Arrow = (): VNode => (
  <defs>
    <marker id="ar" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M0 0L8 4L0 8z" style="fill:var(--muted);stroke:none" />
    </marker>
    {/* the head of an arrow that is picked or being drawn */}
    <marker id="ar-on" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M0 0L8 4L0 8z" style="fill:var(--accent);stroke:none" />
    </marker>
  </defs>
);

/* what a tool says when its item holds nothing yet; a diagram has its header over that as well */
export const Nothing = ({ says, children }: { says: string; children?: ComponentChildren }): VNode => (
  <div class="tool">
    {children}
    <div class="hint">{says}</div>
  </div>
);

/* what a tool shows while the document of its item is on its way: nothing yet */
export const Waiting = (): VNode => <div class="tool"></div>;

/* what a tool shows of a file it cannot read: that it cannot, and where that is put right */
export const Unread = (): VNode => (
  <div class="tool">
    <div class="hint" id="unread">
      This file cannot be read by its tool. The Problems say what is wrong with it, and open it as text.
    </div>
  </div>
);
