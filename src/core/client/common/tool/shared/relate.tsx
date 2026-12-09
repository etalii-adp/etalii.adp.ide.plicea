/* Drawing an arrow from one thing to another on a canvas, the same on every one that has the way Relation: a drag from
   a thing draws a curve from it to the pointer, and letting go over another thing makes the arrow; letting go
   elsewhere makes none. An arrow that is selected has its two ends as handles, and a drag of one to another thing
   leads the arrow there, or starts it there, instead. A press that hardly moves is a click on the thing. */
import type { VNode } from 'preact';
import { follow, still } from '../../drag';
import type { Point } from '../types';

/* what a drag of an arrow is told and asks: where the thing under a point of the page is (none where there is none),
   that the curve is to be drawn to a point of the page or no longer, that the pointer was let go over another thing,
   or hardly moved, and whether what it was started on still shows */
export interface Relating {
  targetAt: (x: number, y: number) => string | null;
  draw: (to: Point | null) => void;
  done: (target: string) => void;
  click?: () => void;
  shows?: () => boolean;
}
/* Follows a drag from a thing (from), which holder keeps the pointer for, until it is let go. */
export function relate(event: PointerEvent, holder: HTMLElement, from: string, on: Relating): void {
  let moved = false;
  const shows = on.shows ?? (() => true);
  follow(event, holder, {
    move: (dx, dy, at) => {
      if (!shows()) return false;
      if (!moved && still(dx, dy)) return;
      moved = true;
      on.draw({ x: at.clientX, y: at.clientY });
    },
    up: at => {
      if (!shows()) return;
      on.draw(null);
      if (!moved) {
        on.click?.();
        return;
      }
      const other = on.targetAt(at.clientX, at.clientY);
      if (other !== null && other !== from) on.done(other);
    },
    cancel: () => on.draw(null),
  });
}
/* the thing under a point of the page, as the closest element that carries an attribute says, inside a room */
export function thingAt(room: Element, x: number, y: number, attribute: string): string | null {
  const found = document.elementFromPoint(x, y)?.closest(`[${attribute}]`);
  return found && room.contains(found) ? found.getAttribute(attribute) : null;
}

/* the ends of the arrow that is selected, over what it joins, to drag to another thing; data-end says which */
export const ArrowEnds = ({ ends }: { ends: readonly [Point, Point] }): VNode => (
  <>
    {ends.map((end, i) => (
      <span
        class="cv-end"
        data-end={i ? 'to' : 'from'}
        title={
          i
            ? 'Drag to another item to change where the arrow leads'
            : 'Drag to another item to change where the arrow starts'
        }
        style={`left:${end.x}px;top:${end.y}px`}
      />
    ))}
  </>
);
