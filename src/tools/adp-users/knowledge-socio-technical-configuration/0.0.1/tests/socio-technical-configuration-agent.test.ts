/* What a socio-technical configuration offers the agent (service/agent/agent.ts): the configuration in words, and
   functions that each answer a new document, leave the one they were given as it was, and refuse what is not what
   they say it is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../../../../../core/service/catalogue/icons-given';
import { agent } from '../service/agent/agent';
import type { ConfigDocument } from '../document';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { findingsOf } from '../format/findings';
import { nth, present } from '../../../../../core/platform/present';

const run = (doc: ConfigDocument, name: string, args: Record<string, unknown>) =>
  present(
    agent.functions.find(fn => fn.name === name),
    name,
  ).run(doc, args);
const changed = (doc: ConfigDocument, name: string, args: Record<string, unknown>): ConfigDocument =>
  present(run(doc, name, args).document, 'its document');

test('the agent is told when to use the diagram, and what it is called with one topic', () => {
  assert.match(agent.about, /with ONE topic the diagram is a "socio-technical configuration"/);
  assert.match(agent.about, /When to use it/);
  const doc = newExampleFile();
  assert.deepEqual(agent.read(agent.write(doc)), doc);
  const said = agent.describe(doc);
  assert.match(said, /2 topics, 9 elements, 6 of them shared/);
  assert.match(said, /"Electric car" and "Rooftop solar" share 6/);
  assert.match(said, /"A charge point at the door" looks like "A roof that faces the sun"/);
  const one = changed(doc, 'remove_part', { topic: 'Rooftop solar' });
  assert.match(agent.describe(one), /one topic, so it is a socio-technical configuration/);
});

test('the agent builds a configuration part by part as a person does, and the one it was given stays', () => {
  const empty = newEmptyFile();
  let doc = changed(empty, 'add_topic', { name: 'Heat pump', color: 'red' });
  assert.equal(empty.topics.length, 0);
  doc = changed(doc, 'add_topic', { name: 'Induction cooking' });
  assert.notEqual(nth(doc.topics, 1).color, 'red');
  doc = changed(doc, 'add_element', {
    name: 'No gas connection',
    place: 'Rules and regulations',
    topics: ['Heat pump'],
  });
  doc = changed(doc, 'change_element', {
    element: 'No gas connection',
    add_topics: ['Induction cooking'],
    state: 'strained',
  });
  assert.deepEqual([nth(doc.elements, 0).topics.length, nth(doc.elements, 0).state], [2, 'strained']);
  doc = changed(doc, 'add_element', {
    name: 'Cooking on a flame',
    place: 'User practices',
    topics: ['Induction cooking'],
  });
  doc = changed(doc, 'add_element', {
    name: 'Heating in bursts',
    place: 'User practices',
    topics: ['Heat pump'],
    icon: 'flag',
  });
  doc = changed(doc, 'mark_alike', {
    element: 'Cooking on a flame',
    other: 'Heating in bursts',
    why: 'Habits from gas.',
  });
  assert.equal(nth(doc.alike, 0).why, 'Habits from gas.');
  doc = changed(doc, 'add_ring', { name: 'Actors', position: 2, segments: ['Makers', 'Users'] });
  assert.equal(nth(doc.rings, 1).name, 'Actors');
  doc = changed(doc, 'add_segment', { ring: 'Rules and regulations', name: 'Local' });
  assert.equal(
    nth(doc.elements, 0).in,
    present(
      doc.segments.find(one => one.name === 'Local'),
      'the segment',
    ).id,
  );
  doc = changed(doc, 'change_segment', { segment: 'Makers', name: 'Producers', position: 2 });
  doc = changed(doc, 'change_ring', { ring: 'Actors', position: 3 });
  doc = changed(doc, 'change_topic', { topic: 'Heat pump', x: 10, y: 20, note: 'Electric heating.' });
  assert.deepEqual([nth(doc.topics, 0).x, nth(doc.topics, 0).y], [10, 20]);
  doc = changed(doc, 'arrange_wheels', {});
  assert.equal(nth(doc.topics, 0).x, undefined);
  doc = changed(doc, 'merge_elements', { element: 'Cooking on a flame', other: 'Heating in bursts' });
  assert.deepEqual([doc.elements.length, doc.alike.length, nth(doc.elements, 1).topics.length], [2, 0, 2]);
  assert.match(
    present(run(doc, 'find_shared', { topic: 'Heat pump', other: 'Induction cooking' }).said, 'what it said'),
    /share 2 elements/,
  );
  doc = changed(doc, 'remove_part', { ring: 'Actors' });
  doc = changed(doc, 'remove_part', { segment: 'Local' });
  assert.equal(
    nth(doc.elements, 0).in,
    present(
      doc.rings.find(one => one.name === 'Rules and regulations'),
      'the ring',
    ).id,
  );
  assert.deepEqual(findingsOf(doc), []);
});

test('the agent imports a configuration at once, shares what is there already, and refuses alone what cannot be', () => {
  const answer = run(newEmptyFile(), 'import_configuration', {
    topics: [{ name: 'Solar' }, { name: 'Battery' }, { name: 'solar' }],
    elements: [
      { name: 'Inverter', place: 'Artifact', topics: ['Solar'], state: 'present' },
      { name: 'inverter', place: 'Artifact', topics: ['Battery'] },
      { name: 'Grid', place: 'Aspects', topics: ['Solar'] },
      { name: 'Grid', place: 'Infrastructure', topics: ['Solar', 'Battery'], state: 'strained' },
    ],
    alike: [{ element: 'Inverter', other: 'Grid', why: 'Both carry the power.' }],
  });
  const doc = present(answer.document, 'its document');
  assert.deepEqual([doc.topics.length, doc.elements.length, doc.alike.length], [2, 2, 1]);
  assert.equal(nth(doc.elements, 0).topics.length, 2);
  assert.match(present(answer.said, 'what it said'), /topics 3: .*already/);
  assert.match(present(answer.said, 'what it said'), /elements 3: .*cut into segments/);
});

test('what is wrong is refused in words, and nothing changes', () => {
  const doc = newExampleFile();
  for (const [name, args, why] of [
    ['add_element', { name: 'X', place: 'Aspects', topics: ['Electric car'] }, /cut into segments/],
    ['add_element', { name: 'X', place: 'Finance', topics: [] }, /at least one topic/],
    ['add_element', { name: 'X', place: 'Finance', topics: ['Bicycle'] }, /topic/],
    ['add_topic', { name: 'X', color: 'mauve' }, /color is one of/],
    ['change_element', { element: 'Climate targets', state: 'gone' }, /state is one of/],
    [
      'change_element',
      { element: 'Climate targets', remove_topics: ['Electric car', 'Rooftop solar'] },
      /at least one topic/,
    ],
    ['change_topic', { topic: 'Electric car', x: 4 }, /both x and y/],
    ['mark_alike', { element: 'Climate targets', other: 'Climate targets' }, /two different/],
    ['remove_part', {}, /Name one part/],
    [
      'add_element',
      { name: 'X', place: 'Finance', topics: ['Electric car'], icon: 'no-such-icon' },
      /No icon is called/,
    ],
  ] as const) {
    assert.throws(() => run(doc, name, args), why, name);
  }
});
