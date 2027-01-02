/* What a target audience personas diagram offers the agent (service/agent/agent.ts): the diagram in words, and functions
   that each answer a new document, leave the one they were given as it was, and refuse what is not what they say it
   is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../../../../../core/service/catalogue/icons-given';
import { agent } from '../service/agent/agent';
import type { PersonasDocument } from '../document';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { entriesOf, textOf } from '../format/entries';
import { nth, present } from '../../../../../core/platform/present';

const run = (doc: PersonasDocument, name: string, args: Record<string, unknown>) =>
  present(
    agent.functions.find(fn => fn.name === name),
    name,
  ).run(doc, args);
const changed = (doc: PersonasDocument, name: string, args: Record<string, unknown>): PersonasDocument =>
  present(run(doc, name, args).document, 'its document');

test('the agent reads a diagram in words, also which entries have nothing written under them', () => {
  const doc = newExampleFile();
  assert.deepEqual(agent.read(agent.write(doc)), doc);
  const said = agent.describe(doc);
  assert.match(said, /Entries of personas: Who they are, Goals, Frustrations\./);
  assert.match(said, /"Commuter in a hurry" \(id \w+\), purple, 1 opinion/);
  assert.match(said, /Goals: To be at work on time\./);
  assert.match(said, /Goals: \(nothing written yet\)/);
});

test('the agent builds a diagram part by part as a person does, and the one it was given stays', () => {
  const empty = newEmptyFile();
  let doc = changed(empty, 'add_topic', { name: 'A park', color: 'green', icon: 'leaf' });
  assert.equal(empty.topics.length, 0);
  doc = changed(doc, 'add_topic', { name: 'A tram' });
  doc = changed(doc, 'add_persona', { name: 'Walks the dog' });
  doc = changed(doc, 'add_entry', { of: 'persona', name: 'Goals' });
  doc = changed(doc, 'add_entry', { of: 'persona', name: 'Age', place: 1 });
  doc = changed(doc, 'add_entry', { of: 'opinion', name: 'Why' });
  assert.deepEqual(
    entriesOf(doc, 'persona').map(one => one.name),
    ['Age', 'Goals'],
  );
  const joined = { persona: 'Walks the dog', topic: 'A park' };
  doc = changed(doc, 'add_opinion', {
    ...joined,
    name: 'Cannot wait',
    color: 'green',
    descriptions: [{ entry: 'Why', text: 'The street is all there is now.' }],
  });
  assert.equal(nth(doc.texts, 0).of, nth(doc.opinions, 0).id);
  doc = changed(doc, 'describe_elements', {
    elements: [{ persona: 'Walks the dog', descriptions: [{ entry: 'Goals', text: 'Fresh air.' }] }],
  });
  doc = changed(doc, 'change_opinion', { ...joined, new_topic: 'A tram', name: '' });
  assert.equal(nth(doc.opinions, 0).topic, nth(doc.topics, 1).id);
  assert.ok(!nth(doc.opinions, 0).name);
  doc = changed(doc, 'change_topic', { topic: 'A tram', icon: '', color: 'none', x: 5, y: 6 });
  assert.deepEqual([nth(doc.topics, 1).x, nth(doc.topics, 1).color], [5, undefined]);
  doc = changed(doc, 'change_persona', { persona: 'Walks the dog', name: 'Walks two dogs' });
  doc = changed(doc, 'change_entry', { of: 'persona', entry: 'Goals', name: 'Wishes', place: 1 });
  const wishes = nth(entriesOf(doc, 'persona'), 0);
  assert.deepEqual([wishes.name, textOf(doc, nth(doc.personas, 0).id, wishes.id)], ['Wishes', 'Fresh air.']);
  const without = run(doc, 'remove_entry', { of: 'persona', entry: 'Wishes' });
  assert.match(without.said, /the one persona, with 1 text written/);
  doc = changed(doc, 'remove_element', { persona: 'Walks two dogs' });
  assert.deepEqual([doc.personas.length, doc.opinions.length, doc.texts.length], [0, 0, 0]);
  assert.ok(changed(doc, 'set_layout', {}));
});

test('the agent imports a diagram at once, and what cannot be is refused alone', () => {
  const answer = run(newEmptyFile(), 'import_diagram', {
    entries: [{ of: 'persona', name: 'Goals' }],
    topics: [{ name: 'A park' }, { name: 'a park' }],
    personas: [{ name: 'Walks the dog', descriptions: [{ entry: 'Goals', text: 'Fresh air.' }] }],
    opinions: [
      { persona: 'Walks the dog', topic: 'A park', name: 'Yes' },
      { persona: 'Walks the dog', topic: 'A park', name: 'No' },
      { persona: 'Walks the dog', topic: 'A tram' },
    ],
  });
  const doc = present(answer.document, 'its document');
  assert.deepEqual([doc.topics.length, doc.personas.length, doc.opinions.length, doc.texts.length], [1, 1, 1, 1]);
  assert.match(answer.said, /topics 2/);
  assert.match(answer.said, /opinions 2.*opinions 3/s);
});

test('the agent is refused what is not there or not what it says, and a refused description changes nothing', () => {
  const doc = newExampleFile();
  const was = structuredClone(doc);
  const topic = 'A shared bike at every station';
  const refused: ReadonlyArray<[name: string, args: Record<string, unknown>, why: RegExp]> = [
    ['add_opinion', { persona: 'Visitor for a day', topic }, /already/],
    ['add_opinion', { persona: 'Nobody', topic }, /Nobody/],
    ['change_topic', { topic, color: 'pink' }, /color is one of/],
    ['change_topic', { topic, icon: 'no-such-icon' }, /find_icons/],
    ['change_topic', { topic }, /Say what to change/],
    ['add_entry', { of: 'persona', name: 'goals' }, /already/],
    ['add_entry', { of: 'everybody', name: 'Goals' }, /of is one of/],
    ['remove_entry', { of: 'topic', entry: 'Goals' }, /What it is for/],
    ['add_persona', { name: 'Somebody', x: 5 }, /both x and y/],
    ['remove_element', {}, /Name one/],
    [
      'describe_elements',
      { elements: [{ topic, descriptions: [{ entry: 'What it is for', text: 'New.' }, { entry: 'Goals' }] }] },
      /elements 1: descriptions 2: The topics have no entry/,
    ],
  ];
  for (const [name, args, why] of refused) {
    assert.throws(() => run(doc, name, args), why, name);
  }
  assert.deepEqual(doc, was);
});
