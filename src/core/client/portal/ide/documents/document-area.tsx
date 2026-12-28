/* What the document area draws around the open item: the tabs, the row of buttons for the ways it shows, and the
   breadcrumbs. */
import type { VNode } from 'preact';
import { ico } from '../../symbols';
import { Tab, TabStrip } from '../../tool/kit/controls/tabs.tsx';
import type { Item } from '../types';
import type { WindowButton } from '../../../contract/page-parts';
import { VIEWS, type View } from './views';
import { tabIcon, tabColour } from './document-area-shared';

/* The tabs of a group of the document area, each the shared Tab (tool/kit/controls/tabs.tsx) that every row of tabs is made
   of, in the shared TabStrip; the active group's row is #tabs. show gets the item of the tab that was clicked, close
   the one whose cross was, and menu the one the context menu was asked for, with where. */
export const Tabs = ({
  tabs,
  open,
  active,
  show,
  close,
  menu,
  shared,
}: {
  tabs: readonly Item[];
  open: Item;
  active: boolean;
  show: (item: Item) => void;
  close: (item: Item) => void;
  menu: (item: Item, x: number, y: number) => void;
  /* how many take part in a document that is shared with others (spec 102), and 0 for one that is not */
  shared: (item: Item) => number;
}): VNode => (
  <TabStrip label="Open documents" inline id={active ? 'tabs' : undefined}>
    {tabs.map(tab => (
      <Tab
        key={tab.id}
        on={tab === open}
        data-id={tab.id}
        choose={() => {
          show(tab);
        }}
        close={() => {
          close(tab);
        }}
        onContextMenu={event => {
          event.preventDefault();
          menu(tab, event.clientX, event.clientY);
        }}
      >
        {ico(tabIcon(tab), tabColour(tab))}
        <span class={'tab-name' + (tab.vcs ? ' nm v' + tab.vcs : '')}>{tab.name}</span>
        {shared(tab) ? (
          <span class="co-shared" data-shared={shared(tab)} title={`Shared, ${shared(tab)} taking part`}>
            {ico('people')}
          </span>
        ) : null}
      </Tab>
    ))}
  </TabStrip>
);

/* the ways an item shows, each a button with its icon, in their order: the one it shows in is on */
export const Modes = ({
  views,
  shows,
  added,
  choose,
}: {
  views: readonly View[];
  shows: View | undefined;
  /* the ones of tools that were added to the item */
  added: ReadonlySet<View>;
  choose: (view: View) => void;
}): VNode => (
  <>
    {views.map(view => (
      <button
        key={view}
        data-dm={view}
        data-added={added.has(view) ? '' : undefined}
        class={view === shows ? 'on' : ''}
        title={views.length > 1 ? 'Alt+C shows the next' : undefined}
        onClick={() => {
          choose(view);
        }}
      >
        {ico(VIEWS[view][1])}
        {VIEWS[view][0]}
      </button>
    ))}
  </>
);

/* the buttons of a tool window that shows as a document, in the place of the ways a document shows, each with its icon
   and what it says (PartDrawn.document) */
/* the buttons a tool window that shows as a document has beside the breadcrumbs: each its icon, and what it says as
   its title */
export const WindowSide = ({ buttons }: { buttons: readonly WindowButton[] }): VNode => (
  <>
    {buttons.map(button => (
      <button
        key={button.label}
        class={'ib' + (button.on ? ' on' : '')}
        data-wb={button.label}
        title={button.label}
        aria-label={button.label}
        onClick={() => {
          button.run();
        }}
      >
        {ico(button.icon)}
      </button>
    ))}
  </>
);
export const WindowButtons = ({ buttons }: { buttons: readonly WindowButton[] }): VNode => (
  <>
    {buttons.map(button => (
      <button
        key={button.label}
        data-wb={button.label}
        class={button.on ? 'on' : ''}
        onClick={() => {
          button.run();
        }}
      >
        {ico(button.icon)}
        {button.label}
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
        <button
          data-id={crumb.id}
          class={i === path.length - 1 ? 'cur' : ''}
          onClick={() => {
            show(crumb);
          }}
        >
          {ico(tabIcon(crumb), tabColour(crumb))}
          {crumb.name}
        </button>
      </>
    ))}
  </>
);
