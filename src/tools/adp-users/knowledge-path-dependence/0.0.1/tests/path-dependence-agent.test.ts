/* What a path dependency graph offers the agent (service/agent/agent.ts): the graph in words, and functions that each
   answer a new document, leave the one they were given as it was, and refuse what is not what they say it is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../../../../../core/service/catalogue/icons-given';
import { agent } from '../service/agent/agent';
import type { PathDocument } from '../document';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { nth, present } from '../../../../../core/platform/present';

const run = (doc: PathDocument, name: string, args: Record<string, unknown>) =>
  present(
    agent.functions.find(fn => fn.name === name),
    name,
  ).run(doc, args);
const changed = (doc: PathDocument, name: string, args: Record<string, unknown>): PathDocument =>
  present(run(doc, name, args).document, 'its document');

test('the agent reads a graph in words, with where the main path goes and what it would take', () => {
  const doc = newExampleFile();
  assert.deepEqual(agent.read(agent.write(doc)), doc);
  const said = agent.describe(doc);
  assert.match(said, /Main path: "A meadow between two villages" → "A track round the hill"/);
  assert.match(
    said,
    /"Straight through the hill" \(id \w+\): unknown, pull 65, distance 80; now .* main path from pull/,
  );
});

test('the agent builds a graph part by part as a person does, and the one it was given stays', () => {
  const empty = newEmptyFile();
  let doc = changed(empty, 'add_step', { name: 'Letters', when: '1990' });
  assert.equal(empty.steps.length, 0);
  doc = changed(doc, 'add_step', { name: 'Mail', from: 'Letters', pull: 80, distance: 20, happened: 'taken' });
  doc = changed(doc, 'add_step', { name: 'Fax', from: 'Letters', pull: 40, happened: 'opened', icon: 'phone' });
  assert.equal(nth(doc.steps, 2).icon, 'phone');
  assert.deepEqual([nth(doc.ways, 0).pull, nth(doc.ways, 1).happened], [80, 'opened']);
  doc = changed(doc, 'add_gravity', { name: 'Everybody has an address', step: 'Mail', strength: 60 });
  doc = changed(doc, 'change_gravity', { gravity: 'Everybody has an address', step: 'Letters', note: 'A guess.' });
  assert.equal(nth(doc.gravity, 0).step, nth(doc.steps, 0).id);
  doc = changed(doc, 'add_step_on_path', { from: 'Letters', to: 'Mail', name: 'A modem' });
  doc = changed(doc, 'add_path', { from: 'Fax', to: 'Mail' });
  doc = changed(doc, 'change_path', { from: 'Fax', to: 'Mail', name: 'Later on', turn_round: true });
  assert.equal(nth(doc.ways, 3).from, nth(doc.steps, 1).id);
  doc = changed(doc, 'change_step', { step: 'Fax', name: 'Fax machine', x: 5, y: 6 });
  assert.deepEqual([nth(doc.steps, 2).name, nth(doc.steps, 2).x], ['Fax machine', 5]);
  doc = changed(doc, 'remove_element', { step: 'Fax machine' });
  assert.deepEqual([doc.steps.length, doc.ways.length], [3, 2]);
  assert.ok(changed(doc, 'set_layout', {}));
});

test('the agent imports a graph at once, and what cannot be is refused alone', () => {
  const answer = run(newEmptyFile(), 'import_graph', {
    steps: [{ name: 'Before' }, { name: 'After' }, { name: 'before' }],
    paths: [
      { from: 'Before', to: 'After', pull: 60 },
      { from: 'Before', to: 'Nowhere' },
    ],
    gravity: [{ name: 'Habit', step: 'Before', strength: 20 }],
  });
  const doc = present(answer.document, 'its document');
  assert.deepEqual([doc.steps.length, doc.ways.length, doc.gravity.length], [2, 1, 1]);
  assert.match(answer.said, /steps 3/);
  assert.match(answer.said, /paths 2/);
});

test('the agent tries values and says where the path would go, and changes nothing', () => {
  const doc = newExampleFile();
  const was = structuredClone(doc);
  const answer = run(doc, 'try_values', {
    paths: [{ to: 'Straight through the hill', from: 'The track is paved', distance: 5 }],
  });
  assert.equal(answer.document, undefined);
  assert.match(answer.said, /→ "Straight through the hill"\./);
  assert.deepEqual(doc, was);
  assert.throws(() => run(doc, 'try_values', {}), /Give paths or gravity/);
});

test('the agent is refused what is not there or not what it says', () => {
  const doc = newExampleFile();
  const path = { from: 'A track round the hill', to: 'The track is paved' };
  assert.throws(() => run(doc, 'change_path', { ...path, pull: 101 }), /from 0 to 100/);
  assert.throws(() => run(doc, 'change_path', { ...path, happened: 'won' }), /happened is one of/);
  assert.throws(() => run(doc, 'change_path', path), /Say what to change/);
  assert.throws(() => run(doc, 'add_path', path), /change_path/);
  assert.throws(() => run(doc, 'add_step', { name: 'Alone', pull: 4 }), /give from as well/);
  assert.throws(() => run(doc, 'change_step', { step: 'Over the stream', icon: 'no-such-icon' }), /find_icons/);
  assert.throws(
    () => run(doc, 'remove_element', { step: 'Over the stream', gravity: 'Everybody walks here' }),
    /one part/,
  );
  assert.throws(() => run(doc, 'change_gravity', { gravity: 'Nothing', strength: 4 }));
});

test('every function says what it does and what it takes', () => {
  for (const fn of agent.functions) {
    assert.ok(fn.meta?.title, `${fn.name} has no title`);
  }
});
