/* A BIM model shared with others (spec 102): its text, in either of its two forms. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../../core/platform/present';
import { sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { exampleModel } from '../../document';
import { otherForm } from '../../format/file';

test('a model is shared as its text, as .ifc and as .ifcxml', () => {
  const form = present(sharedFormOf('construction-bim-ifc'), 'construction-bim-ifc');
  assert.equal(form.fileKind, 'adp/construction-bim-ifc@0.0.1');
  const text = exampleModel('House');
  for (const one of [text, otherForm(text, 'house').text]) {
    assert.equal(form.docOf(form.sharedOf(one)), one);
  }
});
