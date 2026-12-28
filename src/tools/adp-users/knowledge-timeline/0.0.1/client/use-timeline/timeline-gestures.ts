/* Where the events of a timeline stand, and the mouse on them. */
import { GRID, type Laid, type Placed, placed } from '../layout';
import type { Finding } from '../arrange-and-check';
import {
  type Change,
  type Collaborator,
  type DeepReadonly,
  type Point,
  type ToolHost,
  addsToSelection,
  follow,
  onPlane,
  placeNow,
  still,
  take,
  thingAt,
} from '../../../../../../core/client/portal/tool/kit';
import { SELF, addRelated, elementAt, elementKey, placeOfId, relate, resize } from '../operations';
import { nth } from '../../../../../../core/platform/present';
import { connectionPath, into, outOf } from '../opened';
import { followElements } from '../follow';
import type { TimelineDocument, TimelineElement } from '../../document';
import { hasClock, readTime, textLike } from '../times';
import type { TimelineState } from './timeline-state';

/** What the other parts of the page take from here. */
export interface TimelineGesturesParts {
  readonly connections: ReadonlyArray<{
    readonly id?: string;
    readonly from: string;
    readonly to: string;
    readonly label?: string;
  }>;
  readonly boxes: Placed[];
  readonly findingOf: ReadonlyMap<string, Finding>;
  readonly placeOf: (x: number, y: number) => { time: number; row: number };
  readonly typed: (key: string, text: string) => void;
  readonly relateFrom: (event: PointerEvent, at: number, backwards: boolean) => void;
  readonly pressElement: (at: number) => (event: PointerEvent) => void;
  readonly grip: (at: number, edge: 'begin' | 'end') => (event: PointerEvent) => void;
  readonly dragging: boolean;
  readonly hint: (element: DeepReadonly<TimelineElement>) => string;
  readonly lone: number;
  readonly boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
  readonly others: readonly Collaborator[];
}

/* what it is handed */
interface TimelineGesturesPartsGiven {
  readonly locked: boolean;
  readonly change: Change<TimelineDocument>;
  readonly pick: (element: string) => void;
  readonly host: ToolHost;
  readonly kept: DeepReadonly<TimelineDocument> | null;
  readonly doc: DeepReadonly<TimelineDocument>;
  readonly laid: Laid;
}

/** Where the events of a timeline stand, and the mouse on them. */
export function makeTimelineGestures(
  { locked, change, pick, host, kept, doc, laid }: TimelineGesturesPartsGiven,
  {
    findings,
    plane,
    renamingNow,
    rename,
    drawnNow,
    run,
    drawBand,
    selecting,
    renaming,
    relating,
    live,
    shared,
  }: TimelineState,
): TimelineGesturesParts {
  const boxes = doc.elements.map(element => placed(laid, element));
  const connections = doc.connections ?? [];
  const findingOf = new Map<string, Finding>();
  for (const finding of findings) {
    if (!findingOf.has(finding.element)) {
      findingOf.set(finding.element, finding);
    }
  }
  /* where a point of the page is on the plane, and the time and the row there */
  const onIt = (x: number, y: number): Point => (plane.current ? onPlane(plane.current, { x, y }) : { x: 0, y: 0 });
  const placeOf = (x: number, y: number): { time: number; row: number } => {
    const at = onIt(x, y);
    return { time: laid.timeAt(at.x), row: laid.rowAt(at.y) };
  };
  /* the label typed in place is the element's label */
  const typed = (key: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    const at = elementAt(doc, key);
    const was = doc.elements[at]?.label;
    const label = text.trim() || (doc.elements[at]?.end === undefined ? 'Moment' : 'Element');
    if (locked || was === undefined || label === was) {
      return;
    }
    void change(d => void (nth(d.elements, at).label = label));
  };
  drawnNow.current = { doc, run, placeOf };
  /* Draws a connection from an element to the pointer (from its begin: from the pointer to it), and once it is let go
     over another element connects the two; let go on the empty timeline, it adds an element there, connected. */
  const relateFrom = (event: PointerEvent, at: number, backwards: boolean): void => {
    const surface = plane.current;
    if (!surface || locked || event.button) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    take(event);
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    let moved = false;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!moved && still(dx, dy)) {
          return;
        }
        moved = true;
        const pointer = onIt(now.clientX, now.clientY);
        drawBand(
          backwards ? connectionPath(pointer, into(nth(boxes, at))) : connectionPath(outOf(nth(boxes, at)), pointer),
        );
      },
      up: now => {
        drawBand(null);
        if (!moved) {
          pick(elementKey(at));
          return;
        }
        /* let go in the timeline as it is drawn by now, which somebody else may have changed since the press */
        const drawn = drawnNow.current ?? { doc, run, placeOf };
        const own = placeNow(followElements, doc, drawn.doc, elementKey(at));
        if (own < 0) {
          return;
        }
        const target = thingAt(surface, now.clientX, now.clientY, 'data-elm');
        if (target !== null) {
          const other = Number(target);
          if (other === own) {
            host.shell.toast(SELF);
          } else {
            drawn.run(d => (backwards ? relate(d, other, own) : relate(d, own, other)));
          }
          return;
        }
        if (thingAt(surface, now.clientX, now.clientY, 'data-link') !== null) {
          return;
        }
        const place = drawn.placeOf(now.clientX, now.clientY);
        drawn.run(d => addRelated(d, own, place.time, place.row, backwards), true);
      },
      cancel: () => {
        drawBand(null);
      },
    });
  };
  /* A press on an element: with Relation it starts a connection from its end, and otherwise selects it and moves
     what is selected. */
  const pressElement = (at: number) => {
    const press = selecting.press(elementKey(at));
    return (event: PointerEvent): void => {
      if (renaming === elementKey(at)) {
        return;
      }
      if (relating && !addsToSelection(event)) {
        relateFrom(event, at, false);
      } else {
        press(event);
      }
    };
  };
  /* A grip of a selected period is dragged: that edge follows the pointer, and stops at the other edge. */
  const grip = (at: number, edge: 'begin' | 'end') => (event: PointerEvent) => {
    if (locked || event.button || !plane.current) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    take(event);
    const to = (x: number, y: number): number => placeOf(x, y).time;
    let time: number | null = null;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (time === null && still(dx, dy)) {
          return;
        }
        time = to(now.clientX, now.clientY);
        const draft = structuredClone(live.doc) as TimelineDocument | null;
        if (!draft?.elements[at]) {
          return;
        }
        resize(draft.elements[at], edge, time);
        live.show(draft);
      },
      up: () => {
        if (time === null) {
          return;
        }
        const at2 = time;
        void change(d => {
          if (d.elements[at]) {
            resize(d.elements[at], edge, at2);
          }
        }, elementKey(at));
      },
      cancel: () => {
        live.show(null);
      },
    });
  };
  /* while something is dragged: the time its left edge would land on and its row, above it */
  const dragging = doc !== kept;
  const hint = (element: DeepReadonly<TimelineElement>): string => {
    const begin = readTime(element.begin);
    return `${begin === undefined ? element.begin : textLike(begin, hasClock(element.begin) ? element.begin : undefined)} · row ${element.row}`;
  };
  const lone = selecting.ids.length === 1 ? elementAt(doc, nth(selecting.ids, 0)) : -1;
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    const at = placeOfId(doc, id);
    if (at < 0) {
      return undefined;
    }
    const box = nth(boxes, at);
    return { x: box.left - 4, y: box.middle - GRID.box / 2 - 4, width: box.right - box.left + 8, height: GRID.box + 8 };
  };
  const others = shared?.others ?? [];
  return {
    connections,
    boxes,
    findingOf,
    placeOf,
    typed,
    relateFrom,
    pressElement,
    grip,
    dragging,
    hint,
    lone,
    boxOf,
    others,
  };
}
