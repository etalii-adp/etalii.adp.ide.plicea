/* The colors of the SQL files: which element each piece of a text is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elementsIn, holdsToItself } from '../../../../libraries/library-color-schemes/0.0.1/tests/support';
import { colors } from '../client/colors';

test('the sample shows every element of the language, and no other', () => {
  holdsToItself(colors);
});

test('a name behind a dot is no keyword, and a cast is no parameter', () => {
  assert.deepEqual(elementsIn(colors, "Select r.date, count(*) from t where a::text = :b -- it's"), [
    'Select KEYWORD',
    'r IDENTIFIER',
    '. DOT',
    'date IDENTIFIER',
    ', COMMA',
    'count FUNCTION',
    '( PARENTHESES',
    '* OPERATORS',
    ') PARENTHESES',
    'from KEYWORD',
    't IDENTIFIER',
    'where KEYWORD',
    'a IDENTIFIER',
    ':: OPERATORS',
    'text TYPE',
    '= OPERATORS',
    ':b PARAMETER',
    "-- it's LINE_COMMENT",
  ]);
});
