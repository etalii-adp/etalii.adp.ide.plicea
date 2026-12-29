/* What keeps the calendar's tool from reading a document: its header, the text before its entries and its entries, each
   with an id, a title, a start and an end. What an entry says of its time is found apart (format/findings.ts), as the
   tool shows the others meanwhile. */
import {
  document,
  first,
  isObject,
  list,
  maybe,
  needed,
  not,
  object,
  text,
} from '../../../../../core/platform/client/reading';

const entry = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.title, `${at}.title`, text),
    needed(members.start, `${at}.start`, text),
    needed(members.end, `${at}.end`, text),
    maybe(members.repeats, `${at}.repeats`, text),
    maybe(members.skips, `${at}.skips`, list(text)),
    maybe(members.colour, `${at}.colour`, text),
    maybe(members.icon, `${at}.icon`, text),
    maybe(members.tags, `${at}.tags`, list(text)),
    maybe(members.link, `${at}.link`, text),
    maybe(members.text, `${at}.text`, text),
  ),
);

export const reads = document(doc =>
  first(
    needed(doc.header, 'header', (value, path) => (isObject(value) ? undefined : not(path, 'a header'))),
    needed(doc.intro, 'intro', text),
    needed(doc.entries, 'entries', list(entry)),
  ),
);
