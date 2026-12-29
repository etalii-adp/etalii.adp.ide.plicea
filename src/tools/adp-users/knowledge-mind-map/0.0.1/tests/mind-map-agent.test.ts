/* What the mind map offers the agent a person set (service/agent/agent.ts; an experiment): the map in words, and the
   functions that add, change, move and take away its nodes, each answering a new document and leaving the one it was
   given as it was. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agent } from '../service/agent/agent';
import type { MindMapDocument, MindNode } from '../document';
import { nodeAt } from '../format/operations';
import { userTools } from '../../../../../core/loader/set';
import { nth, present } from '../../../../../core/platform/present';

/* what keeps each tool of the user portal from reading a document, by its kind */
const READS = userTools().reads;

const run = (doc: MindMapDocument, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};
const START: MindMapDocument = {
  root: {
    id: 'topic',
    text: 'Launch',
    children: [
      { id: 'why', text: 'Why', children: [{ id: 'need', text: 'The need' }] },
      { id: 'how', text: 'How', children: [{ id: 'risk', text: 'Risks', children: [{ text: 'Cost' }] }] },
      { text: 'Who' },
    ],
  },
};
const texts = (doc: MindMapDocument, path: string): string[] =>
  (present(nodeAt(doc, path), 'nodeAt(doc, path)').children ?? []).map(node => node.text);
const ids = (node: MindNode): boolean => !!node.id && (node.children ?? []).every(ids);

test('the agent reads a map as an outline, and adds nodes under any node, each with an id', () => {
  const described = agent.describe(START);
  assert.match(described, /Central topic: "Launch" \(id topic\)/);
  assert.match(described, /\n- "How" \(id how\)\n {2}- "Risks" \(id risk\)\n {4}- "Cost"\n- "Who"$/);
  const before = structuredClone(START);
  const added = run(before, 'add_node', { parent: 'how', text: 'Plan', position: 0, colour: 'teal', note: 'First' });
  assert.deepEqual(before, START, 'the document it was given stays as it was');
  const doc = present(added.document, 'added.document');
  assert.deepEqual(texts(doc, 'r.1'), ['Plan', 'Risks']);
  assert.equal(present(nodeAt(doc, 'r.1.0'), "nodeAt(doc, 'r.1.0')").colour, 'teal');
  assert.equal(present(nodeAt(doc, 'r.1.0'), "nodeAt(doc, 'r.1.0')").note, 'First');
  assert.ok(ids(doc.root), 'every node it answers has an id');
  assert.equal(
    present(READS['knowledge-mind-map'], "READS['knowledge-mind-map']")(doc),
    undefined,
    'the mind map reads what it answers',
  );
  assert.equal(added.label, 'Add Plan');
  const many = present(
    run(doc, 'add_nodes', { parent: 'who', texts: ['Users', 'Support'] }).document,
    "run(doc, 'add_nodes', { parent: 'who', texts: ['Users', '...",
  );
  assert.deepEqual(texts(many, 'r.2'), ['Users', 'Support']);
});

test('the agent moves a node with everything under it to another parent, and its id stays', () => {
  const moved = run(START, 'move_node', { node: 'risk', parent: 'Why' });
  const doc = present(moved.document, 'moved.document');
  assert.deepEqual(texts(doc, 'r.0'), ['The need', 'Risks']);
  assert.equal(present(nodeAt(doc, 'r.0.1'), "nodeAt(doc, 'r.0.1')").id, 'risk');
  assert.deepEqual(texts(doc, 'r.0.1'), ['Cost']);
  assert.equal(present(nodeAt(doc, 'r.1'), "nodeAt(doc, 'r.1')").children, undefined);
  assert.equal(moved.said, 'Moved "Risks" from under "How" to under "Why", at position 1, with everything under it.');
  /* among its siblings only */
  const first = present(
    run(START, 'move_node', { node: 'Who', position: 0 }).document,
    "run(START, 'move_node', { node: 'Who', position: 0 }).doc...",
  );
  assert.deepEqual(texts(first, 'r'), ['Who', 'Why', 'How']);
  /* under the central topic, at a place */
  const main = present(
    run(START, 'move_node', { node: 'cost', parent: 'topic', position: 1 }).document,
    "run(START, 'move_node', { node: 'cost', parent: 'topic', ...",
  );
  assert.deepEqual(texts(main, 'r'), ['Why', 'Cost', 'How', 'Who']);
});

test('what cannot be done is said, and nothing is changed', () => {
  assert.throws(() => run(START, 'move_node', { node: 'how', parent: 'Cost' }), /"How" cannot go under one of its own/);
  assert.throws(() => run(START, 'move_node', { node: 'Launch', parent: 'why' }), /central topic does not move/);
  assert.throws(() => run(START, 'move_node', { node: 'how' }), /Say where it goes/);
  assert.throws(() => run(START, 'move_node', { node: 'how', position: -1 }), /position is a whole number/);
  assert.throws(
    () => run(START, 'add_node', { parent: 'Nowhere', text: 'X' }),
    /No node says "Nowhere"\. The nodes are:/,
  );
  assert.throws(() => run(START, 'add_node', { parent: 'why', text: ' ' }), /text is a text that is not empty/);
  assert.throws(() => run(START, 'change_node', { node: 'why', colour: 'pink' }), /colour is one of/);
  assert.throws(() => run(START, 'change_node', { node: 'Who', folded: true }), /no branches to fold/);
  assert.throws(() => run(START, 'remove_node', { node: 'topic' }), /central topic stays/);
  const twice = structuredClone(START);
  nth(present(twice.root.children, 'twice.root.children'), 2).text = 'Why';
  assert.throws(() => run(twice, 'remove_node', { node: 'Why' }), /2 nodes say "Why": name one by its id/);
});

test('the agent changes, folds and takes away a node', () => {
  const changed = run(START, 'change_node', { node: 'how', text: 'Approach', folded: true, colour: '#AABBCC' });
  const doc = present(changed.document, 'changed.document');
  assert.deepEqual(
    {
      text: present(nodeAt(doc, 'r.1'), "nodeAt(doc, 'r.1')").text,
      folded: present(nodeAt(doc, 'r.1'), "nodeAt(doc, 'r.1')").folded,
      colour: present(nodeAt(doc, 'r.1'), "nodeAt(doc, 'r.1')").colour,
    },
    { text: 'Approach', folded: true, colour: '#aabbcc' },
  );
  assert.equal(changed.said, 'Changed "How": it says "Approach", coloured #aabbcc, folded.');
  const removed = run(doc, 'remove_node', { node: 'Approach' });
  assert.deepEqual(texts(present(removed.document, 'removed.document'), 'r'), ['Why', 'Who']);
  assert.equal(removed.said, 'Took "Approach" away, with the 2 nodes under it.');
  assert.deepEqual(agent.read(agent.write(present(removed.document, 'removed.document'))), removed.document);
});

test('the agent imports a whole outline as one change, each node under its parent by key, and refuses one that is wrong alone', () => {
  const before = structuredClone(START);
  const done = run(before, 'import_nodes', {
    parent: 'How',
    nodes: [
      { text: 'Plan', key: 'plan' },
      { text: 'Week 1', parent: 'plan', note: 'Kick-off' },
      { text: 'Week 2', parent: 'plan', colour: 'green' },
      { text: 'Bad colour', colour: 'sparkly' },
      { text: 'Lost', parent: 'nowhere' },
      { text: 'Team', parent: 'Launch' },
    ],
  });
  assert.deepEqual(before, START, 'the document it was given stays as it was');
  const doc = present(done.document, 'done.document');
  const how = present(
    present(doc.root.children, 'doc.root.children')[1],
    "present(doc.root.children, 'doc.root.children')[1]",
  );
  const plan = present(
    present(how.children, 'how.children').find(one => one.text === 'Plan'),
    "present(how.children, 'how.children').find(one => one.tex...",
  );
  assert.deepEqual(
    present(plan.children, 'plan.children').map(one => [one.text, one.note, one.colour]),
    [
      ['Week 1', 'Kick-off', undefined],
      ['Week 2', undefined, 'green'],
    ],
  );
  assert.equal(
    present(
      present(doc.root.children, 'doc.root.children').at(-1),
      "present(doc.root.children, 'doc.root.children').at(-1)",
    ).text,
    'Team',
  );
  assert.match(done.said, /^Imported 4 nodes\. Refused 2 .*4: colour is one of .*; 5: No node says "nowhere"/);
  assert.equal(JSON.stringify(doc).includes('Bad colour'), false, 'a node that is refused is not added');
});
