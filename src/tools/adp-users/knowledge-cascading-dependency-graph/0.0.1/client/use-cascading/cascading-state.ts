/* What the page of a cascading dependency graph keeps: what every diagram does (useDiagram), and what can be added to
   it. */
import {
  type DeepReadonly,
  type Diagram,
  type DiagramShown,
  type MenuEntry,
  type Point,
  type Run,
  useDiagram,
} from '../../../../../../core/client/portal/tool/kit';
import type { CascadingDocument } from '../../document';
import { type Finding, addElementAt, findingsOf, idOfElement, moveElement } from '../../format/operations';
import type { RefObject } from 'preact';
import { useRef } from 'preact/hooks';

/** What the other parts of the page take from here. */
export interface CascadingState extends Diagram<CascadingDocument, Finding> {
  readonly everything: (place: Point) => MenuEntry[];
  readonly drawnNow: RefObject<{
    doc: DeepReadonly<CascadingDocument>;
    run: Run<CascadingDocument>;
    placeOf: (x: number, y: number) => Point;
  } | null>;
}

/** What the page of a cascading dependency graph keeps: what is selected, renamed and related. */
export function useCascadingState(shown: DiagramShown<CascadingDocument>): CascadingState {
  const diagram = useDiagram<CascadingDocument, Finding>(shown, {
    name: 'The cascading dependency graph',
    field: '.cdg-edit',
    mover: element =>
      element.startsWith('e.')
        ? {
            by: (doc, dx, dy) => {
              moveElement(doc, Number(element.slice(2)), dx, dy);
            },
          }
        : undefined,
    idOf: idOfElement,
    findings: findingsOf,
  });
  /* the document as it is drawn now, and what changes it, for a gesture that goes on while somebody else changes it */
  const drawnNow: CascadingState['drawnNow'] = useRef(null);
  const everything = (place: Point): MenuEntry[] => [
    {
      label: 'Add Element Here',
      icon: 'plus',
      disabled: diagram.no,
      action: () => {
        diagram.run(d => addElementAt(d, place), true);
      },
    },
    ...diagram.noteEntries(),
    ...diagram.offered(),
  ];
  return { ...diagram, everything, drawnNow };
}
