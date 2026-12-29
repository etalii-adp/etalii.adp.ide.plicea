/* What a person does to the nodes of a mind map with its keys, its context menu and the pointer: each changes the
   document and names the node that is marked afterwards. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MindMapDocument } from '../document';
import {
  addChild,
  addSibling,
  foldAll,
  inherited,
  movedCopy,
  moveIn,
  moveOut,
  moveTo,
  moveUnder,
  nodeAt,
  placesFor,
  remove,
  toggleFold,
  whyNotIn,
  whyNotOut,
  whyNotUnder,
} from '../format/operations';
import { userTools } from '../../../../../core/loader/set';
import { nth, present } from '../../../../../core/platform/present';

/* what keeps each tool of the user portal from reading a document, by its kind */
const READS = userTools().reads;

const map = (): MindMapDocument => ({
  root: {
    text: 'Topic',
    children: [
      { text: 'A', children: [{ text: 'A1' }, { text: 'A2' }, { text: 'A3' }] },
      { text: 'B', colour: 'red', children: [{ text: 'B1' }] },
      { text: 'C' },
    ],
  },
});
const texts = (doc: MindMapDocument, path: string): string[] =>
  present(
    present(nodeAt(doc, path), 'nodeAt(doc, path)').children,
    "present(nodeAt(doc, path), 'nodeAt(doc, path)').children",
  ).map(node => node.text);

test('a branch goes under a node, or right after it, and is the node that is marked', () => {
  const doc = map();
  assert.equal(addChild(doc, 'r.2', 'C1'), 'r.2.0');
  assert.deepEqual(texts(doc, 'r.2'), ['C1']);
  assert.equal(addSibling(doc, 'r.0.0', 'A1½'), 'r.0.1');
  assert.deepEqual(texts(doc, 'r.0'), ['A1', 'A1½', 'A2', 'A3']);
  /* the central topic has no siblings: it gets a branch */
  assert.equal(addSibling(doc, 'r', 'D'), 'r.3');
  /* a folded node is unfolded to show what was added under it */
  nth(present(doc.root.children, 'doc.root.children'), 1).folded = true;
  addChild(doc, 'r.1', 'B2');
  assert.equal(nth(present(doc.root.children, 'doc.root.children'), 1).folded, undefined);
});

test('a node moves among its siblings with what is under it, no further than the first or the last', () => {
  const doc = map();
  assert.equal(moveTo(doc, 'r.0.0', 2), 'r.0.2');
  assert.deepEqual(texts(doc, 'r.0'), ['A2', 'A3', 'A1']);
  assert.equal(moveTo(doc, 'r.0', -4), 'r.0');
  assert.equal(moveTo(doc, 'r.0', 9), 'r.2');
  assert.deepEqual(texts(doc, 'r'), ['B', 'C', 'A']);
  assert.deepEqual(texts(doc, 'r.2'), ['A2', 'A3', 'A1']);
  /* the central topic stays where it is */
  assert.equal(moveTo(doc, 'r', 1), 'r');
  /* while it is dragged the document it was dragged on is not changed */
  const was = map();
  const shown = movedCopy(was, 'r.0.2', 0);
  assert.deepEqual(texts(shown as MindMapDocument, 'r.0'), ['A3', 'A1', 'A2']);
  assert.deepEqual(texts(was, 'r.0'), ['A1', 'A2', 'A3']);
});

test('a node goes under another node with everything under it, and the node it goes under unfolds', () => {
  const doc = map();
  const a2 = present(nodeAt(doc, 'r.0.1'), "nodeAt(doc, 'r.0.1')");
  /* A goes under C, after its last branch (it has none), and takes A1, A2 and A3 with it */
  assert.equal(moveUnder(doc, 'r.0', 'r.2'), 'r.1.0');
  assert.deepEqual(texts(doc, 'r'), ['B', 'C']);
  assert.deepEqual(texts(doc, 'r.1.0'), ['A1', 'A2', 'A3']);
  assert.equal(nodeAt(doc, 'r.1.0.1'), a2, 'the node itself moved, not a copy of it');
  /* at a place among the branches of the node it goes under; one beyond the last is the last */
  nth(present(doc.root.children, 'doc.root.children'), 0).folded = true;
  assert.equal(moveUnder(doc, 'r.1.0.2', 'r.0', 0), 'r.0.0');
  assert.deepEqual(texts(doc, 'r.0'), ['A3', 'B1']);
  assert.equal(present(nodeAt(doc, 'r.0'), "nodeAt(doc, 'r.0')").folded, undefined);
  assert.equal(moveUnder(doc, 'r.1.0.0', 'r', 99), 'r.2');
  assert.deepEqual(texts(doc, 'r'), ['B', 'C', 'A1']);
  /* a node whose last branch went is left without branches */
  assert.equal(moveUnder(doc, 'r.1.0.0', 'r.0'), 'r.0.2');
  assert.equal(present(nodeAt(doc, 'r.1.0'), "nodeAt(doc, 'r.1.0')").children, undefined);
});

test('a node goes under none of its own, nor under itself, and the central topic under none', () => {
  const doc = map();
  assert.match(present(whyNotUnder(doc, 'r.0', 'r.0.1'), "whyNotUnder(doc, 'r.0', 'r.0.1')"), /its own branches/);
  assert.match(present(whyNotUnder(doc, 'r.0', 'r.0'), "whyNotUnder(doc, 'r.0', 'r.0')"), /itself/);
  assert.match(present(whyNotUnder(doc, 'r', 'r.1'), "whyNotUnder(doc, 'r', 'r.1')"), /central topic/);
  assert.equal(whyNotUnder(doc, 'r.0.1', 'r.1'), null);
  /* where it cannot go, nothing changes */
  assert.equal(moveUnder(doc, 'r.0', 'r.0.1'), 'r.0');
  assert.equal(JSON.stringify(doc), JSON.stringify(map()));
  /* the menu offers every node but itself, its own and the node it is under, each with how deep it is */
  assert.deepEqual(
    placesFor(doc, 'r.0.1').map(place => `${place.depth}:${place.text}`),
    ['0:Topic', '2:A1', '2:A3', '1:B', '2:B1', '1:C'],
  );
});

test('a node goes in under the branch before it, and out next to the node it is under', () => {
  const doc = map();
  assert.match(present(whyNotIn(doc, 'r.0.0'), "whyNotIn(doc, 'r.0.0')"), /No branch comes before it/);
  assert.equal(moveIn(doc, 'r.0.0'), 'r.0.0');
  assert.equal(moveIn(doc, 'r.0.1'), 'r.0.0.0');
  assert.deepEqual(texts(doc, 'r.0'), ['A1', 'A3']);
  assert.deepEqual(texts(doc, 'r.0.0'), ['A2']);
  /* out: right after the node it was under */
  assert.equal(moveOut(doc, 'r.0.0.0'), 'r.0.1');
  assert.deepEqual(texts(doc, 'r.0'), ['A1', 'A2', 'A3']);
  assert.equal(present(nodeAt(doc, 'r.0.0'), "nodeAt(doc, 'r.0.0')").children, undefined);
  assert.equal(moveOut(doc, 'r.0.2'), 'r.1');
  assert.deepEqual(texts(doc, 'r'), ['A', 'A3', 'B', 'C']);
  /* a main branch is under the central topic already */
  assert.match(present(whyNotOut(doc, 'r.1'), "whyNotOut(doc, 'r.1')"), /main branch/);
  assert.equal(moveOut(doc, 'r.1'), 'r.1');
});

test('a node is taken away, and the one after it is marked, or the one before it, or the node it was under', () => {
  const doc = map();
  assert.equal(remove(doc, 'r.0.1'), 'r.0.1');
  assert.deepEqual(texts(doc, 'r.0'), ['A1', 'A3']);
  assert.equal(remove(doc, 'r.0.1'), 'r.0.0');
  assert.equal(remove(doc, 'r.0.0'), 'r.0');
  assert.equal(present(nodeAt(doc, 'r.0'), "nodeAt(doc, 'r.0')").children, undefined);
  assert.equal(remove(doc, 'r'), 'r');
  assert.equal(doc.root.text, 'Topic');
});

test('a node with branches folds and unfolds, one at a time or all at once, and its file says so', () => {
  const doc = map();
  toggleFold(doc, 'r.0');
  assert.equal(present(nodeAt(doc, 'r.0'), "nodeAt(doc, 'r.0')").folded, true);
  assert.equal(present(READS['knowledge-mind-map'], "READS['knowledge-mind-map']")(doc), undefined);
  toggleFold(doc, 'r.0');
  assert.equal(present(nodeAt(doc, 'r.0'), "nodeAt(doc, 'r.0')").folded, undefined);
  /* a node with no branches has nothing to fold */
  toggleFold(doc, 'r.2');
  assert.equal(present(nodeAt(doc, 'r.2'), "nodeAt(doc, 'r.2')").folded, undefined);
  foldAll(doc, true);
  assert.deepEqual(
    [
      present(nodeAt(doc, 'r.0'), "nodeAt(doc, 'r.0')").folded,
      present(nodeAt(doc, 'r.1'), "nodeAt(doc, 'r.1')").folded,
      present(nodeAt(doc, 'r.2'), "nodeAt(doc, 'r.2')").folded,
    ],
    [true, true, undefined],
  );
  foldAll(doc, false);
  assert.equal(JSON.stringify(doc), JSON.stringify(map()));
});

test('a node without a colour of its own has the colour of its branch, which a colour of its own changes', () => {
  const doc = map();
  assert.equal(inherited(doc, 'r'), '');
  assert.equal(inherited(doc, 'r.0'), 'blue');
  assert.equal(inherited(doc, 'r.0.1'), 'blue');
  assert.equal(inherited(doc, 'r.1'), 'green');
  assert.equal(inherited(doc, 'r.1.0'), 'red');
  nth(present(doc.root.children, 'doc.root.children'), 0).colour = '#123abc';
  assert.equal(inherited(doc, 'r.0.2'), '#123abc');
});
