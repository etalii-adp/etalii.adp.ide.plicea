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
import {
  type Group,
  type Layout,
  type Side,
  activeGroupId,
  besideOf,
  groupOf,
  groupsOf,
  isGroup,
  merged,
  parentOf,
  replaced,
  rightOf,
  siblingsOf,
  without,
} from './split-layout';
import { state } from '../state';
import type { Item } from '../types';
import { isWindowTab } from '../model/shown-items';
import { elementsOfGroup, held } from './splits/drag-splitter';
import { activate, apply, moveTab } from './splits/move-tab';
import { openDoc } from '../open';
import type { MenuEntry } from '../../dialogs/popups';
import { pagePortal } from '../window/portal';
import { KEYS } from '../../keys/default-keys';

/* whether the document area is split */
export const isSplit = (): boolean => !isGroup(state.editors);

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
    elementsOfGroup(to.group)?.root.querySelector<HTMLElement>('.tab.on')?.focus();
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

/* the drawing of the tabs of a group that is not the active one, by what draws the active one's */
export function inactiveGroups(): Group[] {
  return groupsOf(state.editors).filter(one => one.group !== activeGroupId());
}
export { activeGroupId };
