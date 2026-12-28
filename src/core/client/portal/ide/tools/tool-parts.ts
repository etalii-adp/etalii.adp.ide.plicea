/* What the tools of the document area share: how a tool draws, the curves of a diagram, how a tool shows what was added
   to it, how a tool changes a document, and the tool that shows a document with what the Properties, the Toolbox and
   the pointer change of it. */
import type { DeepReadonly, DocMode, Item } from '../types';
import { draw } from '../../dom';
import { h } from 'preact';
import { Unread, Waiting } from '../../tool/kit/surface/small-parts.tsx';
import { byId } from '../model';
import { openDoc } from '../open';
import { act, inTurn, openedProject } from '../storage';
import { sharedForm, sharing } from '../sharing';
import { toolChanged } from '../state';
import { mergedDocument, mergedText } from '../../../../storage';
import { KINDS } from '../kinds';
import { SETTINGS_FILE } from '../../../../storage/rules/names-and-paths';
import { pagePortal } from '../window/portal';
import { nth, present } from '../../../../platform/present';

/* the parts that hold nothing of the window are in src/core/client/portal/tool/parts.ts, and the page has them from here too */
export {
  added,
  choice,
  curve,
  curveLeft,
  drag,
  onPlane,
  removes,
  reveal,
  typed,
  widthOf,
  zoomOf,
  type Adding,
  type Change,
  type KeptView,
  type Sheets,
  type Shown,
  type Tool,
} from '../../tool/parts';

/* what the page itself draws an item with in the document area (its contents, its text, a difference, a merge),
   which is no tool and is given no host */
export type PageTool = (area: HTMLElement, item: Item) => void;

/* what a tool shows while the document of its item is on its way */
export const waiting = (area: HTMLElement, item: Item): void => {
  draw(area, h(Waiting, { key: item.id }));
};
/* draws that the file of an item cannot be read by its tool, in the place of the tool */
export const unreadable = (area: HTMLElement, item: Item): void => {
  draw(area, h(Unread, { key: item.id }));
};

/* What leads a level higher from the tool of an item: the canvas of the level the item is in, as it is by then. The
   root has nothing higher. */
export const higher = (item: Item): (() => void) | undefined =>
  item.parent
    ? () => {
        const parent = byId(item.id)?.parent;
        if (parent) {
          openDoc(parent, 'canvas');
        }
      }
    : undefined;
/* the element of an item that is marked when the item shows next: what led to the item names it, as a cell that
   holds a row of another table names that row */
const led = new Map<string, string>();
/* where in the document of an item a link leads */
export const ledTo = (key: string): string | undefined => led.get(key);
/* the link was followed */
export const ledThere = (key: string): boolean => led.delete(key);
/* opens an item as it is now, with an element of it marked where one is named; one that is gone meanwhile is not
   opened */
export const openNow = (item: Item, element?: string): void => {
  const now = byId(item.id);
  if (!now) {
    return;
  }
  if (element !== undefined) {
    led.set(now.id, element);
  }
  openDoc(now);
};

/* A tool changes the document of an item: change gets a copy of the document as it is now and changes it, and the copy
   is written. holder is the item that holds the document when that is not the item itself, as a model holds what its
   entity types are. The Explorer and the Properties show the item as changed afterwards. The edits have their turn one
   after the other, with what takes a change back among them, so that each starts from what the one before it left:
   where that is a real file, which is read again after it was told to have changed, the edit waits until it was.
   earlier answers, of the document as it is by then, the one the change is to be made of instead, where the change was
   meant for that one: what changed since is kept beside it. */
export function edit<T>(
  item: Item,
  empty: T,
  change: (doc: T) => void,
  holder: Item = item,
  earlier: (now: DeepReadonly<T>) => DeepReadonly<T> | undefined = () => undefined,
): Promise<unknown> {
  return inTurn(async () => {
    await openedProject().content.settled(holder);
    const now = openedProject().content.doc<T>(holder);
    const form = sharedForm(holder.kind);
    const was = now && form ? earlier(now) : undefined;
    const from = was ?? now ?? empty;
    const doc = structuredClone(from) as T;
    change(doc);
    /* a document shared with others is changed by its collaboration, as a step of the host's (spec 102) */
    if (holder === item && (await sharing().changed(item, doc, 'Change', from))) {
      toolChanged({ view: false, sheet: true });
      return;
    }
    const written = was && form ? mergedDocument(form, was, now, doc) : doc;
    await act(openedProject().content.write(holder, written, holder === item ? undefined : item));
    toolChanged({ view: false, sheet: true });
  });
}

/* A tool changes the documents of several items as one command, which one Undo takes back in all of them (spec 098,
   research R9). made answers each item with its document as it is to be written, worked out when the edits before
   it are done, or nothing where there is nothing to write by then. label is what the history calls the command.
   Answers whether it was written. */
export function editSeveral(
  made: () => ReadonlyArray<{ item: Item; doc: unknown; from?: unknown }> | undefined,
  label: string,
): Promise<boolean> {
  return inTurn(async () => {
    await openedProject().content.settled();
    const asked = made();
    if (!asked) {
      return false;
    }
    /* one document that is shared with others is changed by its collaboration, as a step of the host's (spec 102) */
    if (
      asked.length === 1 &&
      (await sharing().changed(nth(asked, 0).item, nth(asked, 0).doc, label, nth(asked, 0).from))
    ) {
      toolChanged({ view: false, sheet: true });
      return true;
    }
    /* a text made from what the document no longer is: what changed it since is kept beside it (spec 107) */
    const writes = asked.map(({ item, doc, from }) => {
      const now = openedProject().content.doc(item);
      return typeof doc === 'string' && typeof from === 'string' && typeof now === 'string' && now !== from
        ? { item, doc: mergedText(from, now, doc) }
        : { item, doc };
    });
    const written = await act(openedProject().content.writeSeveral(writes, label));
    toolChanged({ view: false, sheet: true });
    return !!written;
  });
}

/* The way an item shows in, of the row of views of the document area. The row says it and tells it here, so that a
   tool is handed it without knowing the row. */
let way: (item: Item) => DocMode | undefined = () => undefined;
/* The pictures the documents show that are files of the project (spec 107), as blob: addresses, by the item and the
   address in its document: each is read once while the page is open, and none where it is refused. */
const pictures = new WeakMap<object, Map<string, Promise<string | undefined>>>();
/* The picture at an address of an item's document, as a link the page can show, read once for each project. */
export function picture(item: Item, address: string): Promise<string | undefined> {
  let ofProject = pictures.get(openedProject().content);
  if (!ofProject) {
    ofProject = new Map();
    pictures.set(openedProject().content, ofProject);
  }
  const key = `${item.id}\n${address}`;
  let read = ofProject.get(key);
  if (!read) {
    ofProject.set(
      key,
      (read = openedProject()
        .content.picture(item, address)
        .then(
          ({ bytes, type }) => URL.createObjectURL(new Blob([bytes as BlobPart], { type })),
          () => undefined,
        )),
    );
  }
  return read;
}

/* Sets how an item is shown, which the tools and the IDE read through shownAs. */
export function showsBy(of: (item: Item) => DocMode | undefined): void {
  way = of;
}
export const shownAs = (item: Item): DocMode | undefined => way(item);

/* what a document that was looked at is refused for, looked at once: a document is another whenever it changed */
const refused = new WeakMap<object, boolean>();
/* True where the tool of an item cannot read its file. A real file, which has a version, is read by its tool when it
   holds a document and the tool's own folder refuses nothing of it (client/reads.ts): an empty file is none. In the
   online version a document nothing was written of yet is an empty one, and only a text that is no document is unread; but
   a document that is an .adp of its own is read by the form a real one is read by, and is looked at there too. */
export function unread(item: Item, doc: unknown): boolean {
  const real = !!openedProject().content.state(item)?.version;
  if (doc === null) {
    return real || !!openedProject().content.text(item)?.trim();
  }
  if (!real && !String(present(KINDS[item.kind], 'KINDS[item.kind]').stored).endsWith(SETTINGS_FILE)) {
    return false;
  }
  /* a number or a text is JSON too, and no document of any tool */
  if (typeof doc !== 'object') {
    return !!pagePortal().reads[item.kind]?.(doc);
  }
  let fault = refused.get(doc);
  if (fault === undefined) {
    refused.set(doc, (fault = !!pagePortal().reads[item.kind]?.(doc)));
  }
  return fault;
}
