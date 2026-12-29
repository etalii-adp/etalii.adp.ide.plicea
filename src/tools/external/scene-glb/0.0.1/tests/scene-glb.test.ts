/* The GLB model: what a new model starts with is a .glb file with nothing wrong in it, its checks say what is wrong in
   a file, and the agent changes the model in the file. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bytesOf } from '../../../../../core/platform/texts/base64';
import { nth, present } from '../../../../../core/platform/present';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { agent } from '../service/agent/agent';
import type { Finding } from '../../../../../core/platform/service/statement';
import { checks as checked } from '../service/checks/checks';

/* what the checks find, each as a finding */
const checks = async (file: Parameters<typeof checked>[0]): Promise<Finding[]> =>
  (await checked(file)).map(one => (typeof one === 'string' ? { message: one } : one));

test('a new model has nothing wrong in it, as an example and for the agent', async () => {
  for (const file of [newExampleFile(), newEmptyFile()]) {
    assert.equal(new TextDecoder().decode(bytesOf(file).subarray(0, 4)), 'glTF');
    assert.deepEqual(await checks({ text: '', start: bytesOf(file) }), []);
  }
});

test('the checks say that a file is no GLB file, and what is wrong in the model of one', async () => {
  const other = new TextEncoder().encode('PK\u0003\u0004 this is another kind of file altogether');
  assert.deepEqual(await checks({ text: '', start: other }), [
    { severity: 'error', message: 'This is no GLB file: it does not start with "glTF"' },
  ]);
  const doc = agent.read(newExampleFile());
  nth(present(doc.json.nodes, 'the nodes'), 0).mesh = 3;
  const wrong = bytesOf(agent.write(doc, newExampleFile()));
  const found = await checks({ text: '', start: wrong });
  assert.deepEqual(
    found.map(one => one.severity),
    ['error'],
  );
  assert.match(found[0]?.message ?? '', /mesh/);
});

test('the agent reads a new model and renames a node of it, in the .glb file', () => {
  assert.equal(agent.name, 'glb_model');
  const doc = agent.read(newExampleFile());
  assert.match(agent.describe(doc), /- nodes\/0 "Crate"/);
  const done = present(
    agent.functions.find(one => one.name === 'rename_part'),
    'rename_part',
  ).run(doc, { part: 'nodes/0', name: 'Box' }, {}) as { document?: typeof doc };
  const file = agent.write(present(done.document, 'document'), newExampleFile());
  assert.equal(new TextDecoder().decode(bytesOf(file).subarray(0, 4)), 'glTF');
  assert.match(agent.describe(agent.read(file)), /- nodes\/0 "Box"/);
});
