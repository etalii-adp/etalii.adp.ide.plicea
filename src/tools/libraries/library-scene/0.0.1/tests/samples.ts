/* What the tests of the scene library read: a small USD layer, and a glTF asset of one triangle, with its buffer. */
import { base64Of } from '../../../../../core/platform/texts/base64';
import { glbOf, type GltfJson } from '../gltf/read';

export const LAYER = [
  '#usda 1.0',
  '(',
  '    defaultPrim = "World"',
  '    endTimeCode = 48',
  '    metersPerUnit = 1',
  '    upAxis = "Y"',
  ')',
  '',
  '# the yard, as it was surveyed',
  'def Xform "World"',
  '{',
  '    def Cube "Crate"',
  '    {',
  '        double size = 1',
  '        double3 xformOp:translate = (1, 0.5, 0)',
  '        uniform token[] xformOpOrder = ["xformOp:translate"]',
  '    }',
  '',
  '    def Xform "Pump" (',
  '        prepend references = @./models/pump.glb@',
  '    )',
  '    {',
  '        rel material:binding = </World/Looks/Steel>',
  '    }',
  '',
  '    def Xform "Drone"',
  '    {',
  '        double3 xformOp:translate.timeSamples = {',
  '            0: (0, 2, 0),',
  '            48: (4, 2, 0),',
  '        }',
  '        uniform token[] xformOpOrder = ["xformOp:translate"]',
  '    }',
  '',
  '    def Scope "Looks"',
  '    {',
  '        def Material "Steel"',
  '        {',
  '        }',
  '    }',
  '}',
  '',
].join('\n');

/* the buffer of one triangle: three indices, then three corners */
export function triangleBuffer(): Uint8Array {
  const bytes = new Uint8Array(8 + 36);
  const view = new DataView(bytes.buffer);
  [0, 1, 2].forEach((index, at) => {
    view.setUint16(at * 2, index, true);
  });
  [0, 0, 0, 1, 0, 0, 0, 1, 0].forEach((value, at) => {
    view.setFloat32(8 + at * 4, value, true);
  });
  return bytes;
}
/** A glTF asset of a triangle under a node under a node, with a material and an animation of nothing. */
export function triangle(buffer: { uri?: string } = {}): GltfJson {
  return {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ name: 'Scene', nodes: [0] }],
    nodes: [
      { name: 'Base', children: [1] },
      { name: 'Flag', mesh: 0, translation: [0, 1, 0] },
    ],
    meshes: [{ name: 'Triangle', primitives: [{ attributes: { POSITION: 1 }, indices: 0, material: 0 }] }],
    materials: [{ name: 'Red', pbrMetallicRoughness: { baseColorFactor: [1, 0, 0, 1] } }],
    accessors: [
      { bufferView: 0, componentType: 5123, count: 3, type: 'SCALAR' },
      { bufferView: 1, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 6, target: 34963 },
      { buffer: 0, byteOffset: 8, byteLength: 36, target: 34962 },
    ],
    buffers: [{ byteLength: 44, ...buffer }],
  };
}
export const triangleGltf = (): string =>
  JSON.stringify(triangle({ uri: `data:application/octet-stream;base64,${base64Of(triangleBuffer())}` }), null, 2) +
  '\n';
export const triangleGlb = (): Uint8Array => glbOf(JSON.stringify(triangle()), triangleBuffer());
