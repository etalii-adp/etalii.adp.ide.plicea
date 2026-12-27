/* The colors of the Cypher files: which element each piece of a text is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elementsIn, holdsToItself } from '../../../../libraries/library-color-schemes/0.0.1/tests/support';
import { colors } from '../client/colors';

test('the sample shows every element of the language, and no other', () => {
  holdsToItself(colors);
});

test('a label is told from the key of a property', () => {
  assert.deepEqual(elementsIn(colors, 'match (a:Meter {id: 1, b:c}) return a.id'), [
    'match KEYWORD',
    '( PARENTHESES',
    'a IDENTIFIER',
    ': OPERATORS',
    'Meter LABEL',
    '{ BRACES',
    'id PROPERTY_KEY',
    ': OPERATORS',
    '1 NUMBER',
    ', COMMA',
    'b PROPERTY_KEY',
    ': OPERATORS',
    'c IDENTIFIER',
    '} BRACES',
    ') PARENTHESES',
    'return KEYWORD',
    'a IDENTIFIER',
    '. DOT',
    'id IDENTIFIER',
  ]);
});
