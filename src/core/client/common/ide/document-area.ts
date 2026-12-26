/* The document area: tabs, breadcrumbs, and the open item in the way it shows: its tool, its text or a canvas. */
import { untracked } from '@preact/signals-core';
import { h } from 'preact';
import { sharing, sharingShown, tabsShared } from './sharing';
import { $, $maybe, draw, tellDrawFailures } from '../dom';
import { failed } from './failed';
import { menu } from '../popups';
import {
  activeGroupId,
  closeGroup,
  holderOf,
  inactiveGroups,
  isSplit,
  mountSplits,
  splitEntries,
  takeSwitched,
  withIds,
} from './splits';
import { leaveCanvas, markCanvas, play, renderCanvas, tween } from './canvas';
import { Crumbs, Disabled, Modes, Tabs, WindowButtons, WindowSide } from './document-area.tsx';
import { KINDS, WORD } from './kinds';
import { holdLevels } from './levels';
import { SETTINGS_FILE } from '../../../storage/rules';
import { byId, crumbsOf, disabledBy, fileUnder, isBox, rootItem, storedAsFiles } from './model';
import { mountFollowing } from './following';
import { levelOf, openAsText, openDoc } from './open';
import { pagePortal } from './portal';
import { state, update } from './state';
import { codeTool, fileTool as fileAs } from './tools/code';
import { diffTool, isDiff } from './tools/diff';
import { takesEdits } from './edits';
import { isMerge, mergeTool } from './tools/merge';
import { contentsTool } from './tools/contents';
import { toolboxPart } from './given-parts';
import { toolHost } from './tool-host';
import type { Tool } from './tools/shared';
import { step, visited } from './trail';
import type { Item } from './types';
import { choose, viewOf, viewsOf, type View } from './views';
import { buttonsOf, drawWindow, takeWindowsFrom, windowOf } from './window-documents';
import type { WindowDocument } from '../../contract/contract';
import type { PanelId } from './types';
import { settledLayout } from './split-layout';
import { closeDocumentsWith, type Uses } from './documents-closing';

/* the editor of a file of the File System view, which is of no kind */
const fileTool = codeTool();
/* the text of an item whose tool shows it in another way as well */
const textTool = codeTool(undefined, true);

/* a tab or a breadcrumb opens the item it stands for, as it is now */
const show = (item: Item): void => {
  const now = byId(item.id);
  if (now) {
    openDoc(now);
  }
};
/* Closes a tab; when it was the open one, the tab before it opens. The last tab of a group that the document area is
   split into closes the group, as in a JetBrains IDE. */
function close(tab: Item): void {
  const item = byId(tab.id);
  if (!item) {
    return;
  }
  const i = state.tabs.indexOf(item);
  if (state.tabs.length === 1 && i === 0 && isSplit()) {
    sharing().closed(item);
    if (closeGroup()) {
      return;
    }
  }
  update('tabs', tabs => void tabs.splice(i, 1));
  /* a shared document that is closed is no longer shared (FR-034); a shared hierarchy stays shared, as it is shared
     from the Explorer */
  sharing().closed(item);
  if (state.document === item) {
    openDoc(state.tabs[Math.max(0, i - 1)] || rootItem());
  } else {
    renderEditor();
  }
}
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

/* Says above what shows that an error of the project's files disables it, with what repairs the error. The line is
   there only while something is disabled. */
function renderDisabled(item: Item): void {
  const problem = disabledBy(item);
  /* each group of the document area has its own line, over its own document */
  const area = $('#doc');
  let line = area.previousElementSibling?.id === 'doc-disabled' ? (area.previousElementSibling as HTMLElement) : null;
  if (!problem) {
    line?.remove();
    return;
  }
  if (!line) {
    line = document.createElement('div');
    line.id = 'doc-disabled';
    line.className = 'disabled-by';
    area.before(line);
  }
  const action = problem.action;
  draw(
    line,
    h(Disabled, {
      message: problem.message,
      action: action ? { label: action.label, run: () => void openAsText(action.path) } : null,
    }),
  );
}

/* the item the document area shows in its tool, when it shows no level: going higher from it zooms out of its card */
let inTool: Item | null = null;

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

/* Draws the item of the document area in the way it is shown, in each group of the area that shows it. */
export function renderEditor(): void {
  void state.redrawn.view;
  const item = state.document;
  const decided = decide(item);
  const window = decided.window;
  untracked(() => {
    /* A group the document area is split into that shows the same item is drawn again with it, so the two show it
       alike while it changes in one; it is drawn first, so what the active one says to the Toolbox and the
       Properties is what holds. A tool window is in one place only: the group that shows it as well keeps it where it
       was drawn. A group that drew a tool window that has gone from it since, to another group, draws what it shows
       now. */
    for (const group of inactiveGroups()) {
      if (group.document === item && !window) {
        drawIn(group.group, item, decided);
      } else if (group.document !== item && (owed.has(group.group) || leftBy(group.group, group.document))) {
        owed.add(group.group);
        drawIn(group.group, group.document, decide(group.document));
      }
    }
    drawEditor(item, decided, true);
    drewIn.set(activeGroupId(), item);
    owed.delete(activeGroupId());
  });
}
/* what each group of the document area drew last, by the id of the group; and the groups a tool window left that are
   drawn with the active one until they are the active one, as the tool of what they show now may arrive later */
const drewIn = new Map<string, Item>();
const owed = new Set<string>();
const leftBy = (group: string, now: Item): boolean => {
  const was = drewIn.get(group);
  return !!was && was !== now && !!windowOf(was);
};
const drawIn = (group: string, item: Item, decided: Shows): void => {
  withIds(group, () => {
    drawEditor(item, decided, false);
  });
  drewIn.set(group, item);
};
/* the ways of an item that a tool a person added to it brings */
const addedWays = (item: Item, views: readonly View[]): ReadonlySet<View> =>
  new Set(
    item.pseudo
      ? []
      : views.filter(view => {
          const by = pagePortal().views.addedByOf?.(item.kind, view, item);
          return !!by && !!item.tools?.includes(`adp/${by}`);
        }),
  );
/* what an item shows as, and what draws it */
function decide(item: Item): Shows {
  const views = viewsOf(item);
  const shows = viewOf(item);
  const kindTool = KINDS[item.kind].tool;
  /* An item that shows as the text of a file it has, which is the file the File System view shows under it: a level
     as the .adp every area and group has, and an item whose tool names one of the files it is kept as, as a web page
     its page.html. */
  const named = isBox(item) ? SETTINGS_FILE : pagePortal().views.textFileOf(item.kind);
  const ownFile = shows === 'text' && !item.pseudo && named ? fileUnder(item, named) : null;
  /* What draws it: the view of its tool, where its kind opens in one. A kind that opens as text and whose own tool
     does not read real files is shown by the editor of a file, as the text it is; and an item that shows as text
     beside the way of its tool is shown as the text that is kept of it, unless its tool shows its text itself. */
  const asText =
    shows === 'text' &&
    !item.pseudo &&
    !ownFile &&
    pagePortal().views.showsOf(item.kind, item).length > 1 &&
    !pagePortal().views.ownTextOf(item.kind);
  /* a way another tool adds to the kind (ToolClient.adds) is drawn by that tool */
  const added = shows && !item.pseudo ? pagePortal().views.addedOf?.(item.kind, shows, item) : undefined;
  const view = !kindTool
    ? undefined
    : added
      ? added
      : asText
        ? textTool
        : kindTool === 'code' && !KINDS[item.kind].files
          ? fileTool
          : pagePortal().views.viewOf(item.kind);
  /* a level whose kind has a table of its own among the page's tools shows as that one, where every other level
     shows what it holds */
  const ofLevel = !item.pseudo && !kindTool && isBox(item) ? pagePortal().views.viewOf(item.kind) : undefined;
  /* it is the table itself where its kind adds no way to show in, and else what draws the ways it adds */
  const levelView =
    ofLevel && (shows === 'table' ? !pagePortal().views.showsOf(item.kind, item).length : shows !== 'text')
      ? ofLevel
      : undefined;
  /* an item that is kept as the files of a folder and has no tool here opens as what its folder holds */
  const asFolder = !item.pseudo && !kindTool && !item.children && storedAsFiles(item);
  const word = item.entries
    ? 'Contents'
    : isDiff(item)
      ? 'Diff'
      : isMerge(item)
        ? 'Merge'
        : item.pseudo || ownFile
          ? 'Editor'
          : isBox(item) || asFolder
            ? 'Contents'
            : asText
              ? 'Editor'
              : kindTool
                ? WORD[kindTool]
                : '';
  /* a tool window that shows as a document (window-documents.ts) has its own buttons where a document has its ways, and
     what they read is read here */
  const window = windowOf(item);
  const buttons = window ? buttonsOf(window) : null;
  return { views, shows, word, ownFile, asFolder, levelView, view, added, window, buttons };
}
/* what renderEditor decided the open item shows as */
interface Shows {
  views: ReturnType<typeof viewsOf>;
  shows: ReturnType<typeof viewOf>;
  word: string;
  ownFile: Item | null;
  asFolder: boolean;
  levelView: Tool | undefined;
  /* what draws a way another tool adds to its kind, where it shows in one */
  added: Tool | undefined;
  view: Tool | undefined;
  window: PanelId | undefined;
  buttons: WindowDocument | null;
}
function drawEditor(
  item: Item,
  { views, shows, word, ownFile, asFolder, levelView, view, added, window, buttons }: Shows,
  active: boolean,
): void {
  if (active) {
    visited(item, shows ?? 'editor');
  }
  draw(
    $('#dm'),
    buttons
      ? h(WindowButtons, { buttons: buttons.ways })
      : h(Modes, { views, shows, added: addedWays(item, views), choose }),
  );
  const crumbs = crumbsOf(shows === 'canvas' ? levelOf(item) : item);
  draw($('#crumbs'), h(Crumbs, { path: crumbs, show }));
  renderDisabled(shows === 'canvas' ? levelOf(item) : item);
  /* a model with child items shows that level in its own diagram, so it takes part in the level tweens just as a canvas
     does; an item that shows in its tool is zoomed into from the level it is in, out of to a level above it, and
     panned to from what is beside it */
  const area = $('#doc');
  /* a tool window that showed here as a document goes before anything else is drawn in its place */
  takeWindowsFrom(area, window);
  const level = shows === 'canvas' ? levelOf(item) : null;
  const shownLevel = level || (item.children && !item.pseudo && !isBox(item) ? item : null);
  const from = state.canvasLevel ?? inTool;
  /* nothing moves where another group of the document area became the active one, or a group shows it beside it */
  const still = !active || takeSwitched() || !!window || (!!from && !!windowOf(from));
  const motion =
    !still && from && from !== (shownLevel ?? item) && state.animated
      ? tween(from, shownLevel ?? item, area, !!shownLevel)
      : null;
  state.fitCanvas = null;
  state.canvasLevel = shownLevel;
  inTool = shownLevel ? null : item;
  leaveCanvas(level);
  /* what is drawn next says what the Toolbox offers for it; until it does, nothing can be added. It says as well
     what it takes of the commands for what is selected in it; until it does, it takes none */
  /* a tool window that shows as a document has nothing to add to */
  toolboxPart().show(window ? null : toolboxPart().offerFor(item, level ? 'Canvas' : word));
  takesEdits(null);
  /* what a tool window that showed as a document had beside the breadcrumbs goes with it, before a tool draws there */
  const side = $('#crumb-side');
  if (!buttons && side.querySelector('[data-wb]')) {
    draw(side, null);
  }
  /* each draws the item as a piece of the page of its own: another item, or the same one in another way, starts from
     nothing */
  if (level) {
    renderCanvas(area, level);
  } else if (window) {
    drawWindow(area, window);
  } else if (item.entries) {
    contentsTool(area, item);
  } else if (isDiff(item)) {
    diffTool(area, item);
  } else if (isMerge(item)) {
    mergeTool(area, item);
  } else if (item.pseudo) {
    fileTool(area, item);
  } else if (ownFile) {
    fileAs(area, ownFile, item);
  } else if (levelView) {
    levelView(area, item, toolHost);
  }
  /* a level the page draws itself shows a way another tool added to it, as the Tests of a group, in that tool */
  else if (added) {
    added(area, item, toolHost);
  } else if (isBox(item) || asFolder) {
    contentsTool(area, item);
  } else if (view) {
    view(area, item, toolHost);
  } else {
    draw(area, null);
  }
  /* what a tool window that shows as a document has beside the breadcrumbs is there while it shows, once what
     showed before took its own away; a tool draws there itself */
  if (buttons) {
    draw($('#crumb-side'), h(WindowSide, { buttons: buttons.side ?? [] }));
  }
  toolboxPart().render();
  if (motion) {
    play(motion, area);
  }
  holdLevels();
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
  const others = state.editors && inactiveGroups();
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
