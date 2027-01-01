/* What the scene tools offer the agent: a scene and a model in words by their keys, functions that change the file as the
   page does, each with typed values, and a refusal with why where something cannot be done. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { base64Of, bytesOf } from '../../../../../core/platform/texts/base64';
import { present } from '../../../../../core/platform/present';
import type { AgentForm } from '../../../../../core/platform/service/agent';
import { gltfAgent } from '../service/agent/gltf-agent';
import { usdAgent } from '../service/agent/agent';
import { glbParts, gltfOf } from '../gltf/read';
import { eachPrim, readUsd } from '../usd/read-usd';
import { metaOf, textsOf } from '../usd/read';
import { transformOf } from '../usd/xform';
import { LAYER, triangleBuffer, triangleGlb, triangleGltf } from './samples';

/* runs a function on the text of a file, and answers what it said and the text of the file afterwards */
function run<D>(agent: AgentForm<D>, text: string, name: string, args: Record<string, unknown> = {}) {
  const one = present(
    agent.functions.find(fn => fn.name === name),
    name,
  );
  const done = one.run(agent.read(text), args, {}) as { said: string; document?: D };
  return { said: done.said, text: done.document === undefined ? text : agent.write(done.document, text) };
}

test('every function says what it does and asks for typed values, never a text of JSON', () => {
  for (const agent of [usdAgent, gltfAgent(false), gltfAgent(true)]) {
    assert.match(agent.name, /^[a-z_]+$/);
    for (const one of agent.functions) {
      assert.ok(one.meta?.title && one.meta.effect, one.name);
      for (const [name, parameter] of Object.entries(one.parameters.properties)) {
        assert.notEqual((parameter as { type?: string }).type, 'object', `${one.name}.${name}`);
      }
    }
  }
  assert.equal(usdAgent.functions.length, 16);
  assert.equal(gltfAgent(false).functions.length, 13);
});

test('the agent reads a scene by the paths of its prims, with the files it refers to', () => {
  const said = usdAgent.describe(LAYER);
  assert.match(said, /- \/World\/Crate \(Cube\): at \(1, 0.5, 0\); size 1/);
  assert.match(said, /- \/World\/Pump \(Group\): refers to \.\/models\/pump\.glb; material \/World\/Looks\/Steel/);
  assert.match(said, /moves over time, with keys at 0, 48/);
  assert.match(said, /Files it refers to:\n- \.\/models\/pump\.glb \(reference\)/);
  assert.match(run(usdAgent, LAYER, 'read_prim', { prim: '/World/Crate' }).said, /^def Cube "Crate"/);
});

test('the agent adds a shape and a model file, places and paints them, and removes them', () => {
  const first = run(usdAgent, LAYER, 'add_prim', {
    type: 'Sphere',
    name: 'Crate',
    parent: '/World',
    position: [0, 1, 2],
  });
  const { said } = first;
  let { text } = first;
  /* a name in use is not taken twice */
  const ball = present(/Added (\/World\/\w+)\./.exec(said)?.[1], said);
  assert.notEqual(ball, '/World/Crate');
  ({ text } = run(usdAgent, text, 'add_model', {
    file: './models/valve.gltf',
    name: 'Valve',
    parent: '/World',
    rotation: [0, 90, 0],
  }));
  ({ text } = run(usdAgent, text, 'place_prim', { prim: ball, scale: [2, 2, 2] }));
  ({ text } = run(usdAgent, text, 'set_look', { prim: ball, color: [1, 0, 0], material: '/World/Looks/Steel' }));
  ({ text } = run(usdAgent, text, 'set_physics', { prim: ball, rigid_body: true, mass: 2.5 }));
  ({ text } = run(usdAgent, text, 'set_stage', { up_axis: 'Z', meters_per_unit: 0.01 }));
  const layer = readUsd(text);
  assert.deepEqual(layer.findings, []);
  assert.deepEqual(transformOf(present(layer.byPath.get(ball), ball)).simple, {
    translate: [0, 1, 2],
    rotate: [0, 0, 0],
    scale: [2, 2, 2],
  });
  assert.deepEqual(textsOf(metaOf(present(layer.byPath.get(ball), ball).metadata, 'apiSchemas')?.value), [
    'PhysicsRigidBodyAPI',
    'PhysicsMassAPI',
  ]);
  assert.equal(textsOf(metaOf(layer.metadata, 'upAxis')?.value)[0], 'Z');
  assert.match(
    usdAgent.describe(text),
    /\/World\/Valve \(Group\): turned \(0, 90, 0\); refers to \.\/models\/valve\.gltf/,
  );
  ({ text } = run(usdAgent, text, 'remove_prims', { prims: [ball, '/World/Valve'] }));
  assert.deepEqual(
    eachPrim(readUsd(text)).map(prim => prim.path),
    eachPrim(readUsd(LAYER)).map(prim => prim.path),
  );
});

test('what the agent asks wrongly of a scene is refused with why', () => {
  assert.throws(() => run(usdAgent, LAYER, 'place_prim', { prim: '/World/Nothing', position: [0, 0, 0] }), /no prim/);
  assert.throws(() => run(usdAgent, LAYER, 'place_prim', { prim: '/World/Crate', position: [0, 0] }), /three numbers/);
  assert.throws(() => run(usdAgent, LAYER, 'rename_prim', { prim: '/World/Crate', name: 'a b' }), /no name of a prim/);
  assert.throws(() => run(usdAgent, LAYER, 'set_look', { prim: '/World/Crate', color: [2, 0, 0] }), /from 0 to 1/);
});

test('the agent reads and changes a glTF model, and its file stays written as it was', () => {
  const agent = gltfAgent(false);
  const before = triangleGltf();
  assert.match(
    agent.describe(agent.read(before)),
    /- nodes\/1 "Flag": at \(0, 1, 0\); mesh meshes\/0, material materials\/0/,
  );
  let { text } = run(agent, before, 'place_node', { node: 'nodes/1', position: [3, 1, 0] });
  ({ text } = run(agent, text, 'set_material', { material: 'materials/0', base_color: [0, 1, 0, 1], roughness: 0.2 }));
  ({ text } = run(agent, text, 'add_node', {
    name: 'Second flag',
    parent: 'nodes/0',
    mesh: 'meshes/0',
    position: [1, 1, 0],
  }));
  const json = gltfOf(text);
  assert.deepEqual(json.nodes?.[1]?.translation, [3, 1, 0]);
  assert.deepEqual(json.materials?.[0]?.pbrMetallicRoughness, { baseColorFactor: [0, 1, 0, 1], roughnessFactor: 0.2 });
  assert.deepEqual(json.nodes[2], { name: 'Second flag', mesh: 0, translation: [1, 1, 0] });
  /* two spaces a level and a line at its end, as before */
  assert.ok(text.startsWith('{\n  "asset"') && text.endsWith('}\n'));
  assert.throws(() => run(agent, before, 'place_node', { node: 'nodes/7', position: [0, 0, 0] }), /no node/);
  /* the document the function was handed is left as it was */
  const read = agent.read(before);
  present(
    agent.functions.find(fn => fn.name === 'rename_part'),
    'rename_part',
  ).run(read, { part: 'nodes/0', name: 'Mast' }, {});
  assert.equal(read.json.nodes?.[0]?.name, 'Base');
});

test('the agent changes a GLB model in its file, whose binary buffer stays byte for byte', () => {
  const agent = gltfAgent(true);
  const before = base64Of(triangleGlb());
  const { text } = run(agent, before, 'rename_part', { part: 'nodes/1', name: 'Pennant' });
  const parts = glbParts(bytesOf(text));
  assert.equal(gltfOf(parts.json).nodes?.[1]?.name, 'Pennant');
  assert.deepEqual([...(parts.bin ?? [])], [...triangleBuffer()]);
});

test('the agent is refused an attribute and a stage that USD cannot read or does not take', () => {
  const scene =
    '#usda 1.0\n(\n    defaultPrim = "World"\n    startTimeCode = 10\n)\n\ndef Xform "World"\n{\n}\n\ndef Xform "Other"\n{\n}\n';
  const attribute = { prim: '/World', type: 'double', name: 'size', value: '2' };
  const refused: ReadonlyArray<readonly [string, Record<string, unknown>, RegExp]> = [
    ['set_attribute', { ...attribute, type: 'json' }, /"json" is no type USD knows/],
    ['set_attribute', { ...attribute, name: 'New thing' }, /"New thing" is no name of a property/],
    ['set_attribute', { ...attribute, name: '1.1' }, /is no name of a property/],
    ['set_stage', { meters_per_unit: 0 }, /metersPerUnit is a number above 0/],
    ['set_stage', { time_codes_per_second: 0 }, /timeCodesPerSecond is a number above 0/],
    ['set_stage', { default_prim: 'Nowhere' }, /no prim "Nowhere" at its top: World, Other/],
    ['set_stage', { end_time: 5 }, /would end at 5, before it starts at 10/],
  ];
  for (const [name, args, why] of refused) {
    assert.throws(() => run(usdAgent, scene, name, args), why, JSON.stringify(args));
  }
  for (const [type, name] of [
    ['uniform token', 'axis'],
    ['point3f[]', 'points'],
    ['rel', 'physics:body0'],
    ['double3', 'xformOp:translate.timeSamples'],
    ['quatf', 'xformOp:orient'],
    ['custom string', 'userProperties:note'],
  ] as const) {
    const value =
      type === 'custom string' ? '"x"' : type === 'rel' ? '</Other>' : type.endsWith('token') ? '"Y"' : '(1, 1, 1)';
    const samples = name.endsWith('timeSamples') ? '{ 1: (0, 0, 0) }' : type === 'point3f[]' ? '[(1, 1, 1)]' : value;
    assert.match(run(usdAgent, scene, 'set_attribute', { prim: '/World', type, name, value: samples }).text, /World/);
  }
  const removed = run(usdAgent, scene, 'remove_prims', { prims: ['/World'] }).text;
  assert.doesNotMatch(removed, /defaultPrim/, 'the stage no longer names a prim that is gone');
});
