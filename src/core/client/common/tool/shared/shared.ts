/* What the template shared.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { RefObject } from 'preact';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import { PLANE, ZOOM_STEP } from './zoom';
import { createContext, type ComponentChildren } from 'preact';
import { useContext, useRef, useState, useLayoutEffect } from 'preact/hooks';
import { movesFromAnywhere, menuAfterPress } from './gestures';
import { spaceHeld } from './select';
import { isTaken, still } from '../../drag';
import { render } from 'preact';

/* Where the parts that stay where they are while the document area tweens are drawn: over the document area, and over
   the picture of what showed in a tween (.doc-over, in the shell). */
export const OVER = 'doc-over';

/* where a room is, from the top left of what the steady parts are drawn in, as laid out and not as a tween moves it:
   the offsets of the page leave out every transform, so a room that is zoomed into or panned to is measured where it
   will be once the tween is over */
export function laidOut(
  room: HTMLElement,
  over: HTMLElement,
): { left: number; top: number; width: number; height: number } {
  let [left, top] = [0, 0];
  let at: HTMLElement | null = room;
  const to = over.offsetParent;
  while (at && at !== to) {
    left += at.offsetLeft;
    top += at.offsetTop;
    const up: Element | null = at.offsetParent;
    if (up instanceof HTMLElement && up !== to) {
      [left, top] = [left - up.scrollLeft, top - up.scrollTop];
    }
    at = up instanceof HTMLElement ? up : null;
  }
  return {
    left: left - over.offsetLeft,
    top: top - over.offsetTop,
    width: room.offsetWidth,
    height: room.offsetHeight,
  };
}

/* Where a room is over the document area, as Steady lays what it holds: from the top left of what the steady parts are
   drawn in, without what a tween does; nothing where the page has no such place. */
export function placeOver(room: HTMLElement): { left: number; top: number; width: number; height: number } | null {
  const over = document.getElementById(OVER);
  return over ? laidOut(room, over) : null;
}

/* What the surface of a diagram has as its ref: a diagram that is larger than its surface opens with its middle in the
   middle of the surface, and stays where a person scrolls it to after that. */
export const middle = (surface: HTMLElement | null): void => {
  if (!surface || surface.dataset.middle) {
    return;
  }
  surface.dataset.middle = '1';
  surface.scrollLeft = (surface.scrollWidth - surface.clientWidth) / 2;
  surface.scrollTop = (surface.scrollHeight - surface.clientHeight) / 2;
};

/* how far a diagram is zoomed: no further out or in than this, and a step of the buttons; the wheel zooms as it does
   on the canvas of a level (zoom.ts) */
export const ZOOM = { least: PLANE.least, most: PLANE.most, step: ZOOM_STEP };

/* how far the diagram of an item was zoomed, for as long as the page is there */
export const zoomed = new Map<string, number>();

/* how far the surface is zoomed that something is drawn on, for what is not zoomed with the diagram, as a ruler */
export const Zoomed = createContext(1);

/* how far the diagram a part is drawn in is zoomed, for a part that is drawn as wide as the diagram is zoomed, as a ruler */
export const useZoom = (): number => useContext(Zoomed);

/* how far the plane of a diagram was dragged from where it opens, for as long as the page is there: a plane is not
   scrolled but moved, as the canvas of a level is, so that it goes as far as the pointer takes it, also where the
   whole diagram is in sight */
export const shifts = new Map<string, { x: number; y: number }>();

export const movedOf = (of: string): { x: number; y: number } => shifts.get(of) ?? { x: 0, y: 0 };

export const shifted = (of: string): string => `${movedOf(of).x}px ${movedOf(of).y}px`;

/* how far apart the dots of the grid are on a plane that is not zoomed, as on the canvas of a level */
export const GRID = 24;

/* Puts the plane of a surface where it was dragged to, and what goes with it. The dots of the grid lie on the plane,
   as those of the canvas of a level do: they go along with the diagram where it is dragged, and are as far apart as
   the zoom makes them. A ruler of time goes along across, and stays at the bottom of the room. */
export function place(surface: HTMLElement, of: string, zoom: number): void {
  const plane = surface.querySelector<HTMLElement>(':scope > .pl');
  if (plane) {
    plane.style.translate = shifted(of);
  }
  const ruler = surface.querySelector<HTMLElement>('.km-ruler');
  if (ruler) {
    ruler.style.translate = `0 ${-movedOf(of).y}px`;
  }
  const diagram = surface.querySelector<HTMLElement>('.dg');
  if (!diagram) {
    return;
  }
  const [box, on] = [surface.getBoundingClientRect(), diagram.getBoundingClientRect()];
  surface.style.backgroundSize = `${GRID * zoom}px ${GRID * zoom}px`;
  surface.style.backgroundPosition = `${on.left - box.left}px ${on.top - box.top}px`;
}

/* The place of the diagram of a surface that is in the middle of the surface, as far as the diagram is drawn and not
   as it is zoomed, and how far it is zoomed: what a collaboration tells the others of where a person looks. */
export function middleOf(surface: HTMLElement): { x: number; y: number; zoom: number } | undefined {
  const diagram = surface.querySelector<HTMLElement>('.dg');
  if (!diagram) {
    return undefined;
  }
  const zoom = Number(surface.dataset.zoom) || 1;
  const [box, on] = [surface.getBoundingClientRect(), diagram.getBoundingClientRect()];
  return {
    x: (box.left + surface.clientWidth / 2 - on.left) / zoom,
    y: (box.top + surface.clientHeight / 2 - on.top) / zoom,
    zoom,
  };
}

/* Moves the plane of a surface so that a place of its diagram is in the middle of the surface, at the zoom it has: as
   a page that follows another in a collaboration looks where the other does. */
export function showMiddle(surface: HTMLElement, of: string, at: { x: number; y: number }): void {
  const now = middleOf(surface);
  if (!now) {
    return;
  }
  const was = movedOf(of);
  shifts.set(of, { x: was.x + (now.x - at.x) * now.zoom, y: was.y + (now.y - at.y) * now.zoom });
  place(surface, of, now.zoom);
}

/* The event an element of a document is sent before it is brought into view (intoView): a tool that moves its own
   plane, as Scribbles does, takes it (preventDefault) and shows the element itself. An element of a document that
   another document can name, as a linked item, says so with data-item, its id. */
export const REVEAL = 'adp-reveal';

/* Brings an element of a document into view, where it is not in the middle half of the room it is shown in already, as
   far across and down: on a surface the plane is moved so that its middle is in the middle of the room, and anywhere
   else it is scrolled there. */
export function intoView(element: HTMLElement): void {
  const surface = element.closest<HTMLElement>('.surf');
  const room = surface ?? scrollerOf(element);
  const box = room ? room.getBoundingClientRect() : new DOMRect(0, 0, innerWidth, innerHeight);
  const at = element.getBoundingClientRect();
  const [wide, high] = room ? [room.clientWidth, room.clientHeight] : [box.width, box.height];
  const inMiddle =
    at.left >= box.left + wide / 4 &&
    at.right <= box.left + (wide * 3) / 4 &&
    at.top >= box.top + high / 4 &&
    at.bottom <= box.top + (high * 3) / 4;
  if (inMiddle) {
    return;
  }
  const of = surface?.dataset.of;
  if (!surface || !of) {
    element.scrollIntoView({ block: 'center', inline: 'center' });
    return;
  }
  /* The plane of a surface is moved, as a person drags it: where the surface was scrolled, as a diagram larger than it
     opens with its middle in the middle, that is made a move of the plane first, so that the plane goes as far as it
     has to, also past the end of the diagram. */
  const dx = box.left + surface.clientWidth / 2 - (at.left + at.width / 2);
  const dy = box.top + surface.clientHeight / 2 - (at.top + at.height / 2);
  const was = movedOf(of);
  shifts.set(of, { x: was.x - surface.scrollLeft + dx, y: was.y - surface.scrollTop + dy });
  surface.scrollLeft = 0;
  surface.scrollTop = 0;
  place(surface, of, Number(surface.dataset.zoom) || 1);
}

/* the nearest element above one that scrolls */
function scrollerOf(element: HTMLElement): HTMLElement | null {
  for (let up = element.parentElement; up; up = up.parentElement) {
    const style = getComputedStyle(up);
    if (/(auto|scroll)/.test(style.overflowY + style.overflowX)) {
      return up;
    }
  }
  return null;
}

/* Drags the plane of a surface along with the pointer: a press that moves further than a click does moves the plane
   by as much, and the click that letting go would give is not one. A field takes the pointer itself, and so does an
   element of the diagram that is dragged to another place. The button that moves the canvas (gestures.ts) moves it from
   anywhere, and a click of the right button that did not move opens the menu still. */
export function pan(event: PointerEvent, surface: HTMLElement, of: string): void {
  if (movesFromAnywhere(event, spaceHeld())) {
    event.preventDefault();
  } else if (event.button !== 0 || isTaken(event) || (event.target as Element).closest('input,textarea,select')) {
    return;
  }
  const [x, y] = [event.clientX, event.clientY];
  const from = movedOf(of);
  let panning = false;
  const menu = menuAfterPress(event);
  const move = (moved: PointerEvent): void => {
    const [dx, dy] = [moved.clientX - x, moved.clientY - y];
    if (!panning) {
      if (still(dx, dy)) {
        return;
      }
      panning = true;
      surface.setPointerCapture(event.pointerId);
      surface.classList.add('panning');
    }
    shifts.set(of, { x: from.x + dx, y: from.y + dy });
    place(surface, of, Number(surface.dataset.zoom) || 1);
  };
  const up = (): void => {
    surface.removeEventListener('pointermove', move);
    surface.removeEventListener('pointerup', up);
    surface.removeEventListener('pointercancel', up);
    menu(panning);
    if (!panning) {
      return;
    }
    surface.classList.remove('panning');
    /* the click after a drag is not a click on what the pointer was let go over */
    const swallow = (click: Event): void => {
      click.stopPropagation();
    };
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => {
      window.removeEventListener('click', swallow, { capture: true });
    }, 0);
  };
  surface.addEventListener('pointermove', move);
  surface.addEventListener('pointerup', up);
  surface.addEventListener('pointercancel', up);
}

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
  const zoom = zoomed.get(of) ?? 1;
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
    zoomed.set(of, now);
    redraw(count => count + 1);
  };
  const fit = (): void => {
    const surface = room.current;
    const plane = surface?.querySelector<HTMLElement>('.dg');
    if (!surface || !plane) {
      return;
    }
    const [box, around] = [plane.getBoundingClientRect(), getComputedStyle(surface)];
    /* while moving to the item is animated, everything is measured as large as the animation has it */
    const shown = zoom * (surface.getBoundingClientRect().width / surface.offsetWidth || 1);
    const ruler = surface.querySelector<HTMLElement>('.km-ruler')?.offsetHeight ?? 0;
    const wide = surface.clientWidth - Number.parseFloat(around.paddingLeft) - Number.parseFloat(around.paddingRight);
    const high =
      surface.clientHeight - Number.parseFloat(around.paddingTop) - Number.parseFloat(around.paddingBottom) - ruler;
    const level = Math.min(1, wide / (box.width / shown), high / (box.height / shown));
    next.current = 'opens';
    zoomed.set(of, Math.min(ZOOM.most, Math.max(ZOOM.least, Math.floor(level * 100) / 100)));
    redraw(count => count + 1);
  };
  useLayoutEffect(() => {
    const surface = room.current;
    if (!surface) {
      return;
    }
    if (whole && !zoomed.has(of) && surface.clientWidth && surface.querySelector('.dg')) {
      fit();
      return;
    }
    const held = next.current;
    next.current = null;
    if (held === 'opens') {
      delete surface.dataset.middle;
      shifts.delete(of);
      place(surface, of, zoom);
      opens(surface);
    } else if (held) {
      const on = surface.querySelector('.dg')?.getBoundingClientRect();
      if (on) {
        const was = movedOf(of);
        shifts.set(of, {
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
  box: RefObject<HTMLDivElement | null>;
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
  return { children, at, box };
}
