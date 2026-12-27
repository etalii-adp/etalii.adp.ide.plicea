/* The colors of the KQL files: which element each piece of a text is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elementsIn, holdsToItself } from '../../../../libraries/library-color-schemes/0.0.1/tests/support';
import { colors } from '../client/colors';

test('the sample shows every element of the language, and no other', () => {
  holdsToItself(colors);
});

test('a word with a dash is one keyword, and a type is told from a name', () => {
  assert.deepEqual(elementsIn(colors, 'T | project-away a | where x == datetime(null) // y'), [
    'T IDENTIFIER',
    '| OPERATORS',
    'project-away KEYWORD',
    'a IDENTIFIER',
    '| OPERATORS',
    'where KEYWORD',
    'x IDENTIFIER',
    '== OPERATORS',
    'datetime TYPE',
    '( PARENTHESES',
    'null KEYWORD',
    ') PARENTHESES',
    '// y LINE_COMMENT',
  ]);
});
