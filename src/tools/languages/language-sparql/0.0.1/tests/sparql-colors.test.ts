/* The colors of the SPARQL files: which element each piece of a text is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elementsIn, holdsToItself } from '../../../../libraries/library-color-schemes/0.0.1/tests/support';
import { colors } from '../client/colors';

test('the sample shows every element of the language, and no other', () => {
  holdsToItself(colors);
});

test('a prefix is told from the name behind it, and a sign in an IRI is no comment', () => {
  assert.deepEqual(elementsIn(colors, 'select * { ?s a x:y ; <http://a#b> "c"@nl . } # d'), [
    'select KEYWORD',
    '* OPERATORS',
    '{ BRACES',
    '?s VARIABLE',
    'a KEYWORD',
    'x: PREFIX',
    'y IDENTIFIER',
    '; SEMICOLON',
    '<http://a#b> IRI',
    '"c" STRING',
    '@nl LANGUAGE_TAG',
    '. DOT',
    '} BRACES',
    '# d LINE_COMMENT',
  ]);
});
