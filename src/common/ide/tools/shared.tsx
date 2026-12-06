/* What the tools of the document area share in how they look: what a tool shows beside the breadcrumbs, the field that
   searches what shows, the header of a level, the bar that zooms, the surface of a diagram, which is zoomed and fitted,
   the parts of a table of rows, and the arrowhead of a diagram. */
import { createContext, render, type ComponentChildren, type VNode } from 'preact';
import { useContext, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ico } from '../../tool/icon.tsx';
import { still } from '../../drag';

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

/* The header at the top left of a canvas and of a diagram: the button that leads a level higher, and after it the name
   of what shows where one is given (the document canvas gives none: its name is in the tab and the crumbs). up is what
   that button does; without it there is nothing higher, and the button says so. */
export const LevelHead = ({ name, up }: { name?: string; up?: () => void }): VNode => (
  <div class="cv-tl">
    <button class="ib" id="cv-up" title="Up one level" disabled={!up} onClick={up}>
      {ico('up')}
    </button>
    {name ? <span>{name}</span> : ''}
  </div>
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
   its room, as over a ruler. What a page adds to the bar goes before the buttons. */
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
);

/* how far a diagram is zoomed: no further out or in than this, a step of the buttons, and how fast the wheel goes */
const ZOOM = { least: 0.25, most: 2, step: 1.2, wheel: 0.0015 };
/* how far the diagram of an item was zoomed, for as long as the page is there */
const zoomed = new Map<string, number>();
/* how far the surface is zoomed that something is drawn on, for what is not zoomed with the diagram, as a ruler */
const Zoomed = createContext(1);

/* The surface of a diagram: the room the diagram (.dg) is scrolled in, with the bar that zooms it at the bottom right.
   The buttons zoom around the middle of the room, the wheel with Ctrl around the pointer, and Fit makes the whole
   diagram show, no larger than it is drawn. of is the item the diagram is of, which keeps how far it was zoomed; a
   diagram over time (ruled) has its ruler at the bottom of the room, and the bar stays over it. opens is where the
   diagram shows at first and after Fit: with its middle in the middle. Without a diagram there is nothing to zoom,
   and no bar. */
/* how far the plane of a diagram was dragged from where it opens, for as long as the page is there: a plane is not
   scrolled but moved, as the canvas of a level is, so that it goes as far as the pointer takes it, also where the
   whole diagram is in sight */
const shifts = new Map<string, { x: number; y: number }>();
const movedOf = (of: string): { x: number; y: number } => shifts.get(of) ?? { x: 0, y: 0 };
const shifted = (of: string): string => `${movedOf(of).x}px ${movedOf(of).y}px`;
/* The dots of a surface that is a plane lie on the plane, as those of the canvas of a level do: they go along with
   the diagram where it is dragged, and are as far apart as the zoom makes them. Without this the diagram moved over
   dots that stayed, which reads as dragging the diagram and not the view. */
const GROUND = 24;
function ground(surface: HTMLElement, zoom: number): void {
  const diagram = surface.querySelector<HTMLElement>('.dg');
  if (!diagram) return;
  const [box, on] = [surface.getBoundingClientRect(), diagram.getBoundingClientRect()];
  surface.style.backgroundSize = `${GROUND * zoom}px ${GROUND * zoom}px`;
  surface.style.backgroundPosition = `${on.left - box.left}px ${on.top - box.top}px`;
}
/* Drags the plane of a surface along with the pointer: a press that moves further than a click does moves the plane
   by as much, and the click that letting go would give is not one. A field takes the pointer itself. */
function pan(event: PointerEvent, surface: HTMLElement, of: string): void {
  if (event.button !== 0 || (event.target as Element).closest('input,textarea,select')) return;
  const [x, y] = [event.clientX, event.clientY];
  const plane = surface.querySelector<HTMLElement>(':scope > .pl');
  const from = movedOf(of);
  let panning = false;
  const move = (moved: PointerEvent): void => {
    const [dx, dy] = [moved.clientX - x, moved.clientY - y];
    if (!panning) {
      if (still(dx, dy)) return;
      panning = true;
      surface.setPointerCapture(event.pointerId);
      surface.classList.add('panning');
    }
    shifts.set(of, { x: from.x + dx, y: from.y + dy });
    if (plane) plane.style.translate = shifted(of);
    ground(surface, Number(surface.dataset.zoom) || 1);
  };
  const up = (): void => {
    surface.removeEventListener('pointermove', move);
    surface.removeEventListener('pointerup', up);
    surface.removeEventListener('pointercancel', up);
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

export const Surface = ({
  of,
  ruled,
  plane,
  opens = middle,
  children,
}: {
  of: string;
  ruled?: boolean;
  /* a diagram that is moved and zoomed as the canvas of a level is: the wheel zooms around the pointer without Ctrl,
     and the plane is dragged along by the pointer, from anywhere on it; a press that hardly moves stays a click */
  plane?: boolean;
  opens?: (surface: HTMLElement | null) => void;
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
    const planed = plane ? surface.querySelector<HTMLElement>(':scope > .pl') : null;
    if (held === 'opens') {
      delete surface.dataset.middle;
      if (planed) {
        shifts.delete(of);
        planed.style.translate = shifted(of);
      }
      opens(surface);
    } else if (held) {
      const on = surface.querySelector('.dg')?.getBoundingClientRect();
      if (on && planed) {
        const was = movedOf(of);
        shifts.set(of, {
          x: was.x - (on.left + held.onX * zoom - held.x),
          y: was.y - (on.top + held.onY * zoom - held.y),
        });
        planed.style.translate = shifted(of);
      } else if (on) {
        surface.scrollLeft += on.left + held.onX * zoom - held.x;
        surface.scrollTop += on.top + held.onY * zoom - held.y;
      }
    } else opens(surface);
    if (plane) ground(surface, zoom);
    /* the bar stays off the scrollbars of the room and off its ruler */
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
        class={'surf' + (ruled ? ' km-ruled' : '') + (plane ? ' pans' : '')}
        ref={room}
        data-zoom={zoom}
        style={`--zoom:${zoom}`}
        onWheel={event => {
          if (!plane && !event.ctrlKey && !event.metaKey) return;
          event.preventDefault();
          to(zoom * Math.exp(-event.deltaY * ZOOM.wheel), event.clientX, event.clientY);
        }}
        onPointerDown={plane ? event => pan(event, event.currentTarget, of) : undefined}
      >
        <Zoomed.Provider value={zoom}>
          {plane ? (
            <div class="pl" style={{ translate: shifted(of) }}>
              {children}
            </div>
          ) : (
            children
          )}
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
        />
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
