/* A sheet of mathematics in its .mml file (etalii.adp spec 121, contracts/mml-file.md): read into its cards, steps and
   frames; written back by splices of the rows that changed, so that a card nobody touched stays byte for byte; a file
   of plain MathML read as one card and written as a sheet once changed; what is wrong found with its line; and the
   agent, which reads the sheet and changes it through the same changes the designer makes. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { readMml } from '../format/read';
import { written } from '../format/write';
import { findingsOfText } from '../format/findings';
import { edited, formulaFrom } from '../format/edit';
import { agent } from '../service/agent/agent';
import { items } from '../service/items/items';
import { addCard, addStep, linearOf, withFormula, withWhy } from '../../../../libraries/library-math/0.0.1/public';
import { present } from '../../../../../core/platform/present';

const run = (doc: string, name: string, args: Record<string, unknown>) => {
  const one = agent.functions.find(fn => fn.name === name);
  assert.ok(one, name);
  return one.run(doc, args);
};

test('the example sheet reads as one numbered card of three justified steps, and is written back unchanged', () => {
  const text = newExampleFile();
  const read = readMml(text);
  assert.equal(read.form, 'sheet');
  assert.equal(read.sheet.cards.length, 1);
  const card = present(read.sheet.cards[0], 'read.sheet.cards[0]');
  assert.equal(card.numbered, true);
  assert.deepEqual(
    card.steps.map(step => linearOf(step.formula)),
    ['2x+6=10', '2x=4', 'x=2'],
  );
  assert.equal(present(card.steps[1], 'card.steps[1]').why, 'subtract 6 from both sides');
  assert.equal(written(read, read.sheet), text);
  assert.deepEqual(findingsOfText(text), []);
});

test('a changed step rewrites only its card, and a new card is added at the end of the sheet', () => {
  const text = newExampleFile();
  const read = readMml(text);
  const card = present(read.sheet.cards[0], 'read.sheet.cards[0]');
  const changed = withWhy(
    withFormula(read.sheet, present(card.steps[2], 'card.steps[2]').id, formulaFrom('x = 2')),
    present(card.steps[2], 'card.steps[2]').id,
    'halve both sides',
  );
  const added = addCard(changed, { x: 400, y: 40 }, [formulaFrom('y = \\frac{1}{2}x^2')]);
  const now = written(read, added.sheet);
  assert.ok(now.startsWith(text.slice(0, text.indexOf('<mtr data-adp-card'))));
  const back = readMml(now);
  assert.equal(back.sheet.cards.length, 2);
  assert.equal(
    present(
      present(back.sheet.cards[0], 'back.sheet.cards[0]').steps[2],
      "present(back.sheet.cards[0], 'back.sheet.cards[0]').steps[2]",
    ).why,
    'halve both sides',
  );
  assert.equal(
    linearOf(
      present(
        present(back.sheet.cards[1], 'back.sheet.cards[1]').steps[0],
        "present(back.sheet.cards[1], 'back.sheet.cards[1]').steps[0]",
      ).formula,
    ),
    'y=\\frac{1}{2}x^2',
  );
  /* the first card is still where it was written, and the second one written in the same shape */
  assert.equal(written(back, back.sheet), now);
  assert.match(now, /data-adp-x="400" data-adp-y="40"/);
});

test('steps align on their relation in the file: the left side in one cell, the relation and the right side in the next', () => {
  const read = readMml(newEmptyFile());
  const made = addCard(read.sheet, { x: 0, y: 0 }, [formulaFrom('a^2 + b^2 = c^2'), formulaFrom('\\sin x')]);
  const text = written(read, made.sheet);
  assert.match(
    text,
    /<mtd><mrow><msup><mi>a<\/mi><mn>2<\/mn><\/msup><mo>\+<\/mo><msup><mi>b<\/mi><mn>2<\/mn><\/msup><\/mrow><\/mtd><mtd><mrow><mo>=<\/mo>/,
  );
  assert.match(text, /<mtd columnspan="2">/);
  const back = readMml(text);
  assert.equal(
    linearOf(
      present(
        present(back.sheet.cards[0], 'back.sheet.cards[0]').steps[0],
        "present(back.sheet.cards[0], 'back.sheet.cards[0]').steps[0]",
      ).formula,
    ),
    'a^2+b^2=c^2',
  );
});

test('a file of plain MathML opens as one card, and becomes a sheet when it is changed', () => {
  const plain = '<math xmlns="http://www.w3.org/1998/Math/MathML"><mfrac><mn>1</mn><mi>x</mi></mfrac></math>';
  const read = readMml(plain);
  assert.equal(read.form, 'plain');
  assert.equal(
    linearOf(
      present(
        present(read.sheet.cards[0], 'read.sheet.cards[0]').steps[0],
        "present(read.sheet.cards[0], 'read.sheet.cards[0]').steps[0]",
      ).formula,
    ),
    '\\frac{1}{x}',
  );
  const added = addStep(
    read.sheet,
    { card: present(read.sheet.cards[0], 'read.sheet.cards[0]').id },
    formulaFrom('= x^{-1}'),
  );
  const text = written(read, added.sheet);
  assert.match(text, /data-adp-sheet="1"/);
  assert.equal(present(readMml(text).sheet.cards[0], 'readMml(text).sheet.cards[0]').steps.length, 2);
});

test('what is wrong is found on its line: markup, children, names defined twice and empty places', () => {
  assert.match(
    present(
      findingsOfText('<math xmlns="http://www.w3.org/1998/Math/MathML"><mfrac><mn>1</mn></mfrac></math>')[0],
      'findingsOfText(\'<math xmlns="http://www.w3.org/1998/Math/...',
    ).message,
    /mfrac has 1 child elements, where it takes 2/,
  );
  assert.match(
    present(findingsOfText('<math><mi>x</mi>')[0], "findingsOfText('<math><mi>x</mi>')[0]").message,
    /not well-formed/,
  );
  const twice = edited(newEmptyFile(), sheet => {
    const one = addCard(sheet, { x: 0, y: 0 }, [formulaFrom('v = 1'), formulaFrom('\\frac{}{2}')]).sheet;
    return { sheet: addCard(one, { x: 0, y: 400 }, [formulaFrom('v = 2')]).sheet };
  }).text;
  const messages = findingsOfText(twice).map(finding => finding.message);
  assert.ok(
    messages.some(message => message.includes('v is defined twice')),
    messages.join(' | '),
  );
  assert.ok(
    messages.some(message => message.includes('placeholder')),
    messages.join(' | '),
  );
});

test('every agent function says what it does and asks for typed values, never a text of JSON nor an item', () => {
  for (const one of agent.functions) {
    assert.ok(one.meta?.title && one.meta.effect, one.name);
    assert.ok(!('item' in (one.parameters.properties ?? {})), one.name);
    for (const [name, parameter] of Object.entries(one.parameters.properties ?? {})) {
      assert.notEqual((parameter as { type?: string }).type, 'object', `${one.name}.${name}`);
    }
  }
});

test('the agent writes a derivation step by step, branches, folds and reads it back', () => {
  assert.match(run(newEmptyFile(), 'read_sheet', {}).said, /no cards yet/);
  let doc = present(
    run(newEmptyFile(), 'add_card', { steps: ['x^2 - 5x + 6 = 0'], numbered: true }).document,
    "run(newEmptyFile(), 'add_card', { steps: ['x^2 - 5x + 6 =...",
  );
  const card = present(readMml(doc).sheet.cards[0], 'readMml(doc).sheet.cards[0]');
  doc = present(
    run(doc, 'add_step', {
      after: present(card.steps[0], 'card.steps[0]').id,
      formula: '(x - 2)(x - 3) = 0',
      why: 'factor',
    }).document,
    "run(doc, 'add_step', { after: present(card.steps[0], 'car...",
  );
  const second = present(
    present(readMml(doc).sheet.cards[0], 'readMml(doc).sheet.cards[0]').steps[1],
    "present(readMml(doc).sheet.cards[0], 'readMml(doc).sheet....",
  );
  assert.equal(second.why, 'factor');
  doc = present(
    run(doc, 'add_branch', { from: second.id, formula: 'x = 2', why: 'first factor 0' }).document,
    "run(doc, 'add_branch', { from: second.id, formula: 'x = 2...",
  );
  const sheet = readMml(doc).sheet;
  assert.equal(sheet.cards.length, 2);
  assert.equal(present(sheet.cards[1], 'sheet.cards[1]').from, second.id);
  const tree = run(doc, 'read_formula', { step: present(card.steps[0], 'card.steps[0]').id, as: 'tree' }).said;
  assert.match(tree, /\[0\] msup|\[0\] sup/);
  doc = present(
    run(doc, 'fold', { step: present(card.steps[0], 'card.steps[0]').id, path: [], start: 0, end: 4, name: 'P' })
      .document,
    "run(doc, 'fold', { step: present(card.steps[0], 'card.ste...",
  );
  assert.match(run(doc, 'read_sheet', {}).said, /folds: P = /);
  doc = present(
    run(doc, 'set_property', { step: second.id, path: [], at: 0, name: 'mathcolor', value: 'red' }).document,
    "run(doc, 'set_property', { step: second.id, path: [], at:...",
  );
  assert.match(doc, /mathcolor="red"/);
  assert.throws(() => run(doc, 'replace_step', { step: 'nothing', formula: 'x' }), /No step has the id/);
  assert.throws(
    () => run(doc, 'set_property', { step: second.id, path: [], at: 0, name: 'onclick', value: 'x' }),
    /name is one of/,
  );
});

test('cards and steps are items to link to, named by their labels and linear text', () => {
  const listed = items.items(newExampleFile());
  assert.equal(present(listed[0], 'listed[0]').what, 'Card');
  assert.equal(present(listed[0], 'listed[0]').name, '(1)');
  assert.deepEqual(
    listed.filter(one => one.what === 'Step').map(one => one.name),
    ['2x+6=10', '2x=4', 'x=2'],
  );
  const renamed = present(
    items.update(newExampleFile(), { key: present(listed[0], 'listed[0]').key, name: 'Linear' }),
    'items.update(newExampleFile(), { key: present(listed[0], ...',
  );
  assert.match(renamed, /data-adp-label="Linear"/);
});
