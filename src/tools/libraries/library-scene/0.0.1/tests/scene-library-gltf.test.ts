/* A glTF asset: a .glb file is taken apart and put together byte for byte, the nodes are changed with every index that
   leads to them, the look of a material is set, and what is wrong is said with where it is. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addMaterial, addNode, duplicateNode, moveNode, placeNode, removeNodes, rename, setLook } from '../gltf/nodes';
import { assignMaterial } from '../gltf/edit';
import { assetFindings } from '../gltf/asset-findings';
import { glbFindings, gltfFindings } from '../gltf/findings';
import { countsOf, degreesOf, placedOf, quaternionOf } from '../gltf/placed-of';
import { glbOf, glbParts, gltfOf, gltfText, isGlb, outlineOf } from '../gltf/read';
import { triangle, triangleBuffer, triangleGlb, triangleGltf } from './samples';
import { nth, present } from '../../../../../core/platform/present';

test('a .glb file is its JSON and its binary buffer, and is put together again byte for byte', () => {
  const file = triangleGlb();
  assert.ok(isGlb(file));
  const parts = glbParts(file);
  assert.deepEqual(gltfOf(parts.json), triangle());
  assert.deepEqual([...(parts.bin ?? [])], [...triangleBuffer()]);
  assert.deepEqual([...glbOf(parts.json, parts.bin)], [...file]);
  assert.throws(() => glbParts(file.subarray(0, 40)), /cut off/);
  assert.throws(() => glbParts(new TextEncoder().encode('{"asset":{}}')), /no GLB file/);
});

test('the outline is the nodes of the scene that shows, and a mesh says how large it is', () => {
  const json = triangle();
  assert.deepEqual(outlineOf(json), [
    {
      key: 'nodes/0',
      name: 'Base',
      carries: [],
      children: [{ key: 'nodes/1', name: 'Flag', carries: ['mesh'], children: [] }],
    },
  ]);
  assert.deepEqual(countsOf(json, json.meshes?.[0]), { vertices: 3, triangles: 1 });
});

test('turning by degrees and the quaternion a file keeps are the same turn', () => {
  for (const turned of [
    [0, 0, 0],
    [90, 0, 0],
    [10, 20, 30],
    [-45, 60, 120],
  ]) {
    degreesOf(quaternionOf(turned)).forEach((value, index) => {
      assert.ok(Math.abs(value - (turned[index] ?? 0)) < 1e-6, `${turned.join(', ')}: ${value}`);
    });
  }
});

test('a node is placed, added, copied, moved and removed, and what leads to the nodes after it follows', () => {
  const json = triangle();
  placeNode(json, 'nodes/1', { translation: [2, 1, 0], rotation: [0, 90, 0] });
  const placed = placedOf(json.nodes?.[1]);
  assert.deepEqual(placed.translation, [2, 1, 0]);
  assert.ok(Math.abs(placed.rotation[1] - 90) < 1e-6);
  assert.deepEqual(addNode(json, 'nodes/0', { name: 'Pole' }), ['nodes/2']);
  assert.deepEqual(duplicateNode(json, 'nodes/1'), ['nodes/3']);
  assert.deepEqual(json.nodes?.[0]?.children, [1, 2, 3]);
  moveNode(json, 'nodes/3', '');
  assert.deepEqual(json.scenes?.[0]?.nodes, [0, 3]);
  removeNodes(json, ['nodes/1']);
  assert.deepEqual(
    json.nodes.map(node => node.name),
    ['Base', 'Pole', 'Flag copy'],
  );
  assert.deepEqual(json.nodes[0].children, [1]);
  assert.deepEqual(json.scenes[0].nodes, [0, 2]);
  assert.deepEqual(assetFindings(json, true, 44), []);
  assert.throws(() => moveNode(json, 'nodes/0', 'nodes/1'), /under itself/);
  assert.throws(() => placeNode(json, 'nodes/9', {}), /no node/);
});

test('the look of a material is set, a material is added and given to a node, and anything is renamed', () => {
  const json = triangle();
  setLook(json, 'materials/0', { baseColor: [0, 0.5, 1, 1], roughness: 0.3, alphaMode: 'BLEND', doubleSided: true });
  assert.deepEqual(json.materials?.[0]?.pbrMetallicRoughness, {
    baseColorFactor: [0, 0.5, 1, 1],
    roughnessFactor: 0.3,
  });
  assert.equal(json.materials[0].alphaMode, 'BLEND');
  assert.deepEqual(addMaterial(json, 'Blue', { baseColor: [0, 0, 1, 1] }), ['materials/1']);
  assignMaterial(json, 'nodes/1', 'materials/1');
  assert.equal(json.meshes?.[0]?.primitives?.[0]?.material, 1);
  rename(json, 'meshes/0', 'Pennant');
  assert.equal(json.meshes[0].name, 'Pennant');
  assert.deepEqual(assetFindings(json, true, 44), []);
});

test('a .gltf file is written back the way it was written', () => {
  const text = triangleGltf();
  assert.equal(gltfText(gltfOf(text), text), text);
  const tabs = JSON.stringify(triangle(), null, '\t');
  assert.equal(gltfText(gltfOf(tabs), tabs), tabs);
});

test('what is wrong in a model is said with where it is: no JSON, an index to nothing, a short buffer, a missing file', async () => {
  assert.deepEqual(await gltfFindings(triangleGltf()), []);
  assert.deepEqual(await glbFindings(triangleGlb()), []);
  const noJson = await gltfFindings('{ "asset": ');
  assert.equal(noJson[0]?.severity, 'error');
  assert.match(noJson[0].message, /no JSON/);
  const wrong = gltfOf(triangleGltf());
  nth(present(wrong.nodes, 'the nodes'), 1).mesh = 4;
  const found = await gltfFindings(JSON.stringify(wrong, null, 2));
  assert.equal(found.length, 1);
  assert.equal(found[0]?.pointer, '/nodes/1/mesh');
  assert.equal(found[0].line, 23);
  assert.ok(
    (await glbFindings(glbOf(JSON.stringify(triangle()), triangleBuffer().subarray(0, 20)))).some(
      one => one.severity === 'error',
    ),
  );
  const beside = triangle({ uri: 'triangle.bin' });
  assert.deepEqual(
    (await gltfFindings(JSON.stringify(beside), { has: () => Promise.resolve(false) })).map(one => one.message),
    ['The file "triangle.bin" is not there'],
  );
  assert.deepEqual(await gltfFindings(JSON.stringify(beside), { has: () => Promise.resolve(true) }), []);
});
