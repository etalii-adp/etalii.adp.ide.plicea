/* What the Properties show of each part of a socio-technical configuration: a topic, a ring, a segment, an element,
   and what two topics share. Everything a part says is changed here. */
import {
  type DeepReadonly,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
  type ToolHost,
  choice,
  removes,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import type { ConfigDocument, ConfigState } from '../document';
import { COLORS, STATES } from '../disk/values';
import {
  addSegment,
  attached,
  markAlike,
  moveRing,
  moveSegment,
  moveTopic,
  removeElements,
  rename,
  setElement,
  setText,
  setTopic,
  share,
} from '../format/operations';
import { bridgeOf, elementsIn, placeOf, placesOf, segmentsOf, sharedBy } from '../format/parts';
import { STATE_SAID, counted, elementNamed, placeNamed } from '../format/words';

type Config = DeepReadonly<ConfigDocument>;
/* what a sheet is made with: how the configuration is changed, and the page, which picks an icon */
export type Given = Sheets<ConfigDocument> & { readonly host: Pick<ToolHost, 'symbols'> };

/** Picks the icon of a topic or an element, at a point of the page. */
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

const nameRow = (element: string, name: string, { change, locked }: Given): PropRow => [
  'Name',
  typed(name, text => void change(d => void rename(d, element, text)), locked),
];
/* a place in a list, counted from 1, as one of a list to choose from */
const placeRow = (label: string, at: number, count: number, set: (to: number) => void, locked: boolean): PropRow => [
  label,
  choice(
    String(at),
    Array.from({ length: count }, (_, place) => [String(place), `${place + 1} of ${count}`] as const),
    to => {
      set(Number(to));
    },
    locked,
  ),
];
function looks(
  {
    element,
    name,
    icon,
    note,
  }: { element: string; name: string; icon?: string | undefined; note?: string | undefined },
  given: Given,
): PropGroup {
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
                pickIcon(given, { element, name, icon }, { x: left - 120, y: bottom + 3 });
              },
            },
      ],
      ['Note', typed(note ?? '', text => void change(d => void setText(d, element, 'note', text)), locked, true)],
    ],
  ];
}
function removal(doc: Config, element: string, what: string, { change, locked }: Given): PropSheet['groups'][number] {
  const going = attached(structuredClone(doc) as ConfigDocument, element);
  return removes(
    going ? `${what} with ${counted(going, 'element')}` : what,
    () => void change(d => void removeElements(d, [element]), ''),
    locked,
  );
}
/* the names of some elements, each a row of its own */
const listed = (doc: Config, places: readonly number[], says: (at: number) => string): PropRow[] =>
  places.map(at => [doc.elements[at]?.name ?? '', says(at)] as PropRow);

function topicSheet(doc: Config, at: number, element: string, given: Given): PropSheet | null {
  const topic = doc.topics[at];
  if (!topic) {
    return null;
  }
  const { change, locked, item } = given;
  const own = elementsIn(doc, topic.id);
  const others = doc.topics.filter(one => one.id !== topic.id);
  return {
    icon: topic.icon ?? 'socio-technical',
    color: topic.color,
    title: topic.name,
    subtitle: 'Topic',
    groups: [
      [
        'Topic',
        [
          nameRow(element, topic.name, given),
          [
            'Color',
            {
              swatch: topic.color,
              swatches: COLORS.map(color => [color, color, `var(--${color})`] as const),
              set: color => void change(d => void setTopic(d, at, { color })),
              lock: locked,
            },
          ],
          placeRow('Wheel', at, doc.topics.length, to => void change(d => moveTopic(d, at, to)), locked),
          ['In', item.name],
        ],
      ],
      [
        'Rests on',
        [
          ['Elements', String(own.length)],
          ['Only this topic', String(own.filter(one => one.topics.length === 1).length)],
          ['Needed, not in place', String(own.filter(one => one.state === 'needed').length)],
          ['Under strain', String(own.filter(one => one.state === 'strained').length)],
        ],
      ],
      others.length > 0 && [
        'Shares',
        others.map(other => [other.name, counted(sharedBy(doc, topic.id, other.id).length, 'element')] as PropRow),
      ],
      looks({ element, name: topic.name, icon: topic.icon, note: topic.note }, given),
      removal(doc, element, 'topic', given),
    ],
  };
}

function ringSheet(doc: Config, at: number, element: string, given: Given): PropSheet | null {
  const ring = doc.rings[at];
  if (!ring) {
    return null;
  }
  const { change, locked, item } = given;
  const cut = segmentsOf(doc, ring.id);
  return {
    icon: 'layers',
    color: 'purple',
    title: ring.name,
    subtitle: at ? 'Ring' : 'Ring in the middle',
    groups: [
      [
        'Ring',
        [
          nameRow(element, ring.name, given),
          placeRow('From the middle', at, doc.rings.length, to => void change(d => moveRing(d, at, to)), locked),
          ['In', item.name],
        ],
      ],
      [
        'Segments',
        [
          ...cut.map(
            one => [one.name, counted(doc.elements.filter(el => el.in === one.id).length, 'element')] as PropRow,
          ),
          ...(cut.length
            ? []
            : [['Not cut', counted(doc.elements.filter(el => el.in === ring.id).length, 'element')] as PropRow]),
          ...(locked
            ? []
            : [
                [
                  '',
                  { action: 'Add segment', icon: 'plus', run: () => void change(d => addSegment(d, at)) },
                ] as PropRow,
              ]),
        ],
      ],
      removal(doc, element, 'ring', given),
    ],
  };
}

function segmentSheet(doc: Config, at: number, element: string, given: Given): PropSheet | null {
  const segment = doc.segments[at];
  if (!segment) {
    return null;
  }
  const { change, locked, item } = given;
  const beside = segmentsOf(doc, segment.ring);
  const inside = doc.elements.flatMap((one, place) => (one.in === segment.id ? [place] : []));
  return {
    icon: 'pie',
    color: 'orange',
    title: segment.name,
    subtitle: `Segment of ${doc.rings.find(ring => ring.id === segment.ring)?.name ?? 'no ring'}`,
    groups: [
      [
        'Segment',
        [
          nameRow(element, segment.name, given),
          [
            'Ring',
            choice(
              segment.ring,
              doc.rings.map(ring => [ring.id, ring.name] as const),
              ring => void change(d => moveSegment(d, at, { ring })),
              locked,
            ),
          ],
          placeRow(
            'Place',
            beside.findIndex(one => one.id === segment.id),
            beside.length,
            place => void change(d => moveSegment(d, at, { place })),
            locked,
          ),
          ['In', item.name],
        ],
      ],
      inside.length > 0 && [
        'Elements',
        listed(doc, inside, place => counted(doc.elements[place]?.topics.length ?? 0, 'topic')),
      ],
      removal(doc, element, 'segment', given),
    ],
  };
}

function elementSheet(doc: Config, at: number, element: string, given: Given): PropSheet | null {
  const one = doc.elements[at];
  if (!one) {
    return null;
  }
  const { change, locked, item } = given;
  const topics = doc.topics.map(topic => [topic.id, topic.name] as const);
  const alike = doc.alike.filter(pair => pair.a === one.id || pair.b === one.id);
  const like = new Set(alike.flatMap(pair => [pair.a, pair.b]));
  const others = doc.elements.filter(other => other.id !== one.id).map(other => [other.id, other.name] as const);
  const placeIn = (id: string): number => doc.elements.findIndex(other => other.id === id);
  return {
    icon: one.icon ?? STATE_SAID[one.state].icon,
    color: one.state === 'strained' ? 'orange' : one.state === 'needed' ? 'purple' : 'green',
    title: one.name,
    subtitle: one.topics.length > 1 ? `Element shared by ${one.topics.length} topics` : 'Element',
    groups: [
      [
        'Element',
        [
          nameRow(element, one.name, given),
          [
            'In',
            choice(
              one.in,
              placesOf(doc).map(place => [place.id, placeNamed(doc, place.id)] as const),
              to => void change(d => setElement(d, at, { in: to })),
              locked,
            ),
          ],
          [
            'State',
            choice(
              one.state,
              STATES.map(state => [state, STATE_SAID[state].label] as const),
              state => void change(d => setElement(d, at, { state: state as ConfigState })),
              locked,
            ),
          ],
        ],
      ],
      [
        'Topics',
        [
          [
            'Rests in',
            {
              many: topics.filter(([id]) => one.topics.includes(id)),
              options: topics.filter(([id]) => !one.topics.includes(id)),
              add: id => void change(d => share(d, at, id)),
              remove: id => void change(d => share(d, at, id, false)),
              lock: locked,
            },
          ],
          ['Of', item.name],
        ],
      ],
      [
        'Looks alike',
        [
          [
            'Looks like',
            {
              many: others.filter(([id]) => like.has(id)),
              options: others.filter(([id]) => !like.has(id)),
              add: id => void change(d => void markAlike(d, at, placeIn(id))),
              remove: id =>
                void change(d => {
                  d.alike = d.alike.filter(
                    pair => ![pair.a, pair.b].includes(one.id) || ![pair.a, pair.b].includes(id),
                  );
                }),
              lock: locked,
            },
          ],
          ...alike.map((pair): PropRow => {
            const other = pair.a === one.id ? pair.b : pair.a;
            return [
              `Why like ${elementNamed(doc, other)}`,
              typed(
                pair.why ?? '',
                text => void change(d => void markAlike(d, at, placeIn(other), text)),
                locked,
                true,
              ),
            ];
          }),
        ],
      ],
      looks({ element, name: one.name, icon: one.icon, note: one.note }, given),
      removal(doc, element, 'element', given),
    ],
  };
}

/* what two topics share: counted from the elements, so it is changed by changing those */
function bridgeSheet(doc: Config, [a, b]: readonly [number, number]): PropSheet | null {
  const [one, other] = [doc.topics[a], doc.topics[b]];
  if (!one || !other) {
    return null;
  }
  const shared = sharedBy(doc, one.id, other.id);
  return {
    icon: 'link',
    color: 'accent',
    title: `${one.name} and ${other.name}`,
    subtitle: `Share ${counted(shared.length, 'element')}`,
    groups: [
      [
        'Wheels',
        [
          ['Topic', one.name],
          ['Topic', other.name],
        ],
      ],
      shared.length > 0 && [
        'Shared elements',
        listed(doc, shared, at => {
          const element = doc.elements[at];
          return element ? `${placeNamed(doc, element.in)}, ${STATE_SAID[element.state].label.toLowerCase()}` : '';
        }),
      ],
      [
        'How it changes',
        [
          [
            '',
            'It is counted from the elements: let a topic share an element, or no longer, in the Topics of that element.',
          ],
        ],
      ],
    ],
  };
}

const SHEETS = { t: topicSheet, r: ringSheet, s: segmentSheet, e: elementSheet } as const;
/** The sheet of a part of a configuration; none for what is none. */
export function sheetOf(doc: Config, element: string, given: Given): PropSheet | null {
  const bridge = bridgeOf(element);
  if (bridge) {
    return bridgeSheet(doc, bridge);
  }
  const place = placeOf(element);
  return place && place.what !== 'a' ? SHEETS[place.what](doc, place.at, element, given) : null;
}
