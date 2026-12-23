/* The Markdown file of a behavior model as the standalone IDE's Agent Behavior Modelling diagram reads and writes it
   (format/): the tree under the Behavior heading, each edit a splice of the lines it is about so that everything else
   comes back byte for byte, the Plicea line of links following the nodes to their new places, what is found wrong,
   and the registration that keeps where nodes were dragged to. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findingsOf, readBehavior } from '../format/body';
import { addNode, moveAmong, moveNode, removeNode, setKind, setLabel, setNotes, withLinks } from '../format/edit';
import { readRegistration, writeRegistration } from '../format/registration';
import { arranged, computed, drawnAfter } from '../format/layout';
import { arrange, dropNode } from '../format/arrange';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { laidLanding, laidOut, landingIn, landingOf, offsetsOf } from '../client/opened';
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

/* three steps that say the same, the first and the last with a step beneath them */
const TWINS = [
  '# Twins',
  '',
  '## Behavior',
  '',
  '- **Do in order:** Work',
  '  - **Do:** Step',
  '    - **Do:** Under the first',
  '  - **Do:** Step',
  '  - **Do:** Other',
  '',
].join('\n');

test('what is drawn of a node follows it to the place a move gives it', () => {
  const before = readBehavior(BUG_FIXER);
  let next = 0;
  const fresh = (): string => `n${next++}`;
  const names = drawnAfter(undefined, new Map(), before, fresh);
  assert.equal(new Set(names.values()).size, before.nodes.length);
  const named = (behavior: ReturnType<typeof readBehavior>, drawn: ReadonlyMap<string, string>): Map<string, string> =>
    new Map(behavior.nodes.map(node => [present(drawn.get(node.id), 'drawn.get(node.id)'), node.label]));
  /* the first child, with what is beneath it, moved behind the second: every node keeps what it is drawn as */
  const moved = readBehavior(text(moveNode(BUG_FIXER, '1.1', '1', 2)));
  assert.notEqual(moved.byId.get('1.1')?.label, before.byId.get('1.1')?.label);
  assert.deepEqual(named(moved, drawnAfter(before, names, moved, fresh)), named(before, names));
  /* a label typed over stays the node it was, a node that is added is a new one, and one taken away frees nothing */
  const typed = readBehavior(text(setLabel(BUG_FIXER, '1.2', 'Another label')));
  assert.equal(drawnAfter(before, names, typed, fresh).get('1.2'), names.get('1.2'));
  const added = readBehavior(text(addNode(BUG_FIXER, '1', 0, 'action', 'New')));
  const after = drawnAfter(before, names, added, fresh);
  assert.ok(![...names.values()].includes(present(after.get('1.1'), "after.get('1.1')")));
  assert.equal(after.get('1.2'), names.get('1.1'));
  const removed = readBehavior(text(removeNode(BUG_FIXER, '1.1')));
  assert.equal(drawnAfter(before, names, removed, fresh).get('1.1'), names.get('1.2'));
});

test('two nodes that say the same are told apart by where the drop says it put them', () => {
  const before = readBehavior(TWINS);
  let next = 0;
  const names = drawnAfter(undefined, new Map(), before, () => `n${next++}`);
  const corners = computed(before);
  const [first, second] = [
    present(corners.get('1.1'), "corners.get('1.1')"),
    present(corners.get('1.2'), "corners.get('1.2')"),
  ];
  const drop = dropNode(TWINS, undefined, '1.1', { x: second.x + 20, y: first.y });
  assert.equal(drop.refused, undefined);
  const made = drop.refused === undefined ? drop : assert.fail();
  assert.deepEqual(
    [...present(made.places, 'made.places')].filter(([from, to]) => from !== to),
    [
      ['1.1', '1.2'],
      ['1.1.1', '1.2.1'],
      ['1.2', '1.1'],
    ],
  );
  const after = readBehavior(present(made.body, 'made.body'));
  const drawn = drawnAfter(before, names, after, () => `n${next++}`, made.places);
  assert.deepEqual(
    [drawn.get('1.2'), drawn.get('1.2.1'), drawn.get('1.1'), drawn.get('1.3')],
    [names.get('1.1'), names.get('1.1.1'), names.get('1.2'), names.get('1.3')],
  );
});

test('a node that is let go is drawn where its files draw it, whichever of the two has arrived', () => {
  for (const [source, registration] of [
    [RESEARCH_ASSISTANT, RESEARCH_REGISTRATION],
    [BUG_FIXER, undefined],
    [TWINS, undefined],
  ] as const) {
    const before = readBehavior(source);
    const stored = readRegistration(registration).layout;
    const corners = arranged(before, stored);
    const row = present(before.byId.get('1'), "before.byId.get('1')").children;
    const [first, last] = [
      present(corners.get(row[0]), 'corners.get(row[0])'),
      present(corners.get(row[row.length - 1]), 'corners.get(last)'),
    ];
    /* the first of the row dropped behind the last, a little lower */
    const drop = dropNode(source, registration, row[0], { x: last.x + 20, y: first.y + 25 });
    const made = drop.refused === undefined ? drop : assert.fail(drop.refused);
    const landing = landingOf({ text: source, registration }, made);
    const body = present(made.body, 'made.body');
    const at = (laid: ReturnType<typeof laidOut>, places?: ReadonlyMap<string, string>): Map<string, string> =>
      new Map(
        laid.boxes.map(box => [places?.get(box.node.id) ?? box.node.id, `${box.x.toFixed(1)},${box.y.toFixed(1)}`]),
      );
    const saved = at(laidOut(readBehavior(body), landing.stored));
    /* neither file has arrived, the nodes still have the ids of before; then the page's text alone */
    assert.equal(landingIn(landing, source, registration), landing);
    assert.deepEqual(at(laidLanding(before, source, landing), made.places), saved);
    assert.equal(landingIn(landing, body, registration), landing);
    assert.deepEqual(at(laidLanding(readBehavior(body), body, landing)), saved);
    /* the registration alone */
    assert.equal(landingIn(landing, source, made.registration), landing);
    /* both, or an edit of somebody else in between: the files are drawn as they are */
    assert.equal(landingIn(landing, body, made.registration), null);
    assert.equal(landingIn(landing, source + '\n', registration), null);
    assert.equal(landingIn(null, source, registration), null);
    /* while the node is dragged, the others step aside to the same places */
    const offsets = offsetsOf(before, corners, landing);
    const lands = arranged(readBehavior(body), landing.stored);
    for (const node of before.nodes) {
      const [from, offset, to] = [
        present(corners.get(node.id), 'corners.get(node.id)'),
        present(offsets.get(node.id), 'offsets.get(node.id)'),
        present(lands.get(made.places?.get(node.id) ?? node.id), 'lands.get(node.id)'),
      ];
      assert.deepEqual({ x: from.x + offset.dx, y: from.y + offset.dy }, to);
    }
  }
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
