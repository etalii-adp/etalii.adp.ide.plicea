/* What the tools of the document area share in how they look: what a tool shows beside the breadcrumbs, the parts of a
   table of rows, and the arrowhead of a diagram. */
import { render, type ComponentChildren, type VNode } from 'preact';
import { useLayoutEffect } from 'preact/hooks';
import { ico } from '../../common/icons.tsx';
import { KINDS } from '../kinds';
import type { Item } from '../types';

/* What a tool shows beside the breadcrumbs, at their right: a switch, a button or a legend. It is drawn there for as
   long as the tool shows, and is gone with it. Nothing in it is higher than the breadcrumbs are. */
export const Side = ({ children }: { children: ComponentChildren }): null => {
  useLayoutEffect(() => {
    const side = document.getElementById('crumb-side');
    if (side) render(<>{children}</>, side);
  });
  useLayoutEffect(
    () => () => {
      const side = document.getElementById('crumb-side');
      if (side) render(null, side);
    },
    [],
  );
  return null;
};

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
    onChange={event => change(at, event.currentTarget.checked)}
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
    <button class="ib" data-del={at} title={`Remove ${what}`} onClick={() => remove(at)}>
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
  </defs>
);

/* Where an element of a tool leads: a small button with the icon of the item it names, which opens that item. short
   leaves the name of the item to the title. There is none for an element that names nothing. */
export const Leads = ({
  to,
  open,
  short,
}: {
  to: Item | undefined;
  open: (item: Item) => void;
  short?: boolean;
}): VNode | '' =>
  to ? (
    <button
      class={'kl' + (short ? ' ic' : '')}
      data-link={to.id}
      title={`Open ${to.name}`}
      onClick={event => {
        event.stopPropagation();
        open(to);
      }}
    >
      {ico(to.icon || KINDS[to.kind].icon, 'c-' + KINDS[to.kind].colour)}
      {short ? '' : <span>{to.name}</span>}
    </button>
  ) : (
    ''
  );
/* what a tool says when its item holds nothing yet */
export const Nothing = ({ says }: { says: string }): VNode => (
  <div class="tool">
    <div class="hint">{says}</div>
  </div>
);

/* what a tool shows while the document of its item is on its way: nothing yet */
export const Waiting = (): VNode => <div class="tool"></div>;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/* The ruler of time under a diagram, which stays at the bottom of its room: the months from first on, each so wide,
   where at says how far across a month is. A January says its year; the other months say their name when months
   asks for that. */
export const Ruler = ({
  first,
  count,
  months,
  at,
  width,
}: {
  first: number;
  count: number;
  months?: boolean;
  at: (month: number) => number;
  width: number;
}): VNode => (
  <div class="km-ruler" style={`width:${width}px`}>
    {Array.from({ length: count }, (_, i) => first + i).map(month =>
      month % 12 === 0 ? (
        <span key={month} class="y" style={`left:${at(month)}px`}>
          <b>{Math.floor(month / 12)}</b>
        </span>
      ) : months ? (
        <span key={month} style={`left:${at(month)}px`}>
          {MONTHS[((month % 12) + 12) % 12]}
        </span>
      ) : (
        ''
      ),
    )}
  </div>
);
