/* What the document area draws around the open item: the tabs, the switch between tool and canvas, and the
   breadcrumbs. */
import type { VNode } from 'preact';
import { ico } from '../common/icons.tsx';
import { KINDS } from './kinds';
import type { DocMode, Item } from './types';

const tabIcon = (item: Item): string =>
  item.pseudo ? (item.entries ? 'folder' : item.icon || 'file') : item.icon || KINDS[item.kind].icon;
const tabColour = (item: Item): string => 'c-' + (item.pseudo ? 'muted' : KINDS[item.kind].colour);

/* the tabs; show gets the item of the tab that was clicked, close the one whose cross was */
export const Tabs = ({
  tabs,
  open,
  show,
  close,
}: {
  tabs: readonly Item[];
  open: Item;
  show: (item: Item) => void;
  close: (item: Item) => void;
}): VNode => (
  <>
    {tabs.map(tab => (
      <button key={tab.id} class={'tab' + (tab === open ? ' on' : '')} data-id={tab.id} onClick={() => show(tab)}>
        {ico(tabIcon(tab), tabColour(tab))}
        <span class={tab.vcs ? 'nm v' + tab.vcs : ''}>{tab.name}</span>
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

/* the two ways an item shows: in its tool, by the word for it, or as a canvas; list says that the first is a list of
   contents */
export const Modes = ({
  mode,
  word,
  list,
  choose,
}: {
  mode: DocMode;
  word: string;
  list: boolean;
  choose: (mode: DocMode) => void;
}): VNode => (
  <>
    <button
      data-dm="canvas"
      class={mode === 'canvas' ? 'on' : ''}
      title="Alt+C switches between the two"
      onClick={() => choose('canvas')}
    >
      {ico('canvas')}Canvas
    </button>
    <button
      data-dm="editor"
      class={mode === 'editor' ? 'on' : ''}
      title="Alt+C switches between the two"
      onClick={() => choose('editor')}
    >
      {ico(list ? 'list' : 'edit')}
      {word}
    </button>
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
