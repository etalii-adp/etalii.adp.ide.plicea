/* Workspaces at the user portal (spec 101, user story 3; T024): the workspaces of who is signed in are folders of
   that person's own in the data folder; a clone and a new project go into one, each with its repository file; one is
   made, renamed and deleted; and no call answers a folder of another user. */
import { leading, nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { readRepository } from '../../src/core/disk/repository';
import { readSettings } from '../../src/core/disk/write-settings';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import type { DataFolder } from '../../src/core/service/workspace/admin/data-folder-class';
import { confinedLink } from '../../src/core/service/workspace/service';
import { gitIn } from './on-disk';
import { account, program, SILENT, told, type Page } from './program';
import { shop } from './real-shop';
import { refused } from './support';
import { standIn } from '../support/stand-in';

const WEB = { sizeId: 'web', optionIds: ['csharp'], recipeIds: ['docs'] };
async function portal(): Promise<{ dana: Page; lee: Page; root: string }> {
  const { workspace, dataFolder } = await program({ watching: { watcher: SILENT }, dataFolder: true });
  const dana = await account(workspace, 'Dana Lee', 'dana@example.test');
  const lee = await account(workspace, 'Lee Park', 'lee@example.test');
  return { dana, lee, root: dataFolder };
}
const read = (page: Page) => page.wire.call(Projects.method.read, {});
const childrenOf = async (folder: string): Promise<string[]> => {
  const settings = readSettings(await readFile(join(folder, '.adp'), 'utf8'));
  assert.ok('settings' in settings);
  return settings.settings.children.map(child => child.folder ?? child.file ?? '');
};

test('who signs in has the workspace Default, and a new project and a clone with no folder named are made in it, each with its repository file', async () => {
  const { dana, root } = await portal();
  const home = join(root, 'users', 'dana-lee', 'default');
  const before = await read(dana);
  assert.deepEqual(
    before.workspaces.map(one => [one.name, one.folder, one.repositories]),
    [['Default', home, 0]],
  );
  const [first] = leading(before.workspaces, 1);

  const { project } = await dana.wire.call(Projects.method.create, { name: 'Web Shop', ...WEB });
  assert.deepEqual(
    [
      present(project, 'project').path,
      present(project, 'project').repository,
      present(project, 'project').workspaceId,
      present(project, 'project').branch,
    ],
    [join(home, 'web-shop'), join(home, 'web-shop'), first.id, 'main'],
  );
  /* a repository of its own, although the data folder around it is one: git of the data folder does not see it */
  assert.ok(existsSync(join(home, 'web-shop', '.git')));
  const data = gitIn(root);
  assert.ok(!data('status', '--porcelain', '--untracked-files=all').includes('web-shop/'));
  assert.deepEqual(await childrenOf(home), ['web-shop.adp']);
  const file = readRepository(await readFile(join(home, 'web-shop.adp'), 'utf8'));
  assert.ok('repository' in file);
  assert.deepEqual(
    [file.identity.name, file.repository.folder, file.repository.outside],
    ['web-shop', 'web-shop', undefined],
  );

  const from = await shop('workspace-clone-from');
  const cloned = await dana.wire.call(Projects.method.clone, { address: from.repository });
  assert.deepEqual(
    [present(cloned.project, 'cloned.project').repository, present(cloned.project, 'cloned.project').workspaceId],
    [join(home, 'clone'), first.id],
  );
  assert.deepEqual(await childrenOf(home), ['web-shop.adp', 'clone.adp']);
  const after = await read(dana);
  assert.deepEqual(
    after.workspaces.map(one => [one.name, one.repositories]),
    [['Default', 2]],
  );
  assert.deepEqual(
    after.projects.map(one => [one.name, one.workspaceId]),
    [
      ['Shop', first.id],
      ['Web Shop', first.id],
    ],
  );
  /* a folder that is named is taken as before, and is in no workspace */
  const outside = join(root, '..', 'elsewhere', 'made');
  const other = await dana.wire.call(Projects.method.create, { name: 'Elsewhere', path: outside, ...WEB });
  assert.deepEqual(
    [present(other.project, 'other.project').repository, present(other.project, 'other.project').workspaceId],
    [outside, ''],
  );
  assert.equal(nth((await read(dana)).workspaces, 0).repositories, 2);
});

test('a workspace is made, renamed and deleted, and a clone or a new project goes into the one that is chosen', async () => {
  const { dana, root } = await portal();
  const user = join(root, 'users', 'dana-lee');
  const made = await dana.wire.call(Projects.method.createWorkspace, { name: ' Client  work ' });
  assert.deepEqual(
    made.workspaces.map(one => [one.name, one.folder]),
    [
      ['Default', join(user, 'default')],
      ['Client work', join(user, 'client-work')],
    ],
  );
  assert.equal(told(dana.events, 'Projects').length, 1);
  const [first, client] = leading(made.workspaces, 2);
  assert.equal((await refused(dana.wire.call(Projects.method.createWorkspace, { name: 'client WORK' }))).code, 'taken');
  assert.equal((await refused(dana.wire.call(Projects.method.createWorkspace, { name: '  ' }))).code, 'incomplete');

  const { project } = await dana.wire.call(Projects.method.create, { name: 'Portal', workspaceId: client.id, ...WEB });
  assert.deepEqual(
    [present(project, 'project').repository, present(project, 'project').workspaceId],
    [join(user, 'client-work', 'portal'), client.id],
  );
  const from = await shop('workspace-chosen-from');
  const cloned = await dana.wire.call(Projects.method.clone, { address: from.repository, workspaceId: client.id });
  assert.equal(present(cloned.project, 'cloned.project').repository, join(user, 'client-work', 'clone'));

  /* another name: the folder keeps its name, and so every clone in it its place */
  const renamed = await dana.wire.call(Projects.method.renameWorkspace, { workspaceId: client.id, name: 'Clients' });
  assert.deepEqual(
    renamed.workspaces.map(one => [one.id, one.name, one.folder, one.repositories]),
    [
      [first.id, 'Default', join(user, 'default'), 0],
      [client.id, 'Clients', join(user, 'client-work'), 2],
    ],
  );
  assert.match(await readFile(join(user, 'client-work', '.adp'), 'utf8'), /\nname: "Clients"\n/);
  assert.equal(
    (await refused(dana.wire.call(Projects.method.renameWorkspace, { workspaceId: client.id, name: 'default' }))).code,
    'taken',
  );

  /* one that holds a repository is deleted only where the call says so; then its clones go, and its projects leave
     the list */
  const held = await refused(dana.wire.call(Projects.method.deleteWorkspace, { workspaceId: client.id }));
  assert.deepEqual([held.code, held.message], ['not-empty', 'Clients holds 2 repositories. They are deleted with it.']);
  assert.ok(existsSync(join(user, 'client-work', 'portal')));
  const deleted = await dana.wire.call(Projects.method.deleteWorkspace, {
    workspaceId: client.id,
    withRepositories: true,
  });
  assert.deepEqual([deleted.workspaces.map(one => one.name), deleted.projects.map(one => one.name)], [['Default'], []]);
  assert.ok(!existsSync(join(user, 'client-work')));
  assert.deepEqual(await childrenOf(user), ['default']);
  /* the last one stays */
  const last = await refused(dana.wire.call(Projects.method.deleteWorkspace, { workspaceId: first.id }));
  assert.deepEqual([last.code, last.message], ['last', 'Default is your only workspace, and stays.']);
  /* an empty one goes without more */
  const empty = nth((await dana.wire.call(Projects.method.createWorkspace, { name: 'Try' })).workspaces, 1);
  assert.deepEqual(
    (await dana.wire.call(Projects.method.deleteWorkspace, { workspaceId: empty.id })).workspaces.map(one => one.name),
    ['Default'],
  );
});

test('no call answers or changes a workspace of another user', async () => {
  const { dana, lee, root } = await portal();
  const mine = nth((await read(dana)).workspaces, 0);
  const theirs = (await read(lee)).workspaces;
  assert.deepEqual(
    theirs.map(one => one.folder),
    [join(root, 'users', 'lee-park', 'default')],
  );
  for (const call of [
    () => lee.wire.call(Projects.method.renameWorkspace, { workspaceId: mine.id, name: 'Mine now' }),
    () => lee.wire.call(Projects.method.deleteWorkspace, { workspaceId: mine.id, withRepositories: true }),
    () => lee.wire.call(Projects.method.create, { name: 'In yours', workspaceId: mine.id, ...WEB }),
    () => lee.wire.call(Projects.method.clone, { address: root, workspaceId: mine.id }),
  ]) {
    assert.equal((await refused(call())).code, 'unknown');
  }
  assert.match(await readFile(join(mine.folder, '.adp'), 'utf8'), /\nname: "Default"\n/);
  await dana.wire.call(Projects.method.createWorkspace, { name: 'Second' });
  assert.equal(told(lee.events, 'Projects').length, 0);
  assert.equal((await read(lee)).workspaces.length, 1);
});

test('nobody opens, makes a project in, clones into or clones from a folder of another user by its path (FR-018)', async () => {
  const { dana, lee, root } = await portal();
  const { project } = await dana.wire.call(Projects.method.create, { name: 'Web Shop', ...WEB });
  const hers = present(project, 'project').repository;
  const theirs = join(root, 'users', 'lee-park', 'default');
  for (const [call, what] of [
    [() => lee.wire.call(Projects.method.add, { folder: hers }), 'opened'],
    [() => lee.wire.call(Projects.method.add, { folder: root }), 'the data folder itself'],
    [() => lee.wire.call(Projects.method.clone, { address: hers }), 'cloned from by its path'],
    [() => lee.wire.call(Projects.method.clone, { address: 'file://' + hers }), 'cloned from as a file:// address'],
    [
      () =>
        lee.wire.call(Projects.method.clone, { address: join(theirs, '..', '..', 'dana-lee', 'default', 'web-shop') }),
      'by a way round',
    ],
    [
      () => lee.wire.call(Projects.method.create, { name: 'In yours', path: join(hers, '..', 'mine'), ...WEB }),
      'made in',
    ],
    [() => lee.wire.call(Projects.method.clone, { address: hers, folder: join(hers, '..', 'copy') }), 'cloned into'],
  ] as const) {
    assert.equal((await refused(call())).code, 'outside', what);
  }
  assert.deepEqual((await read(lee)).projects, []);
  /* a person's own folders are taken, and so is a folder outside the data folder */
  gitIn(hers)('add', '.');
  gitIn(hers)('commit', '--quiet', '-m', 'First');
  const cloned = await dana.wire.call(Projects.method.clone, { address: hers, folder: join(hers, '..', 'copy') });
  assert.equal(present(cloned.project, 'cloned.project').repository, join(hers, '..', 'copy'));
  const from = await shop('workspace-outside');
  const outside = await lee.wire.call(Projects.method.clone, { address: from.repository });
  assert.equal(present(outside.project, 'outside.project').repository, join(theirs, 'clone'));
});

test('a link of a project reads no folder of another user of the data folder', () => {
  /* paths as the system this runs on writes them: on Windows a folder has a drive and backslashes */
  const root = resolve('/data');
  const at = (...parts: string[]): string => join(root, ...parts);
  const elsewhere = (name: string): string => resolve('/elsewhere', name);
  const data = standIn<DataFolder>({ root });
  const dana = at('users', 'dana', 'default', 'shop');
  assert.equal(confinedLink(data, at('users', 'dana', 'default', 'other'), dana), undefined);
  assert.equal(confinedLink(data, elsewhere('repository'), dana), undefined, 'a folder outside the data folder');
  assert.equal(confinedLink(undefined, at('users', 'lee', 'default', 'shop'), dana), undefined, 'no data folder');
  for (const [folder, project] of [
    [at('users', 'lee', 'default', 'shop'), dana],
    [at('former', 'lee', 'default', 'shop'), dana],
    [root, dana],
    [at('users', 'dana', 'default', 'shop'), elsewhere('started')],
  ]) {
    assert.match(
      confinedLink(data, present(folder, 'folder'), present(project, 'project')) ?? '',
      /is a folder of another account/,
      folder,
    );
  }
});

test('a program without a data folder has no workspaces, and makes none', async () => {
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  assert.deepEqual((await read(page)).workspaces, []);
  assert.equal((await refused(page.wire.call(Projects.method.createWorkspace, { name: 'One' }))).code, 'not-here');
});
