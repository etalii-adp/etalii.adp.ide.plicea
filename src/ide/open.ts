/* Selecting and opening: which item is selected, which one the document area shows, and whether it shows as its tool or
   as a canvas. */
import { show } from './docks';
import { asText, fileUnder, isBox, ROOT } from './model';
import { repaint, repaintAll } from './repaint';
import { state } from './state';
import { project, refused } from './storage';
import type { DocMode, Item, PropSheet } from './types';

/* a container opens as a canvas and everything else in its tool, unless the item was switched */
export const documentMode = (item: Item): DocMode =>
  item.pseudo ? 'editor' : state.documentModes[item.id] || (isBox(item) ? 'canvas' : 'editor');
/* the level an item belongs to: itself when it has children, else its parent */
export const levelOf = (item: Item): Item =>
  item.pseudo ? levelOf(item.parent!) : item.children ? item : item.parent!;
export function reveal(item: Item): void {
  for (let ancestor = item.parent; ancestor; ancestor = ancestor.parent) state.expanded.add(ancestor.id);
}

/* opens an item in the document area and selects it; mode says tool or canvas */
export function openDoc(item: Item, mode?: DocMode): void {
  state.document = state.selected = item;
  state.inspected = null;
  if (mode && !item.pseudo) state.documentModes[item.id] = mode;
  if (!state.tabs.includes(item)) {
    state.tabs.push(item);
    if (state.tabs.length > 7)
      state.tabs.splice(
        state.tabs.findIndex(tab => tab !== item),
        1,
      );
  }
  reveal(item);
  repaintAll();
}

/* Opens the file at a path from the project's root folder as text: the item whose file it is where that opens as
   text, or else the file in the folder of the item it is under, as a settings file is and the file of an item whose
   tool is not the text editor. */
export async function openAsText(path: string): Promise<void> {
  try {
    const item = await project.solution.revealPath(path);
    if (item && !item.children && asText(item)) return openDoc(item, 'editor');
    const cut = path.lastIndexOf('/');
    const owner = cut < 0 ? ROOT : await project.solution.revealPath(path.slice(0, cut));
    if (owner) openDoc(fileUnder(owner, path.slice(cut + 1)));
  } catch (error) {
    refused(error);
  }
}

/* selects an item without opening it */
export function pick(item: Item): void {
  state.selected = item;
  state.inspected = null;
  reveal(item);
  repaint('explorer', 'properties', 'status', 'marks');
}

/* How the sheet the Properties show is read again. A sheet is made when a part is clicked, and what it asked the
   storage for then, such as the items a part can name, may not have been here yet: the Properties are drawn again
   when it is, and show the sheet as it reads then. */
let reads: { of: PropSheet; again: () => PropSheet | null; fresh: boolean } | null = null;
/* the sheet the Properties show: read again, where the part it is of says how and it was not made just now */
export function inspected(): PropSheet | null {
  if (reads && state.inspected === reads.of) {
    const now = reads.fresh ? null : reads.again();
    reads.fresh = false;
    if (now) state.inspected = reads.of = now;
  }
  return state.inspected;
}

/* shows a part of the open tool in the Properties, and brings the Properties up when there is room; the Toolbox stays
   where it shows in their place, so what is added from it can be added to */
export function inspect(sheet: PropSheet, again?: () => PropSheet | null): void {
  state.inspected = sheet;
  reads = again ? { of: sheet, again, fresh: true } : null;
  repaint('properties');
  if (
    state.active.right !== 'properties' &&
    state.active.right !== 'toolbox' &&
    state.docks.properties === 'right' &&
    innerWidth > 900
  )
    show('properties');
}

/* shows the selected item in the Properties again, when a sheet is what they show: the part it was of is gone */
export function uninspect(sheet: PropSheet | null): void {
  if (!sheet || state.inspected !== sheet) return;
  state.inspected = null;
  repaint('properties');
}

/* switches the open document between its tool and the canvas */
export function flip(): void {
  const item = state.document;
  if (item.pseudo) return;
  state.documentModes[item.id] = documentMode(item) === 'canvas' ? 'editor' : 'canvas';
  state.inspected = null;
  repaint('editor', 'properties');
}
