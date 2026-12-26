/* The colors of the HTML files: which element each piece of a text is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elementsIn, holdsToItself } from '../../../../libraries/library-color-schemes/0.0.1/tests/support';
import { colors } from '../client/colors';

test('the sample shows every element of the language, and no other', () => {
  holdsToItself(colors);
});

test('what is in a script is no HTML, and what follows it is', () => {
  assert.deepEqual(elementsIn(colors, '<script src="a">b < c</script><p>'), [
    '< TAG',
    'script TAG_NAME',
    'src ATTRIBUTE_NAME',
    '= TAG',
    '"a" ATTRIBUTE_VALUE',
    '>b < c CODE',
    '</ TAG',
    'script TAG_NAME',
    '>< TAG',
    'p TAG_NAME',
    '> TAG',
  ]);
});
