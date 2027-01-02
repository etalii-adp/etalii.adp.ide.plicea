/* What a person does on a target audience personas diagram with the pointer, the keys and the context menus: moving
   topics and personas, and drawing opinions, from a persona to a topic or the other way about, and to the empty diagram
   for a new one there. */
import {
  type KeyScope,
  type MenuEntry,
  type PlaneBox,
  type Point,
  addsToSelection,
  canvasKeys,
  follow,
  onPlane,
  still,
  take,
  thingAt,
} from '../../../../../../core/client/portal/tool/kit';
import {
  addJoined,
  addPersona,
  addTopic,
  elementOfId,
  idOfElement,
  join,
  moveBy,
  nameOf,
  placeOf,
  rename as renameElement,
  sortOf,
  whyNotJoin,
} from '../../format/operations';
import { PERSONA_BOX, TOPIC_BOX } from '../../format/places';
import type { PersonasDocument } from '../../document';
import { across, middleOf, pictureOf } from '../layout';
import { ARROWS, WAYS, cornerFor } from '../offers';
import type { PersonasDrawn } from '../drawn';
import type { PersonasShown } from '../opened';
import type { PersonasState } from '../use-personas';
import { menus } from './menus';

/** What the drawing takes from here. */
export interface PersonasGestures {
  readonly actions: (element: string) => MenuEntry[];
  readonly typed: (element: string, text: string) => void;
  readonly keys: KeyScope;
  /* a press on a part of the diagram, on the dot an opinion is drawn from, and on the empty diagram */
  readonly press: (event: PointerEvent, element: string) => void;
  readonly connect: (event: PointerEvent, element: string) => void;
  readonly begin: (event: PointerEvent) => void;
  /* the place of the document under a point of the page */
  readonly placeUnder: (x: number, y: number) => Point;
  readonly boxOf: (id: string) => PlaneBox | undefined;
}

/** What is done on a diagram as it is drawn. */
export function gesturesOf(shown: PersonasShown, state: PersonasState, drawn: PersonasDrawn): PersonasGestures {
  const { locked, change, choose, pick, picked } = shown;
  const { doc, laid } = drawn;
  const { plane, selecting, run, rename, renaming, renamingNow, drawBand, refuse, relating, drawnNow } = state;
  drawnNow.current = drawn;
  const actions = menus(shown, state, drawn);
  /* what an element is called in a document somebody else may have changed since */
  const nowOf = (d: PersonasDocument, element: string): string => elementOfId(d, idOfElement(doc, element) ?? '') ?? '';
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
      const moving = selecting.ids.filter(one => placeOf(one)?.what !== 'o');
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
  const placeUnder = (x: number, y: number): Point =>
    (drawnNow.current?.laid ?? laid).inDocument(plane.current ? onPlane(plane.current, { x, y }) : { x: 0, y: 0 });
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
  const connect = (event: PointerEvent, element: string): void => {
    const place = placeOf(element);
    const box = place && { t: laid.topics, p: laid.personas, o: [] }[place.what][place.at];
    if (locked || event.button || !place || !box) {
      return;
    }
    draw(event, middleOf(place.what === 'p' ? pictureOf(box) : box), {
      click: () => {
        pick(element);
      },
      done: (target, on) => {
        if (target === element) {
          return;
        }
        if (!target) {
          const corner = cornerFor(on, place.what === 'p' ? TOPIC_BOX : PERSONA_BOX);
          run(d => addJoined(d, nowOf(d, element), corner), true);
          return;
        }
        const why = whyNotJoin(drawnNow.current?.doc ?? doc, element, target);
        if (why) {
          refuse(why);
        } else {
          run(d => join(d, nowOf(d, element), nowOf(d, target)), true);
        }
      },
    });
  };
  const press = (event: PointerEvent, element: string): void => {
    if (renaming === element) {
      return;
    }
    if (relating && !addsToSelection(event) && sortOf(element) !== 'opinion') {
      connect(event, element);
    } else {
      selecting.press(element)(event);
    }
  };
  /* a line from the empty diagram begins with somebody, or with a topic where it is let go on a persona */
  const begin = (event: PointerEvent): void => {
    /* whatever is pressed next, why the line before could not be is read by then */
    refuse(null);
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
        if (to && sortOf(to) === 'opinion') {
          refuse('An opinion is drawn from a persona to a topic.');
        } else if (to) {
          const corner = cornerFor(start, sortOf(to) === 'persona' ? TOPIC_BOX : PERSONA_BOX);
          run(d => addJoined(d, nowOf(d, to), corner), true);
        } else {
          run(d => {
            const made = addPersona(d, cornerFor(start, PERSONA_BOX));
            join(d, made, addTopic(d, cornerFor(place, TOPIC_BOX)));
            return made;
          }, true);
        }
      },
    });
  };
  const boxOf = (id: string): PlaneBox | undefined => {
    const place = placeOf(elementOfId(doc, id) ?? '');
    if (place?.what === 'o') {
      return laid.opinions[place.at]?.says;
    }
    return place && (place.what === 't' ? laid.topics : laid.personas)[place.at];
  };
  return { actions, typed, keys, press, connect, begin, placeUnder, boxOf };
}
