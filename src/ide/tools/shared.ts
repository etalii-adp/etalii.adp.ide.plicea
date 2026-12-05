/* What the tools of the document area share: how a tool draws, the curves of a diagram, how a tool shows what was added
   to it, how a tool changes a document, and the tool that shows a document with what the Properties, the Toolbox and
   the pointer change of it. */
import { h, type VNode } from 'preact';
import { $maybe, draw } from '../../common/dom';
import { still } from '../../common/drag';
import { KINDS } from '../kinds';
import { byId, everyItem, lockedWhy, unwritable } from '../model';
import { inspect, openDoc, uninspect } from '../open';
import { repaint } from '../repaint';
import { state } from '../state';
import { SETTINGS_FILE } from '../../storage/rules';
import { READS } from '../../tools/adp/tools-reads';
import { act, inTurn, project } from '../storage';
import { toolOffers } from '../toolbox';
import type { ToolboxGroup } from '../toolbox.tsx';
import type { Choice, DeepReadonly, DocMode, Falsy, Item, Point, PropField, PropGroup, PropSheet } from '../types';
import { Unread, Waiting } from './shared.tsx';

/* Where a tool keeps which of its ways it shows in: in its document, for the ways it names here, so that the next
   person who opens the document sees it as it was left. of reads it from a document, and set puts it into one. */
export interface KeptView<T> {
  among: readonly DocMode[];
  of: (doc: DeepReadonly<T> | null | undefined) => DocMode;
  set: (doc: T, view: DocMode) => void;
  empty: () => T;
}

/* A tool draws an item into the document area. It draws it under the item's id as its key: another item starts from
   nothing, and the same item drawn again keeps what is still there, with the focus and where it was scrolled to. */
export type Tool = (area: HTMLElement, item: Item) => void;

export const curve = (x1: number, y1: number, x2: number, y2: number): string => {
  const dx = Math.max(30, Math.abs(x2 - x1) / 2);
  return `M${x1} ${y1}C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`;
};
/* the same, drawn from right to left */
export const curveLeft = (x1: number, y1: number, x2: number, y2: number): string => {
  const dx = Math.max(30, Math.abs(x2 - x1) / 2);
  return `M${x1} ${y1}C${x1 - dx} ${y1} ${x2 + dx} ${y2} ${x2} ${y2}`;
};

/* how wide a text is drawn, near enough to give it a box: so much for each character and so much around them, and no
   wider than most */
export const widthOf = (text: string, each = 7.3, around = 28, most = 280): number =>
  Math.min(most, Math.round(text.length * each + around));

/* what a tool shows while the document of its item is on its way */
export const waiting = (area: HTMLElement, item: Item): void => draw(area, h(Waiting, { key: item.id }));
/* draws that the file of an item cannot be read by its tool, in the place of the tool */
export const unreadable = (area: HTMLElement, item: Item): void => draw(area, h(Unread, { key: item.id }));

/* What leads a level higher from the tool of an item: the canvas of the level the item is in, as it is by then. The
   root has nothing higher. */
export const higher = (item: Item): (() => void) | undefined =>
  item.parent
    ? () => {
        const parent = byId(item.id)?.parent;
        if (parent) openDoc(parent, 'canvas');
      }
    : undefined;
/* the element of an item that is marked when the item shows next: what led to the item names it, as a cell that
   holds a row of another table names that row */
const led = new Map<string, string>();
/* opens an item as it is now, with an element of it marked where one is named; one that is gone meanwhile is not
   opened */
export const openNow = (item: Item, element?: string): void => {
  const now = byId(item.id);
  if (!now) return;
  if (element !== undefined) led.set(now.id, element);
  openDoc(now);
};
/* scrolls a tool to something it shows, no further than that takes */
export const reveal = (area: HTMLElement, selector: string): void =>
  $maybe(selector, area)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
/* What a tool does once it added something at a place of its document: it picks it and scrolls to it. The tool may have
   given way to something else by then (shows is what it draws itself in), and the document may have gone on (there says
   whether the place still holds what was added); then nothing is done. */
export function added(
  area: HTMLElement,
  shows: string,
  made: number,
  there: boolean,
  pick: (made: number) => void,
): void {
  if (made < 0 || !$maybe(shows, area) || !there) return;
  pick(made);
  reveal(area, `[data-el="${made}"]`);
}

/* A tool changes the document of an item: change gets a copy of the document as it is now and changes it, and the copy
   is written. holder is the item that holds the document when that is not the item itself, as a model holds what its
   entity types are. The Explorer and the Properties show the item as changed afterwards. The edits have their turn one
   after the other, with what takes a change back among them, so that each starts from what the one before it left:
   where that is a real file, which is read again after it was told to have changed, the edit waits until it was. */
export function edit<T>(item: Item, empty: T, change: (doc: T) => void, holder: Item = item): Promise<unknown> {
  return inTurn(async () => {
    await project.content.settled(holder);
    const doc = structuredClone(project.content.doc<T>(holder) ?? empty) as T;
    change(doc);
    await act(project.content.write(holder, doc, holder === item ? undefined : item));
    repaint('explorer', 'properties');
  });
}

/* A tool changes the documents of several items as one command, which one Undo takes back in all of them (spec 098,
   research R9). made answers each item with its document as it is to be written, worked out when the edits before
   it are done, or nothing where there is nothing to write by then. label is what the history calls the command.
   Answers whether it was written. */
export function editSeveral(
  made: () => readonly { item: Item; doc: unknown }[] | undefined,
  label: string,
): Promise<boolean> {
  return inTurn(async () => {
    await project.content.settled();
    const writes = made();
    if (!writes) return false;
    const written = await act(project.content.writeSeveral(writes, label));
    repaint('explorer', 'properties');
    return !!written;
  });
}

/* The way an item shows in, of the row of views of the document area. The row says it and tells it here, so that a
   tool is handed it without knowing the row. */
let way: (item: Item) => DocMode | undefined = () => undefined;
export function showsBy(of: (item: Item) => DocMode | undefined): void {
  way = of;
}
export const shownAs = (item: Item): DocMode | undefined => way(item);

/* What a tool that shows a document is handed: the document, the way it shows in, of the row of views, the element of
   it that is marked, by what the tool calls it, what a click on an element asks for, the item an element names, what
   opens such an item, whether nothing can be changed, how the document is changed, and what leads a level higher,
   where there is one. */
export interface Shown<T> {
  item: Item;
  doc: DeepReadonly<T> | null;
  shows: DocMode | undefined;
  picked: string;
  pick: (element: string) => void;
  named: (link: string | undefined) => Item | undefined;
  open: (item: Item, element?: string) => void;
  locked: boolean;
  change: Change<T>;
  up: (() => void) | undefined;
}
/* Changes the document of the tool. Afterwards the tool shows it as it is now, and marks an element: the one that is
   named, or that pick answers once the change is made, none for '', and the one that was marked when nothing is
   said. */
export type Change<T> = (by: (doc: T) => void, pick?: string | (() => string)) => Promise<void>;
/* what the sheet of an element is made with: the item, the item a link names, how the document is changed, and
   whether nothing can be */
export interface Sheets<T> {
  item: Item;
  named: Shown<T>['named'];
  change: Change<T>;
  locked: boolean;
}
/* what the Toolbox adds to a tool: the entry, where on the plane of the diagram it was dropped, when it was, and the
   element that is marked */
export interface Adding {
  entry: string;
  at?: Point;
  picked: string;
  item: Item;
}
/* what a document that was looked at is refused for, looked at once: a document is another whenever it changed */
const refused = new WeakMap<object, boolean>();
/* True where the tool of an item cannot read its file. A real file, which has a version, is read by its tool when it
   holds a document and the tool's own folder refuses nothing of it (tools-reads.ts): an empty file is none. In the
   showcase a document nothing was written of yet is an empty one, and only a text that is no document is unread; but
   a document that is an .adp of its own is read by the form a real one is read by, and is looked at there too. */
export function unread(item: Item, doc: unknown): boolean {
  const real = !!project.content.state(item)?.version;
  if (doc === null) return real || !!project.content.text(item)?.trim();
  if (!real && KINDS[item.kind].stored !== SETTINGS_FILE) return false;
  /* a number or a text is JSON too, and no document of any tool */
  if (typeof doc !== 'object') return !!READS[item.kind]?.(doc);
  let fault = refused.get(doc);
  if (fault === undefined) refused.set(doc, (fault = !!READS[item.kind]?.(doc)));
  return fault;
}
/* A tool that shows a document and changes it. An element that is clicked is marked and shows in the Properties, as
   sheet says of it, with the fields that change it; an element that names another item of the project leads to that
   item. offers is what the Toolbox adds to the tool, and add puts an entry into the document and says which element
   that is. The document of an item nothing was written of yet is empty(). */
export function editor<T>(tool: {
  View: (shown: Shown<T>) => VNode;
  sheet: (doc: DeepReadonly<T>, element: string, sheets: Sheets<T>) => PropSheet | null;
  empty: () => T;
  onto?: string;
  offers?: readonly ToolboxGroup[];
  add?: (doc: T, adding: Adding) => string;
}): Tool {
  /* the item that shows, the element of it that was clicked, and the sheet the Properties were given for it */
  let shows = '';
  let picked = '';
  let shown: PropSheet | null = null;
  const named = (link: string | undefined): Item | undefined => (link ? byId(link) : undefined);
  /* shows the marked element in the Properties as it is now; one that is gone is no longer marked */
  const inspectPicked = (area: HTMLElement, item: Item): void => {
    const read = (): PropSheet | null => {
      const now = project.content.doc<T>(item);
      return picked && now ? tool.sheet(now, picked, sheets(area, item)) : null;
    };
    const was = shown;
    shown = read();
    /* the Properties read the sheet again when they are drawn again, for as long as it is this element they show */
    if (shown)
      inspect(shown, () => {
        const again = shows === item.id ? read() : null;
        if (again) shown = again;
        return again;
      });
    else {
      picked = '';
      uninspect(was);
    }
  };
  const change =
    (area: HTMLElement, item: Item): Change<T> =>
    (by, pick) =>
      edit(item, tool.empty(), by).then(() => {
        if (shows !== item.id) return;
        const to = typeof pick === 'function' ? pick() : pick;
        if (to !== undefined) picked = to;
        inspectPicked(area, item);
        paint(area, item);
        if (to) reveal(area, `[data-el="${to}"]`);
      });
  const sheets = (area: HTMLElement, item: Item): Sheets<T> => ({
    item,
    named,
    change: change(area, item),
    locked: !!lockedWhy(item) || !!unwritable(item),
  });
  const paint = (area: HTMLElement, item: Item): void => {
    const doc = project.content.doc<T>(item);
    if (doc === undefined) {
      waiting(area, item);
      return;
    }
    /* a file its tool cannot read is not shown as a document nothing was written of, nor drawn from what it holds */
    if (unread(item, doc)) {
      unreadable(area, item);
      return;
    }
    draw(
      area,
      h(tool.View, {
        key: item.id,
        item,
        doc,
        shows: shownAs(item),
        picked,
        named,
        open: openNow,
        locked: !!lockedWhy(item) || !!unwritable(item),
        change: change(area, item),
        up: higher(item),
        pick: element => {
          picked = element;
          inspectPicked(area, item);
          paint(area, item);
        },
      }),
    );
  };
  return (area, item) => {
    /* the same item drawn again keeps its marked element for as long as the Properties show it */
    if (shows !== item.id || !shown || state.inspected !== shown) {
      picked = '';
      shown = null;
    }
    shows = item.id;
    /* what led here names an element: it is marked once the document is there to show it in */
    const to = led.get(item.id);
    if (to !== undefined && project.content.doc<T>(item) != null) {
      led.delete(item.id);
      picked = to;
      inspectPicked(area, item);
    }
    if (tool.offers && tool.add) {
      const add = tool.add;
      toolOffers(item, tool.onto ?? 'the diagram', tool.offers, (entry, dropped) => {
        const plane = $maybe('.dg', area);
        const at = dropped && plane ? onPlane(plane, dropped) : undefined;
        let made = '';
        return change(area, item)(
          doc => {
            made = add(doc, { entry, at, picked, item });
          },
          () => made,
        );
      });
    }
    paint(area, item);
  };
}

/* How far the diagram an element is in is zoomed: the pointer goes that many times as far across the page as across
   the diagram. */
export const zoomOf = (element: Element | null | undefined): number =>
  Number(element?.closest<HTMLElement>('[data-zoom]')?.dataset.zoom) || 1;
/* where a point of the page is on a diagram, from its top left, as far as the diagram is drawn and not as it is zoomed */
export const onPlane = (plane: Element, at: Point): Point => {
  const [rect, zoom] = [plane.getBoundingClientRect(), zoomOf(plane)];
  return { x: (at.x - rect.left) / zoom, y: (at.y - rect.top) / zoom };
};

/* Lets an element of a diagram be dragged to another place. From a press on, once the pointer moved, the element
   follows it, as far as within allows; where it is let go, done is told how far it went. A press that does not move
   stays a click. */
export function drag(
  event: PointerEvent,
  done: (dx: number, dy: number) => void,
  within: (dx: number, dy: number) => [dx: number, dy: number] = (dx, dy) => [dx, dy],
): void {
  const element = event.currentTarget as HTMLElement;
  if (event.button) return;
  const startX = event.clientX;
  const startY = event.clientY;
  const zoom = zoomOf(element);
  let moved: [number, number] | null = null;
  const move = (event: PointerEvent): void => {
    const dx = (event.clientX - startX) / zoom;
    const dy = (event.clientY - startY) / zoom;
    if (!moved && still(dx * zoom, dy * zoom)) return;
    moved = within(dx, dy);
    element.style.translate = `${moved[0]}px ${moved[1]}px`;
    element.classList.add('dragged');
  };
  const end = (): void => {
    removeEventListener('pointermove', move, true);
    removeEventListener('pointerup', up, true);
    removeEventListener('pointercancel', end, true);
    element.style.translate = '';
    element.classList.remove('dragged');
  };
  const up = (): void => {
    const went = moved;
    end();
    if (!went) return;
    /* the click that follows letting go is not one on the element */
    const swallow = (event: Event): void => {
      event.stopPropagation();
      event.preventDefault();
    };
    addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', swallow, true), 0);
    done(went[0], went[1]);
  };
  addEventListener('pointermove', move, true);
  addEventListener('pointerup', up, true);
  addEventListener('pointercancel', end, true);
}

/* A month as a number that goes up by one every month, and back as "2027-03". */
export const monthOf = (text: string): number => {
  const [year, month] = text.split('-').map(Number);
  return (year || 0) * 12 + (month || 1) - 1;
};
export const monthText = (month: number): string =>
  `${Math.floor(month / 12)}-${String((((month % 12) + 12) % 12) + 1).padStart(2, '0')}`;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/* a month as people write it */
export const monthName = (text: string | number): string => {
  const month = typeof text === 'number' ? text : monthOf(text);
  return `${MONTHS[((month % 12) + 12) % 12]} ${Math.floor(month / 12)}`;
};
/* whether a text is a month as the tools keep one */
export const isMonth = (text: string): boolean => /^\d{4}-(0[1-9]|1[0-2])$/.test(text);

/* The rows of a sheet that a part of a tool is changed with. */
/* a text that can be changed; long for one of several lines */
export const typed = (value: string, set: (value: string) => void, locked: boolean, long = false): PropField => ({
  field: value,
  set,
  lock: locked,
  long,
});
/* one of a list */
export const choice = (
  value: string,
  options: readonly (string | Choice)[],
  set: (value: string) => void,
  locked: boolean,
): PropField => ({
  field: value,
  set,
  lock: locked,
  options: options.map(option => (typeof option === 'string' ? [option, option] : option)),
});
/* the rows that take a part of a tool away, by what it is called; none where nothing can be changed */
export const removes = (what: string, run: () => void, locked: boolean): PropGroup | Falsy =>
  !locked && ['Change', [['', { action: `Remove ${what}`, icon: 'x', run }]]];
/* The rows that say where an element leads, and change it: any item of the project but the one the element is in. */
export function leads<T>(
  link: string | undefined,
  sheets: Sheets<T>,
  set: (doc: T, link: string | undefined) => void,
): PropGroup {
  const items = everyItem().filter(other => other !== sheets.item && !!other.parent);
  return [
    'Link',
    [
      [
        'Leads to',
        choice(
          sheets.named(link)?.id ?? '',
          [['', 'Nothing'], ...items.map((other): Choice => [other.id, other.name])],
          value => void sheets.change(doc => set(doc, value || undefined)),
          sheets.locked,
        ),
      ],
    ],
  ];
}
