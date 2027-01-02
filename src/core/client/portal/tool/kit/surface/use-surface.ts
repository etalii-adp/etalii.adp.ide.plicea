/* What the surface of a canvas does: its size, its scrolling and its zoom. */
import { type ComponentChildren, Fragment, type RefObject, h, render } from 'preact';
import { type Dispatch, type StateUpdater, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  OVER,
  ZOOM,
  besideNotes,
  isZoomed,
  laidOut,
  middle,
  movedOf,
  place,
  shiftsBack,
  shiftsTo,
  wholeOf,
  zoomAt,
  zoomsAt,
} from '../surface';

/* how long zooming onto a part of a diagram takes, in milliseconds */
const GLIDE = 320;

/* what Surface is drawn with (useSurface) */
export interface DrawnSurface {
  room: RefObject<HTMLDivElement | null>;
  redraw: Dispatch<StateUpdater<number>>;
  clear: { right: number; bottom: number } | null;
  next: RefObject<{ x: number; y: number; onX: number; onY: number } | 'opens' | null>;
  zoom: number;
  to: (level: number, x?: number, y?: number) => void;
  fit: () => void;
  of: string;
  ruled: boolean | undefined;
  menu: ((event: MouseEvent) => void) | undefined;
  band: ((elements: readonly string[], adds: boolean) => void) | undefined;
  unpick: () => void;
  stretch: ((factor: number, across: number) => number | undefined) | undefined;
  bar: ComponentChildren;
  children: ComponentChildren;
}

/* what Surface shows and what its events do, worked out before it is drawn */
export function useSurface({
  of,
  ruled,
  opens = middle,
  whole,
  menu,
  band,
  unpick,
  stretch,
  bar,
  children,
}: {
  of: string;
  /* what the diagram adds to the bar that zooms it, left of its buttons (as the button that animates moving) */
  bar?: ComponentChildren;
  ruled?: boolean;
  stretch?: (factor: number, across: number) => number | undefined;
  opens?: (surface: HTMLElement | null) => void;
  whole?: boolean;
  menu?: (event: MouseEvent) => void;
  band?: ((elements: readonly string[], adds: boolean) => void) | undefined;
  /* selects nothing: a click beside everything (besideEverything), locked or not */
  unpick: () => void;
  children: ComponentChildren;
}): DrawnSurface {
  const room = useRef<HTMLDivElement>(null);
  const [, redraw] = useState(0);
  const [clear, keep] = useState<{ right: number; bottom: number } | null>(null);
  /* what the next drawing has to put right: the point of the room that stays where it is, or the diagram opened anew */
  const next = useRef<{ x: number; y: number; onX: number; onY: number } | 'opens' | null>(null);
  const zoom = zoomAt(of) ?? 1;
  const to = (level: number, x?: number, y?: number): void => {
    const surface = room.current;
    const plane = surface?.querySelector('.dg');
    const now = Math.min(ZOOM.most, Math.max(ZOOM.least, level));
    if (!surface || !plane || now === zoom) {
      return;
    }
    const [box, on] = [surface.getBoundingClientRect(), plane.getBoundingClientRect()];
    const [at, down] = [x ?? box.left + surface.clientWidth / 2, y ?? box.top + surface.clientHeight / 2];
    /* the point of the page that stays where it is, and where on the diagram, as it is drawn, that point is */
    next.current = { x: at, y: down, onX: (at - on.left) / zoom, onY: (down - on.top) / zoom };
    zoomsAt(of, now);
    redraw(count => count + 1);
  };
  const fit = (): void => {
    const surface = room.current;
    const plane = surface?.querySelector<HTMLElement>('.dg');
    if (!surface || !plane) {
      return;
    }
    const [box, around] = [wholeOf(plane), getComputedStyle(surface)];
    /* while moving to the item is animated, everything is measured as large as the animation has it */
    const shown = zoom * (surface.getBoundingClientRect().width / surface.offsetWidth || 1);
    const ruler = surface.querySelector<HTMLElement>('.km-ruler')?.offsetHeight ?? 0;
    const wide = surface.clientWidth - Number.parseFloat(around.paddingLeft) - Number.parseFloat(around.paddingRight);
    const high =
      surface.clientHeight - Number.parseFloat(around.paddingTop) - Number.parseFloat(around.paddingBottom) - ruler;
    const level = Math.min(1, wide / (box.width / shown), high / (box.height / shown));
    next.current = 'opens';
    zoomsAt(of, Math.min(ZOOM.most, Math.max(ZOOM.least, Math.floor(level * 100) / 100)));
    redraw(count => count + 1);
  };
  /* A double click on a part of the diagram that says so (data-zoom-onto, as a wheel of a large diagram does) zooms
     onto that part: it glides to the middle of the room while the zoom glides to where the part fills most of it, each
     step drawn as a zoom around the point the part has reached. A double click on something in it that is pressed
     itself (a name, a button, a field) is that thing's own. */
  useEffect(() => {
    const surface = room.current;
    if (!surface) {
      return undefined;
    }
    let frame = 0;
    const onto = (event: MouseEvent): void => {
      /* the surface takes the presses on it for itself (a frame, a move), so a double click that follows is told of
         the surface, or of what it drew over the diagram meanwhile: what it was on is the first thing under the
         pointer that is a part to zoom onto or something that is pressed itself */
      const PRESSED = '[data-el], button, input, textarea';
      const under = [event.target, ...document.elementsFromPoint(event.clientX, event.clientY)].find(
        (one): one is Element =>
          one instanceof Element &&
          one !== surface &&
          surface.contains(one) &&
          !!one.closest(`[data-zoom-onto], ${PRESSED}`),
      );
      const part = under?.closest('[data-zoom-onto]');
      const plane = surface.querySelector('.dg');
      if (!part || !plane || under?.closest(PRESSED)) {
        return;
      }
      cancelAnimationFrame(frame);
      const from = Number(surface.dataset.zoom) || 1;
      const [box, on, at] = [
        surface.getBoundingClientRect(),
        plane.getBoundingClientRect(),
        part.getBoundingClientRect(),
      ];
      const level = Math.min(
        ZOOM.most,
        Math.max(
          ZOOM.least,
          from * Math.min((surface.clientWidth * 0.9) / at.width, (surface.clientHeight * 0.9) / at.height),
        ),
      );
      const start = { x: at.left + at.width / 2, y: at.top + at.height / 2 };
      const end = { x: box.left + surface.clientWidth / 2, y: box.top + surface.clientHeight / 2 };
      const [onX, onY] = [(start.x - on.left) / from, (start.y - on.top) / from];
      const lasts = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : GLIDE;
      const began = performance.now();
      const step = (now: number): void => {
        const done = lasts ? Math.min(1, Math.max(0, now - began) / lasts) : 1;
        const eased = 1 - (1 - done) ** 3;
        next.current = { x: start.x + (end.x - start.x) * eased, y: start.y + (end.y - start.y) * eased, onX, onY };
        zoomsAt(of, from * (level / from) ** eased);
        redraw(count => count + 1);
        if (done < 1) {
          frame = requestAnimationFrame(step);
        }
      };
      frame = requestAnimationFrame(step);
    };
    surface.addEventListener('dblclick', onto);
    return () => {
      cancelAnimationFrame(frame);
      surface.removeEventListener('dblclick', onto);
    };
  }, [of]);
  useLayoutEffect(() => {
    const surface = room.current;
    if (!surface) {
      return;
    }
    if (whole && !isZoomed(of) && surface.clientWidth && surface.querySelector('.dg')) {
      fit();
      return;
    }
    const held = next.current;
    next.current = null;
    if (held === 'opens') {
      delete surface.dataset.middle;
      shiftsBack(of);
      place(surface, of, zoom);
      opens(surface);
      const plane = surface.querySelector('.dg');
      if (plane) {
        shiftsTo(of, besideNotes(plane));
      }
    } else if (held) {
      const on = surface.querySelector('.dg')?.getBoundingClientRect();
      if (on) {
        const was = movedOf(of);
        shiftsTo(of, {
          x: was.x - (on.left + held.onX * zoom - held.x),
          y: was.y - (on.top + held.onY * zoom - held.y),
        });
      }
    } else {
      opens(surface);
    }
    place(surface, of, zoom);
    /* the bar stays off the ruler */
    const has = !!surface.querySelector('.dg');
    const right = surface.offsetWidth - surface.clientWidth;
    const bottom =
      surface.offsetHeight -
      surface.clientHeight +
      (surface.querySelector<HTMLElement>('.km-ruler')?.offsetHeight ?? 0);
    if (!has) {
      if (clear) {
        keep(null);
      }
    } else if (!clear || clear.right !== right || clear.bottom !== bottom) {
      keep({ right, bottom });
    }
  });
  return { room, redraw, clear, next, zoom, to, fit, of, ruled, menu, band, unpick, stretch, bar, children };
}

/* what Steady shows and what its events do, worked out before it is drawn */
export function useSteady({ children }: { children: ComponentChildren }): {
  children: ComponentChildren;
  at: RefObject<HTMLSpanElement | null>;
} {
  const at = useRef<HTMLSpanElement>(null);
  const box = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const over = document.getElementById(OVER);
    const room = at.current;
    if (!over || !room) {
      return;
    }
    const held = document.createElement('div');
    held.className = 'steady';
    over.append(held);
    box.current = held;
    const place = (): void => {
      const { left, top, width, height } = laidOut(room, over);
      /* where its room scrolls, as the pages of a PDF file do, it stays at the room's own top left and not at that of
         what is scrolled: a document that opens scrolled had it over the row above, or out of sight */
      const { scrollLeft = 0, scrollTop = 0 } = room.offsetParent ?? {};
      Object.assign(held.style, {
        left: `${left + scrollLeft}px`,
        top: `${top + scrollTop}px`,
        width: `${width}px`,
        height: `${height}px`,
      });
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(room);
    watch.observe(over);
    return () => {
      watch.disconnect();
      render(null, held);
      held.remove();
      box.current = null;
    };
  }, []);
  useLayoutEffect(() => {
    if (box.current) {
      render(h(Fragment, null, children), box.current);
    }
  });
  return { children, at };
}

/* What a part of a tool shows in an element of the page that is not the tool's, by its id: it is drawn there each time
   the tool is, and is gone with it. */
export function useShownIn(id: string, children: ComponentChildren): void {
  useLayoutEffect(() => {
    const place = document.getElementById(id);
    if (place) {
      render(h(Fragment, null, children), place);
    }
  });
  useLayoutEffect(
    () => () => {
      const place = document.getElementById(id);
      if (place) {
        render(null, place);
      }
    },
    [],
  );
}
