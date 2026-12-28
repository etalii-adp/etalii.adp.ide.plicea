/* What the mouse does on a canvas, the same on every one: the canvas of a level and every tool that draws on a plane
   (a Surface, a Scribbles drawing, a map). Four things can be set in the Settings dialog, on its Canvas page, at any
   of its levels (canvas.* in src/core/storage/rules.ts), and take their place in GESTURES (applyGestures), so every
   canvas follows them from the moment a level changes; the rest is the same everywhere and is not set:

   - a press and drag on an element moves it (and what is selected with it), a click selects it alone, a double click
     works with it (renames, types into, opens), and a right click opens its context menu, or the canvas's own beside
     the elements;
   - a drag with the right button moves the canvas from anywhere, and a right click that did not move opens the menu
     still (moveButton: or the middle button does, Peter 2026-12-14); so does the left with Space held;
   - a left drag on the empty canvas draws a frame that selects what it touches, or moves the canvas (leftDrag); where
     it moves the canvas, Shift held draws the frame. A canvas that selects nothing with a frame (a mind map, a map)
     is moved by it either way;
   - Shift or Ctrl (or Cmd) held, or only one of them (adds), adds what is clicked or framed to what is selected, or
     takes it out; Shift held over a canvas that draws with ways (Scribbles) chooses Select for as long as it is held;
   - the wheel zooms around the pointer, or moves the canvas, Shift turning it across, with Ctrl (or Cmd, or a pinch of
     a touchpad) zooming then (wheel). A canvas with a wheel gesture of its own (the timeline stretches its time) has it
     on Ctrl and the wheel where the wheel zooms, and on Alt and the wheel where the wheel moves the canvas.

   Read GESTURES at the moment of the gesture, never at module load. */
import {
  CANVAS_ADDS,
  CANVAS_ADDS_KEYS,
  CANVAS_LEFT_DRAG,
  CANVAS_LEFT_DRAGS,
  CANVAS_MOVE_BUTTON,
  CANVAS_MOVE_BUTTONS,
  CANVAS_WHEEL,
  CANVAS_WHEELS,
} from '../../../../../storage/rules';
import { wheelFactor } from './zoom';
import { fieldsOf, namesIn } from '../../../../../platform/fields';

export type LeftDrag = (typeof CANVAS_LEFT_DRAGS)[number];
export type MoveButton = (typeof CANVAS_MOVE_BUTTONS)[number];
export type WheelDoes = (typeof CANVAS_WHEELS)[number];
export type Adds = (typeof CANVAS_ADDS_KEYS)[number];
export interface Gestures {
  leftDrag: LeftDrag;
  moveButton: MoveButton;
  wheel: WheelDoes;
  adds: Adds;
}
/* what holds where no level of the settings says otherwise */
export const DEFAULT_GESTURES: Readonly<Gestures> = {
  leftDrag: 'frame',
  moveButton: 'right',
  wheel: 'zoom',
  adds: 'shift-or-ctrl',
};
/* the gestures as they are now: the defaults, with what the levels of the settings set in their place */
export const GESTURES: Gestures = { ...DEFAULT_GESTURES };
/* the keys of the settings, by what they set */
export const GESTURE_KEYS: Readonly<Record<keyof Gestures, string>> = {
  leftDrag: CANVAS_LEFT_DRAG,
  moveButton: CANVAS_MOVE_BUTTON,
  wheel: CANVAS_WHEEL,
  adds: CANVAS_ADDS,
};
const CHOICES: Readonly<Record<keyof Gestures, readonly string[]>> = {
  leftDrag: CANVAS_LEFT_DRAGS,
  moveButton: CANVAS_MOVE_BUTTONS,
  wheel: CANVAS_WHEELS,
  adds: CANVAS_ADDS_KEYS,
};
/* puts what the levels set in the place of the defaults; a value that is no choice of its setting is passed over */
export function applyGestures(set: Partial<Record<keyof Gestures, unknown>>): void {
  for (const name of namesIn(DEFAULT_GESTURES)) {
    const value = set[name];
    fieldsOf(GESTURES)[name] =
      typeof value === 'string' && CHOICES[name].includes(value) ? value : DEFAULT_GESTURES[name];
  }
}

/* whether a click or a frame adds to what is selected (or takes what is clicked out of it), by the keys held */
export function addsToSelection(event: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }): boolean {
  const control = event.ctrlKey || event.metaKey;
  if (GESTURES.adds === 'shift') {
    return event.shiftKey;
  }
  if (GESTURES.adds === 'ctrl') {
    return control;
  }
  return event.shiftKey || control;
}
/* the button of the mouse that moves the canvas from anywhere, as PointerEvent.button counts them */
export const moveButton = (): number => (GESTURES.moveButton === 'middle' ? 1 : 2);
/* whether a press moves the canvas whatever is under it: the button that moves it, or the left with Space held */
export const movesFromAnywhere = (event: PointerEvent, spaceHeld: boolean): boolean =>
  event.button === moveButton() || (event.button === 0 && spaceHeld);
/* whether a left press on the empty canvas of one that selects with a frame draws one, or else moves the canvas */
export const framesOnEmpty = (event: PointerEvent, spaceHeld: boolean): boolean =>
  event.button === 0 && !spaceHeld && (GESTURES.leftDrag === 'frame' || event.shiftKey);

/* the context menus this page asks for itself, after a right press that did not move, which pass the hold below */
const ASKED = new WeakSet<Event>();
/* how long after letting go of a right drag the menu the browser gives then is kept away: the browsers of Windows give
   it on letting go, the others on the press */
const AFTER = 400;
/* A press of the right button that may move the canvas: the menu the browser gives meanwhile is held, and once the
   pointer is let go (done) it opens where nothing moved, and is kept away where the canvas was moved. Answers what is
   told when the pointer is let go; a press of another button needs nothing. */
export function menuAfterPress(event: PointerEvent): (moved: boolean) => void {
  if (event.button !== 2) {
    return () => {
      /* nothing to do */
    };
  }
  const target = event.target instanceof Element ? event.target : null;
  const { clientX, clientY, screenX, screenY, shiftKey, ctrlKey, altKey, metaKey } = event;
  let held = false;
  let going = true;
  const hold = (menu: MouseEvent): void => {
    if (ASKED.has(menu) || !going) {
      return;
    }
    held = true;
    menu.preventDefault();
    menu.stopImmediatePropagation();
  };
  window.addEventListener('contextmenu', hold, true);
  const stop = (): void => {
    window.removeEventListener('contextmenu', hold, true);
  };
  return moved => {
    if (moved) {
      setTimeout(stop, AFTER);
      return;
    }
    going = false;
    stop();
    /* the menu the browser gave on the press opens now; where it gives it on letting go, it comes by itself */
    if (!held || !target?.isConnected) {
      return;
    }
    const again = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      composed: true,
      button: 2,
      buttons: 0,
      clientX,
      clientY,
      screenX,
      screenY,
      shiftKey,
      ctrlKey,
      altKey,
      metaKey,
    });
    ASKED.add(again);
    target.dispatchEvent(again);
  };
}

/* What a turn of the wheel does on a canvas: zoom by a factor around the pointer, move the canvas by so many pixels,
   or the canvas's own gesture (own: a canvas that has one) by a factor. */
export type WheelTurn =
  { does: 'zoom'; factor: number } | { does: 'move'; dx: number; dy: number } | { does: 'own'; factor: number };
/* how many pixels a line and a page of the wheel are, where the browser counts in those */
const LINE = 16;
const PAGE = 400;
/* What a turn of the wheel does on a canvas, as the gestures of Settings say: zoom, scroll, or the tool's own. */
export function wheelTurn(event: WheelEvent, own = false): WheelTurn {
  const control = event.ctrlKey || event.metaKey;
  if (GESTURES.wheel === 'zoom') {
    if (own && control) {
      return { does: 'own', factor: wheelFactor(event) };
    }
    return { does: 'zoom', factor: wheelFactor(event) };
  }
  if (control) {
    return { does: 'zoom', factor: wheelFactor(event) };
  }
  if (own && event.altKey) {
    return { does: 'own', factor: wheelFactor(event) };
  }
  const unit = event.deltaMode === 1 ? LINE : event.deltaMode === 2 ? PAGE : 1;
  /* Shift turns the wheel across, where the browser did not already */
  const [dx, dy] =
    event.shiftKey && !event.deltaX ? [event.deltaY * unit, 0] : [event.deltaX * unit, event.deltaY * unit];
  /* the canvas moves the other way than the wheel scrolls a page: what is further down comes up */
  return { does: 'move', dx: -dx || 0, dy: -dy || 0 };
}
