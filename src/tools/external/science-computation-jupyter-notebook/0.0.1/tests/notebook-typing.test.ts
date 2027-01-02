/* What is typed in a cell is kept until the notebook shows it (client/use-notebook/typed-source.ts): the page draws the
   notebook as it was for as long as the write is on its way, and what was typed is not let go meanwhile. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caretAt, draftBeside, writtenOver } from '../client/use-notebook/typed-source';

const typed = { key: 'a', text: 'one = 1' };

test('what was typed stays until the cell has another source than the one it was written over', () => {
  assert.equal(draftBeside(typed, 'one'), typed, 'not written yet');
  const written = writtenOver('a', 'one = 1', 'one')(typed);
  assert.deepEqual(written, { ...typed, over: 'one' });
  assert.equal(draftBeside(written, 'one'), written, 'the notebook is still drawn as it was');
  assert.equal(draftBeside(written, 'one = 1'), null, 'what was typed arrived');
  assert.equal(draftBeside(written, 'two'), null, 'something else did');
});

test('what was typed since a write is not taken for written', () => {
  const since = { key: 'a', text: 'one = 12' };
  assert.equal(writtenOver('a', 'one = 1', 'one')(since), since);
  assert.equal(draftBeside(since, 'one = 1'), since);
  assert.equal(writtenOver('b', 'one = 12', '')(since), since, 'another cell');
});

test('what the cell holds already is let go', () => {
  assert.equal(writtenOver('a', 'one = 1', 'one = 1')(typed), null);
});

test('the caret stays where it was in a text that changed before it or after it', () => {
  assert.equal(caretAt('ab', 1, 'abcd'), 1);
  assert.equal(caretAt('ab', 1, 'xyab'), 3);
  assert.equal(caretAt('abcd', 4, 'ab'), 2);
});
