/* A USD Scene shared with others (spec 102): its text as lines, and of the files of the project those it names. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../../core/platform/present';
import { sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { newExampleFile } from '../../disk/starter';

test('a scene is shared as its text, and a guest may ask for the files it names', () => {
  const form = present(sharedFormOf('usd-scene'), 'usd-scene');
  assert.equal(form.fileKind, 'adp/scene-usd@0.0.1');
  const text =
    newExampleFile().replace(/\n$/, '') +
    '\n\ndef Xform "Pump" (\n    prepend references = @./models/pump.glb@\n)\n{\n}\n';
  assert.equal(form.docOf(form.sharedOf(text)), text);
  assert.deepEqual(form.bytes?.(text), ['models/pump.glb']);
  assert.deepEqual(form.bytes?.(text.replace('./models/pump.glb', '../../pump.glb')), []);
});
