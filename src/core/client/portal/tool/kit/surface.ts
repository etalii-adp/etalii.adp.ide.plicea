/* What the template surface.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import { PLANE, ZOOM_STEP } from './controls/zoom';
import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import { menuAfterPress, movesFromAnywhere } from './controls/gestures';
import { spaceHeld } from './controls/select/held-select';
import { isTaken, still } from '../../drag';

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
const zoomed = new Map<string, number>();
/* how large a surface is drawn */
export const zoomAt = (key: string): number | undefined => zoomed.get(key);
/* keeps how large a surface is drawn */
export const zoomsAt = (key: string, value: number): void => void zoomed.set(key, value);
/* whether how large a surface is drawn was chosen */
export const isZoomed = (key: string): boolean => zoomed.has(key);

/* how far the surface is zoomed that something is drawn on, for what is not zoomed with the diagram, as a ruler */
export const Zoomed = createContext(1);

/* how far the diagram a part is drawn in is zoomed, for a part that is drawn as wide as the diagram is zoomed, as a ruler */
export const useZoom = (): number => useContext(Zoomed);

/* how far the plane of a diagram was dragged from where it opens, for as long as the page is there: a plane is not
   scrolled but moved, as the canvas of a level is, so that it goes as far as the pointer takes it, also where the
   whole diagram is in sight */
const shifts = new Map<string, { x: number; y: number }>();
/* keeps how far a surface is moved */
export const shiftsTo = (key: string, value: { x: number; y: number }): void => void shifts.set(key, value);
/* a surface is where it starts */
export const shiftsBack = (key: string): boolean => shifts.delete(key);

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

/* What all of a diagram takes of the page: its plane, and the notes that stand beside it (kit/notes). */
export function wholeOf(plane: Element): { left: number; top: number; width: number; height: number } {
  const boxes = [plane, ...plane.querySelectorAll('.nheld > .note')].map(one => one.getBoundingClientRect());
  const left = Math.min(...boxes.map(box => box.left));
  const top = Math.min(...boxes.map(box => box.top));
  return {
    left,
    top,
    width: Math.max(...boxes.map(box => box.right)) - left,
    height: Math.max(...boxes.map(box => box.bottom)) - top,
  };
}
/* How far the plane of a diagram is moved for all of it, with its notes, to be where the plane alone is otherwise. */
export function besideNotes(plane: Element): { x: number; y: number } {
  const [on, whole] = [plane.getBoundingClientRect(), wholeOf(plane)];
  return {
    x: on.left + on.width / 2 - (whole.left + whole.width / 2),
    y: on.top + on.height / 2 - (whole.top + whole.height / 2),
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
