/* A binary USD scene shared with others (spec 102): the file as one object, and nothing that is no USD file is taken. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { base64Of } from '../../../../../../core/platform/texts/base64';
import { sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { newExampleFile } from '../../disk/starter';
import { form } from '../../service/collaborate/collaborate';

const IDENTITY = { header: [], id: 'usdb000000', name: 'Crate', kind: 'adp/scene-usd-binary@0.0.1' };

test('a scene is shared whole, and nothing that is no USD file is taken', () => {
  assert.equal(sharedFormOf('scene-usd-binary'), form);
  const file = newExampleFile();
  const shared = form.sharedOf(file);
  assert.equal(form.docOf(shared), file);
  const [line] = shared.objects.map(object => form.lines.lineOf(object));
  assert.deepEqual(form.lines.objectOf(line ?? ''), shared.objects[0]);
  assert.deepEqual(form.welcomed(form.welcomeText(IDENTITY, shared)), { identity: IDENTITY, shared });
  assert.ok('error' in form.pageDoc(base64Of(new TextEncoder().encode('<script>'))));
  assert.ok('error' in form.welcomed('{}'));
});
