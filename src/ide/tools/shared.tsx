/* What the tools of the document area share in how they look: the bar at the top of a tool, the parts of a table of
   rows, and the arrowhead of a diagram. */
import type { ComponentChildren, VNode } from 'preact';
import { ico } from '../../common/icons.tsx';
import { KINDS, WORD } from '../kinds';
import { linkOf, readOnlyBy } from '../model';
import type { Item } from '../types';

/* the bar of a tool: what it is, a note when the item is read-only, and whatever the tool adds */
export const ToolBar = ({ item, children }: { item: Item; children?: ComponentChildren }): VNode => {
  const tool = KINDS[item.kind].tool;
  const from = readOnlyBy(item) || item.link ? linkOf(item) : null;
  return (
    <div class="tb">
      <span class="tk">{`${tool ? WORD[tool] : ''} · ${KINDS[item.kind].label}`}</span>
      {from?.link ? (
        <span class="chip">
          {ico('lock')}
          {`Read-only, from ${from.name} @ ${from.link.ref}`}
        </span>
      ) : (
        ''
      )}
      {children}
    </div>
  );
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
export const Nothing = ({ item, says }: { item: Item; says: string }): VNode => (
  <div class="tool">
    <ToolBar item={item} />
    <div class="hint">{says}</div>
  </div>
);

/* what a tool shows while the document of its item is on its way: its bar, and nothing under it */
export const Waiting = ({ item }: { item: Item }): VNode => (
  <div class="tool">
    <ToolBar item={item} />
  </div>
);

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
