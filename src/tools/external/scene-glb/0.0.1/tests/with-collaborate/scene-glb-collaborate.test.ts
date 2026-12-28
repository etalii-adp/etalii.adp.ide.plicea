/* A GLB model shared with others (spec 102): the .glb file as one object, and nothing that is no model is taken. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { base64Of } from '../../../../../../core/platform/texts/base64';
import { sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { newExampleFile } from '../../disk/starter';
import { form } from '../../service/collaborate/collaborate';

const IDENTITY = { header: [], id: 'glbm000000', name: 'Crate', kind: 'adp/scene-glb@0.0.1' };

test('a model is shared whole, and nothing that is no model is taken', () => {
  assert.equal(sharedFormOf('scene-glb'), form);
  const file = newExampleFile();
  const shared = form.sharedOf(file);
  assert.equal(form.docOf(shared), file);
  const [line] = shared.objects.map(object => form.lines.lineOf(object));
  assert.deepEqual(form.lines.objectOf(line ?? ''), shared.objects[0]);
  assert.deepEqual(form.welcomed(form.welcomeText(IDENTITY, shared)), { identity: IDENTITY, shared });
  assert.ok('error' in form.pageDoc(base64Of(new TextEncoder().encode('<script>'))));
  assert.ok('error' in form.welcomed('{}'));
});
