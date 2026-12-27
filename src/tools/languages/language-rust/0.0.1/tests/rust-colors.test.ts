/* The colors of the Rust files: which element each piece of a text is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elementsIn, holdsToItself } from '../../../../libraries/library-color-schemes/0.0.1/tests/support';
import { colors } from '../client/colors';

test('the sample shows every element of the language, and no other', () => {
  holdsToItself(colors);
});

test('a name is told by what stands around it', () => {
  assert.deepEqual(elementsIn(colors, "fn go<'a>(x: &'a str) { x.len(); Vec::new(); 'b' }"), [
    'fn KEYWORD',
    'go FUNCTION',
    '< OPERATORS',
    "'a LIFETIME",
    '> OPERATORS',
    '( PARENTHESES',
    'x VARIABLE',
    ': OPERATORS',
    '& OPERATORS',
    "'a LIFETIME",
    'str PRIMITIVE_TYPE',
    ') PARENTHESES',
    '{ BRACES',
    'x VARIABLE',
    '. DOT',
    'len METHOD_CALL',
    '() PARENTHESES',
    '; SEMICOLON',
    'Vec STRUCT',
    ':: OPERATORS',
    'new ASSOC_FUNCTION_CALL',
    '() PARENTHESES',
    '; SEMICOLON',
    "'b' CHAR",
    '} BRACES',
  ]);
});
test('a raw string ends at its own sign alone', () => {
  assert.deepEqual(elementsIn(colors, 'r#"a "b" c"# d'), ['r#"a "b" c"# STRING', 'd VARIABLE']);
});
