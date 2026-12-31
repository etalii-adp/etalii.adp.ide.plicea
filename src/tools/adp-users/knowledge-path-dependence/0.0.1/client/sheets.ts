/* What the Properties show of each part of a path dependency graph: a step, a way with its door, and what holds the
   path. Everything a part says is changed here, and what the values come to is said beside it. */
import {
  type DeepReadonly,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
  type ToolHost,
  choice,
  removes,
  slid,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import type { PathDocument, PathHappened } from '../document';
import { LEAST, MOST } from '../disk/values';
import {
  attached,
  addWay,
  nameOf,
  placeOf,
  removeElements,
  rename,
  setGravity,
  setText,
  setWay,
  stepNamed,
  turnRound,
  wayNamed,
  whole,
} from '../format/operations';
import { differs, worked } from '../format/route';
import { DOORS, VERDICTS } from '../format/words';
import { namesIn } from '../../../../../core/platform/fields';

type Graph = DeepReadonly<PathDocument>;
/* what a sheet is made with: how the graph is changed, and the page, which picks an icon */
export type Given = Sheets<PathDocument> & { readonly host: Pick<ToolHost, 'symbols'> };

/** Picks the icon of an element, at a point of the page. */
export function pickIcon(
  { host, change }: Pick<Given, 'host' | 'change'>,
  { element, name, icon }: { element: string; name: string; icon: string | undefined },
  at: { x: number; y: number },
): void {
  host.symbols.pickIcon(
    {
      name,
      current: icon ?? '',
      none: 'No icon',
      choose: chosen => void change((d, named) => void setText(d, named.one(element), 'icon', chosen)),
    },
    at,
  );
}

interface Named {
  element: string;
  name: string;
  shown: string;
  icon?: string | undefined;
  note?: string | undefined;
}
/* the rows every part has: its name first, and its icon and its note last */
const nameRow = ({ element, name }: Named, { change, locked }: Given): PropRow => [
  'Name',
  typed(name, text => void change(d => void rename(d, element, text)), locked),
];
function looks({ element, shown, icon, note }: Named, given: Given): PropGroup {
  const { change, locked } = given;
  return [
    'Icon and note',
    [
      [
        'Icon',
        locked
          ? (icon ?? 'None')
          : {
              action: icon ? 'Change icon' : 'Add icon',
              icon: icon ?? 'plus',
              run: button => {
                const { left, bottom } = button.getBoundingClientRect();
                pickIcon(given, { element, name: shown, icon }, { x: left - 120, y: bottom + 3 });
              },
            },
      ],
      ['Note', typed(note ?? '', text => void change(d => void setText(d, element, 'note', text)), locked, true)],
    ],
  ];
}
function removal(doc: Graph, element: string, what: string, { change, locked }: Given): PropSheet['groups'][number] {
  const going = attached(doc, element);
  return removes(
    going ? `${what} with its ${going === 1 ? 'line' : `${going} lines`}` : what,
    () => void change(d => void removeElements(d, [element]), ''),
    locked,
  );
}
/* the steps one leads to, or that lead to it, as a list that is added to and taken from */
function leads(doc: Graph, at: number, { change, locked }: Given, on: boolean): PropRow {
  const own = doc.steps[at]?.id ?? '';
  const led = new Set(doc.ways.filter(way => (on ? way.from : way.to) === own).map(way => (on ? way.to : way.from)));
  const others = doc.steps.filter(step => step.id !== own).map(step => [step.id, step.name] as const);
  return [
    on ? 'Leads to' : 'Comes from',
    {
      many: others.filter(([id]) => led.has(id)),
      options: others.filter(([id]) => !led.has(id)),
      add: id =>
        void change(d => {
          const other = d.steps.findIndex(step => step.id === id);
          void (on ? addWay(d, at, other) : addWay(d, other, at));
        }),
      remove: id =>
        void change(d => {
          const [from, to] = on ? [own, id] : [id, own];
          d.ways = d.ways.filter(way => way.from !== from || way.to !== to);
        }),
      lock: locked,
    },
  ];
}

function stepSheet(doc: Graph, at: number, element: string, given: Given): PropSheet | null {
  const step = doc.steps[at];
  if (!step) {
    return null;
  }
  const { change, locked, item } = given;
  const result = worked(doc);
  const one: Named = { element, name: step.name, shown: step.name, icon: step.icon, note: step.note };
  const holds = doc.gravity.filter(hold => hold.step === step.id);
  const main = result.mainSteps.has(step.id);
  return {
    icon: step.icon ?? 'path-dependence',
    colour: main ? 'accent' : 'muted',
    title: step.name,
    subtitle: main ? 'Step of the main path' : 'Step',
    groups: [
      [
        'Step',
        [
          nameRow(one, given),
          ['When', typed(step.when ?? '', text => void change(d => void setText(d, element, 'when', text)), locked)],
          ['In', item.name],
        ],
      ],
      ['Paths', [leads(doc, at, given, false), leads(doc, at, given, true)]],
      [
        'Gravity',
        [
          ['Gravity here', String(whole(result.gravity.get(step.id) ?? 0))],
          ['From here on', holds.map(hold => `${hold.name} (${hold.strength})`).join(', ') || 'Nothing'],
        ],
      ],
      looks(one, given),
      removal(doc, element, 'step', given),
    ],
  };
}

function waySheet(doc: Graph, at: number, element: string, given: Given): PropSheet | null {
  const way = doc.ways[at];
  if (!way) {
    return null;
  }
  const { change, locked, item } = given;
  const set = (to: Parameters<typeof setWay>[2]): void => void change(d => void setWay(d, at, to));
  const steps = doc.steps.map(step => [step.id, step.name] as const);
  const door = DOORS[way.happened];
  const now = worked(doc).ways.get(way.id);
  const other = differs(way, now?.verdict);
  const one: Named = {
    element,
    name: nameOf(doc, element) ?? '',
    shown: wayNamed(doc, way),
    icon: way.icon,
    note: way.note,
  };
  const pullFor = (pull: number): string => (pull > MOST ? 'No pull is enough' : `From a pull of ${pull}`);
  return {
    icon: door.icon,
    colour: now?.verdict === 'main' ? 'accent' : 'muted',
    title: one.shown,
    subtitle: 'Path',
    groups: [
      [
        'Path',
        [
          nameRow(one, given),
          [
            'From',
            choice(
              way.from,
              steps.filter(([id]) => id !== way.to),
              from => {
                set({ from });
              },
              locked,
            ),
          ],
          [
            'To',
            choice(
              way.to,
              steps.filter(([id]) => id !== way.from),
              to => {
                set({ to });
              },
              locked,
            ),
          ],
          [
            'What happened',
            choice(
              way.happened,
              namesIn(DOORS).map(name => [name, DOORS[name].label] as const),
              happened => {
                set({ happened: happened as PathHappened });
              },
              locked,
            ),
          ],
          ['In', item.name],
        ],
      ],
      [
        'Values',
        [
          [
            'Pull',
            slid(
              way.pull,
              LEAST,
              MOST,
              1,
              pull => {
                set({ pull });
              },
              locked,
            ),
          ],
          [
            'Distance',
            slid(
              way.distance,
              LEAST,
              MOST,
              1,
              distance => {
                set({ distance });
              },
              locked,
            ),
          ],
        ],
      ],
      now
        ? [
            'What the values say',
            [
              ['Now', VERDICTS[now.verdict], other],
              ['Gravity against it', String(whole(now.against))],
              ['Opens', pullFor(now.opensAt)],
              ['Main path', now.verdict === 'main' ? 'Goes here' : pullFor(now.mainAt)],
            ],
          ]
        : null,
      looks(one, given),
      !locked && [
        'Direction',
        [['', { action: 'Turn round', icon: 'relation', run: () => void change(d => void turnRound(d, at)) }]],
      ],
      removal(doc, element, 'path', given),
    ],
  };
}

function gravitySheet(doc: Graph, at: number, element: string, given: Given): PropSheet | null {
  const hold = doc.gravity[at];
  if (!hold) {
    return null;
  }
  const { change, locked, item } = given;
  const one: Named = { element, name: hold.name, shown: hold.name, icon: hold.icon, note: hold.note };
  return {
    icon: 'gravity',
    colour: 'orange',
    title: hold.name,
    subtitle: `Gravity from ${stepNamed(doc, hold.step)} on`,
    groups: [
      [
        'Gravity',
        [
          nameRow(one, given),
          [
            'From',
            choice(
              hold.step,
              doc.steps.map(step => [step.id, step.name] as const),
              step => void change(d => void setGravity(d, at, { step })),
              locked,
            ),
          ],
          [
            'Strength',
            slid(
              hold.strength,
              LEAST,
              MOST,
              1,
              strength => void change(d => void setGravity(d, at, { strength })),
              locked,
            ),
          ],
          ['In', item.name],
        ],
      ],
      looks(one, given),
      removal(doc, element, 'gravity', given),
    ],
  };
}

const SHEETS = { s: stepSheet, w: waySheet, g: gravitySheet } as const;
/** The sheet of an element of a graph; none for what is none. */
export function sheetOf(doc: Graph, element: string, given: Given): PropSheet | null {
  const place = placeOf(element);
  return place ? SHEETS[place.what](doc, place.at, element, given) : null;
}
