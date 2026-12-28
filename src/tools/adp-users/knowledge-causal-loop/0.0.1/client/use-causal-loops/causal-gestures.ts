/* The mouse on a causal loop diagram: relating variables, and how the others are shown. */
import {
  type Change,
  type Collaborator,
  type DeepReadonly,
  type Point,
  addsToSelection,
  onPlane,
  placeNow,
  relate,
  thingAt,
} from '../../../../../../core/client/portal/tool/kit';
import { BOX, type Drawn, arrow } from '../layout';
import { nth } from '../../../../../../core/platform/present';
import { followShown } from '../follow';
import { setEnd } from '../operations';
import type { CausalLoopDocument } from '../../document';
import type { CausalState } from './causal-state';
import type { CausalLayoutParts } from './causal-layout';

/** What the other parts of the page take from here. */
export interface CausalGesturesParts {
  readonly relateFrom: (event: PointerEvent, anchor: number, towards: boolean, was?: number) => void;
  readonly pressVariable: (at: number) => (event: PointerEvent) => void;
  readonly lone: number;
  readonly loneLink:
    | {
        readonly from: number;
        readonly to: number;
        readonly sign: '+' | '-';
        readonly delay?: boolean | undefined | undefined;
        readonly flipped?: boolean | undefined | undefined;
      }
    | undefined;
  readonly loneDrawn: Drawn | null;
  readonly boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
  readonly others: readonly Collaborator[];
}

/* what it is handed */
interface CausalGesturesPartsGiven {
  readonly change: Change<CausalLoopDocument>;
  readonly locked: boolean;
  readonly pick: (element: string) => void;
  readonly picked: string;
  readonly doc: DeepReadonly<CausalLoopDocument>;
}

/** The mouse on a causal loop diagram: relating variables, and how the others are shown. */
export function makeCausalGestures(
  { change, locked, pick, picked, doc }: CausalGesturesPartsGiven,
  { plane, drawnNow, drawBand, selecting, renaming, relating, shared }: CausalState,
  { moved, boxes, arrows }: CausalLayoutParts,
): CausalGesturesParts {
  /* where a point of the page is on the diagram, as the arrows are drawn */
  const drawnAt = (x: number, y: number): Point => {
    const on = plane.current ? onPlane(plane.current, { x, y }) : { x: 0, y: 0 };
    return { x: on.x - moved.x, y: on.y - moved.y };
  };
  drawnNow.current = { doc, change };
  /* Draws an arrow from a variable (anchor) to the pointer, or from the pointer to it (towards), and once it is let go
     over another variable makes it: a new arrow, or the one that was (was) led there instead. */
  const relateFrom = (event: PointerEvent, anchor: number, towards: boolean, was?: number): void => {
    const surface = plane.current;
    if (!surface || locked) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    /* the keys of the diagram are heard from here on, Delete for the arrow that is drawn among them */
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    relate(event, event.currentTarget as HTMLElement, String(anchor), {
      targetAt: (x, y) => thingAt(surface, x, y, 'data-var'),
      draw: to => {
        if (!to) {
          drawBand(null);
          return;
        }
        const at = drawnAt(to.x, to.y);
        const pointer = { ...at, w: 0, h: 0 };
        drawBand(
          (towards ? arrow(pointer, nth(boxes, anchor), [], false) : arrow(nth(boxes, anchor), pointer, [], false)).d,
        );
      },
      click: () => {
        if (was === undefined) {
          pick(`v.${anchor}`);
        }
      },
      done: target => {
        /* let go in the diagram as it is drawn by now, which somebody else may have changed since the press */
        const drawn = drawnNow.current ?? { doc, change };
        const own = placeNow(followShown, doc, drawn.doc, `v.${anchor}`);
        const link = was === undefined ? undefined : placeNow(followShown, doc, drawn.doc, `l.${was}`);
        const other = Number(target);
        if (own < 0 || own === other || (link !== undefined && link < 0)) {
          return;
        }
        const [from, to] = towards ? [other, own] : [own, other];
        let at = -1;
        void drawn.change(
          d => void (at = setEnd(d, link, from, to)),
          () => (at >= 0 ? `l.${at}` : picked),
        );
      },
    });
  };
  /* a press on a variable: with Relation it starts an arrow, and otherwise selects it and moves what is selected */
  const pressVariable = (at: number) => {
    const press = selecting.press(`v.${at}`);
    return (event: PointerEvent): void => {
      if (renaming === `v.${at}`) {
        return;
      }
      if (relating && !addsToSelection(event)) {
        relateFrom(event, at, false);
      } else {
        press(event);
      }
    };
  };
  /* the arrow that is selected alone, which has its ends as handles */
  const lone =
    selecting.ids.length === 1 && nth(selecting.ids, 0).startsWith('l.') ? Number(nth(selecting.ids, 0).slice(2)) : -1;
  const loneLink = lone >= 0 && !locked ? doc.links[lone] : undefined;
  const loneDrawn = loneLink ? nth(arrows, lone) : null;
  /* the box of what another marked, where it shows */
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    const variable = doc.variables.findIndex(one => one.id === id);
    if (variable >= 0) {
      const box = nth(boxes, variable);
      return { x: moved.x + box.x - box.w, y: moved.y + box.y - box.h, width: box.width, height: BOX.height };
    }
    const loop = doc.loops.find(one => one.id === id);
    return loop && { x: moved.x + loop.x - 30, y: moved.y + loop.y - 16, width: 60, height: 44 };
  };
  const others = shared?.others ?? [];
  return { relateFrom, pressVariable, lone, loneLink, loneDrawn, boxOf, others };
}
