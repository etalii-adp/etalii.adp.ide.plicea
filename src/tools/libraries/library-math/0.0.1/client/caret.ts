/* Where the caret and the selection of a formula show, measured from what the browser laid out (research R1): every
   item drawn by formula.tsx carries its row (data-r) and its place in it (data-i), so the caret before an item is at
   its left edge, after the last one at the right edge of the last, and in an empty slot over its square. A click is
   turned the other way round: the item under the pointer, and the side of it the pointer is on. The boxes are in the
   frame of an element that holds the formula, as it is drawn before the surface's zoom. */
import { pathKey, pathOfKey, type Path } from '../formula';
import type { Caret } from '../notation/keys';

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/* the zoom of the surface an element is drawn on */
const zoomOf = (element: Element): number => Number(element.closest<HTMLElement>('[data-zoom]')?.dataset.zoom) || 1;

/* a rectangle of the page in the frame of an element */
function within(frame: Element, rect: DOMRect): Box {
  const outer = frame.getBoundingClientRect();
  const zoom = zoomOf(frame);
  return {
    x: (rect.left - outer.left) / zoom,
    y: (rect.top - outer.top) / zoom,
    width: rect.width / zoom,
    height: rect.height / zoom,
  };
}

/* the elements of the items of a row, by their place */
function itemsOfRow(frame: Element, path: Path): Element[] {
  const key = pathKey(path);
  const found: Element[] = [];
  for (const element of frame.querySelectorAll(`[data-r="${key}"][data-i]`)) {
    found[Number(element.getAttribute('data-i'))] = element;
  }
  return found;
}

/** Where the caret is drawn: a line at the left of the item after it, or at the right of the last. */
export function caretBox(frame: Element, caret: Caret): Box | undefined {
  const key = pathKey(caret.path);
  const empty = frame.querySelector(`[data-r="${key}"][data-empty]`);
  if (empty) {
    const box = within(frame, empty.getBoundingClientRect());
    return { x: box.x + box.width / 2, y: box.y, width: 0, height: box.height };
  }
  const items = itemsOfRow(frame, caret.path);
  const after = items[caret.at];
  if (after) {
    const box = within(frame, after.getBoundingClientRect());
    return { x: box.x, y: box.y, width: 0, height: Math.max(box.height, 14) };
  }
  const before = items[caret.at - 1] ?? items.filter(Boolean).at(-1);
  if (!before) {
    return undefined;
  }
  const box = within(frame, before.getBoundingClientRect());
  return { x: box.x + box.width, y: box.y, width: 0, height: Math.max(box.height, 14) };
}

/** The boxes of the items selected in a row, from one place to another. */
export function selectionBoxes(frame: Element, path: Path, from: number, to: number): Box[] {
  const items = itemsOfRow(frame, path);
  const boxes: Box[] = [];
  for (let at = from; at < to; at++) {
    const element = items[at];
    if (element) {
      boxes.push(within(frame, element.getBoundingClientRect()));
    }
  }
  if (!boxes.length) {
    return [];
  }
  const left = Math.min(...boxes.map(one => one.x));
  const top = Math.min(...boxes.map(one => one.y));
  const right = Math.max(...boxes.map(one => one.x + one.width));
  const bottom = Math.max(...boxes.map(one => one.y + one.height));
  return [{ x: left, y: top, width: right - left, height: bottom - top }];
}

/** The caret a click at a point of the page puts: before or after the item under it, or in the empty slot under it,
    or at the end of the formula where it hit no item. */
export function caretAt(target: Element, clientX: number): Caret | undefined {
  const empty = target.closest('[data-empty]');
  if (empty) {
    return { path: pathOfKey(empty.getAttribute('data-r') ?? ''), at: 0 };
  }
  const element = target.closest('[data-i]');
  if (!element) {
    return undefined;
  }
  const rect = element.getBoundingClientRect();
  const at = Number(element.getAttribute('data-i'));
  return {
    path: pathOfKey(element.getAttribute('data-r') ?? ''),
    at: clientX > rect.left + rect.width / 2 ? at + 1 : at,
  };
}
