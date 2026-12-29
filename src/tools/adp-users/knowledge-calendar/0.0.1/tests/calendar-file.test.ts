/* The file of a calendar (project-format.md, section 19.3): Markdown with a header that reads back as it was, keeps
   what a person wrote by hand, and gives every entry an id. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { form } from '../disk/disk';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { readCalendar, writeCalendar } from '../disk/file';
import { findingsOf } from '../format/findings';
import { ICONS } from '../format/icons';
import { putEntry, setSaid } from '../format/operations';
import { spanOf } from '../format/occurrences';
import { checks } from '../service/checks/checks';
import { items } from '../service/items/items';
import { isShortGuid } from '../../../../../core/platform/ids';
import { nth, present } from '../../../../../core/platform/present';
import { ICONS as KNOWN } from '../../../../ide/ide-symbols/0.0.1/client/icons';
import { libraryIcons } from '../../../../ide/ide-symbols/0.0.1/service/icon-library';

const ATLAS = 'examples/atlas-platform/documentation/operations-calendar.xcl';
const BY_HAND = `---
# who keeps it
title: Shifts   # as on the wall
owner: Control room
---

Who is where.

## Early shift
* Start: 2027-01-04T06:00
- end: 2027-01-04 14:00
- repeats: Weekly on mon, tue
- color: blue
- room: 2.14

Bring the \`keys\`.

### Handover

\\## not a heading

## Leave
- start: 2027-01-05
`;

test('a calendar is written as Markdown with a header, and read back as it was', () => {
  for (const doc of [newExampleFile('Team'), newEmptyFile(), form.empty()]) {
    const text = form.text.write(doc);
    assert.match(text, /^---\ntitle: .+\n(.+\n)*---\n/);
    assert.deepEqual(form.text.read(text), doc);
  }
  assert.match(
    form.text.write(newExampleFile()),
    /\n## Week start\n\n- id: [0-9a-z]{25}\n- start: \d{4}-\d\d-\d\d 09:00\n/,
  );
});

test('what a person wrote by hand is read, and stays as they wrote it but where it is changed', () => {
  const doc = readCalendar(BY_HAND);
  assert.deepEqual(doc.header, { title: 'Shifts', owner: 'Control room' });
  assert.equal(doc.intro, 'Who is where.');
  const [early, leave] = [nth(doc.entries, 0), nth(doc.entries, 1)];
  assert.equal(early.start, '2027-01-04 06:00');
  assert.equal(early.colour, 'blue');
  assert.deepEqual(early.extra, { room: '2.14' });
  assert.equal(early.text, 'Bring the `keys`.\n\n### Handover\n\n## not a heading');
  assert.deepEqual([leave.start, leave.end], ['2027-01-05', '2027-01-05']);
  assert.ok(isShortGuid(early.id) && isShortGuid(leave.id));
  assert.deepEqual(readCalendar(BY_HAND), doc, 'the ids are the same each time');

  const kept = writeCalendar(doc, BY_HAND);
  assert.match(kept, /title: Shifts {3}# as on the wall/);
  assert.deepEqual(readCalendar(kept), doc);
  setSaid(doc, leave.id, 'title', 'Holiday');
  const next = writeCalendar(doc, kept);
  const changed = next.split('\n').filter(line => !kept.split('\n').includes(line));
  assert.deepEqual(changed, ['## Holiday'], 'one title is one line');
});

test('a file with the line ends of Windows keeps them', () => {
  const text = form.text.write(newExampleFile()).replaceAll('\n', '\r\n');
  assert.equal(writeCalendar(readCalendar(text), text), text);
});

test('an entry that was copied with its id gets one of its own', () => {
  const doc = newExampleFile();
  const entry = nth(doc.entries, 0);
  const again = readCalendar(writeCalendar({ ...doc, entries: [entry, entry] }));
  assert.equal(nth(again.entries, 0).id, entry.id);
  assert.notEqual(nth(again.entries, 1).id, entry.id);
});

test('a header that does not end or cannot be read is said in words', () => {
  assert.throws(() => readCalendar('---\ntitle: A\n\n## B\n'), /does not end/);
  assert.throws(() => readCalendar('---\ntitle: [A\n---\n'), /header cannot be read/);
});

test('the service finds entries that say no time, and nothing in a new calendar or the example of Atlas', async () => {
  const found = (text: string) => checks({ text, document: form.text.read(text) });
  assert.deepEqual(await found(form.text.write(newExampleFile())), []);
  assert.deepEqual(await found(readFileSync(ATLAS, 'utf8')), []);
  const wrong = [
    ['2027-02-30', '2027-03-01', '', /starts on "2027-02-30"/],
    ['2027-02-03', '2027-02-01', '', /ends before it starts/],
    ['2027-02-03', '2027-02-04 10:00', '', /start or its end alone/],
    ['2027-02-03', '2027-02-04', 'now and then', /not understood/],
    ['2027-02-03', '2027-02-04', 'daily until 2027-01-01', /stops recurring/],
  ] as const;
  for (const [start, end, repeats, says] of wrong) {
    const doc = readCalendar(`## A\n- start: ${start}\n- end: ${end}\n- repeats: ${repeats}\n`);
    assert.match(findingsOf(doc)[0]?.message ?? '', says);
  }
});

test('an entry is listed to link by its id, and takes another id and name', () => {
  const doc = readCalendar(readFileSync(ATLAS, 'utf8'));
  const first = nth(doc.entries, 0);
  assert.equal(items.items(doc).length, doc.entries.length);
  const fresh = '1kfa0c9s8x7d6e5r4t3y2u1i0';
  const next = present(items.update(doc, { key: first.id, newId: fresh, name: 'Other' }), 'the calendar');
  assert.ok(!items.write(next).includes(first.id));
  assert.equal(nth(next.entries, 0).title, 'Other');
});

test('an entry keeps its length and its weekdays go along where it is moved', () => {
  const doc = readCalendar(BY_HAND);
  const { id } = nth(doc.entries, 0);
  const span = present(spanOf(nth(doc.entries, 0)), 'its time');
  putEntry(doc, id, { ...span, start: span.start + 1440, end: span.end + 1440 });
  assert.equal(nth(doc.entries, 0).start, '2027-01-05 06:00');
  assert.equal(nth(doc.entries, 0).repeats, 'weekly on Tuesday, Wednesday');
});

test('every icon an entry is offered is one of the IDE', () => {
  for (const [name] of ICONS) {
    assert.ok(Object.hasOwn(KNOWN, name) || Object.hasOwn(libraryIcons, name), name);
  }
});
