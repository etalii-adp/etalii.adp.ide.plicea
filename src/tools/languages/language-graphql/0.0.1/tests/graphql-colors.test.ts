/* The colors of the GraphQL files: which element each piece of a text is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elementsIn, holdsToItself } from '../../../../libraries/library-color-schemes/0.0.1/tests/support';
import { colors } from '../client/colors';

test('the sample shows every element of the language, and no other', () => {
  holdsToItself(colors);
});

test('a field named as a keyword is a field, and a type is told from an enum value', () => {
  assert.deepEqual(elementsIn(colors, 'type A implements Node {\n  type: ID!\n  query(state: OPEN) \n}'), [
    'type KEYWORD',
    'A DEFINITION',
    'implements KEYWORD',
    'Node TYPE',
    '{ BRACES',
    'type ARGUMENT',
    ': OPERATORS',
    'ID TYPE',
    '! OPERATORS',
    'query IDENTIFIER',
    '( PARENTHESES',
    'state ARGUMENT',
    ': OPERATORS',
    'OPEN ENUM_VALUE',
    ') PARENTHESES',
    '} BRACES',
  ]);
});
