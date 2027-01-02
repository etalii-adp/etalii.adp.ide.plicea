/* What the agent is told of a target audience personas diagram, and how it names what is in it. */
import type { PersonaSort, PersonasDocument } from '../../document';
import { COLOR, MANY, SORTS } from '../../disk/values';
import { entriesOf, entryNamed, textOf } from '../../format/entries';
import { idOfElement, joinSaid, opinionAt, opinionNamed } from '../../format/operations';
import { findingsOf } from '../../format/findings';
import { namedIn, textArg } from '../../../../../../core/platform/service/agent-kit';
import { nth } from '../../../../../../core/platform/present';

export type Doc = PersonasDocument;
export type Args = Readonly<Record<string, unknown>>;

/* the place of a topic and of a persona, by its id or its name */
export const topicAt = (doc: Doc, named: string): number =>
  namedIn(
    doc.topics,
    named,
    'topic',
    one => one.id,
    one => one.name,
  );
export const personaAt = (doc: Doc, named: string): number =>
  namedIn(
    doc.personas,
    named,
    'persona',
    one => one.id,
    one => one.name,
  );
/** The place of the opinion that is named: by its id or name, or by the persona and the topic it joins. */
export function opinionIn(doc: Doc, args: Args): number {
  const opinion = textArg(args, 'opinion', true);
  if (opinion) {
    return namedIn(
      doc.opinions,
      opinion,
      'opinion',
      one => one.id,
      one => opinionNamed(doc, one),
    );
  }
  if (!textArg(args, 'persona', true) || !textArg(args, 'topic', true)) {
    throw new Error('Name an opinion by opinion, or by the persona and the topic it joins.');
  }
  const persona = nth(doc.personas, personaAt(doc, textArg(args, 'persona')));
  const topic = nth(doc.topics, topicAt(doc, textArg(args, 'topic')));
  const at = opinionAt(doc, persona.id, topic.id);
  if (at < 0) {
    throw new Error(`"${persona.name}" has no opinion on "${topic.name}" in this diagram.`);
  }
  return at;
}
/** The one element the arguments name: a topic, a persona, or an opinion, which a persona and a topic together are. */
export function elementIn(doc: Doc, args: Args): [element: string, called: string] {
  const given = ['topic', 'persona', 'opinion'].filter(one => textArg(args, one, true)).join(' ');
  if (given === 'topic') {
    const at = topicAt(doc, textArg(args, 'topic'));
    return [`t.${at}`, `"${nth(doc.topics, at).name}"`];
  }
  if (given === 'persona') {
    const at = personaAt(doc, textArg(args, 'persona'));
    return [`p.${at}`, `"${nth(doc.personas, at).name}"`];
  }
  if (given === 'opinion' || given === 'topic persona') {
    const at = opinionIn(doc, args);
    return [`o.${at}`, `the opinion "${opinionNamed(doc, nth(doc.opinions, at))}"`];
  }
  throw new Error('Name one: a topic, a persona, or an opinion (by opinion, or by both persona and topic).');
}
/** The id of an entry of a sort, by its id or its name. */
export function entryIn(doc: Doc, sort: PersonaSort, named: string): string {
  const own = entriesOf(doc, sort);
  const found = own.find(one => one.id === named) ?? entryNamed(doc, sort, named);
  if (!found) {
    const names = own.map(one => `"${one.name}"`).join(', ');
    throw new Error(
      `The ${MANY[sort]} have no entry called "${named}". They have: ${names || 'none yet'}. Add one with add_entry first.`,
    );
  }
  return found.id;
}

/* what is described of one, each entry on a line of its own, also those nothing is written under yet */
function described(doc: Doc, sort: PersonaSort, element: string): string[] {
  const id = idOfElement(doc, element) ?? '';
  return entriesOf(doc, sort).map(
    one => `  ${one.name}: ${textOf(doc, id, one.id).replaceAll('\n', '\n    ') || '(nothing written yet)'}`,
  );
}
/** The diagram in words. */
export function describe(doc: Doc): string {
  const topics = doc.topics.flatMap((one, at) => [
    `- "${one.name}" (id ${one.id}), ${one.color ?? COLOR.topic}, icon ${one.icon ?? 'target'}, at ${one.x} ${one.y}`,
    ...described(doc, 'topic', `t.${at}`),
  ]);
  const personas = doc.personas.flatMap((one, at) => {
    const many = doc.opinions.filter(opinion => opinion.persona === one.id).length;
    return [
      `- "${one.name}" (id ${one.id}), ${one.color ?? COLOR.persona}, ${many ? `${many} opinion${many === 1 ? '' : 's'}` : 'no opinion yet'}, at ${one.x} ${one.y}`,
      ...described(doc, 'persona', `p.${at}`),
    ];
  });
  const opinions = doc.opinions.flatMap((one, at) => [
    `- ${joinSaid(doc, one)} (id ${one.id}): ${one.name ? `"${one.name}"` : 'not named yet'}, ${one.color ?? COLOR.opinion}`,
    ...described(doc, 'opinion', `o.${at}`),
  ]);
  const part = (title: string, lines: readonly string[]): string[] => (lines.length ? [title, ...lines] : []);
  return [
    `${doc.topics.length} topics, ${doc.personas.length} personas, ${doc.opinions.length} opinions.`,
    ...SORTS.map(
      sort =>
        `Entries of ${MANY[sort]}: ${
          entriesOf(doc, sort)
            .map(one => one.name)
            .join(', ') || 'none yet'
        }.`,
    ),
    ...part('Topics:', topics),
    ...part('Personas:', personas),
    ...part('Opinions (persona → topic):', opinions),
    ...part(
      'What is wrong:',
      findingsOf(doc).map(finding => `- ${finding.message}`),
    ),
  ].join('\n');
}
