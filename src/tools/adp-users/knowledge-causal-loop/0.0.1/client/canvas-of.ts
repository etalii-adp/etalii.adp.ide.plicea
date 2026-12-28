/* What the canvas of a causal loop diagram draws, in a scenario or without one. */
import {
  type Choice,
  type DeepReadonly,
  type Doing,
  type MenuEntry,
  type Point,
  type Presence,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type PropStepper,
  type Sheets,
  choice,
  slid,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import type { CausalLoopDocument, CausalScenario } from '../document';
import { type ScenarioDelta, changeInScenario, deltaText, deltasOf, revertDelta } from './scenarios/scenario-deltas';
import { setScenarioImpact, setScenarioLink, setScenarioPressure } from './scenarios/scenario-edits';
import {
  IMPACTS,
  addScenario,
  impactText,
  originating,
  pressureOf,
  removeScenario,
  renameScenario,
  selectScenario,
  selectedScenario,
  setPressure,
} from './operations';
import { laidOut } from './layout';
import { nth } from '../../../../../core/platform/present';

/* a value stepped through a list, with a button on each side of it */
export const stepped = (
  value: string,
  among: readonly string[],
  set: (value: string) => void,
  locked: boolean,
  say?: string,
): PropStepper => ({ stepper: value, among, set, say, lock: locked });

export type Link = CausalLoopDocument['links'][number];

/* how the document is changed */
type Change = Sheets<CausalLoopDocument>['change'];

/* a change of the diagram as the selected scenario has it, kept as that scenario's change; where None is selected, of
   the diagram itself */
export const inScenario =
  (change: Change): Change =>
  (by, pick, name) =>
    change(
      (doc, named) => {
        changeInScenario(doc, shown => {
          by(shown, named);
        });
      },
      pick,
      name,
    );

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
export function scenarioGroup(doc: DeepReadonly<CausalLoopDocument>, change: Change, locked: boolean): PropGroup {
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
export function canvasOf(
  raw: DeepReadonly<CausalLoopDocument>,
  shown: DeepReadonly<CausalLoopDocument>,
  sheets: Sheets<CausalLoopDocument>,
): PropSheet {
  const { change, locked } = sheets;
  const scenarioChange = inScenario(change);
  const selected = selectedScenario(raw);
  const scenarios = raw.scenarios ?? [];
  const pressures: PropRow[] = originating(shown).map(at => [
    nth(shown.variables, at).name,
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
