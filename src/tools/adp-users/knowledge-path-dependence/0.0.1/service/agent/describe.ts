/* What the agent is told of a path dependency graph, and how it names what is in it. */
import type { PathDocument } from '../../document';
import { stepNamed, wayNamed, whole } from '../../format/operations';
import { findingsOf } from '../../format/findings';
import { differs, startsOf, worked } from '../../format/route';
import { VERDICTS, mainSaid } from '../../format/words';
import { namedIn, textArg } from '../../../../../../core/platform/service/agent-kit';
import { nth } from '../../../../../../core/platform/present';

export type Doc = PathDocument;
export type Args = Readonly<Record<string, unknown>>;

/* the place of a step and of a thing that gives gravity, by its id or its name */
export const stepAt = (doc: Doc, named: string): number =>
  namedIn(
    doc.steps,
    named,
    'step',
    one => one.id,
    one => one.name,
  );
export const gravityAt = (doc: Doc, named: string): number =>
  namedIn(
    doc.gravity,
    named,
    'gravity',
    one => one.id,
    one => one.name,
    'things that give gravity',
  );
/* the place of the path that is named: by its id or name, or by the steps it joins */
export function pathAt(doc: Doc, args: Args): number {
  const path = textArg(args, 'path', true);
  if (path) {
    return namedIn(
      doc.ways,
      path,
      'path',
      one => one.id,
      one => wayNamed(doc, one),
    );
  }
  if (!textArg(args, 'from', true) || !textArg(args, 'to', true)) {
    throw new Error('Name a path by path, or by the two steps it joins, from and to.');
  }
  const [from, to] = [
    nth(doc.steps, stepAt(doc, textArg(args, 'from'))),
    nth(doc.steps, stepAt(doc, textArg(args, 'to'))),
  ];
  const at = doc.ways.findIndex(way => way.from === from.id && way.to === to.id);
  if (at < 0) {
    throw new Error(`No path leads from "${from.name}" to "${to.name}".`);
  }
  return at;
}

/** Where the main path goes with the values as they are, and where that differs from what happened. */
export function routeSaid(doc: Doc): string {
  const result = worked(doc);
  const way = [...result.mainSteps].map(id => `"${stepNamed(doc, id)}"`).join(' → ');
  const other = doc.ways.filter(one => differs(one, result.ways.get(one.id)?.verdict));
  return [
    result.main.size ? `Main path: ${way}.` : 'No main path yet.',
    result.turn ? `${mainSaid(doc, result)}.` : '',
    other.length
      ? `The values say something else than what happened at: ${other.map(one => `"${wayNamed(doc, one)}" (${one.happened}, but ${VERDICTS[result.ways.get(one.id)?.verdict ?? 'shut'].toLowerCase()})`).join('; ')}.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
}

const icon = (one: { icon?: string }): string => (one.icon ? `, icon ${one.icon}` : '');
const note = (one: { note?: string }): string => (one.note ? `; note: ${one.note}` : '');
/** The graph in words. */
export function describe(doc: Doc): string {
  const result = worked(doc);
  const starts = new Set(startsOf(doc));
  const steps = doc.steps.map(
    step =>
      `- "${step.name}" (id ${step.id})${step.when ? `, ${step.when}` : ''}${starts.has(step.id) ? ', a start' : ''}${result.mainSteps.has(step.id) ? ', on the main path' : ''}, gravity here ${whole(result.gravity.get(step.id) ?? 0)}, at ${step.x} ${step.y}${icon(step)}${note(step)}`,
  );
  const ways = doc.ways.map(way => {
    const now = result.ways.get(way.id);
    const says = now
      ? `; now ${VERDICTS[now.verdict].toLowerCase()}, against it ${whole(now.against)}, opens from pull ${now.opensAt}, main path from pull ${now.mainAt}`
      : '';
    return `- "${stepNamed(doc, way.from)}" → "${stepNamed(doc, way.to)}" (id ${way.id}${way.name ? `, named "${way.name}"` : ''}): ${way.happened}, pull ${way.pull}, distance ${way.distance}${says}${icon(way)}${note(way)}`;
  });
  const gravity = doc.gravity.map(
    one =>
      `- "${one.name}" (id ${one.id}) with strength ${one.strength}, from "${stepNamed(doc, one.step)}" on, at ${one.x} ${one.y}${icon(one)}${note(one)}`,
  );
  const findings = findingsOf(doc).map(finding => `- ${finding.message}`);
  const part = (title: string, lines: readonly string[]): string[] => (lines.length ? [title, ...lines] : []);
  return [
    `${doc.steps.length} steps, ${doc.ways.length} paths between them, ${doc.gravity.length} things that give gravity. ${routeSaid(doc)}`,
    ...part('Steps:', steps),
    ...part('Paths:', ways),
    ...part('Gravity:', gravity),
    ...part('What is wrong:', findings),
  ].join('\n');
}
