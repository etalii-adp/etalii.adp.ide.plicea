/* The colors of the TypeScript files: which element each piece of a text is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elementsIn, holdsToItself } from '../../../../libraries/library-color-schemes/0.0.1/tests/support';
import { colors } from '../client/colors';

test('the sample shows every element of the language, and no other', () => {
  holdsToItself(colors);
});

test('a division is no regular expression, and a text in a template is code again', () => {
  assert.deepEqual(elementsIn(colors, 'x = a / b, /c[/]d/g; `e${ {f}.g }h`'), [
    'x IDENTIFIER',
    '= OPERATION_SIGN',
    'a IDENTIFIER',
    '/ OPERATION_SIGN',
    'b IDENTIFIER',
    ', COMMA',
    '/c[/]d/g REGEXP',
    '; SEMICOLON',
    '`e STRING',
    '${ BRACES',
    '{ BRACES',
    'f IDENTIFIER',
    '} BRACES',
    '. DOT',
    'g INSTANCE_MEMBER_VARIABLE',
    '} BRACES',
    'h` STRING',
  ]);
});
test('a type argument is no tag of JSX', () => {
  assert.ok(!elementsIn(colors, 'const a: Array<string> = b<number>(c)').some(one => one.endsWith('TAG_NAME')));
});
