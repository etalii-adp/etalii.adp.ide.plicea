/* Where on a board what is dragged would go, by where the pointer is: an item into the place nearest to it, before the
   card whose middle is below it, and a column or a swimlane before the one whose middle is past it. The board says of
   what it draws which place it is (data-column and data-lane of a place, data-card of an item, data-head of a column,
   data-row of a swimlane). Nothing here changes a document. */
import type { Point } from '../../../../../../core/client/portal/tool/kit';
import type { Sort } from '../../format/board';
import type { Place } from '../../format/operations';

export type Target =
  | { readonly sort: 'item'; readonly place: Place }
  | { readonly sort: 'column' | 'lane'; readonly before?: string | undefined };

const all = (room: ParentNode, selector: string): HTMLElement[] => [...room.querySelectorAll<HTMLElement>(selector)];
/* how far a point is from a box */
function away({ x, y }: Point, box: DOMRect): number {
  return Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom));
}
/* the first whose middle is past the point, of those that are not dragged along */
const next = (
  list: readonly HTMLElement[],
  idOf: (one: HTMLElement) => string | undefined,
  moving: readonly string[],
  past: (box: DOMRect) => boolean,
): string | undefined => {
  const found = list.find(one => !moving.includes(idOf(one) ?? '') && past(one.getBoundingClientRect()));
  return found && idOf(found);
};

/** Where something of a sort goes that is let go at a point; nothing where the board has no place for it. */
export function targetAt(
  room: ParentNode | null | undefined,
  sort: Sort,
  at: Point,
  moving: readonly string[] = [],
): Target | undefined {
  if (!room) {
    return undefined;
  }
  if (sort === 'column') {
    const before = next(
      all(room, '[data-head]'),
      one => one.dataset.head,
      moving,
      box => at.x < box.left + box.width / 2,
    );
    return { sort, before };
  }
  if (sort === 'lane') {
    const before = next(
      all(room, '[data-row]').filter(one => !!one.dataset.row),
      one => one.dataset.row,
      moving,
      box => at.y < box.top + box.height / 2,
    );
    return { sort, before };
  }
  let [cell, least] = [undefined as HTMLElement | undefined, Infinity];
  for (const one of all(room, '[data-column]')) {
    const far = away(at, one.getBoundingClientRect());
    if (far < least) {
      [cell, least] = [one, far];
    }
  }
  const column = cell?.dataset.column;
  if (!cell || column === undefined) {
    return undefined;
  }
  const before = next(
    all(cell, '[data-card]'),
    one => one.dataset.card,
    moving,
    box => at.y < box.top + box.height / 2,
  );
  return { sort, place: { column, lane: cell.dataset.lane === '' ? undefined : cell.dataset.lane, before } };
}
/** The board that is at a point of the page. */
export const roomAt = ({ x, y }: Point): HTMLElement | null =>
  document
    .elementsFromPoint(x, y)
    .map(one => one.closest<HTMLElement>('.kb-room'))
    .find(one => one) ?? null;
