/* What the cascading dependency graph offers the agent (service/agent/agent.ts): the graph in words with the state of
   every element and why, and the functions that add, change and take away its elements and dependencies, each
   answering a new document, leaving the one it was given as it was, and refusing an argument that is not what it says
   before anything changes. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';
import { writeCascading } from '../disk/disk';
import type { CascadingDocument } from '../document';
import { nth, present } from '../../../../../core/platform/present';

const IDENTITY = {
  header: [],
  id: '5v0e2a6k1m9q3s7u4w8y0b2d4',
  name: 'Grid',
  kind: 'adp/knowledge-cascading-dependency-graph@0.0.1',
};
interface Doc {
  identity: typeof IDENTITY;
  graph: CascadingDocument;
}
const START = (): Doc => ({
  identity: IDENTITY,
  graph: {
    elements: [
      { id: 'power', name: 'Power supply', x: 0, y: 0, knockout: 25, critical: true },
      { id: 'dc', name: 'Data center', x: 220, y: 0, knockout: 25, warning: 75 },
      { id: 'cooling', name: 'Cooling', x: 0, y: 160, knockout: 25 },
    ],
    dependencies: [
      { id: 'd1', from: 'power', to: 'dc' },
      { id: 'd2', from: 'cooling', to: 'dc' },
    ],
  },
});
const run = (doc: Doc, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};

test('the agent reads a graph from its file, and in words with each state and why', () => {
  const doc = START();
  assert.deepEqual(agent.read(writeCascading(doc.identity, doc.graph)), doc);
  assert.throws(() => agent.read('id: x\n  - nope\n'), /Line 2/);
  const described = agent.describe(doc);
  assert.match(
    described,
    /- "Power supply" \(id power, x 0, y 0, knockout 25%, no warning, critical\): Red\. Critical: always red\./,
  );
  assert.match(
    described,
    /- "Data center" \(.*warning 75%\): Yellow\. 1 of 2 inputs healthy \(50%\), at most the warning threshold of 75%\.\n {2}- depends on "Power supply" \(dependency d1\)/,
  );
  assert.equal(agent.write(doc), writeCascading(doc.identity, doc.graph));
});

test('the agent adds an element with its inputs and thresholds, and says what is red afterwards', () => {
  const before = START();
  const done = run(before, 'add_element', { name: 'Service desk', inputs: ['dc'], knockout: 50 });
  assert.equal(before.graph.elements.length, 3, 'the graph it was given stays');
  const graph = present(done.document, 'done.document').graph;
  const added = nth(graph.elements, 3);
  assert.equal(added.knockout, 50);
  assert.equal(added.warning, undefined);
  assert.deepEqual(graph.dependencies[2], { id: nth(graph.dependencies, 2).id, from: 'dc', to: added.id });
  assert.match(done.said, /Red: "Power supply"\. Yellow: "Data center"\./);
});

test('the agent changes thresholds and critical, takes a warning away, and refuses what is not typed as it says', () => {
  const doc = START();
  const done = run(doc, 'change_element', { element: 'Cooling', critical: true });
  assert.match(done.said, /Red: "Power supply", "Data center", "Cooling"\./);
  const off = run(doc, 'change_element', { element: 'dc', no_warning: true, knockout: 0 });
  assert.equal(nth(present(off.document, 'off.document').graph.elements, 1).warning, undefined);
  assert.equal(nth(present(off.document, 'off.document').graph.elements, 1).knockout, 0);
  assert.throws(
    () => run(doc, 'change_element', { element: 'dc', knockout: '80' }),
    /knockout is a whole number from 0 to 100/,
  );
  assert.throws(() => run(doc, 'change_element', { element: 'dc', knockout: 80.5 }), /whole number/);
  assert.throws(() => run(doc, 'change_element', { element: 'dc', warning: 101 }), /from 0 to 100/);
  assert.throws(() => run(doc, 'change_element', { element: 'dc', critical: 'yes' }), /critical is true or false/);
  assert.throws(() => run(doc, 'change_element', { element: 'dc', warning: 90, no_warning: true }), /not both/);
  assert.throws(
    () => run(doc, 'change_element', { element: 'nowhere', critical: true }),
    /No element is called "nowhere"/,
  );
  assert.throws(() => run(doc, 'change_element', { element: 'dc' }), /Say what to change/);
});

test('the agent adds, turns and removes dependencies, and refuses one on itself or one twice', () => {
  const doc = START();
  const added = run(doc, 'add_dependency', { from: 'dc', to: 'cooling' });
  assert.match(added.said, /"Cooling" depends on "Data center" now/);
  assert.throws(() => run(doc, 'add_dependency', { from: 'dc', to: 'dc' }), /cannot depend on itself/);
  assert.throws(() => run(doc, 'add_dependency', { from: 'power', to: 'dc' }), /already/);
  const turned = run(doc, 'turn_dependency', { dependency: 'd2' });
  assert.deepEqual(present(turned.document, 'turned.document').graph.dependencies[1], {
    id: 'd2',
    from: 'dc',
    to: 'cooling',
  });
  const removed = run(doc, 'remove_dependency', { from: 'power', to: 'dc' });
  assert.equal(present(removed.document, 'removed.document').graph.dependencies.length, 1);
  assert.match(removed.said, /no longer depends/);
  const gone = run(doc, 'remove_element', { element: 'dc' });
  assert.equal(present(gone.document, 'gone.document').graph.dependencies.length, 0);
});

test('the agent imports many elements with their inputs among them, laid out inputs to the left', () => {
  const doc = START();
  const done = run(doc, 'import_elements', {
    elements: [
      { name: 'Network', key: 'net', inputs: ['Power supply'] },
      { name: 'Website', inputs: ['net', 'dc'], knockout: 50 },
      { name: 'Broken', knockout: 'high' },
    ],
  });
  const graph = present(done.document, 'done.document').graph;
  assert.equal(graph.elements.length, 5);
  const [net, web] = [nth(graph.elements, 3), nth(graph.elements, 4)];
  assert.ok(web.x > net.x, 'what depends on another stands to its right');
  assert.match(done.said, /Imported 2 elements, with 3 dependencies\./);
  assert.match(done.said, /Refused 1 .*3: knockout is a whole number/);
  assert.match(done.said, /Red: .*"Network".*"Website"/);
});

test('every function tells the agent its title and what it does', () => {
  for (const one of agent.functions) {
    assert.ok(one.meta?.title && one.meta.effect, one.name);
  }
});
