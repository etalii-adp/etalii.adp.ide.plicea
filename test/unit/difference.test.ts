/* The difference between a file on disk and the text somebody typed (FR-020): the lines of each alone, a few lines
   around them, and one line in the place of what is left out. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { difference } from '../../src/client/common/ide/tools/difference';

/* the lines as they show: the mark, and the text */
const shown = (first: string, second: string): string[] =>
  difference(first, second).map(line => (line.mark === '…' ? '…' : line.mark + line.text));
const numbered = (count: number, changed: Record<number, string | null> = {}): string =>
  Array.from({ length: count }, (_, at) => (at + 1 in changed ? changed[at + 1] : `line ${at + 1}`))
    .filter(line => line !== null)
    .join('\n');

test('texts that are the same have no difference', () => {
  assert.deepEqual(shown('', ''), []);
  assert.deepEqual(shown('one\ntwo\n', 'one\ntwo\n'), []);
});

test('a line of each alone shows with three lines around it, and what is left out is one line', () => {
  assert.deepEqual(shown(numbered(20), numbered(20, { 10: 'another' })), [
    '…',
    ' line 7',
    ' line 8',
    ' line 9',
    '-line 10',
    '+another',
    ' line 11',
    ' line 12',
    ' line 13',
    '…',
  ]);
  /* a line that is only in the first, and one that is only in the second */
  assert.deepEqual(shown(numbered(5), numbered(5, { 2: null })), [
    ' line 1',
    '-line 2',
    ' line 3',
    ' line 4',
    ' line 5',
  ]);
  assert.deepEqual(shown('a\nc', 'a\nb\nc'), [' a', '+b', ' c']);
  /* at the start and at the end nothing is left out before or after */
  assert.deepEqual(shown(numbered(6), numbered(6, { 1: 'first' })), [
    '-line 1',
    '+first',
    ' line 2',
    ' line 3',
    ' line 4',
    '…',
  ]);
  assert.deepEqual(shown(numbered(6), numbered(6) + '\nmore'), ['…', ' line 4', ' line 5', ' line 6', '+more']);
});

test('changes that are near each other share the lines between them, and far ones are apart', () => {
  const near = shown(numbered(30), numbered(30, { 10: 'x', 14: 'y' }));
  assert.equal(near.filter(line => line === '…').length, 2, near.join('|'));
  assert.deepEqual(near.slice(1, -1), [
    ' line 7',
    ' line 8',
    ' line 9',
    '-line 10',
    '+x',
    ' line 11',
    ' line 12',
    ' line 13',
    '-line 14',
    '+y',
    ' line 15',
    ' line 16',
    ' line 17',
  ]);
  const far = shown(numbered(30), numbered(30, { 5: 'x', 25: 'y' }));
  assert.equal(far.filter(line => line === '…').length, 3, far.join('|'));
});

test('the lines that are the same are the most there can be, and texts that are too large are shown as they are', () => {
  /* a line that moved is taken away where it was and added where it is, and the rest stays */
  assert.deepEqual(shown('a\nb\nc\nd', 'b\nc\nd\na'), ['-a', ' b', ' c', ' d', '+a']);
  /* nothing in common */
  assert.deepEqual(shown('a\nb', 'c\nd'), ['-a', '-b', '+c', '+d']);
  /* more lines than are compared one by one: the ends that are the same are still found, and everything between
     them shows as it is in each, the lines both have among them */
  const many = 2100;
  const first = numbered(many).split('\n');
  const second = first.map((line, at) => (at % 2 && at < many - 1 ? line + ' changed' : line));
  const large = shown(first.join('\n'), second.join('\n'));
  const between = many - 3;
  assert.equal(large[0], ' line 1');
  assert.equal(large.at(-1), ` line ${many}`);
  assert.equal(large.filter(line => line.startsWith(' ')).length, 3);
  assert.equal(large.filter(line => line.startsWith('-')).length, between);
  assert.equal(large.filter(line => line.startsWith('+')).length, between);
  assert.equal(
    large.indexOf('+line 2 changed'),
    between + 1,
    'The lines of the second are not after those of the first.',
  );
});
