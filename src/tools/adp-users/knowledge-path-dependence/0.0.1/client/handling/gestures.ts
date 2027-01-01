/* What a person does on a path dependency graph with the pointer, the keys and the context menus: moving steps, and
   drawing paths: one that begins on the empty graph, one that leads away from a step, and an alternative to what is
   behind a door. */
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
  addAfter,
  addStep,
  addWay,
  elementOfId,
  join,
  moveBy,
  nameOf,
  placeIn,
  placeOf,
  rename as renameElement,
  NEW,
} from '../../format/operations';
import { STEP_BOX } from '../../format/places';
import type { PathDocument } from '../../document';
import { DOOR, across, middleOf } from '../layout';
import { ARROWS, type PathShown, WAYS } from '../opened';
import { followElements } from '../follow';
import type { PathDrawn } from '../drawn';
import type { PathState } from '../use-path';
import { menus } from './menus';

/** What the drawing takes from here. */
export interface PathGestures {
  readonly actions: (element: string) => MenuEntry[];
  readonly typed: (element: string, text: string) => void;
  readonly keys: KeyScope;
  /* a press on a part of the graph, on the dot a path is drawn from, and on the empty graph */
  readonly press: (event: PointerEvent, element: string) => void;
  readonly connect: (event: PointerEvent, element: string) => void;
  readonly begin: (event: PointerEvent) => void;
  /* the place of the document under a point of the page, for a box with its middle there */
  readonly placeUnder: (x: number, y: number) => Point;
  readonly boxOf: (id: string) => PlaneBox | undefined;
}

/** What is done on a graph as it is drawn. */
export function gesturesOf(shown: PathShown, state: PathState, drawn: PathDrawn): PathGestures {
  const { locked, change, choose, pick, picked } = shown;
  const { doc, laid } = drawn;
  const { plane, selecting, run, rename, renaming, renamingNow, drawBand, refuse, relating, drawnNow } = state;
  drawnNow.current = drawn;
  const actions = menus(shown, state, drawn);
  const typed = (element: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    const was = nameOf(doc, element);
    if (locked || was === undefined || text.trim() === was) {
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
      const moving = selecting.ids.filter(one => placeOf(one)?.what !== 'w');
      if (!step || !moving.length || locked) {
        return false;
      }
      const far = event.shiftKey ? 1 : 10;
      void change((d, named) => {
        for (const one of moving) {
          moveBy(d, named.one(one), step[0] * far, step[1] * far);
        }
      }, picked);
      return true;
    },
  });
  const placeUnder = (x: number, y: number): Point => {
    const on = plane.current ? onPlane(plane.current, { x, y }) : { x: 0, y: 0 };
    const place = (drawnNow.current?.laid ?? laid).inDocument(on);
    return { x: Math.round(place.x - STEP_BOX.width / 2), y: Math.round(place.y - STEP_BOX.height / 2) };
  };
  /* Follows a line that is drawn from a point to the pointer; done is told what it was let go on, if anything. */
  const draw = (
    event: PointerEvent,
    from: Point,
    { done, click }: { done: (target: string | null, place: Point) => void; click: () => void },
  ): void => {
    const surface = plane.current;
    if (!surface) {
      return;
    }
    take(event);
    event.stopPropagation();
    event.preventDefault();
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    refuse(null);
    let moved = false;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (moved || !still(dx, dy)) {
          moved = true;
          drawBand(across(from, onPlane(surface, { x: now.clientX, y: now.clientY })));
        }
      },
      up: now => {
        drawBand(null);
        if (moved) {
          done(thingAt(surface, now.clientX, now.clientY, 'data-element'), placeUnder(now.clientX, now.clientY));
        } else {
          click();
        }
      },
      cancel: () => {
        drawBand(null);
      },
    });
  };
  /* leads a path from a step to what the line was let go on, or to a new step there */
  const lead = (from: (d: PathDocument) => number, target: string | null, place: Point): void => {
    const to = placeOf(target ?? '');
    if (to && to.what !== 's') {
      refuse('A path leads from step to step: let go on one, or on the empty graph.');
      return;
    }
    run(d => (to ? addWay(d, from(d), to.at) : addAfter(d, from(d), place)), !to);
  };
  const connect = (event: PointerEvent, element: string): void => {
    const place = placeOf(element);
    if (locked || event.button || !place) {
      return;
    }
    const box = place.what === 's' ? laid.steps[place.at] : laid.holds[place.at];
    const start = place.what === 'w' ? laid.ways[place.at]?.door : box && middleOf(box);
    if (!start) {
      return;
    }
    draw(event, start, {
      click: () => {
        pick(element);
      },
      done: (target, on) => {
        if (target === element) {
          return;
        }
        if (place.what !== 'g') {
          lead(
            d => {
              const at = placeNow(followElements, doc, d, element);
              return place.what === 's' ? at : d.steps.findIndex(step => step.id === d.ways[at]?.from);
            },
            target,
            on,
          );
        } else if (placeOf(target ?? '')?.what === 's') {
          run(d => join(d, element, target ?? ''));
        } else {
          refuse('Gravity holds from a step on: let go on one.');
        }
      },
    });
  };
  const press = (event: PointerEvent, element: string): void => {
    if (renaming === element) {
      return;
    }
    if (relating && !addsToSelection(event)) {
      connect(event, element);
    } else {
      selecting.press(element)(event);
    }
  };
  const begin = (event: PointerEvent): void => {
    const target = event.target as Element;
    if (!relating || event.button || !target.closest('.surf') || target.closest('[data-element],button,input')) {
      return;
    }
    const surface = plane.current;
    if (!surface) {
      return;
    }
    const start = placeUnder(event.clientX, event.clientY);
    draw(event, onPlane(surface, { x: event.clientX, y: event.clientY }), {
      click: () => {
        pick('');
      },
      done: (to, place) => {
        const on = placeOf(to ?? '');
        if (on && on.what !== 's') {
          refuse('A path leads from step to step: let go on one, or on the empty graph.');
          return;
        }
        run(d => {
          const made = addStep(d, start, NEW.start);
          const at = placeIn('s', made);
          if (on) {
            addWay(d, at, on.at);
          } else {
            addAfter(d, at, place);
          }
          return made;
        }, true);
      },
    });
  };
  const boxOf = (id: string): PlaneBox | undefined => {
    const place = placeOf(elementOfId(doc, id) ?? '');
    if (place?.what === 'w') {
      const door = laid.ways[place.at]?.door;
      return door && { x: door.x - DOOR / 2, y: door.y - DOOR / 2, width: DOOR, height: DOOR };
    }
    return place && (place.what === 's' ? laid.steps : laid.holds)[place.at];
  };
  return { actions, typed, keys, press, connect, begin, placeUnder, boxOf };
}
