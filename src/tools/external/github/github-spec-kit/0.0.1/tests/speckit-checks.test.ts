/* What the service's check of a Spec Kit viewer's file finds wrong in it (service/checks/checks.ts): a root that leads
   out of the folder of the file, and a file that is not YAML, each in words. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checks } from '../service/checks/checks';
import { present } from '../../../../../../core/platform/present';

test('the check of a Spec Kit file says what is wrong in it, and nothing of a file that is right', async () => {
  assert.deepEqual(await checks({ text: 'root: specs\n' }), []);
  assert.deepEqual(await checks({ text: 'root: ../elsewhere\n' }), [
    'root leads out of the folder of the file (../elsewhere): the designer shows the folder of the file instead',
  ]);
  const notYaml = await checks({ text: 'root: [\n' });
  assert.equal(notYaml.length, 1);
  assert.match(present(notYaml[0], 'notYaml[0]'), /^it is not YAML: /);
});
