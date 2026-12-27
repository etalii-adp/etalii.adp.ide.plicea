/* The colors of the ADP tool description files: every element the tool says has its place in the sample. */
import { test } from 'node:test';
import { holdsToItself } from '../../../../libraries/library-color-schemes/0.0.1/tests/support';
import { colors } from '../client/colors';

test('the sample shows every element of the language, and no other', () => {
  holdsToItself(colors);
});
