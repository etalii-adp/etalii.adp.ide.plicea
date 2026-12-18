import type { Shown } from '../../../../core/client/common/tool/kit';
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
import { cycleKey, cycleName, cyclesOf, idsOfCycle } from './loops';
import {
  choice,
  removes,
  slid,
  stepped,
  typed,
  type Choice,
  type DeepReadonly,
  type PropField,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
  toolBy,
  type Tool,
  type Point,
  type MenuEntry,
  type Presence,
  type Doing,
  relationWays,
} from '../../../../core/client/common/tool/kit';
import { laidOut } from './layout';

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
  if (!deltas.length) return [['Changes', 'None yet: this scenario is the diagram as it is']];
  return deltas.map((delta): PropRow => {
    const back = locked ? undefined : () => void change(doc => revertDelta(doc, id, delta));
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
            value => void change(doc => setScenarioPressure(doc, id, delta.variable, value)),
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
            factor => void change(doc => setScenarioImpact(doc, id, delta.variable, Number(factor))),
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
              void change(doc => setScenarioLink(doc, id, delta.from, delta.to, { sign: sign === '-' ? '-' : '+' })),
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
            set: on => void change(doc => setScenarioLink(doc, id, delta.from, delta.to, { delay: !!on })),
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
    id => void change(doc => selectScenario(doc, id)),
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
      pressure => void scenarioChange(doc => setPressure(doc, at, pressure)),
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
                ['', { action: 'Add scenario', icon: 'plus', run: () => void change(doc => addScenario(doc)) }],
              ] as PropRow[])
            : []),
        ],
      ],
      ...scenarios.map((one): PropGroup => [
        one.name,
        [
          ['Name', typed(one.name, name => void change(doc => renameScenario(doc, one.id ?? '', name)), locked)],
          ...deltaRows(raw, one, change, locked),
          ...(!locked
            ? ([
                [
                  '',
                  {
                    action: 'Remove scenario',
                    icon: 'x',
                    run: () => void change(doc => removeScenario(doc, one.id ?? '')),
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
            report: what => host.collaboration.report(shown.item, what),
            follow: id => host.collaboration.follow(shown.item, id),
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
        if (what === CANVAS) return canvasOf(raw, doc, rawSheets);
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
                            if (picked === 'kept') return;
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
        if (!variable) return null;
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
                slid(pressureOf(doc, at), 0, 1, 0.05, value => void change(doc => setPressure(doc, at, value)), locked),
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
                  factor => void change(doc => setImpact(doc, at, Number(factor))),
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
                    inspect => void change(doc => setInspection(doc, at, inspect as Inspection)),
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
                        if (found) found.delay = !!on || undefined;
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
  offer(): MenuEntry | null;
  presence(): Presence | null;
  watch(changed: () => void): () => void;
  report(what: Doing): void;
  follow(id: string | null): void;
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
