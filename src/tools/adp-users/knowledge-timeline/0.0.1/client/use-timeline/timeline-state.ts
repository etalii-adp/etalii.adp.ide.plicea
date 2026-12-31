/* What the page of a timeline keeps: what every diagram does (useDiagram), how it is laid out, and what can be added. */
import {
  type DeepReadonly,
  type Diagram,
  type DiagramShown,
  type MenuEntry,
  type Run,
  useDiagram,
} from '../../../../../../core/client/portal/tool/kit';
import type { TimelineDocument } from '../../document';
import { type Dispatch, type StateUpdater, useRef, useState } from 'preact/hooks';
import { GRID, type Laid, laidOut } from '../layout';
import { addElement, idOfKey, moveBy } from '../../format/operations';
import { type Finding, NOTHING_TO_ARRANGE, arrange, findingsOf } from '../../format/arrange-and-check';
import { DAY } from '../../format/times';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface TimelineState extends Diagram<TimelineDocument, Finding> {
  readonly laid: Laid | null;
  readonly arranging: () => MenuEntry;
  readonly adds: (time: number, row: number) => MenuEntry[];
  readonly drawnNow: RefObject<{
    doc: DeepReadonly<TimelineDocument>;
    run: Run<TimelineDocument>;
    placeOf: (x: number, y: number) => { time: number; row: number };
  } | null>;
  /* draws the timeline again, after what only this page keeps changed */
  readonly again: Dispatch<StateUpdater<number>>;
}

/** What the page of a timeline keeps: what is selected, renamed, related and dragged. */
export function useTimelineState(shown: DiagramShown<TimelineDocument>): TimelineState {
  const { item, picked } = shown;
  const [, again] = useState(0);
  /* an element moves by time and rows, a connection not at all */
  const diagram = useDiagram<TimelineDocument, Finding>(shown, {
    name: 'The timeline',
    field: '.km-edit',
    mover: (element, drawn) =>
      element.startsWith('e.') && drawn
        ? {
            by: (doc, dx, dy) => {
              const moved = doc.elements[Number(element.slice(2))];
              if (moved) {
                moveBy(moved, dx / laidOut(item.id, drawn).per, Math.round(dy / GRID.row));
              }
            },
          }
        : undefined,
    idOf: idOfKey,
    findings: findingsOf,
  });
  const { doc, no, run } = diagram;
  const laid = doc ? laidOut(item.id, doc) : null;
  /* the document as it is drawn now, and what changes it, for a gesture that goes on while somebody else changes it */
  const drawnNow: TimelineState['drawnNow'] = useRef(null);
  const arranging = (): MenuEntry => ({
    label: 'Arrange Diagram',
    icon: 'layout',
    disabled: no ?? (doc?.elements.length ? null : NOTHING_TO_ARRANGE),
    action: () => {
      run(d => {
        arrange(d);
        return picked;
      });
    },
  });
  /* what can be added where the menu was opened */
  const adds = (time: number, row: number): MenuEntry[] => [
    {
      label: 'Add Element Here',
      icon: 'plus',
      disabled: no,
      action: () => {
        run(d => addElement(d, { begin: time, end: time + 14 * DAY, row }), true);
      },
    },
    {
      label: 'Add Moment Here',
      disabled: no,
      action: () => {
        run(d => addElement(d, { begin: time, row }), true);
      },
    },
  ];
  return { ...diagram, laid, arranging, adds, drawnNow, again };
}
