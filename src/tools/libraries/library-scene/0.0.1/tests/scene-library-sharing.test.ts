/* What the scene tools share of a .glb file and of the files a scene names: a small model whole, a large one as its JSON
   alone, which the host puts its own binary buffer back beside, and of the files of the project only those a document
   names, never one outside its folder. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { base64Of, bytesOf } from '../../../../../core/platform/texts/base64';
import { gltfFiles, MOST_SHARED, sentGlb, sharedWithout, usdFiles, wholeGlb } from '../backend/sharing';
import { glbOf, glbParts, gltfOf } from '../gltf/read';
import { LAYER, triangle, triangleGlb } from './samples';
import { nth, present } from '../../../../../core/platform/present';

test('a small model is sent whole', () => {
  const file = base64Of(triangleGlb());
  assert.equal(sentGlb(file), file);
  assert.equal(wholeGlb(file), file);
});

test('a large model is sent as its JSON alone, and is whole again at the host with what a guest changed', () => {
  const bin = new Uint8Array(800_000);
  for (let at = 0; at < bin.length; at++) {
    bin[at] = (at * 31) & 255;
  }
  const file = base64Of(glbOf(JSON.stringify(triangle()), bin));
  assert.ok(file.length > MOST_SHARED);
  const sent = sentGlb(file);
  assert.ok(sent.length < 4000, String(sent.length));
  const guest = glbParts(bytesOf(sent));
  assert.equal(guest.bin, undefined);
  assert.ok(sharedWithout(gltfOf(guest.json)));
  assert.equal(wholeGlb(sent), file);
  /* a guest renames a node: the host's file has the name and its own buffer */
  const changed = gltfOf(guest.json);
  nth(present(changed.nodes, 'the nodes'), 1).name = 'Pennant';
  const whole = glbParts(bytesOf(wholeGlb(base64Of(glbOf(JSON.stringify(changed))))));
  assert.equal(gltfOf(whole.json).nodes?.[1]?.name, 'Pennant');
  assert.equal(gltfOf(whole.json).extras, undefined);
  assert.equal(whole.bin?.length, bin.length);
  assert.ok(whole.bin.every((value, at) => value === bin[at]));
});

test('a guest may ask for the files a document names in its folder, and for no other', () => {
  assert.deepEqual(usdFiles(LAYER), ['models/pump.glb']);
  assert.deepEqual(usdFiles(LAYER.replace('@./models/pump.glb@', '@../../secrets/keys.usda@')), []);
  assert.deepEqual(usdFiles(LAYER.replace('@./models/pump.glb@', '@https://example.org/pump.glb@')), []);
  const json = triangle({ uri: 'triangle.bin' });
  json.images = [{ uri: 'textures/flag.png' }, { uri: '../outside.png' }, { uri: 'data:image/png;base64,AAAA' }];
  assert.deepEqual(gltfFiles(json), ['triangle.bin', 'textures/flag.png']);
});
