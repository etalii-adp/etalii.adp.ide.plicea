/* What is described of the topics, the personas and the opinions of a diagram: the entries of each sort, which everything
   of that sort has, and what is written under them. */
import type { PersonaAspect, PersonaSort, PersonasDocument } from '../document';
import { type Diagram, freeId, listOf } from './operations';

/** The entries of a sort, in their order. */
export const entriesOf = (doc: Diagram, sort: PersonaSort): ReadonlyArray<Readonly<PersonaAspect>> =>
  doc.aspects.filter(one => one.of === sort);
/** The entry of a sort with a name, case aside. */
export const entryNamed = (doc: Diagram, sort: PersonaSort, name: string): Readonly<PersonaAspect> | undefined =>
  entriesOf(doc, sort).find(one => one.name.toLowerCase() === name.trim().toLowerCase());
/** What is written of one under an entry; empty for nothing. */
export const textOf = (doc: Diagram, id: string, aspect: string): string =>
  doc.texts.find(one => one.of === id && one.aspect === aspect)?.text ?? '';
/** How many of its sort have something written under an entry. */
export const writtenUnder = (doc: Diagram, aspect: string): number =>
  doc.texts.filter(one => one.aspect === aspect).length;

/** Adds an entry to everything of a sort, and answers its id: that of the one with the name where there is one. */
export function addEntry(doc: PersonasDocument, sort: PersonaSort, name: string): string {
  const called = name.trim();
  const found = entryNamed(doc, sort, called);
  if (!called || found) {
    return found?.id ?? '';
  }
  const id = freeId(doc);
  doc.aspects.push({ id, of: sort, name: called });
  return id;
}
/** Gives an entry another name, for everything of its sort; an empty one, and one another entry has, changes nothing. */
export function renameEntry(doc: PersonasDocument, id: string, name: string): void {
  const entry = doc.aspects.find(one => one.id === id);
  const other = entry && entryNamed(doc, entry.of, name);
  if (entry && name.trim() && (!other || other.id === id)) {
    entry.name = name.trim();
  }
}
/** Puts an entry at another place among those of its sort, counted from 0. */
export function moveEntry(doc: PersonasDocument, id: string, to: number): void {
  const entry = doc.aspects.find(one => one.id === id);
  if (!entry) {
    return;
  }
  const own = doc.aspects.filter(one => one.of === entry.of && one !== entry);
  own.splice(Math.max(0, to), 0, entry);
  let next = 0;
  doc.aspects = doc.aspects.map(one => (one.of === entry.of ? (own[next++] ?? one) : one));
}
/** Takes an entry away from everything of its sort, with what is written under it. */
export function removeEntry(doc: PersonasDocument, id: string): void {
  doc.aspects = doc.aspects.filter(one => one.id !== id);
  doc.texts = doc.texts.filter(one => one.aspect !== id);
}
/** Writes under an entry of one; an empty text takes what is written there away. */
export function write(doc: PersonasDocument, id: string, aspect: string, text: string): void {
  const entry = doc.aspects.find(one => one.id === aspect);
  if (!entry || !listOf(doc, entry.of).some(one => one.id === id)) {
    return;
  }
  const said = text.trim();
  const found = doc.texts.find(one => one.of === id && one.aspect === aspect);
  if (!said) {
    doc.texts = doc.texts.filter(one => one !== found);
  } else if (found) {
    found.text = said;
  } else {
    doc.texts.push({ of: id, aspect, text: said });
  }
}
