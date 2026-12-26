/* A USD text layer: it is read with where everything is written, a prim is placed as it is at a time, every change is a
   splice that leaves the rest of the text as it was written, and what is wrong is said on its line. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../core/platform/present';
import { addPrim, duplicatePrim, removePrims, renamePrim, setLayerMeta } from '../usd/prims';
import { movePrim, setProperty } from '../usd/materials';
import { placePrim, referTo } from '../usd/edit';
import { filesNamed, layerFindings, usdFindings } from '../usd/findings';
import { assetsOf, metaOf, propertyOf, textsOf } from '../usd/read';
import { eachPrim, readUsd } from '../usd/read-usd';
import { transformOf } from '../usd/xform';
import { LAYER } from './samples';

const clean = (text: string): void => {
  const layer = readUsd(text);
  assert.deepEqual([...layer.findings, ...layerFindings(layer)], []);
};

test('a layer is read: its metadata, its prims by their paths, what they refer to and what moves', () => {
  const layer = readUsd(LAYER);
  assert.deepEqual(layer.findings, []);
  assert.equal(textsOf(metaOf(layer.metadata, 'defaultPrim')?.value)[0], 'World');
  assert.deepEqual(
    eachPrim(layer).map(prim => prim.path),
    ['/World', '/World/Crate', '/World/Pump', '/World/Drone', '/World/Looks', '/World/Looks/Steel'],
  );
  const pump = present(layer.byPath.get('/World/Pump'), 'pump');
  assert.deepEqual(assetsOf(metaOf(pump.metadata, 'references')?.value), [{ asset: './models/pump.glb' }]);
  assert.deepEqual(propertyOf(pump, 'material:binding')?.targets, ['/World/Looks/Steel']);
  assert.deepEqual(
    filesNamed(layer).map(one => [one.asset, one.as]),
    [['./models/pump.glb', 'reference']],
  );
  clean(LAYER);
});

test('a prim is where its operations put it, and between two time samples where the line between them is', () => {
  const layer = readUsd(LAYER);
  assert.deepEqual(transformOf(present(layer.byPath.get('/World/Crate'), 'crate')).simple?.translate, [1, 0.5, 0]);
  const drone = present(layer.byPath.get('/World/Drone'), 'drone');
  assert.deepEqual(transformOf(drone).times, [0, 48]);
  assert.deepEqual(transformOf(drone, 12).simple?.translate, [1, 2, 0]);
});

test('a change is a splice: the rest of the text, its comments included, stays as it was written', () => {
  const placed = placePrim(LAYER, '/World/Crate', { translate: [2, 0.5, -1], rotate: [0, 45, 0] });
  assert.ok(placed.text.includes('# the yard, as it was surveyed'));
  assert.deepEqual(transformOf(present(readUsd(placed.text).byPath.get('/World/Crate'), 'crate')).simple, {
    translate: [2, 0.5, -1],
    rotate: [0, 45, 0],
    scale: [1, 1, 1],
  });
  /* every line that is not the crate's is the same line */
  const [before, after] = [LAYER.split('\n'), placed.text.split('\n')];
  assert.deepEqual(after.slice(0, 13), before.slice(0, 13));
  assert.deepEqual(after.slice(-24), before.slice(-24));
  clean(placed.text);
});

test('prims are added, renamed with the paths that lead to them, copied, moved and removed', () => {
  const added = addPrim(LAYER, '/World', { type: 'Sphere', name: 'Ball', properties: ['double radius = 0.5'] });
  assert.deepEqual(added.paths, ['/World/Ball']);
  const renamed = renamePrim(added.text, '/World/Looks', 'Materials');
  assert.deepEqual(
    propertyOf(present(readUsd(renamed.text).byPath.get('/World/Pump'), 'pump'), 'material:binding')?.targets,
    ['/World/Materials/Steel'],
  );
  const world = renamePrim(renamed.text, '/World', 'Yard');
  assert.equal(textsOf(metaOf(readUsd(world.text).metadata, 'defaultPrim')?.value)[0], 'Yard');
  const copied = duplicatePrim(world.text, '/Yard/Crate');
  assert.equal(copied.paths.length, 1);
  assert.notEqual(copied.paths[0], '/Yard/Crate');
  const moved = movePrim(copied.text, '/Yard/Ball', '/Yard/Pump');
  assert.deepEqual(moved.paths, ['/Yard/Pump/Ball']);
  const removed = removePrims(moved.text, ['/Yard/Pump', '/Yard/Pump/Ball']);
  const left = eachPrim(readUsd(removed.text)).map(prim => prim.path);
  assert.ok(!left.some(path => path.startsWith('/Yard/Pump')));
  assert.ok(left.includes('/Yard/Crate'));
  const referred = referTo(removed.text, '/Yard/Crate', './models/crate.gltf');
  const set = setProperty(referred.text, '/Yard/Crate', { type: 'double', name: 'size' }, '2');
  assert.equal(propertyOf(present(readUsd(set.text).byPath.get('/Yard/Crate'), 'crate'), 'size')?.value, 2);
  assert.equal(
    textsOf(metaOf(readUsd(setLayerMeta(set.text, 'upAxis', '"Z"').text).metadata, 'upAxis')?.value)[0],
    'Z',
  );
});

test('a change that cannot be made is refused with why, and changes nothing', () => {
  assert.throws(() => renamePrim(LAYER, '/World/Crate', '9lives'), /no name of a prim/);
  assert.throws(() => renamePrim(LAYER, '/World/Crate', 'Pump'), /there already/);
  assert.throws(() => placePrim(LAYER, '/World/Drone', { translate: [0, 0, 0] }), /moves over time/);
  assert.throws(() => placePrim(LAYER, '/World/Nothing', { translate: [0, 0, 0] }), /no prim/);
  assert.throws(() => movePrim(LAYER, '/World', '/World/Looks'), /under itself/);
  assert.throws(
    () => addPrim(LAYER.replace('def Scope "Looks"', 'def Scope "Looks'), '/World', { type: 'Cube', name: 'A' }),
    /mistake/,
  );
});

test('what is wrong in a layer is said on its line: a mistake in its text, a path to nothing, a file that is not there', async () => {
  const broken = readUsd(LAYER.replace('double size = 1', 'double size = '));
  assert.equal(broken.findings[0]?.severity, 'error');
  assert.equal(broken.findings[0].line, 14);
  const dangling = layerFindings(readUsd(LAYER.replace('</World/Looks/Steel>', '</World/Looks/Brass>')));
  assert.equal(dangling.length, 1);
  assert.match(dangling[0]?.message ?? '', /Brass/);
  assert.equal(dangling[0]?.line, 23);
  const missing = await usdFindings(LAYER, {
    has: () => Promise.resolve(false),
    text: () => Promise.resolve(undefined),
  });
  assert.deepEqual(
    missing.map(one => [one.severity, one.message, one.line]),
    [['error', 'The file "./models/pump.glb" is not there', 20]],
  );
  assert.deepEqual(
    await usdFindings(LAYER, { has: () => Promise.resolve(true), text: () => Promise.resolve(undefined) }),
    [],
  );
  assert.match(readUsd('PXR-USDC\u0000\u0001').findings[0]?.message ?? '', /binary USD file/);
});
