/* The Markdown file of a behavior model as the standalone IDE's Agent Behavior Modelling diagram reads and writes it
   (format/): the tree under the Behavior heading, each edit a splice of the lines it is about so that everything else
   comes back byte for byte, the Plicea line of links following the nodes to their new places, what is found wrong,
   and the registration that keeps where nodes were dragged to. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findingsOf, readBehavior } from '../format/body';
import { addNode, moveAmong, moveNode, removeNode, setKind, setLabel, setNotes, withLinks } from '../format/edit';
import { readRegistration, writeRegistration } from '../format/registration';
import { arranged, computed } from '../format/layout';
import { arrange, dropNode } from '../format/arrange';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { BUG_FIXER, RESEARCH_ASSISTANT, RESEARCH_REGISTRATION } from './abm-example';
import { present } from '../../../../../core/platform/present';

const text = (edited: { text?: string; refused?: string }): string => {
  assert.equal(edited.refused, undefined);
  return present(edited.text, 'edited.text');
};
const outline = (source: string): string[] =>
  readBehavior(source).nodes.map(node => `${node.id} ${node.kind} ${node.label}`);

test('the tree is the list under the Behavior heading, each item a node with its children and notes', () => {
  const behavior = readBehavior(BUG_FIXER);
  assert.equal(behavior.nodes.length, 14);
  assert.deepEqual(outline(BUG_FIXER).slice(0, 5), [
    '1 sequence Fix the reported bug',
    '1.1 fallback Understand the report',
    '1.1.1 check The issue says how to reproduce the bug',
    '1.1.2 ask How can the bug be reproduced?',
    '1.2 action Write a test that fails because of the bug',
  ]);
  const retry = present(
    behavior.nodes.find(node => node.kind === 'retry'),
    "behavior.nodes.find(node => node.kind === 'retry')",
  );
  assert.deepEqual([retry.id, retry.attempts, retry.keywordText], ['1.3.1.1.2', 2, 'Retry up to 2 times']);
  assert.match(present(behavior.byId.get('1.2'), "behavior.byId.get('1.2')").notes, /^Run it, and see it fail/);
  assert.deepEqual(findingsOf(behavior), []);
});

test('an edit changes only its own lines, and the rest of the file comes back byte for byte', () => {
  const crlf = BUG_FIXER.replace(/\n/g, '\r\n');
  const renamed = text(setLabel(crlf, '1.2', 'Write a failing test'));
  assert.equal(renamed.replace('Write a failing test', 'Write a test that fails because of the bug'), crlf);
  assert.equal(text(setLabel(BUG_FIXER, '1.2', 'Write a test that fails because of the bug')), BUG_FIXER);
  const noted = text(setNotes(BUG_FIXER, '1.1.1', 'Look in the issue first.\nThen in its comments.'));
  assert.equal(
    present(readBehavior(noted).byId.get('1.1.1'), "readBehavior(noted).byId.get('1.1.1')").notes,
    'Look in the issue first.\nThen in its comments.',
  );
  assert.equal(text(setNotes(noted, '1.1.1', '')), BUG_FIXER);
});

test('a node is added, moved, turned and taken away as the diagram does it, and refused where it cannot be', () => {
  const added = addNode(BUG_FIXER, '1.1', 1, 'action', 'Search earlier issues');
  assert.equal(added.refused, undefined);
  assert.equal(added.refused === undefined && added.id, '1.1.2');
  assert.equal(
    present(readBehavior(text(added)).byId.get('1.1.3'), "readBehavior(text(added)).byId.get('1.1.3')").label,
    'How can the bug be reproduced?',
  );
  assert.match(addNode(BUG_FIXER, '1.2', undefined, 'action').refused ?? '', /holds no children/);
  assert.match(setKind(BUG_FIXER, '1', 'check').refused ?? '', /children/);
  const moved = moveNode(BUG_FIXER, '1.4', '1.1', 0);
  assert.equal(moved.refused === undefined && moved.id, '1.1.1');
  assert.deepEqual(outline(text(moved)).slice(1, 4), [
    '1.1 fallback Understand the report',
    '1.1.1 delegate Review the change with the [pull request reviewer](../pull-request-reviewer/pull-request-reviewer.md)',
    '1.1.2 check The issue says how to reproduce the bug',
  ]);
  assert.match(moveNode(BUG_FIXER, '1', '1.1').refused ?? '', /beneath itself/);
  assert.deepEqual(
    outline(text(moveAmong(BUG_FIXER, '1.2', -1)))[1],
    '1.1 action Write a test that fails because of the bug',
  );
  const removed = text(removeNode(BUG_FIXER, '1.3'));
  assert.equal(readBehavior(removed).nodes.length, 8);
  assert.ok(!removed.includes('**Repeat until:**'));
});

test('the line of links follows each linked node to its new place, and goes with the last link', () => {
  const linked = withLinks(BUG_FIXER, new Map([['1.2', 'abc123']]));
  assert.match(linked, /\n<!-- links: 1\.2=abc123 -->\n?$/);
  assert.equal(readBehavior(linked).links.get('1.2'), 'abc123');
  const moved = text(moveAmong(linked, '1.2', -1));
  assert.deepEqual([...readBehavior(moved).links], [['1.1', 'abc123']]);
  assert.deepEqual([...readBehavior(text(removeNode(moved, '1.1'))).links], []);
  assert.equal(withLinks(linked, new Map()), BUG_FIXER);
});

test('what is wrong is said in the definition’s words, at its line', () => {
  const wrong = '# A\n\n## Behavior\n\n- Plain item\n- **Do in order:** Empty\n- **Ask approval before:** Nothing\n';
  assert.deepEqual(
    findingsOf(readBehavior(wrong)).map(finding => [finding.code, finding.severity, finding.line + 1, finding.node]),
    [
      ['abm.no-keyword', 'warning', 5, '1'],
      ['abm.several-roots', 'warning', 6, '2'],
      ['abm.empty-composite', 'warning', 6, '2'],
      ['abm.decorator-children', 'error', 7, '3'],
    ],
  );
  assert.equal(
    findingsOf(readBehavior(wrong))[0].message,
    '"Plain item" has no keyword, so it is read as a Do. Start it with one, such as **Do:** or **Check:**.',
  );
  assert.equal(findingsOf(readBehavior('# Agent\n\nNothing yet.\n'))[0].severity, 'info');
});

test('the first node of a file without a Behavior section starts one', () => {
  const made = text(addNode('# Agent\n\nWhat it does.\n', undefined, undefined, 'sequence', 'Begin'));
  assert.equal(made, '# Agent\n\nWhat it does.\n\n## Behavior\n\n- **Do in order:** Begin\n');
});

test('the registration keeps where dragged nodes are, and everything it does not know as written', () => {
  const registration = readRegistration(RESEARCH_REGISTRATION);
  assert.deepEqual([...registration.layout], [['1.2', { x: 360, y: 160 }]]);
  assert.equal(writeRegistration(registration, registration.layout), RESEARCH_REGISTRATION.replace(/\r\n/g, '\n'));
  assert.match(readRegistration('etalii/other\n').unreadable, /first line/);
  /* a stored height moves the row down with everything beneath it */
  const behavior = readBehavior(RESEARCH_ASSISTANT);
  const plain = computed(behavior);
  const placed = arranged(behavior, registration.layout);
  assert.equal(present(placed.get('1.2'), "placed.get('1.2')").y, 160);
  assert.ok(present(placed.get('1.2'), "placed.get('1.2')").y > present(plain.get('1.2'), "plain.get('1.2')").y);
  /* Arrange forgets the stored places */
  const done = arrange(RESEARCH_ASSISTANT, RESEARCH_REGISTRATION);
  assert.equal(done.refused, undefined);
  assert.equal(done.refused === undefined && done.registration, 'etalii/agent-behavior-modelling\n');
});

test('a dragged node is stored at its new height, and moves among its siblings past their middles', () => {
  const behavior = readBehavior(BUG_FIXER);
  const corners = computed(behavior);
  const second = present(corners.get('1.2'), "corners.get('1.2')");
  const lower = dropNode(BUG_FIXER, undefined, '1.2', { x: second.x, y: second.y + 40 });
  assert.equal(lower.refused, undefined);
  /* the row it is in moves down with it, and everything beneath them, as the standalone diagram stores it */
  const stored = readRegistration(lower.refused === undefined ? lower.registration : '').layout;
  assert.deepEqual(
    [stored.get('1.2'), stored.get('1.1'), stored.get('1.1.1')?.y],
    [
      { x: second.x, y: second.y + 40 },
      { x: present(corners.get('1.1'), "corners.get('1.1')").x, y: second.y + 40 },
      present(corners.get('1.1.1'), "corners.get('1.1.1')").y + 40,
    ],
  );
  assert.equal(lower.refused === undefined && lower.body, undefined);
  const third = present(corners.get('1.3'), "corners.get('1.3')");
  const past = dropNode(BUG_FIXER, undefined, '1.2', { x: third.x + 120, y: second.y });
  assert.equal(past.refused === undefined && past.id, '1.3');
});

test('a new model starts from the example or empty, and both read without a finding', () => {
  for (const made of [newExampleFile('Support agent'), newEmptyFile('Support agent')]) {
    assert.deepEqual(
      findingsOf(readBehavior(made)).filter(finding => finding.severity !== 'info'),
      [],
    );
  }
  assert.ok(readBehavior(newExampleFile('Support agent')).nodes.length > 2);
  assert.equal(readBehavior(newEmptyFile('Support agent')).nodes.length, 0);
});
