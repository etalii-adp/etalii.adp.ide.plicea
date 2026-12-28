/* Where the parts of a scene went when somebody else changed its file (client/follow.ts), and that a change goes on with
   the part it was meant for: a prim that was renamed, and a node of a glTF model after one before it was removed. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { followModel, followPrims } from '../client/follow';
import { base64Of } from '../../../../../core/platform/texts/base64';
import { addPrim, renamePrim } from '../usd/prims';
import { removePrims } from '../usd/edit';
import { addMaterial, addNode, placeNode, removeNodes, setLook } from '../gltf/nodes';
import { type GltfJson, glbOf, gltfText } from '../gltf/read';

const scene = `#usda 1.0
(
    defaultPrim = "World"
)

def Xform "World"
{
    def Cube "Box"
    {
        double size = 2
    }

    def Xform "Arm"
    {
        def Sphere "Joint"
        {
            double radius = 0.5
        }
    }
}
`;
const prims = (now: string, ...paths: string[]): Array<string | undefined> =>
  paths.map(path => followPrims({ text: scene }, { text: now }).at(path));

test('a prim is followed when it, or what holds it, is renamed, and is gone once it is removed', () => {
  const joint = '/World/Arm/Joint';
  assert.deepEqual(prims(renamePrim(scene, '/World/Arm', 'Boom').text, '/World/Box', '/World/Arm', joint), [
    '/World/Box',
    '/World/Boom',
    '/World/Boom/Joint',
  ]);
  assert.deepEqual(prims(renamePrim(scene, '/World', 'Site').text, joint, '/World/Box'), [
    '/Site/Arm/Joint',
    '/Site/Box',
  ]);
  assert.deepEqual(prims(removePrims(scene, ['/World/Box']).text, '/World/Box', joint), [undefined, joint]);
  assert.deepEqual(prims(addPrim(scene, '/World', { type: 'Cube', name: 'New' }).text, '/World/Box', joint, '/'), [
    '/World/Box',
    joint,
    '/',
  ]);
});

/* a model whose nodes have no names, two of them under two others */
const model = (): GltfJson => ({
  asset: { version: '2.0' },
  scene: 0,
  scenes: [{ nodes: [0, 1, 2] }],
  nodes: [{ mesh: 0 }, { mesh: 1, children: [3] }, { translation: [1, 2, 3], children: [4] }, { mesh: 0 }, { mesh: 0 }],
  meshes: [
    { primitives: [{ attributes: { POSITION: 0 } }] },
    { primitives: [{ attributes: { POSITION: 1 }, material: 1 }] },
  ],
  accessors: [
    { count: 3, max: [1, 1, 1], min: [0, 0, 0] },
    { count: 8, max: [2, 2, 2], min: [0, 0, 0] },
  ],
  materials: [{ name: 'Steel' }, { name: 'Paint' }],
  animations: [{ name: 'Turn', channels: [{ target: { node: 2, path: 'rotation' } }] }],
});
const after = (glb: boolean, by: (json: GltfJson) => unknown, ...keys: string[]): Array<string | undefined> => {
  const text = (json: GltfJson): string => (glb ? base64Of(glbOf(JSON.stringify(json))) : gltfText(json, ''));
  const now = model();
  by(now);
  const { at } = followModel(glb)({ text: text(model()) }, { text: text(now) });
  return keys.map(at);
};

for (const glb of [false, true]) {
  test(`the nodes of a ${glb ? '.glb' : '.gltf'} model are followed when one before them is removed`, () => {
    const removed = after(
      glb,
      json => removeNodes(json, ['nodes/0']),
      ...['nodes/0', 'nodes/1', 'nodes/2', 'nodes/3', 'nodes/4', 'materials/1', 'animations/0', '/'],
    );
    assert.deepEqual(removed, [
      undefined,
      'nodes/0',
      'nodes/1',
      'nodes/2',
      'nodes/3',
      'materials/1',
      'animations/0',
      '/',
    ]);
    /* what each holds is told apart by the node it is under, though the two say the same */
    assert.deepEqual(
      after(glb, json => removeNodes(json, ['nodes/1']), 'nodes/3', 'nodes/4', 'nodes/2'),
      [undefined, 'nodes/2', 'nodes/1'],
    );
  });
}

test('a node that is placed, a material that is given another colour and what is added leave the others where they are', () => {
  const same = ['nodes/0', 'nodes/2', 'nodes/4', 'materials/0', 'materials/1', 'scenes/0', 'meshes/1'];
  const changes: Array<(json: GltfJson) => unknown> = [
    json => placeNode(json, 'nodes/2', { translation: [9, 9, 9] }),
    json => setLook(json, 'materials/0', { metallic: 1 }),
    json => addNode(json, '', { name: 'New' }),
    json => addMaterial(json, 'New', { baseColor: [1, 0, 0, 1], metallic: 0, roughness: 1 }),
  ];
  for (const by of changes) {
    assert.deepEqual(after(false, by, ...same), same);
  }
});
