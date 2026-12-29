/* What the values compass offers the agent (service/agent/agent.ts): the compass in words, and functions that each
   answer a new document, leave the one they were given as it was, and refuse what is not what they say it is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';
import type { CompassDocument } from '../document';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { nth, present } from '../../../../../core/platform/present';

const run = (doc: CompassDocument, name: string, args: Record<string, unknown>) =>
  present(
    agent.functions.find(fn => fn.name === name),
    name,
  ).run(doc, args);
const changed = (doc: CompassDocument, name: string, args: Record<string, unknown>): CompassDocument =>
  present(run(doc, name, args).document, 'its document');

test('the agent reads a compass in words, with where its values stand and what contradicts itself', () => {
  const doc = newExampleFile();
  assert.deepEqual(agent.read(agent.write(doc)), doc);
  const comparisons = [
    { value: 'Freedom', against: 'Care', matters: 'more' },
    { value: 'Care', against: 'Honesty', matters: 'more' },
  ];
  const said = agent.describe(changed(doc, 'record_comparisons', { comparisons }));
  assert.match(said, /"Honesty" \(id \w+\): rank/);
  assert.match(said, /4 of 10 comparisons answered/);
  assert.match(said, /Contradictions: .*yet/);
});

test('the agent adds values and asks and records comparisons, and the compass it was given stays', () => {
  const empty = newEmptyFile();
  const doc = changed(empty, 'add_values', { values: [{ name: 'Rest' }, { name: 'Work', excess: 'Haste' }] });
  assert.equal(empty.values.length, 0);
  assert.equal(nth(doc.values, 1).excess, 'Haste');
  const asked = run(doc, 'next_comparisons', {});
  assert.equal(asked.document, undefined);
  assert.match(asked.said, /"(Rest|Work)" or "(Rest|Work)"/);
  const comparisons = [{ value: 'Rest', against: 'Work', matters: 'less', because: 'For now.' }];
  const next = changed(doc, 'record_comparisons', { comparisons });
  const { from, to, by, because } = nth(next.comparisons, 0);
  assert.deepEqual([from, to, by, because], [nth(doc.values, 0).id, nth(doc.values, 1).id, 'more', 'For now.']);
  assert.match(run(next, 'next_comparisons', {}).said, /nothing left to compare/);
  assert.equal(changed(next, 'remove_element', { value: 'Rest', against: 'Work' }).comparisons.length, 0);
  assert.equal(changed(next, 'start_over', {}).values.length, 2);
});

test('the agent is refused what is not there or not what it says', () => {
  const doc = newExampleFile();
  const record = (comparison: Record<string, unknown>) => () =>
    run(doc, 'record_comparisons', { comparisons: [comparison] });
  assert.throws(record({ value: 'Care', against: 'Nothing', matters: 'more' }));
  assert.throws(record({ value: 'Care', against: 'Care', matters: 'more' }), /not compared with itself/);
  assert.throws(record({ value: 'Care', against: 'Freedom', matters: 'most' }), /matters is one of/);
  assert.throws(() => run(doc, 'add_values', { values: [{ name: 'care' }] }), /there already/);
  assert.throws(() => run(doc, 'change_compass', { reflect: 0 }), /from 1 to 20/);
  assert.throws(() => run(doc, 'change_compass', {}), /Say what to change/);
});

test('every function says what it does and what it takes', () => {
  for (const fn of agent.functions) {
    assert.ok(fn.meta?.title, `${fn.name} has no title`);
  }
});
