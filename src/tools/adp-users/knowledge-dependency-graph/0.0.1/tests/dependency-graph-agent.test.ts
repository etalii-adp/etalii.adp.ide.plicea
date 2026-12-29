/* What the dependency graph offers the agent a person set (service/agent/agent.ts; an experiment): the graph in words,
   and the functions that add, change and take away its nodes and dependencies, each answering a new document, leaving
   the one it was given as it was, and refusing what the tool refuses before anything changes. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';
import type { DependencyDocument } from '../document';
import { userTools } from '../../../../../core/loader/set';
import { nth, present } from '../../../../../core/platform/present';

/* what keeps each tool of the user portal from reading a document, by its kind */
const READS = userTools().reads;

const run = (doc: DependencyDocument, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};
const START: DependencyDocument = {
  elements: [
    { id: 'api', label: 'API gateway', x: 0, row: 0, state: 'doing' },
    { id: 'auth', label: 'Identity service', x: 240, row: 0 },
  ],
  relations: [{ id: 'r1', from: 'api', to: 'auth', label: 'verifies tokens with' }],
};

test('the agent reads a graph as its nodes with what each depends on', () => {
  const described = agent.describe(START);
  assert.match(
    described,
    /- "API gateway" \(id api, x 0, row 0, state doing\)\n {2}- depends on "Identity service" \(dependency r1, "verifies tokens with"\)/,
  );
  assert.deepEqual(agent.read(''), { elements: [], relations: [] });
  assert.deepEqual(agent.read(JSON.stringify(START)), START);
  assert.throws(() => agent.read('{"rows":[]}'), /has nodes/);
  /* a graph from before is read as one of now */
  const earlier = agent.read('{"nodes":[{"name":"A"},{"name":"B"}],"edges":[[0,1]]}');
  assert.equal(earlier.relations.length, 1);
});

test('the agent adds a node beside another, depending on what it names, and the graph it was given stays', () => {
  const before = structuredClone(START);
  const done = run(before, 'add_node', {
    label: 'Database',
    right_of: 'Identity service',
    depended_on_by: ['auth'],
    state: 'todo',
    owner: 'Ana',
  });
  assert.deepEqual(before, START);
  const doc = present(done.document, 'done.document');
  const node = nth(doc.elements, 2);
  assert.deepEqual([node.label, node.x, node.row, node.state, node.owner], ['Database', 480, 0, 'todo', 'Ana']);
  assert.deepEqual([nth(doc.relations, 1).from, nth(doc.relations, 1).to], ['auth', node.id]);
  assert.match(done.said, /Added "Database" \(id [a-z0-9]{25}\) at x 480, row 0/);
  assert.equal(present(READS['knowledge-dependency-graph'], "READS['knowledge-dependency-graph']")(doc), undefined);
});

test('the agent adds several nodes in a chain, changes and takes them away', () => {
  const chained = present(
    run(START, 'add_nodes', { labels: ['Design', 'Build', 'Test'], chain: true, row: 2 }).document,
    "run(START, 'add_nodes', { labels: ['Design', 'Build', 'Te...",
  );
  assert.deepEqual(
    chained.elements.slice(2).map(node => [node.label, node.x, node.row]),
    [
      ['Design', 0, 2],
      ['Build', 240, 2],
      ['Test', 480, 2],
    ],
  );
  assert.equal(chained.relations.length, 3);
  const moved = present(
    run(chained, 'change_node', {
      node: 'Build',
      row: 3,
      x: 250,
      state: 'blocked',
      label: 'Build it',
    }).document,
    "run(chained, 'change_node', { node: 'Build', row: 3, x: 2...",
  );
  assert.deepEqual(
    [nth(moved.elements, 3).label, nth(moved.elements, 3).x, nth(moved.elements, 3).row, nth(moved.elements, 3).state],
    ['Build it', 250, 3, 'blocked'],
  );
  const removed = run(moved, 'remove_node', { node: 'Build it' });
  assert.match(removed.said, /with the 2 dependencies attached to it/);
  assert.equal(present(removed.document, 'removed.document').relations.length, 1);
});

test('the agent makes, changes and takes away dependencies, by their id or their nodes', () => {
  const made = run(START, 'add_dependency', { from: 'auth', to: 'api', label: 'reports to' });
  assert.match(made.said, /"Identity service" depends on "API gateway" now/);
  const doc = present(made.document, 'made.document');
  const turned = present(
    run(doc, 'change_dependency', { dependency: 'r1', turned: true, label: '' }).document,
    "run(doc, 'change_dependency', { dependency: 'r1', turned:...",
  );
  assert.deepEqual(
    [nth(turned.relations, 0).from, nth(turned.relations, 0).to, nth(turned.relations, 0).label],
    ['auth', 'api', undefined],
  );
  const gone = present(
    run(doc, 'remove_dependency', { from: 'API gateway', to: 'Identity service' }).document,
    "run(doc, 'remove_dependency', { from: 'API gateway', to: ...",
  );
  assert.deepEqual(
    gone.relations.map(relation => relation.label),
    ['reports to'],
  );
});

test('the agent is refused what the tool refuses, in words', () => {
  assert.throws(() => run(START, 'add_dependency', { from: 'api', to: 'api' }), /cannot depend on itself/);
  assert.throws(() => run(START, 'add_dependency', { from: 'api', to: 'auth' }), /already/);
  assert.throws(() => run(START, 'add_node', { label: 'X', row: 1.5 }), /row is a whole number/);
  assert.throws(() => run(START, 'add_node', { label: 'X', state: 'late' }), /state is one of/);
  assert.throws(() => run(START, 'change_node', { node: 'Nothing' }), /No node is called "Nothing"/);
  assert.throws(() => run(START, 'change_node', { node: 'api' }), /Say what to change/);
  assert.throws(() => run(START, 'remove_dependency', { dependency: 'r9' }), /No dependency has the id "r9"/);
  assert.throws(() => run(START, 'remove_dependency', { from: 'auth', to: 'api' }), /does not depend on/);
});

test('the agent imports nodes with what they depend on as one change, laid out with what depends to the left', () => {
  const before = structuredClone(START);
  const done = run(before, 'import_nodes', {
    nodes: [
      { label: 'Launch', key: 'launch', depends_on: ['tests', 'docs', 'API gateway'] },
      { label: 'Tests', key: 'tests', state: 'doing', depends_on: ['build'] },
      { label: 'Docs', key: 'docs', owner: 'Ada' },
      { label: 'Build', key: 'build', state: 'later' },
      { label: 'Build', key: 'build' },
      { label: 'Odd', depends_on: ['Odd'] },
    ],
  });
  assert.deepEqual(before, START, 'the document it was given stays as it was');
  const doc = present(done.document, 'done.document');
  const node = (label: string) =>
    present(
      doc.elements.find(one => one.label === label),
      'doc.elements.find(one => one.label === label)',
    );
  assert.equal(doc.elements.length, 7);
  assert.deepEqual(
    ['Launch', 'Tests', 'Docs', 'Build'].map(label => [node(label).x, node(label).row]),
    [
      [0, 1],
      [240, 1],
      [480, 1],
      [480, 2],
    ],
  );
  const on = (from: string) =>
    doc.relations
      .filter(one => one.from === node(from).id)
      .map(
        one =>
          present(
            doc.elements.find(e => e.id === one.to),
            'doc.elements.find(e => e.id === one.to)',
          ).label,
      );
  assert.deepEqual(on('Launch'), ['Tests', 'Docs', 'API gateway']);
  assert.deepEqual(on('Tests'), ['Build']);
  assert.equal(node('Docs').owner, 'Ada');
  assert.match(done.said, /^Imported 5 nodes, with 4 dependencies\./);
  assert.match(done.said, /4: state is one of/);
  assert.match(done.said, /6: its dependency on "Odd" was not made: A node cannot depend on itself/);
});
