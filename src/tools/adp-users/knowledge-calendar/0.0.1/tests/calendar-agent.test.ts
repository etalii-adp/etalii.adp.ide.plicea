/* What the calendar offers the agent (service/agent/agent.ts): the calendar in words, and functions that each answer a
   new document, leave the one they were given as it was, and refuse what is not what they say it is. And a calendar as
   a collaboration shares it (service/collaborate/collaborate.ts): each entry a part of its own. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CalendarDocument } from '../document';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { findingsOf } from '../format/findings';
import { agent } from '../service/agent/agent';
import { docOf, isCalendar, partsOf } from '../service/collaborate/collaborate';
import { nth, present } from '../../../../../core/platform/present';

const run = (doc: CalendarDocument, name: string, args: Record<string, unknown>) =>
  present(
    agent.functions.find(fn => fn.name === name),
    name,
  ).run(doc, args);
const changed = (doc: CalendarDocument, name: string, args: Record<string, unknown>): CalendarDocument =>
  present(run(doc, name, args).document, 'its document');

const weekly = {
  title: 'Stand-up',
  start: '2027-01-04 09:15',
  end: '2027-01-04 09:30',
  repeats: 'weekly on Monday, Wednesday',
  colour: 'blue',
  tags: ['team'],
};

test('the agent reads a calendar in words, and what is new holds nothing wrong', () => {
  const doc = newExampleFile('Plans');
  assert.deepEqual(agent.read(agent.write(doc)), doc);
  const said = agent.describe(doc);
  assert.match(said, /Calendar "Plans"/);
  assert.match(said, /"Week start" \(id \w{25}\)/);
  assert.deepEqual(findingsOf(doc), []);
});

test('the agent adds an entry that recurs, finds the times it is there, and the calendar it was given stays', () => {
  const doc = newEmptyFile();
  const next = changed(doc, 'add_entry', weekly);
  assert.equal(doc.entries.length, 0);
  const found = run(next, 'find_entries', { from: '2027-01-04', to: '2027-01-13', tag: 'team' });
  assert.equal(found.document, undefined);
  assert.match(found.said, /^4 from 2027-01-04 to 2027-01-13:/);
  assert.match(run(next, 'find_entries', { words: 'nothing like it' }).said, /^0 entries/);
});

test('the agent moves an entry, leaves one time of it out, and takes it away', () => {
  let doc = changed(newEmptyFile(), 'add_entry', weekly);
  doc = changed(doc, 'change_entry', { entry: 'Stand-up', start: '2027-01-05 10:00' });
  assert.deepEqual(
    [nth(doc.entries, 0).end, nth(doc.entries, 0).repeats],
    ['2027-01-05 10:15', 'weekly on Tuesday, Thursday'],
  );
  doc = changed(doc, 'skip_occurrence', { entry: 'Stand-up', day: '2027-01-07', move_to: '2027-01-08 11:00' });
  assert.deepEqual(nth(doc.entries, 0).skips, ['2027-01-07']);
  assert.deepEqual([nth(doc.entries, 1).start, nth(doc.entries, 1).end], ['2027-01-08 11:00', '2027-01-08 11:15']);
  assert.throws(() => run(doc, 'skip_occurrence', { entry: nth(doc.entries, 0).id, day: '2027-01-06' }), /nearest/);
  assert.equal(changed(doc, 'remove_entry', { entry: nth(doc.entries, 0).id }).entries.length, 1);
});

test('the agent is refused what is not what a function says it takes', () => {
  const doc = newEmptyFile();
  for (const wrong of [
    { title: '' },
    { start: 'tomorrow' },
    { end: '2027-01-03 09:00' },
    { repeats: 'now and then' },
    { colour: 'mauve' },
    { tags: 'team' },
  ]) {
    assert.throws(() => run(doc, 'add_entry', { ...weekly, ...wrong }), Error, JSON.stringify(wrong));
  }
  const imported = run(doc, 'import_entries', { entries: [weekly, { title: 'No day' }] });
  assert.equal(imported.document?.entries.length, 1);
  for (const fn of agent.functions) {
    assert.ok(fn.meta?.title, `${fn.name} has no title`);
  }
});

test('a calendar is shared by its entries, and made again of them', () => {
  const doc = changed(newExampleFile(), 'add_entry', weekly);
  const parts = partsOf(doc);
  assert.deepEqual(docOf(parts), doc);
  assert.equal(parts.filter(part => part.list === 'entries').length, doc.entries.length);
  assert.ok(isCalendar(doc));
  assert.ok(!isCalendar({ ...doc, entries: [{ id: 'a' }] }));
});
