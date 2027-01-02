/* What the Properties show of a topic, a persona and an opinion: what it is called, how it is drawn, and what it is
   joined with. What is described of it is in the panel beside the diagram (panel/). */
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
import type { PersonaColor, PersonasDocument } from '../document';
import { COLOR, COLORS, ICONS } from '../disk/values';
import {
  join,
  nameOf,
  opinionAt,
  opinionNamed,
  placeOf,
  removeElements,
  rename,
  setColor,
  setEnds,
  setIcon,
} from '../format/operations';

type Read = DeepReadonly<PersonasDocument>;
/* what a sheet is made with: how the diagram is changed, and the page, which picks an icon */
export type Given = Sheets<PersonasDocument> & { readonly host: Pick<ToolHost, 'symbols'> };

/** What a color is called; muted is gray to a person. */
export const colorNamed = (color: PersonaColor): string =>
  color === 'muted' ? 'Gray' : `${color.charAt(0).toUpperCase()}${color.slice(1)}`;

/** Picks the icon of a topic, at a point of the page. */
export function pickIcon(
  { host, change }: Pick<Given, 'host' | 'change'>,
  { element, name, icon }: { element: string; name: string; icon: string | undefined },
  at: { x: number; y: number },
): void {
  host.symbols.pickIcon(
    {
      name,
      current: icon ?? '',
      none: 'The icon of every topic',
      choose: chosen => void change((d, named) => void setIcon(d, named.one(element), chosen)),
    },
    at,
  );
}

const nameRow = (doc: Read, element: string, { change, locked }: Given, label = 'Name'): PropRow => [
  label,
  typed(nameOf(doc, element) ?? '', text => void change(d => void rename(d, element, text)), locked),
];
const colorRow = (element: string, color: PersonaColor, { change, locked }: Given): PropRow => [
  'Color',
  {
    swatch: color,
    swatches: COLORS.map(one => [one, colorNamed(one), `var(--${one})`] as const),
    set: chosen =>
      void change(
        d =>
          void setColor(
            d,
            element,
            COLORS.find(one => one === chosen),
          ),
      ),
    lock: locked,
  },
];
const removal = (element: string, what: string, { change, locked }: Given): PropSheet['groups'][number] =>
  removes(what, () => void change(d => void removeElements(d, [element]), ''), locked);
/* the topics a persona has an opinion on, or the personas with one on a topic, as a list that is added to and taken
   from */
function opinionsGroup(doc: Read, element: string, id: string, { change, locked }: Given): PropGroup {
  const ofPersona = element.startsWith('p.');
  const others = (ofPersona ? doc.topics : doc.personas).map(one => [one.id, one.name] as const);
  const opinionWith = (d: Read, other: string): number =>
    ofPersona ? opinionAt(d, id, other) : opinionAt(d, other, id);
  return [
    'Opinions',
    [
      [
        ofPersona ? 'On' : 'Of',
        {
          many: others.filter(([other]) => opinionWith(doc, other) >= 0),
          options: others.filter(([other]) => opinionWith(doc, other) < 0),
          add: other =>
            void change(d => {
              const at = (ofPersona ? d.topics : d.personas).findIndex(one => one.id === other);
              join(d, element, `${ofPersona ? 't' : 'p'}.${at}`);
            }),
          remove: other =>
            void change(d => {
              removeElements(d, [`o.${opinionWith(d, other)}`]);
            }),
          lock: locked,
        },
      ],
    ],
  ];
}

function topicSheet(doc: Read, at: number, element: string, given: Given): PropSheet | null {
  const topic = doc.topics[at];
  if (!topic) {
    return null;
  }
  const icon = topic.icon ?? ICONS.topic;
  const color = topic.color ?? COLOR.topic;
  return {
    icon,
    color,
    title: topic.name,
    subtitle: 'Topic',
    groups: [
      [
        'Topic',
        [
          nameRow(doc, element, given),
          colorRow(element, color, given),
          [
            'Icon',
            given.locked
              ? icon
              : {
                  action: 'Change icon',
                  icon,
                  run: button => {
                    const { left, bottom } = button.getBoundingClientRect();
                    pickIcon(given, { element, name: topic.name, icon: topic.icon }, { x: left - 120, y: bottom + 3 });
                  },
                },
          ],
          ['In', given.item.name],
        ],
      ],
      opinionsGroup(doc, element, topic.id, given),
      removal(element, 'topic', given),
    ],
  };
}
function personaSheet(doc: Read, at: number, element: string, given: Given): PropSheet | null {
  const persona = doc.personas[at];
  if (!persona) {
    return null;
  }
  const color = persona.color ?? COLOR.persona;
  return {
    icon: ICONS.persona,
    color,
    title: persona.name,
    subtitle: 'Persona',
    groups: [
      ['Persona', [nameRow(doc, element, given), colorRow(element, color, given), ['In', given.item.name]]],
      opinionsGroup(doc, element, persona.id, given),
      removal(element, 'persona', given),
    ],
  };
}
function opinionSheet(doc: Read, at: number, element: string, given: Given): PropSheet | null {
  const opinion = doc.opinions[at];
  if (!opinion) {
    return null;
  }
  const { change, locked, item } = given;
  const color = opinion.color ?? COLOR.opinion;
  const title = opinionNamed(doc, opinion);
  return {
    icon: ICONS.opinion,
    color,
    title,
    subtitle: 'Opinion',
    groups: [
      [
        'Opinion',
        [
          nameRow(doc, element, given, 'Opinion'),
          [
            'Of',
            choice(
              opinion.persona,
              doc.personas
                .filter(one => one.id === opinion.persona || opinionAt(doc, one.id, opinion.topic) < 0)
                .map(one => [one.id, one.name] as const),
              persona => void change(d => void setEnds(d, at, { persona })),
              locked,
            ),
          ],
          [
            'On',
            choice(
              opinion.topic,
              doc.topics
                .filter(one => one.id === opinion.topic || opinionAt(doc, opinion.persona, one.id) < 0)
                .map(one => [one.id, one.name] as const),
              topic => void change(d => void setEnds(d, at, { topic })),
              locked,
            ),
          ],
          colorRow(element, color, given),
          ['In', item.name],
        ],
      ],
      removal(element, 'opinion', given),
    ],
  };
}

const SHEETS = { t: topicSheet, p: personaSheet, o: opinionSheet } as const;
/** The sheet of an element of a diagram; none for what is none. */
export function sheetOf(doc: Read, element: string, given: Given): PropSheet | null {
  const place = placeOf(element);
  return place ? SHEETS[place.what](doc, place.at, element, given) : null;
}
