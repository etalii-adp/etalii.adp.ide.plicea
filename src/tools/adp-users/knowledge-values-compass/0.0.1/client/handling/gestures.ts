/* What a person does on a values compass with the pointer, the keys and the context menus: dragging a value to another
   direction, and drawing a comparison from one value to one that matters more. */
import {
  type KeyScope,
  type MenuEntry,
  type PlaneBox,
  type Point,
  addsToSelection,
  canvasKeys,
  follow,
  onPlane,
  placeNow,
  still,
  take,
  thingAt,
} from '../../../../../../core/client/portal/tool/kit';
import {
  elementOfId,
  join,
  joinNew,
  nameOfElement,
  placeOf,
  placeValue,
  rename as renameElement,
} from '../../format/operations';
import { WAYS } from '../opened';
import { across, middleOf, placeNear } from '../layout';
import type { CompassDrawn, CompassShown, CompassState } from '../use-compass';
import { followElements } from '../follow';
import { menus } from './menus';
import { nth } from '../../../../../../core/platform/present';

/** What the drawing takes from here. */
export interface CompassGestures {
  readonly actions: (element: string) => MenuEntry[];
  readonly typed: (element: string, text: string) => void;
  readonly keys: KeyScope;
  /* a press on a value, and on the dot a comparison is drawn from */
  readonly pressName: (event: PointerEvent, element: string) => void;
  readonly connect: (event: PointerEvent, element: string) => void;
  /* the place round the compass under a point of the page */
  readonly placeUnder: (x: number, y: number) => number;
  readonly boxOf: (id: string) => PlaneBox | undefined;
}

/** What is done on a compass as it is drawn. */
export function gesturesOf(shown: CompassShown, state: CompassState, drawn: CompassDrawn): CompassGestures {
  const { locked, change, choose, pick } = shown;
  const { doc, laid } = drawn;
  const { plane, selecting, run, rename, renaming, renamingNow, drawBand, refuse, relating } = state;
  const actions = menus(shown, state, drawn);
  const typed = (element: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    const was = nameOfElement(doc, element);
    if (locked || was === undefined || !text.trim() || text.trim() === was) {
      return;
    }
    void change((d, named) => {
      renameElement(d, named.one(element), text);
    });
  };
  const keys = canvasKeys({ selecting, actions, renaming, ways: WAYS, locked, choose });
  /* where a point of the page is, from the middle of the compass */
  const fromMiddle = (x: number, y: number): Point => {
    const on = plane.current ? onPlane(plane.current, { x, y }) : laid.middle;
    return { x: on.x - laid.middle.x, y: on.y - laid.middle.y };
  };
  const placeUnder = (x: number, y: number): number => placeNear(fromMiddle(x, y), doc.values.length + 1);
  const pressed = (event: PointerEvent, element: string): boolean => {
    if (event.button) {
      return false;
    }
    if (addsToSelection(event) && !relating) {
      selecting.press(element)(event);
      return false;
    }
    take(event);
    event.stopPropagation();
    event.preventDefault();
    plane.current?.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    refuse(null);
    return true;
  };
  /* follows a drag that began at a value with a line to the pointer, and tells where it was let go */
  const dragged = (event: PointerEvent, element: string, from: Point, done: (at: PointerEvent) => void): void => {
    const surface = plane.current;
    let moved = false;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!surface || (!moved && still(dx, dy))) {
          return;
        }
        moved = true;
        drawBand(across(from, onPlane(surface, { x: now.clientX, y: now.clientY })));
      },
      up: now => {
        drawBand(null);
        if (moved) {
          done(now);
        } else {
          pick(element);
        }
      },
      cancel: () => {
        drawBand(null);
      },
    });
  };
  const boxAt = (element: string) => nth(laid.values, placeOf(element)?.at ?? 0);
  const connect = (event: PointerEvent, element: string): void => {
    if (locked || !pressed(event, element)) {
      return;
    }
    dragged(event, element, middleOf(boxAt(element)), now => {
      const target = plane.current && thingAt(plane.current, now.clientX, now.clientY, 'data-element');
      if (target === element) {
        return;
      }
      if (target === null) {
        const under = placeUnder(now.clientX, now.clientY);
        run(d => joinNew(d, element, under), true);
        return;
      }
      run(d => join(d, element, target));
    });
  };
  const pressName = (event: PointerEvent, element: string): void => {
    if (renaming === element) {
      return;
    }
    if (!addsToSelection(event) && relating) {
      connect(event, element);
      return;
    }
    if (!pressed(event, element)) {
      return;
    }
    if (locked) {
      pick(element);
      return;
    }
    dragged(event, element, laid.middle, now => {
      const to = placeNear(fromMiddle(now.clientX, now.clientY), doc.values.length);
      run(d => placeValue(d, placeNow(followElements, doc, d, element), to));
    });
  };
  const boxOf = (id: string): PlaneBox | undefined => {
    const place = placeOf(elementOfId(doc, id) ?? '');
    if (place?.what === 'v') {
      return laid.values[place.at];
    }
    const comparison = place && doc.comparisons[place.at];
    const ends = comparison && [comparison.from, comparison.to].map(end => elementOfId(doc, end));
    if (!ends?.every(end => end?.startsWith('v.'))) {
      return undefined;
    }
    const [one, other] = [middleOf(boxAt(ends[0] ?? '')), middleOf(boxAt(ends[1] ?? ''))];
    return { x: (one.x + other.x) / 2 - 11, y: (one.y + other.y) / 2 - 11, width: 22, height: 22 };
  };
  return { actions, typed, keys, pressName, connect, placeUnder, boxOf };
}
