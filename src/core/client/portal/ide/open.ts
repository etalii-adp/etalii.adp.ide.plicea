/* Selecting and opening: which item is selected and which one the document area shows. How it shows there is in
   views.ts. */
import { sharing } from './sharing';
import { show } from './window/docks';
import { shownNow } from './following';
import { asText, fileUnder, isWindowTab } from './model/shown-items';
import { rootItem } from './model';
import { PLACES_OF } from './window/places';
import { pagePortal } from './window/portal';
import { changes, state, toolChanged, update } from './state';
import { openedProject, refused } from './storage';
import type { DocMode, Item, PropSheet } from './types';
import { showTextAt, type TextPlace } from './documents/text-place';
import { present } from '../../../platform/present';

/* the level an item belongs to: itself when it has children, else its parent */
export const levelOf = (item: Item): Item =>
  item.pseudo
    ? levelOf(present(item.parent, 'item.parent'))
    : item.children
      ? item
      : present(item.parent, 'item.parent');
/* Expands every level above an item, so that it shows in the Explorer. */
export function reveal(item: Item): void {
  for (let ancestor = item.parent; ancestor; ancestor = ancestor.parent) {
    update('expanded', set => void set.add(ancestor.id));
  }
}

/* Opens an item in the document area and selects it. mode says how it shows: editor is not as a canvas, which leaves
   an item in the way that was chosen for it where that is no canvas. */
export function openDoc(item: Item, mode?: DocMode): void {
  if (pagePortal().opens?.(item) === false) {
    pick(item);
    return;
  }
  const before = state.document;
  /* one change of the window: the parts that show it are drawn once, with all of it */
  changes(() => {
    state.document = item;
    /* a tool window that shows as a document is no item to select: what is selected stays, so the Agent still asks of
       it */
    if (!isWindowTab(item)) {
      state.selected = item;
      state.inspected = null;
    }
    const chosen = state.documentModes[item.id];
    if (mode && !item.pseudo && (mode !== 'editor' || !chosen || chosen === 'canvas')) {
      update('documentModes', all => void (all[item.id] = mode));
    }
    if (!state.tabs.includes(item)) {
      update('tabs', tabs => void tabs.push(item));
      /* a shared document keeps its tab: closing it would end the collaboration (FR-034) */
      const oldest = state.tabs.findIndex(tab => tab !== item && !sharing().shares(tab));
      if (state.tabs.length > 7 && oldest >= 0) {
        update('tabs', tabs => void tabs.splice(oldest, 1));
      }
    }
    reveal(item);
  });
  toolChanged({ view: true, sheet: true });
  if (item !== before && !item.pseudo) {
    shownNow(item);
  }
}

/* The item a file is of that is no item itself, with the path of the file from it: the nearest folder above the file that
   is one, as the code of a tool is in folders the Explorer does not list. */
async function ownerOf(path: string): Promise<{ owner: Item; name: string }> {
  const parts = path.split('/');
  for (let at = parts.length - 1; at > 0; at--) {
    const owner = await openedProject().solution.revealPath(parts.slice(0, at).join('/'));
    if (owner) {
      return { owner, name: parts.slice(at).join('/') };
    }
  }
  return { owner: rootItem(), name: path };
}
/* Opens the file at a path from the project's root folder as text: the item whose file it is where that opens as
   text, or else the file in the folder of the item it is under, as a settings file is and the file of an item whose
   tool is not the text editor. */
export async function openAsText(path: string, at?: TextPlace): Promise<void> {
  try {
    const item = await openedProject().solution.revealPath(path);
    if (item && !item.children && asText(item)) {
      if (at) {
        showTextAt(item.id, at);
      }
      openDoc(item, 'editor');
      return;
    }
    const { owner, name } = await ownerOf(path);
    const file = fileUnder(owner, name);
    if (at) {
      showTextAt(file.id, at);
    }
    openDoc(file);
  } catch (error) {
    refused(error);
  }
}

/* selects an item without opening it */
export function pick(item: Item): void {
  changes(() => {
    state.selected = item;
    state.inspected = null;
    reveal(item);
  });
}

/* How the sheet the Properties show is read again. A sheet is made when a part is clicked, and what it asked the
   storage for then, such as the items a part can name, may not have been here yet: the Properties are drawn again
   when it is, and show the sheet as it reads then. */
let reads: { of: PropSheet; again: () => PropSheet | null; fresh: boolean } | null = null;
/* the sheet the Properties show: read again, where the part it is of says how and it was not made just now */
export function inspected(): PropSheet | null {
  const sheet = state.inspected;
  if (!reads || sheet !== reads.of) {
    return sheet;
  }
  if (reads.fresh) {
    reads.fresh = false;
    return sheet;
  }
  /* read again as it is now, without changing the state: what draws the Properties changes nothing (FR-017) */
  return reads.again() ?? sheet;
}

/* the sheet of the part of a tool a person picked, as long as the Properties show it: what the Agent's question is
   asked of goes down to that part. A sheet nobody clicked for is no part a person picked. */
let picked: PropSheet | null = null;
export const pickedPart = (): PropSheet | null => (picked && state.inspected === picked ? picked : null);

/* shows a part of the open tool in the Properties, and brings the Properties up when there is room; the Toolbox stays
   where it shows in their place, so what is added from it can be added to. A sheet nobody clicked for, as the one a
   tool shows when it opens, leaves the tool windows as they are: asked is false for it. */
export function inspect(sheet: PropSheet, again?: () => PropSheet | null, asked = true, kept = false): void {
  state.inspected = sheet;
  picked = asked ? sheet : null;
  /* a sheet kept from before (kept) is read again at once: only one made just now is shown as it was made */
  reads = again ? { of: sheet, again, fresh: !kept } : null;
  toolChanged({ view: false, sheet: true });
  if (
    asked &&
    state.active[state.docks.properties] !== 'properties' &&
    state.active[state.docks.properties] !== 'toolbox' &&
    PLACES_OF.right.includes(state.docks.properties) &&
    innerWidth > 900
  ) {
    show('properties');
  }
}

/* shows the selected item in the Properties again, when a sheet is what they show: the part it was of is gone */
export function uninspect(sheet: PropSheet | null): void {
  if (!sheet || state.inspected !== sheet) {
    return;
  }
  state.inspected = null;
  toolChanged({ view: false, sheet: true });
}
