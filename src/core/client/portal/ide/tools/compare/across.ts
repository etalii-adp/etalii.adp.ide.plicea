/* What the template across.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */

/* what a line of text is in: an element of the class tx, whose text is in a span of its own that is moved across */
import type { RefObject } from 'preact';
import { useRef, useLayoutEffect } from 'preact/hooks';

const LINES = '.tx > .ac';

/* the scrollbars that were put where the texts of their group are */
const placed = new WeakSet<HTMLElement>();

/* how far the texts of a group are moved across, kept on the element they are all in as --across */
export function moveTo(room: HTMLElement, group: string, left: number, from?: HTMLElement): void {
  room.style.setProperty('--across', `${left}px`);
  for (const bar of room.querySelectorAll<HTMLElement>(`.ac-bar[data-across="${group}"]`)) {
    if (bar !== from && bar.scrollLeft !== left) {
      bar.scrollLeft = left;
    }
    placed.add(bar);
  }
}

/* How far the texts of a group are to be moved across when they are drawn again. A scrollbar says that it was moved
   only with the next frame: one that stands elsewhere than it was put was moved by a person just before, and is
   followed rather than put back. One at its start says nothing, as a document that was away has it there. */
function leftOf(room: HTMLElement, group: string): number {
  const kept = Number.parseFloat(room.style.getPropertyValue('--across')) || 0;
  const bars = [...room.querySelectorAll<HTMLElement>(`.ac-bar[data-across="${group}"]`)];
  const moved = bars.find(bar => placed.has(bar) && bar.scrollLeft > 0 && Math.abs(bar.scrollLeft - kept) > 1);
  return moved ? moved.scrollLeft : kept;
}

/* the widest a line of the group is past the side it is shown in, in pixels: 0 where every line fits */
export function overflowOf(room: HTMLElement): number {
  let most = 0;
  for (const text of room.querySelectorAll<HTMLElement>(LINES)) {
    const side = text.parentElement as HTMLElement;
    const style = getComputedStyle(side);
    const space = side.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
    most = Math.max(most, text.offsetWidth - space);
  }
  return Math.max(0, Math.ceil(most));
}

/* Moves the texts of the room by the wheel, where it turns sideways or with Shift: the scrollbars follow. */
export function wheel(event: WheelEvent, room: HTMLElement, group: string): void {
  const by = event.deltaX || (event.shiftKey ? event.deltaY : 0);
  const bar = room.querySelector<HTMLElement>(`.ac-bar[data-across="${group}"]`);
  if (!by || !bar || bar.scrollWidth <= bar.clientWidth) {
    return;
  }
  event.preventDefault();
  const left = Math.max(0, Math.min(bar.scrollWidth - bar.clientWidth, bar.scrollLeft + by));
  moveTo(room, group, left);
}

/* what Across shows and what its events do, worked out before it is drawn */
export function useAcross({ group, room }: { group: string; room: string }): {
  bar: RefObject<HTMLDivElement | null>;
  wide: RefObject<HTMLDivElement | null>;
  group: string;
  room: string;
} {
  const bar = useRef<HTMLDivElement>(null);
  const wide = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const own = bar.current;
    const inner = wide.current;
    const around = own?.closest<HTMLElement>(room);
    if (!own || !inner || !around) {
      return;
    }
    const left = leftOf(around, group);
    inner.style.width = `${own.clientWidth + overflowOf(around)}px`;
    const most = Math.max(0, inner.offsetWidth - own.clientWidth);
    moveTo(around, group, Math.min(left, most));
    /* the first scrollbar of the group takes the wheel for all of them */
    if (around.querySelector(`.ac-bar[data-across="${group}"]`) !== own) {
      return;
    }
    const turned = (event: WheelEvent): void => {
      wheel(event, around, group);
    };
    around.addEventListener('wheel', turned, { passive: false });
    return () => {
      around.removeEventListener('wheel', turned);
    };
  });
  return { bar, wide, group, room };
}
