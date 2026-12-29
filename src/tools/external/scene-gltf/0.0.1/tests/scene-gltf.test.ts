/* The glTF model: what a new model starts with is an asset with nothing wrong in it, its checks say what is wrong in a
   file with its line, and the agent changes a model by the keys of its parts. */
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

test('a new model has nothing wrong in it, as an example and for the agent', async () => {
  for (const text of [newExampleFile(), newEmptyFile()]) {
    assert.equal((JSON.parse(text) as { asset?: { version?: string } }).asset?.version, '2.0');
    assert.deepEqual(await checks({ text }), []);
  }
});

test('the checks say what is wrong in a model with its line', async () => {
  const text = newExampleFile().replace('"mesh": 0', '"mesh": 3');
  assert.notEqual(text, newExampleFile());
  const found = await checks({ text });
  assert.equal(found.length, 1);
  assert.equal(found[0]?.line, text.split('\n').findIndex(line => line.includes('"mesh": 3')) + 1);
  assert.ok((await checks({ text: '{' })).length > 0);
});

test('the agent reads a new model and renames a node of it', () => {
  assert.equal(agent.name, 'gltf_model');
  const doc = agent.read(newExampleFile());
  assert.match(agent.describe(doc), /- nodes\/0 "Crate"/);
  const done = present(
    agent.functions.find(one => one.name === 'rename_part'),
    'rename_part',
  ).run(doc, { part: 'nodes/0', name: 'Box' }, {}) as { document?: typeof doc };
  const text = agent.write(present(done.document, 'document'), newExampleFile());
  assert.match(agent.describe(agent.read(text)), /- nodes\/0 "Box"/);
});

test('the agent adds the first node to a model that starts with none', async () => {
  const empty = newEmptyFile();
  const done = present(
    agent.functions.find(one => one.name === 'add_node'),
    'add_node',
  ).run(agent.read(empty), { name: 'Mast', position: [0, 2, 0] }, {}) as { document?: ReturnType<typeof agent.read> };
  const text = agent.write(present(done.document, 'document'), empty);
  assert.match(agent.describe(agent.read(text)), /- nodes\/0 "Mast": at \(0, 2, 0\)/);
  assert.deepEqual(await checks({ text }), []);
});
