/* The pictures of a material: a glTF material is given a picture for its color, its roughness, its bumps, its shadows
   or its glow, as an image and a texture of the model that are used again where they are there; a USD material reads
   its color from a picture through a shader that reads the texture coordinates; and the agent does both. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../core/platform/present';
import type { AgentForm } from '../../../../../core/platform/service/agent';
import { gltfAgent } from '../service/agent/gltf-agent';
import { usdAgent } from '../service/agent/agent';
import { pictureOf, setPicture } from '../gltf/edit';
import { assetFindings } from '../gltf/asset-findings';
import { gltfOf } from '../gltf/read';
import { materialPicture, setMaterialPicture } from '../usd/materials';
import { layerFindings } from '../usd/findings';
import { readUsd } from '../usd/read-usd';
import { triangleGltf } from './samples';

const SCENE = [
  '#usda 1.0',
  '(',
  '    defaultPrim = "World"',
  ')',
  '',
  'def Xform "World"',
  '{',
  '    def Material "Gravel"',
  '    {',
  '        token outputs:surface.connect = </World/Gravel/Surface.outputs:surface>',
  '',
  '        def Shader "Surface"',
  '        {',
  '            uniform token info:id = "UsdPreviewSurface"',
  '            color3f inputs:diffuseColor = (0.4, 0.4, 0.4)',
  '            float inputs:roughness = 0.9',
  '            token outputs:surface',
  '        }',
  '    }',
  '',
  '    def Material "Bare"',
  '    {',
  '    }',
  '}',
  '',
].join('\n');

test('a glTF material is given a picture, and the image and the texture of a file are used again', () => {
  const json = gltfOf(triangleGltf());
  const images = json.images?.length ?? 0;
  assert.equal(pictureOf(json, 'materials/0', 'colour'), '');
  assert.deepEqual(setPicture(json, 'materials/0', 'colour', 'textures/steel.png'), ['materials/0']);
  assert.equal(json.images?.length, images + 1);
  assert.equal(json.images[images]?.uri, 'textures/steel.png');
  assert.equal(pictureOf(json, 'materials/0', 'colour'), `images/${images}`);
  const texture = present(json.materials?.[0]?.pbrMetallicRoughness?.baseColorTexture?.index, 'texture');
  assert.equal(json.textures?.[texture]?.source, images);
  /* the same file for its glow: no second image, no second texture */
  setPicture(json, 'materials/0', 'glow', 'textures/steel.png');
  assert.equal(json.images.length, images + 1);
  assert.equal(json.materials?.[0]?.emissiveTexture?.index, texture);
  setPicture(json, 'materials/0', 'bumps', 'textures/steel bumps.jpg');
  assert.equal(json.images[images + 1]?.uri, 'textures/steel%20bumps.jpg');
  assert.deepEqual(
    assetFindings(json, false).filter(one => one.severity === 'error' && !/not there|is not among/.test(one.message)),
    [],
  );
  setPicture(json, 'materials/0', 'colour', null);
  assert.equal(pictureOf(json, 'materials/0', 'colour'), '');
  assert.equal(json.materials[0].pbrMetallicRoughness?.baseColorTexture, undefined);
  assert.throws(
    () => setPicture(json, 'materials/0', 'colour', '../steel.png'),
    /beside the model or under its folder/,
  );
  assert.throws(() => setPicture(json, 'materials/0', 'colour', 'steel.ktx2'), /PNG or a JPEG/);
  assert.throws(() => setPicture(json, 'materials/9', 'colour', 'steel.png'), /no material/);
});

test('a USD material reads its color from a picture, through a shader that reads the texture coordinates', () => {
  assert.equal(materialPicture(readUsd(SCENE), '/World/Gravel'), '');
  const pictured = setMaterialPicture(SCENE, '/World/Gravel', './textures/gravel.png').text;
  const layer = readUsd(pictured);
  assert.deepEqual(layer.findings, []);
  assert.deepEqual(
    layerFindings(layer).filter(one => one.severity === 'error'),
    [],
  );
  assert.equal(materialPicture(layer, '/World/Gravel'), './textures/gravel.png');
  assert.ok(pictured.includes('color3f inputs:diffuseColor.connect = </World/Gravel/Picture.outputs:rgb>'));
  assert.ok(pictured.includes('float2 inputs:st.connect = </World/Gravel/Coordinates.outputs:result>'));
  assert.ok(!pictured.includes('inputs:diffuseColor = (0.4, 0.4, 0.4)'));
  assert.ok(pictured.includes('float inputs:roughness = 0.9'));
  /* another file changes the one line that names it */
  const other = setMaterialPicture(pictured, '/World/Gravel', './textures/sand.png').text;
  const had = new Set(pictured.split('\n'));
  assert.deepEqual(
    other.split('\n').filter(line => !had.has(line)),
    ['            asset inputs:file = @./textures/sand.png@'],
  );
  /* and without a picture the material is a color alone again, with neither of the two shaders */
  const plain = setMaterialPicture(other, '/World/Gravel', null).text;
  const after = readUsd(plain);
  assert.deepEqual(after.findings, []);
  assert.equal(materialPicture(after, '/World/Gravel'), '');
  assert.deepEqual(
    present(after.byPath.get('/World/Gravel'), 'gravel').children.map(one => one.name),
    ['Surface'],
  );
  assert.ok(plain.includes('color3f inputs:diffuseColor = (0.6, 0.6, 0.6)'));
  assert.throws(() => setMaterialPicture(SCENE, '/World/Bare', './a.png'), /has no surface/);
  assert.throws(() => setMaterialPicture(SCENE, '/World', './a.png'), /is no material/);
  assert.throws(() => setMaterialPicture(SCENE, '/World/Gravel', './a@b.png'), /holds no @/);
});

test('the agent gives a material of a scene and of a model a picture', () => {
  const run = <D>(agent: AgentForm<D>, text: string, name: string, args: Record<string, unknown>): string => {
    const fn = present(
      agent.functions.find(one => one.name === name),
      name,
    );
    const done = fn.run(agent.read(text), args, {}) as { document?: D };
    return done.document === undefined ? text : agent.write(done.document, text);
  };
  const scene = run(usdAgent, SCENE, 'set_material_picture', { material: '/World/Gravel', file: './gravel.png' });
  assert.equal(materialPicture(readUsd(scene), '/World/Gravel'), './gravel.png');
  assert.equal(
    materialPicture(
      readUsd(run(usdAgent, scene, 'set_material_picture', { material: '/World/Gravel' })),
      '/World/Gravel',
    ),
    '',
  );
  const agent = gltfAgent(false);
  const model = run(agent, triangleGltf(), 'set_picture', {
    material: 'materials/0',
    picture: 'colour',
    file: 'steel.png',
  });
  assert.notEqual(pictureOf(gltfOf(model), 'materials/0', 'colour'), '');
  assert.throws(
    () => run(agent, triangleGltf(), 'set_picture', { material: 'materials/0', picture: 'shine', file: 'steel.png' }),
    /picture is one of colour, roughness, bumps, shadows, glow/,
  );
});
