/* What the Properties show of a target, a goal and a section of the document. */
import type { PropSheet } from '../../../../../../core/client/portal/tool/kit';
import { goalOf, targetOf } from '../../format/goals';
import { openAgain, setNoConnection } from '../../format/operations';
import { STATE_NAMES, scoreSaid, statesOf, verdictsOf, weighed } from '../../format/weighing';
import { sectionNow } from '../looks';
import { whoOf } from '../ways';

import { type Evaluation, type Given, goes, proposals, signedBy, summed, verdictRow } from './sheet-rows';

/** What the Properties show of a target. */
export function targetSheet(doc: Evaluation, number: string, element: string, given: Given): PropSheet | null {
  const target = targetOf(number);
  if (!target) {
    return null;
  }
  const { change, locked } = given;
  const at = weighed(doc);
  const verdicts = at.byTarget.get(target.number) ?? [];
  const [state = 'open'] = statesOf(target.number, at);
  const none = at.none.get(target.number);
  const tensions = doc.tensions.filter(one => one.a === target.number || one.b === target.number);
  const passageNamed = (id: string): string => doc.passages.find(one => one.id === id)?.name ?? id;
  return {
    icon: 'target',
    colour: state === 'for' ? 'green' : state === 'against' ? 'red' : 'muted',
    title: `${target.number} ${target.name}`,
    subtitle: `Target of goal ${target.goal}, ${STATE_NAMES[state].toLowerCase()}`,
    groups: [
      [
        'Target',
        [
          ['As the UN says it', target.full],
          goes(given, 'Goal', `${target.goal} ${goalOf(target.goal)?.name ?? ''}`, `g:${target.goal}`, 'goals'),
          ...(none ? signedBy(none) : []),
        ],
      ],
      [
        'Passages',
        verdicts.length
          ? verdicts.map(one => verdictRow(given, one, passageNamed(one.passage)))
          : [['None', none ? 'The document has no connection with it' : 'Nobody weighed it yet']],
      ],
      tensions.length > 0 && [
        'With Other Targets',
        tensions.map(one =>
          goes(given, one.a === target.number ? one.b : one.a, scoreSaid(one.score), `x:${one.id}`, 'relation'),
        ),
      ],
      proposals(doc, [element], given),
      !locked &&
        !verdicts.length && [
          'Change',
          [
            none
              ? [
                  '',
                  {
                    action: 'Not Weighed After All',
                    icon: 'eye',
                    run: () =>
                      void change(d => {
                        openAgain(d, [target.number]);
                      }),
                  },
                ]
              : [
                  '',
                  {
                    action: 'No Connection',
                    icon: 'x',
                    run: () =>
                      void change(d => {
                        setNoConnection(d, [target.number], { by: whoOf(given) });
                      }),
                  },
                ],
          ],
        ],
    ],
  };
}

/** What the Properties show of a goal. */
export function goalSheet(doc: Evaluation, id: string, _element: string, given: Given): PropSheet | null {
  const goal = goalOf(Number(id));
  if (!goal) {
    return null;
  }
  const at = weighed(doc);
  const verdicts = goal.targets.flatMap(one => at.byTarget.get(one.number) ?? []);
  const open = goal.targets.filter(one => statesOf(one.number, at)[0] === 'open');
  const { change, locked } = given;
  return {
    icon: 'goals',
    colour: 'teal',
    title: `${goal.number} ${goal.name}`,
    subtitle: `Goal, ${goal.targets.length} targets`,
    groups: [
      ['Verdicts', [...summed(verdicts), ['Not weighed yet', String(open.length), open.length > 0]]],
      [
        'Targets',
        goal.targets.map(one =>
          goes(
            given,
            one.number,
            `${one.name}: ${STATE_NAMES[statesOf(one.number, at)[0] ?? 'open'].toLowerCase()}`,
            `t:${one.number}`,
            'target',
          ),
        ),
      ],
      proposals(
        doc,
        goal.targets.map(one => `t:${one.number}`),
        given,
      ),
      !locked &&
        open.length > 0 && [
          'Change',
          [
            [
              '',
              {
                action: `No Connection for the ${open.length} Left`,
                icon: 'x',
                run: () =>
                  void change(d => {
                    setNoConnection(
                      d,
                      open.map(one => one.number),
                      { by: whoOf(given) },
                    );
                  }),
              },
            ],
          ],
        ],
    ],
  };
}

/** What the Properties show of a section of the document. */
export function sectionSheet(doc: Evaluation, id: string, _element: string, given: Given): PropSheet | null {
  const section = sectionNow(given.item, id, doc);
  if (!section) {
    return null;
  }
  const verdicts = verdictsOf(section.all, weighed(doc));
  const elements = section.all.map(one => `p:${one.id}`);
  return {
    icon: 'doc',
    colour: 'muted',
    title: section.name,
    subtitle: id === 'lost' ? 'Passages whose words are gone from the document' : 'Section of the document',
    groups: [
      ['Section', [['Passages', String(section.all.length)], ...summed(verdicts)]],
      section.own.length > 0 && [
        'Passages Right in It',
        section.own.slice(0, 30).map(one => goes(given, '', one.name, `p:${one.id}`, 'quote')),
      ],
      proposals(doc, elements, given),
    ],
  };
}
