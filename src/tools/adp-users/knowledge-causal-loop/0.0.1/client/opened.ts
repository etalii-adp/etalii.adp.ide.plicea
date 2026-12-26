import type { ToolHost, Item, HeldSelect, KeyScope, Collaborator } from '../../../../../core/client/common/tool/kit';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { RefObject } from 'preact';
import {
  type Shown,
  choice,
  removes,
  slid,
  typed,
  type Choice,
  type DeepReadonly,
  type PropField,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type PropStepper,
  type Sheets,
  toolBy,
  type Tool,
  type Point,
  type MenuEntry,
  type Presence,
  type Doing,
  relationWays,
  useLive,
  RELATION,
  useHeldSelect,
  selectingOf,
  showMiddle,
  middleOf,
  onPlane,
  KEYS,
  canvasKeys,
  relate,
  thingAt,
  addsToSelection,
} from '../../../../../core/client/common/tool/kit';
import type { VNode } from 'preact';
import type { CausalLoopDocument, CausalScenario, Inspection } from '../document';
import {
  addLoop,
  addScenario,
  addVariable,
  below,
  elementsOf,
  IMPACTS,
  impactOf,
  impactText,
  INSPECTS,
  INSPECT_LABELS,
  originating,
  pressureOf,
  removeElements,
  removeLoop,
  removeScenario,
  removeVariable,
  renameScenario,
  selectScenario,
  selectedScenario,
  setImpact,
  setInspection,
  setLoopCycle,
  setPressure,
  moveElement,
  idOfElement,
  elementOfId,
  setCause,
  flipCurve,
  unturnable,
  invertLink,
  invertSign,
  setEnd,
} from './operations';
import {
  changeInScenario,
  deltasOf,
  deltaText,
  revertDelta,
  setScenarioImpact,
  setScenarioLink,
  setScenarioPressure,
  shownOf,
  type ScenarioDelta,
} from './scenarios';
import { cycleKey, cycleName, cyclesOf, idsOfCycle, findingsOf, type Finding, loopState } from './loops';
import { laidOut, arrow, BOX } from './layout';
import { useState, useEffect, useRef, useLayoutEffect } from 'preact/hooks';
import { useLinkedKeys } from '../../../../ide/ide-links/0.0.1/client/public';

/* a value stepped through a list, with a button on each side of it */
const stepped = (
  value: string,
  among: readonly string[],
  set: (value: string) => void,
  locked: boolean,
  say?: string,
): PropStepper => ({ stepper: value, among, set, say, lock: locked });

type Link = CausalLoopDocument['links'][number];

/* how the document is changed */
type Change = Sheets<CausalLoopDocument>['change'];

/* a change of the diagram as the selected scenario has it, kept as that scenario's change; where None is selected, of
   the diagram itself */
const inScenario =
  (change: Change): Change =>
  (by, pick) =>
    change(doc => void changeInScenario(doc, by), pick);

/* the rows of a scenario's changes of the diagram, each changed where it can be and taken back to what None says by
   the button at its end */
function deltaRows(
  doc: DeepReadonly<CausalLoopDocument>,
  scenario: DeepReadonly<CausalScenario>,
  change: Change,
  locked: boolean,
): PropRow[] {
  const id = scenario.id ?? '';
  const deltas = deltasOf(doc, scenario);
  if (!deltas.length) {
    return [['Changes', 'None yet: this scenario is the diagram as it is']];
  }
  return deltas.map((delta): PropRow => {
    const back = locked
      ? undefined
      : () =>
          void change(doc => {
            revertDelta(doc, id, delta);
          });
    /* a change that is changed here says what of its variable or arrow it is; one that is only taken back says it as
       its value */
    const label = `${delta.of} · ${KIND_LABELS[delta.kind]}`;
    switch (delta.kind) {
      case 'pressure':
        return [
          label,
          slid(
            delta.value,
            0,
            1,
            0.05,
            value =>
              void change(doc => {
                setScenarioPressure(doc, id, delta.variable, value);
              }),
            locked,
          ),
          false,
          back,
        ];
      case 'impact':
        return [
          label,
          stepped(
            String(delta.value),
            IMPACTS.map(String),
            factor =>
              void change(doc => {
                setScenarioImpact(doc, id, delta.variable, Number(factor));
              }),
            locked,
            impactText(delta.value),
          ),
          false,
          back,
        ];
      case 'sign':
      case 'link-added':
        return [
          label,
          choice(
            delta.value,
            [
              ['+', 'Raises it (+)'],
              ['-', 'Lowers it (-)'],
            ],
            sign =>
              void change(doc => {
                setScenarioLink(doc, id, delta.from, delta.to, { sign: sign === '-' ? '-' : '+' });
              }),
            locked,
          ),
          false,
          back,
        ];
      case 'delay':
        return [
          label,
          {
            field: delta.value ? 'true' : '',
            tick: true,
            lock: locked,
            set: on =>
              void change(doc => {
                setScenarioLink(doc, id, delta.from, delta.to, { delay: !!on });
              }),
          },
          false,
          back,
        ];
      default:
        return [delta.of, deltaText(delta), false, back];
    }
  });
}

/* what each change of a scenario is said to be of its variable, arrow or loop */
const KIND_LABELS: Record<ScenarioDelta['kind'], string> = {
  pressure: 'pressure',
  impact: 'impact',
  sign: 'effect',
  delay: 'late',
  'link-added': 'added',
  'link-removed': 'taken away',
  'link-reversed': 'turned round',
  'variable-added': 'added',
  'variable-removed': 'taken away',
  'loop-added': 'added',
  'loop-removed': 'taken away',
};

/* the scenario that is selected, as a choice among the scenarios and None */
const selecting = (doc: DeepReadonly<CausalLoopDocument>, change: Change, locked: boolean): PropRow => [
  'Selected',
  choice(
    doc.scenario ?? '',
    [['', 'None'], ...(doc.scenarios ?? []).map((one): Choice => [one.id ?? '', one.name])],
    id =>
      void change(doc => {
        selectScenario(doc, id);
      }),
    locked,
  ),
];

/* The Scenario section every element's sheet ends with: the scenario that is selected, chosen here as well, and all it
   changes of the diagram (None). Where None is selected, a change is one of the diagram itself, and there is nothing
   to list. */
function scenarioGroup(doc: DeepReadonly<CausalLoopDocument>, change: Change, locked: boolean): PropGroup {
  const selected = selectedScenario(doc);
  return [
    'Scenario',
    [
      selecting(doc, change, locked),
      ...(selected
        ? deltaRows(doc, selected, change, locked)
        : ([['Changes', 'None is selected: what is changed is the diagram itself']] as PropRow[])),
    ],
  ];
}

/* The sheet of the diagram itself, which a click on its empty surface marks: its scenarios first, the one that is
   selected and one section for each with what it changes of the diagram, each change changed or taken back there;
   then the external pressure of its originating variables — those with outputs and without any inputs — as sliders
   over the values they start with, as the selected scenario has them. */
function canvasOf(
  raw: DeepReadonly<CausalLoopDocument>,
  shown: DeepReadonly<CausalLoopDocument>,
  sheets: Sheets<CausalLoopDocument>,
): PropSheet {
  const { change, locked } = sheets;
  const scenarioChange = inScenario(change);
  const selected = selectedScenario(raw);
  const scenarios = raw.scenarios ?? [];
  const pressures: PropRow[] = originating(shown).map(at => [
    shown.variables[at].name,
    slid(
      pressureOf(shown, at),
      0,
      1,
      0.05,
      pressure =>
        void scenarioChange(doc => {
          setPressure(doc, at, pressure);
        }),
      locked,
    ),
  ]);
  return {
    icon: 'causalloop',
    title: sheets.item.name,
    subtitle: selected ? `Causal loop diagram · scenario ${selected.name}` : 'Causal loop diagram',
    groups: [
      [
        'Scenarios',
        [
          selecting(raw, change, locked),
          ...(!locked
            ? ([
                [
                  '',
                  {
                    action: 'Add scenario',
                    icon: 'plus',
                    run: () =>
                      void change(doc => {
                        addScenario(doc);
                      }),
                  },
                ],
              ] as PropRow[])
            : []),
        ],
      ],
      ...scenarios.map((one): PropGroup => [
        one.name,
        [
          [
            'Name',
            typed(
              one.name,
              name =>
                void change(doc => {
                  renameScenario(doc, one.id ?? '', name);
                }),
              locked,
            ),
          ],
          ...deltaRows(raw, one, change, locked),
          ...(!locked
            ? ([
                [
                  '',
                  {
                    action: 'Remove scenario',
                    icon: 'x',
                    run: () =>
                      void change(doc => {
                        removeScenario(doc, one.id ?? '');
                      }),
                  },
                ],
              ] as PropRow[])
            : []),
        ],
      ]),
      [
        selected ? `External pressure · ${selected.name}` : 'External pressure',
        pressures.length ? pressures : [['Originating', 'None — every variable is moved by the diagram']],
      ],
    ],
  };
}

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({
  CausalLoops,
}: {
  CausalLoops: (props: Shown<CausalLoopDocument> & { together?: Together }) => VNode;
}): Tool =>
  toolBy(host =>
    host.shell.editor<CausalLoopDocument>({
      /* the diagram as the selected scenario has it, where a change is kept as one of the scenario */
      View: shown =>
        CausalLoops({
          ...shown,
          doc: shown.doc && shownOf(shown.doc),
          change: inScenario(shown.change),
          together: {
            offer: () => host.collaboration.offer(shown.item),
            presence: () => host.collaboration.presence(shown.item),
            watch: changed => host.collaboration.watch(shown.item, changed),
            report: what => {
              host.collaboration.report(shown.item, what);
            },
            follow: id => {
              host.collaboration.follow(shown.item, id);
            },
          },
        }),
      empty: () => ({ variables: [], links: [], loops: [] }),
      offers: [
        {
          title: 'Causal loops',
          entries: [
            { id: 'variable', label: 'Variable', icon: 'causalloop', colour: 'red' },
            { id: 'R', label: 'Reinforcing loop', colour: 'orange', square: true },
            { id: 'B', label: 'Balancing loop', colour: 'teal', square: true },
          ],
        },
      ],
      ways: WAYS,
      /* several can be selected: everything by Select All, and Delete takes what is selected away */
      selection: {
        all: doc => elementsOf(shownOf(doc)),
        remove: (doc, elements) => changeInScenario(doc, shown => removeElements(shown, elements)),
      },
      /* what is dropped goes where it was dropped; otherwise under everything there is */
      add: (doc, { entry, at }) =>
        changeInScenario(doc, shown => {
          const place = at ? placeAt(shown, at) : below(shown);
          return entry === 'variable' ? addVariable(shown, place) : addLoop(shown, entry === 'R' ? 'R' : 'B', place);
        }),
      sheet: (raw, element, rawSheets) => {
        /* the diagram as the selected scenario has it, which the sheet shows and changes; the Scenario section at the
         end of each changes the scenarios themselves */
        const doc = shownOf(raw);
        const sheets: Sheets<CausalLoopDocument> = { ...rawSheets, change: inScenario(rawSheets.change) };
        const [what, place] = element.split('.');
        const at = Number(place);
        const { change, locked } = sheets;
        const scenario = scenarioGroup(raw, rawSheets.change, locked);
        /* the diagram itself, marked by a click on its empty surface */
        if (what === CANVAS) {
          return canvasOf(raw, doc, rawSheets);
        }
        if (what === 'l') {
          const link = doc.links[at];
          const [from, to] = link ? [doc.variables[link.from], doc.variables[link.to]] : [];
          return link && from && to
            ? {
                icon: 'relation',
                title: `${from.name} → ${to.name}`,
                subtitle: 'Cause',
                groups: [
                  [
                    'Cause',
                    [
                      ['From', from.name],
                      ['To', to.name],
                      [
                        'Effect',
                        choice(
                          link.sign,
                          [
                            ['+', `Raises it: more ${from.name} makes more ${to.name}`],
                            ['-', `Lowers it: more ${from.name} makes less ${to.name}`],
                          ],
                          sign => void change(doc => void (doc.links[at].sign = sign === '-' ? '-' : '+')),
                          locked,
                        ),
                      ],
                      [
                        'Late',
                        {
                          field: link.delay ? 'true' : '',
                          tick: true,
                          lock: locked,
                          set: on => void change(doc => void (doc.links[at].delay = !!on || undefined)),
                        },
                      ],
                      [
                        'Curve flipped',
                        {
                          field: link.flipped ? 'true' : '',
                          tick: true,
                          lock: locked,
                          set: on => void change(doc => void (doc.links[at].flipped = !!on || undefined)),
                        },
                      ],
                      ['In', sheets.item.name],
                    ],
                  ],
                  removes('cause', () => void change(doc => removeElements(doc, [element]), ''), locked),
                  scenario,
                ],
              }
            : null;
        }
        if (what === 'o') {
          const loop = doc.loops[at];
          /* the cycles of the arrows, worked out anew each time the sheet is drawn, and the one the loop is */
          const cycles = cyclesOf(doc);
          const now = cycleKey(loop?.members ?? []);
          const found = cycles.findIndex(cycle => !!now && cycleKey(idsOfCycle(doc, cycle) ?? []) === now);
          return loop
            ? {
                icon: 'causalloop',
                title: loop.name,
                subtitle: loop.type === 'R' ? 'Reinforcing loop' : 'Balancing loop',
                groups: [
                  [
                    'Loop',
                    [
                      [
                        'Name',
                        typed(
                          loop.name,
                          name => void change(doc => void (doc.loops[at].name = name || 'Loop')),
                          locked,
                        ),
                      ],
                      [
                        'Type',
                        choice(
                          loop.type,
                          [
                            ['R', 'Reinforcing: it grows by itself'],
                            ['B', 'Balancing: it holds itself back'],
                          ],
                          type => void change(doc => void (doc.loops[at].type = type === 'R' ? 'R' : 'B')),
                          locked,
                        ),
                      ],
                      [
                        'Runs through',
                        choice(
                          found >= 0 ? String(found) : now ? 'kept' : '',
                          [
                            ['', cycles.length ? 'Choose a loop of the arrows' : 'The arrows make no loop yet'],
                            ...(found < 0 && now ? [['kept', 'A loop the arrows no longer make'] as Choice] : []),
                            ...cycles.map((cycle, i): Choice => [String(i), cycleName(doc, cycle)]),
                          ],
                          picked => {
                            if (picked === 'kept') {
                              return;
                            }
                            const cycle = picked === '' ? null : cycles[Number(picked)];
                            void change(doc => void setLoopCycle(doc, at, cycle ?? null));
                          },
                          locked,
                        ),
                      ],
                      ['In', sheets.item.name],
                    ],
                  ],
                  removes('loop', () => void change(doc => removeLoop(doc, at), ''), locked),
                  scenario,
                ],
              }
            : null;
        }
        const variable = doc.variables[at];
        if (!variable) {
          return null;
        }
        /* what this variable changes, in one direction: more of it makes more of those (+), or less (-) */
        const makes = (sign: Link['sign']): Choice[] =>
          doc.links
            .filter(link => link.from === at && link.sign === sign && doc.variables[link.to])
            .map(link => [String(link.to), doc.variables[link.to].name + (link.delay ? ', later' : '')]);
        const free = doc.variables
          .map((_, other) => other)
          .filter(other => other !== at && !doc.links.some(link => link.from === at && link.to === other))
          .map((other): Choice => [String(other), doc.variables[other].name]);
        const many = (sign: Link['sign']) => ({
          many: makes(sign),
          options: free,
          add: (other: string) => void change(doc => void doc.links.push({ from: at, to: Number(other), sign })),
          remove: (other: string) =>
            void change(doc => {
              doc.links = doc.links.filter(link => !(link.from === at && link.to === Number(other)));
            }),
          lock: locked,
        });
        const late = doc.links.filter(link => link.from === at);
        /* the factor the selected scenario multiplies the variable's outgoing influence with; where None is selected
         there is no scenario to configure one for, and the row is not there */
        /* the external pressure of an originating variable, as the selected scenario has it */
        const pressure: PropRow[] = originating(doc).includes(at)
          ? [
              [
                'External pressure',
                slid(
                  pressureOf(doc, at),
                  0,
                  1,
                  0.05,
                  value =>
                    void change(doc => {
                      setPressure(doc, at, value);
                    }),
                  locked,
                ),
              ],
            ]
          : [];
        const impact: PropRow[] = selectedScenario(doc)
          ? [
              [
                'Impact',
                stepped(
                  String(impactOf(doc, at)),
                  IMPACTS.map(String),
                  factor =>
                    void change(doc => {
                      setImpact(doc, at, Number(factor));
                    }),
                  locked,
                  impactText(impactOf(doc, at)),
                ),
              ],
            ]
          : [];
        return {
          icon: 'causalloop',
          title: variable.name,
          subtitle: 'Variable',
          groups: [
            [
              'Variable',
              [
                [
                  'Name',
                  typed(
                    variable.name,
                    name => void change(doc => void (doc.variables[at].name = name || 'Variable')),
                    locked,
                  ),
                ],
                [
                  'Inspection',
                  choice(
                    variable.inspect ?? 'neutral',
                    INSPECTS.map((one): Choice => [one, INSPECT_LABELS[one]]),
                    inspect =>
                      void change(doc => {
                        setInspection(doc, at, inspect as Inspection);
                      }),
                    locked,
                  ),
                ],
                ...pressure,
                ...impact,
                ['In', sheets.item.name],
              ],
            ],
            [
              'Causes',
              [
                /* short, so that the Properties show the whole of each: more of the variable makes more, or less, of these */
                ['Raises', many('+')],
                ['Lowers', many('-')],
                [
                  'It follows',
                  doc.links
                    .filter(link => link.to === at && doc.variables[link.from])
                    .map(link => `${doc.variables[link.from].name} (${link.sign === '+' ? 'more' : 'less'})`)
                    .join(', ') || 'Nothing',
                ],
                ...late.map((link): [string, PropField] => [
                  `Late: ${doc.variables[link.to]?.name ?? ''}`,
                  {
                    field: link.delay ? 'true' : '',
                    tick: true,
                    lock: locked,
                    set: on =>
                      void change(doc => {
                        const found = doc.links.find(other => other.from === at && other.to === link.to);
                        if (found) {
                          found.delay = !!on || undefined;
                        }
                      }),
                  },
                ]),
              ],
            ],
            host.properties.leads(variable.link, sheets, (doc, link) => void (doc.variables[at].link = link)),
            removes('variable', () => void change(doc => removeVariable(doc, at), ''), locked),
            scenario,
          ],
        };
      },
    }),
  );

/* where the document places what is at a point of the diagram as it shows */
export const placeAt = (doc: DeepReadonly<CausalLoopDocument>, at: Point): Point => {
  const { moved } = laidOut(doc);
  return { x: Math.round(at.x - moved.x), y: Math.round(at.y - moved.y) };
};

/* what a causal loop diagram asks of a collaboration, for the document it shows (spec 102, contracts/tool-contract.md) */
export interface Together {
  /* the entry "Collaborate" of its context menus, where the page offers one */
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}

/* the ways to work on a causal loop diagram: select and move, or draw the arrows of the causes between its variables */
export const WAYS = relationWays(
  'Click a variable, a loop or an arrow to select it, Shift-click to add to the selection, drag over the empty diagram to select with a frame, and drag what is selected to move it',
  'Drag from one variable to another to draw the arrow of a cause between them; drag an end of a selected arrow to another variable to change it',
);

/* What the diagram itself is selected as, when its empty surface is clicked: no variable or arrow is, and its sheet in
   the Properties holds what the diagram as a whole has — the external pressure of its originating variables and its
   scenarios. It is no element of the document: nothing moves it, and it is marked of no collaboration. */
export const CANVAS = 'canvas';

/* what CausalLoops is drawn with (useCausalLoops) */
export type DrawnCausalLoops =
  | {
      stop: 0;
      host: ToolHost;
      up: (() => void) | undefined;
      doc: DeepReadonly<CausalLoopDocument> | null;
      everything: (place: Point) => MenuEntry[];
    }
  | {
      stop: 1;
      host: ToolHost;
      item: Item;
      pick: (element: string) => void;
      named: (link: string | undefined) => Item | undefined;
      open: (item: Item, element?: string) => void;
      locked: boolean;
      up: (() => void) | undefined;
      together: Together | undefined;
      doc: DeepReadonly<CausalLoopDocument>;
      shared: Presence | null;
      renaming: string | null;
      rename: Dispatch<StateUpdater<string | null>>;
      renamingNow: RefObject<string | null>;
      plane: RefObject<HTMLDivElement | null>;
      band: string | null;
      relating: boolean;
      pulling: number | null;
      pull: Dispatch<StateUpdater<number | null>>;
      held: HeldSelect;
      selecting: {
        ids: readonly string[];
        on: (element: string) => boolean;
        press: (element: string) => (event: PointerEvent) => void;
        band: (elements: readonly string[], adds: boolean) => void;
        key: (event: KeyboardEvent) => boolean;
      };
      looked: () => void;
      everything: (place: Point) => MenuEntry[];
      boxes: Array<{ width: number; x: number; y: number; w: number; h: number }>;
      arrows: Array<{
        d: string;
        start: Point;
        end: Point;
        sign: [number, number];
        late: string;
        reach: [number, number];
        side: 1 | -1;
      } | null>;
      moved: { x: number; y: number };
      width: number;
      height: number;
      placeOf: (event: MouseEvent) => Point;
      findingOf: Map<string, Finding>;
      pulledArrows: number[];
      actions: (element: string) => MenuEntry[];
      typed: (element: string, text: string) => void;
      keys: KeyScope;
      relateFrom: (event: PointerEvent, anchor: number, towards: boolean, was?: number) => void;
      pressVariable: (at: number) => (event: PointerEvent) => void;
      lone: number;
      loneLink:
        | {
            readonly from: number;
            readonly to: number;
            readonly sign: '-' | '+';
            readonly delay?: boolean;
            readonly flipped?: boolean;
          }
        | undefined;
      loneDrawn: {
        d: string;
        start: Point;
        end: Point;
        sign: [number, number];
        late: string;
        reach: [number, number];
        side: 1 | -1;
      } | null;
      boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
      others: readonly Collaborator[];
    };

/* what CausalLoops shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useCausalLoops({
  host,
  item,
  doc: kept,
  picked,
  pick,
  named,
  open,
  locked,
  change,
  up,
  way,
  choose,
  together,
}: Shown<CausalLoopDocument> & { together?: Together }): DrawnCausalLoops {
  /* the document as it is drawn: while something is dragged, with it where the pointer has it */
  const [doc, live] = useLive<CausalLoopDocument>(kept);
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
  /* the variable or loop whose name is typed in place */
  const [renaming, rename] = useState<string | null>(null);
  /* the same as it is this moment: Enter and Escape end a rename before the page is drawn again, and the blur of the
     field that follows then names nothing, so that a name is not given twice, nor given at all after Escape */
  const renamingNow = useRef<string | null>(null);
  renamingNow.current = renaming;
  const plane = useRef<HTMLDivElement>(null);
  /* the element that is marked, by its id, and the document it was marked in */
  const marked = useRef<{ id?: string; doc?: object }>({});
  /* the arrow that is being drawn, from a variable to the pointer, as the svg draws it */
  const [band, drawBand] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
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
  /* Shift held chooses Select for as long as it is, where Relation is chosen */
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null,
    choose: to => choose?.(to),
  }));
  /* what is selected, and how it is selected and moved: a variable and a loop move, an arrow follows them, and the
     diagram itself (CANVAS) moves nothing */
  const selecting = selectingOf(
    { picked, pick, change, locked },
    element =>
      element === CANVAS || element.startsWith('l.')
        ? undefined
        : {
            by: (doc, dx, dy) => {
              moveElement(doc, element, dx, dy);
            },
          },
    { nudge: true, held, live },
  );
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.km-edit') : null;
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
  /* what is marked stays marked where another's change gave it another place, as a variable taken away before it */
  useLayoutEffect(() => {
    if (!shared || !doc) {
      return;
    }
    const kept = marked.current;
    marked.current = { id: markedNow, doc };
    if (!kept.id || kept.doc === doc || markedNow === kept.id) {
      return;
    }
    const element = elementOfId(doc, kept.id);
    if (element && element !== picked) {
      marked.current = { id: kept.id, doc };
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
  const no = locked ? 'The causal loop diagram cannot be changed.' : null;
  /* changes the document and marks what the change answers; typing starts in what it added */
  const run = (operation: (doc: CausalLoopDocument) => string, typing = false): void => {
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
  /* the variables and loops that are linked with items of other documents, whose names the link icon follows
     (ide-links) */
  const linked = useLinkedKeys(host, item);
  /* the entry Collaborate, where the page offers it */
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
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
  const everything = (place: Point): MenuEntry[] => [...adds(place), ...offered()];
  if (!doc || !(doc.variables.length + doc.loops.length)) {
    return { stop: 0 as const, host, up, doc, everything };
  }
  const { boxes, arrows, moved, width, height } = laidOut(doc, linked);
  /* where the document places a point of the page */
  const placeOf = (event: MouseEvent): Point => {
    const on = plane.current ? onPlane(plane.current, { x: event.clientX, y: event.clientY }) : { x: 0, y: 0 };
    return { x: Math.round(on.x - moved.x), y: Math.round(on.y - moved.y) };
  };
  /* what one variable does to each other one, as a submenu that sets it */
  const causes = (at: number): MenuEntry[] =>
    doc.variables.flatMap((other, to) => {
      if (to === at) {
        return [];
      }
      const sign = doc.links.find(link => link.from === at && link.to === to)?.sign ?? null;
      return [
        {
          label: other.name,
          submenu: [
            {
              label: 'Raises it (+)',
              checked: sign === '+',
              disabled: no,
              action: () => {
                run(d => {
                  setCause(d, at, to, '+');
                  return `v.${at}`;
                });
              },
            },
            {
              label: 'Lowers it (−)',
              checked: sign === '-',
              disabled: no,
              action: () => {
                run(d => {
                  setCause(d, at, to, '-');
                  return `v.${at}`;
                });
              },
            },
            {
              label: 'Nothing',
              checked: !sign,
              disabled: no,
              action: () => {
                run(d => {
                  setCause(d, at, to, null);
                  return `v.${at}`;
                });
              },
            },
          ],
        },
      ];
    });
  /* the cycles of the arrows, and those of them a loop can be said to be, as a submenu that says it */
  const cycles = cyclesOf(doc);
  const runsThrough = (at: number): MenuEntry[] => {
    const now = cycleKey(doc.loops[at]?.members ?? []);
    if (!cycles.length) {
      return [{ label: 'The arrows make no loop yet', disabled: true }];
    }
    return [
      ...cycles.map(cycle => ({
        label: cycleName(doc, cycle),
        checked: !!now && cycleKey(idsOfCycle(doc, cycle) ?? []) === now,
        disabled: no,
        action: () => {
          run(d => setLoopCycle(d, at, cycle));
        },
      })),
      '-',
      {
        label: 'None',
        checked: !now,
        disabled: no,
        action: () => {
          run(d => setLoopCycle(d, at, null));
        },
      },
    ];
  };
  /* what is wrong with the diagram, and what with each element of it */
  const findings = findingsOf(doc);
  const findingOf = new Map<string, Finding>();
  for (const finding of findings) {
    if (!findingOf.has(finding.element)) {
      findingOf.set(finding.element, finding);
    }
  }
  /* they are listed in the Problems tool window while the diagram shows, and picking one there selects what it is about */
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(finding => ({
        severity: finding.severity,
        message: finding.message,
        select: () => {
          pick(finding.element);
        },
      })),
    );
  });
  useEffect(
    () => () => {
      host.problems.report(item, []);
    },
    [item.id],
  );
  /* the dashed lines from the mark of the loop that is held down to the middle of each arrow it runs through */
  const pulled = pulling !== null && doc.loops[pulling] ? loopState(doc, pulling) : null;
  const pulledArrows = pulled ? [...(pulled.links ?? []), ...pulled.against] : [];
  /* what can be done to a variable, a loop or an arrow, for its context menu; to several that are selected, Delete */
  const actions = (element: string): MenuEntry[] => {
    const [what, place] = element.split('.');
    const at = Number(place);
    if (selecting.ids.length > 1 && selecting.on(element)) {
      const all = selecting.ids;
      return [
        {
          label: `Delete ${all.length} selected`,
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
    if (what === 'l') {
      const link = doc.links[at];
      if (!link) {
        return [];
      }
      return [
        {
          label: 'Raises it (+)',
          checked: link.sign === '+',
          disabled: no,
          action: () => {
            run(d => {
              d.links[at].sign = '+';
              return element;
            });
          },
        },
        {
          label: 'Lowers it (−)',
          checked: link.sign === '-',
          disabled: no,
          action: () => {
            run(d => {
              d.links[at].sign = '-';
              return element;
            });
          },
        },
        {
          label: 'Comes late',
          checked: !!link.delay,
          disabled: no,
          action: () => {
            run(d => {
              d.links[at].delay = !d.links[at].delay || undefined;
              return element;
            });
          },
        },
        {
          label: 'Flip curve',
          icon: 'line-curve',
          checked: !!link.flipped,
          disabled: no,
          action: () => {
            run(d => flipCurve(d, at));
          },
        },
        {
          label: 'Invert direction',
          icon: 'relation',
          disabled: no ?? unturnable(doc, at),
          action: () => {
            run(d => invertLink(d, at));
          },
        },
        {
          label: 'Invert polarity',
          disabled: no,
          action: () => {
            run(d => invertSign(d, at));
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
    if (what === 'o') {
      const loop = doc.loops[at];
      if (!loop) {
        return [];
      }
      return [
        {
          label: 'Rename',
          shortcut: KEYS.rename,
          disabled: no,
          action: () => {
            rename(element);
          },
        },
        {
          label: 'Type',
          submenu: (['R', 'B'] as const).map(type => ({
            label: type === 'R' ? 'Reinforcing' : 'Balancing',
            checked: loop.type === type,
            disabled: no,
            action: () => {
              run(d => {
                d.loops[at].type = type;
                return element;
              });
            },
          })),
        },
        { label: 'Runs through', submenu: runsThrough(at) },
        /* linked with an item of another document (ide-links): by its id, or by its place where it has none yet */
        host.links.entry(item, loop.id ?? `@o.${at}`, no),
        '-',
        {
          label: 'Delete',
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => removeLoop(d, at));
          },
        },
        ...offered(),
      ];
    }
    if (!doc.variables[at]) {
      return [];
    }
    return [
      {
        label: 'Rename',
        shortcut: KEYS.rename,
        disabled: no,
        action: () => {
          rename(element);
        },
      },
      doc.variables.length > 1 && { label: 'Causes', submenu: causes(at) },
      host.links.entry(item, doc.variables[at].id ?? `@v.${at}`, no),
      '-',
      {
        label: 'Delete',
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => {
          run(d => removeVariable(d, at));
        },
      },
      ...offered(),
    ];
  };
  /* the name typed in place is the element's name */
  const typed = (element: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    const [what, place] = element.split('.');
    const at = Number(place);
    const list = what === 'o' ? doc.loops : doc.variables;
    const was = list[at]?.name;
    const name = text.trim() || (what === 'o' ? 'Loop' : 'Variable');
    if (locked || was === undefined || name === was) {
      return;
    }
    void change(d => void ((what === 'o' ? d.loops : d.variables)[at].name = name));
  };
  /* the keys of the diagram, as every canvas has them (keys.ts) */
  const keys = canvasKeys({ selecting, actions, renaming, ways: WAYS, locked, choose });
  /* where a point of the page is on the diagram, as the arrows are drawn */
  const drawnAt = (x: number, y: number): Point => {
    const on = plane.current ? onPlane(plane.current, { x, y }) : { x: 0, y: 0 };
    return { x: on.x - moved.x, y: on.y - moved.y };
  };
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
        drawBand((towards ? arrow(pointer, boxes[anchor], [], false) : arrow(boxes[anchor], pointer, [], false)).d);
      },
      click: () => {
        if (was === undefined) {
          pick(`v.${anchor}`);
        }
      },
      done: target => {
        const other = Number(target);
        const [from, to] = towards ? [other, anchor] : [anchor, other];
        let at = -1;
        void change(
          d => void (at = setEnd(d, was, from, to)),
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
  const lone = selecting.ids.length === 1 && selecting.ids[0].startsWith('l.') ? Number(selecting.ids[0].slice(2)) : -1;
  const loneLink = lone >= 0 && !locked ? doc.links[lone] : undefined;
  const loneDrawn = loneLink ? arrows[lone] : null;
  /* the box of what another marked, where it shows */
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    const variable = doc.variables.findIndex(one => one.id === id);
    if (variable >= 0) {
      const box = boxes[variable];
      return { x: moved.x + box.x - box.w, y: moved.y + box.y - box.h, width: box.width, height: BOX.height };
    }
    const loop = doc.loops.find(one => one.id === id);
    return loop && { x: moved.x + loop.x - 30, y: moved.y + loop.y - 16, width: 60, height: 44 };
  };
  const others = shared?.others ?? [];
  return {
    stop: 1 as const,
    host,
    item,
    pick,
    named,
    open,
    locked,
    up,
    together,
    doc,
    shared,
    renaming,
    rename,
    renamingNow,
    plane,
    band,
    relating,
    pulling,
    pull,
    held,
    selecting,
    looked,
    everything,
    boxes,
    arrows,
    moved,
    width,
    height,
    placeOf,
    findingOf,
    pulledArrows,
    actions,
    typed,
    keys,
    relateFrom,
    pressVariable,
    lone,
    loneLink,
    loneDrawn,
    boxOf,
    others,
  };
}
