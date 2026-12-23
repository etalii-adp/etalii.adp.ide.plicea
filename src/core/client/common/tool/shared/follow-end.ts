/* What grows at its end, as the output of a build or what a program wrote, keeps its last line in view the way a
   console does: each time something is added, what scrolls is moved to its end, unless the person scrolled back to read
   what came before; it follows again once they scrolled to the end. */
import type { RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

/* how far from its end, in pixels, what scrolls still counts as at its end: a zoomed page scrolls in fractions */
const NEAR = 4;

/** Whether what scrolls shows its end. */
export const atEnd = (scroller: {
  readonly scrollTop: number;
  readonly scrollHeight: number;
  readonly clientHeight: number;
}): boolean => scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <= NEAR;

/** Keeps the end of what scrolls in view while it grows; held is what it shows, as its lines, which is another each
    time one is added. The answer is what the element that scrolls is given: its ref, and what it does when it is
    scrolled. */
export function useFollowEnd<T extends HTMLElement>(held: unknown): { ref: RefObject<T | null>; onScroll: () => void } {
  const ref = useRef<T>(null);
  const follows = useRef(true);
  useLayoutEffect(() => {
    const scroller = ref.current;
    if (!scroller) {
      return;
    }
    /* what was taken away and begins again, as the output of a next build, is followed again: it fits, so nothing
       tells that it was scrolled */
    if (scroller.scrollHeight <= scroller.clientHeight) {
      follows.current = true;
    }
    if (follows.current) {
      scroller.scrollTop = scroller.scrollHeight;
    }
  }, [held]);
  return {
    ref,
    onScroll: () => {
      if (ref.current) {
        follows.current = atEnd(ref.current);
      }
    },
  };
}
