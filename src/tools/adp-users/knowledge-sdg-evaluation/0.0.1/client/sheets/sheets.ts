/* What the Properties show of each part of an evaluation: a passage, a verdict, a target, a goal, a section of the
   document and a tension between two targets; and of several passages at once. */
import {
  type PropRow,
  type PropSheet,
  choice,
  removes,
  slid,
  typed,
} from '../../../../../../core/client/portal/tool/kit';
import type { Direction, Substance } from '../../document';
import { DIRECTIONS, MOST_SCORE, SUBSTANCES } from '../../disk/values';
import { targetSaid } from '../../format/goals';
import { changeTension, changeVerdict, removeElements, renamePassage } from '../../format/operations';
import { DIRECTION_NAMES, SUBSTANCE_NAMES, scoreSaid, verdictsOf, weighed } from '../../format/weighing';
import { sectionsNow } from '../looks';
import { SIGNS } from '../ways';

import { type Evaluation, type Given, type Group, goes, proposals, signedBy, summed, verdictRow } from './sheet-rows';
import { goalSheet, sectionSheet, targetSheet } from './sheets-ring';

function passageSheet(doc: Evaluation, id: string, element: string, given: Given): PropSheet | null {
  const passage = doc.passages.find(one => one.id === id);
  if (!passage) {
    return null;
  }
  const { change, locked, item } = given;
  const verdicts = weighed(doc).byPassage.get(id) ?? [];
  const sections = sectionsNow(item);
  const home = sections?.homes.get(id);
  const lost = !!sections && home?.id === 'lost';
  return {
    icon: 'quote',
    colour: 'teal',
    title: passage.name,
    subtitle: lost ? 'Passage, its words are gone from the document' : 'Passage',
    groups: [
      [
        'Passage',
        [
          [
            'Name',
            typed(
              passage.name,
              text =>
                void change(d => {
                  renamePassage(d, element, text);
                }),
              locked,
            ),
          ],
          ['Words', passage.quote],
          ...(passage.page ? [['Page', String(passage.page)] as PropRow] : []),
          ...(home && !lost && home.id !== 'root' ? [goes(given, 'Section', home.name, `s:${home.id}`, 'doc')] : []),
          ...(lost ? [['Document', 'These words are no longer in it', true] as PropRow] : []),
        ],
      ],
      [
        'Verdicts',
        verdicts.length
          ? verdicts.map(one => verdictRow(given, one, one.target))
          : [['None yet', 'Choose a way in the Toolbox, then a target']],
      ],
      proposals(doc, [element], given),
      removes(
        verdicts.length
          ? `passage and its ${verdicts.length === 1 ? 'verdict' : `${verdicts.length} verdicts`}`
          : 'passage',
        () =>
          void change(d => {
            removeElements(d, [element]);
          }, ''),
        locked,
      ),
    ],
  };
}

function verdictSheet(doc: Evaluation, id: string, element: string, given: Given): PropSheet | null {
  const verdict = doc.verdicts.find(one => one.id === id);
  if (!verdict) {
    return null;
  }
  const { change, locked } = given;
  const passage = doc.passages.find(one => one.id === verdict.passage);
  const others = doc.verdicts.filter(
    one => one.id !== id && one.passage === verdict.passage && one.target === verdict.target,
  );
  const set = (to: Parameters<typeof changeVerdict>[2]): void =>
    void change(d => {
      changeVerdict(d, id, to);
    });
  return {
    ...SIGNS[verdict.direction],
    title: `${passage?.name ?? 'A passage'}, ${verdict.target}`,
    subtitle: verdict.proposed ? 'Verdict, proposed' : 'Verdict',
    groups: [
      [
        'Verdict',
        [
          goes(given, 'Passage', passage?.name ?? verdict.passage, `p:${verdict.passage}`, 'quote'),
          goes(given, 'Target', targetSaid(verdict.target), `t:${verdict.target}`, 'target'),
          [
            'It',
            choice(
              verdict.direction,
              DIRECTIONS.map(one => [one, DIRECTION_NAMES[one]] as const),
              to => {
                set({ direction: to as Direction });
              },
              locked,
            ),
          ],
          ...(verdict.direction === 'named'
            ? []
            : [
                [
                  'How far',
                  choice(
                    verdict.substance ?? 'partly',
                    SUBSTANCES.map(one => [one, SUBSTANCE_NAMES[one]] as const),
                    to => {
                      set({ substance: to as Substance });
                    },
                    locked,
                  ),
                ] as PropRow,
              ]),
          [
            'Reason',
            typed(
              verdict.reason ?? '',
              text => {
                set({ reason: text });
              },
              locked,
              true,
            ),
          ],
          [
            'Left out',
            typed(
              verdict.missing ?? '',
              text => {
                set({ missing: text });
              },
              locked,
              true,
            ),
          ],
          ...signedBy(verdict),
        ],
      ],
      others.length > 0 && ['Seen Differently', others.map(one => verdictRow(given, one, one.by ?? 'Somebody'))],
      proposals(doc, [element], given),
      removes(
        'verdict',
        () =>
          void change(d => {
            removeElements(d, [element]);
          }, ''),
        locked,
      ),
    ],
  };
}

function tensionSheet(doc: Evaluation, id: string, element: string, given: Given): PropSheet | null {
  const tension = doc.tensions.find(one => one.id === id);
  if (!tension) {
    return null;
  }
  const { change, locked } = given;
  const set = (to: Parameters<typeof changeTension>[2]): void =>
    void change(d => {
      changeTension(d, id, to);
    });
  return {
    icon: 'relation',
    colour: tension.score < 0 ? 'red' : tension.score > 0 ? 'green' : 'muted',
    title: `${tension.a} and ${tension.b}`,
    subtitle: tension.proposed ? `${scoreSaid(tension.score)}, proposed` : scoreSaid(tension.score),
    groups: [
      [
        'Tension or Help',
        [
          goes(given, 'One', targetSaid(tension.a), `t:${tension.a}`, 'target'),
          goes(given, 'Other', targetSaid(tension.b), `t:${tension.b}`, 'target'),
          [
            'Score',
            slid(
              tension.score,
              -MOST_SCORE,
              MOST_SCORE,
              1,
              score => {
                set({ score });
              },
              locked,
            ),
          ],
          ['Says', scoreSaid(tension.score)],
          [
            'Reason',
            typed(
              tension.reason ?? '',
              text => {
                set({ reason: text });
              },
              locked,
              true,
            ),
          ],
          [
            'Source',
            typed(
              tension.source ?? '',
              text => {
                set({ source: text });
              },
              locked,
            ),
          ],
          ...signedBy(tension),
        ],
      ],
      proposals(doc, [element], given),
      removes(
        'tension',
        () =>
          void change(d => {
            removeElements(d, [element]);
          }, ''),
        locked,
      ),
    ],
  };
}

export const SHEETS = {
  p: passageSheet,
  v: verdictSheet,
  t: targetSheet,
  g: goalSheet,
  s: sectionSheet,
  x: tensionSheet,
} as const;

/** What several selected at once have in common: their verdicts, and what the agent proposed among them. */
export function severalSheet(doc: Evaluation, elements: readonly string[], given: Given): readonly Group[] {
  const passages = elements.flatMap(one => (one.startsWith('p:') ? [{ id: one.slice(2) }] : []));
  return [
    passages.length > 0 && ['Verdicts of the Passages', summed(verdictsOf(passages, weighed(doc)))],
    proposals(doc, elements, given),
  ];
}
