/* The .omt sheet (format/sheet.ts, etalii.adp spec 122, part E): the starters read as the sheets they are; a change is
   made by splices that leave the rest of the file as it was; a file with no canvas is read as one card for each
   object; and every sheet written is read back as the same sheet. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addCard,
  moved,
  removed,
  withWhy,
  readOpenMath,
  sameOm,
  isSymbol,
  bare,
  rowOfOm,
  omv,
} from '../../../../libraries/library-math/0.0.1/public';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { notationsOf } from '../format/notations';
import { readSheet, sheetDocument, sheetText, stepMeaning } from '../format/sheet';
import { present } from '../../../../../core/platform/present';

const notations = notationsOf();

test('the starters read as the sheets they are', () => {
  const example = readSheet(newExampleFile(), notations);
  assert.equal(example.form, 'sheet');
  assert.deepEqual(example.faults, []);
  assert.deepEqual(
    example.sheet.cards.map(card => [card.id, card.steps.length, card.label]),
    [
      ['c1', 3, 'Square of a sum'],
      ['c2', 1, 'Commutativity of multiplication'],
    ],
  );
  const second = present(
    present(example.sheet.cards[0], 'example.sheet.cards[0]').steps[1],
    "present(example.sheet.cards[0], 'example.sheet.cards[0]')...",
  );
  assert.equal(second.why, 'definition of the square');
  const meaning = stepMeaning(second, notations);
  assert.ok(meaning.relation && isSymbol(meaning.relation, 'relation1', 'eq'));
  /* both are written as the designer writes a sheet */
  assert.equal(sheetDocument(example.sheet, notations), newExampleFile());
  assert.equal(sheetDocument({ cards: [], frames: [] }, notations), newEmptyFile());
  const empty = readSheet(newEmptyFile(), notations);
  assert.equal(empty.form, 'sheet');
  assert.deepEqual(empty.sheet.cards, []);
});

test('an unchanged sheet keeps its text, and a change keeps the rest of it', () => {
  const text = newExampleFile();
  const read = readSheet(text, notations);
  assert.equal(sheetText(read, read.sheet, notations), text);
  /* moving the first card changes its place and nothing of the second */
  const movedText = sheetText(read, moved(read.sheet, ['c1'], 10, 0), notations);
  const secondStart = text.indexOf('id="c2"');
  assert.equal(movedText.slice(movedText.indexOf('id="c2"')), text.slice(secondStart));
  assert.equal(
    present(readSheet(movedText, notations).sheet.cards[0], 'readSheet(movedText, notations).sheet.cards[0]').x,
    50,
  );
  /* a reason changed, a card taken away and one added */
  let sheet = withWhy(read.sheet, 's3', 'expanding');
  sheet = removed(sheet, ['c2']);
  sheet = addCard(sheet, { x: 400, y: 40 }, [rowOfOm(omv('y'), notations)]).sheet;
  const changed = readSheet(sheetText(read, sheet, notations), notations);
  assert.deepEqual(changed.faults, []);
  assert.deepEqual(
    changed.sheet.cards.map(card => card.id),
    ['c1', present(sheet.cards[1], 'sheet.cards[1]').id],
  );
  assert.equal(
    present(
      present(changed.sheet.cards[0], 'changed.sheet.cards[0]').steps[2],
      "present(changed.sheet.cards[0], 'changed.sheet.cards[0]')...",
    ).why,
    'expanding',
  );
  assert.equal(present(changed.sheet.cards[1], 'changed.sheet.cards[1]').x, 400);
});

test('a file with no canvas is one card for each object, written as a sheet when changed', () => {
  const one = '<OMOBJ xmlns="http://www.openmath.org/OpenMath"><OMV name="x"/></OMOBJ>';
  const stream = `${one}\n${one.replace('"x"', '"y"')}\n`;
  const read = readSheet(stream, notations);
  assert.equal(read.form, 'objects');
  assert.equal(read.sheet.cards.length, 2);
  const written = sheetText(
    read,
    moved(read.sheet, [present(read.sheet.cards[0], 'read.sheet.cards[0]').id], 5, 5),
    notations,
  );
  const again = readSheet(written, notations);
  assert.equal(again.form, 'sheet');
  assert.equal(again.sheet.cards.length, 2);
  const list = bare(present(readOpenMath(written).objects[0], 'readOpenMath(written).objects[0]').om);
  assert.ok(list.kind === 'OMA' && isSymbol(list.head, 'list1', 'list'));
});

test('what is no XML is said, and nothing is shown', () => {
  const read = readSheet('<OMOBJ>', notations);
  assert.ok(read.unreadable);
  assert.deepEqual(read.sheet.cards, []);
});

test('every step is read back as the object it was written as', () => {
  const read = readSheet(newExampleFile(), notations);
  const again = readSheet(sheetText(read, moved(read.sheet, ['c1', 'c2'], 1, 1), notations), notations);
  read.sheet.cards.forEach((card, c) => {
    card.steps.forEach((step, s) => {
      assert.ok(
        sameOm(
          stepMeaning(step, notations).om,
          stepMeaning(
            present(
              present(again.sheet.cards[c], 'again.sheet.cards[c]').steps[s],
              "present(again.sheet.cards[c], 'again.sheet.cards[c]').ste...",
            ),
            notations,
          ).om,
        ),
      );
    });
  });
});
