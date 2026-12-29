/* What "Copy hierarchy" puts on the clipboard, and what the agent reads by the same words. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MindMapDocument, MindNode } from '../document';
import { hierarchyText } from '../format/hierarchy-text';
import { agent } from '../service/agent/agent';
import { nth, present } from '../../../../../core/platform/present';

const START: MindMapDocument = {
  root: {
    id: 'topic',
    text: 'Launch',
    children: [
      { id: 'why', text: 'Why', children: [{ text: 'The need' }] },
      { id: 'how', text: 'How', folded: true, children: [{ text: 'Risks', children: [{ text: 'Cost' }] }] },
    ],
  },
};

test('a node is copied with all under it, folded branches too, each level with a bullet of its own', () => {
  assert.equal(
    hierarchyText(START.root),
    ['• Launch', '  ◦ Why', '    ▪ The need', '  ◦ How', '    ▪ Risks', '      ▫ Cost'].join('\n'),
  );
});

test('a branch is copied from itself on, and one without branches is its own line', () => {
  const branches = present(START.root.children, 'START.root.children');
  assert.equal(hierarchyText(nth(branches, 1)), '• How\n  ◦ Risks\n    ▪ Cost');
  assert.equal(hierarchyText({ text: 'Alone' }), '• Alone');
});

test('the other lines of a node are under the text of its first', () => {
  assert.equal(
    hierarchyText({ text: 'One\nTwo', children: [{ text: 'Three\r\nFour' }] }),
    '• One\n  Two\n  ◦ Three\n    Four',
  );
});

test('a map deeper than there are bullets starts over, and stays the same bullet on one level', () => {
  let node: MindNode = { text: 'L6' };
  for (let level = 5; level >= 0; level--) {
    node = { text: `L${level}`, children: [node, { text: 'Beside' }] };
  }
  const lines = hierarchyText(node).split('\n');
  const bullets = new Map<number, Set<string>>();
  for (const line of lines) {
    const level = (line.length - line.trimStart().length) / 2;
    bullets.set(level, (bullets.get(level) ?? new Set()).add(line.trimStart().slice(0, 1)));
  }
  assert.deepEqual(
    [...bullets].sort(([a], [b]) => a - b).map(([, used]) => [...used].join('')),
    ['•', '◦', '▪', '▫', '‣', '•', '◦'],
  );
});

test('the agent reads the hierarchy of a node, or of the whole map, and changes nothing', () => {
  const read = present(
    agent.functions.find(one => one.name === 'read_hierarchy'),
    'read_hierarchy',
  );
  assert.deepEqual(read.run(START, { node: 'how' }), { said: '• How\n  ◦ Risks\n    ▪ Cost' });
  assert.deepEqual(read.run(START, {}), { said: hierarchyText(START.root) });
  assert.throws(() => read.run(START, { node: 'Nowhere' }), /No node says "Nowhere"/);
});
