/* The document area split into groups of tabs, as a JetBrains IDE splits its editor (Peter, 2026-12-19: "I want to be
   able to show documents next to each other"). Every group has its own tabs, its own row of views and breadcrumbs and
   its own document, and one of them is the active one: its tabs and the item it shows are the window's tabs and
   document (state.ts), so the Explorer, the Toolbox, the Properties, the Agent and every command work on the active
   group as they work on the one document area there was, and nothing else had to learn of the groups. A group that is
   not active keeps what it showed as it was drawn, and becomes the active one when it is pressed, scrolled or given
   the focus, before what was pressed in it hears of the press.

   The page's ids of the document area (#tabs, #dm, #crumbs, #crumb-more, #crumb-side, #doc, #doc-over) are on the
   active group's elements, and go with the active group, so what draws into them draws into the group that is
   active. The layout itself is split-layout.ts. */
import { $, draw } from '../dom';
import { follow, still } from '../drag';
import { KEYS } from '../keys';
import type { MenuEntry } from '../popups';
import { byId, isWindowTab } from './model';
import { openDoc } from './open';
import { pagePortal } from './portal';
import {
  activeGroupId,
  besideOf,
  clampRatio,
  groupOf,
  groupsOf,
  isGroup,
  type Group,
  type Layout,
  merged,
  newGroupId,
  parentOf,
  replaced,
  rightOf,
  setActiveGroupId,
  type Side,
  siblingsOf,
  splitAt,
  splitOf,
  without,
} from './split-layout';
import { changes, state, toolChanged } from './state';
import type { Item } from './types';
import { present } from '../../../platform/present';

/* the elements of a group: all of them, in the order of the shell's first group, what holds its tabs and its document */
interface Elements {
  root: HTMLElement;
  all: HTMLElement[];
  holder: HTMLElement;
  doc: HTMLElement;
}
const elements = new Map<string, Elements>();
/* The shell's first group as it is before anything is drawn in it, which every other group is a copy of, and the ids
   of the document area its elements carry (#dm, #crumbs, #crumb-more, #crumb-side, #doc, #doc-over), by where they
   are among its elements: the active group's elements carry them. The row of tabs carries #tabs on the TabStrip the
   active group draws. */
let template: HTMLElement | null = null;
let named: Array<readonly [number, string]> = [];
const elementsIn = (root: HTMLElement): Elements => ({
  root,
  all: [...root.querySelectorAll<HTMLElement>('*')],
  holder: $('.open-documents', root),
  doc: $('.doc', root),
});

/* the elements of a group, a copy of the shell's first one */
function elementsOf(id: string): Elements {
  const found = elements.get(id);
  if (found) {
    return found;
  }
  const root = present(template, 'template').cloneNode(true) as HTMLElement;
  const now = elementsIn(root);
  hearPresses(id, root);
  elements.set(id, now);
  return now;
}

/* puts the page's ids on the elements of a group, and takes them from every other one */
function idsOn(id: string): void {
  for (const [group, own] of elements) {
    own.root.classList.toggle('active', group === id);
    if (group !== id) {
      for (const [at] of named) {
        own.all[at]?.removeAttribute('id');
      }
    }
  }
  const own = elements.get(id);
  if (own) {
    for (const [at, name] of named) {
      if (own.all[at]) {
        own.all[at].id = name;
      }
    }
  }
}
/* Runs what draws a group that is not the active one with the page's ids on that group, so what draws into them draws
   into it, and puts them back on the active group after. */
export function withIds(id: string, run: () => void): void {
  if (id === activeGroupId()) {
    run();
    return;
  }
  idsOn(id);
  try {
    run();
  } finally {
    idsOn(activeGroupId());
  }
}
/* the element that holds the tabs of a group */
export const holderOf = (id: string): HTMLElement | undefined => elements.get(id)?.holder;

/* The layout with what the active group holds now, which the window's state has: the tree has what it held when it was
   last left. */
export function held(): Layout {
  const group = groupOf(state.editors, activeGroupId());
  return group
    ? replaced(state.editors, group, { ...group, tabs: state.tabs, document: state.document })
    : state.editors;
}
/* the groups as they show, from the left and the top, with what each holds now */
export const groups = (): Group[] => groupsOf(held());
/* whether the document area is split */
export const isSplit = (): boolean => !isGroup(state.editors);

/* that the next drawing of the document area comes from another group, so nothing tweens between the two */
let switched = false;
/* Whether the document area was switched to another layout since it was last asked, and forgets it. */
export function takeSwitched(): boolean {
  const was = switched;
  switched = false;
  return was;
}

/* Puts the groups of a layout on the page, each where the layout says, with a splitter between the parts of a split;
   a group keeps what it drew wherever it goes. */
function arrange(layout: Layout): void {
  const host = $('#editors');
  const built = build(layout);
  if (host.firstElementChild !== built || host.childElementCount !== 1) {
    host.replaceChildren(built);
  }
}
function build(part: Layout): HTMLElement {
  if (isGroup(part)) {
    const root = elementsOf(part.group).root;
    root.style.flex = '';
    return root;
  }
  const box = document.createElement('div');
  box.className = 'ed-split';
  box.dataset.side = part.split;
  const [first, second] = part.parts.map(build) as [HTMLElement, HTMLElement];
  first.style.flex = `${part.ratio} 1 0`;
  second.style.flex = `${1 - part.ratio} 1 0`;
  const bar = document.createElement('div');
  bar.className = 'ed-splitter';
  bar.title = 'Drag to give one side more room';
  bar.addEventListener('pointerdown', event => {
    dragSplitter(event, bar, box, part.id, first, second);
  });
  box.append(first, bar, second);
  return box;
}
/* the splitter between two parts gives one what it takes from the other, and the window keeps how it was left */
function dragSplitter(
  event: PointerEvent,
  bar: HTMLElement,
  box: HTMLElement,
  id: string,
  first: HTMLElement,
  second: HTMLElement,
): void {
  event.preventDefault();
  const across = box.dataset.side === 'right';
  const whole = across ? box.clientWidth : box.clientHeight;
  const was = across ? first.offsetWidth : first.offsetHeight;
  let ratio = whole ? was / whole : 0.5;
  follow(event, bar, {
    move: (dx, dy) => {
      ratio = clampRatio((was + (across ? dx : dy)) / Math.max(1, whole));
      first.style.flex = `${ratio} 1 0`;
      second.style.flex = `${1 - ratio} 1 0`;
    },
    up: () => {
      const split = splitOf(state.editors, id);
      if (split) {
        state.editors = replaced(state.editors, split, { ...split, ratio });
      }
      state.fitCanvas?.(true);
    },
  });
}

/* Makes a layout the window's, with one of its groups the active one: the groups go where it says, the page's ids go
   to that group, and the window's tabs and document become what it holds. What the layout no longer has is gone from
   the page. */
function apply(layout: Layout, active: string): void {
  const target = groupOf(layout, active);
  if (!target) {
    return;
  }
  for (const id of [...elements.keys()]) {
    if (!groupOf(layout, id)) {
      dispose(id);
    }
  }
  changes(() => {
    switched ||= active !== activeGroupId();
    setActiveGroupId(active);
    arrange(layout);
    idsOn(active);
    state.editors = layout;
    if (state.tabs !== target.tabs) {
      state.tabs = target.tabs;
    }
    if (state.document !== target.document) {
      state.document = state.selected = target.document;
      state.inspected = null;
    }
  });
  toolChanged({ view: true, sheet: true });
  state.fitCanvas?.(true);
}
/* A group that goes: what it drew is taken away as it would be from the active group, so a tool's parts beside the
   breadcrumbs go with it, and its elements leave the page. */
function dispose(id: string): void {
  const own = elements.get(id);
  if (!own) {
    return;
  }
  withIds(id, () => {
    for (const [at] of [...named].reverse()) {
      if (own.all[at]) {
        draw(own.all[at], null);
      }
    }
    draw(own.holder, null);
  });
  own.root.remove();
  elements.delete(id);
}

/* makes a group the active one, where it is not already */
export function activate(id: string): void {
  if (id !== activeGroupId() && groupOf(state.editors, id)) {
    apply(held(), id);
  }
}
/* A press, a turn of the wheel or the focus in a group that is not the active one makes it the active one first, so
   what the press reaches works on the document that group shows. */
function hearPresses(id: string, root: HTMLElement): void {
  for (const kind of ['pointerdown', 'wheel', 'focusin'] as const) {
    root.addEventListener(
      kind,
      () => {
        activate(id);
      },
      { capture: true, passive: true },
    );
  }
}

/* The groups start as the window kept them: the first one is the shell's, and every other one is made. */
export function mountSplits(): void {
  const first = groupsOf(state.editors).find(one => one.group === activeGroupId()) ?? groupsOf(state.editors)[0];
  if (!first) {
    return;
  }
  const root = $('#editors .ed-group');
  template = root.cloneNode(true) as HTMLElement;
  template.classList.remove('active');
  named = [...template.querySelectorAll<HTMLElement>('*')].flatMap((one, at) =>
    one.id ? [[at, one.id] as const] : [],
  );
  for (const one of template.querySelectorAll('[id]')) {
    one.removeAttribute('id');
  }
  elements.set(first.group, elementsIn(root));
  hearPresses(first.group, root);
  arrange(state.editors);
  idsOn(activeGroupId());
  mountTabDrags();
}

/* the group that is the active one, with what it holds now */
const activeGroup = (layout: Layout): Group | undefined => groupOf(layout, activeGroupId());

/* Opens an item in a new group beside the active one: right of it or below it. move takes the item out of the active
   group, as Split and Move does; the active group keeps it otherwise, as Split Right does. */
export function splitWith(side: Side, item: Item = state.document, move = false, before = false): void {
  /* a tool window that shows as a document is in one place only: it is moved, never shown twice */
  if (isWindowTab(item)) {
    move = true;
  }
  const layout = held();
  const group = activeGroup(layout);
  if (!group || (move && !movable(group, item))) {
    return;
  }
  moveTab(item, group.group, { at: group.group, side, before }, !move);
}
/* the item can leave its group: the group holds another tab to show */
const movable = (group: Group, item: Item): boolean => group.tabs.some(tab => tab !== item);

/* where a tab goes: another group, or a new group at a side of one */
type Destination = string | { at: string; side: Side; before: boolean };
/* Moves a tab from one group to another, or to a new group at a side of a group; keep leaves it in the group it was in
   as well. A group whose last tab leaves goes, and the other part of its split takes its place. */
export function moveTab(item: Item, from: string, to: Destination, keep = false): void {
  if (isWindowTab(item)) {
    keep = false;
  }
  let layout = held();
  let active: string;
  if (typeof to === 'string') {
    const target = groupOf(layout, to);
    if (!target || to === from) {
      return;
    }
    layout = replaced(layout, target, { ...target, tabs: merged(target.tabs, [item]), document: item });
    active = to;
  } else {
    const at = groupOf(layout, to.at);
    if (!at) {
      return;
    }
    const added: Group = { group: newGroupId(), tabs: [item], document: item };
    layout = splitAt(layout, at, added, to.side, to.before);
    active = added.group;
  }
  const source = groupOf(layout, from);
  if (source && !keep) {
    const left = source.tabs.filter(tab => tab !== item);
    if (!left.length) {
      layout = without(layout, source);
    } else {
      const was = source.tabs.indexOf(item);
      const document =
        source.document === item ? (left[Math.max(0, was - 1)] ?? present(left[0], 'left[0]')) : source.document;
      layout = replaced(layout, source, { ...source, tabs: left, document });
    }
  }
  apply(layout, active);
}

/* Opens an item in the group at the right of the active one, as a JetBrains IDE's Open in Right Split (Shift+Enter):
   in the group that is there, or else in a new one. */
export function openInRightSplit(item: Item): void {
  const layout = held();
  const group = activeGroup(layout);
  const right = group && rightOf(layout, group);
  if (!right) {
    splitWith('right', item);
    return;
  }
  activate(right.group);
  openDoc(item);
}

/* the group the active one is split with, where it is split */
const opposite = (): Group | undefined => {
  const layout = held();
  const group = activeGroup(layout);
  return group && besideOf(layout, group);
};
/* Move to Opposite Group and Open in Opposite Group: the tab goes to the group the active one is split with, or is
   opened there as well. */
export function toOpposite(item: Item, keep = false): void {
  const there = opposite();
  if (there) {
    moveTab(item, activeGroupId(), there.group, keep);
  }
}

/* Unsplit: the groups the active one is split with come together in it, their tabs after its own. */
export function unsplit(): void {
  const layout = held();
  const group = activeGroup(layout);
  const parent = group && parentOf(layout, group);
  if (!group || !parent) {
    return;
  }
  const others = siblingsOf(layout, group);
  apply(
    replaced(layout, parent.split, {
      ...group,
      tabs: merged(
        group.tabs,
        others.flatMap(one => one.tabs),
      ),
    }),
    group.group,
  );
}
/* Unsplit All: every group comes together in the active one. */
export function unsplitAll(): void {
  const layout = held();
  const group = activeGroup(layout);
  if (!group || isGroup(layout)) {
    return;
  }
  const others = groupsOf(layout).filter(one => one !== group);
  apply(
    {
      ...group,
      tabs: merged(
        group.tabs,
        others.flatMap(one => one.tabs),
      ),
    },
    group.group,
  );
}
/* The active group goes, with its tabs, where the document area is split: the group beside it is the active one then.
   Answers whether it went, which it does not where the document area is one group. */
export function closeGroup(): boolean {
  const layout = held();
  const group = activeGroup(layout);
  const beside = group && besideOf(layout, group);
  if (!group || !beside) {
    return false;
  }
  apply(without(layout, group), beside.group);
  return true;
}
/* Close All Tabs: one group again, holding nothing yet, so what closes the tabs opens what comes then in it */
export function oneGroup(): void {
  const layout = held();
  const group = activeGroup(layout);
  if (group && !isGroup(layout)) {
    apply(group, group.group);
  }
}
/* Go to Next Splitter and Go to Previous Splitter: the group after or before the active one becomes the active one */
export function nextGroup(step: 1 | -1): void {
  const all = groupsOf(state.editors);
  const at = all.findIndex(one => one.group === activeGroupId());
  const to = all[(at + step + all.length) % all.length];
  if (to) {
    activate(to.group);
    elements.get(to.group)?.root.querySelector<HTMLElement>('.tab.on')?.focus();
  }
}

/* The lines of a menu that split the document area, for a tab (its item) or for the document that shows: as a
   JetBrains IDE's tab menu and its Window > Editor Tabs have them. A line that does not apply now is not there. */
export function splitEntries(item: Item = state.document): MenuEntry[] {
  if (pagePortal().guest) {
    return [];
  }
  const group = activeGroup(held());
  const canMove = !!group && movable(group, item);
  const split = isSplit();
  /* a tool window that shows as a document is in one place only: it is split and moved, never opened twice */
  const once = isWindowTab(item);
  return [
    !once && {
      label: 'Split Right',
      shortcut: KEYS.splitRight,
      action: () => {
        splitWith('right', item);
      },
    },
    !once && {
      label: 'Split Down',
      action: () => {
        splitWith('down', item);
      },
    },
    {
      label: 'Split and Move Right',
      disabled: !canMove,
      action: () => {
        splitWith('right', item, true);
      },
    },
    {
      label: 'Split and Move Down',
      disabled: !canMove,
      action: () => {
        splitWith('down', item, true);
      },
    },
    split && {
      label: 'Move to Opposite Group',
      action: () => {
        toOpposite(item);
      },
    },
    split &&
      !once && {
        label: 'Open in Opposite Group',
        action: () => {
          toOpposite(item, true);
        },
      },
    split && { label: 'Unsplit', action: unsplit },
    split && { label: 'Unsplit All', action: unsplitAll },
  ];
}
/* the lines of Window > Editor Tabs: those above for the document that shows, and going from group to group */
export function editorTabsEntries(): MenuEntry[] {
  return [
    ...splitEntries(),
    isSplit() && '-',
    isSplit() && {
      label: 'Go to Next Splitter',
      action: () => {
        nextGroup(1);
      },
    },
    isSplit() && {
      label: 'Go to Previous Splitter',
      action: () => {
        nextGroup(-1);
      },
    },
  ];
}

/* ---- dragging a tab: to another group, or to a side of a group to split it there, as in a JetBrains IDE ---- */

/* where a tab that is let go now goes, and the mark that shows it */
interface Drop {
  to: Destination;
  /* the part of the group it marks, from its left and top, as fractions of it */
  mark: { left: number; top: number; width: number; height: number };
  group: string;
}
/* how near to a side of a group the pointer is for the tab to split it there: a third of the group's width or height */
const EDGE = 1 / 3;
function dropAt(x: number, y: number, from: string, item: Item): Drop | null {
  const under = document.elementFromPoint(x, y)?.closest<HTMLElement>('.ed-group');
  const id = under && [...elements].find(([, own]) => own.root === under)?.[0];
  if (!under || !id) {
    return null;
  }
  const own = present(elements.get(id), 'elements.get(id)');
  const whole = { left: 0, top: 0, width: 1, height: 1 };
  /* over the row of tabs of another group, the tab joins it */
  if (present(own.holder.parentElement, 'own.holder.parentElement').contains(document.elementFromPoint(x, y))) {
    return id === from ? null : { to: id, mark: whole, group: id };
  }
  const box = own.doc.getBoundingClientRect();
  const across = (x - box.left) / Math.max(1, box.width);
  const down = (y - box.top) / Math.max(1, box.height);
  const sides: Array<[number, Side, boolean, Drop['mark']]> = [
    [across, 'right', true, { left: 0, top: 0, width: 0.5, height: 1 }],
    [1 - across, 'right', false, { left: 0.5, top: 0, width: 0.5, height: 1 }],
    [down, 'down', true, { left: 0, top: 0, width: 1, height: 0.5 }],
    [1 - down, 'down', false, { left: 0, top: 0.5, width: 1, height: 0.5 }],
  ];
  const [near, side, before, mark] = sides.reduce((one, other) => (other[0] < one[0] ? other : one), sides[0]);
  const alone = id === from && !groupOf(held(), from)?.tabs.some(tab => tab !== item);
  if (near < EDGE && !alone) {
    return { to: { at: id, side, before }, mark, group: id };
  }
  return id === from ? null : { to: id, mark: whole, group: id };
}
/* the mark of where a dragged tab goes, over the document of that group */
let marker: HTMLElement | null = null;
function showDrop(drop: Drop | null): void {
  if (!drop) {
    marker?.remove();
    marker = null;
    return;
  }
  const own = elements.get(drop.group);
  if (!own) {
    return;
  }
  marker ??= Object.assign(document.createElement('div'), { className: 'ed-drop' });
  if (marker.parentElement !== own.root) {
    own.root.append(marker);
  }
  const box = own.doc.getBoundingClientRect();
  const root = own.root.getBoundingClientRect();
  Object.assign(marker.style, {
    left: `${box.left - root.left + drop.mark.left * box.width}px`,
    top: `${box.top - root.top + drop.mark.top * box.height}px`,
    width: `${drop.mark.width * box.width}px`,
    height: `${drop.mark.height * box.height}px`,
  });
}
/* a click that ends a drag of a tab does not choose the tab as well */
let dragged = false;
function mountTabDrags(): void {
  const host = $('#editors');
  host.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pagePortal().guest) {
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    const tab = target?.closest<HTMLElement>('.open-documents .tab');
    if (!tab || target?.closest('.x')) {
      return;
    }
    const group = [...elements].find(([, own]) => own.root.contains(tab))?.[0];
    const item = byId(tab.dataset.id ?? '');
    if (!group || !item) {
      return;
    }
    let moving = false;
    let drop: Drop | null = null;
    follow(event, tab, {
      move: (dx, dy, now) => {
        if (!moving && still(dx, dy)) {
          return;
        }
        moving = true;
        drop = dropAt(now.clientX, now.clientY, group, item);
        showDrop(drop);
      },
      up: () => {
        showDrop(null);
        if (!moving) {
          return;
        }
        dragged = true;
        setTimeout(() => (dragged = false));
        if (drop) {
          moveTab(item, group, drop.to);
        }
      },
      cancel: () => {
        showDrop(null);
      },
    });
  });
  host.addEventListener(
    'click',
    event => {
      if (!dragged) {
        return;
      }
      dragged = false;
      event.stopPropagation();
      event.preventDefault();
    },
    true,
  );
}

/* the drawing of the tabs of a group that is not the active one, by what draws the active one's */
export function inactiveGroups(): Group[] {
  return groupsOf(state.editors).filter(one => one.group !== activeGroupId());
}
export { activeGroupId };
