/* Moving over a Scribbles canvas, letting go of it, and its keys. */
import { type Deed, coalescedOf } from '../words-of-scribbles';
import { shapeAt, under } from '../../../format/geometry';
import { ARROWS, CLICK, NOTHING, NUDGE, NUDGE_FAR, type Pointers, SNAP, moved } from '../../opened';
import { nth, present } from '../../../../../../../core/platform/present';
import type { DeepReadonly, KeyScope } from '../../../../../../../core/client/portal/tool/kit';
import { SELECT, WAY_KEYS, type Way } from '../../ways';
import { move as moveBy } from '../../../format/operations/move-and-erase';
import { useMemo } from 'preact/hooks';
import type { ScribblesDocument, ScribblesObject } from '../../../document';
import { PEN_LOOKS, type PenLook } from '../../../format/geometry/traced';
import type { Look, Whole } from '../../../format/operations/shapes';
import type { ScribblesChosen } from './scribbles-chosen';
import type { ScribblesBeginParts } from './scribbles-begin';
import type { ScribblesPressParts } from './scribbles-press';
import type { Typed } from '../../objects';
import type { ScribblesState } from './scribbles-kept';

/** What the other parts of the page take from here. */
export interface ScribblesMove {
  readonly move: (event: PointerEvent) => void;
  readonly release: (event: PointerEvent) => void;
  readonly keys: KeyScope;
  readonly below: ScribblesObject[];
  readonly above: ScribblesObject[];
  readonly into: Typed | undefined;
  readonly offers: DeepReadonly<ScribblesObject> | undefined;
  readonly faint: string;
  readonly ringX: number;
  readonly ringY: number;
  readonly pens: PenLook | null;
  readonly wide: number;
}

/* what it is handed */
interface ScribblesMoveGiven {
  readonly selected: readonly string[];
  readonly locked: boolean;
  readonly way:
    | 'select'
    | 'pen'
    | 'pencil'
    | 'brush'
    | 'marker'
    | 'highlighter'
    | 'eraser'
    | 'area-eraser'
    | 'line:straight'
    | 'line:curve'
    | 'line:angled'
    | 'line:rounded'
    | 'label'
    | 'memo';
  readonly did: (
    what: Deed,
    ids: readonly string[],
    by: (doc: ScribblesDocument) => ScribblesDocument,
  ) => Promise<boolean>;
  readonly choose: ((way: string) => void) & ((way: Way) => void);
  readonly sized: (by: 1 | -1) => void;
  readonly look: Whole<Pick<Look, 'pen' | 'dash' | 'size' | 'colour'>> | null;
}

/** Moving over a Scribbles canvas, letting go of it, and its keys. */
export function useScribblesMove(
  { selected, locked, way, did, choose, sized, look }: ScribblesMoveGiven,
  {
    erases,
    spot,
    rub,
    pen,
    follow,
    acting,
    gesture,
    joins,
    at,
    over,
    hover,
    leave,
    shift,
    end,
    clicked,
    select,
    hold,
    giveUp,
    typing,
  }: ScribblesState,
  {
    ringAt,
    rubTo,
    showRubbed,
    onPlane,
    shown,
    endRub,
    current,
    giveUpRub,
    letGo,
    marked,
    ids,
    tying,
    up,
    wiped,
    all,
  }: ScribblesChosen,
  { goOn, toggle, typeInto }: ScribblesBeginParts,
  { finish, restart }: ScribblesPressParts,
): ScribblesMove {
  const move = (event: PointerEvent): void => {
    const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
    if (erases) {
      ringAt({ x: event.clientX - box.left, y: event.clientY - box.top });
    } else {
      spot.current = { x: event.clientX - box.left, y: event.clientY - box.top };
    }
    const rubbing = rub.current;
    if (rubbing?.pointer === event.pointerId) {
      /* every place the browser has for the pointer since the last one it told, as a pen has them */
      const between = coalescedOf(event);
      let took = false;
      for (const one of between.length ? between : [event]) {
        took = rubTo(rubbing, { x: one.clientX - box.left, y: one.clientY - box.top }) || took;
      }
      if (took) {
        showRubbed(rubbing);
      }
      return;
    }
    const drawing = pen.current;
    if (drawing?.pointer === event.pointerId) {
      /* every place the browser has for the pointer since the last one it told, so a fast line is no polygon */
      const between = coalescedOf(event);
      for (const one of between.length ? between : [event]) {
        drawing.at = { x: one.clientX - box.left, y: one.clientY - box.top };
        drawing.points.push(...onPlane(drawing.at.x, drawing.at.y));
        drawing.times.push(one.timeStamp);
      }
      follow();
      return;
    }
    const doing = acting.current;
    if (doing?.pointer === event.pointerId) {
      goOn(doing, event, { x: event.clientX - box.left, y: event.clientY - box.top });
      return;
    }
    const going = gesture.current;
    if (!going?.now.has(event.pointerId)) {
      /* with a line as the way, the shape under a pointer that is not down shows where a line would start */
      if (joins && !going && !event.buttons) {
        const on = shapeAt(shown, ...onPlane(event.clientX - box.left, event.clientY - box.top), SNAP / at.current.k);
        if (on?.id !== over) {
          hover(on?.id);
        }
      }
      return;
    }
    going.now.set(event.pointerId, { x: event.clientX - box.left, y: event.clientY - box.top });
    leave(moved(going.from, going.began, going.now));
  };
  const release = (event: PointerEvent): void => {
    shift.ended();
    if (pen.current?.pointer === event.pointerId) {
      end();
      return;
    }
    if (rub.current?.pointer === event.pointerId) {
      endRub();
      return;
    }
    const doing = acting.current;
    if (doing?.pointer === event.pointerId) {
      const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
      finish(doing, event, { x: event.clientX - box.left, y: event.clientY - box.top });
      return;
    }
    const going = gesture.current;
    if (!going?.now.has(event.pointerId)) {
      return;
    }
    /* a press and a release at one place with Select chosen select the object under it alone, or nothing; with Ctrl
       held the object is added or taken out */
    const click = clicked.current;
    clicked.current = null;
    const is = present(going.now.get(event.pointerId), 'going.now.get(event.pointerId)');
    if (
      click?.pointer === event.pointerId &&
      event.type === 'pointerup' &&
      Math.hypot(is.x - click.x, is.y - click.y) < CLICK
    ) {
      const [x, y] = onPlane(is.x, is.y);
      if (click.adds) {
        toggle(x, y);
      } else {
        const on = under(current, x, y, CLICK / at.current.k)?.id;
        if (on || selected.length) {
          select(on ? [on] : []);
        }
      }
    }
    const pointers: Pointers = new Map(going.now);
    pointers.delete(event.pointerId);
    restart(pointers);
  };
  /* the keys of the surface, while it has the focus: a way, a size, Space to move the surface, and Escape, which gives
     up the stroke that is being drawn or the gesture on what is selected, or selects nothing. With something
     selected an arrow moves it by one unit, by ten with Shift held. The keys of the Edit menu's commands, Delete
     among them, are answered where the menu's are (portal/ide/edits.ts); all of them where the focus is (keys.ts) */
  const keys: KeyScope = {
    keys: event => {
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return false;
      }
      const to = WAY_KEYS[event.key.toLowerCase()];
      const arrow = ARROWS[event.key];
      if (event.key === ' ') {
        if (!event.repeat && !pen.current) {
          hold(true);
        }
      } else if (event.key === 'Escape') {
        if (pen.current) {
          giveUp();
        } else if (rub.current) {
          giveUpRub();
        } else if (acting.current) {
          letGo();
        } else if (selected.length) {
          select([]);
        } else {
          return false;
        }
      } else if (locked) {
        return false;
      } else if (event.key === 'Enter' && way === SELECT && marked.length === 1 && nth(marked, 0).type !== 'stroke')
      /* what is selected alone and can say something is typed into, with the caret at the end of what it says */
      {
        typeInto(nth(marked, 0));
      } else if (arrow && ids.length && way === SELECT) {
        const far = event.shiftKey ? NUDGE_FAR : NUDGE;
        void did('move', ids, doc => moveBy(doc, ids, arrow[0] * far, arrow[1] * far));
      } else if (to) {
        choose(to);
      } else if (event.key === '[' || event.key === ']') {
        sized(event.key === ']' ? 1 : -1);
      } else {
        return false;
      }
      return true;
    },
  };
  /* What is drawn in its place, and what is drawn on the layer of the selection while it is moved. A line that is
     drawn again meanwhile is in neither: one that follows the layer, and one that shows as it would be. */
  const changing = tying?.line.id ?? '';
  const [below, above] = useMemo(() => {
    if (up) {
      const apart = (object: ScribblesObject): boolean => !!up.anew?.has(object.id);
      return [
        shown.filter(object => !up.ids.has(object.id) && !apart(object)),
        shown.filter(object => up.ids.has(object.id) && !apart(object)),
      ];
    }
    if (wiped) {
      return [wiped.objects, NOTHING];
    }
    return [changing ? shown.filter(object => object.id !== changing) : shown, NOTHING];
  }, [shown, up, changing, wiped]);
  /* the object that is typed into is drawn as the element the browser edits; one that is new is drawn over all */
  const into = typing && !typing.fresh ? typing.typed : undefined;
  const anchored = tying ? tying.on : joins ? over : undefined;
  const offers = anchored === undefined ? undefined : all.get(anchored);
  /* the strokes the stroke eraser came over show faint until it is let go; they keep their place among the others */
  const faint = wiped?.marks?.size
    ? [...wiped.marks].map(id => `#sc-plane [data-el="${CSS.escape(id)}"]`).join(',') + '{opacity:0.25}'
    : '';
  /* the circle of the eraser, where the pointer is: as large on the screen at every zoom */
  const [ringX, ringY] = spot.current ? onPlane(spot.current.x, spot.current.y) : [0, 0];
  /* the stroke that is being drawn shows as its pen draws; a brush as a line of its size until it is one */
  const pens = look ? PEN_LOOKS[look.pen] : null;
  const wide = look && pens ? look.size * pens.times : 0;
  return { move, release, keys, below, above, into, offers, faint, ringX, ringY, pens, wide };
}
