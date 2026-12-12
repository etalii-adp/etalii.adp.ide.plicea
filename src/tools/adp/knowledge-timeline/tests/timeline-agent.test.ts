/* What the timeline offers the agent a person set (service/agent/agent.ts): the timeline in words, and the functions
   that add, change, move, connect, arrange and take away its elements, each answering a new document and leaving the
   one it was given as it was. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';
import type { TimelineDocument } from '../document';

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
  const doc = added.document!;
  const training = doc.elements[2];
  assert.deepEqual(
    [training.label, training.begin, training.end, training.row],
    ['Training', '2027-02-01', '2027-03-15', 2],
  );
  assert.deepEqual([doc.connections![1].from, doc.connections![1].to], ['pilot', training.id]);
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
  const moment = run(START, 'change_element', { element: 'pilot', end: '' }).document!;
  assert.equal(moment.elements[0].end, undefined);
  const moved = run(START, 'move_element', { element: 'Pilot', days: 7, row: 3 }).document!;
  assert.deepEqual(
    [moved.elements[0].begin, moved.elements[0].end, moved.elements[0].row],
    ['2027-01-11', '2027-03-08', 3],
  );
  const said = run(START, 'change_connection', { from: 'pilot', to: 'live', label: 'decides' }).document!;
  assert.equal(said.connections![0].label, 'decides');
  const gone = run(START, 'remove_element', { element: 'live' });
  assert.deepEqual(gone.document!.connections, []);
  assert.match(gone.said, /with its 1 connection/);
  const arranged = run(moved, 'arrange', {}).document!;
  assert.deepEqual(
    arranged.elements.map(one => one.row),
    [0, 0],
  );
});
