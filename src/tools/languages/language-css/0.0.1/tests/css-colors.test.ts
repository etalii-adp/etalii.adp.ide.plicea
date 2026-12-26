/* The colors of the CSS files: which element each piece of a text is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elementsIn, holdsToItself } from '../../../../libraries/library-color-schemes/0.0.1/tests/support';
import { colors } from '../client/colors';

test('the sample shows every element of the language, and no other', () => {
  holdsToItself(colors);
});

test('a selector is told from a declaration, also where one is in the block of another', () => {
  assert.deepEqual(elementsIn(colors, 'a:hover{b:c;d:e{f:#fff}}'), [
    'a TAG_NAME',
    ':hover PSEUDO',
    '{ BRACES',
    'b PROPERTY_NAME',
    ': COLON',
    'c PROPERTY_VALUE',
    '; SEMICOLON',
    'd TAG_NAME',
    ':e PSEUDO',
    '{ BRACES',
    'f PROPERTY_NAME',
    ': COLON',
    '#fff COLOR',
    '}} BRACES',
  ]);
});
