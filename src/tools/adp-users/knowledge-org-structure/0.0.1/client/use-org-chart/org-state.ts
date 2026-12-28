/* What the page of an organization structure keeps: what every diagram does (useDiagram), and the unit that is dragged. */
import { type Dispatch, type StateUpdater, useRef, useState } from 'preact/hooks';
import {
  type DeepReadonly,
  type Diagram,
  type DiagramShown,
  type Run,
  useDiagram,
} from '../../../../../../core/client/portal/tool/kit';
import type { Dragging } from '../drawn-org-chart';
import { type Finding, findingsOf, idOfElement } from '../../format/folds-lines-and-findings';
import type { OrgDocument } from '../../document';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface OrgState extends Diagram<OrgDocument, Finding> {
  readonly drawnNow: RefObject<{ doc: DeepReadonly<OrgDocument>; run: Run<OrgDocument> } | null>;
  readonly drag: Dispatch<StateUpdater<Dragging | null>>;
  readonly dragging: Dragging | null;
}

/** What the page of an organization structure keeps: what is selected, renamed, related and dragged. */
export function useOrgState(shown: DiagramShown<OrgDocument>): OrgState {
  /* the unit that is dragged onto another */
  const [dragging, drag] = useState<Dragging | null>(null);
  /* a unit is not moved freely, as the chart lays itself out, and goes under another by a drag */
  const diagram = useDiagram<OrgDocument, Finding>(shown, {
    name: 'The organization structure',
    field: '.org-edit',
    busy: dragging !== null,
    idOf: idOfElement,
    findings: findingsOf,
  });
  /* the document as it is drawn now, and what changes it, for a gesture that goes on while somebody else changes it */
  const drawnNow: OrgState['drawnNow'] = useRef(null);
  return { ...diagram, drawnNow, drag, dragging };
}
