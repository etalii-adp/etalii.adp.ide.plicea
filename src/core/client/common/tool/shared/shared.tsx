/* What the tools of the document area share in how they look: what a tool shows beside the breadcrumbs, the field that
   searches what shows, the header of a level, the bar that zooms, the surface of a diagram, which is zoomed and fitted,
   the parts of a table of rows, and the arrowhead of a diagram. */
import { createContext, render, type ComponentChildren, type VNode } from 'preact';
import { useContext, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ico } from '../../symbols';
import { isTaken, still } from '../../drag';
import { PLANE, ZOOM_STEP } from './zoom';
import { besideEverything, drawBand, spaceHeld } from './select.tsx';
import { framesOnEmpty, menuAfterPress, movesFromAnywhere, wheelTurn } from './gestures';

/* What a tool shows beside the breadcrumbs, at their right: a switch, a button or a legend. It is drawn there for as
   long as the tool shows, and is gone with it. Nothing in it is higher than the breadcrumbs are. */
export const Side = ({ children }: { children: ComponentChildren }): null => {
  useLayoutEffect(() => {
    const side = document.getElementById('crumb-side');
    if (side) render(<>{children}</>, side);
  });
  useLayoutEffect(
    () => () => {
      const side = document.getElementById('crumb-side');
      if (side) render(null, side);
    },
    [],
  );
  return null;
};

/* The field that searches what shows, with its icon before it: find gets what is typed, as it is typed. It is as high
   as the switch at the right of the tabs, so it fits the row of the breadcrumbs. */
export const Search = ({
  value,
  find,
  label,
}: {
  value: string;
  find: (value: string) => void;
  label: string;
}): VNode => (
  <label class="find">
    {ico('search')}
    <input
      autocomplete="off"
      class="in"
      placeholder="Search"
      aria-label={label}
      value={value}
      onInput={event => find(event.currentTarget.value)}
    />
  </label>
);

/* Where the parts that stay where they are while the document area tweens are drawn: over the document area, and over
   the picture of what showed in a tween (.doc-over, in the shell). */
const OVER = 'doc-over';
/* where a room is, from the top left of what the steady parts are drawn in, as laid out and not as a tween moves it:
   the offsets of the page leave out every transform, so a room that is zoomed into or panned to is measured where it
   will be once the tween is over */
function laidOut(room: HTMLElement, over: HTMLElement): { left: number; top: number; width: number; height: number } {
  let [left, top] = [0, 0];
  let at: HTMLElement | null = room;
  const to = over.offsetParent;
  while (at && at !== to) {
    left += at.offsetLeft;
    top += at.offsetTop;
    const up: Element | null = at.offsetParent;
    if (up instanceof HTMLElement && up !== to) [left, top] = [left - up.scrollLeft, top - up.scrollTop];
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

/* What stays where it is while the document area tweens, the same for a canvas, a diagram, a map and a drawing: it is
   drawn where it belongs, at the place and the size of the room it would be drawn in, but over the document area and
   out of what a tween zooms, pans and fades, as the controls of the canvas of a level are. Where the page has no such
   place it is drawn where it is. */
export const Steady = ({ children }: { children: ComponentChildren }): VNode => {
  const at = useRef<HTMLSpanElement>(null);
  const box = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const over = document.getElementById(OVER);
    const room = at.current;
    if (!over || !room) return;
    const held = document.createElement('div');
    held.className = 'steady';
    over.append(held);
    box.current = held;
    const place = (): void => {
      const { left, top, width, height } = laidOut(room, over);
      Object.assign(held.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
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
    if (box.current) render(<>{children}</>, box.current);
  });
  return document.getElementById(OVER) ? (
    <span class="steady-at" ref={at} aria-hidden="true" />
  ) : (
    <>
      <span ref={at} hidden />
      {children}
    </>
  );
};

/* The header at the top left of a canvas, a diagram, a map and a drawing, the same on every one: the button that leads
   a level higher, and nothing else, as the name of what shows is in the tab and the crumbs already. up is what that
   button does; without it there is nothing higher, and the button says so. It stays where it is while the document
   area tweens. */
export const LevelHead = ({ up }: { up?: (() => void) | undefined }): VNode => (
  <Steady>
    <div class="cv-tl">
      <button class="ib" id="cv-up" title="Up one level" disabled={!up} onClick={up}>
        {ico('up')}
      </button>
    </div>
  </Steady>
);

/* What the surface of a diagram has as its ref: a diagram that is larger than its surface opens with its middle in the
   middle of the surface, and stays where a person scrolls it to after that. */
export const middle = (surface: HTMLElement | null): void => {
  if (!surface || surface.dataset.middle) return;
  surface.dataset.middle = '1';
  surface.scrollLeft = (surface.scrollWidth - surface.clientWidth) / 2;
  surface.scrollTop = (surface.scrollHeight - surface.clientHeight) / 2;
};

/* The bar at the bottom right of what is zoomed: a canvas, a diagram, a map. Its buttons zoom out and in, each only
   while there is further to go, and Fit shows everything. says is how far it is zoomed, where that is a number a
   person reads; id is what its buttons are called by, and clear is how far it stays from the right and the bottom of
   its room, as over a ruler. What a page adds to the bar goes before the buttons. It stays where it is while the
   document area tweens. */
export const ZoomBar = ({
  id,
  out,
  into,
  fit,
  says,
  fits,
  clear,
  children,
}: {
  id: string;
  out?: () => void;
  into?: () => void;
  fit: () => void;
  says?: string;
  fits?: string;
  clear?: { right: number; bottom: number };
  children?: ComponentChildren;
}): VNode => (
  <Steady>
    <div class="cv-br" style={clear ? `right:${10 + clear.right}px;bottom:${10 + clear.bottom}px` : undefined}>
      {children}
      <button class="ib" id={`${id}-out`} title="Zoom out" disabled={!out} onClick={out}>
        {ico('minus')}
      </button>
      {says === undefined ? (
        ''
      ) : (
        <span class="zl" id={`${id}-z`}>
          {says}
        </span>
      )}
      <button class="ib" id={`${id}-in`} title="Zoom in" disabled={!into} onClick={into}>
        {ico('plus')}
      </button>
      <button class="tbtn" style="height:24px" id={`${id}-fit`} title={fits} onClick={fit}>
        Fit
      </button>
    </div>
  </Steady>
);

/* how far a diagram is zoomed: no further out or in than this, and a step of the buttons; the wheel zooms as it does
   on the canvas of a level (zoom.ts) */
const ZOOM = { least: PLANE.least, most: PLANE.most, step: ZOOM_STEP };
/* how far the diagram of an item was zoomed, for as long as the page is there */
const zoomed = new Map<string, number>();
/* how far the surface is zoomed that something is drawn on, for what is not zoomed with the diagram, as a ruler */
const Zoomed = createContext(1);
/* how far the diagram a part is drawn in is zoomed, for a part that is drawn as wide as the diagram is zoomed, as a ruler */
export const useZoom = (): number => useContext(Zoomed);

/* how far the plane of a diagram was dragged from where it opens, for as long as the page is there: a plane is not
   scrolled but moved, as the canvas of a level is, so that it goes as far as the pointer takes it, also where the
   whole diagram is in sight */
const shifts = new Map<string, { x: number; y: number }>();
const movedOf = (of: string): { x: number; y: number } => shifts.get(of) ?? { x: 0, y: 0 };
const shifted = (of: string): string => `${movedOf(of).x}px ${movedOf(of).y}px`;
/* how far apart the dots of the grid are on a plane that is not zoomed, as on the canvas of a level */
export const GRID = 24;
/* Puts the plane of a surface where it was dragged to, and what goes with it. The dots of the grid lie on the plane,
   as those of the canvas of a level do: they go along with the diagram where it is dragged, and are as far apart as
   the zoom makes them. A ruler of time goes along across, and stays at the bottom of the room. */
function place(surface: HTMLElement, of: string, zoom: number): void {
  const plane = surface.querySelector<HTMLElement>(':scope > .pl');
  if (plane) plane.style.translate = shifted(of);
  const ruler = surface.querySelector<HTMLElement>('.km-ruler');
  if (ruler) ruler.style.translate = `0 ${-movedOf(of).y}px`;
  const diagram = surface.querySelector<HTMLElement>('.dg');
  if (!diagram) return;
  const [box, on] = [surface.getBoundingClientRect(), diagram.getBoundingClientRect()];
  surface.style.backgroundSize = `${GRID * zoom}px ${GRID * zoom}px`;
  surface.style.backgroundPosition = `${on.left - box.left}px ${on.top - box.top}px`;
}
/* The place of the diagram of a surface that is in the middle of the surface, as far as the diagram is drawn and not
   as it is zoomed, and how far it is zoomed: what a collaboration tells the others of where a person looks. */
export function middleOf(surface: HTMLElement): { x: number; y: number; zoom: number } | undefined {
  const diagram = surface.querySelector<HTMLElement>('.dg');
  if (!diagram) return undefined;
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
  if (!now) return;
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
  if (inMiddle) return;
  const of = surface?.dataset.of;
  if (!surface || !of) return element.scrollIntoView({ block: 'center', inline: 'center' });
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
    if (/(auto|scroll)/.test(style.overflowY + style.overflowX)) return up;
  }
  return null;
}
/* Drags the plane of a surface along with the pointer: a press that moves further than a click does moves the plane
   by as much, and the click that letting go would give is not one. A field takes the pointer itself, and so does an
   element of the diagram that is dragged to another place. The button that moves the canvas (gestures.ts) moves it from
   anywhere, and a click of the right button that did not move opens the menu still. */
function pan(event: PointerEvent, surface: HTMLElement, of: string): void {
  if (movesFromAnywhere(event, spaceHeld())) event.preventDefault();
  else if (event.button !== 0 || isTaken(event) || (event.target as Element).closest('input,textarea,select')) return;
  const [x, y] = [event.clientX, event.clientY];
  const from = movedOf(of);
  let panning = false;
  const menu = menuAfterPress(event);
  const move = (moved: PointerEvent): void => {
    const [dx, dy] = [moved.clientX - x, moved.clientY - y];
    if (!panning) {
      if (still(dx, dy)) return;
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
    if (!panning) return;
    surface.classList.remove('panning');
    /* the click after a drag is not a click on what the pointer was let go over */
    const swallow = (click: Event): void => click.stopPropagation();
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
  };
  surface.addEventListener('pointermove', move);
  surface.addEventListener('pointerup', up);
  surface.addEventListener('pointercancel', up);
}

/* The surface of a diagram: a plane without an edge, with the dots of the grid on it and the bar that zooms it at the
   bottom right, moved and zoomed as the canvas of a level is, by the mouse as on every canvas (gestures.ts, set on the
   Canvas page of the Settings dialog). The wheel zooms around the pointer or moves the plane, the plane is dragged
   along by the button that moves the canvas from anywhere, and by the left button from anywhere on it that does not
   take the pointer itself (a press that hardly moves stays a click), the buttons zoom around the middle of the room,
   and Fit makes the whole diagram show, no larger than it is drawn. of is the item the diagram is of, which keeps how
   far it was zoomed and moved; a diagram over time (ruled) has its ruler at the bottom of the room, and the bar stays
   over it. opens is where the diagram shows at first and after Fit: with its middle in the middle. Without a diagram
   there is nothing to zoom, and no bar. menu is the context menu of the diagram as a whole, beside the diagram as well
   as on it; it is given the click wherever on the surface it is, and passes over an element that has a menu of its
   own. With band a left drag from the empty surface draws a frame instead (or with Shift held, where a left drag moves
   the canvas), which selects the elements it touches (select.tsx), and a click there selects nothing; Space held moves
   the plane then. With stretch the diagram has a wheel gesture of its own (Ctrl and the wheel, or Alt where the wheel
   moves the plane): it is handed the factor and where across the plane the pointer is, in the units of the plane, and
   answers where that place is across once it is drawn again, so that it stays under the pointer, or nothing where it
   did not change. */
export const Surface = ({
  of,
  ruled,
  opens = middle,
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
  menu?: (event: MouseEvent) => void;
  band?: ((elements: readonly string[], adds: boolean) => void) | undefined;
  /* selects nothing: a click beside everything (besideEverything), locked or not */
  unpick: () => void;
  children: ComponentChildren;
}): VNode => {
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
    if (!surface || !plane || now === zoom) return;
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
    if (!surface || !plane) return;
    const [box, around] = [plane.getBoundingClientRect(), getComputedStyle(surface)];
    const ruler = surface.querySelector<HTMLElement>('.km-ruler')?.offsetHeight ?? 0;
    const wide = surface.clientWidth - parseFloat(around.paddingLeft) - parseFloat(around.paddingRight);
    const high = surface.clientHeight - parseFloat(around.paddingTop) - parseFloat(around.paddingBottom) - ruler;
    const level = Math.min(1, wide / (box.width / zoom), high / (box.height / zoom));
    next.current = 'opens';
    zoomed.set(of, Math.min(ZOOM.most, Math.max(ZOOM.least, Math.floor(level * 100) / 100)));
    redraw(count => count + 1);
  };
  useLayoutEffect(() => {
    const surface = room.current;
    if (!surface) return;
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
    } else opens(surface);
    place(surface, of, zoom);
    /* the bar stays off the ruler */
    const has = !!surface.querySelector('.dg');
    const right = surface.offsetWidth - surface.clientWidth;
    const bottom =
      surface.offsetHeight -
      surface.clientHeight +
      (surface.querySelector<HTMLElement>('.km-ruler')?.offsetHeight ?? 0);
    if (!has) {
      if (clear) keep(null);
    } else if (!clear || clear.right !== right || clear.bottom !== bottom) keep({ right, bottom });
  });
  return (
    <>
      <div
        class={'surf pans' + (ruled ? ' km-ruled' : '') + (band ? ' bands' : '')}
        ref={room}
        data-zoom={zoom}
        data-of={of}
        style={`--zoom:${zoom}`}
        onWheel={event => {
          /* the text of a field scrolls by itself */
          if ((event.target as Element).closest('textarea')) return;
          event.preventDefault();
          const turn = wheelTurn(event, !!stretch);
          if (turn.does === 'move') {
            const surface = room.current;
            if (!surface) return;
            const was = movedOf(of);
            shifts.set(of, { x: was.x + turn.dx, y: was.y + turn.dy });
            place(surface, of, zoom);
            return;
          }
          const plane = stretch && turn.does === 'own' && room.current?.querySelector('.dg');
          if (plane) {
            const on = plane.getBoundingClientRect();
            const across = stretch(turn.factor, (event.clientX - on.left) / zoom);
            if (across === undefined) return;
            /* the place under the pointer stays there, across as the diagram answers and down as it was */
            next.current = { x: event.clientX, y: event.clientY, onX: across, onY: (event.clientY - on.top) / zoom };
            redraw(count => count + 1);
            return;
          }
          to(zoom * turn.factor, event.clientX, event.clientY);
        }}
        tabIndex={-1}
        onPointerDown={event => {
          const surface = event.currentTarget;
          /* the keys of the diagram are heard once it was pressed on, beside what is pressed that has the focus */
          if (!(event.target as Element).closest('input,textarea,select,[contenteditable]'))
            surface.focus({ preventScroll: true });
          if (!isTaken(event)) besideEverything(event, unpick);
          if (
            band &&
            framesOnEmpty(event, spaceHeld()) &&
            !isTaken(event) &&
            !(event.target as Element).closest('input,textarea,select')
          )
            drawBand(
              event,
              surface,
              () => surface.querySelector('.dg'),
              (found, adds) => band(found, adds),
            );
          else pan(event, surface, of);
        }}
        onContextMenu={event => {
          /* the page has already kept the browser's own menu away; menu passes over what has a menu of its own */
          if (!menu) return;
          event.preventDefault();
          menu(event);
        }}
      >
        <Zoomed.Provider value={zoom}>
          <div class="pl" style={{ translate: shifted(of) }}>
            {children}
          </div>
        </Zoomed.Provider>
      </div>
      {clear ? (
        <ZoomBar
          id="dg"
          out={zoom > ZOOM.least ? () => to(zoom / ZOOM.step) : undefined}
          into={zoom < ZOOM.most ? () => to(zoom * ZOOM.step) : undefined}
          fit={fit}
          says={`${Math.round(zoom * 100)}%`}
          fits="Show the whole diagram"
          clear={clear}
        >
          {bar}
        </ZoomBar>
      ) : (
        ''
      )}
    </>
  );
};

/* The parts of a designer that edits a table of rows, where a row is named by its place. mark is how the designer tells
   the controls of a row apart. */
/* the box that says whether a row is required */
export const Required = ({
  at,
  mark,
  on,
  locked,
  change,
}: {
  at: number;
  mark: Record<string, string>;
  on: boolean;
  locked: boolean;
  change: (at: number, on: boolean) => void;
}): VNode => (
  <input
    type="checkbox"
    data-i={at}
    {...mark}
    aria-label="Required"
    checked={on}
    disabled={locked}
    onChange={event => change(at, event.currentTarget.checked)}
  />
);
/* the button that removes a row, of which what says what it is; there is none where nothing can be changed */
export const Remove = ({
  at,
  what,
  locked,
  remove,
}: {
  at: number;
  what: string;
  locked: boolean;
  remove: (at: number) => void;
}): VNode | '' =>
  locked ? (
    ''
  ) : (
    <button class="ib" data-del={at} title={`Remove ${what}`} onClick={() => remove(at)}>
      {ico('x')}
    </button>
  );
/* the button under the table that adds a row */
export const Add = ({ id, what, add }: { id: string; what: string; add: () => void }): VNode => (
  <button class="btn" id={id} onClick={add}>
    {ico('plus')}
    {`Add ${what}`}
  </button>
);

/* the arrowhead the lines of a diagram end with; it goes first in the svg that draws them */
export const Arrow = (): VNode => (
  <defs>
    <marker id="ar" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M0 0L8 4L0 8z" style="fill:var(--muted);stroke:none" />
    </marker>
    {/* the head of an arrow that is picked or being drawn */}
    <marker id="ar-on" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M0 0L8 4L0 8z" style="fill:var(--accent);stroke:none" />
    </marker>
  </defs>
);

/* what a tool says when its item holds nothing yet; a diagram has its header over that as well */
export const Nothing = ({ says, children }: { says: string; children?: ComponentChildren }): VNode => (
  <div class="tool">
    {children}
    <div class="hint">{says}</div>
  </div>
);

/* what a tool shows while the document of its item is on its way: nothing yet */
export const Waiting = (): VNode => <div class="tool"></div>;
/* what a tool shows of a file it cannot read: that it cannot, and where that is put right */
export const Unread = (): VNode => (
  <div class="tool">
    <div class="hint" id="unread">
      This file cannot be read by its tool. The Problems say what is wrong with it, and open it as text.
    </div>
  </div>
);

/* how wide a month is at least for its name to be on the ruler, and how far apart the years it says are at least */
const RULED = { month: 34, year: 44 };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/* The ruler of time under a diagram, which stays at the bottom of its room: the months from first on, each so wide,
   where at says how far across a month is. A January says its year; the other months say their name when months
   asks for that and the surface is zoomed so that there is room for a name. The ruler is as wide as its diagram is
   zoomed, and as high and as readable as it always is. */
export const Ruler = ({
  first,
  count,
  months,
  at,
  width,
}: {
  first: number;
  count: number;
  months?: boolean;
  at: (month: number) => number;
  width: number;
}): VNode => {
  const zoom = useContext(Zoomed);
  const wide = (at(first + 1) - at(first)) * zoom;
  const named = months && wide >= RULED.month;
  /* where the years are too close to each be said, every second, fifth or tenth is */
  const every = [1, 2, 5, 10].find(years => years * 12 * wide >= RULED.year) ?? 20;
  return (
    <div class="km-ruler" style={`width:${width * zoom}px`}>
      {Array.from({ length: count }, (_, i) => first + i).map(month =>
        month % 12 === 0 ? (
          Math.floor(month / 12) % every ? (
            ''
          ) : (
            <span key={month} class="y" style={`left:${at(month) * zoom}px`}>
              <b>{Math.floor(month / 12)}</b>
            </span>
          )
        ) : named ? (
          <span key={month} style={`left:${at(month) * zoom}px`}>
            {MONTHS[((month % 12) + 12) % 12]}
          </span>
        ) : (
          ''
        ),
      )}
    </div>
  );
};
