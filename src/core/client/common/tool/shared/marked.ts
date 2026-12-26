/* What stays marked on a shared document that another changed (spec 102). A tool marks an element by its place in the
   document, as the second branch or the third variable, and a place is another element's once somebody else added or
   took away one before it. So a page remembers what it marked by its id, and marks it again at its new place. */

/* what a page had marked when it was last drawn: its id, the document it was marked on, and the place it was marked at */
export interface Marked<T extends object> {
  id?: string;
  doc?: T;
  picked?: string;
}

/* how a tool reads a mark: the id of what is marked at a place, where that is one element, and the place of an id */
export interface Marks<T extends object> {
  idAt: (doc: T, picked: string) => string | undefined;
  placeOf: (doc: T, id: string) => string | undefined;
}

/* What a page that is drawn with a document and a mark remembers of them, and the place to mark instead, where the
   document changed under the mark: `pick` is given only then.

   The page may be drawn with another's change and a mark of its own person at once: a change that arrives is held a
   moment before it is drawn, and a click in that moment marks a place of the document as it was still drawn. That
   mark is the person's, so it is kept, as the element that was drawn there, and never taken back to what was marked
   before it. */
export function markKept<T extends object>(
  kept: Marked<T>,
  doc: T,
  picked: string,
  marks: Marks<T>,
): { marked: Marked<T>; pick?: string } {
  const id = marks.idAt(doc, picked);
  const drawn = { marked: { id, doc, picked } };
  if (!kept.doc || kept.doc === doc) {
    return drawn;
  }
  const meant = kept.picked === picked ? kept.id : marks.idAt(kept.doc, picked);
  if (!meant || meant === id) {
    return drawn;
  }
  const place = marks.placeOf(doc, meant);
  return place && place !== picked ? { marked: { id: meant, doc, picked: place }, pick: place } : drawn;
}
