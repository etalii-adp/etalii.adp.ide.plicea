/* What keeps the organization structure's tool from reading a document: its units, each with an id, a name and a type,
   and maybe the unit it belongs to, and its lines, each naming its two units by their ids and saying what it is. */
import {
  document,
  first,
  flag,
  list,
  maybe,
  needed,
  object,
  oneOf,
  text,
} from '../../../../../core/platform/client/reading';
import { notesOf } from '../../../../../core/platform/client/reading-notes';
import { LINE_TYPE_NAMES, UNIT_TYPES } from '../format/operations';

const TYPE = oneOf(...UNIT_TYPES);
const LINE = oneOf(...LINE_TYPE_NAMES);
const unit = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    needed(members.type, `${at}.type`, TYPE),
    maybe(members.parent, `${at}.parent`, text),
    maybe(members.lead, `${at}.lead`, text),
    maybe(members.role, `${at}.role`, text),
    maybe(members.about, `${at}.about`, text),
    maybe(members.link, `${at}.link`, text),
    maybe(members.folded, `${at}.folded`, flag),
  ),
);
const line = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.from, `${at}.from`, text),
    needed(members.to, `${at}.to`, text),
    needed(members.type, `${at}.type`, LINE),
    maybe(members.label, `${at}.label`, text),
  ),
);

export const reads = document(doc =>
  first(needed(doc.units, 'units', list(unit)), needed(doc.lines, 'lines', list(line)), notesOf(doc)),
);
