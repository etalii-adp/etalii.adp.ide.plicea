/* When an entry is, as the fields of the Properties have it: a date, or a date and a time, each told at every digit
   that is typed. */
import type { CalendarDocument } from '../../document';
import { DAY, dayText, momentText, readMoment } from '../../disk/days';
import { type Entry, spanOf } from '../../format/occurrences';
import { entryOf, putEntry } from '../../format/operations';

/** What a field of the browser holds for a moment: a date and a time have a T between them there. */
export function fieldOf(entry: Entry, edge: 'start' | 'end'): string {
  const span = spanOf(entry);
  if (!span) {
    return '';
  }
  return span.entire
    ? dayText((edge === 'start' ? span.start : span.end - DAY) / DAY)
    : momentText(span[edge]).replace(' ', 'T');
}
/* the moment a field says, where all of it is typed: a year that is half typed is told as 0002 */
function momentIn(text: string): number | undefined {
  const read = Number(text.slice(0, 4)) < 1000 ? undefined : readMoment(text.replace('T', ' '));
  return read && read.day * DAY + (read.minute ?? 0);
}
/** Whether a field says a moment yet. */
export const isMoment = (text: string): boolean => momentIn(text) !== undefined;

/** Has an entry start at another moment, as long as it was, or end at another one: where it would end before it
    starts, it starts earlier. */
export function setEdge(doc: CalendarDocument, id: string, edge: 'start' | 'end', text: string): string {
  const entry = entryOf(doc, id);
  const said = momentIn(text);
  if (!entry || said === undefined) {
    return '';
  }
  /* an entry whose time is not understood gets one here */
  const entire = !text.includes('T');
  const span = spanOf(entry) ?? { start: said, end: said + (entire ? DAY : 60), entire };
  const length = span.end - span.start;
  if (edge === 'start') {
    return putEntry(doc, id, { start: said, end: said + length, entire: span.entire });
  }
  const end = span.entire ? said + DAY : said;
  return putEntry(doc, id, { start: end > span.start ? span.start : end - length, end, entire: span.entire });
}
