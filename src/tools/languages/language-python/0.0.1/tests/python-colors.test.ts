/* The colors of the Python files: which element each piece of a text is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elementsIn, holdsToItself } from '../../../../libraries/library-color-schemes/0.0.1/tests/support';
import { colors } from '../client/colors';

test('the sample shows every element of the language, and no other', () => {
  holdsToItself(colors);
});

test('a text that documents is told from one that is a value', () => {
  assert.deepEqual(elementsIn(colors, 'def a():\n  """b\n  c"""\n  d = """e"""'), [
    'def KEYWORD',
    'a FUNC_DEFINITION',
    '() PARENTHS',
    ': OPERATION_SIGN',
    '"""b\n  c""" DOC_COMMENT',
    'd IDENTIFIER',
    '= OPERATION_SIGN',
    '"""e""" STRING.U',
  ]);
});
