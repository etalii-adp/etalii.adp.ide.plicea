/* The Toolbox tool window: what can be added to what the document area shows. Whatever draws the document area says
   what it offers; an entry is added by a double click, by Enter, or by dragging it onto the document area, and what was
   added is selected by the one that added it. */
import { h } from 'preact';
import { $, draw, drop, raise, redraw } from '../common/dom';
import { follow, still } from '../common/drag';
import { body } from './docks';
import { KINDS, WORD } from './kinds';
import { fromLink, linkOf, shownOnly } from './model';
import { Ghost, Toolbox, type ToolboxEntry, type ToolboxGroup } from './toolbox.tsx';
import type { Item, KindName, Point } from './types';

/* What the document area offers: what it adds to, the groups of what can be added, why nothing can be when that is so,
   and how an entry is added, at a point of the page where it was dropped, or where it goes by itself. */
export interface Offer {
  readonly icon: string;
  readonly colour: string;
  readonly name: string;
  readonly what: string;
  readonly groups: readonly ToolboxGroup[];
  readonly locked?: string;
  /* onto what an entry is dragged, as the Toolbox says it: the canvas, the diagram, the page */
  readonly onto: string;
  readonly add: (entry: string, at?: Point) => void | Promise<void>;
}

let offer: Offer | null = null;
/* the entry that is being dragged */
let dragged: string | null = null;

/* says what the document area offers from here on; nothing when it shows nothing to add to */
export function offers(what: Offer | null): void {
  offer = what;
}

/* why nothing can be added to an item: it is a repository linked from elsewhere, or in one, or the storage shows its
   document and does not change it, and says why */
export const lockedBy = (item: Item): string => {
  const from = linkOf(item);
  return from?.link ? `Read-only, from ${fromLink(from)}` : shownOnly(item);
};
/* What an item offers, as it shows in a way (what) with something entries are dragged onto. Without groups it offers
   nothing, and the Toolbox says so. */
export const offerFor = (
  item: Item,
  what: string,
  onto = '',
  groups: readonly ToolboxGroup[] = [],
  add: Offer['add'] = () => undefined,
  locked = lockedBy(item),
): Offer => ({
  icon: item.pseudo ? (item.entries ? 'folder' : 'file') : item.icon || KINDS[item.kind].icon,
  colour: item.pseudo ? 'muted' : KINDS[item.kind].colour,
  name: item.name,
  what,
  onto,
  groups,
  add,
  locked: groups.some(group => group.entries.length) ? locked : '',
});
/* says what the tool of an item offers: it shows as the word of that tool */
export const toolOffers = (
  item: Item,
  onto: string,
  groups: readonly ToolboxGroup[],
  add: Offer['add'],
  locked?: string,
): void => {
  const tool = KINDS[item.kind].tool;
  offers(offerFor(item, tool ? WORD[tool] : '', onto, groups, add, locked));
};
/* the kinds of item a level takes, as entries */
export const kindEntries = (kinds: readonly KindName[]): ToolboxEntry[] =>
  kinds.map(kind => ({
    id: 'kind:' + kind,
    label: KINDS[kind].label,
    icon: KINDS[kind].icon,
    colour: KINDS[kind].colour,
  }));
/* the kind an entry of kindEntries stands for */
export const kindOf = (entry: string): KindName => entry.slice(5);

const entryOf = (id: string): ToolboxEntry | undefined =>
  offer?.groups.flatMap(group => group.entries).find(entry => entry.id === id);
const add = (entry: string, at?: Point): void => {
  if (offer && !offer.locked && entryOf(entry)) void offer.add(entry, at);
};

/* Drags an entry: once the pointer moved, the entry follows it, and the document area shows that it takes it while the
   pointer is over it. Let go there, the entry is added where it was dropped; let go elsewhere, or with Escape, nothing
   is added. */
function press(event: PointerEvent, id: string): void {
  const entry = entryOf(id);
  const from = event.currentTarget as HTMLElement;
  const doc = $('#doc');
  const current = offer;
  if (event.button || !entry || !current || current.locked) return;
  let ghost: HTMLElement | null = null;
  const over = (event: PointerEvent): boolean => {
    const rect = doc.getBoundingClientRect();
    return (
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom
    );
  };
  const show = (event: PointerEvent): void => {
    const what = h(Ghost, { entry, taken: over(event), x: event.clientX, y: event.clientY });
    if (ghost) redraw(ghost, what);
    else ghost = raise(what);
    doc.classList.toggle('tx-over', over(event));
  };
  const end = (): void => {
    stop();
    removeEventListener('keydown', key, true);
    drop(ghost);
    ghost = null;
    doc.classList.remove('tx-over');
    if (dragged) {
      dragged = null;
      renderToolbox();
    }
  };
  const move = (dx: number, dy: number, event: PointerEvent): void => {
    if (!ghost && still(dx, dy, 5)) return;
    if (!dragged) {
      dragged = id;
      renderToolbox();
    }
    show(event);
  };
  const up = (event: PointerEvent): void => {
    const dropped = !!ghost && over(event) && offer === current;
    end();
    if (dropped) add(id, { x: event.clientX, y: event.clientY });
  };
  const key = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      end();
    }
  };
  const stop = follow(event, from, { move, up, cancel: end });
  addEventListener('keydown', key, true);
}

export function renderToolbox(): void {
  const current = offer;
  draw(
    body('toolbox'),
    h(Toolbox, {
      view: current && {
        icon: current.icon,
        colour: current.colour,
        name: current.name,
        what: current.what,
        groups: current.groups,
        locked: current.locked ?? '',
        how: `Double-click to add, or drag onto ${current.onto}.`,
      },
      dragged,
      press,
      add: entry => add(entry),
    }),
  );
}
