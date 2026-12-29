/* A values compass as a text to keep or to send: the ranking, what contradicts itself, and the virtues, in Markdown. */
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { CompassDocument, CompassValue } from '../document';
import { TEXTS, type CompassText } from '../disk/values';
import { nameOf } from './operations';
import { contradictionSaid, contradictionsOf, progressOf, standingsOf } from './standing';

/** What the texts of a value are called, wherever they show. */
export const CALLED: Readonly<Record<CompassText, string>> = {
  description: 'Description',
  lacking: 'Too little of it',
  excess: 'Too much of it',
  situation: 'Situation',
  example: 'Example',
};
export const percent = (share: number): string => `${Math.round(share * 100)}%`;
/** Whether something was said of a value as a virtue. */
export const reflected = (value: DeepReadonly<CompassValue>): boolean =>
  TEXTS.some(one => one !== 'description' && value[one]);

/** The result of a compass, in Markdown. */
export function resultOf(doc: DeepReadonly<CompassDocument>, name: string): string {
  const { answered, all } = progressOf(doc);
  const ranking = standingsOf(doc).map(({ id, rank, share }) =>
    rank === null || share === null
      ? `- ${nameOf(doc, id)}: not weighed yet`
      : `${rank}. ${nameOf(doc, id)} (${percent(share)})`,
  );
  const contradictions = contradictionsOf(doc).map(one => `- ${contradictionSaid(doc, one)}`);
  const virtues = standingsOf(doc)
    .flatMap(({ id }) => doc.values.filter(value => value.id === id && reflected(value)))
    .flatMap(value => [
      `### ${value.name}`,
      ...TEXTS.flatMap(one =>
        value[one]
          ? [
              `- ${CALLED[one]}: ${value[one]
                .split('\n')
                .map(line => line.trim())
                .join(' ')}`,
            ]
          : [],
      ),
      '',
    ]);
  const part = (title: string, lines: readonly string[]): string[] =>
    lines.length ? [`## ${title}`, '', ...lines, ''] : [];
  return [
    `# ${name}`,
    '',
    `${answered} of ${all} comparisons answered.`,
    '',
    ...part('Ranking', ranking),
    ...part('Contradictions', contradictions),
    ...part('Virtues', virtues),
  ]
    .join('\n')
    .trimEnd();
}
