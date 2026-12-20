/* What an OpenMath sheet offers the agent (service/agent/agent.ts, etalii.adp spec 122, part G): it reads the cards in
   words with their steps as Popcorn, finds and describes symbols, and every function changes the file through the
   changes the designer makes; a formula that is no Popcorn, an unknown symbol or id is refused with why. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { agent } from '../service/agent/agent';
import { notationsOf } from '../format/notations';
import { readSheet, stepMeaning } from '../format/sheet';
import { popcornOf } from '../format/popcorn';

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
  assert.equal(agent.functions.length, 16);
  for (const one of agent.functions) {
    assert.ok(one.meta?.title && one.meta.effect, one.name);
    for (const [name, parameter] of Object.entries(one.parameters.properties ?? {})) {
      assert.notEqual(name, 'item', one.name);
      assert.notEqual((parameter as { type?: string }).type, 'object', `${one.name}.${name}`);
    }
  }
});

test('the agent writes a derivation, reads it back and finds symbols', () => {
  assert.match(run(newEmptyFile(), 'read_sheet', {}).said, /no cards yet/);
  const one = run(newEmptyFile(), 'add_formula', { popcorn: '($x + 1) ^ 2', label: 'Square' }).document!;
  const [first] = stepsOf(one);
  const two = run(one, 'add_step', { after: first!.id, popcorn: '$x ^ 2 + 2 * $x + 1', why: 'expanding' }).document!;
  const steps = stepsOf(two);
  assert.equal(steps.length, 2);
  assert.equal(steps[1]!.relation?.name, 'eq');
  assert.equal(steps[1]!.why, 'expanding');
  const read = run(two, 'read_sheet', {}).said;
  assert.match(read, /label "Square"/);
  assert.match(read, /relation1\.eq \$x\^2 \+ 2 \* \$x \+ 1 {3}\[why: expanding\]/);
  assert.match(run(two, 'find_symbols', { query: 'sine', limit: 3 }).said, /transc1\.sin/);
  assert.match(run(two, 'describe_symbol', { cd: 'arith1', name: 'plus' }).said, /^arith1\.plus \(application/);
});

test('terms are replaced, defined, put back and renamed, and the sheet is arranged', () => {
  let doc = newExampleFile();
  doc = run(doc, 'replace_term', { step: 's1', term: '1.1', popcorn: '$y' }).document!;
  assert.equal(popcornOf(stepsOf(doc)[0]!.om), '($y + 1)^2');
  doc = run(doc, 'rename_variable', { step: 's1', from: 'y', to: 'z' }).document!;
  assert.equal(popcornOf(stepsOf(doc)[0]!.om), '($z + 1)^2');
  doc = run(doc, 'make_definition', { step: 's1', term: '1', name: 'u' }).document!;
  assert.equal(popcornOf(stepsOf(doc).find(step => step.id === 's1')!.om), '#u^2');
  assert.ok(stepsOf(doc).some(step => popcornOf(step.om) === '($u := $z + 1):u'));
  doc = run(doc, 'put_definition_back', { definition: 'u' }).document!;
  assert.equal(popcornOf(stepsOf(doc).find(step => step.id === 's1')!.om), '($z + 1)^2');
  assert.equal(stepsOf(doc).length, 4);
  doc = run(doc, 'set_attribution', { step: 's4', term: '1', key: 'sts.type', popcorn: 'setname1.R' }).document!;
  assert.match(popcornOf(stepsOf(doc).find(step => step.id === 's4')!.om)!, /\{sts\.type -> setname1\.R\}/);
  doc = run(doc, 'set_step', { step: 's2', relation: 'relation1.leq', why: '' }).document!;
  const s2 = stepsOf(doc).find(step => step.id === 's2')!;
  assert.equal(s2.relation?.name, 'leq');
  assert.equal(s2.why, undefined);
  doc = run(doc, 'move_cards', { cards: ['c2'], dx: 100, dy: 0 }).document!;
  doc = run(doc, 'frame_cards', { cards: ['c1', 'c2'], title: 'Algebra' }).document!;
  assert.equal(readSheet(doc, notations).sheet.frames[0]!.title, 'Algebra');
  doc = run(doc, 'add_branch', { from: 's2', popcorn: '$z ^ 2 + 1' }).document!;
  assert.equal(readSheet(doc, notations).sheet.cards.length, 3);
  doc = run(doc, 'remove', { ids: ['c2'] }).document!;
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
  assert.throws(() => run(doc, 'remove', { ids: ['zz'] }), /Nothing has the id zz/);
});
