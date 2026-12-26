/* What the Sankey diagram's tool is made of beside what it draws (opened.tsx): the Toolbox, which offers a node, the
   ways to work (Select, and Relation to draw a flow from one node to another), what is added where, and the Properties
   of a node and of a flow, each with the keys of the whole diagram. */
import type { Laid } from './layout';
import type { Collaborator, HeldSelect, KeyScope } from '../../../../../core/client/common/tool/kit';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { Shown } from '../../../../../core/client/common/tool/kit';
import type { VNode } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { FlowColour, SankeyDocument } from '../document';
import {
  addFlow,
  addNode,
  addNodeAt,
  arrange,
  COLOURS,
  DEFAULT_COLOUR,
  elementOfId,
  elementsOf,
  findingsOf,
  flowColourOf,
  flowPaint,
  flowsOf,
  formatted,
  idOfElement,
  isHex,
  labelOf,
  moveAmong,
  nodeFormat,
  nodeOf,
  PALETTE,
  paintOf,
  placeInColumn,
  relabel,
  removalSaid,
  removeElements,
  scaleThickness,
  stepOf,
  stepValue,
  throughOf,
  whyNotAmong,
  whyNotArrange,
  whyNotFlow,
  whyNotLess,
  whyNotThicker,
  type Finding,
} from './operations';
import {
  choice,
  numbered,
  removes,
  typed,
  type Choice,
  type DeepReadonly,
  toolBy,
  type Tool,
  type MenuEntry,
  type Presence,
  type Doing,
  type ToolboxGroup,
  type PropGroup,
  type PropRow,
  type Sheets,
  type PropSwatches,
  relationWays,
  RELATION,
  addsToSelection,
  follow,
  middleOf,
  onPlane,
  selectingOf,
  showMiddle,
  still,
  take,
  thingAt,
  useHeldSelect,
  KEYS,
  canvasKeys,
} from '../../../../../core/client/common/tool/kit';
import { GEOMETRY, laidOut, type Bar } from './layout';
import { present } from '../../../../../core/platform/present';
import { drop } from '../../../../../core/platform/drop';

type Read = DeepReadonly<SankeyDocument>;
type Swatch = PropSwatches['swatches'][number];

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
              const one = doc.flows[at];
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
                            delete doc.flows[at].value;
                          } else if (Number.isFinite(number) && number >= 0) {
                            doc.flows[at].value = number;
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
                            delete doc.flows[at].step;
                          } else if (Number.isFinite(number) && number > 0) {
                            doc.flows[at].step = number;
                          }
                        }),
                      locked,
                      { min: 0, hint: `${stepOf(flow)} where none is given` },
                    ),
                  ],
                  ...colourRows(
                    flow.color,
                    colour => change(doc => void setColour(doc.flows[at], colour)),
                    locked,
                    'Of its node',
                  ),
                  [
                    'Description',
                    typed(
                      flow.description ?? '',
                      text => void change(doc => void setText(doc.flows[at], 'description', text)),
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
                    name => void change(doc => void (doc.nodes[at].name = name.trim() || doc.nodes[at].name)),
                    locked,
                  ),
                ],
                ...colourRows(
                  node.color,
                  colour => change(doc => void setColour(doc.nodes[at], colour)),
                  locked,
                  'Grey',
                ),
                [
                  'Note',
                  typed(node.note ?? '', text => void change(doc => void setText(doc.nodes[at], 'note', text)), locked),
                ],
                [
                  'Format',
                  {
                    ...typed(
                      node.format ?? '',
                      text => void change(doc => void setText(doc.nodes[at], 'format', text)),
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
                          doc.nodes[at].column = Number(to);
                        } else {
                          delete doc.nodes[at].column;
                        }
                      }),
                    locked,
                  ),
                ],
                [
                  'Description',
                  typed(
                    node.description ?? '',
                    text => void change(doc => void setText(doc.nodes[at], 'description', text)),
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
            host.properties.leads(node.link, sheets, (doc, link) => void (doc.nodes[at].link = link)),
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

/* a colour of a node or a flow: none, a word of the palette, or #rrggbb */
export function setColour(one: { color?: string }, colour: string): void {
  if (colour) {
    one.color = colour;
  } else {
    delete one.color;
  }
}
/* a text of a node or a flow: an empty one takes it away */
export function setText<K extends string>(one: Partial<Record<K, string>>, key: K, text: string): void {
  if (text.trim()) {
    one[key] = text.trim() as (typeof one)[K];
  } else {
    drop(one, key);
  }
}
/* the swatches of the palette, the first of which is none: what a node or a flow is drawn in where it states none */
export const swatchesOf = (none: string): Swatch[] => [
  ['', none, PALETTE[DEFAULT_COLOUR]],
  ...COLOURS.map((word): Swatch => [word, word[0].toUpperCase() + word.slice(1), PALETTE[word]]),
];
/* the rows of a colour: a word of the palette to pick, and a colour of its own to type, both kept in color */
function colourRows(
  colour: string | undefined,
  set: (colour: string) => unknown,
  locked: boolean,
  none: string,
): PropRow[] {
  const custom = colour && isHex(colour) ? colour : '';
  return [
    [
      'Colour',
      { swatch: custom ? '' : (colour ?? ''), swatches: swatchesOf(none), set: one => void set(one), lock: locked },
    ],
    [
      'Custom colour',
      {
        ...typed(
          custom,
          text => void (text.trim() === '' || isHex(text.trim()) ? set(text.trim()) : undefined),
          locked,
        ),
        hint: '#rrggbb',
      },
    ],
  ];
}
/* the keys of the whole diagram, shown with every node and flow: how a value is written, whose colour a flow takes,
   and how thick the diagram is drawn */
function diagramGroup(doc: Read, { change, locked }: Sheets<SankeyDocument>): PropGroup {
  return [
    'Diagram',
    [
      [
        'Format',
        {
          ...typed(
            doc.format ?? '',
            text => void change(doc => void setText(doc as { format?: string }, 'format', text)),
            locked,
          ),
          hint: '{value} stands for the number, as €{value}M',
        },
      ],
      [
        'Flows take the colour of',
        choice(
          flowColourOf(doc),
          [
            ['target', 'The node they reach'],
            ['source', 'The node they leave'],
          ],
          to =>
            void change(doc => {
              if (to === 'source') {
                doc['flow-color'] = 'source';
              } else {
                delete doc['flow-color'];
              }
            }),
          locked,
        ),
      ],
      [
        'Thickness',
        numbered(
          doc.thickness === undefined ? '' : String(doc.thickness),
          value =>
            void change(doc => {
              const number = Number(value);
              if (value.trim() === '' || number === 1) {
                delete doc.thickness;
              } else if (Number.isFinite(number) && number >= 0.1 && number <= 10) {
                doc.thickness = number;
              }
            }),
          locked,
          { min: 0.1, max: 10, step: 0.25, hint: '1 where none is given' },
        ),
      ],
    ],
  ];
}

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

/* A node dragged up or down its column: how far, and where it lands there once it is let go. */
export interface Dragging {
  at: number;
  dy: number;
  /* the height on the plane of the line that shows where it lands */
  slot: number;
}

/* the height of the line that shows where a node dragged to a middle lands in its column */
export function slotOf(column: readonly Bar[], dragged: Bar, middle: number): number {
  const others = column.filter(bar => bar !== dragged);
  const before = others.find(bar => bar.y + bar.height / 2 > middle);
  if (before) {
    return before.y - GEOMETRY.gap / 2;
  }
  const last = others[others.length - 1];
  return last ? last.y + last.height + GEOMETRY.gap / 2 : dragged.y;
}

/* what Sankey is drawn with (useSankey) */
export interface DrawnSankey {
  laid: Laid | null;
  shared: Presence | null;
  others: readonly Collaborator[];
  renaming: string | null;
  rename: Dispatch<StateUpdater<string | null>>;
  typedIn: (element: string, text: string) => void;
  stopTyping: () => void;
  renamingNow: RefObject<string | null>;
  plane: RefObject<HTMLDivElement | null>;
  band: string | null;
  dragging: Dragging | null;
  refused: string | null;
  clearRefused: () => void;
  relating: boolean;
  held: HeldSelect;
  selecting: {
    ids: readonly string[];
    on: (element: string) => boolean;
    press: (element: string) => (event: PointerEvent) => void;
    band: (elements: readonly string[], adds: boolean) => void;
    key: (event: KeyboardEvent) => boolean;
  };
  findingOf: Map<string, Finding>;
  keys: KeyScope;
  menu: (event: MouseEvent) => void;
  everything: () => MenuEntry[];
  pressNode: (at: number) => (event: PointerEvent) => void;
  boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
  looked: () => void;
  pointed: (event: PointerEvent) => void;
  away: () => void;
  unfollow: (event: PointerEvent) => void;
  follow: (id: string | null) => void;
}

/* What the Sankey diagram shows and does: its nodes and flows, its layout, and the changes of each gesture. */
export function useSankey({
  host,
  item,
  doc,
  picked,
  pick,
  locked,
  change,
  way,
  choose,
  together,
}: SankeyShown): DrawnSankey {
  /* drawn again whenever what the others are doing changed */
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  const shared = together?.presence() ?? null;
  /* the node whose name is typed in place */
  const [renaming, rename] = useState<string | null>(null);
  /* the same as it is this moment: Enter and Escape end a rename before the page is drawn again, and the blur of the
     field that follows then names nothing, so that a name is not given twice, nor given at all after Escape */
  const renamingNow = useRef<string | null>(null);
  renamingNow.current = renaming;
  const plane = useRef<HTMLDivElement>(null);
  /* the element that is marked, by its id, and the document it was marked in */
  const marked = useRef<{ id?: string; doc?: object }>({});
  /* the flow that is being drawn, from a node to the pointer */
  const [band, drawBand] = useState<string | null>(null);
  /* the node that is dragged up or down its column */
  const [dragging, drag] = useState<Dragging | null>(null);
  /* what a gesture that was let go was refused for, said on the canvas until the next one */
  const [refused, refuse] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  /* Shift held chooses Select for as long as it is, where Relation is chosen */
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null || dragging !== null,
    choose: to => choose?.(to),
  }));
  /* what is selected: a node is not moved freely, as the diagram lays itself out, and changes its place by a drag */
  const selecting = selectingOf({ picked, pick, change, locked }, () => undefined, { held });
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.sk-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  /* what this page marked, told to the others while the diagram is shared */
  const markedNow = doc && selecting.ids.length === 1 ? idOfElement(doc, selecting.ids[0]) : undefined;
  const markedAll = doc ? selecting.ids.flatMap(element => idOfElement(doc, element) ?? []) : [];
  useEffect(() => {
    if (shared) {
      together?.report({ selection: markedAll });
    }
  }, [!!shared, markedAll.join(' ')]);
  /* what is marked stays marked where another's change gave it another place, as a node taken away before it */
  useLayoutEffect(() => {
    if (!shared || !doc) {
      return;
    }
    const was = marked.current;
    marked.current = { id: markedNow, doc };
    if (!was.id || was.doc === doc || markedNow === was.id) {
      return;
    }
    const element = elementOfId(doc, was.id);
    if (element && element !== picked) {
      marked.current = { id: was.id, doc };
      pick(element);
    }
  });
  /* following another: the place it looks at comes to the middle of this page's surface */
  const followed = shared?.following?.view;
  useLayoutEffect(() => {
    const surface = plane.current?.closest<HTMLElement>('.surf');
    if (followed && surface) {
      showMiddle(surface, item.id, followed);
    }
  }, [followed?.x, followed?.y]);
  /* where this page looks, told to the others once the surface was moved or zoomed */
  const looked = (): void => {
    if (!shared) {
      return;
    }
    requestAnimationFrame(() => {
      const surface = plane.current?.closest<HTMLElement>('.surf');
      const view = surface && middleOf(surface);
      if (view) {
        together?.report({ view });
      }
    });
  };
  useEffect(looked, [!!shared]);
  /* what is wrong with the diagram is listed in the Problems window while it shows, and picking one there selects what
     it is about */
  const findings: Finding[] = doc ? findingsOf(doc) : [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(finding => ({
        severity: finding.severity,
        message: finding.message,
        select: finding.element
          ? () => {
              pick(finding.element);
            }
          : undefined,
      })),
    );
  });
  useEffect(
    () => () => {
      host.problems.report(item, []);
    },
    [item.id],
  );
  const findingOf = new Map<string, Finding>();
  for (const finding of findings) {
    if (!findingOf.has(finding.element)) {
      findingOf.set(finding.element, finding);
    }
  }

  const no = locked ? 'The Sankey diagram cannot be changed.' : null;
  /* changes the document and marks what the change answers; typing starts in what it added */
  const run = (operation: (doc: SankeyDocument) => string, typing = false): void => {
    if (locked) {
      return;
    }
    let next = '';
    void change(
      doc => void (next = operation(doc)),
      () => next,
    ).then(() => {
      if (typing && next) {
        rename(next);
      }
    });
  };
  /* the entry Collaborate, where the page offers it */
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  /* the colours a node or a flow can be, for a submenu */
  const coloursMenu = (now: string | undefined, set: (doc: SankeyDocument, colour: string) => void): MenuEntry[] => [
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
    ...COLOURS.map(word => ({
      label: word[0].toUpperCase() + word.slice(1),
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
      disabled: no || (doc ? whyNotArrange(doc) : null),
      action: () => {
        run(d => arrange(d));
      },
    },
    {
      label: 'Thicker',
      icon: 'plus',
      disabled: no || (doc ? whyNotThicker(doc, 1) : null),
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
      disabled: no || (doc ? whyNotThicker(doc, -1) : null),
      action: () => {
        run(d => {
          scaleThickness(d, -1);
          return picked;
        });
      },
    },
    {
      label: 'Flows Take the Colour Of',
      disabled: no,
      submenu: (
        [
          ['target', 'The Node They Reach'],
          ['source', 'The Node They Leave'],
        ] as Array<[FlowColour, string]>
      ).map(([one, label]) => ({
        label,
        checked: doc ? flowColourOf(doc) === one : false,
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
    ...offered(),
  ];
  /* what can be done to a node or a flow, for its context menu; to several that are selected, Delete */
  const actions = (element: string): MenuEntry[] => {
    if (!doc) {
      return [];
    }
    const [what, place] = element.split('.');
    const at = Number(place);
    if (selecting.ids.length > 1 && selecting.on(element)) {
      const all = selecting.ids;
      return [
        {
          label: `Delete ${all.length} Selected`,
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => removeElements(d, all));
          },
        },
        ...offered(),
      ];
    }
    if (what === 'f') {
      const flow = doc.flows[at];
      if (!flow) {
        return [];
      }
      return [
        {
          label: 'Increase Value',
          shortcut: KEYS.increase,
          icon: 'plus',
          disabled: no,
          action: () => {
            run(d => stepValue(d, at, 1));
          },
        },
        {
          label: 'Decrease Value',
          shortcut: KEYS.decrease,
          icon: 'minus',
          disabled: no || whyNotLess(doc, at),
          action: () => {
            run(d => stepValue(d, at, -1));
          },
        },
        {
          label: 'Colour',
          icon: 'brush',
          disabled: no,
          submenu: coloursMenu(flow.color, (d, colour) => {
            setColour(d.flows[at], colour);
          }),
        },
        {
          label: 'Turn Round',
          icon: 'relation',
          disabled:
            no || whyNotFlow({ ...doc, flows: doc.flows.filter((_, place) => place !== at) }, flow.to, flow.from),
          action: () => {
            run(d => {
              const one = d.flows[at];
              [one.from, one.to] = [one.to, one.from];
              return element;
            });
          },
        },
        '-',
        {
          label: 'Delete',
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => removeElements(d, [element]));
          },
        },
        ...offered(),
      ];
    }
    const node = doc.nodes[at];
    if (!node) {
      return [];
    }
    const columns = Math.max(1, ...laidOut(doc).bars.map(bar => bar.column + 1)) + 1;
    return [
      {
        label: 'Rename',
        shortcut: KEYS.rename,
        disabled: no,
        action: () => {
          rename(element);
        },
      },
      /* linked with an item of another document (ide-links), by its id */
      host.links.entry(item, node.id, no),
      '-',
      {
        label: 'Add Flow To',
        icon: 'relation',
        disabled: no,
        submenu: doc.nodes.flatMap((other, place) =>
          place === at || !other.id
            ? []
            : [
                {
                  label: labelOf(other),
                  disabled: whyNotFlow(doc, node.id, other.id),
                  action: () => {
                    run(d => addFlow(d, at, place));
                  },
                },
              ],
        ),
      },
      {
        label: 'Add Node After It',
        icon: 'plus',
        shortcut: KEYS.addSibling,
        disabled: no,
        action: () => {
          run(d => addNode(d, undefined, d.nodes[at].column, at + 1), true);
        },
      },
      {
        label: 'Colour',
        icon: 'brush',
        disabled: no,
        submenu: coloursMenu(node.color, (d, colour) => {
          setColour(d.nodes[at], colour);
        }),
      },
      {
        label: 'Column',
        disabled: no,
        submenu: [
          {
            label: 'Placed by Its Flows',
            checked: node.column === undefined,
            action: () => {
              run(d => {
                delete d.nodes[at].column;
                return element;
              });
            },
          },
          '-',
          ...Array.from({ length: columns }, (_, i) => ({
            label: `Column ${i + 1}`,
            checked: node.column === i + 1,
            action: () => {
              run(d => {
                d.nodes[at].column = i + 1;
                return element;
              });
            },
          })),
        ],
      },
      '-',
      {
        label: 'Move Up',
        shortcut: KEYS.moveUp,
        disabled: no || whyNotAmong(doc, at, -1),
        action: () => {
          run(d => moveAmong(d, at, -1));
        },
      },
      {
        label: 'Move Down',
        shortcut: KEYS.moveDown,
        disabled: no || whyNotAmong(doc, at, 1),
        action: () => {
          run(d => moveAmong(d, at, 1));
        },
      },
      '-',
      {
        label: 'Delete',
        sub: removalSaid(doc, at),
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => {
          run(d => removeElements(d, [element]));
        },
      },
      ...offered(),
    ];
  };
  /* the name typed in place is the node's name */
  const typedIn = (element: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    if (!doc) {
      return;
    }
    const was = doc.nodes[Number(element.slice(2))]?.name;
    if (locked || was === undefined || !text.trim() || text.trim() === was) {
      return;
    }
    void change(d => {
      relabel(d, element, text);
    });
  };
  const stopTyping = (): void => {
    renamingNow.current = null;
    rename(null);
  };
  const laid = doc ? laidOut(doc) : null;
  /* the keys of the diagram, as every canvas has them (keys.ts), and the arrows, which walk a column and along the
     flows */
  const keys = canvasKeys({
    selecting,
    actions,
    renaming,
    ways: WAYS,
    locked,
    choose,
    more: event => {
      if (!doc || !laid || !event.key.startsWith('Arrow') || event.ctrlKey || event.metaKey || event.altKey) {
        return false;
      }
      if (event.shiftKey || selecting.ids.length > 1) {
        return false;
      }
      const [what, place] = (selecting.ids[0] ?? '').split('.');
      const at = Number(place);
      if (what === 'f' && doc.flows[at]) {
        return false;
      }
      if (what === 'n' && doc.nodes[at]) {
        const next = walked(doc, at, event.key);
        if (next >= 0) {
          pick(`n.${next}`);
        }
        return true;
      }
      if (!laid.bars[0]) {
        return false;
      }
      pick(`n.${laid.bars[0].at}`);
      return true;
    },
  });
  /* Draws a flow from a node to the pointer, and once it is let go makes it: on another node, a flow from the first to
     the second; on the node itself or beside every node, nothing. */
  const connect = (event: PointerEvent, at: number): void => {
    const surface = plane.current;
    const from = laid?.byNode.get(at);
    if (!surface || !from || locked || event.button) {
      return;
    }
    take(event);
    event.stopPropagation();
    event.preventDefault();
    /* the keys of the diagram are heard from here on */
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    let moved = false;
    const start = { x: from.x + GEOMETRY.width, y: from.y + from.height / 2 };
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!moved && still(dx, dy)) {
          return;
        }
        moved = true;
        const point = onPlane(surface, { x: now.clientX, y: now.clientY });
        drawBand(`M${start.x.toFixed(1)} ${start.y.toFixed(1)}L${point.x.toFixed(1)} ${point.y.toFixed(1)}`);
      },
      up: now => {
        drawBand(null);
        if (!moved) {
          pick(`n.${at}`);
          return;
        }
        const target = thingAt(surface, now.clientX, now.clientY, 'data-node');
        if (target === null || !doc) {
          return;
        }
        const other = Number(target);
        const why = doc.nodes[other] ? whyNotFlow(doc, doc.nodes[at].id, doc.nodes[other].id) : null;
        if (why) {
          refuse(why);
          return;
        }
        refuse(null);
        run(d => addFlow(d, at, other) || picked);
      },
      cancel: () => {
        drawBand(null);
      },
    });
  };
  /* A node pressed and dragged up or down takes another place in its column once it is let go: the nodes it passes
     make room for it. */
  const carry = (event: PointerEvent, at: number): void => {
    const surface = plane.current;
    const bar = laid?.byNode.get(at);
    if (!surface || !bar || !laid || locked || event.button || !doc) {
      return;
    }
    const column = laid.columns[bar.column].map(place => present(laid.byNode.get(place), 'laid.byNode.get(place)'));
    const startY = onPlane(surface, { x: event.clientX, y: event.clientY }).y;
    let going: Dragging | null = null;
    const move = (now: PointerEvent): void => {
      const y = onPlane(surface, { x: now.clientX, y: now.clientY }).y;
      if (!going && Math.abs(y - startY) < 4) {
        return;
      }
      const dy = y - startY;
      going = { at, dy, slot: slotOf(column, bar, bar.y + bar.height / 2 + dy) };
      drag(going);
    };
    const end = (): void => {
      removeEventListener('pointermove', move, true);
      removeEventListener('pointerup', up, true);
      removeEventListener('pointercancel', end, true);
      drag(null);
      held.ended();
    };
    const up = (): void => {
      const was = going;
      end();
      if (!was) {
        return;
      }
      /* the click that letting go gives is not one on the node */
      const swallow = (click: Event): void => {
        click.stopPropagation();
      };
      addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => {
        removeEventListener('click', swallow, true);
      }, 0);
      run(d => placeInColumn(d, at, bar.y + bar.height / 2 + was.dy) || picked);
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
    addEventListener('pointercancel', end, true);
  };
  /* a press on a node: with Relation it starts a flow, and otherwise selects it and carries it up or down */
  const pressNode = (at: number) => {
    const press = selecting.press(`n.${at}`);
    return (event: PointerEvent): void => {
      if (renaming === `n.${at}`) {
        return;
      }
      if (relating && !addsToSelection(event)) {
        connect(event, at);
      } else {
        press(event);
        if (!addsToSelection(event)) {
          carry(event, at);
        }
      }
    };
  };
  /* the box of what another marked, where it shows */
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    if (!doc || !laid) {
      return undefined;
    }
    const element = elementOfId(doc, id);
    if (element?.startsWith('n.')) {
      const bar = laid.byNode.get(Number(element.slice(2)));
      return bar && { x: bar.x, y: bar.y, width: GEOMETRY.width, height: bar.height };
    }
    const band = element ? laid.byFlow.get(Number(element.slice(2))) : undefined;
    return band
      ? {
          x: band.from.x + GEOMETRY.width,
          y: Math.min(band.y0, band.y1) - band.thickness / 2,
          width: band.to.x - band.from.x - GEOMETRY.width,
          height: Math.abs(band.y1 - band.y0) + band.thickness,
        }
      : undefined;
  };
  /* the context menu of the surface: of what was right-clicked, and otherwise of the diagram */
  const menu = (event: MouseEvent): void => {
    const on = (event.target as Element).closest('[data-el],[data-link]');
    const element = on?.getAttribute('data-el') ?? on?.getAttribute('data-link') ?? undefined;
    if (element && !selecting.on(element)) {
      pick(element);
    }
    host.shell.menu(element ? actions(element) : everything(), event.clientX, event.clientY);
  };
  /* the pointer of this page, told to the others while the diagram is shared */
  const pointed = (event: PointerEvent): void => {
    if (shared) {
      together?.report({ pointer: onPlane(event.currentTarget as Element, { x: event.clientX, y: event.clientY }) });
    }
  };
  const away = (): void => {
    if (shared) {
      together?.report({ pointer: null });
    }
  };
  /* a page that moves its surface itself follows no one */
  const unfollow = (event: PointerEvent): void => {
    if (shared?.following && !(event.target as Element).closest('.kx,.co-row')) {
      together?.follow(null);
    }
  };
  return {
    laid,
    shared,
    others: shared?.others ?? [],
    renaming,
    rename,
    typedIn,
    stopTyping,
    renamingNow,
    plane,
    band,
    dragging,
    refused,
    clearRefused: () => refused && refuse(null),
    relating,
    held,
    selecting,
    findingOf,
    keys,
    menu,
    everything,
    pressNode,
    boxOf,
    looked,
    pointed,
    away,
    unfollow,
    follow: (id: string | null) => together?.follow(id),
  };
}

/* the node an arrow key walks to from a node: up and down its column, left to the first node that flows into it and
   right to the first it flows to; -1 where there is none */
export function walked(doc: Read, at: number, key: string): number {
  const laid = laidOut(doc);
  const bar = laid.byNode.get(at);
  if (!bar) {
    return -1;
  }
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    const column = laid.columns[bar.column];
    return column[column.indexOf(at) + (key === 'ArrowUp' ? -1 : 1)] ?? -1;
  }
  const band = laid.bands.find(one => (key === 'ArrowLeft' ? one.to === bar : one.from === bar));
  return band ? (key === 'ArrowLeft' ? band.from.at : band.to.at) : -1;
}

/* how a node is drawn: its colour, what its label says and on which side of its bar */
export function lookOf(
  doc: Read,
  bar: Bar,
): {
  readonly paint: string;
  readonly name: string;
  readonly value: string;
  readonly note: string;
  readonly side: 'left' | 'right';
  readonly tooltip: `${string}: ${string}${string}`;
} {
  const node = doc.nodes[bar.at];
  const note = node.note ?? '';
  return {
    paint: paintOf(node.color),
    name: labelOf(node),
    value: formatted(nodeFormat(doc, node), bar.value),
    note,
    side: bar.column === 0 ? 'left' : 'right',
    tooltip: `${labelOf(node)}: ${formatted(nodeFormat(doc, node), bar.value)}${note ? ` (${note})` : ''}`,
  } as const;
}
/* what a band says where the pointer rests on it, and its colour */
export function bandLook(doc: Read, at: number): { paint: string; tooltip: string } {
  const flow = doc.flows[at];
  return {
    paint: flowPaint(doc, flow),
    tooltip: `${labelOf(doc.nodes[nodeOf(doc, flow.from)])} → ${labelOf(doc.nodes[nodeOf(doc, flow.to)])}: ${formatted(doc.format, flow.value ?? 0)}`,
  };
}
