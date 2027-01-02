/* A drag over a board that is longer or wider than its room: near an edge of the room the board scrolls on by itself,
   and where the pointer is over it is told again then. */
import { type Point, follow, still } from '../../../../../../core/client/portal/tool/kit';

/* how near to an edge the board scrolls, and the most it does in one frame */
const EDGE = 44;
const MOST = 14;
/* how far to scroll for a point between two edges */
const pull = (at: number, from: number, to: number): number =>
  at < from + EDGE
    ? -Math.min(1, (from + EDGE - at) / EDGE)
    : at > to - EDGE
      ? Math.min(1, (at - to + EDGE) / EDGE)
      : 0;

export interface Dragged {
  /* how far the pointer is from where it was pressed, and where it is on the page */
  readonly move: (by: Point, at: Point) => void;
  /* it was let go; moved says whether it was dragged at all */
  readonly up: (moved: boolean) => void;
  readonly cancel: () => void;
}
/** Gives up a drag that is going on, and says whether one was: what Escape does (gestures.ts). */
export type GiveUp = () => boolean;
/** Follows a press until it is let go, once it is a drag; where it may not be dragged it stays a click. Answers how to
    give it up. */
export function dragOver(
  event: PointerEvent,
  room: HTMLElement,
  { move, up, cancel }: Dragged,
  locked: boolean,
): GiveUp {
  let last: { by: Point; at: Point } | null = null;
  let frame = 0;
  const tell = (): void => {
    if (last) {
      move(last.by, last.at);
    }
  };
  const scroll = (): void => {
    frame = requestAnimationFrame(scroll);
    if (!last) {
      return;
    }
    const box = room.getBoundingClientRect();
    const was = [room.scrollLeft, room.scrollTop];
    room.scrollLeft += MOST * pull(last.at.x, box.left, box.right);
    room.scrollTop += MOST * pull(last.at.y, box.top, box.bottom);
    if (was[0] !== room.scrollLeft || was[1] !== room.scrollTop) {
      tell();
    }
  };
  const end = (): void => {
    cancelAnimationFrame(frame);
    last = null;
  };
  const stop = follow(event, room, {
    move: (dx, dy, now) => {
      if (locked || (!last && still(dx, dy))) {
        return;
      }
      if (!last) {
        frame = requestAnimationFrame(scroll);
      }
      last = { by: { x: dx, y: dy }, at: { x: now.clientX, y: now.clientY } };
      tell();
    },
    up: () => {
      const moved = !!last;
      end();
      up(moved);
    },
    cancel: () => {
      end();
      cancel();
    },
  });
  return () => {
    if (!last) {
      return false;
    }
    stop();
    end();
    cancel();
    return true;
  };
}
