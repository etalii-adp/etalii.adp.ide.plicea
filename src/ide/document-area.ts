/* The document area: tabs, breadcrumbs, and the open item in its tool or as a canvas. */
import { h } from 'preact';
import { $, $maybe, draw } from '../common/dom';
import { leaveCanvas, markCanvas, play, renderCanvas, tween } from './canvas';
import { Crumbs, Modes, Tabs } from './document-area.tsx';
import { KINDS, WORD } from './kinds';
import { byId, crumbsOf, isBox, ROOT } from './model';
import { documentMode, levelOf, openDoc } from './open';
import { repaint } from './repaint';
import { state } from './state';
import { causalLoopsTool } from './tools/causal-loops';
import { checkTool } from './tools/check';
import { codeTool } from './tools/code';
import { contentsTool } from './tools/contents';
import { dashboardTool } from './tools/dashboard';
import { dependenciesTool } from './tools/dependencies';
import { documentTool } from './tools/document';
import { entityTool } from './tools/entity';
import { flowTool } from './tools/flow';
import { formTool } from './tools/form';
import { hypeCycleTool } from './tools/hype-cycle';
import { hypeGraphTool } from './tools/hype-graph';
import { knowledgeTool } from './tools/knowledge';
import { mindMapTool } from './tools/mind-map';
import { ontologyTool } from './tools/ontology';
import { pageTool } from './tools/page';
import { requirementsTool } from './tools/requirements';
import { schemaTool } from './tools/schema';
import { tableTool } from './tools/table';
import { timelineTool } from './tools/timeline';
import { wardleyTool } from './tools/wardley';
import { offerFor, offers, renderToolbox } from './toolbox';
import type { Tool } from './tools/shared';
import { step, visited } from './trail';
import type { DocMode, Item, ToolName } from './types';

const tools: Record<ToolName, Tool> = {
  flow: flowTool,
  onto: ontologyTool,
  entity: entityTool,
  schema: schemaTool,
  page: pageTool,
  dash: dashboardTool,
  form: formTool,
  check: checkTool,
  doc: documentTool,
  code: codeTool,
  mind: mindMapTool,
  timeline: timelineTool,
  deps: dependenciesTool,
  knowledge: knowledgeTool,
  hype: hypeCycleTool,
  hypegraph: hypeGraphTool,
  table: tableTool,
  wardley: wardleyTool,
  loops: causalLoopsTool,
  reqs: requirementsTool,
};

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

/* the item the document area shows in its tool, when it shows no level: going higher from it zooms out of its card */
let inTool: Item | null = null;

export function renderEditor(): void {
  const item = state.document;
  const mode = documentMode(item);
  const kindTool = KINDS[item.kind].tool;
  const word = item.entries
    ? 'Contents'
    : item.pseudo
      ? 'Editor'
      : isBox(item)
        ? 'Contents'
        : kindTool
          ? WORD[kindTool]
          : '';
  visited(item, mode);
  draw($('#tabs'), h(Tabs, { tabs: state.tabs, open: item, show, close }));
  draw($('#dm'), h(Modes, { mode, word, list: isBox(item) || !!item.entries, choose }));
  $maybe('#tabs .on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const crumbs = crumbsOf(mode === 'canvas' ? levelOf(item) : item);
  draw($('#crumbs'), h(Crumbs, { path: crumbs, show }));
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
  else if (item.pseudo) codeTool(area, item);
  else if (isBox(item)) contentsTool(area, item);
  else if (kindTool) tools[kindTool](area, item);
  else draw(area, null);
  renderToolbox();
  if (motion) play(motion, area);
}

/* marks the selected item in what the document area shows, without drawing the open item again */
export function markSelected(): void {
  markCanvas();
}
