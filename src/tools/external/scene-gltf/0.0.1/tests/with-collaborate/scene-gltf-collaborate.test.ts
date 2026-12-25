/* A glTF Model shared with others (spec 102): its text as lines, and of the files of the project those it names. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../../core/platform/present';
import { sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { newExampleFile } from '../../disk/starter';

test('a model is shared as its text, and a guest may ask for the files it names', () => {
  const form = present(sharedFormOf('gltf-model'), 'gltf-model');
  assert.equal(form.fileKind, 'adp/scene-gltf@0.0.1');
  const text = newExampleFile();
  assert.equal(form.docOf(form.sharedOf(text)), text);
  assert.deepEqual(form.bytes?.(text), []);
  const beside = JSON.stringify({
    asset: { version: '2.0' },
    buffers: [{ uri: 'crate.bin', byteLength: 4 }],
    images: [{ uri: '../logo.png' }],
  });
  assert.deepEqual(form.bytes?.(beside), ['crate.bin']);
});
