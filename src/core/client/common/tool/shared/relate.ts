/* What the template relate.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { Point } from '../../../contract/types';
import { follow, still } from '../../drag';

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
      if (!shows()) {
        return false;
      }
      if (!moved && still(dx, dy)) {
        return;
      }
      moved = true;
      on.draw({ x: at.clientX, y: at.clientY });
    },
    up: at => {
      if (!shows()) {
        return;
      }
      on.draw(null);
      if (!moved) {
        on.click?.();
        return;
      }
      const other = on.targetAt(at.clientX, at.clientY);
      if (other !== null && other !== from) {
        on.done(other);
      }
    },
    cancel: () => {
      on.draw(null);
    },
  });
}

/* the thing under a point of the page, as the closest element that carries an attribute says, inside a room */
export function thingAt(room: Element, x: number, y: number, attribute: string): string | null {
  const found = document.elementFromPoint(x, y)?.closest(`[${attribute}]`);
  return found && room.contains(found) ? found.getAttribute(attribute) : null;
}
