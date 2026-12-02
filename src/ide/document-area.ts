/* The document area: tabs, breadcrumbs, and the open item in its tool or as a canvas. */
import { h } from 'preact';
import { $, $maybe, draw } from '../common/dom';
import { viewOf } from '../tools/adp/tools-views';
import { leaveCanvas, markCanvas, play, renderCanvas, tween } from './canvas';
import { Crumbs, Disabled, Modes, Tabs } from './document-area.tsx';
import { KINDS, WORD } from './kinds';
import { holdLevels } from './levels';
import { byId, crumbsOf, disabledBy, isBox, ROOT, storedAsFiles } from './model';
import { documentMode, levelOf, openAsText, openDoc } from './open';
import { repaint } from './repaint';
import { state } from './state';
import { codeTool } from './tools/code';
import { diffTool, isDiff } from './tools/diff';
import { isMerge, mergeTool } from './tools/merge';
import { contentsTool } from './tools/contents';
import { offerFor, offers, renderToolbox } from './toolbox';
import { step, visited } from './trail';
import type { DocMode, Item } from './types';

/* the editor of a file of the File System view, which is of no kind */
const fileTool = codeTool();

/* a tab or a breadcrumb opens the item it stands for, as it is now */
const show = (item: Item): void => {
  const now = byId(item.id);
  if (now) openDoc(now);
};
/* closes a tab; when it was the open one, the tab before it opens */
function close(tab: Item): void {
  const item = byId(tab.id);
  if (!item) return;
  const i = state.tabs.indexOf(item);
  state.tabs.splice(i, 1);
  if (state.document === item) openDoc(state.tabs[Math.max(0, i - 1)] || ROOT);
  else renderEditor();
}
/* switches the open item between its tool and the canvas */
function choose(mode: DocMode): void {
  if (state.document.pseudo) return;
  state.documentModes[state.document.id] = mode;
  state.inspected = null;
  repaint('editor', 'properties');
}

/* The back and forward buttons of a mouse step along the trail while the pointer is over the document area, a canvas or
   a tool alike: back shows what showed before, forward what was stepped back from. The browser's own answer to those
   buttons is taken away for the whole page (browser.ts), and with it the mouse events of such a button: a browser gives
   no mousedown or mouseup after a pointerdown that was answered, so the step is taken when the pointer lets go. */
export function mountDocumentArea(): void {
  $('#doc').addEventListener('pointerup', event => {
    if (event.button !== 3 && event.button !== 4) return;
    const to = step(event.button === 3 ? -1 : 1);
    if (to) openDoc(to.item, to.item.pseudo ? undefined : to.mode);
  });
}

/* Says above what shows that an error of the project's files disables it, with what repairs the error. The line is
   there only while something is disabled. */
function renderDisabled(item: Item): void {
  const problem = disabledBy(item);
  let line = $maybe('#doc-disabled');
  if (!problem) {
    line?.remove();
    return;
  }
  if (!line) {
    line = document.createElement('div');
    line.id = 'doc-disabled';
    line.className = 'disabled-by';
    $('#doc').before(line);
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

export function renderEditor(): void {
  const item = state.document;
  const mode = documentMode(item);
  const kindTool = KINDS[item.kind].tool;
  /* What draws it: the view of its tool, where its kind opens in one. A kind that opens as text and whose own tool
     does not read real files is shown by the editor of a file, as the text it is. */
  const view = !kindTool ? undefined : kindTool === 'code' && !KINDS[item.kind].files ? fileTool : viewOf(item.kind);
  /* an item that is kept as the files of a folder and has no tool here opens as what its folder holds */
  const asFolder = !item.pseudo && !kindTool && !item.children && storedAsFiles(item);
  const word = item.entries
    ? 'Contents'
    : isDiff(item)
      ? 'Diff'
      : isMerge(item)
        ? 'Merge'
        : item.pseudo
          ? 'Editor'
          : isBox(item) || asFolder
            ? 'Contents'
            : kindTool
              ? WORD[kindTool]
              : '';
  visited(item, mode);
  draw($('#tabs'), h(Tabs, { tabs: state.tabs, open: item, show, close }));
  draw($('#dm'), h(Modes, { mode, word, list: isBox(item) || !!item.entries || asFolder, choose }));
  $maybe('#tabs .on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const crumbs = crumbsOf(mode === 'canvas' ? levelOf(item) : item);
  draw($('#crumbs'), h(Crumbs, { path: crumbs, show }));
  renderDisabled(mode === 'canvas' ? levelOf(item) : item);
  /* a model with child items shows that level in its own diagram, so it takes part in the level tweens just as a canvas
     does; an item that shows in its tool is zoomed into from the level it is in, out of to a level above it, and
     panned to from what is beside it */
  const area = $('#doc');
  const level = mode === 'canvas' ? levelOf(item) : null;
  const shownLevel = level || (item.children && !item.pseudo && !isBox(item) ? item : null);
  const from = state.canvasLevel ?? inTool;
  const motion =
    from && from !== (shownLevel ?? item) && state.animated
      ? tween(from, shownLevel ?? item, area, !!shownLevel)
      : null;
  state.fitCanvas = null;
  state.canvasLevel = shownLevel;
  inTool = shownLevel ? null : item;
  leaveCanvas(level);
  /* what is drawn next says what the Toolbox offers for it; until it does, nothing can be added */
  offers(offerFor(item, level ? 'Canvas' : word));
  /* each draws the item as a piece of the page of its own: another item, or the same one in another way, starts from
     nothing */
  if (level) renderCanvas(area, level);
  else if (item.entries) contentsTool(area, item);
  else if (isDiff(item)) diffTool(area, item);
  else if (isMerge(item)) mergeTool(area, item);
  else if (item.pseudo) fileTool(area, item);
  else if (isBox(item) || asFolder) contentsTool(area, item);
  else if (view) view(area, item);
  else draw(area, null);
  renderToolbox();
  if (motion) play(motion, area);
  holdLevels();
}

/* marks the selected item in what the document area shows, without drawing the open item again */
export function markSelected(): void {
  markCanvas();
}
