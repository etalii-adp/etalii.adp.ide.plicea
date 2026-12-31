/* What keeps the technology radar's tool from reading a document: its trends, each with a name, how far along the curve
   it is and how long it has to go. A trend beyond the ends of the curve is no fault here: it is listed in the Problems
   (service/checks). */
import {
  document,
  first,
  list,
  maybe,
  needed,
  number,
  object,
  text,
} from '../../../../../core/platform/client/reading';
import { notesOf } from '../../../../../core/platform/client/reading-notes';

const trend = object((members, at) =>
  first(
    maybe(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    needed(members.at, `${at}.at`, number),
    needed(members.plateau, `${at}.plateau`, text),
    maybe(members.note, `${at}.note`, text),
    maybe(members.link, `${at}.link`, text),
  ),
);

export const reads = document(doc => first(needed(doc.trends, 'trends', list(trend)), notesOf(doc)));
