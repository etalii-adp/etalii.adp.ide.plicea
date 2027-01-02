/* How the parts of a socio-technical configuration are named on a page and found in the document: a letter for what a
   part is ("t" a topic, "r" a ring, "s" a segment, "e" an element, "a" two that are alike) and its place in its list,
   as "e.12". What two topics share is no part of the document: it is counted from the elements, and named "b" with
   the places of both topics, as "b.0-3". Nothing here changes a document. */
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { ConfigDocument, ConfigElement } from '../document';
import { newShortGuid } from '../../../../../core/platform/ids';
import { namesIn } from '../../../../../core/platform/fields';

export type Config = DeepReadonly<ConfigDocument>;

/* the lists of a configuration, by the letter of what they hold */
export const LISTS = { t: 'topics', r: 'rings', s: 'segments', e: 'elements', a: 'alike' } as const;
export type Letter = keyof typeof LISTS;
const LETTERS = namesIn(LISTS);

/** What an element of the canvas is: the letter of its list and its place in it; nothing for what is none. */
export function placeOf(element: string): { what: Letter; at: number } | undefined {
  const [letter, place] = element.split('.');
  const what = LETTERS.find(one => one === letter);
  const at = Number(place);
  return what && place !== '' && Number.isInteger(at) ? { what, at } : undefined;
}
/** The place in its list of an element of one sort; -1 for another. */
export function placeIn(what: Letter, element: string): number {
  const place = placeOf(element);
  return place?.what === what ? place.at : -1;
}
/** What two topics share, as an element of the canvas, and the places of the two topics it names. */
export const bridgeElement = (a: number, b: number): string => `b.${Math.min(a, b)}-${Math.max(a, b)}`;
/** The places of the two topics a bridge is between, where an element of the canvas is one. */
export function bridgeOf(element: string): readonly [number, number] | undefined {
  const found = /^b\.(\d+)-(\d+)$/.exec(element);
  return found ? [Number(found[1]), Number(found[2])] : undefined;
}
/** Every part of a configuration, as Select All selects it. */
export const elementsOf = (doc: Config): string[] =>
  LETTERS.flatMap(what => doc[LISTS[what]].map((_, at) => `${what}.${at}`));
/** The id of a part, as a collaboration and a linked item know it. */
export function idOfElement(doc: Config, element: string): string | undefined {
  const place = placeOf(element);
  return place && doc[LISTS[place.what]][place.at]?.id;
}
/** The part that has an id, the other way about. */
export function elementOfId(doc: Config, id: string): string | undefined {
  for (const what of LETTERS) {
    const at = doc[LISTS[what]].findIndex(one => one.id === id);
    if (at >= 0) {
      return `${what}.${at}`;
    }
  }
  return undefined;
}
/** An id nothing of a configuration has. */
export function freeId(doc: Config): string {
  let id = newShortGuid();
  while (elementOfId(doc, id) !== undefined) {
    id = newShortGuid();
  }
  return id;
}
/** The name of a part, as it is typed in place; two that are alike have none. */
export function nameOf(doc: Config, element: string): string | undefined {
  const place = placeOf(element);
  if (!place || place.what === 'a') {
    return undefined;
  }
  return doc[LISTS[place.what]][place.at]?.name;
}

/** The segments of a ring, in the order they go round. */
export const segmentsOf = (doc: Config, ring: string): Config['segments'] =>
  doc.segments.filter(one => one.ring === ring);
/** The ring a place is in: the ring itself, or that of the segment. */
export function ringOfPlace(doc: Config, id: string): Config['rings'][number] | undefined {
  const ring = doc.segments.find(one => one.id === id)?.ring ?? id;
  return doc.rings.find(one => one.id === ring);
}
/** The places an element can be in: every segment, and every ring that is not cut. */
export function placesOf(doc: Config): Array<{ id: string; name: string; ring: string }> {
  return doc.rings.flatMap(ring => {
    const cut = segmentsOf(doc, ring.id);
    return cut.length
      ? cut.map(segment => ({ id: segment.id, name: segment.name, ring: ring.name }))
      : [{ id: ring.id, name: ring.name, ring: ring.name }];
  });
}
/** Whether an element can be in a place: a segment, or a ring that is not cut. */
export const isPlace = (doc: Config, id: string): boolean => placesOf(doc).some(one => one.id === id);

/** The elements two topics both rest on, by their places in the list. */
export function sharedBy(doc: Config, a: string, b: string): number[] {
  return doc.elements.flatMap((one, at) => (a !== b && one.topics.includes(a) && one.topics.includes(b) ? [at] : []));
}
/** What every two topics share, where they share anything: the places of both topics and of the elements. */
export interface Bridge {
  readonly a: number;
  readonly b: number;
  readonly elements: readonly number[];
}
/** The bridges of a configuration: every two topics that share an element, with the elements they share. */
export function bridgesOf(doc: Config): Bridge[] {
  const found: Bridge[] = [];
  doc.topics.forEach((one, a) => {
    for (let b = a + 1; b < doc.topics.length; b += 1) {
      const elements = sharedBy(doc, one.id, doc.topics[b]?.id ?? '');
      if (elements.length) {
        found.push({ a, b, elements });
      }
    }
  });
  return found;
}
/** The elements that are said to look like one, by their ids. */
export function alikeTo(doc: Config, id: string): string[] {
  return doc.alike.flatMap(one => (one.a === id ? [one.b] : one.b === id ? [one.a] : []));
}
/** The elements of a topic. */
export const elementsIn = (doc: Config, topic: string): Array<DeepReadonly<ConfigElement>> =>
  doc.elements.filter(one => one.topics.includes(topic));
