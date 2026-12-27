/* The colors of the PromQL files: which element each piece of a text is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elementsIn, holdsToItself } from '../../../../libraries/library-color-schemes/0.0.1/tests/support';
import { colors } from '../client/colors';

test('the sample shows every element of the language, and no other', () => {
  holdsToItself(colors);
});

test('a metric is told from a label and from a function', () => {
  assert.deepEqual(elementsIn(colors, 'max(rate(a:b{c="d"}[1h30m] offset 5m))'), [
    'max KEYWORD',
    '( PARENTHESES',
    'rate FUNCTION',
    '( PARENTHESES',
    'a:b METRIC',
    '{ BRACES',
    'c LABEL',
    '= OPERATORS',
    '"d" STRING',
    '} BRACES',
    '[ BRACKETS',
    '1h30m NUMBER',
    '] BRACKETS',
    'offset KEYWORD',
    '5m NUMBER',
    ')) PARENTHESES',
  ]);
});
