/* The parts a tool is made with that hold nothing of the window: the shapes a tool and the document area hand each
   other, the curves of a diagram, dragging an element on a plane, months, and the rows of a sheet. The page has them
   from here as well (src/core/client/common/ide/tools/shared.ts re-exports them); a tool takes them from kit.ts. */
import { $maybe, draw } from '../dom';
import type { Adding, Change, KeptView, Sheets, Shown, Tool, ToolHost } from './contract';
/* the shapes a tool and the page hand each other are the contract's (contract.ts); they are named here as well, where
   the tool kit has always taken them from */
export type { Adding, Change, KeptView, Sheets, Shown, Tool };
import { still, take } from '../drag';
import { menuAfterPress, moveButton } from './shared/gestures';
import type { Choice, Falsy, Point, PropField, PropGroup, PropSlider, PropStepper } from './types';
import { present } from '../../../platform/present';

/* What a tool remembers while it shows an item, kept per view (etalii.adp spec 110, FR-033): a tool's module declares
   it once, with what a view starts with, and reads it by the area it draws in, so that two views of one tool in a page
   do not share it. */
export function perView<S>(make: () => S): (area: HTMLElement) => S {
  const kept = new WeakMap<HTMLElement, S>();
  return area => {
    if (!kept.has(area)) {
      kept.set(area, make());
    }
    return present(kept.get(area), 'kept.get(area)');
  };
}

export const curve = (x1: number, y1: number, x2: number, y2: number): string => {
  const dx = Math.max(30, Math.abs(x2 - x1) / 2);
  return `M${x1} ${y1}C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`;
};
/* the same, drawn from right to left */
export const curveLeft = (x1: number, y1: number, x2: number, y2: number): string => {
  const dx = Math.max(30, Math.abs(x2 - x1) / 2);
  return `M${x1} ${y1}C${x1 - dx} ${y1} ${x2 + dx} ${y2} ${x2} ${y2}`;
};

/* how wide a text is drawn, near enough to give it a box: so much for each character and so much around them, and no
   wider than most */
export const widthOf = (text: string, each = 7.3, around = 28, most = 280): number =>
  Math.min(most, Math.round(text.length * each + around));

/* Scrolls a tool to something it shows, no further than that takes. A plane that is moved by itself rather than
   scrolled, as a map, clips what goes past its edge (overflow clip) and is never scrolled, nor is anything around it:
   scrollIntoView scrolled the boxes around a map to a symbol placed at its edge, after which the map, its buttons and
   every symbol placed stood off from the pointer (Peter, 2026-12-15). */
export const reveal = (area: HTMLElement, selector: string): void => {
  const element = $maybe(selector, area);
  if (!element) {
    return;
  }
  const scrolled: HTMLElement[] = [];
  for (let around = element.parentElement; around && around !== area.parentElement; around = around.parentElement) {
    const style = getComputedStyle(around);
    if (style.overflowX === 'clip' || style.overflowY === 'clip') {
      return;
    }
    if (/auto|scroll|hidden/.test(style.overflowX + style.overflowY)) {
      scrolled.push(around);
    }
  }
  for (const around of scrolled) {
    const box = element.getBoundingClientRect();
    const port = around.getBoundingClientRect();
    const by = (low: number, high: number, from: number, to: number): number =>
      high - low > to - from || low < from ? low - from : high > to ? high - to : 0;
    if (around.scrollHeight > around.clientHeight) {
      around.scrollTop += by(box.top, box.bottom, port.top, port.bottom);
    }
    if (around.scrollWidth > around.clientWidth) {
      around.scrollLeft += by(box.left, box.right, port.left, port.right);
    }
  }
};
/* What a tool does once it added something at a place of its document: it picks it and scrolls to it. The tool may have
   given way to something else by then (shows is what it draws itself in), and the document may have gone on (there says
   whether the place still holds what was added); then nothing is done. */
export function added(
  area: HTMLElement,
  shows: string,
  made: number,
  there: boolean,
  pick: (made: number) => void,
): void {
  if (made < 0 || !$maybe(shows, area) || !there) {
    return;
  }
  pick(made);
  reveal(area, `[data-el="${made}"]`);
}

/* How far the diagram an element is in is zoomed: the pointer goes that many times as far across the page as across
   the diagram. */
export const zoomOf = (element: Element | null | undefined): number =>
  Number(element?.closest<HTMLElement>('[data-zoom]')?.dataset.zoom) || 1;
/* where a point of the page is on a diagram, from its top left, as far as the diagram is drawn and not as it is zoomed */
export const onPlane = (plane: Element, at: Point): Point => {
  const [rect, zoom] = [plane.getBoundingClientRect(), zoomOf(plane)];
  return { x: (at.x - rect.left) / zoom, y: (at.y - rect.top) / zoom };
};

/* Lets an element of a diagram be dragged to another place. From a press on, once the pointer moved, the element
   follows it, as far as within allows; where it is let go, done is told how far it went. A press that does not move
   stays a click. With moves the element is what moves the canvas (a map), which the button that moves the canvas
   (gestures.ts) drags as well; a right click that did not move opens the menu still. */
export function drag(
  event: PointerEvent,
  done: (dx: number, dy: number) => void,
  within: (dx: number, dy: number) => [dx: number, dy: number] = (dx, dy) => [dx, dy],
  moves = false,
): void {
  const element = event.currentTarget as HTMLElement;
  if (event.button && !(moves && event.button === moveButton())) {
    return;
  }
  const menu = menuAfterPress(event);
  /* the plane the element is on stays where it is while the element is dragged */
  take(event);
  const startX = event.clientX;
  const startY = event.clientY;
  const zoom = zoomOf(element);
  let moved: [number, number] | null = null;
  const move = (event: PointerEvent): void => {
    const dx = (event.clientX - startX) / zoom;
    const dy = (event.clientY - startY) / zoom;
    if (!moved && still(dx * zoom, dy * zoom)) {
      return;
    }
    moved = within(dx, dy);
    element.style.translate = `${moved[0]}px ${moved[1]}px`;
    element.classList.add('dragged');
  };
  const end = (): void => {
    removeEventListener('pointermove', move, true);
    removeEventListener('pointerup', up, true);
    removeEventListener('pointercancel', end, true);
    element.style.translate = '';
    element.classList.remove('dragged');
    menu(!!moved);
  };
  const up = (): void => {
    const went = moved;
    end();
    if (!went) {
      return;
    }
    /* the click that follows letting go is not one on the element */
    const swallow = (event: Event): void => {
      event.stopPropagation();
      event.preventDefault();
    };
    addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => {
      removeEventListener('click', swallow, true);
    }, 0);
    done(went[0], went[1]);
  };
  addEventListener('pointermove', move, true);
  addEventListener('pointerup', up, true);
  addEventListener('pointercancel', end, true);
}

/* A month as a number that goes up by one every month, and back as "2027-03". */
export const monthOf = (text: string): number => {
  const [year, month] = text.split('-').map(Number);
  return (year || 0) * 12 + (month || 1) - 1;
};
export const monthText = (month: number): string =>
  `${Math.floor(month / 12)}-${String((((month % 12) + 12) % 12) + 1).padStart(2, '0')}`;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/* a month as people write it */
export const monthName = (text: string | number): string => {
  const month = typeof text === 'number' ? text : monthOf(text);
  return `${MONTHS[((month % 12) + 12) % 12]} ${Math.floor(month / 12)}`;
};
/* whether a text is a month as the tools keep one */
export const isMonth = (text: string): boolean => /^\d{4}-(0[1-9]|1[0-2])$/.test(text);

/* The rows of a sheet that a part of a tool is changed with. */
/* a text that can be changed; long for one of several lines */
export const typed = (value: string, set: (value: string) => void, locked: boolean, long = false): PropField => ({
  field: value,
  set,
  lock: locked,
  long,
});
/* one of a list */
export const choice = (
  value: string,
  options: ReadonlyArray<string | Choice>,
  set: (value: string) => void,
  locked: boolean,
): PropField => ({
  field: value,
  set,
  lock: locked,
  options: options.map(option => (typeof option === 'string' ? [option, option] : option)),
});
/* one of a long list, found by typing what it is called; seek is what the box says it searches ("Search entities") */
export const sought = (
  value: string,
  options: readonly Choice[],
  set: (value: string) => void,
  locked: boolean,
  seek: string,
): PropField => ({ field: value, set, lock: locked, options, seek });
/* a number typed between two bounds (a speed, a course in degrees), told as its text; '' where it is emptied */
export const numbered = (
  value: string,
  set: (value: string) => void,
  locked: boolean,
  bounds: { min?: number; max?: number; step?: number; hint?: string; unit?: string } = {},
): PropField => ({ field: value, set, lock: locked, input: 'number', ...bounds });
/* a date and a time of day, as the browser picks them (2026-12-15T12:00); '' where it is emptied */
export const timed = (value: string, set: (value: string) => void, locked: boolean): PropField => ({
  field: value,
  set,
  lock: locked,
  input: 'datetime-local',
});
/* a number between two bounds, dragged with a slider and told once it is let go */
export const slid = (
  value: number,
  min: number,
  max: number,
  step: number,
  set: (value: number) => void,
  locked: boolean,
  said: { unit?: string; unset?: boolean } = {},
): PropSlider => ({ slider: { value, min, max, step, set, ...said }, lock: locked });
/* a value stepped through a list, with a button on each side of it */
export const stepped = (
  value: string,
  among: readonly string[],
  set: (value: string) => void,
  locked: boolean,
  say?: string,
): PropStepper => ({ stepper: value, among, set, say, lock: locked });
/* the rows that take a part of a tool away, by what it is called; none where nothing can be changed */
export const removes = (what: string, run: () => void, locked: boolean): PropGroup | Falsy =>
  !locked && ['Change', [['', { action: `Remove ${what}`, icon: 'x', run }]]];

/* A tool made from the host it is given, the first time it is drawn with that host (as with what the host's
   documents.editor makes of a tool's View and sheets), and made again for another host. */
export function toolBy(make: (host: ToolHost) => Tool): Tool {
  const made = new WeakMap<ToolHost, Tool>();
  return (area, item, host) => {
    let tool = made.get(host);
    if (!tool) {
      made.set(host, (tool = make(host)));
    }
    tool(area, item, host);
  };
}
/* A tool whose module is loaded the first time it draws (load answers the module, whose view is the tool), so that a
   page loads no tool it does not open. Until it is there the document area is empty; once it is, the window is drawn
   again, and the tool with it. A module that could not be loaded is said so, and asked for again at the next draw. */
export function later(load: () => Promise<{ view: Tool }>): Tool {
  let loaded: Tool | null = null;
  let loading: Promise<void> | null = null;
  return (area, item, host) => {
    if (loaded) {
      loaded(area, item, host);
      return;
    }
    draw(area, null);
    if (loading) {
      return;
    }
    toolsLoading(1);
    loading = load().then(
      module => {
        loaded = module.view;
        host.shell.redraw();
        toolsLoading(-1);
      },
      () => {
        loading = null;
        toolsLoading(-1);
        host.problems.failed(item, 'The tool could not be loaded. Check the connection and open the item again.');
      },
    );
  };
}
/* how many tools are being loaded; while any is, the page's root says so (data-tools-loading), which is how a test
   knows the document area is not drawn yet */
let loadingTools = 0;
function toolsLoading(by: number): void {
  loadingTools += by;
  document.documentElement.toggleAttribute('data-tools-loading', loadingTools > 0);
}
