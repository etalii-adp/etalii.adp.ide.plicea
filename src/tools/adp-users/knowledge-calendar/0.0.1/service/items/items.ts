/* The entries of a calendar as Link lists them (src/core/platform/service/items.ts): each by its id and its title. */
import { type ItemsForm, namedLists } from '../../../../../../core/platform/service/items';
import type { CalendarDocument } from '../../document';
import { ID, readCalendar, writeCalendar } from '../../disk/file';

export const items: ItemsForm<CalendarDocument> = namedLists<CalendarDocument>(
  [{ list: 'entries', sort: 'e', name: 'title' }],
  { read: readCalendar, write: writeCalendar, accepts: id => ID.test(id) },
);
