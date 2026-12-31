/* Selecting on a canvas, the same on every one as on a Scribbles drawing: the way Select, and Relation where arrows are
   drawn between what is on it; a click selects what is under it alone, with Shift or Ctrl held it adds that or takes
   it out, and a drag from the empty surface draws a frame that selects what it touches, beside what is selected with
   Shift or Ctrl held (which of them, and whether a left drag frames or moves, the Canvas page of the Settings dialog
   says: gestures.ts). A drag of something that is selected moves all that is selected with it. Shift held while the pointer is
   over the canvas chooses Select for as long as it is held, where another way is chosen. Space held, or the button that
   moves the canvas, moves the surface instead of drawing a frame. What is selected is kept as one text, the ids of what it is
   separated by a space, as the document area keeps what is marked. */
import type { Shown } from '../../parts';
import {
  type Box,
  type HeldSelect,
  type Live,
  type Mover,
  boxBetween,
  idsOf,
  joined,
  pickedOf,
  toggled,
  touches,
  wayOfKey,
} from './select/held-select';
import { take } from '../../../drag';
import { addsToSelection } from './gestures';
import type { MenuEntry } from '../../../../contract/popups';
import type { Point, ToolboxGroup } from '../../../../contract/types';
import type { KeyScope } from '../../../keys';
import type { HeldNotes } from '../notes/held-notes';
import { nth, present } from '../../../../../platform/present';
export {
  SELECT,
  RELATION,
  selectEntry,
  relationEntry,
  relationWays,
  wayOfKey,
  idsOf,
  pickedOf,
  toggled,
  joined,
  placesOf,
  type Box,
  touches,
  boxBetween,
  spaceHeld,
  type HeldState,
  HeldSelect,
  useHeldSelect,
  type Live,
  useLive,
  type Mover,
} from './select/held-select';

/* how far the pointer moves on the page before a press is a drag */
const SLACK = 4;

/* how far a diagram is zoomed where an element is */
const zoomAt = (element: Element): number => Number(element.closest<HTMLElement>('[data-zoom]')?.dataset.zoom) || 1;

/* What a tool that draws its document on a surface (Surface) is given to select with: what is selected, whether an
   element is, what a press on an element does (on the part of it that moves, which carries data-move with the
   element), what a frame drawn on the surface selects (band, for Surface), and the keys: Escape selects nothing, and
   with nudge an arrow moves what is selected by one, by ten with Shift held. */
export interface Selecting {
  /* whether notes are selected beside the elements (kit/notes) */
  readonly besides?: boolean;
  ids: readonly string[];
  on: (element: string) => boolean;
  press: (element: string) => (event: PointerEvent) => void;
  band: (elements: readonly string[], adds: boolean) => void;
  key: (event: KeyboardEvent) => boolean;
}

/* What a canvas does to pick, move and nudge its elements, from what it shows, how each element moves and what is
   locked. */
export function selectingOf<T>(
  shown: Pick<Shown<T>, 'picked' | 'pick' | 'change' | 'locked'>,
  ownMover: (element: string) => Mover<T> | undefined,
  options: { nudge?: boolean; held?: HeldSelect; live?: Live<T>; notes?: HeldNotes | null } = {},
): Selecting {
  const { notes } = options;
  const own = idsOf(shown.picked);
  /* the notes of the diagram are selected and moved along with its elements (kit/notes), which the tool is not told */
  const ids = notes ? [...own, ...notes.picked] : own;
  const mover = (element: string): Mover<T> | undefined => notes?.mover(element) ?? ownMover(element);
  const select = (to: readonly string[]): void => {
    options.held?.picked(to.length > 0);
    if (pickedOf(to) !== pickedOf(ids)) {
      shown.pick(pickedOf(to));
    }
  };
  const moveAll = (moving: readonly string[], dx: number, dy: number): Promise<void> =>
    shown.change(doc => {
      for (const id of moving) {
        mover(id)?.by(doc, dx, dy);
      }
    }, pickedOf(moving));
  /* the document with what is dragged moved as far as the pointer went, drawn in its place while it is dragged */
  const live = options.live;
  const drafted = (moving: readonly string[], dx: number, dy: number): void => {
    if (!live?.doc) {
      return;
    }
    const draft = structuredClone(live.doc) as T;
    for (const id of moving) {
      const one = mover(id);
      const [x, y] = one?.within ? one.within(dx, dy) : [dx, dy];
      one?.by(draft, x, y);
    }
    live.show(draft);
  };
  const press =
    (element: string) =>
    (event: PointerEvent): void => {
      if (event.button) {
        return;
      }
      const node = event.currentTarget as HTMLElement;
      /* the surface under it is not moved by this press */
      take(event);
      if (addsToSelection(event)) {
        select(toggled(ids, element));
        swallowClick();
        return;
      }
      const among = ids.includes(element);
      const moving = among ? ids : [element];
      const plane = node.closest('.dg') ?? node.parentElement;
      const parts = moving.flatMap(id => {
        if (!mover(id)) {
          return [];
        }
        const found =
          plane?.querySelector<HTMLElement>(`[data-move="${CSS.escape(id)}"]`) ?? (id === element ? node : null);
        return found ? [{ node: found, within: mover(id)?.within }] : [];
      });
      const [x, y] = [event.clientX, event.clientY];
      const zoom = zoomAt(node);
      let went: [number, number] | null = null;
      const move = (at: PointerEvent): void => {
        const dx = (at.clientX - x) / zoom;
        const dy = (at.clientY - y) / zoom;
        if (!went && Math.hypot(dx * zoom, dy * zoom) < SLACK) {
          return;
        }
        if (shown.locked || !parts.length) {
          return;
        }
        if (!went && !among) {
          select([element]);
        }
        went = [dx, dy];
        if (live?.doc) {
          drafted(moving, dx, dy);
          for (const part of parts) {
            part.node.classList.add('dragged');
          }
          return;
        }
        for (const part of parts) {
          const [px, py] = part.within ? part.within(dx, dy) : [dx, dy];
          part.node.style.translate = `${px}px ${py}px`;
          part.node.classList.add('dragged');
        }
      };
      const end = (): void => {
        removeEventListener('pointermove', move, true);
        removeEventListener('pointerup', up, true);
        removeEventListener('pointercancel', cancel, true);
        for (const part of parts) {
          part.node.style.translate = '';
          part.node.classList.remove('dragged');
        }
        options.held?.ended();
      };
      const cancel = (): void => {
        end();
        if (went) {
          live?.show(null);
        }
      };
      const up = (): void => {
        const by = went;
        end();
        if (!by) {
          /* a click selects what is under it alone */
          if (ids.length !== 1 || !among) {
            select([element]);
          }
          return;
        }
        swallowClick();
        /* the draft is drawn until the document moved there is */
        void moveAll(moving, by[0], by[1]).finally(() => live?.show(null));
      };
      addEventListener('pointermove', move, true);
      addEventListener('pointerup', up, true);
      addEventListener('pointercancel', cancel, true);
    };
  const band = (elements: readonly string[], adds: boolean): void => {
    options.held?.ended();
    if (adds) {
      if (elements.length) {
        select(joined(ids, elements));
      }
    } else {
      select(elements);
    }
  };
  const key = (event: KeyboardEvent): boolean => {
    if (event.key === 'Escape' && ids.length) {
      select([]);
      return true;
    }
    const arrow = !event.ctrlKey && !event.metaKey && !event.altKey && ARROWS[event.key];
    if (arrow && options.nudge && !shown.locked && own.length && ids.some(id => mover(id))) {
      event.preventDefault();
      const far = event.shiftKey ? 10 : 1;
      void moveAll(ids, arrow[0] * far, arrow[1] * far);
      return true;
    }
    return false;
  };
  if (notes) {
    notes.press.current = press;
  }
  return { ids: own, besides: !!notes?.picked.length, on: element => ids.includes(element), press, band, key };
}

/* The keys of a canvas (keys.ts), the same in every tool that has one: those of the menu of what is selected alone,
   where several are selected those of the Edit menu, which the document area answers for all of them, and besides them a way of the Toolbox by its key, Escape that selects nothing and the arrows that move what is selected.
   While something is renamed the keys are its field's. more answers the keys a tool has besides, as the arrows that
   walk from one element to the next. */
export const canvasKeys = (canvas: {
  readonly selecting: Selecting;
  readonly actions: (element: string) => readonly MenuEntry[];
  readonly renaming?: unknown;
  readonly ways?: readonly ToolboxGroup[];
  readonly locked?: unknown;
  readonly choose?: ((way: string) => void) | undefined;
  readonly more?: (event: KeyboardEvent) => boolean;
}): KeyScope => ({
  commands: () =>
    canvas.renaming || canvas.selecting.besides || canvas.selecting.ids.length !== 1
      ? []
      : canvas.actions(nth(canvas.selecting.ids, 0)),
  keys: event => {
    if (canvas.renaming) {
      return false;
    }
    const way = canvas.ways && !canvas.locked ? wayOfKey(event, canvas.ways) : undefined;
    if (way) {
      canvas.choose?.(way);
    }
    return !!way || canvas.selecting.key(event) || !!canvas.more?.(event);
  },
});

/* which way an arrow key moves */
export const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/* the click that follows letting go is not one on what is under the pointer */
export function swallowClick(): void {
  const swallow = (event: Event): void => {
    event.stopPropagation();
    event.preventDefault();
  };
  addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => {
    removeEventListener('click', swallow, true);
  }, 0);
}

/* Draws a frame from a press on a surface, in a room that is positioned, and answers the elements it touches once the
   pointer is let go: those of within, by their data-el, that do not say data-unbanded. A press that hardly moves
   answers nothing and is a click beside everything. */
export function drawBand(
  event: PointerEvent,
  room: HTMLElement,
  within: () => ParentNode | null,
  done: (elements: string[], adds: boolean, moved: boolean) => void,
): void {
  const adds = addsToSelection(event);
  const from = { x: event.clientX, y: event.clientY };
  let frame: HTMLDivElement | null = null;
  const place = (to: Point): Box => {
    const box = boxBetween(from, to);
    if (!frame) {
      frame = document.createElement('div');
      frame.className = 'sel-band';
      room.append(frame);
    }
    const rect = room.getBoundingClientRect();
    Object.assign(frame.style, {
      left: `${box.x - rect.left + room.scrollLeft}px`,
      top: `${box.y - rect.top + room.scrollTop}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
    });
    return box;
  };
  let box: Box | null = null;
  room.setPointerCapture(event.pointerId);
  const move = (at: PointerEvent): void => {
    if (!box && Math.hypot(at.clientX - from.x, at.clientY - from.y) < SLACK) {
      return;
    }
    box = place({ x: at.clientX, y: at.clientY });
  };
  const stop = (): void => {
    room.removeEventListener('pointermove', move);
    room.removeEventListener('pointerup', up);
    room.removeEventListener('pointercancel', cancel);
    frame?.remove();
  };
  const cancel = (): void => {
    stop();
  };
  const up = (): void => {
    stop();
    if (!box) {
      done([], adds, false);
      return;
    }
    swallowClick();
    const hit = box;
    const found = [...(within()?.querySelectorAll<HTMLElement>('[data-el]:not([data-unbanded])') ?? [])]
      .filter(element => {
        const rect = element.getBoundingClientRect();
        return touches(hit, { x: rect.left, y: rect.top, width: rect.width, height: rect.height });
      })
      .map(element => present(element.dataset.el, 'element.dataset.el'));
    done([...new Set(found)], adds, true);
  };
  room.addEventListener('pointermove', move);
  room.addEventListener('pointerup', up);
  room.addEventListener('pointercancel', cancel);
}

/* What on a canvas is an element, or a part of one, or something of its own to press: a press there is not beside
   everything. An element of a canvas carries data-el (as a frame finds it), or is a button. */
export const NOT_GROUND =
  '[data-el], [data-move], [data-corner], [data-between], button, a, input, textarea, select, [contenteditable], [role="menu"], .gm-over, .gm-handle';

/** Whether a press is on the ground of a canvas: where no element is. */
export const onGround = (event: Event): boolean =>
  !(event.target instanceof Element && event.target.closest(NOT_GROUND));

/** A click beside everything selects nothing, on every canvas (Peter, 2026-12-15): a press with the left button on the
    ground of a canvas, with no key held that adds to what is selected, that is let go without moving, calls unpick, so
    that the Properties show the document again. Whatever else the press goes on to do (draw a frame, move the canvas)
    it still does; a press that moves is no click. Every canvas hands its presses on the ground here (Surface, the
    canvas of a level, a map), and a canvas that finds its elements under the pointer itself (Scribbles) does the same
    with what it finds. */
export function besideEverything(event: PointerEvent, unpick: () => void): void {
  if (event.button || addsToSelection(event) || !onGround(event)) {
    return;
  }
  const from = { x: event.clientX, y: event.clientY };
  const stop = (): void => {
    removeEventListener('pointerup', up, true);
    removeEventListener('pointercancel', stop, true);
  };
  const up = (at: PointerEvent): void => {
    if (at.pointerId !== event.pointerId) {
      return;
    }
    stop();
    if (Math.hypot(at.clientX - from.x, at.clientY - from.y) < SLACK) {
      unpick();
    }
  };
  addEventListener('pointerup', up, true);
  addEventListener('pointercancel', stop, true);
}
