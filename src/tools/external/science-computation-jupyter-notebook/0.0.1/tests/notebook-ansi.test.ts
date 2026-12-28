/* The ANSI codes in the text of an output (etalii.adp spec 123, FR-024): which characters are a code, what is left
   without them, and the pieces with their colours. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ansiCodesOf, withoutAnsi } from '../format/ansi';
import { piecesOf } from '../client/outputs/ansi';

const ESCAPE = '\u001b';
const BELL = '\u0007';

test('every kind of code is left out of the text', () => {
  for (const code of [
    `${ESCAPE}[0m`,
    `${ESCAPE}[1;31m`,
    `${ESCAPE}[2K`,
    `${ESCAPE}[?25l`,
    `${ESCAPE}]0;a title${BELL}`,
    `${ESCAPE}]8;;https://example.org${ESCAPE}\\`,
    `${ESCAPE}M`,
  ]) {
    assert.equal(withoutAnsi(`before${code}after`), 'beforeafter', JSON.stringify(code));
  }
});

test('what only begins as a code stays, but for the escape and the character of a code of one', () => {
  assert.equal(withoutAnsi(`a${ESCAPE}`), `a${ESCAPE}`);
  assert.equal(withoutAnsi(`a${ESCAPE}[12`), `a${ESCAPE}[12`);
  assert.equal(withoutAnsi(`a${ESCAPE}]0;no end`), 'a0;no end');
  assert.equal(withoutAnsi(`a${ESCAPE}]0;no end${ESCAPE}[1mb`), 'a0;no endb');
});

test('only a code that sets the look says its numbers', () => {
  assert.deepEqual(
    ansiCodesOf(`${ESCAPE}[1;31mred${ESCAPE}[2K${ESCAPE}[m`).map(code => code.look),
    ['1;31', undefined, ''],
  );
});

test('a text comes as pieces with their colours', () => {
  assert.deepEqual(piecesOf(`plain ${ESCAPE}[1;31mred${ESCAPE}[2K still${ESCAPE}[0m plain`), [
    { text: 'plain ' },
    { text: 'red', bold: true, fg: 'red' },
    { text: ' still', bold: true, fg: 'red' },
    { text: ' plain' },
  ]);
});
