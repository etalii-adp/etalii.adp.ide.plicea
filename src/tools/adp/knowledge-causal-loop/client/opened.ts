import { CausalLoops, placeAt, WAYS, CANVAS } from './view.tsx';
import type { CausalLoopDocument, Inspection } from '../document';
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
  variationsOf,
} from './operations';
import { cycleKey, cycleName, cyclesOf, idsOfCycle, loopState } from './loops';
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
} from '../../../../core/client/common/tool/kit';

type Link = CausalLoopDocument['links'][number];

/* The sheet of the diagram itself, which a click on its empty surface marks: the external pressure of its originating
   variables — those with outputs and without any inputs — as sliders over the values they start with, and its
   scenarios. Where a scenario is selected, what those sliders say overwrites the diagram's own values; where None is
   selected, the diagram's own values are what they are. */
function canvasOf(doc: DeepReadonly<CausalLoopDocument>, sheets: Sheets<CausalLoopDocument>): PropSheet {
  const { change, locked } = sheets;
  const selected = selectedScenario(doc);
  const scenarios = doc.scenarios ?? [];
  const pressures: PropRow[] = originating(doc).map(at => [
    doc.variables[at].name,
    slid(pressureOf(doc, at), 0, 1, 0.05, pressure => void change(doc => setPressure(doc, at, pressure)), locked),
  ]);
  return {
    icon: 'causalloop',
    title: sheets.item.name,
    subtitle: selected ? `Causal loop diagram · scenario ${selected.name}` : 'Causal loop diagram',
    groups: [
      [
        'External pressure',
        pressures.length ? pressures : [['Originating', 'None — every variable is moved by the diagram']],
      ],
      [
        'Scenarios',
        [
          [
            'Selected',
            choice(
              doc.scenario ?? '',
              [['', 'None'], ...scenarios.map((one): Choice => [one.id ?? '', one.name])],
              id => void change(doc => selectScenario(doc, id)),
              locked,
            ),
          ],
          ...(!locked
            ? ([
                ['', { action: 'Add scenario', icon: 'plus', run: () => void change(doc => addScenario(doc)) }],
              ] as PropRow[])
            : []),
        ],
      ],
      ...scenarios.map((one): PropGroup => {
        /* the variations the scenario makes, one row each: the variable and what the scenario overwrites of it */
        const variations: PropRow[] = variationsOf(doc, one);
        return [
          one.name,
          [
            ['Name', typed(one.name, name => void change(doc => renameScenario(doc, one.id ?? '', name)), locked)],
            ...(variations.length ? variations : ([['Variations', 'None yet']] as PropRow[])),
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
        ];
      }),
    ],
  };
}

export const view: Tool = toolBy(host =>
  host.documents.editor<CausalLoopDocument>({
    View: shown =>
      CausalLoops({
        ...shown,
        together: {
          offer: () => host.capability('collaborate').offer(shown.item),
          presence: () => host.capability('collaborate').presence(shown.item),
          watch: changed => host.capability('collaborate').watch(shown.item, changed),
          report: what => host.capability('collaborate').report(shown.item, what),
          follow: id => host.capability('collaborate').follow(shown.item, id),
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
    selection: { all: elementsOf, remove: removeElements },
    /* what is dropped goes where it was dropped; otherwise under everything there is */
    add: (doc, { entry, at }) => {
      const place = at ? placeAt(doc, at) : below(doc);
      return entry === 'variable' ? addVariable(doc, place) : addLoop(doc, entry === 'R' ? 'R' : 'B', place);
    },
    sheet: (doc, element, sheets) => {
      const [what, place] = element.split('.');
      const at = Number(place);
      const { change, locked } = sheets;
      /* the diagram itself, marked by a click on its empty surface */
      if (what === CANVAS) return canvasOf(doc, sheets);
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
        const state = loop ? loopState(doc, at) : undefined;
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
                      typed(loop.name, name => void change(doc => void (doc.loops[at].name = name || 'Loop')), locked),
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
                    ...(state?.finding ? [['Problem', state.finding.message] as [string, string]] : []),
                    ['In', sheets.item.name],
                  ],
                ],
                removes('loop', () => void change(doc => removeLoop(doc, at), ''), locked),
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
          host.documents.leads(variable.link, sheets, (doc, link) => void (doc.variables[at].link = link)),
          removes('variable', () => void change(doc => removeVariable(doc, at), ''), locked),
        ],
      };
    },
  }),
);
