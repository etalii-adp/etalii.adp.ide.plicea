/* The colors of the C# files: which element each piece of a text is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elementsIn, holdsToItself } from '../../../../libraries/library-color-schemes/0.0.1/tests/support';
import { colors } from '../client/colors';

test('the sample shows every element of the language, and no other', () => {
  holdsToItself(colors);
});

test('what is between the braces of an interpolated text is code', () => {
  assert.deepEqual(elementsIn(colors, '$"a {b.C(1)} {{d}}" + @"e\\""f"'), [
    '$"a STRING',
    '{ BRACES',
    'b LOCAL_VARIABLE',
    '. DOT',
    'C FUNCTION_DECLARATION',
    '( PARENTHS',
    '1 NUMBER',
    ') PARENTHS',
    '} BRACES',
    '{{ VALID_STRING_ESCAPE',
    'd STRING',
    '}} VALID_STRING_ESCAPE',
    '" STRING',
    '+ OPERATION_SIGN',
    '@"e\\""f" STRING',
  ]);
});
