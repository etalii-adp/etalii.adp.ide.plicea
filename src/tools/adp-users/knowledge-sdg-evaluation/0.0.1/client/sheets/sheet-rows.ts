/* The rows the sheets of an evaluation share: one that goes to another part of it, who said something, and what
   accepts or refuses what the agent proposed. */
import type { DeepReadonly, PropRow, PropSheet, Sheets } from '../../../../../../core/client/portal/tool/kit';
import type { SdgDocument } from '../../document';
import { DIRECTIONS } from '../../disk/values';
import { accept, proposedAmong, removeElements } from '../../format/operations';
import { DIRECTION_NAMES, type Verdict, sumOf } from '../../format/weighing';
import { SIGNS, whoOf } from '../ways';

export type Evaluation = DeepReadonly<SdgDocument>;
export type Given = Sheets<SdgDocument>;
export type Group = PropSheet['groups'][number];

/** A row that goes to another part of the evaluation. */
export const goes = ({ host, item }: Given, label: string, says: string, element: string, icon: string): PropRow => [
  label,
  {
    action: says,
    icon,
    run: () => {
      host.shell.openNow(item, element);
    },
  },
];
export const signedBy = (one: {
  by?: string | undefined;
  proposed?: boolean | undefined;
  accepted?: string | undefined;
}): PropRow[] => [
  ['By', one.by ?? 'Nobody named'],
  ...(one.proposed ? [['State', 'Proposed, not accepted yet', true] as PropRow] : []),
  ...(one.accepted ? [['Accepted by', one.accepted] as PropRow] : []),
];
/* what accepts or refuses what the agent proposed among elements */
export function proposals(doc: Evaluation, elements: readonly string[], given: Given): Group {
  const { change, locked } = given;
  const found = proposedAmong(doc, elements);
  return (
    !locked &&
    found.length > 0 && [
      'Proposed by the Agent',
      [
        [
          '',
          {
            action: `Accept ${found.length} Proposed`,
            icon: 'check',
            run: () =>
              void change(d => {
                accept(d, proposedAmong(d, elements), whoOf(given));
              }),
          },
        ],
        [
          '',
          {
            action: `Refuse ${found.length} Proposed`,
            icon: 'x',
            run: () =>
              void change(d => {
                removeElements(d, proposedAmong(d, elements));
              }),
          },
        ],
      ],
    ]
  );
}
export const verdictRow = (given: Given, verdict: Verdict, called: string): PropRow =>
  goes(
    given,
    called,
    `${DIRECTION_NAMES[verdict.direction]}${verdict.proposed ? ', proposed' : ''}`,
    `v:${verdict.id}`,
    SIGNS[verdict.direction].icon,
  );
export const summed = (verdicts: readonly Verdict[]): PropRow[] => {
  const sum = sumOf(verdicts);
  return [
    ...DIRECTIONS.map((one): PropRow => [DIRECTION_NAMES[one], String(sum.of[one])]),
    ...(sum.proposed ? [['Proposed', String(sum.proposed), true] as PropRow] : []),
  ];
};
