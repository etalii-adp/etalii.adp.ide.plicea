/* What a person does to a target audience personas diagram, with the Toolbox, the Properties, the keys, the context menus
   and the pointer: each changes a document and answers the element to mark afterwards: a letter for what it is ("t" a
   topic, "p" a persona, "o" an opinion) and its place in its list, as "p.2". The agent changes a diagram with these as
   a person does, so nothing here reads a page. What is described of them is changed in entries.ts. */
import type { DeepReadonly, Point } from '../../../../../core/platform/shapes';
import type { PersonaColor, PersonaOpinion, PersonaSort, PersonasDocument } from '../document';
import { newShortGuid } from '../../../../../core/platform/ids';
import { namesIn } from '../../../../../core/platform/fields';
import { PERSONA_BOX, TOPIC_BOX, freeAt } from './places';

export type Diagram = DeepReadonly<PersonasDocument>;

/* the lists of a diagram, by the letter of what they hold, and the sort that is */
const LISTS = { t: 'topics', p: 'personas', o: 'opinions' } as const;
export type Letter = keyof typeof LISTS;
const LETTERS = namesIn(LISTS);
const SORT = { t: 'topic', p: 'persona', o: 'opinion' } as const satisfies Record<Letter, PersonaSort>;

/** What an element of the canvas is: the letter of its list and its place in it; nothing for what is none. */
export function placeOf(element: string): { what: Letter; at: number } | undefined {
  const [letter, place] = element.split('.');
  const what = LETTERS.find(one => one === letter);
  const at = Number(place);
  return what && Number.isInteger(at) ? { what, at } : undefined;
}
/** The place in its list of an element of one sort; -1 for another. */
export function placeIn(what: Letter, element: string): number {
  const place = placeOf(element);
  return place?.what === what ? place.at : -1;
}
/** What an element is. */
export function sortOf(element: string): PersonaSort | undefined {
  const place = placeOf(element);
  return place && SORT[place.what];
}
/** Every element of a diagram, as Select All selects it. */
export const elementsOf = (doc: Diagram): string[] =>
  LETTERS.flatMap(what => doc[LISTS[what]].map((_, at) => `${what}.${at}`));
/** What is in the diagram of a sort. */
export const listOf = (doc: Diagram, sort: PersonaSort): ReadonlyArray<{ readonly id: string }> =>
  sort === 'topic' ? doc.topics : sort === 'persona' ? doc.personas : doc.opinions;
/** The id of an element, as a collaboration and a linked item know it. */
export function idOfElement(doc: Diagram, element: string): string | undefined {
  const place = placeOf(element);
  return place && doc[LISTS[place.what]][place.at]?.id;
}
/** The element that has an id, the other way about. */
export function elementOfId(doc: Diagram, id: string): string | undefined {
  for (const what of LETTERS) {
    const at = doc[LISTS[what]].findIndex(one => one.id === id);
    if (at >= 0) {
      return `${what}.${at}`;
    }
  }
  return undefined;
}
/** An id nothing of a diagram has. */
export function freeId(doc: Diagram): string {
  let id = newShortGuid();
  while (elementOfId(doc, id) !== undefined || doc.aspects.some(one => one.id === id)) {
    id = newShortGuid();
  }
  return id;
}

/** What something is called that a person did not name. */
export const NEW = { topic: 'New topic', persona: 'New persona' } as const;

const calledIn = (list: ReadonlyArray<{ readonly id: string; readonly name: string }>, id: string): string =>
  list.find(one => one.id === id)?.name ?? `${id} (not there)`;
export const topicNamed = (doc: Diagram, id: string): string => calledIn(doc.topics, id);
export const personaNamed = (doc: Diagram, id: string): string => calledIn(doc.personas, id);
/** Whose opinion it is, and on what. */
export const joinSaid = (doc: Diagram, { persona, topic }: Pick<PersonaOpinion, 'persona' | 'topic'>): string =>
  `${personaNamed(doc, persona)} → ${topicNamed(doc, topic)}`;
/** What an opinion is called: in its own words, or by what it joins. */
export const opinionNamed = (doc: Diagram, opinion: DeepReadonly<PersonaOpinion>): string =>
  opinion.name ?? joinSaid(doc, opinion);
/** The name of an element, as it is typed in place: an opinion without one has an empty one. */
export function nameOf(doc: Diagram, element: string): string | undefined {
  const place = placeOf(element);
  const one = place && doc[LISTS[place.what]][place.at];
  return one ? (one.name ?? '') : undefined;
}

/** Adds a topic by the top left corner of its box, moved down or up to where there is room. */
export const addTopic = (doc: PersonasDocument, at: Point, name: string = NEW.topic): string =>
  `t.${doc.topics.push({ id: freeId(doc), name: name.trim() || NEW.topic, ...freeAt(doc, at, TOPIC_BOX) }) - 1}`;
/** Adds a persona likewise. */
export const addPersona = (doc: PersonasDocument, at: Point, name: string = NEW.persona): string =>
  `p.${doc.personas.push({ id: freeId(doc), name: name.trim() || NEW.persona, ...freeAt(doc, at, PERSONA_BOX) }) - 1}`;

/** The place of the opinion a persona has on a topic; -1 for none. */
export const opinionAt = (doc: Diagram, persona: string, topic: string): number =>
  doc.opinions.findIndex(one => one.persona === persona && one.topic === topic);
/** Why what was dragged cannot be joined with what it was let go on; nothing where it can. */
export function whyNotJoin(doc: Diagram, from: string, to: string): string | null {
  const ends = [sortOf(from), sortOf(to)];
  if (ends.includes('opinion')) {
    return 'An opinion is drawn from a persona to a topic.';
  }
  if (ends[0] === ends[1]) {
    return ends[0] === 'persona'
      ? 'A persona has an opinion on a topic, not on another persona.'
      : 'A topic is joined with a persona, not with another topic.';
  }
  const [persona, topic] = ends[0] === 'persona' ? [from, to] : [to, from];
  const ids = [idOfElement(doc, persona), idOfElement(doc, topic)];
  return opinionAt(doc, ids[0] ?? '', ids[1] ?? '') < 0
    ? null
    : `${nameOf(doc, persona)} has an opinion on ${nameOf(doc, topic)} already.`;
}
/** Gives a persona an opinion on a topic, whichever of them is named first; answers the one there is already where there
    is one, and nothing where they cannot be joined. */
export function join(doc: PersonasDocument, from: string, to: string): string {
  const [persona, topic] = sortOf(from) === 'persona' ? [from, to] : [to, from];
  const [one, other] = [doc.personas[placeIn('p', persona)], doc.topics[placeIn('t', topic)]];
  if (!one || !other) {
    return '';
  }
  const found = opinionAt(doc, one.id, other.id);
  return found >= 0
    ? `o.${found}`
    : `o.${doc.opinions.push({ id: freeId(doc), persona: one.id, topic: other.id }) - 1}`;
}
/** Adds what an opinion can be given to or had by: a topic beside a persona, and a persona beside a topic, joined with
    it, by the top left corner of its box where that is said. */
export function addJoined(doc: PersonasDocument, element: string, at?: Point): string {
  const place = placeOf(element);
  const persona = doc.personas[placeIn('p', element)];
  const topic = doc.topics[placeIn('t', element)];
  const one = persona ?? topic;
  if (!place || !one) {
    return '';
  }
  const made = persona
    ? addTopic(doc, at ?? { x: one.x + PERSONA_BOX.width + 200, y: one.y })
    : addPersona(doc, at ?? { x: one.x - PERSONA_BOX.width - 200, y: one.y });
  join(doc, element, made);
  return made;
}
/** Lets an opinion be another persona's, or on another topic, where that persona has none on it yet. */
export function setEnds(
  doc: PersonasDocument,
  at: number,
  to: Partial<Pick<PersonaOpinion, 'persona' | 'topic'>>,
): string {
  const opinion = doc.opinions[at];
  const [persona, topic] = [to.persona ?? opinion?.persona ?? '', to.topic ?? opinion?.topic ?? ''];
  const there = doc.personas.some(one => one.id === persona) && doc.topics.some(one => one.id === topic);
  if (opinion && there && opinionAt(doc, persona, topic) < 0) {
    [opinion.persona, opinion.topic] = [persona, topic];
  }
  return `o.${at}`;
}

/** Takes elements away: a topic and a persona with every opinion on it or of it, and each with what is written of it. */
export function removeElements(doc: PersonasDocument, elements: readonly string[]): string {
  const ids = new Set(elements.flatMap(element => idOfElement(doc, element) ?? []));
  for (const one of doc.opinions) {
    if (ids.has(one.persona) || ids.has(one.topic)) {
      ids.add(one.id);
    }
  }
  doc.topics = doc.topics.filter(one => !ids.has(one.id));
  doc.personas = doc.personas.filter(one => !ids.has(one.id));
  doc.opinions = doc.opinions.filter(one => !ids.has(one.id));
  doc.texts = doc.texts.filter(one => !ids.has(one.of));
  return '';
}
/** How many opinions go with an element. */
export function attached(doc: Diagram, element: string): number {
  const id = idOfElement(doc, element);
  return doc.opinions.filter(one => one.persona === id || one.topic === id).length;
}

/** Gives an element another name; an empty one changes nothing, but takes that of an opinion away. */
export function rename(doc: PersonasDocument, element: string, text: string): string {
  const place = placeOf(element);
  const name = text.trim();
  const opinion = doc.opinions[placeIn('o', element)];
  if (opinion && !name) {
    delete opinion.name;
  }
  const one = place && doc[LISTS[place.what]][place.at];
  if (one && name) {
    one.name = name;
  }
  return element;
}
/** Draws an element in another color; none takes its own away. */
export function setColor(doc: PersonasDocument, element: string, color: PersonaColor | undefined): string {
  const place = placeOf(element);
  const one = place && doc[LISTS[place.what]][place.at];
  if (one && color) {
    one.color = color;
  } else if (one) {
    delete one.color;
  }
  return element;
}
/** Gives a topic another icon; an empty one takes it away. */
export function setIcon(doc: PersonasDocument, element: string, icon: string): string {
  const topic = doc.topics[placeIn('t', element)];
  if (topic && icon) {
    topic.icon = icon;
  } else if (topic) {
    delete topic.icon;
  }
  return element;
}
/** Moves a topic or a persona by as far as it was dragged. */
export function moveBy(doc: PersonasDocument, element: string, dx: number, dy: number): void {
  const one = doc.topics[placeIn('t', element)] ?? doc.personas[placeIn('p', element)];
  if (one) {
    [one.x, one.y] = [Math.round(one.x + dx), Math.round(one.y + dy)];
  }
}
