/* Three texts merged into one (FR-035): what both started from, yours and theirs are cut into what is the same in
   all three and the changes, a change of one side alone is taken without a conflict, a conflict is taken from a side,
   from both or left out, and what is typed into the result stays with the part it was typed in. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyAll,
  chunksOf,
  ignore,
  linesOf,
  merging,
  open,
  resultOf,
  take,
  typed,
  waiting,
} from '../../src/core/git/diff/three-way';
import { nth } from '../../src/core/platform/present';

const text = (...lines: string[]): string => lines.map(line => line + '\n').join('');
const BASE = text('one', 'two', 'three', 'four', 'five', 'six');
/* yours changes the second line and adds one at the end; theirs changes the second line otherwise, deletes the fourth
   and adds the same line at the end */
const YOURS = text('one', 'two of yours', 'three', 'four', 'five', 'six', 'seven');
const THEIRS = text('one', 'two of theirs', 'three', 'five', 'six', 'seven');

test('three texts are cut into what is the same and what one side, both alike, or both differently changed', () => {
  const kinds = (base: string, yours: string, theirs: string): string[] =>
    chunksOf(linesOf(base), linesOf(yours), linesOf(theirs)).map(
      chunk => `${chunk.kind}: ${chunk.base.join()} | ${chunk.yours.join()} | ${chunk.theirs.join()}`,
    );
  assert.deepEqual(kinds(BASE, YOURS, THEIRS), [
    'same: one | one | one',
    'conflict: two | two of yours | two of theirs',
    'same: three | three | three',
    'theirs: four | four | ',
    'same: five,six | five,six | five,six',
    'both:  | seven | seven',
  ]);
  assert.deepEqual(kinds(BASE, BASE, BASE), [
    'same: one,two,three,four,five,six | one,two,three,four,five,six | one,two,three,four,five,six',
  ]);
  assert.deepEqual(kinds('', text('a'), text('b')), ['conflict:  | a | b']);
  /* changes of both sides that touch are one conflict, as git has them */
  assert.deepEqual(kinds(text('a'), '', text('a', 'b')), ['conflict: a |  | a,b']);
  /* a line one side added in the middle, and one the other deleted further on */
  assert.deepEqual(kinds(text('a', 'b', 'c', 'd'), text('a', 'new', 'b', 'c', 'd'), text('a', 'b', 'c')), [
    'same: a | a | a',
    'yours:  | new | ',
    'same: b,c | b,c | b,c',
    'theirs: d | d | ',
  ]);
  assert.deepEqual(kinds('', '', ''), []);
});

test('the result starts as what both started from, a change is taken from a side or left out, and a conflict takes both sides one under the other', () => {
  const merge = merging(BASE, YOURS, THEIRS);
  assert.equal(resultOf(merge), BASE);
  assert.deepEqual(waiting(merge), { changes: 2, conflicts: 1 });
  assert.deepEqual(
    merge.changes.map(change => [
      nth(merge.chunks, change.at).kind,
      open(merge, change, 'yours'),
      open(merge, change, 'theirs'),
    ]),
    [
      ['conflict', true, true],
      ['theirs', false, true],
      ['both', true, true],
    ],
  );

  /* what one side alone changed, and what both changed alike, goes in without a question; the conflict stays */
  applyAll(merge, 'all');
  assert.equal(resultOf(merge), text('one', 'two', 'three', 'five', 'six', 'seven'));
  assert.deepEqual(waiting(merge), { changes: 0, conflicts: 1 });

  /* yours, and then theirs under it; nothing of the conflict waits any more */
  take(merge, 0, 'yours');
  assert.equal(resultOf(merge), text('one', 'two of yours', 'three', 'five', 'six', 'seven'));
  assert.deepEqual(
    [open(merge, nth(merge.changes, 0), 'yours'), open(merge, nth(merge.changes, 0), 'theirs')],
    [false, true],
  );
  take(merge, 0, 'theirs');
  assert.equal(resultOf(merge), text('one', 'two of yours', 'two of theirs', 'three', 'five', 'six', 'seven'));
  assert.deepEqual(waiting(merge), { changes: 0, conflicts: 0 });

  /* only one side's changes, and a side that is left out */
  const left = merging(BASE, YOURS, THEIRS);
  applyAll(left, 'yours');
  assert.equal(resultOf(left), text('one', 'two', 'three', 'four', 'five', 'six', 'seven'));
  assert.deepEqual(waiting(left), { changes: 1, conflicts: 1 });
  ignore(left, 1, 'theirs');
  ignore(left, 0, 'yours');
  assert.deepEqual(waiting(left), { changes: 0, conflicts: 1 });
  take(left, 0, 'theirs');
  assert.equal(resultOf(left), text('one', 'two of theirs', 'three', 'four', 'five', 'six', 'seven'));
  assert.deepEqual(waiting(left), { changes: 0, conflicts: 0 });
  /* a side that was taken or left out is not taken again */
  take(left, 0, 'yours');
  assert.equal(resultOf(left), text('one', 'two of theirs', 'three', 'four', 'five', 'six', 'seven'));
});

test('what is typed into the result stays where it was typed when a change is taken after it', () => {
  const merge = merging(BASE, YOURS, THEIRS);
  /* a line is typed after the first, and the last line is changed */
  typed(merge, text('one', 'typed', 'two', 'three', 'four', 'five', 'six!'));
  assert.equal(resultOf(merge), text('one', 'typed', 'two', 'three', 'four', 'five', 'six!'));
  take(merge, 0, 'theirs');
  take(merge, 1, 'theirs');
  take(merge, 2, 'yours');
  assert.equal(resultOf(merge), text('one', 'typed', 'two of theirs', 'three', 'five', 'six!', 'seven'));
  /* everything is deleted, and typed anew */
  typed(merge, '');
  assert.equal(resultOf(merge), '');
  typed(merge, text('all new'));
  assert.equal(resultOf(merge), text('all new'));
  /* a text that does not end with a line feed is the result as it was typed */
  typed(merge, 'no end');
  assert.equal(resultOf(merge), 'no end');
});
