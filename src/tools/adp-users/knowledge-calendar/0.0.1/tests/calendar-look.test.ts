/* Where the entries of a calendar are drawn (client/layout.ts), which days a view shows (client/looking.ts), and what a
   drag makes of an entry (client/handling/dragging.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CalendarDocument } from '../document';
import { DAY, dayText, readDay } from '../disk/days';
import { type Occurrence, occurrencesIn, spanOf } from '../format/occurrences';
import { addEntry, detach, entryOf, putAll, putEntry, setEntire } from '../format/operations';
import { matches } from '../format/search';
import { drawnBetween, endedAt, movedTo } from '../client/handling/dragging';
import { blocksOf, rowOf } from '../client/layout';
import { daysShown, lookSaid, nextFree, stepped } from '../client/looking';
import { setEdge } from '../client/sheet/times';
import { nth, present } from '../../../../../core/platform/present';

const day = (text: string): number => present(readDay(text), text);
const MONDAY = day('2027-01-04');
const calendar = (
  ...entries: ReadonlyArray<readonly [title: string, start: string, end: string, repeats?: string]>
) => {
  const doc: CalendarDocument = { header: {}, intro: '', entries: [] };
  for (const [title, start, end, repeats] of entries) {
    const id = addEntry(doc, { ...present(spanOf({ start, end }), start), title, ...(repeats ? { repeats } : {}) });
    assert.ok(entryOf(doc, id));
  }
  return doc;
};
const inWeek = (doc: CalendarDocument): readonly Occurrence[] => occurrencesIn(doc.entries, MONDAY, MONDAY + 7);

test('entries that overlap stand beside each other, and those after them have all the room again', () => {
  const doc = calendar(
    ['One', '2027-01-04 09:00', '2027-01-04 11:00'],
    ['Two', '2027-01-04 10:00', '2027-01-04 12:00'],
    ['Three', '2027-01-04 11:00', '2027-01-04 11:30'],
    ['Alone', '2027-01-04 13:00', '2027-01-04 14:00'],
  );
  const blocks = blocksOf(inWeek(doc), MONDAY).map(({ one, column, columns }) => [one.entry.title, column, columns]);
  assert.deepEqual(blocks, [
    ['One', 0, 2],
    ['Two', 1, 2],
    ['Three', 0, 2],
    ['Alone', 0, 1],
  ]);
});

test('an entry through midnight shows its hours on both days, and one of days as one bar', () => {
  const doc = calendar(['Night', '2027-01-05 22:00', '2027-01-06 02:00'], ['Trip', '2027-01-08', '2027-01-12']);
  const [first, second] = [MONDAY + 1, MONDAY + 2].map(at => nth(blocksOf(inWeek(doc), at), 0));
  assert.deepEqual([first?.from, first?.to, second?.from, second?.to], [22 * 60, DAY, 0, 120]);
  const trip = present(
    rowOf(inWeek(doc), MONDAY, 7).placed.find(one => one.one.entry.title === 'Trip'),
    'the trip',
  );
  assert.deepEqual([trip.from, trip.to, trip.before, trip.after], [4, 7, false, true]);
});

test('a day with more than there is room for says how many more, and shows the one that is named', () => {
  const titles = ['One', 'Two', 'Three', 'Four'];
  const doc = calendar(...titles.map((title, at) => [title, `2027-01-04 1${at}:00`, `2027-01-04 1${at}:30`] as const));
  const row = rowOf(inWeek(doc), MONDAY, 7, 3);
  assert.equal(row.more[0], 2);
  assert.deepEqual(
    row.placed.map(one => one.one.entry.title),
    ['One', 'Two'],
  );
  const named = rowOf(inWeek(doc), MONDAY, 7, 3, nth(doc.entries, 3).id);
  assert.equal(nth(named.placed, 0).one.entry.title, 'Four');
});

test('a view shows its days, with the week from the day it starts on, and goes on to the next', () => {
  const look = { view: 'month', day: day('2027-01-31') } as const;
  const days = (starts: number): string[] => {
    const { from, to } = daysShown(look, starts);
    return [dayText(from), dayText(to - 1)];
  };
  assert.deepEqual(days(0), ['2026-12-28', '2027-01-31']);
  assert.deepEqual(days(6), ['2026-12-27', '2027-02-06']);
  assert.equal(dayText(stepped(look, 1).day), '2027-02-28', 'the end of a shorter month');
  assert.equal(lookSaid({ view: 'week', day: day('2027-01-01') }, 0), '28 December 2026 to 3 January 2027');
  assert.equal(nextFree({ view: 'week', day: MONDAY }, 0, { day: MONDAY, minute: 615 }), MONDAY * DAY + 11 * 60);
  assert.equal(nextFree({ view: 'week', day: MONDAY }, 0, { day: MONDAY - 9, minute: 0 }), MONDAY * DAY + 9 * 60);
});

test('a drag keeps the time over days, goes by the quarter of an hour over hours, and makes a day of what is let go above them', () => {
  const span = present(spanOf({ start: '2027-01-04 09:00', end: '2027-01-04 10:30' }), 'a span');
  const moved = movedTo(span, { day: MONDAY, strip: false }, { day: MONDAY + 2, strip: false });
  assert.equal(moved.start - span.start, 2 * DAY);
  const later = movedTo(
    span,
    { day: MONDAY, minute: 545, strip: false },
    { day: MONDAY + 1, minute: 611, strip: false },
  );
  assert.deepEqual([later.start, later.end], [(MONDAY + 1) * DAY + 600 + 0, (MONDAY + 1) * DAY + 690]);
  assert.ok(movedTo(span, { day: MONDAY, minute: 545, strip: false }, { day: MONDAY, strip: true }).entire);
  const least = endedAt(span, { day: MONDAY, minute: 630, strip: false }, { day: MONDAY, minute: 60, strip: false });
  assert.equal(least.end - least.start, 15);
  assert.deepEqual(drawnBetween({ day: MONDAY + 3, strip: false }, { day: MONDAY, strip: false }), {
    start: MONDAY * DAY,
    end: (MONDAY + 4) * DAY,
    entire: true,
  });
});

test('one time of an entry that recurs becomes an entry of its own, and moving every one moves its weekdays', () => {
  const doc = calendar(['Weekly', '2027-01-04 09:00', '2027-01-04 10:00', 'weekly on Monday, Thursday']);
  const { id } = nth(doc.entries, 0);
  const one = nth(inWeek(doc), 1);
  const alone = detach(doc, id, one.day, { start: one.start + DAY, end: one.end + DAY, entire: false });
  assert.deepEqual(entryOf(doc, id)?.skips, ['2027-01-07']);
  assert.equal(entryOf(doc, alone)?.start, '2027-01-08 09:00');
  assert.equal(entryOf(doc, alone)?.repeats, undefined);
  putAll(doc, id, one, { start: one.start + DAY, end: one.end + DAY, entire: false });
  assert.equal(entryOf(doc, id)?.repeats, 'weekly on Tuesday, Friday');
  assert.equal(entryOf(doc, id)?.start, '2027-01-05 09:00');
});

test('a start that is typed keeps the length, an end before it moves the start, and a year half typed changes nothing', () => {
  const doc = calendar(['Audit', '2027-01-04', '2027-01-06']);
  const entry = nth(doc.entries, 0);
  setEdge(doc, entry.id, 'start', '0002-01-10');
  assert.equal(entry.start, '2027-01-04');
  setEdge(doc, entry.id, 'start', '2027-01-10');
  assert.deepEqual([entry.start, entry.end], ['2027-01-10', '2027-01-12']);
  setEdge(doc, entry.id, 'end', '2027-01-09');
  assert.deepEqual([entry.start, entry.end], ['2027-01-07', '2027-01-09']);
  setEntire(doc, entry.id, false);
  assert.deepEqual([entry.start, entry.end], ['2027-01-07 09:00', '2027-01-09 10:00']);
  putEntry(doc, entry.id, present(spanOf({ start: '2027-01-07', end: '2027-01-07' }), 'a span'));
  assert.deepEqual([entry.start, entry.end], ['2027-01-07', '2027-01-07']);
});

test('a search finds the words of an entry wherever they are, and its tags', () => {
  const entry = { id: 'a', title: 'Site visit', start: '', end: '', text: 'Bring boots.', tags: ['field work'] };
  assert.ok(matches(entry, ''));
  assert.ok(matches(entry, 'BOOTS visit'));
  assert.ok(matches(entry, '#field'));
  assert.ok(!matches(entry, 'visit shoes'));
});
