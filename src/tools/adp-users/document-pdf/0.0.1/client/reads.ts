/* What keeps the PDF document's tool from reading a document: the PDF file it names, and its passages, each with an id, a
   name, the page it is on, what it says and what it is. */
import {
  document,
  first,
  list,
  maybe,
  needed,
  number,
  object,
  oneOf,
  text,
} from '../../../../../core/platform/client/reading';
import { PASSAGE_KINDS } from '../document';

const passage = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    needed(members.page, `${at}.page`, number),
    needed(members.quote, `${at}.quote`, text),
    maybe(members.before, `${at}.before`, text),
    maybe(members.after, `${at}.after`, text),
    needed(members.kind, `${at}.kind`, oneOf(...PASSAGE_KINDS)),
  ),
);

export const reads = document(doc =>
  first(needed(doc.pdf, 'pdf', text), needed(doc.passages, 'passages', list(passage))),
);
