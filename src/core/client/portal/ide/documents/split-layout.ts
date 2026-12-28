/* The groups of tabs the document area is split into, as plain data: a group has its tabs and the item it shows, a
   split has two parts, side by side or one above the other, and how much of it the first part takes. This is the shape
   of a JetBrains IDE's editor splitters (EditorsSplitters, a tree of Splitter with an EditorWindow at every leaf), and
   of VS Code's editor groups in its grid. What draws and changes the groups is splits.ts; this module holds no window
   and touches no page, so the tests read it as it is. */
import type { EditorsKept } from '../../../../storage';
import type { Item } from '../types';

/* a group of tabs: what it holds and shows while it is not the active one (state.tabs and state.document are the
   active one's) */
export interface Group {
  group: string;
  tabs: Item[];
  document: Item;
}
/* right puts the parts side by side, down one above the other */
export type Side = 'right' | 'down';
export interface Split {
  /* what the splitter between its parts finds it by, as the layout changes around it */
  id: string;
  split: Side;
  /* how much of the split the first part takes */
  ratio: number;
  parts: readonly [Layout, Layout];
}
export type Layout = Group | Split;
/* the tabs and the item of the active group, as the window's state holds them */
export interface Holding {
  tabs: Item[];
  document: Item;
}

/* the least a part of a split takes, so neither can be dragged away */
export const LEAST_RATIO = 0.1;
export const clampRatio = (ratio: number): number =>
  Number.isFinite(ratio) ? Math.min(1 - LEAST_RATIO, Math.max(LEAST_RATIO, ratio)) : 0.5;

export const isGroup = (layout: Layout): layout is Group => 'group' in layout;

/* a new group's id: one that no group of the page has */
let made = 0;
export const newGroupId = (): string => `g${++made}`;

/* the groups of a layout, from the left and the top, as they show */
export const groupsOf = (layout: Layout): Group[] =>
  isGroup(layout) ? [layout] : [...groupsOf(layout.parts[0]), ...groupsOf(layout.parts[1])];

/* the group of a layout with that id */
export const groupOf = (layout: Layout, id: string): Group | undefined =>
  groupsOf(layout).find(one => one.group === id);

/* the layout with one of its parts, a group or a split, put in the place of another */
export function replaced(layout: Layout, old: Layout, now: Layout): Layout {
  if (layout === old) {
    return now;
  }
  if (isGroup(layout)) {
    return layout;
  }
  const [first, second] = layout.parts;
  const one = replaced(first, old, now);
  const other = replaced(second, old, now);
  return one === first && other === second ? layout : { ...layout, parts: [one, other] };
}

/* the split of a layout with that id */
export function splitOf(layout: Layout, id: string): Split | undefined {
  if (isGroup(layout)) {
    return undefined;
  }
  return layout.id === id ? layout : (splitOf(layout.parts[0], id) ?? splitOf(layout.parts[1], id));
}

/* the split whose part a layout is, and which part it is */
export function parentOf(layout: Layout, part: Layout): { split: Split; at: 0 | 1 } | undefined {
  if (isGroup(layout)) {
    return undefined;
  }
  for (const at of [0, 1] as const) {
    if (layout.parts[at] === part) {
      return { split: layout, at };
    }
  }
  return parentOf(layout.parts[0], part) ?? parentOf(layout.parts[1], part);
}

/* A group split in two: the new group goes after it (right or below) or before it (left or above), and each takes half
   of where the group was. */
export function splitAt(layout: Layout, group: Group, added: Group, side: Side, before = false): Layout {
  const parts: [Layout, Layout] = before ? [added, group] : [group, added];
  return replaced(layout, group, { id: newGroupId(), split: side, ratio: 0.5, parts });
}

/* The layout without a group: the other part of its split takes the whole split's place. A layout that is that group
   alone stays as it is. */
export function without(layout: Layout, group: Group): Layout {
  const parent = parentOf(layout, group);
  if (!parent) {
    return layout;
  }
  return replaced(layout, parent.split, parent.split.parts[parent.at === 0 ? 1 : 0]);
}

/* the group a group gives way to when it goes: the first of the other part of its split */
export function besideOf(layout: Layout, group: Group): Group | undefined {
  const parent = parentOf(layout, group);
  return parent ? groupsOf(parent.split.parts[parent.at === 0 ? 1 : 0])[0] : undefined;
}

/* The group at the right of a group, as Open in Right Split opens in: the first group of the second part of the
   nearest split that has the group in its first part and its parts side by side. */
export function rightOf(layout: Layout, group: Group): Group | undefined {
  let part: Layout = group;
  for (let parent = parentOf(layout, part); parent; parent = parentOf(layout, part)) {
    if (parent.split.split === 'right' && parent.at === 0) {
      return groupsOf(parent.split.parts[1])[0];
    }
    part = parent.split;
  }
  return undefined;
}

/* the groups of the split a group is in, the group itself among them, as Unsplit takes them together */
export function siblingsOf(layout: Layout, group: Group): Group[] {
  const parent = parentOf(layout, group);
  return parent ? groupsOf(parent.split).filter(one => one !== group) : [];
}

/* the tabs of one list followed by those of others that it does not have yet */
export const merged = (tabs: readonly Item[], more: readonly Item[]): Item[] => [
  ...tabs,
  ...more.filter((tab, at) => !tabs.includes(tab) && more.indexOf(tab) === at),
];

/* the layout as the window keeps it, with the active group's tabs and item from the window's state; a layout of one
   group is kept as nothing, since tabIds and documentId are that group */
export function keptLayout(
  layout: Layout,
  active: Holding,
  idOf: (item: Item) => string,
  activeId = activeGroupId(),
): EditorsKept | undefined {
  if (isGroup(layout)) {
    return undefined;
  }
  const kept = (part: Layout): EditorsKept => {
    if (!isGroup(part)) {
      return {
        tabIds: [],
        documentId: '',
        active: false,
        split: part.split,
        ratio: part.ratio,
        parts: part.parts.map(kept),
      };
    }
    const holds = part.group === activeId ? active : part;
    return {
      tabIds: [...new Set(holds.tabs.filter(tab => !tab.pseudo).map(idOf))],
      documentId: idOf(holds.document),
      active: part.group === activeId,
      split: '',
      ratio: 0,
      parts: [],
    };
  };
  return kept(layout);
}

/* The layout of the window from what it kept: its groups with the items that are still there, a group of which nothing
   is left gone with it. Without anything kept, the window is one group, which holds what the window's state holds. */
export function layoutOf(
  kept: EditorsKept | undefined,
  itemOf: (id: string) => Item | undefined,
  active: Holding,
): Layout {
  const read = (part: EditorsKept): Layout | null => {
    if (!part.split) {
      if (part.active) {
        startsActive = newGroupId();
        return { group: startsActive, tabs: active.tabs, document: active.document };
      }
      const tabs = part.tabIds.map(itemOf).filter((tab): tab is Item => !!tab);
      const document = itemOf(part.documentId) ?? tabs[0];
      return document
        ? { group: newGroupId(), tabs: tabs.includes(document) ? tabs : [...tabs, document], document }
        : null;
    }
    const [one, other] = part.parts.map(read);
    if (!one || !other) {
      return one ?? other ?? null;
    }
    return {
      id: newGroupId(),
      split: part.split === 'down' ? 'down' : 'right',
      ratio: clampRatio(part.ratio),
      parts: [one, other],
    };
  };
  let startsActive = '';
  const layout = kept ? read(kept) : null;
  if (!layout || !startsActive) {
    const only: Group = { group: newGroupId(), tabs: active.tabs, document: active.document };
    activeId = only.group;
    return only;
  }
  activeId = startsActive;
  return layout;
}

/* After items went away: the inactive groups keep the tabs that are still there and show the nearest item that is,
   and a group with nothing left goes. The active group is settled by the window's state itself. */
export function settledLayout(layout: Layout, alive: (item: Item) => boolean, nearest: (item: Item) => Item): Layout {
  let now = layout;
  for (const group of groupsOf(layout)) {
    if (group.group === activeId) {
      continue;
    }
    const tabs = group.tabs.filter(alive);
    const document = alive(group.document) ? group.document : nearest(group.document);
    if (tabs.length === group.tabs.length && document === group.document) {
      continue;
    }
    now = replaced(now, group, { ...group, tabs: tabs.includes(document) ? tabs : [...tabs, document], document });
  }
  return now;
}

/* which group is the active one, by its id: the window's state holds its tabs and the item it shows */
let activeId = '';
export const activeGroupId = (): string => activeId;
export const setActiveGroupId = (id: string): void => void (activeId = id);
