/* The Toolbox tool window: what can be added to what the document area shows, and the ways to work on it. Whatever
   draws the document area says what it offers; an entry is added by a double click, by Enter, or by dragging it onto
   the document area, and what was added is selected by the one that added it. A way to work is chosen by a click, by
   Enter or by Space, and stays chosen until another is: it is not dragged and adds nothing. Where the one that
   offers asks for it, a field searches what can be added by its name. */
import { h } from 'preact';
import {
  $,
  $maybe,
  SELECT,
  draw,
  drop,
  follow,
  raise,
  redraw,
  still,
  type Item,
  type KindName,
  type Offer,
  type PageReach,
  type Point,
  type ToolboxEntry,
  type ToolboxGroup,
  type Ways,
} from '../../../../../core/client/portal/tool/kit';
import { Ghost, Toolbox } from './window.tsx';
import { nonEmpty, present } from '../../../../../core/platform/present';

/* what the Toolbox reaches of the page: handed to the part when the page starts it (PageReach) */
let reach: PageReach | undefined;
export const reachOf = (given: PageReach): void => void (reach = given);
const page = (): PageReach => {
  if (!reach) {
    throw new Error('the Toolbox is asked before the page started it');
  }
  return reach;
};

let offer: Offer | null = null;
/* the entry that is being dragged */
let dragged: string | null = null;
/* what is searched for among what can be added, as it was typed */
let sought = '';
/* what the Toolbox was last drawn for: the name of what is open and how it shows */
let drawnFor = '';

/* says what the document area offers from here on; nothing when it shows nothing to add to. What was searched for is
   kept for as long as the same thing is offered, also through an offer of it without a search on the way (as the
   document area makes while it draws it again, when another way to work was chosen). */
export function offers(what: Offer | null): void {
  if (what?.name !== offer?.name) {
    sought = '';
  }
  offer = what;
}
/* The groups of what can be added that a search leaves: the entries whose name, or the hint that says where it is
   (as "Fires Areas / Fire Support Area" of a "Circular"), holds what is searched for, in whatever case, and the groups
   that have one. A search for nothing leaves all. */
export function found(groups: readonly ToolboxGroup[], text: string): readonly ToolboxGroup[] {
  const words = text.trim().toLowerCase();
  if (!words) {
    return groups;
  }
  return groups
    .map(group => ({
      ...group,
      entries: group.entries.filter(entry => `${entry.label}\n${entry.hint ?? ''}`.toLowerCase().includes(words)),
    }))
    .filter(group => group.entries.length);
}

/* why nothing can be added to an item: it is a repository linked from elsewhere, or in one, or the storage shows its
   document and does not change it, and says why */
export const lockedBy = (item: Item): string => page().model.lockedBy(item);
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
  over?: Offer['over'],
): Offer => ({
  icon: item.pseudo
    ? item.entries
      ? 'folder'
      : 'file'
    : (nonEmpty(item.icon) ?? present(page().kinds.of[item.kind], 'page().kinds.of[item.kind]').icon),
  color: page().kinds.color(item),
  name: item.name,
  what,
  onto,
  groups,
  add,
  locked: [...groups, ...(ways?.groups ?? [])].some(group => group.entries.length) ? locked : '',
  ways,
  search,
  over,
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
  over?: Offer['over'],
): void => {
  const tool = present(page().kinds.of[item.kind], 'page().kinds.of[item.kind]').tool;
  offers(offerFor(item, tool ? page().kinds.word(tool) : '', onto, groups, add, locked, ways, search, over));
};
/* the kinds of item a level takes, as entries */
export const kindEntries = (kinds: readonly KindName[]): ToolboxEntry[] =>
  kinds.map(kind => ({
    id: 'kind:' + kind,
    label: present(page().kinds.of[kind], 'page().kinds.of[kind]').label,
    icon: present(page().kinds.of[kind], 'page().kinds.of[kind]').icon,
    color: present(page().kinds.of[kind], 'page().kinds.of[kind]').color,
  }));
/* the kind an entry of kindEntries stands for */
export const kindOf = (entry: string): KindName => entry.slice(5) as KindName;

const entryOf = (id: string): ToolboxEntry | undefined =>
  offer?.groups.flatMap(group => group.entries).find(entry => entry.id === id);
const add = (entry: string, at?: Point): void => {
  if (!offer || offer.locked || !entryOf(entry)) {
    return;
  }
  void offer.add(entry, at);
  /* what was chosen to be placed is placed now: Select is chosen again */
  if (offer.ways?.chosen === entry) {
    offer.ways.choose(SELECT);
  }
};
/* another way to work is chosen: the one that offers the ways is told, and says what it offers from then on */
const choose = (way: string): void => {
  const ways = offer?.ways;
  if (!ways || offer?.locked || way === ways.chosen) {
    return;
  }
  if (ways.groups.some(group => group.entries.some(entry => entry.id === way)) || entryOf(way)?.draws) {
    ways.choose(way);
  }
};

/* Drags an entry: once the pointer moved, the entry follows it, and the document area shows that it takes it while the
   pointer is over it. Let go there, the entry is added where it was dropped; let go elsewhere, or with Escape, nothing
   is added. */
function press(event: PointerEvent, id: string): void {
  const entry = entryOf(id);
  const from = event.currentTarget as HTMLElement;
  const doc = $('#doc');
  const current = offer;
  if (event.button || !entry || !current || current.locked) {
    return;
  }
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
  /* the ghost is held by the middle of its sign, which is where what is dropped goes: not by its corner */
  let held = { x: 0, y: 0 };
  const show = (event: PointerEvent): void => {
    const what = () => h(Ghost, { entry, taken: over(event), x: event.clientX - held.x, y: event.clientY - held.y });
    if (ghost) {
      redraw(ghost, what());
    } else {
      ghost = raise(what());
      const box = ghost.getBoundingClientRect();
      const sign = ghost.firstElementChild?.getBoundingClientRect();
      if (sign) {
        held = { x: sign.left + sign.width / 2 - box.left, y: sign.top + sign.height / 2 - box.top };
        redraw(ghost, what());
      }
    }
    doc.classList.toggle('tx-over', over(event));
    current.over?.(over(event) ? { entry: id, at: { x: event.clientX, y: event.clientY } } : null);
  };
  const end = (): void => {
    stop();
    removeEventListener('keydown', key, true);
    drop(ghost);
    ghost = null;
    doc.classList.remove('tx-over');
    current.over?.(null);
    if (dragged) {
      dragged = null;
      renderToolbox();
    }
  };
  const move = (dx: number, dy: number, event: PointerEvent): void => {
    /* what is drawn place by place is never dragged */
    if (!ghost && (still(dx, dy, 5) || entry.draws === 'places')) {
      return;
    }
    if (!dragged) {
      dragged = id;
      renderToolbox();
    }
    show(event);
  };
  const up = (event: PointerEvent): void => {
    /* what is open may have been drawn again meanwhile, as when somebody else changed it: it offers the same then */
    const dropped = !!ghost && over(event) && offer?.name === current.name && offer.what === current.what;
    const clicked = !ghost;
    end();
    if (dropped) {
      add(id, { x: event.clientX, y: event.clientY });
    }
    /* a click on an entry that is drawn chooses it, to be placed or drawn on what the tool shows */
    if (clicked && entry.draws) {
      choose(id);
    }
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

/* Draws the Toolbox window: the ways the document that shows offers. */
export function renderToolbox(): void {
  const current = offer;
  draw(
    page().windows.body('toolbox'),
    h(Toolbox, {
      view: current && {
        icon: current.icon,
        color: current.color,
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
      add: entry => {
        add(entry);
      },
      choose,
      seek: text => {
        sought = text;
        renderToolbox();
      },
      /* what is searched for shows whatever is folded */
      shut: group => !sought.trim() && (toggled.has(group.title) ? !group.folded : !!group.folded),
      fold: group => {
        if (!toggled.delete(group.title)) {
          toggled.add(group.title);
        }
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
    if (list) {
      list.scrollTop = 0;
    }
  }
}
