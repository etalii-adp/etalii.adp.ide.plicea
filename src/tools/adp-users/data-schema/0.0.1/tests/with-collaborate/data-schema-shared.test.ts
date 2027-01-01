/* Two people who change one data schema at once (etalii.adp spec 102): what each changed is an object of its own. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../../core/platform/present';
import { sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { emptySchema } from '../../document';
import { addField, setField } from '../../format/operations';

test('each field and each setting is an object, and a schema is made of them again', () => {
  const form = present(sharedFormOf('data-schema'), 'data-schema');
  const doc = emptySchema();
  addField(doc, 'string', 'meterId');
  addField(doc, 'int', 'value');
  const was = form.sharedOf(doc);
  assert.equal(was.objects.length, 5);
  assert.deepEqual(form.docOf(was), doc);
  const changedDoc = structuredClone(doc);
  setField(changedDoc, 1, { required: true });
  const before = new Set(was.objects.map(object => form.lines.lineOf(object)));
  const changed = form.sharedOf(changedDoc, was).objects.filter(object => !before.has(form.lines.lineOf(object)));
  assert.equal(changed.length, 1, 'a field that is changed changes more than itself');
});
