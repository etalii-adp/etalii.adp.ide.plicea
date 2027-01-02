/* What a person does on a socio-technical configuration with the pointer, the keys and the context menus: choosing a
   wheel, an element or a bridge, dragging an element to another wheel, which then shares it, or to another segment of
   its own, which moves it, and zooming onto a wheel. */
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
} from '../../../../../../core/client/portal/tool/kit';
import type { ConfigDocument } from '../../document';
import { addTopic, rename as renameElement, setElement, share } from '../../format/operations';
import { elementOfId, isPlace, nameOf, placeOf } from '../../format/parts';
import { placeNamed } from '../../format/words';
import { spotOf } from '../spots';
import { hitAt } from '../layout';
import { type ConfigShown, WAYS } from '../opened';
import type { ConfigDrawn, ConfigState } from '../use-config';
import { menus } from './menus';

/** What the drawing takes from here. */
export interface ConfigGestures {
  readonly actions: (element: string, topic?: number) => MenuEntry[];
  readonly inWheel: (topic: number, x: number, y: number) => MenuEntry[];
  readonly typed: (element: string, text: string) => void;
  readonly keys: KeyScope;
  /* a press on a part in the wheel of a topic or on a bridge, and a press in a wheel */
  readonly press: (event: PointerEvent, element: string, topic: number) => void;
  readonly choose: (event: PointerEvent, topic: number) => void;
  readonly start: () => void;
  readonly boxOf: (id: string) => PlaneBox | undefined;
}

type Hit = ReturnType<typeof hitAt>;

/** What is done on a configuration as it is drawn. */
export function gesturesOf(shown: ConfigShown, state: ConfigState, drawn: ConfigDrawn): ConfigGestures {
  const { locked, change, choose: chooseWay, pick } = shown;
  const { doc, laid } = drawn;
  const { plane, selecting, run, rename, renaming, renamingNow, look, carry } = state;
  const { of: actions, inWheel } = menus(shown, state, drawn);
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
  const keys = canvasKeys({ selecting, actions, renaming, ways: WAYS, locked, choose: chooseWay });
  const under = (x: number, y: number): Hit =>
    plane.current ? hitAt(laid, onPlane(plane.current, { x, y })) : undefined;
  /* what letting an element go on a place of a wheel does: nothing where it is there already */
  const dropSaid = (at: number, hit: Hit): string => {
    const one = doc.elements[at];
    const topic = doc.topics[hit?.topic ?? -1];
    if (!one || !topic) {
      return '';
    }
    if (!one.topics.includes(topic.id)) {
      return `Also in ${topic.name}`;
    }
    return hit?.place !== undefined && hit.place !== one.in && isPlace(doc, hit.place)
      ? `To ${placeNamed(doc, hit.place)}`
      : '';
  };
  const drop = (at: number, hit: Hit): void => {
    const one = doc.elements[at];
    const topic = doc.topics[hit?.topic ?? -1];
    if (!one || !topic || !dropSaid(at, hit)) {
      return;
    }
    const now = (d: ConfigDocument): number => d.elements.findIndex(other => other.id === one.id);
    const into = hit?.place;
    run(d =>
      one.topics.includes(topic.id)
        ? into === undefined
          ? ''
          : setElement(d, now(d), { in: into })
        : share(d, now(d), topic.id),
    );
    look({ clicked: { topic: hit?.topic ?? 0, place: one.topics.includes(topic.id) ? into : one.in } });
  };
  const press = (event: PointerEvent, element: string, topic: number): void => {
    const place = placeOf(element);
    if (renaming === element || event.button) {
      return;
    }
    if (addsToSelection(event) || place?.what !== 'e') {
      selecting.press(element)(event);
      return;
    }
    take(event);
    const one = doc.elements[place.at];
    let moved = false;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (locked || (!moved && still(dx, dy))) {
          return;
        }
        moved = true;
        carry({
          x: now.clientX,
          y: now.clientY,
          name: one?.name ?? '',
          does: dropSaid(place.at, under(now.clientX, now.clientY)),
        });
      },
      up: now => {
        carry(null);
        if (moved) {
          drop(place.at, under(now.clientX, now.clientY));
        } else {
          look({ clicked: { topic, place: one?.in } });
          pick(element);
        }
      },
      cancel: () => {
        carry(null);
      },
    });
  };
  /* A press in a wheel that is let go without moving chooses its topic, and remembers where in the wheel it was. The
     press stays the surface's own, which draws a frame from it or selects nothing; the topic is chosen after that. */
  const choose = (event: PointerEvent, topic: number): void => {
    if (event.button || addsToSelection(event)) {
      return;
    }
    const from = { x: event.clientX, y: event.clientY };
    const stop = (): void => {
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', stop);
    };
    const up = (at: PointerEvent): void => {
      stop();
      if (still(at.clientX - from.x, at.clientY - from.y)) {
        look({ clicked: { topic, place: under(at.clientX, at.clientY)?.place } });
        pick(`t.${topic}`);
      }
    };
    addEventListener('pointerup', up);
    addEventListener('pointercancel', stop);
  };
  const boxOf = (id: string): PlaneBox | undefined => {
    const element = elementOfId(doc, id);
    const spot: Point | undefined = element === undefined ? undefined : spotOf({ state, drawn }, element);
    return spot && { x: spot.x - 60, y: spot.y - 12, width: 120, height: 24 };
  };
  return {
    actions,
    inWheel: (topic, x, y) => inWheel(topic, under(x, y)?.place),
    typed,
    keys,
    press,
    choose,
    start: () => {
      run(d => addTopic(d), true);
    },
    boxOf,
  };
}
