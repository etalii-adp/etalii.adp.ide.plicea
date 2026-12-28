/* What the Sankey diagram's tool is made of beside what it draws (opened.tsx): the Toolbox, which offers a node, the
   ways to work (Select, and Relation to draw a flow from one node to another), what is added where, and the Properties
   of a node and of a flow, each with the keys of the whole diagram. */
import {
  type Choice,
  type Doing,
  type MenuEntry,
  type Presence,
  type PropRow,
  type Shown,
  type Tool,
  type ToolboxGroup,
  choice,
  numbered,
  relationWays,
  removes,
  toolBy,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import type { SankeyDocument } from '../document';
import { followElements } from './follow';
import type { VNode } from 'preact';
import { elementsOf } from './arranging/thickness-and-findings';
import {
  addFlow,
  addNode,
  addNodeAt,
  flowsOf,
  formatted,
  labelOf,
  nodeFormat,
  nodeOf,
  removeElements,
  stepOf,
  stepValue,
  throughOf,
  whyNotFlow,
} from './operations';
import { colourRows, diagramGroup, setColour, setText } from './diagram-group';
import { laidOut } from './arranging/layout';
import { nth } from '../../../../../core/platform/present';

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({
  SankeyDiagram,
}: {
  SankeyDiagram: (props: Shown<SankeyDocument> & { together?: Together }) => VNode;
}): Tool =>
  toolBy(host =>
    host.shell.editor<SankeyDocument>({
      View: given =>
        SankeyDiagram({
          ...given,
          together: {
            offer: () => host.collaboration.offer(given.item),
            presence: () => host.collaboration.presence(given.item),
            watch: changed => host.collaboration.watch(given.item, changed),
            report: what => {
              host.collaboration.report(given.item, what);
            },
            follow: id => {
              host.collaboration.follow(given.item, id);
            },
          },
        }),
      empty: () => ({ sankey: 1, nodes: [], flows: [] }),
      follow: followElements,
      offers: OFFERS,
      ways: WAYS,
      /* several can be selected: everything by Select All, and Delete takes what is selected away */
      selection: {
        all: doc => elementsOf(doc),
        remove: (doc, elements) => void removeElements(doc, elements),
      },
      /* What is dropped on the diagram goes into the column nearest to where it was dropped, at that height; otherwise
         a node is added after the others. */
      add: (doc, { at }) => (at ? addNodeAt(doc, at) : addNode(doc)),
      sheet: (doc, element, sheets) => {
        const { change, locked } = sheets;
        const [what, place] = element.split('.');
        const at = Number(place);
        const named = (id: string): string => labelOf(doc.nodes[nodeOf(doc, id)]) || `${id} (no such node)`;
        const nodes: Choice[] = doc.nodes.flatMap((node, place) =>
          node.id && nodeOf(doc, node.id) === place ? [[node.id, labelOf(node)] as Choice] : [],
        );
        if (what === 'f') {
          const flow = doc.flows[at];
          if (!flow) {
            return null;
          }
          const end = (key: 'from' | 'to', id: string): void =>
            void change(doc => {
              const one = nth(doc.flows, at);
              const [from, to] = key === 'from' ? [id, one.to] : [one.from, id];
              if (
                id === one[key] ||
                whyNotFlow({ ...doc, flows: doc.flows.filter(other => other !== one) }, from, to)
              ) {
                return;
              }
              one[key] = id;
            });
          return {
            icon: 'sankey',
            colour: 'teal',
            title: `${named(flow.from)} → ${named(flow.to)}`,
            subtitle: `Flow · ${formatted(doc.format, flow.value ?? 0)}`,
            groups: [
              [
                'Flow',
                [
                  [
                    'From',
                    choice(
                      flow.from,
                      nodes,
                      id => {
                        end('from', id);
                      },
                      locked,
                    ),
                  ],
                  [
                    'To',
                    choice(
                      flow.to,
                      nodes,
                      id => {
                        end('to', id);
                      },
                      locked,
                    ),
                  ],
                  [
                    'Value',
                    numbered(
                      flow.value === undefined ? '' : String(flow.value),
                      value =>
                        void change(doc => {
                          const number = Number(value);
                          if (value.trim() === '') {
                            delete nth(doc.flows, at).value;
                          } else if (Number.isFinite(number) && number >= 0) {
                            nth(doc.flows, at).value = number;
                          }
                        }),
                      locked,
                      { min: 0, hint: 'How much flows' },
                    ),
                  ],
                  [
                    'Step',
                    numbered(
                      flow.step === undefined ? '' : String(flow.step),
                      value =>
                        void change(doc => {
                          const number = Number(value);
                          if (value.trim() === '') {
                            delete nth(doc.flows, at).step;
                          } else if (Number.isFinite(number) && number > 0) {
                            nth(doc.flows, at).step = number;
                          }
                        }),
                      locked,
                      { min: 0, hint: `${stepOf(flow)} where none is given` },
                    ),
                  ],
                  ...colourRows(
                    flow.color,
                    colour =>
                      change(doc => {
                        setColour(nth(doc.flows, at), colour);
                      }),
                    locked,
                    'Of its node',
                  ),
                  [
                    'Description',
                    typed(
                      flow.description ?? '',
                      text =>
                        void change(doc => {
                          setText(nth(doc.flows, at), 'description', text);
                        }),
                      locked,
                      true,
                    ),
                  ],
                  ['In', sheets.item.name],
                ],
              ],
              !locked && [
                'Change',
                [
                  [
                    '',
                    {
                      action: 'Increase value',
                      icon: 'plus',
                      run: () => void change(doc => void stepValue(doc, at, 1)),
                    },
                  ],
                  [
                    '',
                    {
                      action: 'Decrease value',
                      icon: 'minus',
                      run: () => void change(doc => void stepValue(doc, at, -1)),
                    },
                  ],
                  [
                    '',
                    {
                      action: 'Remove flow',
                      icon: 'x',
                      run: () => void change(doc => void removeElements(doc, [element]), ''),
                    },
                  ],
                ],
              ],
              diagramGroup(doc, sheets),
            ],
          };
        }
        const node = doc.nodes[at];
        if (what !== 'n' || !node) {
          return null;
        }
        const { inflow, outflow } = throughOf(doc, node.id);
        const value = Math.max(inflow, outflow);
        const others = nodes.filter(([id]) => id !== node.id);
        const columns = Math.max(1, ...laidOut(doc).bars.map(bar => bar.column + 1)) + 1;
        /* the flows from this node, or to it, as a list of the nodes at their other ends */
        const flowRow = (label: string, outward: boolean): PropRow => {
          const ends = doc.flows
            .filter(flow => (outward ? flow.from === node.id : flow.to === node.id))
            .map(flow => (outward ? flow.to : flow.from));
          return [
            label,
            {
              many: others.filter(([id]) => ends.includes(id)),
              options: others.filter(
                ([id]) => !ends.includes(id) && !whyNotFlow(doc, outward ? node.id : id, outward ? id : node.id),
              ),
              add: id =>
                void change(doc => {
                  const other = nodeOf(doc, id);
                  addFlow(doc, outward ? at : other, outward ? other : at);
                }),
              remove: id =>
                void change(doc => {
                  doc.flows = doc.flows.filter(
                    flow => !(flow.from === (outward ? node.id : id) && flow.to === (outward ? id : node.id)),
                  );
                }),
              lock: locked,
            },
          ];
        };
        const going = flowsOf(doc, at).length;
        return {
          icon: 'sankey',
          colour: 'teal',
          title: labelOf(node),
          subtitle: `Node · ${formatted(nodeFormat(doc, node), value)}`,
          groups: [
            [
              'Node',
              [
                [
                  'Name',
                  typed(
                    node.name,
                    name => void change(doc => void (nth(doc.nodes, at).name = name.trim() || nth(doc.nodes, at).name)),
                    locked,
                  ),
                ],
                ...colourRows(
                  node.color,
                  colour =>
                    change(doc => {
                      setColour(nth(doc.nodes, at), colour);
                    }),
                  locked,
                  'Grey',
                ),
                [
                  'Note',
                  typed(
                    node.note ?? '',
                    text =>
                      void change(doc => {
                        setText(nth(doc.nodes, at), 'note', text);
                      }),
                    locked,
                  ),
                ],
                [
                  'Format',
                  {
                    ...typed(
                      node.format ?? '',
                      text =>
                        void change(doc => {
                          setText(nth(doc.nodes, at), 'format', text);
                        }),
                      locked,
                    ),
                    hint: doc.format ? `The diagram's: ${doc.format}` : '{value} stands for the number',
                  },
                ],
                [
                  'Column',
                  choice(
                    node.column === undefined ? '' : String(node.column),
                    [
                      ['', 'Placed by its flows'],
                      ...Array.from({ length: columns }, (_, i): Choice => [String(i + 1), `Column ${i + 1}`]),
                    ],
                    to =>
                      void change(doc => {
                        if (to) {
                          nth(doc.nodes, at).column = Number(to);
                        } else {
                          delete nth(doc.nodes, at).column;
                        }
                      }),
                    locked,
                  ),
                ],
                [
                  'Description',
                  typed(
                    node.description ?? '',
                    text =>
                      void change(doc => {
                        setText(nth(doc.nodes, at), 'description', text);
                      }),
                    locked,
                    true,
                  ),
                ],
                ['Value', formatted(nodeFormat(doc, node), value)],
                ['Flows in', formatted(nodeFormat(doc, node), inflow)],
                ['Flows out', formatted(nodeFormat(doc, node), outflow)],
                ['In', sheets.item.name],
              ],
            ],
            ['Flows', [flowRow('Flows to', true), flowRow('Flows from', false)]],
            host.properties.leads(node.link, sheets, (doc, link) => void (nth(doc.nodes, at).link = link)),
            diagramGroup(doc, sheets),
            removes(
              going ? `node and its ${going === 1 ? 'flow' : `${going} flows`}` : 'node',
              () => void change(doc => void removeElements(doc, [element]), ''),
              locked,
            ),
          ],
        };
      },
    }),
  );

/* what a diagram asks of a collaboration, for the document it shows (spec 102, contracts/tool-contract.md) */
export interface Together {
  /* the entry "Collaborate" of its context menus, where the page offers one */
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}

/* the Toolbox: a node */
export const OFFERS: readonly ToolboxGroup[] = [
  { title: 'Sankey diagram', entries: [{ id: 'node', label: 'Node', icon: 'sankey', colour: 'teal' }] },
];

/* the ways to work on a diagram: select, and drag a node up or down its column; or draw a flow between two nodes */
export const WAYS = relationWays(
  'Click a node or a flow to select it, Shift-click to add to the selection, drag over the empty diagram to select with a frame, and drag a node up or down its column to give it another place there',
  'Drag from one node to another to draw a flow from the first to the second, carrying what is left over at the first; its value is changed in the Properties',
);

/* ---- what the diagram works out and does while it shows: its template (opened.tsx) draws what this answers ------- */

/* the props the template is drawn with */
export type SankeyShown = Shown<SankeyDocument> & { together?: Together };
