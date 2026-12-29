/* What the Properties show of a value and of a comparison. */
import {
  type DeepReadonly,
  type PropRow,
  type PropSheet,
  type Sheets,
  choice,
  removes,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import type { CompassDocument } from '../document';
import { TEXTS, type CompassText } from '../disk/values';
import {
  attached,
  comparisonOf,
  nameOf,
  type placeOf,
  removeElements,
  rename,
  setBecause,
  setText,
} from '../format/operations';
import { contradictionSaid, contradictionsOf, standingsOf } from '../format/standing';
import { CALLED, percent } from '../format/result';
import { ANSWERS, type Answer, SAID, answer, answered } from './asking/answers';

type Compass = DeepReadonly<CompassDocument>;
type Given = Sheets<CompassDocument>;

const NOT_YET = 'open';
/* what the comparison of two values says, as seen from the first, as a list to choose from */
function answerField(doc: Compass, one: string, other: string, { change, locked }: Given, element: string): PropRow[1] {
  const had = doc.comparisons[comparisonOf(doc, one, other)];
  const now = had && answered(had, one);
  /* an answer the scale no longer offers still shows as what it is */
  const offered = [...ANSWERS[doc.scale]];
  const all: Answer[] = [...offered, ...(now && !offered.includes(now) ? [now] : [])];
  return choice(
    now ?? NOT_YET,
    [...(now ? [] : [[NOT_YET, 'Not answered yet'] as const]), ...all.map(each => [each, SAID[each]] as const)],
    chosen => {
      const found = all.find(each => each === chosen);
      if (found && found !== now) {
        void change(d => void answer(d, one, other, found), element);
      }
    },
    locked,
  );
}

function valueSheet(doc: Compass, at: number, element: string, given: Given): PropSheet | null {
  const value = doc.values[at];
  if (!value) {
    return null;
  }
  const { change, locked, item } = given;
  const standing = standingsOf(doc).find(one => one.id === value.id);
  const [rank, share] = [standing?.rank ?? null, standing?.share ?? null];
  const others = doc.values.filter(one => one.id !== value.id);
  const text = (what: CompassText): PropRow => [
    CALLED[what],
    typed(value[what] ?? '', to => void change(d => void setText(d, at, what, to)), locked, true),
  ];
  const going = attached(doc, element);
  return {
    icon: 'compass',
    colour: 'purple',
    title: value.name,
    subtitle: rank === null ? 'Value, not weighed yet' : `Value, number ${rank}`,
    groups: [
      [
        'Value',
        [
          ['Name', typed(value.name, name => void change(d => void rename(d, element, name)), locked)],
          text('description'),
          ['In', item.name],
        ],
      ],
      [
        'Standing',
        rank === null || share === null
          ? [['Rank', 'Not weighed yet']]
          : [
              ['Rank', String(rank)],
              ['Got', `${percent(share)} of its points`],
              ['Compared with', `${standing?.weighed ?? 0} of ${others.length}`],
            ],
      ],
      ['As a virtue', TEXTS.filter(one => one !== 'description').map(text)],
      [
        'Against',
        others.length
          ? others.map((other): PropRow => [other.name, answerField(doc, value.id, other.id, given, element)])
          : [['None yet', 'Add another value to compare it with']],
      ],
      removes(
        going ? `value and its ${going === 1 ? 'comparison' : `${going} comparisons`}` : 'value',
        () => void change(d => void removeElements(d, [element]), ''),
        locked,
      ),
    ],
  };
}

function comparisonSheet(doc: Compass, at: number, element: string, given: Given): PropSheet | null {
  const one = doc.comparisons[at];
  if (!one) {
    return null;
  }
  const { change, locked, item } = given;
  const [first, second] = [nameOf(doc, one.to), nameOf(doc, one.from)];
  const against = contradictionsOf(doc).filter(each => each.comparisons.some(part => part.id === one.id));
  return {
    icon: 'relation',
    colour: 'purple',
    title: `${first} and ${second}`,
    subtitle: 'Comparison',
    groups: [
      [
        'Comparison',
        [
          [first, answerField(doc, one.to, one.from, given, element)],
          ['Against', second],
          ['Because', typed(one.because ?? '', to => void change(d => void setBecause(d, at, to)), locked, true)],
          ['In', item.name],
        ],
      ],
      !!against.length && ['Contradiction', against.map((each): PropRow => ['', contradictionSaid(doc, each), true])],
      removes('comparison', () => void change(d => void removeElements(d, [element]), ''), locked),
    ],
  };
}

/* the sheet of an element, by the letter of what it is */
export const SHEETS = { v: valueSheet, c: comparisonSheet } as const satisfies Record<
  NonNullable<ReturnType<typeof placeOf>>['what'],
  unknown
>;
