/* What a person does to a dependency graph, as ADP's dependency graph does it (etalii.adp
   definitions/diagrams/dependency-graph.md, sections 3 to 5): rows rounded halves away from 0, a node moved across
   freely and onto a row, Tab and Enter, a dependency drawn to another node or let go on the empty canvas, refusals, a
   node taken away with its dependencies, what is wrong with a graph, and a graph from before read as one of now. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DependencyDocument } from '../document';
import {
  addBelow,
  addDependency,
  addDependencyToNew,
  addRight,
  current,
  findingsOf,
  fromEarlier,
  moveNode,
  relabel,
  removeElements,
  rowAt,
  turn,
  upgrade,
  whyNotDependency,
} from '../format/operations';
import { dependencyCurve, laidOut } from '../client/layout';
import { userTools } from '../../../../../core/loader/set';
import { newExampleFile } from '../disk/starter';
import { nth, present } from '../../../../../core/platform/present';
import { standIn } from '../../../../../../test/support/stand-in';

/* what keeps each tool of the user portal from reading a document, by its kind */
const READS = userTools().reads;

const graph = (): DependencyDocument => ({
  elements: [
    { id: 'api', label: 'API gateway', x: 0, row: 0 },
    { id: 'auth', label: 'Identity service', x: 240, row: 0 },
    { id: 'db', label: 'Database', x: 480, row: 1 },
  ],
  relations: [
    { id: 'r1', from: 'api', to: 'auth', label: 'verifies tokens with' },
    { id: 'r2', from: 'auth', to: 'db' },
  ],
});

test('a height is on the row nearest it, halves away from 0, and never -0', () => {
  assert.deepEqual([0, 29, 30, 89, 90, -29, -30, -90].map(rowAt), [0, 0, 1, 1, 2, 0, -1, -2]);
  assert.ok(Object.is(rowAt(-10), 0));
});

test('a node moves across freely and onto the row nearest to where it went', () => {
  const doc = graph();
  moveNode(doc, 0, 33.4, 31);
  assert.deepEqual([nth(doc.elements, 0).x, nth(doc.elements, 0).row], [33.4, 1]);
  moveNode(doc, 0, 0, -100);
  assert.equal(nth(doc.elements, 0).row, -1);
});

test('Tab adds a node 240 to the right on its row, and Enter one at its x a row down', () => {
  const doc = graph();
  const right = addRight(doc, 1);
  const below = addBelow(doc, 1);
  assert.deepEqual(
    [right, below]
      .map(element => nth(doc.elements, Number(element.slice(2))))
      .map(node => [node.label, node.x, node.row]),
    [
      ['New node', 480, 0],
      ['New node', 240, 1],
    ],
  );
  assert.equal(new Set(doc.elements.map(node => node.id)).size, doc.elements.length);
});

test('a dependency is made once between two nodes, never of a node on itself, and turned round', () => {
  const doc = graph();
  assert.equal(addDependency(doc, 0, 1), 'd.0', 'the one there is is answered');
  assert.equal(doc.relations.length, 2);
  assert.equal(whyNotDependency(doc, 'api', 'api'), 'A node cannot depend on itself.');
  assert.equal(whyNotDependency(doc, 'api', 'ghost'), 'Both ends of a dependency must be nodes of this graph.');
  assert.equal(addDependency(doc, 2, 2), '');
  assert.equal(addDependency(doc, 2, 0), 'd.2');
  assert.deepEqual(nth(doc.relations, 2).from, 'db');
  turn(doc, 2);
  assert.deepEqual([nth(doc.relations, 2).from, nth(doc.relations, 2).to], ['api', 'db']);
});

test('a dependency let go on the empty canvas makes the node there too: from the right anchor what it depends on, from the left what depends on it', () => {
  const doc = graph();
  const made = addDependencyToNew(doc, 0, true, { x: 700, y: 125 });
  const node = nth(doc.elements, Number(made.slice(2)));
  assert.deepEqual([node.label, node.x, node.row], ['New node', 700, 2]);
  assert.deepEqual(present(doc.relations.at(-1), 'doc.relations.at(-1)').from, 'api');
  assert.deepEqual(present(doc.relations.at(-1), 'doc.relations.at(-1)').to, node.id);
  const other = nth(doc.elements, Number(addDependencyToNew(doc, 0, false, { x: -300, y: 0 }).slice(2)));
  assert.deepEqual(
    [
      present(doc.relations.at(-1), 'doc.relations.at(-1)').from,
      present(doc.relations.at(-1), 'doc.relations.at(-1)').to,
    ],
    [other.id, 'api'],
  );
});

test('a node is taken away with every dependency attached to it, and a label typed empty is what ADP makes it', () => {
  const doc = graph();
  removeElements(doc, ['n.1']);
  assert.deepEqual(
    doc.elements.map(node => node.id),
    ['api', 'db'],
  );
  assert.deepEqual(doc.relations, []);
  const again = graph();
  removeElements(again, ['d.0', 'n.2']);
  assert.deepEqual(
    again.relations.map(relation => relation.id),
    [],
  );
  relabel(again, 'n.0', '  ');
  assert.equal(nth(again.elements, 0).label, 'New node');
  const labelled = graph();
  relabel(labelled, 'd.0', '');
  assert.equal(nth(labelled.relations, 0).label, undefined);
});

test('what is wrong with a graph is found as ADP finds it, ids first, then each dependency', () => {
  const doc: DependencyDocument = {
    elements: [
      { id: 'a', label: 'A', x: 0, row: 0 },
      { id: 'a', label: 'Again', x: 0, row: 1 },
      { id: '', label: 'Nameless', x: 0, row: 2 },
    ],
    relations: [
      { id: 'r', from: 'ghost', to: 'ghost' },
      { id: 'a', from: 'a', to: 'a' },
    ],
  };
  assert.deepEqual(
    findingsOf(doc).map(finding => [finding.code, finding.element]),
    [
      ['dependencies.duplicate-id', 'n.1'],
      ['dependencies.missing-id', 'n.2'],
      ['dependencies.duplicate-id', 'd.1'],
      ['dependencies.dangling-relation', 'd.0'],
      ['dependencies.dangling-relation', 'd.0'],
      ['dependencies.self-dependency', 'd.0'],
      ['dependencies.self-dependency', 'd.1'],
    ],
  );
  assert.equal(
    nth(findingsOf(doc), 3).message,
    "A dependency names 'ghost', and no node with that id is in this graph.",
  );
  assert.deepEqual(findingsOf(graph()), []);
});

test('a dependency goes straight across where its node is to the right, and loops forward where it is behind', () => {
  const across = dependencyCurve({ x: 0, y: 0 }, { x: 300, y: 60 });
  assert.deepEqual(
    [across.start, across.end],
    [
      { x: 160, y: 18 },
      { x: 298, y: 78 },
    ],
  );
  const back = dependencyCurve({ x: 300, y: 0 }, { x: 0, y: 0 });
  assert.match(back.d, /^M460\.0 18\.0C\d/);
  const { boxes, moved } = laidOut({
    ...graph(),
    elements: [...graph().elements, { id: 'w', label: 'W', x: -100, row: -1 }],
  });
  assert.deepEqual(boxes[3], { x: 32, y: 32 }, 'a node at a negative place shows in the margin');
  assert.deepEqual(moved, { x: 132, y: 92 });
});

test('a graph from before is read as one of now: what it needs to its right, on rows, every node with an id', () => {
  const earlier = {
    nodes: [{ name: 'Goal', state: 'done' as const }, { name: 'Design' }, { name: 'Build', owner: 'Ana' }],
    edges: [
      [1, 0],
      [2, 1],
    ] as Array<[number, number]>,
  };
  const now = fromEarlier(earlier);
  assert.deepEqual(
    now.elements.map(node => [node.label, node.x, node.row, node.state, node.owner]),
    [
      ['Goal', 480, 0, 'done', undefined],
      ['Design', 240, 0, undefined, undefined],
      ['Build', 0, 0, undefined, 'Ana'],
    ],
  );
  assert.deepEqual(
    now.relations.map(relation => [relation.from, relation.to]),
    [
      [nth(now.elements, 1).id, nth(now.elements, 0).id],
      [nth(now.elements, 2).id, nth(now.elements, 1).id],
    ],
  );
  assert.equal(
    present(READS['knowledge-dependency-graph'], "READS['knowledge-dependency-graph']")(earlier),
    undefined,
    'the tool reads a graph from before',
  );
  assert.equal(current(graph()).elements.length, 3);
  const held = standIn<DependencyDocument>(structuredClone(earlier));
  upgrade(held);
  assert.ok(Array.isArray(held.elements) && !('nodes' in held));
});

test('what a new graph starts with is read by its tool and has nothing wrong with it', () => {
  assert.equal(
    present(READS['knowledge-dependency-graph'], "READS['knowledge-dependency-graph']")(newExampleFile()),
    undefined,
  );
  assert.deepEqual(findingsOf(newExampleFile()), []);
});
