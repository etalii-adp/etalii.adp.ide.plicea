/* Decides what the document area shows: a level, a document or a file. */
import { codeTool, fileTool as fileAs } from '../../tools/code/code-tool';
import type { Item, PanelId } from '../../types';
import { byId, disabledBy, isBox, rootItem, storedAsFiles } from '../../model';
import { levelOf, openAsText, openDoc } from '../../open';
import { state, update } from '../../state';
import { activeGroupId, closeGroup, inactiveGroups, isSplit } from '../splits';
import { sharing } from '../../sharing';
import { $, draw } from '../../../dom';
import { h } from 'preact';
import { Crumbs, Disabled, Modes, WindowButtons, WindowSide } from '../document-area.tsx';
import { untracked } from '@preact/signals-core';
import { buttonsOf, drawWindow, takeWindowsFrom, windowOf } from '../window-documents';
import { takeSwitched, withIds } from '../splits/move-tab';
import { type View, choose, viewOf, viewsOf } from '../views';
import { pagePortal } from '../../window/portal';
import { KINDS, WORD } from '../../kinds';
import { SETTINGS_FILE } from '../../../../../storage/rules/names-and-paths';
import { crumbsOf, fileUnder } from '../../model/shown-items';
import { diffTool, isDiff } from '../../tools/compare/diff';
import { isMerge } from '../../tools/compare/merge';
import type { Tool } from '../../tools/tool-parts';
import type { WindowDocument } from '../../../../contract/page-parts';
import { visited } from '../trail';
import { play, tween } from '../../canvases/canvas/tween';
import { leaveCanvas, renderCanvas } from '../../canvases/canvas/render-canvas';
import { toolboxPart } from '../../window/given-parts';
import { takesEdits } from '../../edits';
import { contentsTool } from '../../tools/contents';
import { mergeTool } from '../../tools/compare/merge/merge-tool';
import { toolHost } from '../../tool-host';
import { holdLevels } from '../../tree/levels';
import { present } from '../../../../../platform/present';

/* the editor of a file of the File System view, which is of no kind */
const fileTool = codeTool();
/* the text of an item whose tool shows it in another way as well */
const textTool = codeTool(undefined, true);

/* a tab or a breadcrumb opens the item it stands for, as it is now */
export const show = (item: Item): void => {
  const now = byId(item.id);
  if (now) {
    openDoc(now);
  }
};
/* Closes a tab; when it was the open one, the tab before it opens. The last tab of a group that the document area is
   split into closes the group, as in a JetBrains IDE. */
export function close(tab: Item): void {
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
    openDoc(state.tabs[Math.max(0, i - 1)] ?? rootItem());
  } else {
    renderEditor();
  }
}

/* Says above what shows that an error of the project's files disables it, with what repairs the error. The line is
   there only while something is disabled. */
export function renderDisabled(item: Item): void {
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
export function decide(item: Item): Shows {
  const views = viewsOf(item);
  const shows = viewOf(item);
  const kindTool = present(KINDS[item.kind], 'KINDS[item.kind]').tool;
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
    : (added ??
      (asText
        ? textTool
        : kindTool === 'code' && !present(KINDS[item.kind], 'KINDS[item.kind]').files
          ? fileTool
          : pagePortal().views.viewOf(item.kind)));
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
                ? present(WORD[kindTool], 'WORD[kindTool]')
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
  const shownLevel = level ?? (item.children && !item.pseudo && !isBox(item) ? item : null);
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
