/* The file of a calendar: one `<name>.xcl` of Markdown with a header (file.ts); what it is, its level says. */
import type { DiskForm, TextForm } from '../../../../../core/platform/disk';
import type { CalendarDocument } from '../document';
import { emptyCalendar, readCalendar, writeCalendar } from './file';

const text: TextForm<CalendarDocument> = {
  read: readCalendar,
  write: writeCalendar,
  shared: (_identity, doc) => writeCalendar(doc),
};
export const form = {
  /* an .xcl says nothing of what identifies it, so there is nothing here to read that from */
  read: () => ({ error: 'A calendar does not say what identifies it: its level does.' }),
  write: (_identity, doc) => writeCalendar(doc),
  empty: emptyCalendar,
  text,
} satisfies DiskForm<CalendarDocument>;
