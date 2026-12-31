/* What keeps the timeline's tool from reading a document: its elements, each with a label, a begin and a whole row,
   and its connections, each from one element to another by their ids. A time that does not read is no fault here: the
   timeline draws what it can and lists it in the Problems. */
import {
  document,
  first,
  list,
  maybe,
  needed,
  number,
  object,
  text,
  not,
  type Fault,
} from '../../../../../core/platform/client/reading';
import { notesOf } from '../../../../../core/platform/client/reading-notes';

const whole = (value: unknown, path: string): Fault | undefined =>
  number(value, path) ?? (Number.isInteger(value) ? undefined : not(path, 'a whole number'));
const element = object((members, at) =>
  first(
    maybe(members.id, `${at}.id`, text),
    needed(members.label, `${at}.label`, text),
    needed(members.begin, `${at}.begin`, text),
    maybe(members.end, `${at}.end`, text),
    needed(members.row, `${at}.row`, whole),
    maybe(members.link, `${at}.link`, text),
  ),
);
const connection = object((members, at) =>
  first(
    maybe(members.id, `${at}.id`, text),
    needed(members.from, `${at}.from`, text),
    needed(members.to, `${at}.to`, text),
    maybe(members.label, `${at}.label`, text),
  ),
);

export const reads = document(doc =>
  first(
    maybe(doc.timeline, 'timeline', number),
    needed(doc.elements, 'elements', list(element)),
    maybe(doc.connections, 'connections', list(connection)),
    notesOf(doc),
  ),
);
