/* The colors of the YAML files: which element each piece of a text is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elementsIn, holdsToItself } from '../../../../libraries/library-color-schemes/0.0.1/tests/support';
import { colors } from '../client/colors';

test('the sample shows every element of the language, and no other', () => {
  holdsToItself(colors);
});

test('a key, a scalar, a comment and a block of text are told apart', () => {
  assert.deepEqual(elementsIn(colors, 'a b: c # d\n"e": http://f#g\nh: |\n  i: j\n\n  k\nl: m'), [
    'a b SCALAR_KEY',
    ': SIGN',
    'c SCALAR_VALUE',
    '# d COMMENT',
    '"e" SCALAR_KEY',
    ': SIGN',
    'http://f#g SCALAR_VALUE',
    'h SCALAR_KEY',
    ': SIGN',
    '| SIGN',
    'i: j\n\n  k SCALAR_LIST',
    'l SCALAR_KEY',
    ': SIGN',
    'm SCALAR_VALUE',
  ]);
});
