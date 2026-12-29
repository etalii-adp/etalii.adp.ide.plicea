/* A USD file that is no text a person writes: a package is its files in the order they are in it, with its layer first,
   kept as they are and placed at multiples of 64 bytes; what is no USD file is said to be none; and the agent reads a
   scene and changes nothing of it. The crate files themselves are read in the tests of the tool, whose starter is one
   that OpenUSD wrote. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { base64Of } from '../../../../../core/platform/texts/base64';
import { present } from '../../../../../core/platform/present';
import { packedAgent, packedChecks, packedSharing } from '../service/packed';
import { MOST_SHARED } from '../service/sharing';
import { entriesOf, isCrate, isPackage, readPacked } from '../usd/packed';
import { LAYER } from './samples';

/* a zip archive of files kept as they are, each placed at a multiple of `aligned` bytes as a USD package asks */
function zip(
  files: ReadonlyArray<readonly [name: string, bytes: Uint8Array, method?: number]>,
  aligned = 64,
): Uint8Array {
  const parts: Uint8Array[] = [];
  let at = 0;
  for (const [name, bytes, method = 0] of files) {
    const said = new TextEncoder().encode(name);
    const extra = (aligned - ((at + 30 + said.length) % aligned)) % aligned;
    const head = new Uint8Array(30 + said.length + extra);
    const view = new DataView(head.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 10, true);
    view.setUint16(8, method, true);
    view.setUint32(18, bytes.length, true);
    view.setUint32(22, bytes.length, true);
    view.setUint16(26, said.length, true);
    view.setUint16(28, extra, true);
    head.set(said, 30);
    parts.push(head, bytes);
    at += head.length + bytes.length;
  }
  /* the directory at the end of an archive starts with another mark, at which the files end */
  parts.push(new Uint8Array([0x50, 0x4b, 0x01, 0x02, 0, 0, 0, 0]));
  const whole = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let to = 0;
  for (const part of parts) {
    whole.set(part, to);
    to += part.length;
  }
  return whole;
}
const layer = new TextEncoder().encode(LAYER);
const picture = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);

test('a package is its files in their order, and its first file is the layer that is read', () => {
  const file = zip([
    ['yard.usda', layer],
    ['textures/gravel.png', picture],
  ]);
  assert.ok(isPackage(file) && !isCrate(file));
  assert.deepEqual(
    entriesOf(file).map(entry => [entry.name, entry.size, entry.offset % 64]),
    [
      ['yard.usda', layer.length, 0],
      ['textures/gravel.png', 8, 0],
    ],
  );
  const read = readPacked(file);
  assert.equal(read.form, 'package');
  assert.equal(read.layer, 'yard.usda');
  assert.equal(read.unreadable, undefined);
  assert.deepEqual(read.findings, []);
  assert.deepEqual(
    read.prims.map(prim => [prim.path, prim.type, prim.depth]),
    [
      ['/World', 'Xform', 0],
      ['/World/Crate', 'Cube', 1],
      ['/World/Pump', 'Xform', 1],
      ['/World/Drone', 'Xform', 1],
      ['/World/Looks', 'Scope', 1],
      ['/World/Looks/Steel', 'Material', 2],
    ],
  );
  assert.deepEqual(read.said.slice(0, 3), [
    ['Up axis', 'Y'],
    ['Metres a unit', '1'],
    ['Default prim', 'World'],
  ]);
  const crate = present(read.prims[1], 'crate');
  assert.deepEqual(
    crate.attributes.map(one => [one.name, one.type, one.said]),
    [
      ['size', 'double', '1'],
      ['xformOp:translate', 'double3', '(1, 0.5, 0)'],
      ['xformOpOrder', 'token[]', 'xformOp:translate'],
    ],
  );
  assert.equal(present(read.prims[3], 'drone').attributes[0]?.samples, 2);
});

test('what a USD package does not allow is said: a file that is compressed, one that is placed askew, no layer first', () => {
  const compressed = readPacked(
    zip([
      ['yard.usda', layer],
      ['gravel.png', picture, 8],
    ]),
  );
  assert.deepEqual(
    compressed.findings.map(one => [one.severity, one.message]),
    [['error', 'A USD package keeps its files as they are, and "gravel.png" is compressed']],
  );
  const askew = readPacked(zip([['yard.usda', layer]], 1));
  assert.equal(askew.findings.length, 1);
  assert.equal(askew.findings[0]?.severity, 'warning');
  assert.match(askew.findings[0].message, /multiple of 64 bytes, and "yard.usda" does not/);
  assert.equal(askew.prims.length, 6);
  const noLayer = readPacked(
    zip([
      ['gravel.png', picture],
      ['yard.usda', layer],
    ]),
  );
  assert.match(
    noLayer.unreadable ?? '',
    /first file of a USD package is its layer, and this one starts with "gravel.png"/,
  );
  assert.equal(noLayer.prims.length, 0);
  assert.match(readPacked(new Uint8Array()).unreadable ?? '', /empty/);
});

test('a crate file that is cut off cannot be read, and says so without throwing', () => {
  const cut = new Uint8Array([0x50, 0x58, 0x52, 0x2d, 0x55, 0x53, 0x44, 0x43, 0, 8, 0, 0, 0, 0, 0, 0]);
  assert.ok(isCrate(cut));
  const read = readPacked(cut);
  assert.equal(read.form, 'crate');
  assert.match(read.unreadable ?? '', /^The crate file cannot be read/);
});

test('the checks say that a file is no USD file, and what is wrong in a package', async () => {
  assert.deepEqual(await packedChecks({ text: '', start: new TextEncoder().encode('<html>no scene</html>') }), [
    {
      severity: 'error',
      message:
        'This is no USD file: it is no crate file (PXR-USDC), no package (a zip archive) and no text layer (#usda)',
    },
  ]);
  assert.deepEqual(await packedChecks({ text: '', start: zip([['yard.usda', layer]]) }), []);
  assert.deepEqual(await packedChecks({ text: '', start: layer }), []);
  const found = await packedChecks({ text: '', start: zip([['gravel.png', picture]]) });
  assert.equal(found.length, 1);
  assert.match(typeof found[0] === 'string' ? found[0] : (found[0]?.message ?? ''), /first file of a USD package/);
});

test('the agent reads a scene and a prim of it, and has no function that changes anything', () => {
  const file = base64Of(
    zip([
      ['yard.usda', layer],
      ['gravel.png', picture],
    ]),
  );
  const doc = packedAgent.read(file);
  const said = packedAgent.describe(doc);
  assert.match(said, /^A USD scene in a package \(\.usdz\)/);
  assert.match(said, / {2}- \/World\/Pump \(Xform\): material \/World\/Looks\/Steel/);
  assert.match(said, / {2}- \/World\/Drone \(Xform\): moves over time/);
  assert.match(said, /Files of the package:\n- yard\.usda \(\d+ bytes\)\n- gravel\.png \(8 bytes\)/);
  assert.deepEqual(
    packedAgent.functions.map(one => [one.name, one.meta?.effect.does]),
    [
      ['read_scene', 'reads'],
      ['read_prim', 'reads'],
    ],
  );
  const one = present(
    packedAgent.functions.find(fn => fn.name === 'read_prim'),
    'read_prim',
  );
  assert.match(
    (one.run(doc, { prim: '/World/Crate' }, {}) as { said: string }).said,
    /^\/World\/Crate \(Cube\)\n- double size = 1/,
  );
  assert.throws(() => one.run(doc, { prim: '/World/Nothing' }, {}), /no prim/);
  assert.equal(packedAgent.write(doc, file), file);
});

test('a scene is shared whole where a message carries it, and not where it is larger', () => {
  const form = packedSharing('scene-usd-binary', 'adp/scene-usd-binary@0.0.1');
  const file = base64Of(zip([['yard.usda', layer]]));
  assert.equal(form.docOf(form.sharedOf(file)), file);
  const large = base64Of(
    zip([
      ['yard.usda', layer],
      ['scan.png', new Uint8Array(800_000)],
    ]),
  );
  assert.ok(large.length > MOST_SHARED);
  assert.equal(form.docOf(form.sharedOf(large)), '');
  assert.ok('error' in form.pageDoc(base64Of(new TextEncoder().encode('<script>'))));
  assert.ok('doc' in form.pageDoc(file));
});
