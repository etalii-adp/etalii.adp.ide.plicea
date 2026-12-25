/* The binary USD Scene: what a new one starts with is a package OpenUSD wrote, whose layer is a crate file, and it is
   read as OpenUSD wrote it; its checks find nothing wrong in it; and the agent reads it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bytesOf } from '../../../../../core/platform/base64';
import { present } from '../../../../../core/platform/present';
import { entriesOf, isCrate, readPacked } from '../../../../libraries/library-scene/0.0.1/public';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { agent } from '../service/agent/agent';
import { checks } from '../service/checks/checks';

test('a new scene is a package whose layer is a crate file, read with its prims and what they hold', () => {
  const file = bytesOf(newExampleFile());
  assert.equal(newEmptyFile(), newExampleFile());
  const [layer] = entriesOf(file);
  assert.equal(layer?.name, 'crate.usdc');
  assert.ok(isCrate(file.subarray(layer?.offset ?? 0)));
  const read = readPacked(file);
  assert.equal(read.form, 'package');
  assert.equal(read.unreadable, undefined);
  assert.deepEqual(read.findings, []);
  assert.deepEqual(
    read.prims.map(prim => [prim.path, prim.type]),
    [
      ['/Crate', 'Xform'],
      ['/Crate/Looks', 'Scope'],
      ['/Crate/Looks/Wood', 'Material'],
      ['/Crate/Looks/Wood/Surface', 'Shader'],
      ['/Crate/Box', 'Mesh'],
    ],
  );
  assert.deepEqual(read.said, [
    ['Up axis', 'Y'],
    ['Metres a unit', '1'],
    ['Default prim', 'Crate'],
    ['Says', 'A crate of a metre.'],
  ]);
  const said = (prim: string, name: string): string | undefined =>
    read.prims.find(one => one.path === prim)?.attributes.find(one => one.name === name)?.said;
  assert.equal(said('/Crate/Looks/Wood/Surface', 'inputs:diffuseColor'), '(0.72, 0.52, 0.3)');
  assert.equal(said('/Crate/Looks/Wood/Surface', 'info:id'), 'UsdPreviewSurface');
  assert.equal(said('/Crate/Box', 'points'), '24 values');
  assert.equal(said('/Crate/Box', 'material:binding'), '/Crate/Looks/Wood');
});

test('the checks find nothing wrong in a new scene, and say that a crate file is cut off', async () => {
  const file = bytesOf(newExampleFile());
  assert.deepEqual(await checks({ text: '', start: file }), []);
  const [layer] = entriesOf(file);
  const cut = file.subarray(layer?.offset ?? 0, (layer?.offset ?? 0) + 200);
  const found = await checks({ text: '', start: cut });
  assert.equal(found.length, 1);
  assert.match(typeof found[0] === 'string' ? found[0] : (found[0]?.message ?? ''), /^The crate file cannot be read/);
});

test('the agent reads a new scene and a prim of it', () => {
  assert.equal(agent.name, 'usd_binary_scene');
  const doc = agent.read(newExampleFile());
  assert.match(agent.describe(doc), /- \/Crate\/Box \(Mesh\): material \/Crate\/Looks\/Wood/);
  const read = present(
    agent.functions.find(one => one.name === 'read_prim'),
    'read_prim',
  ).run(doc, { prim: '/Crate/Looks/Wood/Surface' }, {}) as { said: string };
  assert.match(read.said, /- float inputs:roughness = 0\.8/);
});
