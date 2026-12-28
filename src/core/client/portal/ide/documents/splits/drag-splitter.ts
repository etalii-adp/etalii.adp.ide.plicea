/* The groups of tabs side by side, their sizes and where a dragged tab drops. */
import { $ } from '../../../dom';
import { type Layout, type Side, activeGroupId, clampRatio, groupOf, replaced, splitOf } from '../split-layout';
import { state } from '../../state';
import { follow } from '../../../drag';
import type { Item } from '../../types';
import { nth, present } from '../../../../../platform/present';

/* the elements of a group: all of them, in the order of the shell's first group, what holds its tabs and its document */
export interface Elements {
  root: HTMLElement;
  all: HTMLElement[];
  holder: HTMLElement;
  doc: HTMLElement;
}
const elements = new Map<string, Elements>();
/* the elements of a group of tabs */
export const elementsOfGroup = (key: string): Elements | undefined => elements.get(key);
/* keeps the elements of a group of tabs */
export const groupHas = (key: string, value: Elements): void => void elements.set(key, value);
/* a group of tabs is gone */
export const groupGone = (key: string): boolean => elements.delete(key);
/* every group of tabs with its elements */
export const everyGroup = (): Iterable<[string, Elements]> => elements.entries();
export const elementsIn = (root: HTMLElement): Elements => ({
  root,
  all: [...root.querySelectorAll<HTMLElement>('*')],
  holder: $('.open-documents', root),
  doc: $('.doc', root),
});

/* The layout with what the active group holds now, which the window's state has: the tree has what it held when it was
   last left. */
export function held(): Layout {
  const group = groupOf(state.editors, activeGroupId());
  return group
    ? replaced(state.editors, group, { ...group, tabs: state.tabs, document: state.document })
    : state.editors;
}
/* the splitter between two parts gives one what it takes from the other, and the window keeps how it was left */
export function dragSplitter(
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

/* where a tab goes: another group, or a new group at a side of one */
export type Destination = string | { at: string; side: Side; before: boolean };

/* ---- dragging a tab: to another group, or to a side of a group to split it there, as in a JetBrains IDE ---- */

/* where a tab that is let go now goes, and the mark that shows it */
export interface Drop {
  to: Destination;
  /* the part of the group it marks, from its left and top, as fractions of it */
  mark: { left: number; top: number; width: number; height: number };
  group: string;
}
/* how near to a side of a group the pointer is for the tab to split it there: a third of the group's width or height */
const EDGE = 1 / 3;
/* Where a tab that is let go lands. */
export function dropAt(x: number, y: number, from: string, item: Item): Drop | null {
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
  const [near, side, before, mark] = sides.reduce((one, other) => (other[0] < one[0] ? other : one), nth(sides, 0));
  const alone = id === from && !groupOf(held(), from)?.tabs.some(tab => tab !== item);
  if (near < EDGE && !alone) {
    return { to: { at: id, side, before }, mark, group: id };
  }
  return id === from ? null : { to: id, mark: whole, group: id };
}
