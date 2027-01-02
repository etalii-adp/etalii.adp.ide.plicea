/* What the agent is told of a socio-technical configuration, and how it names what is in it. */
import type { ConfigDocument } from '../../document';
import { bridgesOf, placesOf, segmentsOf } from '../../format/parts';
import { findingsOf } from '../../format/findings';
import { STATE_SAID, counted, elementNamed, placeNamed, topicNamed } from '../../format/words';
import { namedIn } from '../../../../../../core/platform/service/agent-kit';
import { nth } from '../../../../../../core/platform/present';

export type Doc = ConfigDocument;
export type Args = Readonly<Record<string, unknown>>;

/* the place of a topic, a ring, a segment and an element in its list, by its id or its name */
const finder =
  (list: 'topics' | 'rings' | 'segments' | 'elements', what: string) =>
  (doc: Doc, named: string): number =>
    namedIn<{ id: string; name: string }>(
      doc[list],
      named,
      what,
      one => one.id,
      one => one.name,
    );
export const topicAt = finder('topics', 'topic');
export const ringAt = finder('rings', 'ring');
export const segmentAt = finder('segments', 'segment');
export const elementAt = finder('elements', 'element');
/** The id of the place an element can be in: a segment, or a ring that is not cut, by its id or its name. */
export function placeId(doc: Doc, named: string): string {
  const ring = doc.rings.find(one => one.id === named || one.name.toLowerCase() === named.toLowerCase());
  const cut = ring ? segmentsOf(doc, ring.id) : [];
  if (
    ring &&
    cut.length &&
    !doc.segments.some(one => one.id === named || one.name.toLowerCase() === named.toLowerCase())
  ) {
    throw new Error(
      `The ring "${ring.name}" is cut into segments, so an element is in one of them: ${cut.map(one => `"${one.name}"`).join(', ')}.`,
    );
  }
  const places = placesOf(doc);
  return nth(
    places,
    namedIn(
      places,
      named,
      'place',
      one => one.id,
      one => one.name,
      'segments and rings that are not cut',
    ),
  ).id;
}

/** What two topics share, every pair in a line, and what leans on an element that is not steady. */
export function sharedSaid(doc: Doc): string {
  const shared = doc.elements.filter(one => one.topics.length > 1);
  const weak = shared.filter(one =>
    one.state === 'needed' ? one.topics.length > 1 : one.state === 'strained' && one.topics.length > 2,
  );
  return [
    `${counted(doc.topics.length, 'topic')}, ${counted(doc.elements.length, 'element')}, ${shared.length} of them shared by more than one topic.`,
    weak.length
      ? `What several topics lean on and is not steady: ${weak.map(one => `"${one.name}" (${STATE_SAID[one.state].label.toLowerCase()}, ${counted(one.topics.length, 'topic')})`).join('; ')}.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
}

const icon = (one: { icon?: string }): string => (one.icon ? `, icon ${one.icon}` : '');
const note = (one: { note?: string }): string => (one.note ? `; note: ${one.note}` : '');
const part = (title: string, lines: readonly string[]): string[] => (lines.length ? [title, ...lines] : []);
/** The configuration in words. */
export function describe(doc: Doc): string {
  const rings = doc.rings.map((ring, at) => {
    const cut = segmentsOf(doc, ring.id);
    return `- ${at + 1}. "${ring.name}" (id ${ring.id})${at ? '' : ', the middle'}${cut.length ? `, cut into: ${cut.map(one => `"${one.name}" (id ${one.id})`).join(', ')}` : ', not cut: an element is in the ring itself'}`;
  });
  const topics = doc.topics.map(
    topic =>
      `- "${topic.name}" (id ${topic.id}), ${topic.color}, rests on ${counted(doc.elements.filter(one => one.topics.includes(topic.id)).length, 'element')}${topic.x === undefined ? '' : `, wheel at ${topic.x} ${topic.y}`}${icon(topic)}${note(topic)}`,
  );
  const elements = doc.elements.map(
    one =>
      `- "${one.name}" (id ${one.id}) in ${placeNamed(doc, one.in)}, ${STATE_SAID[one.state].label.toLowerCase()} (${one.state}), of ${one.topics.map(id => `"${topicNamed(doc, id)}"`).join(', ') || 'no topic'}${icon(one)}${note(one)}`,
  );
  const bridges = bridgesOf(doc).map(
    ({ a, b, elements: shared }) =>
      `- "${nth(doc.topics, a).name}" and "${nth(doc.topics, b).name}" share ${shared.length}: ${shared.map(at => `"${nth(doc.elements, at).name}"`).join(', ')}`,
  );
  const alike = doc.alike.map(
    one => `- "${elementNamed(doc, one.a)}" looks like "${elementNamed(doc, one.b)}"${one.why ? `: ${one.why}` : ''}`,
  );
  const findings = findingsOf(doc).map(finding => `- ${finding.message}`);
  return [
    sharedSaid(doc),
    doc.topics.length === 1
      ? 'It has one topic, so it is a socio-technical configuration as constructive technology assessment draws it: one wheel.'
      : '',
    ...part('Rings, from the middle outward:', rings),
    ...part('Topics, each a wheel:', topics),
    ...part('Elements:', elements),
    ...part('What the wheels share:', bridges),
    ...part('What looks alike:', alike),
    ...part('What is wrong:', findings),
  ]
    .filter(Boolean)
    .join('\n');
}
