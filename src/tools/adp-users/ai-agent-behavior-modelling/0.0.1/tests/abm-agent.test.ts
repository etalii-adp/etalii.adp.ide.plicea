/* What the Agent behavior modeling diagram offers the agent (service/agent/agent.ts), Link (service/items/items.ts)
   and the Problems (service/checks/checks.ts): the model in words, the functions that change it as the diagram's own
   edits do, each answering a new text and refusing a mistake in words before anything changes; its nodes as Link lists
   them, with the id a linked one shares kept on the file's line of links; and what is found wrong with the file, at
   its lines. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readBehavior } from '../format/body';
import { readRegistration, writeRegistration } from '../format/registration';
import { tool } from '../service/service';
import { checks } from '../service/checks/checks';
import { items } from '../service/items/items';
import { userTools } from '../../../../../core/loader/set';
import { BUG_FIXER, OUTAGE_TRIAGE } from './abm-example';
import { nth, present } from '../../../../../core/platform/present';
import { standIn } from '../../../../../../test/support/stand-in';

const { agent } = tool;
const run = (doc: string, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};
const node = (text: string, place: string) => readBehavior(text).byId.get(place);

test('every function says what it does, and the agent reads a model as its tree with places', () => {
  assert.deepEqual(
    agent.functions.map(one => one.name),
    [
      'add_node',
      'import_nodes',
      'change_node',
      'move_node',
      'remove_node',
      'arrange_diagram',
      'add_note',
      'change_note',
      'remove_note',
    ],
  );
  assert.ok(agent.functions.every(one => one.meta?.title && one.meta.effect));
  assert.ok(Object.values(userTools().agents ?? {}).includes(agent as never));
  const described = agent.describe(OUTAGE_TRIAGE);
  assert.match(described, /^The behavior model holds 20 nodes in 1 root\./);
  assert.match(described, /\n {4}1\.2\.1 \[retry\] Retry up to 3 times: Read the service's health\n/);
  assert.match(described, /\n {8}Note who deployed what/);
  assert.match(agent.describe('# Agent\n'), /no Behavior section yet/);
});

test('a node is added under another, or as the first of a file, and a mistake changes nothing', () => {
  const added = run(BUG_FIXER, 'add_node', {
    kind: 'check',
    label: 'The issue is still open',
    under: '1.1',
    position: 1,
    notes: 'Read its state.',
  });
  assert.equal(added.said, 'Added 1.1.1 "Check: The issue is still open".');
  assert.equal(
    present(
      node(present(added.document, 'added.document'), '1.1.1'),
      "node(present(added.document, 'added.document'), '1.1.1')",
    ).notes,
    'Read its state.',
  );
  assert.equal(
    present(
      node(present(added.document, 'added.document'), '1.1.2'),
      "node(present(added.document, 'added.document'), '1.1.2')",
    ).label,
    'The issue says how to reproduce the bug',
  );
  const first = run('# Agent\n', 'add_node', { kind: 'sequence', label: 'Begin' });
  assert.equal(first.document, '# Agent\n\n## Behavior\n\n- **Do in order:** Begin\n');
  assert.throws(() => run(BUG_FIXER, 'add_node', { kind: 'action', label: 'X', under: '1.2' }), /holds no children/);
  assert.throws(() => run(BUG_FIXER, 'add_node', { kind: 'action', label: 'X', under: '9' }), /No node is at "9"/);
  assert.throws(() => run(BUG_FIXER, 'add_node', { kind: 'jump', label: 'X' }), /kind is one of sequence/);
});

test('a whole behavior is imported in one call, each node under one of the model or of the list', () => {
  const done = run('# Support agent\n', 'import_nodes', {
    nodes: [
      { kind: 'sequence', label: 'Answer a request', key: 'root' },
      { kind: 'fallback', label: 'Know the order', key: 'know', under: 'root' },
      { kind: 'check', label: 'The order number is given', under: 'know' },
      { kind: 'ask', label: 'What is the order number?', under: 'know' },
      { kind: 'retry', label: 'Look the order up', key: 'look', under: 'root', attempts: 2 },
      { kind: 'action', label: 'Query the order system', under: 'look' },
      { kind: 'action', label: 'Under a leaf', under: '1.1.1' },
    ],
  });
  assert.match(done.said, /^Added 6 nodes\. Refused 1 \(by their place in the list, counted from 1\): 7: /);
  assert.deepEqual(
    readBehavior(present(done.document, 'done.document')).nodes.map(
      one => `${one.id} ${one.keywordText}: ${one.label}`,
    ),
    [
      '1 Do in order: Answer a request',
      '1.1 Try in order: Know the order',
      '1.1.1 Check: The order number is given',
      '1.1.2 Ask the user: What is the order number?',
      '1.2 Retry up to 2 times: Look the order up',
      '1.2.1 Do: Query the order system',
    ],
  );
});

test('a node is changed, moved and taken away, and the places that change are said', () => {
  const changed = run(BUG_FIXER, 'change_node', { node: '1.3.1.1.2', attempts: 4, label: 'Run the suite' });
  assert.equal(changed.said, 'Changed 1.3.1.1.2: its label set, it tries 4 times.');
  assert.equal(
    present(
      node(present(changed.document, 'changed.document'), '1.3.1.1.2'),
      "node(present(changed.document, 'changed.document'), '1.3....",
    ).keywordText,
    'Retry up to 4 times',
  );
  const turned = run(BUG_FIXER, 'change_node', { node: '1.1', kind: 'parallel' });
  assert.equal(
    present(
      node(present(turned.document, 'turned.document'), '1.1'),
      "node(present(turned.document, 'turned.document'), '1.1')",
    ).kind,
    'parallel',
  );
  assert.throws(() => run(BUG_FIXER, 'change_node', { node: '1', kind: 'check' }), /children/);
  assert.throws(() => run(BUG_FIXER, 'change_node', { node: '1' }), /Say what to change/);
  const moved = run(BUG_FIXER, 'move_node', { node: '1.4', under: '1.1', position: 1 });
  assert.equal(moved.said, 'Moved 1.4; it is at 1.1.1 now.');
  const removed = run(BUG_FIXER, 'remove_node', { node: '1.5' });
  assert.equal(readBehavior(present(removed.document, 'removed.document')).nodes.length, 12);
});

test('Link lists every node by its place until it is linked, and a linked node keeps its id where it moves', () => {
  const listed = items.items(BUG_FIXER);
  assert.equal(listed.length, 14);
  assert.deepEqual(listed[1], {
    key: '@1.1',
    name: 'Understand the report',
    path: ['Fix the reported bug'],
    what: 'Try in order',
  });
  const linked = present(
    items.update(BUG_FIXER, { key: '@1.2', newId: 'abc123def4', name: 'Write a failing test' }),
    "items.update(BUG_FIXER, { key: '@1.2', newId: 'abc123def4...",
  );
  assert.match(linked, /\*\*Do:\*\* Write a failing test\n/);
  assert.match(linked, /<!-- links: 1\.2=abc123def4 -->\n$/);
  const moved = present(
    run(linked, 'move_node', { node: '1.2', position: 1, under: '1' }).document,
    "run(linked, 'move_node', { node: '1.2', position: 1, unde...",
  );
  assert.deepEqual(
    items.items(moved).find(one => one.id),
    {
      key: 'abc123def4',
      id: 'abc123def4',
      name: 'Write a failing test',
      path: ['Fix the reported bug'],
      what: 'Do',
    },
  );
  assert.equal(
    present(
      items.update(moved, { key: 'abc123def4', name: 'Write a test' }),
      "items.update(moved, { key: 'abc123def4', name: 'Write a t...",
    ).includes('**Do:** Write a test\n'),
    true,
  );
  assert.equal(items.update(BUG_FIXER, { key: '@9', name: 'x' }), undefined);
  assert.ok(items.accepts('abc123') && !items.accepts('has space'));
});

test('what is wrong with the file is found at its lines, and a file beside it that is no registration is reported', async () => {
  const beside = (text: string | undefined) => ({
    text: BUG_FIXER,
    name: 'bug-fixer.md',
    beside: () => Promise.resolve(text),
  });
  assert.deepEqual(await checks(beside('etalii/agent-behavior-modelling\n') as never), []);
  const faulty = await checks(
    standIn({
      ...beside(undefined),
      text: BUG_FIXER.replace('**Check:** The issue', 'The issue'),
    }),
  );
  assert.deepEqual(faulty, [
    {
      message:
        '"The issue says how to reproduce the bug" has no keyword, so it is read as a Do. Start it with one, such as **Do:** or **Check:**.',
      severity: 'warning',
      line: 27,
    },
  ]);
  const other = await checks(beside('etalii/hierarchical-requirement\n'));
  assert.equal(other.length, 1);
  assert.match(
    (other[0] as { message: string }).message,
    /^bug-fixer\.adp is not the registration of this behavior model/,
  );
  assert.deepEqual(await checks(standIn({ text: '# Agent\n', name: 'a.md' })), []);
  assert.ok(userTools().checks?.['ai-agent-behavior-modelling']);
});

test('the agent arranges the diagram, which changes the registration beside the file alone', () => {
  const one = present(
    agent.functions.find(fn => fn.name === 'arrange_diagram'),
    'arrange_diagram',
  );
  assert.equal(agent.beside?.('triage.behavior.md'), 'triage.behavior.adp');
  const node = nth(readBehavior(OUTAGE_TRIAGE).nodes, 1);
  const registration = writeRegistration(readRegistration(undefined), new Map([[node.id, { x: 10, y: 400 }]]));
  const done = one.run(OUTAGE_TRIAGE, {}, { file: 'triage.behavior.md', beside: registration });
  assert.equal(done.document, undefined);
  assert.equal(readRegistration(done.beside).layout.size, 0);
  assert.throws(() => one.run(OUTAGE_TRIAGE, {}, { beside: done.beside }), /already arranged/);
  assert.throws(() => one.run(OUTAGE_TRIAGE, {}), /no registration/);
});
