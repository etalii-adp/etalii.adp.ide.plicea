/* The colors of the JSON files: which element each piece of a text is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elementsIn, holdsToItself } from '../../../../libraries/library-color-schemes/0.0.1/tests/support';
import { colors } from '../client/colors';

test('the sample shows every element of the language, and no other', () => {
  holdsToItself(colors);
});

test('a key is told from a text, and an escape from what is none', () => {
  assert.deepEqual(elementsIn(colors, '{"a": "b\\n\\q", // c'), [
    '{ BRACES',
    '"a" PROPERTY_KEY',
    ': COLON',
    '"b STRING',
    '\\n VALID_ESCAPE',
    '\\q INVALID_ESCAPE',
    '" STRING',
    ', COMMA',
    '// c LINE_COMMENT',
  ]);
});
