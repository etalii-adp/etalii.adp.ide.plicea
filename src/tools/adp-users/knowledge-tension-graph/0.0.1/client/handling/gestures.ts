/* What a person does on the wheel with the pointer, the keys and the context menus: dragging a value or a wish along
   its spoke, dragging a name to another spoke, and drawing a wish or an influence from one thing to another. */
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
  decide,
  elementOfId,
  idOfElement,
  join,
  joinNew,
  nameOf,
  placeOf,
  placeValue,
  rename as renameElement,
  setDecided,
  setWish,
} from '../../format/operations';
import { ARROWS, WAYS } from '../opened';
import { besideOf, across, middleOf, reach, settingAt, spokeNear, toward } from '../layout';
import type { TensionDrawn, TensionShown, TensionState } from '../use-tension';
import { followElements } from '../follow';
import { menus } from './menus';
import { nth } from '../../../../../../core/platform/present';

/** What the drawing takes from here. */
export interface TensionGestures {
  readonly actions: (element: string) => MenuEntry[];
  readonly typed: (element: string, text: string) => void;
  readonly keys: KeyScope;
  /* a press on what is dragged along its spoke: the knob of a value, or the handle of a wish */
  readonly along: (event: PointerEvent, element: string, direction: number) => void;
  /* a press on the name of a value or a party, and on the dot a line is drawn from */
  readonly pressName: (event: PointerEvent, element: string) => void;
  readonly connect: (event: PointerEvent, element: string) => void;
  /* the place round the wheel under a point of the page */
  readonly placeUnder: (x: number, y: number) => number;
  readonly boxOf: (id: string) => PlaneBox | undefined;
}

/** What is done on the wheel of a graph as it is drawn. */
export function gesturesOf(shown: TensionShown, state: TensionState, drawn: TensionDrawn): TensionGestures {
  const { locked, change, choose, pick } = shown;
  const { doc, wheel } = drawn;
  const { plane, selecting, run, rename, renaming, renamingNow, drawBand, refuse, relating, pull, movement } = state;
  const actions = menus(shown, state, drawn);
  const typed = (element: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    const was = nameOf(doc, element);
    if (locked || was === undefined || !text.trim() || text.trim() === was) {
      return;
    }
    void change((d, named) => {
      renameElement(d, named.one(element), text);
    });
  };
  const keys = canvasKeys({
    selecting,
    actions,
    renaming,
    ways: WAYS,
    locked,
    choose,
    more: event => {
      const step = !event.ctrlKey && !event.metaKey && !event.altKey && ARROWS[event.key];
      const id = selecting.ids.length === 1 ? idOfElement(doc, nth(selecting.ids, 0)) : undefined;
      if (!step || !id || locked || movement.now) {
        return false;
      }
      state.nudge(id, step * (event.shiftKey ? 1 : 5));
      return true;
    },
  });
  /* where a point of the page is, from the middle of the wheel */
  const fromMiddle = (x: number, y: number): Point => {
    const on = plane.current ? onPlane(plane.current, { x, y }) : wheel.middle;
    return { x: on.x - wheel.middle.x, y: on.y - wheel.middle.y };
  };
  const placeUnder = (x: number, y: number): number => {
    const at = fromMiddle(x, y);
    /* between two spokes, so that what is added there comes between their values */
    return Math.round(
      (((Math.atan2(at.y, at.x) + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2)) * doc.values.length,
    );
  };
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
  const along = (event: PointerEvent, element: string, direction: number): void => {
    if (!pressed(event, element)) {
      return;
    }
    const place = placeOf(element);
    const value = place?.what === 'v' ? doc.values[place.at] : undefined;
    if (!place || locked || (value && drawn.followers.has(value.id))) {
      pick(element);
      return;
    }
    const was = value ? (drawn.judge.at.get(value.id) ?? value.at) : nth(doc.wishes, place.at).wants;
    const start = fromMiddle(event.clientX, event.clientY);
    /* the pointer takes the knob where it was pressed, and not by its middle */
    const slip = start.x * Math.cos(direction) + start.y * Math.sin(direction) - reach(was, wheel.rim);
    let to: number | null = null;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (to === null && still(dx, dy)) {
          return;
        }
        const at = fromMiddle(now.clientX, now.clientY);
        to = settingAt(at.x * Math.cos(direction) + at.y * Math.sin(direction) - slip, wheel.rim);
        pull({ element, at: to });
        if (value) {
          movement.hold(value.id, to);
        }
      },
      up: () => {
        movement.hold(null);
        const at = to;
        if (at === null) {
          pick(element);
          if (value) {
            run(d => setDecided(d, place.at, !value.decided));
          }
          return;
        }
        void change((d, named) => {
          const mine = placeOf(named.one(element));
          if (mine?.what === 'v') {
            decide(d, mine.at, at);
          } else if (mine) {
            setWish(d, mine.at, { wants: at });
          }
        }, element).finally(() => {
          pull(null);
        });
      },
      cancel: () => {
        movement.hold(null);
        pull(null);
      },
    });
  };
  const connect = (event: PointerEvent, element: string): void => {
    const surface = plane.current;
    if (locked || !surface || !pressed(event, element)) {
      return;
    }
    const place = placeOf(element);
    const from = middleOf(nth(place?.what === 'v' ? wheel.values : wheel.parties, place?.at ?? 0));
    let moved = false;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!moved && still(dx, dy)) {
          return;
        }
        moved = true;
        drawBand(across(from, onPlane(surface, { x: now.clientX, y: now.clientY })));
      },
      up: now => {
        drawBand(null);
        if (!moved) {
          pick(element);
          return;
        }
        const target = thingAt(surface, now.clientX, now.clientY, 'data-element');
        if (target === element) {
          return;
        }
        if (target === null) {
          const under = placeUnder(now.clientX, now.clientY);
          run(d => joinNew(d, element, under), true);
          return;
        }
        if (target.startsWith('p.') && element.startsWith('p.')) {
          refuse('Two parties meet in a value: drag each of them to it.');
          return;
        }
        run(d => join(d, element, target));
      },
      cancel: () => {
        drawBand(null);
      },
    });
  };
  /* a name of a value that is dragged takes the spoke under it, and the others make room while it goes */
  const reorder = (event: PointerEvent, element: string): void => {
    const from = placeOf(element)?.at ?? 0;
    let to: number | null = null;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (to === null && still(dx, dy)) {
          return;
        }
        const at = fromMiddle(now.clientX, now.clientY);
        to = spokeNear(Math.atan2(at.y, at.x), doc.values.length);
        drawBand(across(wheel.middle, turned(wheel.middle, at, wheel.rim)));
      },
      up: () => {
        drawBand(null);
        const at = to;
        if (at === null || at === from) {
          pick(element);
          return;
        }
        run(d => placeValue(d, placeNow(followElements, doc, d, element), at));
      },
      cancel: () => {
        drawBand(null);
      },
    });
  };
  const pressName = (event: PointerEvent, element: string): void => {
    if (renaming === element) {
      return;
    }
    if (!addsToSelection(event) && !locked && (relating || element.startsWith('p.'))) {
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
    reorder(event, element);
  };
  const boxOf = (id: string): PlaneBox | undefined => {
    const place = placeOf(elementOfId(doc, id) ?? '');
    if (place?.what === 'v') {
      return wheel.values[place.at];
    }
    if (place?.what === 'p') {
      return wheel.parties[place.at];
    }
    const wish = place?.what === 'w' ? doc.wishes[place.at] : undefined;
    const spoke = wish ? wheel.spokes[doc.values.findIndex(value => value.id === wish.value)] : undefined;
    if (!wish || spoke === undefined) {
      return undefined;
    }
    const beside = besideOf(doc.wishes.filter(one => one.value === wish.value).indexOf(wish));
    const [on, off] = [toward(spoke, reach(wish.wants, wheel.rim)), toward(spoke + Math.PI / 2, beside)];
    return { x: wheel.middle.x + on.x + off.x - 11, y: wheel.middle.y + on.y + off.y - 11, width: 22, height: 22 };
  };
  return { actions, typed, keys, along, pressName, connect, placeUnder, boxOf };
}
/* the point of the rim in the direction of a point */
function turned(middle: Point, at: Point, rim: number): Point {
  const on = toward(Math.atan2(at.y, at.x), rim);
  return { x: middle.x + on.x, y: middle.y + on.y };
}
