/* The remotes of the in-page example (spec 106, T005): Atlas's repository goes to origin, a project the wizard made
   goes nowhere yet, and a remote is added, renamed, pointed elsewhere and removed as git would, its branches with it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InPage } from '../../src/service/backends/common/in-page';
import { makeWorld } from '../../src/service/backends/common/server';
import { Git, RefKind } from '../../src/storage/gen/adp/storage/v1/git_pb';
import { Projects } from '../../src/storage/gen/adp/storage/v1/projects_pb';
import { example } from './example-seed';
import { refused } from './support';

async function open() {
  const backend = new InPage('memory', makeWorld(example));
  const projects = await backend.call(Projects.method.read, {});
  await backend.call(Projects.method.open, { projectId: projects.lastOpenedId });
  return { backend, projectId: projects.lastOpenedId };
}

test('Atlas goes to origin, which its branch follows, and a project the wizard made goes nowhere yet', async () => {
  const { backend, projectId } = await open();
  const [origin] = (await backend.call(Git.method.read, { projectId })).roots[0].remotes;
  assert.deepEqual(
    [origin.name, origin.address, origin.followedBy],
    ['origin', 'https://git.example.org/atlas/atlas-platform.git', ['develop']],
  );
  const { project } = await backend.call(Projects.method.create, { name: 'Web Shop', sizeId: 'console' });
  await backend.call(Projects.method.open, { projectId: project!.id });
  assert.deepEqual((await backend.call(Git.method.read, { projectId: project!.id })).roots[0].remotes, []);
});

test('a remote is added, renamed, pointed elsewhere and removed, with its branches and what follows them', async () => {
  const { backend, projectId } = await open();
  const root = async () => (await backend.call(Git.method.read, { projectId })).roots[0];
  const remotes = async () => (await root()).remotes.map(remote => `${remote.name} ${remote.address}`);

  assert.equal(
    (await backend.call(Git.method.addRemote, { projectId, name: 'mirror', address: 'git@example.org:atlas.git' }))
      .message,
    'Added remote mirror',
  );
  assert.deepEqual(await remotes(), [
    'origin https://git.example.org/atlas/atlas-platform.git',
    'mirror git@example.org:atlas.git',
  ]);
  const taken = await refused(backend.call(Git.method.addRemote, { projectId, name: 'origin', address: 'x.git' }));
  assert.deepEqual([taken.code, taken.message], ['git', 'error: remote origin already exists.']);
  for (const address of ['https://dana:secret@example.org/x.git', 'https://token@example.org/x.git', '-u x', 'ext::sh'])
    assert.equal(
      (await refused(backend.call(Git.method.addRemote, { projectId, name: 'x', address }))).code,
      'invalid',
    );
  assert.equal(
    (await refused(backend.call(Git.method.addRemote, { projectId, name: 'a..b', address: 'x.git' }))).code,
    'invalid',
  );

  /* renamed: its branches and the upstream that names one go with it */
  await backend.call(Git.method.renameRemote, { projectId, from: 'origin', to: 'upstream' });
  let now = await root();
  assert.equal(now.upstream, 'upstream/develop');
  assert.ok(now.refs.filter(ref => ref.kind === RefKind.REMOTE).every(ref => ref.name.startsWith('upstream/')));
  assert.deepEqual(now.remotes.find(remote => remote.name === 'upstream')?.followedBy, ['develop']);

  await backend.call(Git.method.setRemoteAddress, {
    projectId,
    name: 'upstream',
    address: 'https://example.org/a.git',
  });
  assert.deepEqual(await remotes(), ['upstream https://example.org/a.git', 'mirror git@example.org:atlas.git']);
  const none = await refused(backend.call(Git.method.setRemoteAddress, { projectId, name: 'nope', address: 'x.git' }));
  assert.deepEqual([none.code, none.message], ['git', "error: No such remote: 'nope'"]);

  /* removed: its branches are gone, and nothing follows them */
  await backend.call(Git.method.removeRemote, { projectId, name: 'upstream' });
  now = await root();
  assert.deepEqual([now.upstream, now.ahead, now.behind], ['', 0, 0]);
  assert.ok(!now.refs.some(ref => ref.kind === RefKind.REMOTE));
  assert.deepEqual(await remotes(), ['mirror git@example.org:atlas.git']);
});

test('a project with no remote is told to define one to push, and a push that defines one goes there and follows it', async () => {
  const { backend } = await open();
  const { project } = await backend.call(Projects.method.create, { name: 'Web Shop', sizeId: 'console' });
  const projectId = project!.id;
  await backend.call(Projects.method.open, { projectId });
  const root = async () => (await backend.call(Git.method.read, { projectId })).roots[0];
  assert.equal((await root()).upstream, '', 'a new branch follows nothing');
  assert.match((await refused(backend.call(Git.method.push, { projectId }))).message, /no remote yet/);
  await refused(
    backend.call(Git.method.push, {
      projectId,
      define: { name: 'origin', address: 'https://dana:x@example.org/s.git' },
    }),
  );
  assert.deepEqual((await root()).remotes, [], 'nothing is added for a refused address');
  const pushed = await backend.call(Git.method.push, {
    projectId,
    define: { name: 'shop', address: 'https://example.org/shop.git' },
  });
  const after = await root();
  assert.match(pushed.message, /to new branch shop\//);
  assert.deepEqual(
    after.remotes.map(remote => [remote.name, remote.address, remote.followedBy]),
    [['shop', 'https://example.org/shop.git', [after.branch]]],
  );
  assert.equal(after.upstream, `shop/${after.branch}`);
});
