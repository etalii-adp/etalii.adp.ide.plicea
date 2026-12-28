/* The pointer on a sheet: where it is on the plane, a press on a card, a step or a frame, a double click, and a click on
   the empty plane. */
import type { Drawing, Selecting } from './form';
import { CARD_WAY } from './names';
import { making, run, typeInNew } from './changing';
import { begin, end } from './typing';
import type { Caret } from '../../notation/keys';
import { addCard, moved, stepOf } from '../../public';
import {
  SELECT,
  addsToSelection,
  follow,
  onPlane,
  pickedOf,
  still,
  take,
  toggled,
} from '../../../../../../core/client/portal/tool/kit';
import { present } from '../../../../../../core/platform/present';

/** Where a point of the window is on the sheet. */
export function pointOf({ origin, plane }: Drawing, event: { clientX: number; clientY: number }): Point {
  const at = onPlane(present(plane.current, 'plane.current'), { x: event.clientX, y: event.clientY });
  return { x: at.x + origin.left, y: at.y + origin.top };
}
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** How far the plane an element is on is zoomed in. */
export const zoomOf = (element: Element): number =>
  Number(element.closest<HTMLElement>('[data-zoom]')?.dataset.zoom) || 1;

/* the click that follows letting go after a drag is not one on what is under the pointer */
function swallowClick(): void {
  const swallow = (event: Event): void => {
    event.stopPropagation();
    event.preventDefault();
  };
  addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => {
    removeEventListener('click', swallow, true);
  }, 0);
}

/* what a drag from a card, a step or a frame moves: all that is selected where that is a part of it, else its card */
function draggedFrom({ selecting, sheet }: Drawing, id: string): string[] {
  const target = stepOf(sheet, id)?.card.id ?? id;
  return selecting.ids.includes(target) ? selecting.ids.filter(one => !stepOf(sheet, one)) : [target];
}

/* follows the pointer from a press on something: a drag moves what is selected, and letting go without one selects it */
function drag(drawing: Drawing, id: string, event: PointerEvent): void {
  const { held, move, shown, selecting } = drawing;
  const keys = draggedFrom(drawing, id);
  const holder = event.currentTarget as HTMLElement;
  const zoom = zoomOf(holder);
  let went: [number, number] | null = null;
  follow(event, holder, {
    move: (dx, dy) => {
      if (shown.locked || (!went && still(dx, dy))) {
        return;
      }
      went = [dx / zoom, dy / zoom];
      move({ ids: keys, dx: went[0], dy: went[1] });
    },
    up: () => {
      move(null);
      held.ended();
      if (went) {
        swallowClick();
        const [dx, dy] = went;
        void run(drawing, now => moved(now, keys, dx, dy), pickedOf(keys));
      } else if (!isAlone(selecting, id)) {
        shown.pick(id);
      }
    },
    cancel: () => {
      move(null);
    },
  });
}
const isAlone = ({ ids }: Selecting, id: string): boolean => ids.length === 1 && ids[0] === id;

/** A press on a card, a step or a frame: on a formula it puts the caret there; else it selects, and a drag moves what is
    selected (a step's card). */
export function press(drawing: Drawing, id: string, event: PointerEvent, caret?: Caret): void {
  if (event.button) {
    return;
  }
  take(event);
  if (caret && drawing.writable && stepOf(drawing.sheet, id)) {
    begin(drawing, id, caret);
    return;
  }
  if (addsToSelection(event)) {
    drawing.shown.pick(pickedOf(toggled(drawing.selecting.ids, id)));
    return;
  }
  if (drawing.typingNow.current) {
    end(drawing);
  }
  drag(drawing, id, event);
}

/** A double click: on a fold it opens or closes it; on a card or a step it starts typing at its end. */
export function doubled(drawing: Drawing, id: string, event: MouseEvent): void {
  const { setOpen, sheet } = drawing;
  const fold = (event.target as Element).closest('[data-fold]')?.getAttribute('data-fold');
  if (fold) {
    setOpen(now => new Set(toggled([...now], fold)));
    return;
  }
  const card = sheet.cards.find(one => one.id === id);
  const step = card ? card.steps.at(-1)?.id : stepOf(sheet, id)?.step.id;
  if (step) {
    begin(drawing, step);
  }
}

/** Puts a new card somewhere, and starts typing in it. */
export function addCardAt(drawing: Drawing, at: Point): void {
  void making(
    drawing,
    sheet => {
      const added = addCard(sheet, at);
      return { sheet: added.sheet, step: added.steps[0] };
    },
    step => {
      typeInNew(drawing, step);
      drawing.shown.choose?.(SELECT);
    },
  );
}

/** A click on the empty plane, which with Card puts a new card there. The press is taken from the surface, which would
    drag the plane along and keep the pointer, so the click is heard where the pointer is let go, if it hardly moved. */
export function clicked(drawing: Drawing, event: PointerEvent): void {
  const { chosen, plane, shown, typingNow } = drawing;
  if (event.button !== 0 || (event.target as Element).closest('[data-el]')) {
    return;
  }
  if (typingNow.current) {
    end(drawing);
  }
  if (shown.locked || chosen !== CARD_WAY || !plane.current) {
    return;
  }
  take(event);
  let went = false;
  follow(event, plane.current, {
    move: (dx, dy) => {
      went ||= !still(dx, dy);
    },
    up: up => {
      if (!went) {
        addCardAt(drawing, pointOf(drawing, up));
      }
    },
  });
}
