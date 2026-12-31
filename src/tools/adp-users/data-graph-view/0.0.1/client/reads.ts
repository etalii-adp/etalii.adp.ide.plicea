/* What keeps the graph view's tool from reading a document: its query, a text, and where nodes were moved to. A query
   that is none is no fault here: the view says what is wrong with it, and so do the Problems (service/checks). */
import { notesOf } from '../../../../../core/platform/client/reading-notes';
import { document, first, maybe, needed, number, object, text } from '../../../../../core/platform/client/reading';

const place = object((members, at) =>
  first(needed(members.x, `${at}.x`, number), needed(members.y, `${at}.y`, number)),
);
const places = object((members, at) =>
  first(...Object.entries(members).map(([id, value]) => place(value, `${at}.${id}`))),
);

export const reads = document(doc =>
  first(
    needed(doc.query, 'query', text),
    maybe(doc.layout, 'layout', text),
    maybe(doc.places, 'places', places),
    notesOf(doc),
  ),
);
