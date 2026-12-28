/* What the timeline offers the agent a person set (service/agent/agent.ts): the timeline in words, and the functions
   that add, change, move, connect, arrange and take away its elements, each answering a new document and leaving the
   one it was given as it was. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';
import type { TimelineDocument } from '../document';
import { nth, present } from '../../../../../core/platform/present';

const run = (doc: TimelineDocument, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};
const START: TimelineDocument = {
  timeline: 1,
  elements: [
    { id: 'pilot', label: 'Pilot', begin: '2027-01-04', end: '2027-03-01', row: 0 },
    { id: 'live', label: 'Go live', begin: '2027-04-01', row: 1 },
  ],
  connections: [{ id: 'c1', from: 'pilot', to: 'live' }],
};

test('the agent reads a timeline in the order of time, and adds an element connected from another', () => {
  const described = agent.describe(START);
  assert.match(
    described,
    /- "Pilot" \(id pilot\): 2027-01-04 to 2027-03-01, row 0\n- "Go live" \(id live\): moment at 2027-04-01, row 1/,
  );
  assert.match(described, /- "Pilot" to "Go live" \(id c1\)/);
  const before = structuredClone(START);
  const added = run(before, 'add_element', {
    label: 'Training',
    begin: '2027-02-01',
    end: '2027-03-15',
    after: 'Pilot',
  });
  assert.deepEqual(before, START, 'the document it was given stays as it was');
  const doc = present(added.document, 'added.document');
  const training = nth(doc.elements, 2);
  assert.deepEqual(
    [training.label, training.begin, training.end, training.row],
    ['Training', '2027-02-01', '2027-03-15', 2],
  );
  assert.deepEqual(
    [nth(present(doc.connections, 'doc.connections'), 1).from, nth(present(doc.connections, 'doc.connections'), 1).to],
    ['pilot', training.id],
  );
  assert.match(added.said, /connected from "Pilot"/);
});

test('the agent refuses what a timeline cannot hold, in words it can act on', () => {
  assert.throws(() => run(START, 'add_element', { label: 'X', begin: 'next week' }), /not a time a timeline reads/);
  assert.throws(
    () => run(START, 'add_element', { label: 'X', begin: '2027-02-01', end: '2027-01-01' }),
    /cannot end before it begins/,
  );
  assert.throws(() => run(START, 'connect_elements', { from: 'pilot', to: 'Pilot' }), /cannot be connected to itself/);
  assert.throws(() => run(START, 'change_element', { element: 'Nothing' }), /No element says "Nothing"/);
});

test('the agent changes, moves, relabels and takes away, and arranges the rows', () => {
  const moment = present(
    run(START, 'change_element', { element: 'pilot', end: '' }).document,
    "run(START, 'change_element', { element: 'pilot', end: '' ...",
  );
  assert.equal(nth(moment.elements, 0).end, undefined);
  const moved = present(
    run(START, 'move_element', { element: 'Pilot', days: 7, row: 3 }).document,
    "run(START, 'move_element', { element: 'Pilot', days: 7, r...",
  );
  assert.deepEqual(
    [nth(moved.elements, 0).begin, nth(moved.elements, 0).end, nth(moved.elements, 0).row],
    ['2027-01-11', '2027-03-08', 3],
  );
  const said = present(
    run(START, 'change_connection', { from: 'pilot', to: 'live', label: 'decides' }).document,
    "run(START, 'change_connection', { from: 'pilot', to: 'liv...",
  );
  assert.equal(nth(present(said.connections, 'said.connections'), 0).label, 'decides');
  const gone = run(START, 'remove_element', { element: 'live' });
  assert.deepEqual(present(gone.document, 'gone.document').connections, []);
  assert.match(gone.said, /with its 1 connection/);
  const arranged = present(run(moved, 'arrange', {}).document, "run(moved, 'arrange', {}).document");
  assert.deepEqual(
    arranged.elements.map(one => one.row),
    [0, 0],
  );
});

test('the agent imports many elements as one change, following each other by their keys, and refuses one that is wrong alone', () => {
  const before = structuredClone(START);
  const done = run(before, 'import_elements', {
    elements: [
      { label: 'Design', begin: '2027-01-04', end: '2027-02-01', key: 'design', after: 'Pilot' },
      { label: 'Build', begin: '2027-02-01', end: '2027-03-01', key: 'build', after: 'design' },
      { label: 'Broken', begin: 'next week' },
      { label: 'Ship', begin: '2027-03-05', after: 'build' },
    ],
    arrange: true,
  });
  assert.deepEqual(before, START, 'the document it was given stays as it was');
  const doc = present(done.document, 'done.document');
  assert.deepEqual(
    doc.elements.map(one => one.label),
    ['Pilot', 'Go live', 'Design', 'Build', 'Ship'],
  );
  const id = (label: string) =>
    present(
      doc.elements.find(one => one.label === label),
      'doc.elements.find(one => one.label === label)',
    ).id;
  assert.deepEqual(
    present(doc.connections, 'doc.connections')
      .slice(1)
      .map(one => [one.from, one.to]),
    [
      ['pilot', id('Design')],
      [id('Design'), id('Build')],
      [id('Build'), id('Ship')],
    ],
  );
  assert.match(done.said, /^Imported 3 elements, with 3 connections, and arranged the rows/);
  assert.match(done.said, /Refused 1 .*3: begin 'next week' is not a time a timeline reads/);
  assert.equal(done.label, 'Import 3 elements');
  assert.throws(
    () => run(START, 'import_elements', { elements: [{ label: 'X', begin: 'never' }] }),
    /Nothing was imported: every one of the 1 was refused/,
  );
  assert.throws(
    () =>
      run(START, 'import_elements', {
        elements: Array.from({ length: 501 }, () => ({ label: 'X', begin: '2027-01-01' })),
      }),
    /one call imports 500 at most/,
  );
});
