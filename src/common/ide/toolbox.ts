/* The Toolbox tool window: what can be added to what the document area shows, and the ways to work on it. Whatever
   draws the document area says what it offers; an entry is added by a double click, by Enter, or by dragging it onto
   the document area, and what was added is selected by the one that added it. A way to work is chosen by a click, by
   Enter or by Space, and stays chosen until another is: it is not dragged and adds nothing. Where the one that
   offers asks for it, a field searches what can be added by its name. */
import { h } from 'preact';
import { $, $maybe, draw, drop, raise, redraw } from '../dom';
import { follow, still } from '../drag';
import { body } from './docks';
import { iconColour, KINDS, WORD } from './kinds';
import { fromLink, linkOf, shownOnly } from './model';
import { Ghost, Toolbox, type ToolboxEntry, type ToolboxGroup } from './toolbox.tsx';
import type { Item, KindName, Point } from './types';

/* The ways to work on what the document area shows, group by group: which of them is chosen, and what is told when
   another is. The one who is told says what it offers anew, with the way that is chosen from then on. */
export interface Ways {
  readonly groups: readonly ToolboxGroup[];
  readonly chosen: string;
  readonly choose: (way: string) => void;
}
/* What the document area offers: what it adds to, the groups of what can be added, why nothing can be when that is so,
   and how an entry is added, at a point of the page where it was dropped, or where it goes by itself; and the ways to
   work on it, where it has any. */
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
  readonly ways?: Ways;
  /* what a field that searches the entries says it searches, as "Search shapes": without it there is no field */
  readonly search?: string;
}

let offer: Offer | null = null;
/* the entry that is being dragged */
let dragged: string | null = null;
/* what is searched for among what can be added, as it was typed */
let sought = '';
/* what the Toolbox was last drawn for: the name of what is open and how it shows */
let drawnFor = '';

/* says what the document area offers from here on; nothing when it shows nothing to add to. What was searched for is
   kept for as long as what is offered is searched. */
export function offers(what: Offer | null): void {
  offer = what;
  if (!what?.search) sought = '';
}
/* The groups of what can be added that a search leaves: the entries whose name holds what is searched for, in
   whatever case, and the groups that have one. A search for nothing leaves all. */
export function found(groups: readonly ToolboxGroup[], text: string): readonly ToolboxGroup[] {
  const words = text.trim().toLowerCase();
  if (!words) return groups;
  return groups
    .map(group => ({ ...group, entries: group.entries.filter(entry => entry.label.toLowerCase().includes(words)) }))
    .filter(group => group.entries.length);
}

/* why nothing can be added to an item: it is a repository linked from elsewhere, or in one, or the storage shows its
   document and does not change it, and says why */
export const lockedBy = (item: Item): string => {
  const from = linkOf(item);
  return from?.link ? `Read-only, from ${fromLink(from)}` : shownOnly(item);
};
/* What an item offers, as it shows in a way (what) with something entries are dragged onto. Without groups and without
   ways to work it offers nothing, and the Toolbox says so. */
export const offerFor = (
  item: Item,
  what: string,
  onto = '',
  groups: readonly ToolboxGroup[] = [],
  add: Offer['add'] = () => undefined,
  locked = lockedBy(item),
  ways?: Ways,
  search?: string,
): Offer => ({
  icon: item.pseudo ? (item.entries ? 'folder' : 'file') : item.icon || KINDS[item.kind].icon,
  colour: iconColour(item),
  name: item.name,
  what,
  onto,
  groups,
  add,
  locked: [...groups, ...(ways?.groups ?? [])].some(group => group.entries.length) ? locked : '',
  ways,
  search,
});
/* says what the tool of an item offers: it shows as the word of that tool */
export const toolOffers = (
  item: Item,
  onto: string,
  groups: readonly ToolboxGroup[],
  add: Offer['add'],
  locked?: string,
  ways?: Ways,
  search?: string,
): void => {
  const tool = KINDS[item.kind].tool;
  offers(offerFor(item, tool ? WORD[tool] : '', onto, groups, add, locked, ways, search));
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
/* another way to work is chosen: the one that offers the ways is told, and says what it offers from then on */
const choose = (way: string): void => {
  const ways = offer?.ways;
  if (!ways || offer?.locked || way === ways.chosen) return;
  if (ways.groups.some(group => group.entries.some(entry => entry.id === way))) ways.choose(way);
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

/* the groups, by their title, that were folded or opened by hand: the other way than they show by themselves */
const toggled = new Set<string>();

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
        ways: current.ways?.groups ?? [],
        chosen: current.ways?.chosen ?? '',
        groups: current.search ? found(current.groups, sought) : current.groups,
        locked: current.locked ?? '',
        how: `Double-click to add, or drag onto ${current.onto}.`,
        search: current.search ?? '',
        sought: current.search ? sought.trim() : '',
      },
      dragged,
      press,
      add: entry => add(entry),
      choose,
      seek: text => {
        sought = text;
        renderToolbox();
      },
      /* what is searched for shows whatever is folded */
      shut: group => !sought.trim() && (toggled.has(group.title) ? !group.folded : !!group.folded),
      fold: group => {
        if (!toggled.delete(group.title)) toggled.add(group.title);
        renderToolbox();
      },
    }),
  );
  /* What is offered for something else starts at its top, where its first entries are: the list is not left where
     the one before it was scrolled to. For the same thing it stays where the person scrolled it. */
  const subject = current ? current.name + '\n' + current.what : '';
  if (subject !== drawnFor) {
    drawnFor = subject;
    const list = $maybe('#toolbox');
    if (list) list.scrollTop = 0;
  }
}
