/* What keeps the hype cycle graph's tool from reading a document: its trends, each with a name, its months, a row and
   how many phases it shows, its triggers and its influences. An influence of a trend that is not there, or phases that
   end in another order, is no fault here: it is listed in the Problems (service/checks). */
import {
  document,
  first,
  list,
  maybe,
  needed,
  not,
  number,
  object,
  text,
  type Fault,
} from '../../../../../core/platform/client/reading';
import { notesOf } from '../../../../../core/platform/client/reading-notes';
import { isMonth } from '../format/months';

/* a month, as "2027-03": the diagram places everything by it, so one that does not read has no place */
const month = (value: unknown, path: string): Fault | undefined =>
  typeof value === 'string' && isMonth(value) ? undefined : not(path, 'a month, as "2027-03"');

const trend = object((members, at) =>
  first(
    maybe(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    needed(members.start, `${at}.start`, month),
    needed(members.stop, `${at}.stop`, month),
    needed(members.row, `${at}.row`, number),
    needed(members.phases, `${at}.phases`, number),
    maybe(members.peakEnd, `${at}.peakEnd`, month),
    maybe(members.troughEnd, `${at}.troughEnd`, month),
    maybe(members.slopeEnd, `${at}.slopeEnd`, month),
    maybe(members.tags, `${at}.tags`, list(text)),
    maybe(members.description, `${at}.description`, text),
    maybe(members.link, `${at}.link`, text),
  ),
);
const trigger = object((members, at) =>
  first(
    maybe(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    needed(members.at, `${at}.at`, month),
    needed(members.row, `${at}.row`, number),
    maybe(members.link, `${at}.link`, text),
  ),
);
const influence = object((members, at) =>
  first(
    maybe(members.trend, `${at}.trend`, number),
    maybe(members.trigger, `${at}.trigger`, number),
    needed(members.to, `${at}.to`, number),
  ),
);

export const reads = document(doc =>
  first(
    needed(doc.trends, 'trends', list(trend)),
    needed(doc.triggers, 'triggers', list(trigger)),
    needed(doc.influences, 'influences', list(influence)),
    notesOf(doc),
  ),
);
