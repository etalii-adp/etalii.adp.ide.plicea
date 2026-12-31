/* What the page of a causal loop diagram keeps: what every diagram does (useDiagram), the loop that is held down, and
   what can be added. */
import {
  type Change,
  type DeepReadonly,
  type Diagram,
  type DiagramShown,
  type MenuEntry,
  type Point,
  useDiagram,
} from '../../../../../../core/client/portal/tool/kit';
import type { CausalLoopDocument } from '../../document';
import { type Dispatch, type StateUpdater, useEffect, useRef, useState } from 'preact/hooks';
import { CANVAS } from '../opened';
import { type Finding, findingsOf } from '../../format/loops';
import { addLoop, addVariable, idOfElement, moveElement } from '../../format/operations';
import { useLinkedKeys } from '../../../../../ide/ide-links/0.0.1/client/public';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface CausalState extends Diagram<CausalLoopDocument, Finding> {
  readonly everything: (place: Point) => MenuEntry[];
  readonly linked: ReadonlySet<string>;
  readonly pulling: number | null;
  readonly pull: Dispatch<StateUpdater<number | null>>;
  readonly drawnNow: RefObject<{ doc: DeepReadonly<CausalLoopDocument>; change: Change<CausalLoopDocument> } | null>;
}

/** What the page of a causal loop diagram keeps: what is selected, renamed, related and pulled. */
export function useCausalState(shown: DiagramShown<CausalLoopDocument>): CausalState {
  /* a variable and a loop move, an arrow follows them, and the diagram itself (CANVAS) moves nothing */
  const diagram = useDiagram<CausalLoopDocument, Finding>(shown, {
    name: 'The causal loop diagram',
    field: '.km-edit',
    nudge: true,
    mover: element =>
      element === CANVAS || element.startsWith('l.')
        ? undefined
        : {
            by: (doc, dx, dy) => {
              moveElement(doc, element, dx, dy);
            },
          },
    idOf: idOfElement,
    findings: findingsOf,
  });
  const { no, run } = diagram;
  /* the document as it is drawn now, and what changes it, for a gesture that goes on while somebody else changes it */
  const drawnNow: CausalState['drawnNow'] = useRef(null);
  /* the loop whose mark is held down, which shows the arrows it runs through while it is */
  const [pulling, pull] = useState<number | null>(null);
  useEffect(() => {
    if (pulling === null) {
      return;
    }
    const letGo = (): void => {
      pull(null);
    };
    window.addEventListener('pointerup', letGo);
    window.addEventListener('pointercancel', letGo);
    return () => {
      window.removeEventListener('pointerup', letGo);
      window.removeEventListener('pointercancel', letGo);
    };
  }, [pulling]);
  /* the variables and loops that are linked with items of other documents, whose names the link icon follows
     (ide-links) */
  const linked = useLinkedKeys(shown.host, shown.item);
  /* what can be added, at a place of the document */
  const adds = (place: Point): MenuEntry[] => [
    {
      label: 'Add Variable',
      icon: 'plus',
      disabled: no,
      action: () => {
        run(d => addVariable(d, place), true);
      },
    },
    {
      label: 'Add Reinforcing Loop',
      disabled: no,
      action: () => {
        run(d => addLoop(d, 'R', place), true);
      },
    },
    {
      label: 'Add Balancing Loop',
      disabled: no,
      action: () => {
        run(d => addLoop(d, 'B', place), true);
      },
    },
  ];
  /* what can be done to the whole diagram, for the context menu beside its variables */
  const everything = (place: Point): MenuEntry[] => [...adds(place), ...diagram.noteEntries(), ...diagram.offered()];
  return { ...diagram, everything, linked, pulling, pull, drawnNow };
}
