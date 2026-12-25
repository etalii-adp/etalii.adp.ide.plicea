/* The USD Scene: what a new scene starts with is a layer with nothing wrong in it, its checks say what is wrong in a
   file on its line, and the agent changes a scene by the paths of its prims. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { present } from '../../../../../core/platform/present';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { agent } from '../service/agent/agent';
import type { Finding } from '../../../../../core/platform/service/statement';
import { checks as checked } from '../service/checks/checks';

/* what the checks find, each as a finding */
const checks = async (file: Parameters<typeof checked>[0]): Promise<Finding[]> =>
  (await checked(file)).map(one => (typeof one === 'string' ? { message: one } : one));

test('a new scene has nothing wrong in it, as an example and for the agent', async () => {
  for (const text of [newExampleFile(), newEmptyFile()]) {
    assert.ok(text.startsWith('#usda 1.0'));
    assert.deepEqual(await checks({ text }), []);
  }
});

test('the checks say what is wrong in a scene on its line, and that a file it names is not there', async () => {
  const text = newExampleFile();
  const lines = text.split('\n');
  const at = lines.findIndex(line => line.includes('def '));
  lines[at] = present(lines[at], 'def').replace('def ', 'def 7');
  const found = await checks({ text: lines.join('\n') });
  assert.ok(found.some(one => one.severity !== 'warning' && one.line === at + 1));
  const named = text.replace(/\n$/, '') + '\n\ndef Xform "Pump" (\n    prepend references = @./pump.glb@\n)\n{\n}\n';
  assert.deepEqual(
    (
      await checks({
        text: named,
        beside: () => Promise.resolve(undefined),
        besideBytes: () => Promise.resolve(undefined),
      })
    ).map(one => one.message),
    ['The file "./pump.glb" is not there'],
  );
});

test('the agent reads a new scene and places a prim of it', () => {
  assert.equal(agent.name, 'usd_scene');
  const doc = newExampleFile();
  const said = agent.describe(agent.read(doc));
  const prim = present(/^\s*- (\/\S+\/Crate) \(Cube\)/m.exec(said)?.[1], said);
  const done = present(
    agent.functions.find(one => one.name === 'place_prim'),
    'place_prim',
  ).run(agent.read(doc), { prim, position: [3, 0.5, 3] }, {}) as { document?: string };
  assert.match(
    agent.describe(present(done.document, 'document')),
    new RegExp(`- ${prim} \\(Cube\\): at \\(3, 0.5, 3\\)`),
  );
});
