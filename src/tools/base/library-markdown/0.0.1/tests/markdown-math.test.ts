/* Math in Markdown (etalii.adp spec 123, FR-022, research R3): read with math, $…$ and $$…$$ are formulas whose _ and *
   stay theirs; read without it, the text is as it was. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Nodes } from 'mdast';
import { treeOf } from '../client/markdown';

const types = (node: Nodes): string[] => [
  node.type,
  ...('children' in node ? (node.children as Nodes[]).flatMap(types) : []),
];

test('a formula is one node, its subscripts and stars its own', () => {
  const tree = treeOf('The mean $a_1 * b_1$ and *this*.\n\n$$\n\\sum_{i=1}^n x_i\n$$\n', { math: true });
  const all = types(tree);
  assert.equal(all.filter(type => type === 'inlineMath').length, 1);
  assert.equal(all.filter(type => type === 'math').length, 1);
  assert.equal(all.filter(type => type === 'emphasis').length, 1);
  const paragraph = tree.children[0] as Extract<Nodes, { type: 'paragraph' }>;
  const formula = paragraph.children.find(one => one.type === 'inlineMath') as { value: string };
  assert.equal(formula.value, 'a_1 * b_1');
});

test('a formula between $$ on one line is one formula, which a paragraph of its own draws as a display', () => {
  const all = types(treeOf('$$E = m c^2$$\n', { math: true }));
  assert.deepEqual(all, ['root', 'paragraph', 'inlineMath']);
});

test('without math a dollar is text', () => {
  const all = types(treeOf('Costs $5 and $6.', {}));
  assert.ok(!all.includes('inlineMath'));
});
