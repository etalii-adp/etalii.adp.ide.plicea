/* What changed within the lines of a change is marked word by word, as JetBrains' viewer ("Words") and GitHub do. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changedWithin, type Pieces } from '../../src/core/git/diff/words';
import { difference } from '../../src/core/git/diff/difference';

/* a line as its pieces: what changed stands in brackets */
const shown = (pieces: Pieces | undefined): string | undefined =>
  pieces?.map(piece => (piece.changed ? `[${piece.text}]` : piece.text)).join('');

test('a word that changed is marked on both sides, and the rest of the line is not', () => {
  const { gone, come } = changedWithin(['const total = price * count;'], ['const total = cost * count;']);
  assert.deepEqual(gone.map(shown), ['const total = [price] * count;']);
  assert.deepEqual(come.map(shown), ['const total = [cost] * count;']);
});

test('a few words that changed with space between them are one piece', () => {
  const { gone, come } = changedWithin(['The quick brown fox jumps.'], ['The slow red fox jumps.']);
  assert.deepEqual(gone.map(shown), ['The [quick brown] fox jumps.']);
  assert.deepEqual(come.map(shown), ['The [slow red] fox jumps.']);
});

test('a word added to a line is marked where it came, and the line it came to has nothing marked', () => {
  const { gone, come } = changedWithin(['call(one, two)'], ['call(one, two, three)']);
  assert.deepEqual(gone.map(shown), [undefined]);
  assert.deepEqual(come.map(shown), ['call(one, two[, three])']);
});

test('a line that has nothing left of what it said gets no pieces: its colour says it all', () => {
  const { gone, come } = changedWithin(['alpha beta'], ['gamma delta']);
  assert.deepEqual(gone.map(shown), [undefined]);
  assert.deepEqual(come.map(shown), [undefined]);
});

test('the lines of a change are compared as one text: a word that went to the next line is no change', () => {
  const { gone, come } = changedWithin(['one two three'], ['one two', 'three four']);
  assert.deepEqual(gone.map(shown), [undefined]);
  assert.deepEqual(come.map(shown), [undefined, 'three[ four]']);
});

test('lines of one side alone have no pieces', () => {
  assert.deepEqual(changedWithin(['gone'], []), { gone: [undefined], come: [] });
  assert.deepEqual(changedWithin([], ['come']), { gone: [], come: [undefined] });
});

test('letters of other scripts are words too', () => {
  const { come } = changedWithin(['größe = 10'], ['größe = 12']);
  assert.deepEqual(come.map(shown), ['größe = [12]']);
});

test('the difference with a file on disk marks words too', () => {
  const lines = difference('keep\nold word here\n', 'keep\nnew word here\n');
  assert.deepEqual(
    lines.map(line => line.mark + (shown(line.pieces) ?? line.text)),
    [' keep', '-[old] word here', '+[new] word here', ' '],
  );
});

test('signs alone that are left are not enough: a line whose every word changed gets no pieces', () => {
  const { gone, come } = changedWithin(['One.'], ['First.']);
  assert.deepEqual(gone.map(shown), [undefined]);
  assert.deepEqual(come.map(shown), [undefined]);
});
