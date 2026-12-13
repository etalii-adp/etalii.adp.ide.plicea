/* What the document area draws around the open item: the tabs, the row of buttons for the ways it shows, and the
   breadcrumbs. */
import type { VNode } from 'preact';
import { ico } from '../../../../tools/ide/ide-symbols/client/icon.tsx';
import { iconColour, KINDS } from './kinds';
import type { Item } from './types';
import { VIEWS, type View } from './views';

const tabIcon = (item: Item): string =>
  item.pseudo ? (item.entries ? 'folder' : item.icon || 'file') : item.icon || KINDS[item.kind].icon;
const tabColour = (item: Item): string => 'c-' + iconColour(item);

/* the tabs; show gets the item of the tab that was clicked, close the one whose cross was */
export const Tabs = ({
  tabs,
  open,
  show,
  close,
  shared,
}: {
  tabs: readonly Item[];
  open: Item;
  show: (item: Item) => void;
  close: (item: Item) => void;
  /* how many take part in a document that is shared with others (spec 102), and 0 for one that is not */
  shared: (item: Item) => number;
}): VNode => (
  <>
    {tabs.map(tab => (
      <button key={tab.id} class={'tab' + (tab === open ? ' on' : '')} data-id={tab.id} onClick={() => show(tab)}>
        {ico(tabIcon(tab), tabColour(tab))}
        <span class={tab.vcs ? 'nm v' + tab.vcs : ''}>{tab.name}</span>
        {shared(tab) ? (
          <span class="co-shared" data-shared={shared(tab)} title={`Shared, ${shared(tab)} taking part`}>
            {ico('people')}
          </span>
        ) : null}
        <span
          class="x"
          title="Close"
          onClick={event => {
            event.stopPropagation();
            close(tab);
          }}
        >
          {ico('x')}
        </span>
      </button>
    ))}
  </>
);

/* the ways an item shows, each a button with its icon, in their order: the one it shows in is on */
export const Modes = ({
  views,
  shows,
  choose,
}: {
  views: readonly View[];
  shows: View | undefined;
  choose: (view: View) => void;
}): VNode => (
  <>
    {views.map(view => (
      <button
        key={view}
        data-dm={view}
        class={view === shows ? 'on' : ''}
        title={views.length > 1 ? 'Alt+C shows the next' : undefined}
        onClick={() => choose(view)}
      >
        {ico(VIEWS[view][1])}
        {VIEWS[view][0]}
      </button>
    ))}
  </>
);

/* the error that disables what shows, in its own words, and what repairs it */
export const Disabled = ({
  message,
  action,
}: {
  message: string;
  action: { label: string; run: () => void } | null;
}): VNode => (
  <>
    {ico('error', 'c-red')}
    <span>{`Disabled until this is repaired: ${message}`}</span>
    {action ? (
      <button class="btn" onClick={action.run}>
        {action.label}
      </button>
    ) : (
      ''
    )}
  </>
);

/* the way from the root to the item that shows; show gets the item that was clicked */
export const Crumbs = ({ path, show }: { path: readonly Item[]; show: (item: Item) => void }): VNode => (
  <>
    {path.map((crumb, i) => (
      <>
        {i ? ico('chev') : ''}
        <button data-id={crumb.id} class={i === path.length - 1 ? 'cur' : ''} onClick={() => show(crumb)}>
          {ico(tabIcon(crumb), tabColour(crumb))}
          {crumb.name}
        </button>
      </>
    ))}
  </>
);
