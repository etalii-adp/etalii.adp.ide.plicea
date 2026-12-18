/* Horizontal scrollbars for texts that are shown side by side, as the difference viewer and the panes of a merge show
   them: a line that is wider than its side is cut there, and a scrollbar under each side moves the text of every side
   across together, as far as the widest line needs. A scrollbar of one group moves the others with it, and a wheel
   that turns sideways over the texts, or with Shift, moves them all as well. */
import type { VNode } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { moveTo, overflowOf, wheel } from './across';

/* The scrollbar under one side. group names the scrollbars that go together; room is the selector of the element the
   texts and all scrollbars of the group are in, which is found from the scrollbar up. */
export const Across = ({ group, room }: { group: string; room: string }): VNode => {
  const bar = useRef<HTMLDivElement>(null);
  const wide = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const own = bar.current;
    const inner = wide.current;
    const around = own?.closest<HTMLElement>(room);
    if (!own || !inner || !around) return;
    inner.style.width = `${own.clientWidth + overflowOf(around)}px`;
    const left = parseFloat(around.style.getPropertyValue('--across')) || 0;
    const most = Math.max(0, inner.offsetWidth - own.clientWidth);
    moveTo(around, group, Math.min(left, most));
    /* the first scrollbar of the group takes the wheel for all of them */
    if (around.querySelector(`.ac-bar[data-across="${group}"]`) !== own) return;
    const turned = (event: WheelEvent): void => wheel(event, around, group);
    around.addEventListener('wheel', turned, { passive: false });
    return () => around.removeEventListener('wheel', turned);
  });
  return (
    <div
      class="ac-bar"
      ref={bar}
      data-across={group}
      onScroll={event => {
        const own = event.currentTarget;
        const around = own.closest<HTMLElement>(room);
        if (around) moveTo(around, group, own.scrollLeft, own);
      }}
    >
      <div ref={wide} />
    </div>
  );
};
