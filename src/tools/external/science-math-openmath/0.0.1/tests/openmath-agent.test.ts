/* What an OpenMath sheet offers the agent (service/agent/agent.ts, etalii.adp spec 122, part G): it reads the cards in
   words with their steps as Popcorn, finds and describes symbols, and every function changes the file through the
   changes the designer makes; a formula that is no Popcorn, an unknown symbol or id is refused with why. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { agent } from '../service/agent/agent';
import { notationsOf } from '../format/notations';
import { readSheet, stepMeaning } from '../format/sheet';
import { popcornOf } from '../format/popcorn-of';
import { nth, present } from '../../../../../core/platform/present';

const run = (doc: string, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};
const notations = notationsOf();
const stepsOf = (doc: string) =>
  readSheet(doc, notations).sheet.cards.flatMap(card =>
    card.steps.map(step => ({ card: card.id, id: step.id, ...stepMeaning(step, notations), why: step.why })),
  );

test('every function says what it does and asks for typed values, never a text of JSON nor one named item', () => {
  assert.equal(agent.functions.length, 18);
  for (const one of agent.functions) {
    assert.ok(one.meta?.title && one.meta.effect, one.name);
    for (const [name, parameter] of Object.entries(one.parameters.properties)) {
      assert.notEqual(name, 'item', one.name);
      assert.notEqual((parameter as { type?: string }).type, 'object', `${one.name}.${name}`);
    }
  }
});

test('the agent writes a derivation, reads it back and finds symbols', () => {
  assert.match(run(newEmptyFile(), 'read_sheet', {}).said, /no cards yet/);
  const one = present(
    run(newEmptyFile(), 'add_formula', { popcorn: '($x + 1) ^ 2', label: 'Square' }).document,
    "run(newEmptyFile(), 'add_formula', { popcorn: '($x + 1) ^...",
  );
  const [first] = stepsOf(one);
  const two = present(
    run(one, 'add_step', { after: present(first, 'first').id, popcorn: '$x ^ 2 + 2 * $x + 1', why: 'expanding' })
      .document,
    "run(one, 'add_step', { after: present(first, 'first').id,...",
  );
  const steps = stepsOf(two);
  assert.equal(steps.length, 2);
  assert.equal(present(steps[1], 'steps[1]').relation?.name, 'eq');
  assert.equal(present(steps[1], 'steps[1]').why, 'expanding');
  const read = run(two, 'read_sheet', {}).said;
  assert.match(read, /label "Square"/);
  assert.match(read, /relation1\.eq \$x\^2 \+ 2 \* \$x \+ 1 {3}\[why: expanding\]/);
  assert.match(run(two, 'find_symbols', { query: 'sine', limit: 3 }).said, /transc1\.sin/);
  assert.match(run(two, 'describe_symbol', { cd: 'arith1', name: 'plus' }).said, /^arith1\.plus \(application/);
});

test('terms are replaced, defined, put back and renamed, and the sheet is arranged', () => {
  let doc = newExampleFile();
  doc = present(
    run(doc, 'replace_term', { step: 's1', term: '1.1', popcorn: '$y' }).document,
    "run(doc, 'replace_term', { step: 's1', term: '1.1', popco...",
  );
  assert.equal(popcornOf(present(stepsOf(doc)[0], 'stepsOf(doc)[0]').om), '($y + 1)^2');
  doc = present(
    run(doc, 'rename_variable', { step: 's1', from: 'y', to: 'z' }).document,
    "run(doc, 'rename_variable', { step: 's1', from: 'y', to: ...",
  );
  assert.equal(popcornOf(present(stepsOf(doc)[0], 'stepsOf(doc)[0]').om), '($z + 1)^2');
  doc = present(
    run(doc, 'make_definition', { step: 's1', term: '1', name: 'u' }).document,
    "run(doc, 'make_definition', { step: 's1', term: '1', name...",
  );
  assert.equal(
    popcornOf(
      present(
        stepsOf(doc).find(step => step.id === 's1'),
        "stepsOf(doc).find(step => step.id === 's1')",
      ).om,
    ),
    '#u^2',
  );
  assert.ok(stepsOf(doc).some(step => popcornOf(step.om) === '($u := $z + 1):u'));
  doc = present(
    run(doc, 'put_definition_back', { definition: 'u' }).document,
    "run(doc, 'put_definition_back', { definition: 'u' }).docu...",
  );
  assert.equal(
    popcornOf(
      present(
        stepsOf(doc).find(step => step.id === 's1'),
        "stepsOf(doc).find(step => step.id === 's1')",
      ).om,
    ),
    '($z + 1)^2',
  );
  assert.equal(stepsOf(doc).length, 4);
  doc = present(
    run(doc, 'set_attribution', { step: 's4', term: '1', key: 'sts.type', popcorn: 'setname1.R' }).document,
    "run(doc, 'set_attribution', { step: 's4', term: '1', key:...",
  );
  assert.match(
    present(
      popcornOf(
        present(
          stepsOf(doc).find(step => step.id === 's4'),
          "stepsOf(doc).find(step => step.id === 's4')",
        ).om,
      ),
      "popcornOf(present(stepsOf(doc).find(step => step.id === '...",
    ),
    /\{sts\.type -> setname1\.R\}/,
  );
  doc = present(
    run(doc, 'set_step', { step: 's2', relation: 'relation1.leq', why: '' }).document,
    "run(doc, 'set_step', { step: 's2', relation: 'relation1.l...",
  );
  const s2 = present(
    stepsOf(doc).find(step => step.id === 's2'),
    "stepsOf(doc).find(step => step.id === 's2')",
  );
  assert.equal(s2.relation?.name, 'leq');
  assert.equal(s2.why, undefined);
  doc = present(
    run(doc, 'move_cards', { cards: ['c2'], dx: 100, dy: 0 }).document,
    "run(doc, 'move_cards', { cards: ['c2'], dx: 100, dy: 0 })...",
  );
  doc = present(
    run(doc, 'frame_cards', { cards: ['c1', 'c2'], title: 'Algebra' }).document,
    "run(doc, 'frame_cards', { cards: ['c1', 'c2'], title: 'Al...",
  );
  assert.equal(
    present(readSheet(doc, notations).sheet.frames[0], 'readSheet(doc, notations).sheet.frames[0]').title,
    'Algebra',
  );
  doc = present(
    run(doc, 'add_branch', { from: 's2', popcorn: '$z ^ 2 + 1' }).document,
    "run(doc, 'add_branch', { from: 's2', popcorn: '$z ^ 2 + 1...",
  );
  assert.equal(readSheet(doc, notations).sheet.cards.length, 3);
  doc = present(
    run(doc, 'remove_parts', { parts: ['c2'] }).document,
    "run(doc, 'remove_parts', { parts: ['c2'] }).document",
  );
  assert.equal(readSheet(doc, notations).sheet.cards.length, 2);
});

test('what is wrong in what was asked is refused with why', () => {
  const doc = newExampleFile();
  assert.throws(() => run(doc, 'add_formula', { popcorn: '$x + ' }), /no formula of Popcorn: The formula ends/);
  assert.throws(
    () => run(doc, 'add_step', { after: 's1', popcorn: '1', relation: 'relation1.nope' }),
    /no dictionary here has the symbol/i,
  );
  assert.throws(() => run(doc, 'add_step', { after: 'nothing', popcorn: '1' }), /No card or step has the id "nothing"/);
  assert.throws(() => run(doc, 'replace_term', { step: 's1', term: '9.9', popcorn: '1' }), /no term at 9\.9/);
  assert.throws(() => run(doc, 'remove_parts', { parts: ['zz'] }), /Nothing has the id zz/);
});

test('a card is labelled, numbered and marked, and a frame retitled, sized and collapsed', () => {
  let doc = newEmptyFile();
  const act = (name: string, args: Record<string, unknown>): string => {
    const done = run(doc, name, args);
    doc = present(done.document, name);
    return done.said;
  };
  act('add_formula', { popcorn: '$x + 1', label: 'Old' });
  const sheet = () => readSheet(doc, notations).sheet;
  const card = nth(sheet().cards, 0).id;
  act('set_card', { card, label: '(A)', numbered: true, definition: true });
  assert.deepEqual(
    [nth(sheet().cards, 0).label, nth(sheet().cards, 0).numbered, nth(sheet().cards, 0).definition],
    ['(A)', true, true],
  );
  act('set_card', { card, label: '', definition: false });
  assert.deepEqual([nth(sheet().cards, 0).label, nth(sheet().cards, 0).definition], [undefined, undefined]);
  act('frame_cards', { cards: [card], title: 'Losses' });
  const frame = nth(sheet().frames, 0).id;
  act('set_frame', { frame, title: 'Proof', collapsed: true, width: 400 });
  assert.deepEqual(
    [nth(sheet().frames, 0).title, nth(sheet().frames, 0).collapsed, nth(sheet().frames, 0).width],
    ['Proof', true, 400],
  );
  assert.throws(() => run(doc, 'set_card', { card }), /Say what to set/);
  assert.throws(() => run(doc, 'set_frame', { frame: 'none', title: 'x' }), /No frame has the id/);
});
