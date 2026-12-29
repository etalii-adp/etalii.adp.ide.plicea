/* The document area: tabs, breadcrumbs, and the open item in the way it shows: its tool, its text or a canvas. */
import { type Uses, closeDocumentsWith } from './documents-closing';
import type { Item } from '../types';
import { viewOf } from './views';
import { state } from '../state';
import { close, decide, renderDisabled, show } from './document-area/decide';
import { levelOf, openDoc } from '../open';
import { byId, rootItem } from '../model';
import { activeGroupId, closeGroup, inactiveGroups, splitEntries } from './splits';
import { mountSwitcher } from './switcher';
import { sharing, sharingShown, tabsShared } from '../sharing';
import { settledLayout } from './split-layout';
import { pagePortal } from '../window/portal';
import { menu } from '../../dialogs/popups';
import { mountFollowing } from '../following';
import { holderOf, mountSplits } from './splits/move-tab';
import { $, $maybe, draw, tellDrawFailures } from '../../dom';
import { failed } from '../failed';
import { step } from './trail';
import { untracked } from '@preact/signals-core';
import { h } from 'preact';
import { Tabs } from './document-area.tsx';
import { markCanvas } from '../canvases/canvas';

/* Closes every document that uses a tool the page is about to let go of (Settings > Tools: switched off, taken out of
   the folder of Plicea's own tools, or another version of it loaded), in every group of the document area, before the
   page lets go of it: what it shows of such a document would be drawn by code that is gone. Answers whether any was
   open. */
function closeDocumentsOf(using: Uses): boolean {
  const uses = (item: Item): boolean => using(item, viewOf(item));
  let closed = false;
  for (const tab of [...state.tabs]) {
    if (uses(tab)) {
      close(tab);
      closed = true;
    }
  }
  if (uses(state.document)) {
    openDoc(state.tabs.at(-1) ?? rootItem());
    closed = true;
  }
  const others = inactiveGroups();
  if (others.some(group => uses(group.document) || group.tabs.some(uses))) {
    for (const group of others) {
      for (const tab of group.tabs.filter(uses)) {
        sharing().closed(tab);
      }
    }
    state.editors = settledLayout(
      state.editors,
      item => !uses(item),
      () => rootItem(),
    );
    closed = true;
  }
  return closed;
}
/* Closes the other tabs of the group, or every tab of it, as the menu of a tab offers; the item that stays, if any,
   shows. */
function closeOthers(keep: Item | null): void {
  for (const tab of [...state.tabs]) {
    if (tab !== keep) {
      sharing().closed(tab);
    }
  }
  if (!keep && closeGroup()) {
    return;
  }
  state.tabs = keep ? [keep] : [];
  openDoc(keep ?? rootItem());
}
/* the context menu of a tab: closing it and the others, and splitting the document area with it */
function tabMenu(tab: Item, x: number, y: number): void {
  const item = byId(tab.id);
  /* the shared view of a collaboration offers no menu on its tabs (spec 102) */
  if (!item || pagePortal().guest) {
    return;
  }
  menu(
    [
      {
        label: 'Close',
        action: () => {
          close(item);
        },
      },
      {
        label: 'Close Other Tabs',
        disabled: state.tabs.length < 2,
        action: () => {
          closeOthers(item);
        },
      },
      {
        label: 'Close All Tabs',
        action: () => {
          closeOthers(null);
        },
      },
      '-',
      ...splitEntries(item),
    ],
    x,
    y,
  );
}
/* how many take part in a document that is shared with others, and 0 for one that is not (spec 102) */
const sharedBy = (item: Item): number => sharing().sharedBy(item);
/* what the tabs said of the documents that are shared when they were drawn, and what was shared when the Explorer was */
let counted = '';
let summed = '';

/* the failures to draw already said in the Problems */
const told = new Set<string>();

/* The back and forward buttons of a mouse step along the trail while the pointer is over the document area, a canvas or
   a tool alike: back shows what showed before, forward what was stepped back from. The browser's own answer to those
   buttons is taken away for the whole page (browser.ts), and with it the mouse events of such a button: a browser gives
   no mousedown or mouseup after a pointerdown that was answered, so the step is taken when the pointer lets go. */
export function mountDocumentArea(): void {
  closeDocumentsWith(closeDocumentsOf);
  /* leaving the page, by closing the tab or the window or going elsewhere, ends every collaboration of it (FR-034) */
  addEventListener('pagehide', () => {
    sharing().stopAll();
  });
  /* the tabs are drawn again when a document starts or stops being shared, or another joins or leaves it */
  sharing().watch(() => {
    /* the Explorer marks the items that are shared, so it is drawn again when they change */
    const shared = sharing().summary();
    if (shared !== summed) {
      summed = shared;
      sharingShown.changed();
    }
    const now = state.tabs.map(sharedBy).join();
    if (now === counted) {
      return;
    }
    counted = now;
    tabsShared.changed();
  });
  mountFollowing(openDoc);
  mountSplits();
  mountSwitcher();
  /* what failed while it was drawn is drawn afresh (dom.ts, Guarded) and said in the Problems, once for each message */
  tellDrawFailures(error => {
    const message = `Part of the window failed to draw and was drawn again: ${error instanceof Error ? error.message : String(error)}`;
    if (told.has(message)) {
      return;
    }
    told.add(message);
    failed(message);
  });
  $('#editors').addEventListener('pointerup', event => {
    if (event.button !== 3 && event.button !== 4) {
      return;
    }
    if (!(event.target instanceof Element) || !event.target.closest('.doc')) {
      return;
    }
    const to = step(event.button === 3 ? -1 : 1);
    if (to) {
      openDoc(to.item, to.item.pseudo ? undefined : to.mode);
    }
  });
}

/* The document area as a part (etalii.adp spec 109, T045): what it decides from is read, the open item, its tabs and
   the way it shows in, and the counter a tool raises when its view changed (host.shell.redraw); the tool then draws
   its view without what it reads counting, as a tool tells itself when its view changed. A selection is shown by the
   part marks, without the open item being drawn again. */
/* The line over the document that says it is disabled, drawn again when what is wrong in the project's files changed:
   of a large project that is found a while after its page showed, once its files were looked at, and the document
   that is open then is not drawn again for it. */
export function renderDisabledLine(): void {
  const item = state.document;
  const shows = untracked(() => decide(item).shows);
  renderDisabled(shows === 'canvas' ? levelOf(item) : item);
}

/* The tabs of the document area: the items that are open, the one that shows, whether each is changed, as git says,
   and with how many it is shared. They are drawn by themselves, so that a change git tells of does not draw the open
   tool again. */
export function renderTabs(): void {
  tabsShared.read();
  const tabs = state.tabs;
  const item = state.document;
  /* every group the document area is split into has its row of tabs: the active one's is the window's tabs, each other
     one's what it holds */
  const others = inactiveGroups();
  untracked(() => {
    counted = tabs.map(sharedBy).join();
    const row = (id: string, tabs: readonly Item[], open: Item, active: boolean): void => {
      const holder = holderOf(id);
      if (holder) {
        draw(holder, h(Tabs, { tabs, open, active, show, close, menu: tabMenu, shared: sharedBy }));
      }
    };
    row(activeGroupId(), tabs, item, true);
    for (const group of others) {
      row(group.group, group.tabs, group.document, false);
    }
    $maybe('#tabs .on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
}
/* marks the selected item in what the document area shows, without drawing the open item again */
export function markSelected(): void {
  void state.selected;
  markCanvas();
}
