/* What a person does to the nodes of a mind map with its keys, its context menu and the pointer: each changes the
   document and names the node that is marked afterwards. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MindMapDocument } from '../../src/client/tools/adp/knowledge-mind-map/tools-document';
import {
  addChild,
  addSibling,
  foldAll,
  inherited,
  movedCopy,
  moveTo,
  nodeAt,
  remove,
  toggleFold,
} from '../../src/client/tools/adp/knowledge-mind-map/tools-operations';
import { READS } from '../../src/client/tools/adp/tools-reads';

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
const texts = (doc: MindMapDocument, path: string): string[] => nodeAt(doc, path)!.children!.map(node => node.text);

test('a branch goes under a node, or right after it, and is the node that is marked', () => {
  const doc = map();
  assert.equal(addChild(doc, 'r.2', 'C1'), 'r.2.0');
  assert.deepEqual(texts(doc, 'r.2'), ['C1']);
  assert.equal(addSibling(doc, 'r.0.0', 'A1½'), 'r.0.1');
  assert.deepEqual(texts(doc, 'r.0'), ['A1', 'A1½', 'A2', 'A3']);
  /* the central topic has no siblings: it gets a branch */
  assert.equal(addSibling(doc, 'r', 'D'), 'r.3');
  /* a folded node is unfolded to show what was added under it */
  doc.root.children![1].folded = true;
  addChild(doc, 'r.1', 'B2');
  assert.equal(doc.root.children![1].folded, undefined);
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

test('a node is taken away, and the one after it is marked, or the one before it, or the node it was under', () => {
  const doc = map();
  assert.equal(remove(doc, 'r.0.1'), 'r.0.1');
  assert.deepEqual(texts(doc, 'r.0'), ['A1', 'A3']);
  assert.equal(remove(doc, 'r.0.1'), 'r.0.0');
  assert.equal(remove(doc, 'r.0.0'), 'r.0');
  assert.equal(nodeAt(doc, 'r.0')!.children, undefined);
  assert.equal(remove(doc, 'r'), 'r');
  assert.equal(doc.root.text, 'Topic');
});

test('a node with branches folds and unfolds, one at a time or all at once, and its file says so', () => {
  const doc = map();
  toggleFold(doc, 'r.0');
  assert.equal(nodeAt(doc, 'r.0')!.folded, true);
  assert.equal(READS.mindmap(doc), undefined);
  toggleFold(doc, 'r.0');
  assert.equal(nodeAt(doc, 'r.0')!.folded, undefined);
  /* a node with no branches has nothing to fold */
  toggleFold(doc, 'r.2');
  assert.equal(nodeAt(doc, 'r.2')!.folded, undefined);
  foldAll(doc, true);
  assert.deepEqual(
    [nodeAt(doc, 'r.0')!.folded, nodeAt(doc, 'r.1')!.folded, nodeAt(doc, 'r.2')!.folded],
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
  doc.root.children![0].colour = '#123abc';
  assert.equal(inherited(doc, 'r.0.2'), '#123abc');
});
