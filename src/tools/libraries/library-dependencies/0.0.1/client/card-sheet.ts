/* The properties of a card of the diagram: a service and how it is made. */
import { type Card, type Pick, composed, compositionsOf, rowOf } from '../composition';
import type { Analysis } from '../analysis';
import { type Compositions, conditionsSaid } from '../composition/examined';
import type { Showing } from './program-sheet';
import type { DependenciesLanguage } from '../language';
import type { PropGroup, PropSheet } from '../../../../../core/client/portal/tool/kit';
import { shown } from '../arranging/layout';

/* ---- the Properties ---------------------------------------------------------------------------------------------- */

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/* The properties of a card. */
export function cardSheet(
  card: Card,
  {
    analysis,
    cards,
    compositions,
    showing,
    language,
    pick,
    openAt,
  }: {
    analysis: Analysis;
    cards: ReadonlyMap<string, Card>;
    compositions: Compositions;
    showing: Showing;
    language: DependenciesLanguage;
    pick: Pick;
    openAt: (path: string | undefined, line: number | undefined) => void;
  },
): PropSheet {
  const usedAt = compositions.all.flatMap((one, at) => (one.used.has(card.id) ? [at] : []));
  const askers = new Set(
    compositions.all.flatMap(one =>
      one.links.filter(link => link.to === card.id).map(link => cards.get(link.from)?.label ?? ''),
    ),
  );
  const opens = (label: string, path: string | undefined, line: number | undefined): PropGroup[1] =>
    path
      ? [
          [
            'Source',
            {
              action: label,
              icon: 'code',
              run: () => {
                openAt(path, line);
              },
            },
          ],
        ]
      : [];
  const links = compositionsOf(analysis.switches, pick).flatMap(one => composed(analysis, cards, one).links);
  return {
    icon: 'cube',
    title: card.label,
    subtitle: capital(card.form === 'unknown' ? language.type.one : card.form),
    groups: [
      [
        `${language.name} ${language.type.one.toLowerCase()}`,
        [
          [
            language.service.many,
            card.caps.map(cap => cap.label + (cap.key === undefined ? '' : ` ("${cap.key}")`)).join(', ') || 'None',
          ],
          ['Lifetime', card.life ? language.lives[card.life] : 'Made by the program'],
          [
            'Used',
            !usedAt.length
              ? 'Never'
              : usedAt.length === compositions.all.length
                ? 'Always'
                : capital(conditionsSaid(analysis.switches, compositions.all, usedAt)),
          ],
          [
            'Asked for by',
            card.root === undefined || askers.size
              ? [...askers].join(', ') || 'Nothing'
              : card.root || 'The program begins with it',
          ],
          ...(card.type?.file ? ([['File', `${card.type.file}, line ${card.type.line ?? 1}`]] as PropGroup[1]) : []),
          ...opens(`Open ${language.name} file`, card.type?.file, card.type?.line),
        ],
      ],
      card.takes.length > 0 && [
        'Takes',
        card.takes.map((take, row): PropGroup[1][number] => {
          const to = [
            ...new Set(
              links
                .filter(link => link.from === card.id && link.row === row)
                .map(link => cards.get(link.to)?.label ?? ''),
            ),
          ];
          const state = showing.rows.get(rowOf(card.id, row));
          const answer = to.length
            ? to.join(take.many ? ', ' : ' or ')
            : {
                missing: 'Nothing is registered for it',
                given: 'The framework',
                value: 'A value',
                unread: 'Not known from the code',
                answered: '',
              }[state ?? 'unread'];
          return [
            take.name,
            `${shown(take.type, take.many)}, by ${(take.by === 'asked' || take.by === 'made' ? { asked: 'asking for it', made: 'making it' }[take.by] : language.ways[take.by ?? 'constructor']).toLowerCase()}\n${answer}`,
            state === 'missing',
          ];
        }),
      ],
      ...card.registrations.map((one, at): PropGroup => [
        card.registrations.length > 1 ? `Registration ${at + 1}` : one.how === 'made' ? 'Made' : 'Registration',
        [
          ...(one.code ? ([['Code', one.code]] as PropGroup[1]) : []),
          ...(one.file ? ([['File', `${one.file}, line ${one.line ?? 1}`]] as PropGroup[1]) : []),
          ...opens(one.how === 'made' ? 'Open where it is made' : 'Open registration', one.file, one.line),
        ],
      ]),
    ],
  };
}
