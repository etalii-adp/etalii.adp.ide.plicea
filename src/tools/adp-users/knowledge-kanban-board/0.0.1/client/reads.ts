/* What keeps the tool from reading a Kanban board: its columns, its swimlanes and its items, each a list that is there,
   and each of them with what it needs. */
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
import { COLORS } from '../disk/values';

const place = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.name, `${at}.name`, text),
    maybe(members.color, `${at}.color`, oneOf(...COLORS)),
    maybe(members.limit, `${at}.limit`, number),
  ),
);
const item = object((members, at) =>
  first(
    needed(members.id, `${at}.id`, text),
    needed(members.title, `${at}.title`, text),
    needed(members.column, `${at}.column`, text),
    maybe(members.lane, `${at}.lane`, text),
    maybe(members.text, `${at}.text`, text),
    maybe(members.assignee, `${at}.assignee`, text),
    maybe(members.tags, `${at}.tags`, list(text)),
    maybe(members.color, `${at}.color`, oneOf(...COLORS)),
    maybe(members.link, `${at}.link`, text),
  ),
);

export const reads = document(doc =>
  first(
    needed(doc.columns, 'columns', list(place)),
    needed(doc.lanes, 'lanes', list(place)),
    needed(doc.items, 'items', list(item)),
  ),
);
