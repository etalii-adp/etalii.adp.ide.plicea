/* What a person does to a values compass, with the Toolbox, the Properties, the questions, the context menus and the
   pointer: each changes a document and answers the element to mark afterwards: a letter for what it is ("v" a value,
   "c" a comparison) and its place in its list, as "v.2". The agent changes a compass with these as a person does, so
   nothing here reads a page. */
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { CompassComparison, CompassDocument, CompassVerdict } from '../document';
import { type CompassText, REFLECT } from '../disk/values';
import { newShortGuid } from '../../../../../core/platform/ids';
import { namesIn } from '../../../../../core/platform/fields';
import { nth } from '../../../../../core/platform/present';
import { pairOf } from './standing';

type Compass = DeepReadonly<CompassDocument>;

/* the lists of a compass, by the letter of what they hold */
const LISTS = { v: 'values', c: 'comparisons' } as const;
type Letter = keyof typeof LISTS;
const LETTERS = namesIn(LISTS);

/** What an element of the canvas is: the letter of its list and its place in it; nothing for what is none. */
export function placeOf(element: string): { what: Letter; at: number } | undefined {
  const [letter, place] = element.split('.');
  const what = LETTERS.find(one => one === letter);
  const at = Number(place);
  return what && Number.isInteger(at) ? { what, at } : undefined;
}
/** Every element of a compass. */
export const elementsOf = (doc: Compass): string[] =>
  LETTERS.flatMap(what => doc[LISTS[what]].map((_, at) => `${what}.${at}`));
/** The id of an element, as a collaboration and a linked item know it. */
export function idOfElement(doc: Compass, element: string): string | undefined {
  const place = placeOf(element);
  return place && doc[LISTS[place.what]][place.at]?.id;
}
/** The element that has an id, the other way about. */
export function elementOfId(doc: Compass, id: string): string | undefined {
  for (const what of LETTERS) {
    const at = doc[LISTS[what]].findIndex(one => one.id === id);
    if (at >= 0) {
      return `${what}.${at}`;
    }
  }
  return undefined;
}
/** An id nothing of a compass has. */
export function freeId(doc: Compass): string {
  let id = newShortGuid();
  while (elementOfId(doc, id) !== undefined) {
    id = newShortGuid();
  }
  return id;
}

/** What a value is called that a person did not name. */
export const NEW = 'New value';
export const nameOf = (doc: Compass, id: string): string =>
  doc.values.find(one => one.id === id)?.name ?? `${id} (no such value)`;
/** Whether two names are the same to a person. */
export const alike = (one: string, other: string): boolean => one.trim().toLowerCase() === other.trim().toLowerCase();

/** Adds a value, at a place round the compass or after every one. One that is there by that name is answered instead,
    but for a new value without a name of its own. */
export function addValue(doc: CompassDocument, name: string = NEW, at = doc.values.length): string {
  const called = name.trim() || NEW;
  const had = called === NEW ? -1 : doc.values.findIndex(one => alike(one.name, called));
  if (had >= 0) {
    return `v.${had}`;
  }
  const place = Math.min(doc.values.length, Math.max(0, Math.round(at)));
  doc.values.splice(place, 0, { id: freeId(doc), name: called });
  return `v.${place}`;
}
/** Gives a value another name; an empty one changes nothing. */
export function rename(doc: CompassDocument, element: string, text: string): string {
  const place = placeOf(element);
  const value = place?.what === 'v' ? doc.values[place.at] : undefined;
  if (value && text.trim()) {
    value.name = text.trim();
  }
  return element;
}
/** Says something of a value; an empty text takes it away. */
export function setText(doc: CompassDocument, value: number, what: CompassText, text: string): string {
  const one = doc.values[value];
  if (one && text.trim()) {
    one[what] = text.trim();
  } else if (one) {
    Reflect.deleteProperty(one, what);
  }
  return `v.${value}`;
}
/** Puts a value at another place round the compass. */
export function placeValue(doc: CompassDocument, value: number, to: number): string {
  const [one] = doc.values.splice(value, 1);
  if (!one) {
    return '';
  }
  const place = Math.min(doc.values.length, Math.max(0, Math.round(to)));
  doc.values.splice(place, 0, one);
  return `v.${place}`;
}
/** Takes elements away: a value with every comparison of it. */
export function removeElements(doc: CompassDocument, elements: readonly string[]): string {
  const ids = new Set(elements.flatMap(element => idOfElement(doc, element) ?? []));
  doc.values = doc.values.filter(one => !ids.has(one.id));
  doc.comparisons = doc.comparisons.filter(one => !ids.has(one.id) && !ids.has(one.from) && !ids.has(one.to));
  return '';
}
/** How many comparisons go with an element. */
export function attached(doc: Compass, element: string): number {
  const id = idOfElement(doc, element);
  return doc.comparisons.filter(one => one.from === id || one.to === id).length;
}

/** Answers which of two values matters more: `to` does, by as much as `by` says. An answer that was there is replaced,
    and keeps its reason where the answer stays the same. */
export function weigh(doc: CompassDocument, from: string, to: string, by: CompassVerdict): string {
  const known = (id: string): boolean => doc.values.some(one => one.id === id);
  if (from === to || !known(from) || !known(to)) {
    return '';
  }
  const pair = pairOf(from, to);
  const had = doc.comparisons.filter(one => pairOf(one.from, one.to) === pair).at(-1);
  const same = had?.from === from && had.to === to && had.by === by;
  const next: CompassComparison = {
    id: had?.id ?? freeId(doc),
    from,
    to,
    by,
    ...(same && had.because ? { because: had.because } : {}),
  };
  /* where it was, and any second one of the same two values gone */
  const at = had ? doc.comparisons.indexOf(had) : doc.comparisons.length;
  doc.comparisons.splice(at, had ? 1 : 0, next);
  doc.comparisons = doc.comparisons.filter(one => one === next || pairOf(one.from, one.to) !== pair);
  return `c.${doc.comparisons.indexOf(next)}`;
}
/** Draws a comparison from one value to one that matters more. One that says already that it does stays as it is. */
export function join(doc: CompassDocument, from: string, to: string): string {
  const [one, other] = [idOfElement(doc, from), idOfElement(doc, to)];
  if (!one || !other || !from.startsWith('v.') || !to.startsWith('v.')) {
    return '';
  }
  const had = doc.comparisons.findIndex(
    old => old.from === one && old.to === other && (old.by === 'more' || old.by === 'much'),
  );
  return had >= 0 ? `c.${had}` : weigh(doc, one, other, 'more');
}
/** Draws a comparison from a value to a new one, let go on the empty canvas, at a place round the compass. */
export function joinNew(doc: CompassDocument, from: string, at: number): string {
  const id = idOfElement(doc, from);
  if (id === undefined) {
    return '';
  }
  const made = addValue(doc, NEW, at);
  join(doc, elementOfId(doc, id) ?? '', made);
  return made;
}
/** Says why a comparison is answered as it is; an empty text takes the reason away. */
export function setBecause(doc: CompassDocument, comparison: number, text: string): string {
  const one = doc.comparisons[comparison];
  if (one && text.trim()) {
    one.because = text.trim();
  } else if (one) {
    delete one.because;
  }
  return `c.${comparison}`;
}
/** Takes every comparison away, to weigh the same values again. */
export function startOver(doc: CompassDocument): string {
  doc.comparisons = [];
  return '';
}
/** How many of the most valued are thought through as virtues. */
export function setReflect(doc: CompassDocument, count: number): string {
  if (Number.isFinite(count)) {
    doc.reflect = Math.min(REFLECT.most, Math.max(REFLECT.least, Math.round(count)));
  }
  return '';
}

/** What a comparison says, in words. */
export function comparisonSaid(doc: Compass, { from, to, by }: DeepReadonly<CompassComparison>): string {
  const [less, more] = [nameOf(doc, from), nameOf(doc, to)];
  switch (by) {
    case 'much':
      return `${more} matters much more than ${less}`;
    case 'more':
      return `${more} matters more than ${less}`;
    case 'equal':
      return `${more} matters as much as ${less}`;
    case 'skipped':
      return `${more} and ${less} were skipped`;
  }
}
/** The element of the comparison of two values. */
export function comparisonOf(doc: Compass, one: string, other: string): number {
  const pair = pairOf(one, other);
  return doc.comparisons.map(old => pairOf(old.from, old.to)).lastIndexOf(pair);
}
/** The name of an element that has one; nothing for a comparison. */
export function nameOfElement(doc: Compass, element: string): string | undefined {
  const place = placeOf(element);
  return place?.what === 'v' && place.at < doc.values.length ? nth(doc.values, place.at).name : undefined;
}
