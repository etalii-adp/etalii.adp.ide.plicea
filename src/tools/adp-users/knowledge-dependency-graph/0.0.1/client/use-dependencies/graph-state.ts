/* What the page of a dependency graph keeps: what every diagram does (useDiagram), and what can be added to it. */
import {
  type DeepReadonly,
  type Diagram,
  type DiagramShown,
  type MenuEntry,
  type Point,
  type Run,
  useDiagram,
} from '../../../../../../core/client/portal/tool/kit';
import type { DependencyDocument } from '../../document';
import { type Finding, addNodeAt, findingsOf, idOfElement, moveNode } from '../../format/operations';
import type { RefObject } from 'preact';
import { useRef } from 'preact/hooks';

/** What the other parts of the page take from here. */
export interface GraphState extends Diagram<DependencyDocument, Finding> {
  readonly everything: (place: Point) => MenuEntry[];
  readonly drawnNow: RefObject<{
    doc: DeepReadonly<DependencyDocument>;
    run: Run<DependencyDocument>;
    placeOf: (x: number, y: number) => Point;
  } | null>;
}

/** What the page of a dependency graph keeps: what is selected, renamed and related. */
export function useGraphState(shown: DiagramShown<DependencyDocument>): GraphState {
  /* a node moves across and onto a row, and a dependency with its nodes */
  const diagram = useDiagram<DependencyDocument, Finding>(shown, {
    name: 'The dependency graph',
    field: '.km-edit',
    mover: element =>
      element.startsWith('n.')
        ? {
            by: (doc, dx, dy) => {
              moveNode(doc, Number(element.slice(2)), dx, dy);
            },
          }
        : undefined,
    idOf: idOfElement,
    findings: findingsOf,
  });
  /* the document as it is drawn now, and what changes it, for a gesture that goes on while somebody else changes it */
  const drawnNow: GraphState['drawnNow'] = useRef(null);
  /* what can be done on the canvas beside the nodes, at a place of the document */
  const everything = (place: Point): MenuEntry[] => [
    {
      label: 'Add Node Here',
      icon: 'plus',
      disabled: diagram.no,
      action: () => {
        diagram.run(d => addNodeAt(d, place), true);
      },
    },
    ...diagram.noteEntries(),
    ...diagram.offered(),
  ];
  return { ...diagram, everything, drawnNow };
}
