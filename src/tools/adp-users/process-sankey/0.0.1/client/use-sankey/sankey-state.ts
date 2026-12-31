/* What the page of a Sankey diagram keeps while it is open: what every diagram does (useDiagram), the node that is
   dragged in its column, and what can be done to the whole of it. */
import { type Dispatch, type StateUpdater, useRef, useState } from 'preact/hooks';
import {
  type DeepReadonly,
  type Diagram,
  type DiagramShown,
  type MenuEntry,
  type Run,
  useDiagram,
} from '../../../../../../core/client/portal/tool/kit';
import type { FlowColor, SankeyDocument } from '../../document';
import type { Dragging } from '../drawn-sankey';
import {
  type Finding,
  arrange,
  findingsOf,
  idOfElement,
  scaleThickness,
  whyNotThicker,
} from '../../format/arranging/thickness-and-findings';
import { COLORS, addNode, flowColorOf, whyNotArrange } from '../../format/operations';
import { nth } from '../../../../../../core/platform/present';
import type { RefObject } from 'preact';

/** What the page keeps, for the operations and the gestures on it. */
export interface SankeyState extends Diagram<SankeyDocument, Finding> {
  readonly colorsMenu: (now: string | undefined, set: (doc: SankeyDocument, colour: string) => void) => MenuEntry[];
  readonly drawnNow: RefObject<{ doc: DeepReadonly<SankeyDocument>; run: Run<SankeyDocument> } | null>;
  readonly drag: Dispatch<StateUpdater<Dragging | null>>;
  readonly dragging: Dragging | null;
  readonly everything: () => MenuEntry[];
}

/** What the page of a Sankey diagram keeps while it is open: what is selected, renamed and dragged, and how it is drawn now. */
export function useSankeyState(shown: DiagramShown<SankeyDocument>): SankeyState {
  /* the node that is dragged up or down its column */
  const [dragging, drag] = useState<Dragging | null>(null);
  /* a node is not moved freely, as the diagram lays itself out, and changes its place by a drag */
  const diagram = useDiagram<SankeyDocument, Finding>(shown, {
    name: 'The Sankey diagram',
    field: '.sankey-edit',
    busy: dragging !== null,
    idOf: idOfElement,
    findings: findingsOf,
  });
  const { doc, no, offered, run } = diagram;
  const { picked } = shown;
  /* the document as it is drawn now, and what changes it, for a gesture that goes on while somebody else changes it */
  const drawnNow: SankeyState['drawnNow'] = useRef(null);
  /* the colors a node or a flow can be, for a submenu */
  const colorsMenu = (now: string | undefined, set: (doc: SankeyDocument, colour: string) => void): MenuEntry[] => [
    {
      label: 'Default',
      checked: !now,
      action: () => {
        run(d => {
          set(d, '');
          return picked;
        });
      },
    },
    '-',
    ...COLORS.map(word => ({
      label: nth(word, 0).toUpperCase() + word.slice(1),
      checked: now === word,
      action: () => {
        run(d => {
          set(d, word);
          return picked;
        });
      },
    })),
  ];
  /* what can be done on the diagram beside its nodes and flows */
  const everything = (): MenuEntry[] => [
    {
      label: 'Add Node',
      icon: 'plus',
      disabled: no,
      action: () => {
        run(d => addNode(d), true);
      },
    },
    '-',
    {
      label: 'Arrange Diagram',
      icon: 'wand',
      disabled: no ?? (doc ? whyNotArrange(doc) : null),
      action: () => {
        run(d => arrange(d));
      },
    },
    {
      label: 'Thicker',
      icon: 'plus',
      disabled: no ?? (doc ? whyNotThicker(doc, 1) : null),
      action: () => {
        run(d => {
          scaleThickness(d, 1);
          return picked;
        });
      },
    },
    {
      label: 'Thinner',
      icon: 'minus',
      disabled: no ?? (doc ? whyNotThicker(doc, -1) : null),
      action: () => {
        run(d => {
          scaleThickness(d, -1);
          return picked;
        });
      },
    },
    {
      label: 'Flows Take the Color Of',
      disabled: no,
      submenu: (
        [
          ['target', 'The Node They Reach'],
          ['source', 'The Node They Leave'],
        ] as Array<[FlowColor, string]>
      ).map(([one, label]) => ({
        label,
        checked: doc ? flowColorOf(doc) === one : false,
        action: () => {
          run(d => {
            if (one === 'source') {
              d['flow-color'] = 'source';
            } else {
              delete d['flow-color'];
            }
            return picked;
          });
        },
      })),
    },
    ...diagram.noteEntries(),
    ...offered(),
  ];
  return { ...diagram, colorsMenu, drawnNow, drag, dragging, everything };
}
