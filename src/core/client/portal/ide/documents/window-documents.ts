/* A tool window that shows as a document of the document area, as a JetBrains IDE can show a tool window in an editor
   tab: the menu of its button and of its header offers "Document Panel" where the tool that draws it says what stands
   in the place of the ways a document shows (PartDrawn.document). It then has a tab of its own, in the group that is
   active, and is drawn where a document is, without its header; it keeps its place among the docks, and a place of
   that menu takes it back there. */
import { draw } from '../../dom';
import type { WindowDocument } from '../../../contract/page-parts';
import { effect, untracked } from '@preact/signals-core';
import { documentsAre, drawStripes, layout, PANELS, panelElements, panelIds } from '../window/docks';
import { pageParts } from '../window/given-parts';
import { isWindowTab, retireTab, reviveTab, tabItem, WINDOW_TAB } from '../model/shown-items';
import { rootItem } from '../model';
import { openDoc } from '../open';
import { comesForward } from '../window/places';
import { pagePortal } from '../window/portal';
import { changes, settle, state, update } from '../state';
import type { Item, PanelId } from '../types';

/* the tab of each tool window, made once; and the tool window of each tab */
const tabs = new Map<PanelId, Item>();
const windows = new WeakMap<Item, PanelId>();
const tabOf = (id: PanelId): Item => {
  let tab = tabs.get(id);
  if (!tab) {
    tab = tabItem('window/' + id, PANELS[id][0], WINDOW_TAB, PANELS[id][1]);
    tabs.set(id, tab);
    windows.set(tab, id);
  }
  return tab;
};
/* the tool window a tab of the document area stands for, if it stands for one */
export const windowOf = (item: Item): PanelId | undefined => (isWindowTab(item) ? windows.get(item) : undefined);

/* what the tool that draws a tool window says stands in the place of the ways a document shows, where it can show as
   one */
const documentOf = (id: PanelId): (() => WindowDocument) | undefined =>
  pageParts()
    .flatMap(one => one.drawn ?? [])
    .find(drawn => drawn.window === id)?.document;
const offered = (id: PanelId): boolean => !pagePortal().guest && !!documentOf(id) && panelIds().includes(id);
/* what a tool window that shows as a document has where a document has its ways, and beside the breadcrumbs */
export const buttonsOf = (id: PanelId): WindowDocument => documentOf(id)?.() ?? { ways: [] };

/* opens its tab, in the group that is active */
function open(id: PanelId): void {
  const tab = tabOf(id);
  reviveTab(tab);
  openDoc(tab);
}
/* closes its tab in the group that is active, which shows the tab before it then; it still shows as a document, and
   its button opens it again */
function close(id: PanelId): void {
  const tab = tabOf(id);
  const at = state.tabs.indexOf(tab);
  if (at < 0) {
    return;
  }
  changes(() => {
    update('tabs', all => void all.splice(at, 1));
    if (state.document === tab) {
      openDoc(state.tabs[Math.max(0, at - 1)] ?? rootItem());
    }
  });
}
/* shows a tool window as a document: its place among the docks shows another of its own, or nothing */
function enter(id: PanelId): void {
  const place = state.docks[id];
  changes(() => {
    update('windowDocuments', all => void (all.includes(id) || all.push(id)));
    if (state.active[place] === id) {
      update(
        'active',
        all =>
          void (all[place] =
            panelIds().find(other => other !== id && comesForward(other) && state.docks[other] === place) ?? null),
      );
    }
  });
  layout();
  open(id);
}
/* takes a tool window back to its place among the docks: its tab goes from every group, as the tab of an item that was
   removed does */
function leave(id: PanelId): void {
  if (!state.windowDocuments.includes(id)) {
    return;
  }
  const tab = tabOf(id);
  const at = state.tabs.indexOf(tab);
  changes(() => {
    if (state.document === tab) {
      openDoc(state.tabs.filter(other => other !== tab)[Math.max(0, at - 1)] ?? rootItem());
    }
    update('windowDocuments', all => void all.splice(all.indexOf(id), 1));
  });
  retireTab(tab);
  settle();
  panelElements[id].remove();
  layout();
}
/* the tool window is the document that shows */
const shows = (id: PanelId): boolean => state.document === tabs.get(id);

/* Hands the docks what a tool window needs to show as a document, and gives each one that showed as one when the window
   was left its tab again, after the tabs of the group that is active. */
export function mountWindowDocuments(): void {
  documentsAre({ offered, enter, open, close, leave, shows });
  for (const id of state.windowDocuments) {
    if (!panelIds().includes(id)) {
      continue;
    }
    const tab = tabOf(id);
    if (!state.tabs.includes(tab)) {
      update('tabs', all => void all.push(tab));
    }
  }
  layout();
  /* the button of one that shows as a document is on while it is the document that shows */
  effect(() => {
    void state.document;
    if (state.windowDocuments.length) {
      untracked(drawStripes);
    }
  });
}

/* Puts a tool window in the document area of a group, without its header, where it shows as the document: it is the
   same element as among the docks, so what it shows and what was typed in it stay. */
export function drawWindow(area: HTMLElement, id: PanelId): void {
  const element = panelElements[id];
  element.classList.add('as-document');
  element.hidden = false;
  if (element.parentElement === area) {
    return;
  }
  draw(area, null);
  area.replaceChildren(element);
}
/* takes the tool windows that show as a document out of the document area of a group, before another document is
   drawn there */
export function takeWindowsFrom(area: HTMLElement, but?: PanelId): void {
  for (const id of state.windowDocuments) {
    if (id !== but && panelElements[id].parentElement === area) {
      panelElements[id].remove();
    }
  }
}
