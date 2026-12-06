/* Workspaces of the storage in the page (spec 101, user story 3; T025): the example's person has one workspace, which
   holds the projects of the example; one is made, renamed and deleted in the page, as the program does it on disk. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  create,
  fromBinary,
  toBinary,
  type DescMessage,
  type DescMethodUnary,
  type MessageInitShape,
  type MessageShape,
} from '@bufbuild/protobuf';
import { methodName } from '../../src/storage/backend';
import { example } from '../../src/storage/backends/_example';
import { makeWorld } from '../../src/storage/backends/common/server';
import { Projects } from '../../src/storage/gen/adp/storage/v1/projects_pb';
import { refused as caught } from './support';

function page() {
  const { server } = makeWorld({ ...example, answerMs: 0 });
  let calls = 0;
  return async <I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    request: MessageInitShape<I>,
  ): Promise<MessageShape<O>> =>
    fromBinary(
      method.output,
      await server.handle(methodName(method), toBinary(method.input, create(method.input, request)), `call-${calls++}`),
    );
}
const refused = async (run: () => Promise<unknown>, code: string) => {
  const refusal = await caught(run());
  assert.equal(refusal.code, code);
  return refusal;
};
const WEB = { sizeId: 'web', optionIds: ['csharp'], recipeIds: ['docs'] };

test('the example has one workspace, Default, and every project of the example is in it', async () => {
  const call = page();
  const read = await call(Projects.method.read, {});
  assert.deepEqual(
    read.workspaces.map(one => [one.name, one.folder, one.repositories]),
    [['Default', '~/git', read.projects.length]],
  );
  assert.ok(read.projects.length > 0);
  for (const project of read.projects) assert.equal(project.workspaceId, read.workspaces[0].id);
});

test('a workspace is made, a project is made in it at its folder, and it is renamed', async () => {
  const call = page();
  const made = await call(Projects.method.createWorkspace, { name: ' Client work ' });
  assert.deepEqual(
    made.workspaces.map(one => [one.name, one.folder, one.repositories]),
    [
      ['Default', '~/git', made.projects.length],
      ['Client work', '~/client-work', 0],
    ],
  );
  const client = made.workspaces[1];
  await refused(() => call(Projects.method.createWorkspace, { name: 'client WORK' }), 'taken');
  await refused(() => call(Projects.method.createWorkspace, { name: '  ' }), 'incomplete');

  const { project } = await call(Projects.method.create, { name: 'Web Shop', workspaceId: client.id, ...WEB });
  assert.deepEqual([project!.path, project!.workspaceId], ['~/client-work/web-shop', client.id]);
  const elsewhere = await call(Projects.method.create, { name: 'Other Shop', ...WEB });
  assert.deepEqual(
    [elsewhere.project!.path, elsewhere.project!.workspaceId],
    ['~/git/other-shop', made.workspaces[0].id],
  );

  const renamed = await call(Projects.method.renameWorkspace, { workspaceId: client.id, name: 'Clients' });
  assert.deepEqual(
    renamed.workspaces.map(one => [one.name, one.folder, one.repositories]),
    [
      ['Default', '~/git', made.projects.length + 1],
      ['Clients', '~/client-work', 1],
    ],
  );
  await refused(() => call(Projects.method.renameWorkspace, { workspaceId: client.id, name: 'default' }), 'taken');
  await refused(() => call(Projects.method.renameWorkspace, { workspaceId: 'nobody', name: 'Mine' }), 'unknown');
});

test('a workspace is deleted: one that holds projects only where the call says so, and the last one never', async () => {
  const call = page();
  const made = await call(Projects.method.createWorkspace, { name: 'Client work' });
  const [first, client] = made.workspaces;
  const { project } = await call(Projects.method.create, { name: 'Web Shop', workspaceId: client.id, ...WEB });

  const held = await refused(() => call(Projects.method.deleteWorkspace, { workspaceId: client.id }), 'not-empty');
  assert.equal(held.message, 'Client work holds 1 repository. It is deleted with it.');
  const gone = await call(Projects.method.deleteWorkspace, { workspaceId: client.id, withRepositories: true });
  assert.deepEqual(
    gone.workspaces.map(one => one.name),
    ['Default'],
  );
  assert.ok(!gone.projects.some(one => one.id === project!.id));

  const last = await refused(
    () => call(Projects.method.deleteWorkspace, { workspaceId: first.id, withRepositories: true }),
    'last',
  );
  assert.equal(last.message, 'Default is your only workspace, and stays.');
});
