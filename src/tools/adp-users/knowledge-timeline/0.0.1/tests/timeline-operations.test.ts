/* What is done to a timeline (format/operations.ts, format/times.ts), as ADP's timeline diagram does it on every host
   (etalii.adp's timeline.md): times read at face value, a drag that keeps a date a date, a resize that stops at the
   other edge, an element added after or below another and related from it, a removal that takes its connections, the
   arrangement of the rows, and what is wrong in the order every host says it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TimelineDocument } from '../document';
import {
  addAfter,
  addBelow,
  addRelated,
  elementAt,
  giveIds,
  moveBy,
  needsIds,
  relate,
  removeAll,
  resize,
  SELF,
} from '../format/operations';
import { arrange, findingsOf } from '../format/arrange-and-check';
import { DAY, dateText, lasting, readTime, timeName } from '../format/times';
import { laidOut, ticks } from '../client/layout';
import { userTools } from '../../../../../core/loader/set';
import { nth, present } from '../../../../../core/platform/present';

/* what keeps each tool of the user portal from reading a document, by its kind */
const READS = userTools().reads;

const START = (): TimelineDocument => ({
  timeline: 1,
  elements: [
    { id: 'discovery', label: 'Discovery', begin: '2025-04-27', end: '2025-06-05', row: 1 },
    { id: 'launch', label: 'Launch', begin: '2025-12-04', row: 0 },
    { id: 'standup', label: 'Stand-up', begin: '2025-05-02T09:00:00', end: '2025-05-02T09:15:00', row: 2 },
  ],
  connections: [{ id: 'c1', from: 'discovery', to: 'launch', label: 'informs' }],
});

test('a time is read at face value, at offset zero, in the forms every host reads; a day that does not exist is none', () => {
  assert.equal(readTime('2026-01-05'), Date.UTC(2026, 0, 5));
  assert.equal(readTime(' 2026-01-05T14:30:00 '), Date.UTC(2026, 0, 5, 14, 30));
  assert.equal(readTime('2026-03'), Date.UTC(2026, 2, 1));
  assert.equal(readTime('July 5, 2026'), Date.UTC(2026, 6, 5));
  assert.equal(readTime('2026/07/01'), Date.UTC(2026, 6, 1));
  assert.equal(readTime('2026-02-30'), undefined);
  /* a year before the common era is written with a minus, and counted without a gap over the turn of the era */
  const caesar = present(readTime('-0045-01-01'), 'caesar');
  assert.equal(new Date(caesar).getUTCFullYear(), -44);
  assert.equal(dateText(caesar), '-0045-01-01');
  assert.equal(timeName('-0045-01-01'), '1 Jan 45 BCE');
  assert.equal(
    Math.round((present(readTime('0001-01-01'), 'one') - present(readTime('-0001-01-01'), 'before')) / DAY),
    366,
  );
  assert.equal(readTime(''), undefined);
  assert.equal(lasting('2026-01-01', '2026-01-15'), '14 days');
  assert.equal(lasting('2026-01-01', undefined), 'A moment');
});

test('a drag moves an element by whole days and rows, keeping how long it lasts and the form of its times', () => {
  const doc = START();
  moveBy(nth(doc.elements, 0), 2.6 * DAY, 1);
  assert.deepEqual(doc.elements[0], {
    id: 'discovery',
    label: 'Discovery',
    begin: '2025-04-30',
    end: '2025-06-08',
    row: 2,
  });
  /* a moment gains no end from a drag; a time of day moves by whole seconds */
  moveBy(nth(doc.elements, 1), -DAY, -3);
  assert.deepEqual(doc.elements[1], { id: 'launch', label: 'Launch', begin: '2025-12-03', row: -3 });
  moveBy(nth(doc.elements, 2), 90_400, 0);
  assert.equal(nth(doc.elements, 2).begin, '2025-05-02T09:01:30');
  assert.equal(nth(doc.elements, 2).end, '2025-05-02T09:16:30');
});

test('a resized edge moves alone, and stops at the other edge rather than crossing it', () => {
  const doc = START();
  resize(nth(doc.elements, 0), 'end', Date.UTC(2025, 6, 1, 13));
  assert.equal(nth(doc.elements, 0).end, '2025-07-02');
  resize(nth(doc.elements, 0), 'begin', Date.UTC(2025, 8, 1));
  assert.equal(nth(doc.elements, 0).begin, '2025-07-02', 'the begin stops at the end');
  resize(nth(doc.elements, 1), 'end', Date.UTC(2026, 0, 1));
  assert.equal(nth(doc.elements, 1).end, undefined, 'a moment has no end to resize');
});

test('an element added after or below another is related from it; a relation to itself is refused', () => {
  const doc = START();
  const after = elementAt(doc, addAfter(doc, 0));
  assert.deepEqual(
    { ...doc.elements[after], id: '' },
    { id: '', label: 'New element', begin: '2025-06-11', end: '2025-06-25', row: 1 },
  );
  const below = elementAt(doc, addBelow(doc, 0));
  assert.deepEqual(
    [nth(doc.elements, below).begin, nth(doc.elements, below).end, nth(doc.elements, below).row],
    ['2025-04-27', '2025-05-11', 2],
  );
  const ids = doc.elements.map(one => one.id);
  assert.deepEqual(
    present(doc.connections, 'doc.connections')
      .slice(1)
      .map(one => [one.from, one.to]),
    [
      ['discovery', ids[after]],
      ['discovery', ids[below]],
    ],
  );
  assert.throws(() => relate(doc, 1, 1), new RegExp(SELF));
  /* let go on the empty timeline from an element's begin: the new one leads to it */
  const made = elementAt(doc, addRelated(doc, 1, Date.UTC(2025, 10, 3, 17), 4, true));
  assert.deepEqual([nth(doc.elements, made).begin, nth(doc.elements, made).row], ['2025-11-03', 4]);
  assert.deepEqual(
    [
      present(present(doc.connections, 'doc.connections').at(-1), "present(doc.connections, 'doc.connections').at(-1)")
        .from,
      present(present(doc.connections, 'doc.connections').at(-1), "present(doc.connections, 'doc.connections').at(-1)")
        .to,
    ],
    [nth(doc.elements, made).id, 'launch'],
  );
});

test('an element is taken away with every connection to it or from it', () => {
  const doc = START();
  relate(doc, 2, 1);
  removeAll(doc, ['e.1']);
  assert.deepEqual(
    doc.elements.map(one => one.id),
    ['discovery', 'standup'],
  );
  assert.deepEqual(doc.connections, []);
});

test('arranging puts elements on as few rows as their times allow and changes no time', () => {
  const doc: TimelineDocument = {
    elements: [
      { id: 'a', label: 'A', begin: '2026-01-01', end: '2026-02-01', row: 5 },
      { id: 'b', label: 'B', begin: '2026-03-01', end: '2026-04-01', row: 9 },
      { id: 'c', label: 'C', begin: '2026-01-15', end: '2026-03-15', row: 2 },
    ],
  };
  const times = doc.elements.map(one => [one.begin, one.end]);
  arrange(doc);
  assert.deepEqual(
    doc.elements.map(one => one.row),
    [0, 0, 1],
  );
  assert.deepEqual(
    doc.elements.map(one => [one.begin, one.end]),
    times,
  );
});

test('what is wrong is said in the order every host says it, and an element without an id gets one', () => {
  const doc: TimelineDocument = {
    elements: [
      { label: 'Nameless', begin: '2026-01-01', row: 0 },
      { id: 'x', label: 'Odd', begin: 'soon', end: '2026-01-01T10:00:00', row: 0 },
      { id: 'x', label: 'Twice', begin: '2026-03-01', end: '2026-02-01', row: 1 },
    ],
    connections: [{ id: 'c', from: 'x', to: 'gone' }],
  };
  assert.deepEqual(
    findingsOf(doc).map(finding => [finding.element, finding.message]),
    [
      ['e.0', "'Nameless' has no id, so nothing can connect to it."],
      ['e.2', "The id 'x' is declared more than once, which makes every reference to it ambiguous."],
      ['e.1', "'Odd' begins at 'soon', which is not a time this timeline can read."],
      [
        'e.1',
        "'Odd' mixes a date and a date with a time of day; begin and end must both be dates, or both carry a time.",
      ],
      ['e.2', "'Twice' ends before it begins."],
      ['c.0', "A connection names 'gone', and no element with that id is on this timeline."],
    ],
  );
  assert.ok(needsIds(doc));
  giveIds(doc);
  assert.ok(!needsIds(doc));
  assert.equal(nth(doc.elements, 1).id, 'x', 'the first holder of an id keeps it');
});

test('the scale is fitted once and kept; the ruler says round times as often as there is room for', () => {
  const doc = START();
  const first = laidOut('fit-test', doc);
  doc.elements.push({ id: 'far', label: 'Far', begin: '2030-01-01', row: 0 });
  const after = laidOut('fit-test', doc);
  assert.equal(after.per, first.per, 'an edit does not rescale the timeline');
  assert.ok(after.width > first.width);
  /* an empty timeline starts at today, never at 1970 */
  const empty = laidOut('empty-test', { elements: [] });
  assert.ok(empty.origin > Date.UTC(2020, 0, 1));
  const months = ticks(Date.UTC(2026, 0, 10), Date.UTC(2026, 6, 10), 100 / (30 * DAY));
  assert.deepEqual(
    months.map(tick => tick.label),
    ['Feb 2026', 'Mar 2026', 'Apr 2026', 'May 2026', 'Jun 2026', 'Jul 2026'],
  );
  /* millennia are said on round years as they are named, on both sides of the turn of the era */
  const ages = ticks(present(readTime('-2100-01-01'), 'from'), Date.UTC(2100, 0, 1), 100 / (500 * 365.25 * DAY));
  assert.deepEqual(
    ages.map(tick => tick.label),
    ['2000 BCE', '1500 BCE', '1000 BCE', '500 BCE', '1', '500', '1000', '1500', '2000'],
  );
  const years = ticks(Date.UTC(2025, 5, 1), Date.UTC(2029, 5, 1), 100 / (365 * DAY));
  assert.deepEqual(
    years.map(tick => [tick.label, tick.year]),
    [
      ['2026', true],
      ['2027', true],
      ['2028', true],
      ['2029', true],
    ],
  );
});

test('the tool reads a timeline with elements and connections, and refuses one whose row is not whole', () => {
  const reads = present(READS['knowledge-timeline'], "READS['knowledge-timeline']");
  assert.equal(reads(START()), undefined);
  assert.match(
    present(
      reads({ elements: [{ label: 'A', begin: '2026-01-01', row: 1.5 }] }),
      "reads({ elements: [{ label: 'A', begin: '2026-01-01', row...",
    ),
    /row is not a whole number/,
  );
  assert.match(
    present(
      reads({ elements: [], connections: [{ from: 'a' }] }),
      "reads({ elements: [], connections: [{ from: 'a' }] })",
    ),
    /connections\[0\]\.to is missing/,
  );
});
