/* What the Properties show of each part of a tension graph: a value, a party or a need, a wish, an influence and a kept
   attempt. */
import {
  type DeepReadonly,
  type PropField,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
  choice,
  removes,
  slid,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import type { TensionCertainty, TensionDocument } from '../document';
import { LEAST, MOST, MOST_ROOM, STRENGTHS } from '../disk/values';
import {
  addInfluence,
  addWish,
  attached,
  decide,
  partyNamed,
  removeElements,
  rename,
  setAttempt,
  setDecided,
  setInfluence,
  setWish,
  settingsOf,
  valueNamed,
} from '../format/operations';
import { type Mood, followersOf, judged, settled } from '../format/tension';
import { nth } from '../../../../../core/platform/present';

type Graph = DeepReadonly<TensionDocument>;
type Given = Sheets<TensionDocument>;

/* the colours the parties are told apart by, in the order they are in */
const COLOURS = ['orange', 'teal', 'purple', 'blue', 'green', 'yellow', 'red'] as const;
export const colourOfParty = (at: number): string => nth(COLOURS, Math.max(0, at) % COLOURS.length);

export const CERTAIN: Readonly<Record<TensionCertainty, string>> = {
  known: 'Known',
  likely: 'Likely',
  guess: 'A guess',
};
export const MOODS: Readonly<Record<Mood, string>> = {
  silent: 'No wish yet',
  satisfied: 'Satisfied',
  strained: 'Strained',
  'at odds': 'At odds',
};
/* how far a wish is from being met, in words */
export const missed = (by: number): string =>
  Math.abs(by) <= 0.5 ? 'Met' : `${Math.round(Math.abs(by))} too ${by > 0 ? 'high' : 'low'}`;

const ticked = (value: boolean, set: (on: boolean) => void, locked: boolean): PropField => ({
  field: value ? 'true' : '',
  tick: true,
  lock: locked,
  set: on => {
    set(!!on);
  },
});
const named = (element: string, name: string, { change, locked }: Given): PropRow => [
  'Name',
  typed(name, text => void change(d => void rename(d, element, text)), locked),
];

function valueSheet(doc: Graph, at: number, element: string, given: Given): PropSheet | null {
  const value = doc.values[at];
  if (!value) {
    return null;
  }
  const { change, locked, item } = given;
  const judge = judged(doc);
  const follows = followersOf(doc).has(value.id);
  const ends = (end: 'low' | 'high'): PropField =>
    typed(value[end], text => void change(d => void (nth(d.values, at)[end] = text.trim() || end)), locked);
  const others = doc.values.flatMap(one => (one.id === value.id ? [] : [[one.id, one.name] as const]));
  const affects = doc.influences.filter(one => one.from === value.id).map(one => one.to);
  const causes = doc.influences.filter(one => one.to === value.id).map(one => one.from);
  const placeIn = (d: TensionDocument, id: string): number => d.values.findIndex(one => one.id === id);
  return {
    icon: 'target',
    colour: 'blue',
    title: value.name,
    subtitle: follows ? 'Value, follows from others' : value.decided ? 'Value, decided' : 'Value',
    groups: [
      [
        'Value',
        [named(element, value.name, given), ['Low end', ends('low')], ['High end', ends('high')], ['In', item.name]],
      ],
      [
        'Setting',
        follows
          ? [
              ['Now', String(Math.round(judge.at.get(value.id) ?? value.at))],
              ['Follows from', causes.map(id => valueNamed(doc, id)).join(', ')],
            ]
          : [
              ['Set at', slid(value.at, LEAST, MOST, 1, to => void change(d => void decide(d, at, to)), locked)],
              ['Decided', ticked(!!value.decided, on => void change(d => void setDecided(d, at, on)), locked)],
            ],
      ],
      wishesOf(
        doc,
        wish => wish.value === value.id,
        wish => partyNamed(doc, wish.party),
      ),
      [
        'Influences',
        [
          [
            'Influences',
            {
              many: others.filter(([id]) => affects.includes(id)),
              options: others.filter(([id]) => !affects.includes(id)),
              add: id => void change(d => void addInfluence(d, at, placeIn(d, id))),
              remove: id =>
                void change(d => {
                  d.influences = d.influences.filter(one => !(one.from === value.id && one.to === id));
                }),
              lock: locked,
            },
          ],
        ],
      ],
      removal(doc, element, 'value', given),
    ],
  };
}
/* the wishes of one value or one party, each with how it is met */
function wishesOf(
  doc: Graph,
  own: (wish: Graph['wishes'][number]) => boolean,
  called: (wish: Graph['wishes'][number]) => string,
): PropGroup {
  const judge = judged(doc);
  const rows = doc.wishes.filter(own).map((wish): PropRow => {
    const by = judge.beyond.get(wish.id) ?? 0;
    return [called(wish), `Wants ${wish.wants}: ${missed(by)}`, Math.abs(by) > 0.5];
  });
  return ['Wishes', rows.length ? rows : [['None yet', 'Drag a party to a value']]];
}
/* what takes an element away, with what goes with it */
function removal(doc: Graph, element: string, what: string, { change, locked }: Given): PropSheet['groups'][number] {
  const going = attached(doc, element);
  return removes(
    going ? `${what} and its ${going === 1 ? 'line' : `${going} lines`}` : what,
    () => void change(d => void removeElements(d, [element]), ''),
    locked,
  );
}

function partySheet(doc: Graph, at: number, element: string, given: Given): PropSheet | null {
  const party = doc.parties[at];
  if (!party) {
    return null;
  }
  const { change, locked, item } = given;
  const mood = judged(doc).moods.get(party.id) ?? 'silent';
  const values = doc.values.map(value => [value.id, value.name] as const);
  const wished = doc.wishes.filter(wish => wish.party === party.id).map(wish => wish.value);
  return {
    icon: party.need ? 'flag' : 'user',
    colour: colourOfParty(at),
    title: party.name,
    subtitle: `${party.need ? 'Need of the situation' : 'Party'}, ${MOODS[mood].toLowerCase()}`,
    groups: [
      [
        'Party',
        [
          named(element, party.name, given),
          [
            'Need of the situation',
            ticked(
              !!party.need,
              on =>
                void change(d => {
                  const one = nth(d.parties, at);
                  if (on) {
                    one.need = true;
                  } else {
                    delete one.need;
                  }
                }),
              locked,
            ),
          ],
          ['In', item.name],
        ],
      ],
      wishesOf(
        doc,
        wish => wish.party === party.id,
        wish => valueNamed(doc, wish.value),
      ),
      [
        'Change',
        [
          [
            'Wishes of',
            {
              many: values.filter(([id]) => wished.includes(id)),
              options: values.filter(([id]) => !wished.includes(id)),
              add: id =>
                void change(
                  d =>
                    void addWish(
                      d,
                      at,
                      d.values.findIndex(one => one.id === id),
                    ),
                ),
              remove: id =>
                void change(d => {
                  d.wishes = d.wishes.filter(one => !(one.party === party.id && one.value === id));
                }),
              lock: locked,
            },
          ],
        ],
      ],
      removal(doc, element, party.need ? 'need' : 'party', given),
    ],
  };
}

function wishSheet(doc: Graph, at: number, element: string, given: Given): PropSheet | null {
  const wish = doc.wishes[at];
  if (!wish) {
    return null;
  }
  const { change, locked, item } = given;
  const value = doc.values.find(one => one.id === wish.value);
  const by = judged(doc).beyond.get(wish.id) ?? 0;
  const set = (what: 'wants' | 'room' | 'strength', least: number, most: number): PropRow[1] =>
    slid(wish[what], least, most, 1, to => void change(d => void setWish(d, at, { [what]: to })), locked);
  return {
    icon: 'target',
    colour: colourOfParty(doc.parties.findIndex(one => one.id === wish.party)),
    title: `${partyNamed(doc, wish.party)}: ${valueNamed(doc, wish.value)}`,
    subtitle: 'Wish',
    groups: [
      [
        'Wish',
        [
          ['Party', partyNamed(doc, wish.party)],
          ['Value', valueNamed(doc, wish.value)],
          ['Scale', value ? `${value.low} to ${value.high}` : ''],
          ['Now', missed(by), Math.abs(by) > 0.5],
          ['In', item.name],
        ],
      ],
      [
        'What it wants',
        [
          ['Wants', set('wants', LEAST, MOST)],
          ['Room to give', set('room', 0, MOST_ROOM)],
          ['Strength', set('strength', STRENGTHS.least, STRENGTHS.most)],
          [
            'Because',
            typed(wish.because ?? '', because => void change(d => void setWish(d, at, { because })), locked, true),
          ],
        ],
      ],
      removal(doc, element, 'wish', given),
    ],
  };
}

function influenceSheet(doc: Graph, at: number, element: string, given: Given): PropSheet | null {
  const one = doc.influences[at];
  if (!one) {
    return null;
  }
  const { change, locked, item } = given;
  return {
    icon: 'relation',
    colour: 'blue',
    title: `${valueNamed(doc, one.from)} → ${valueNamed(doc, one.to)}`,
    subtitle: 'Influence',
    groups: [
      [
        'Influence',
        [
          ['Of', valueNamed(doc, one.from)],
          ['On', valueNamed(doc, one.to)],
          ['In', item.name],
        ],
      ],
      [
        'Effect',
        [
          [
            'Effect',
            slid(one.effect, -MOST, MOST, 5, effect => void change(d => void setInfluence(d, at, { effect })), locked, {
              unit: '%',
            }),
          ],
          ['Means', one.effect < 0 ? 'More of the one is less of the other' : 'More of the one is more of the other'],
        ],
      ],
      [
        'Evidence',
        [
          [
            'Certainty',
            choice(
              one.certainty,
              Object.entries(CERTAIN),
              certainty => void change(d => void setInfluence(d, at, { certainty: certainty as TensionCertainty })),
              locked,
            ),
          ],
          [
            'Claimed by',
            typed(one.claimed ?? '', claimed => void change(d => void setInfluence(d, at, { claimed })), locked),
          ],
        ],
      ],
      removal(doc, element, 'influence', given),
    ],
  };
}

function attemptSheet(doc: Graph, at: number, element: string, given: Given): PropSheet | null {
  const attempt = doc.attempts[at];
  if (!attempt) {
    return null;
  }
  const { change, locked } = given;
  const left = judged(doc, settled(doc, settingsOf(attempt))).left;
  return {
    icon: 'clip',
    title: attempt.name,
    subtitle: 'Kept attempt',
    groups: [
      [
        'Attempt',
        [
          named(element, attempt.name, given),
          ['Leaves out', left.map(party => partyNamed(doc, party)).join(', ') || 'Nobody', left.length],
        ],
      ],
      ['Settings', attempt.settings.map((one): PropRow => [valueNamed(doc, one.value), String(one.at)])],
      !locked && [
        'Use',
        [['', { action: 'Set Again', icon: 'history', run: () => void change(d => void setAttempt(d, at)) }]],
      ],
      removal(doc, element, 'attempt', given),
    ],
  };
}

/* the sheet of an element, by the letter of what it is */
export const SHEETS = { v: valueSheet, p: partySheet, w: wishSheet, i: influenceSheet, a: attemptSheet } as const;
