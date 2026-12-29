/* What the agent is told of a values compass, and how it names what is in it. */
import type { CompassDocument } from '../../document';
import { TEXTS } from '../../disk/values';
import { contradictionSaid, contradictionsOf, progressOf, standingsOf } from '../../format/standing';
import { comparisonSaid, nameOf } from '../../format/operations';
import { findingsOf } from '../../format/findings';
import { CALLED, percent } from '../../format/result';
import { namedIn, textArg } from '../../../../../../core/platform/service/agent-kit';

export type Doc = CompassDocument;
export type Args = Readonly<Record<string, unknown>>;

/* the place of a value, by its id or its name */
export const valueAt = (doc: Doc, named: string): number =>
  namedIn(
    doc.values,
    named,
    'value',
    one => one.id,
    one => one.name,
  );
/* a text that '' takes away; undefined where it was not given */
export function clearedArg(args: Args, name: string): string | undefined {
  return args[name] === undefined || args[name] === null ? undefined : textArg(args, name, true);
}

/* how the weighing stands, in a sentence or two */
export function standing(doc: Doc): string {
  const { all, answered, open, skipped } = progressOf(doc);
  const first = standingsOf(doc).filter(one => one.rank === 1);
  const contradictions = contradictionsOf(doc);
  return [
    `${answered} of ${all} comparisons answered${skipped.length ? `, ${skipped.length} skipped` : ''}.`,
    ...(first.length
      ? [
          `${open.length || skipped.length ? 'So far the' : 'The'} most valued: ${first.map(one => nameOf(doc, one.id)).join(', ')}.`,
        ]
      : []),
    ...(contradictions.length
      ? [`Contradictions: ${contradictions.map(one => contradictionSaid(doc, one)).join('; ')}.`]
      : []),
  ].join(' ');
}

/** The compass in words. */
export function describe(doc: Doc): string {
  const ranking = standingsOf(doc).map(({ id, rank, share, weighed }) => {
    const value = doc.values.find(one => one.id === id);
    const where =
      rank === null || share === null
        ? 'not weighed yet'
        : `rank ${rank}, ${percent(share)} of its points in ${weighed} comparisons`;
    const texts = TEXTS.flatMap(one => (value?.[one] ? [`\n  - ${CALLED[one]}: ${value[one]}`] : []));
    return `- "${nameOf(doc, id)}" (id ${id}): ${where}${texts.join('')}`;
  });
  const comparisons = doc.comparisons.map(
    one => `- ${comparisonSaid(doc, one)}${one.because ? `, because: ${one.because}` : ''}`,
  );
  const findings = findingsOf(doc).map(finding => `- ${finding.message}`);
  const part = (title: string, lines: readonly string[]): string[] => (lines.length ? [title, ...lines] : []);
  return [
    `${doc.values.length} values. ${standing(doc)}`,
    `Scale: ${doc.scale === 'choice' ? 'choice (which one matters more)' : 'degrees (also whether by much)'}. The first ${doc.reflect} are thought through as virtues.`,
    ...part('Values, the most valued first:', ranking),
    ...part('Comparisons:', comparisons),
    ...part('What is wrong:', findings),
  ].join('\n');
}
