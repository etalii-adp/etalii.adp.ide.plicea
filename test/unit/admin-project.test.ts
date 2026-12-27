/* The data folder as the one project of the administration portal (spec 101, FR-037, FR-043, FR-044; T030): the
   stores of a project answer for it, with the kinds of the administration portal; a repository shows as its file and
   nothing below its folder is read or answered; a name is changed without its folder moving; and the user portal
   still opens no data folder as a project. */
import { leading, nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Refused } from '../../src/core/storage/backend';
import { Wire } from '../../src/core/service/backends/common/wire/client';
import { noFaults, pair } from '../../src/core/service/backends/loopback/pair';
import { Admin } from '../../src/core/storage/gen/adp/storage/v1/admin_pb';
import { Catalogue } from '../../src/core/storage/gen/adp/storage/v1/catalogue_pb';
import { Content } from '../../src/core/storage/gen/adp/storage/v1/content_pb';
import { Git } from '../../src/core/storage/gen/adp/storage/v1/git_pb';
import { History } from '../../src/core/storage/gen/adp/storage/v1/history_pb';
import { Levels } from '../../src/core/storage/gen/adp/storage/v1/levels_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { Solution } from '../../src/core/storage/gen/adp/storage/v1/solution_pb';
import { Status } from '../../src/core/storage/gen/adp/storage/v1/status_pb';
import { newShortGuid } from '../../src/core/storage/ids';
import { readSettings } from '../../src/core/disk/write-settings';
import { attachAdmin } from '../../src/core/service/workspace/admin/attach-admin';
import { makeAdmin } from '../../src/core/service/workspace/admin/make-admin';
import { SetUp } from '../../src/core/service/workspace/admin/setup';
import { makeWorkspace } from '../../src/core/service/workspace/service';
import { adp, gitIn, write } from './on-disk';
import { account, clock, CODE, PATIENT, SILENT } from './program';
import { ADMIN } from './set-up';
import { standIn } from '../support/stand-in';

const refused = async (run: Promise<unknown>, code: string): Promise<Refused> => {
  let caught: unknown;
  await run.catch((error: unknown) => (caught = error));
  assert.ok(caught instanceof Refused, `refused with ${code}: ${String(caught)}`);
  assert.equal(caught.code, code);
  return caught;
};

/* A program that is set up, with one user who has a repository in its workspace: a project of the user's own, with a
   document nobody else is to read. */
async function portal() {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'adp-admin-project-')));
  const folders = { data: join(home, 'data'), settings: join(home, 'settings') };
  const ticking = clock();
  const setUp = await SetUp.open(folders, ticking, newShortGuid);
  const admin = makeAdmin({
    setUp,
    folders,
    name: 'the computer',
    startCode: CODE,
    clock: ticking,
    userPortal: () => 'http://127.0.0.1:4850/',
    watching: { watcher: SILENT },
  });
  const window = (token = ''): { wire: Wire; token: string } => {
    const held = { wire: standIn<Wire>(), token };
    held.wire = new Wire(
      'test',
      () => {
        const [near, far] = pair(noFaults(), () => false);
        attachAdmin(admin, far);
        return near;
      },
      { ...PATIENT, session: () => held.token },
    );
    return held;
  };
  const root = join(home, 'data', 'data');
  const first = window();
  const signed = await first.wire.call(Admin.method.setUp, { ...ADMIN, startCode: CODE.text, folder: root });
  first.token = signed.session;

  const workspace = await makeWorkspace({
    folders,
    name: 'the computer',
    startCode: CODE,
    clock: ticking,
    data: () => setUp.data,
    watching: { watcher: SILENT },
  });
  const dana = await account(workspace, 'Dana Lee', 'dana@example.test');
  const made = await dana.wire.call(Projects.method.create, {
    name: 'Web Shop',
    sizeId: 'web',
    optionIds: ['csharp'],
    recipeIds: ['docs'],
  });
  const repository = present(made.project, 'made.project').repository;
  await write(repository, { 'private.md': '# Nobody else reads this\n' });
  /* and a folder in the workspace that is no repository, with a file and an .adp of its own */
  const loose = join(root, 'users', 'dana-lee', 'default', 'scratch');
  await write(loose, { 'draft.md': '# A draft\n', '.adp': adp('scra0000', 'Scratch', 'structure-group') });
  return { admin, setUp, home, root, wire: first.wire, window, dana, workspace, repository };
}
/* the data folder as the administration portal lists it, opened, and every item of it by its name */
async function opened(wire: Wire) {
  const read = await wire.call(Projects.method.read, {});
  const [project] = leading(read.projects, 1);
  await wire.call(Projects.method.open, { projectId: project.id });
  const projectId = project.id;
  const solution = await wire.call(Solution.method.read, { projectId });
  const found = await wire.call(Solution.method.find, { projectId });
  const items = new Map(solution.items.map(item => [item.id, item]));
  for (const level of found.levels) {
    for (const item of level.items) {
      items.set(item.id, item);
    }
  }
  const all = found.itemIds.map(id => present(items.get(id), 'items.get(id)'));
  const named = (name: string) => {
    const item = all.find(one => one.name === name);
    assert.ok(item, `no item is called ${name}: ${all.map(one => one.name).join(', ')}`);
    return item;
  };
  return { read, project, projectId, all, named };
}

test('the administration portal lists the data folder as its one project, with its own kinds, and the stores of a project answer for it', async () => {
  const { wire, root, window } = await portal();
  const { read, project, projectId, all, named } = await opened(wire);
  assert.equal(read.projects.length, 1);
  assert.deepEqual([project.name, project.path, project.branch], ['Administration', root, 'main']);
  assert.deepEqual((await wire.call(Catalogue.method.read, {})).kinds.map(kind => kind.name).sort(), [
    'admin-portal',
    'admin-repository',
    'admin-user',
    'admin-users',
    'admin-workspace',
  ]);
  /* the hierarchy: the root, the users, the user, its workspace and its repository, each of its kind */
  assert.deepEqual(
    all.map(item => [item.name, item.kind]),
    [
      ['Administration', 'admin-portal'],
      ['Users', 'admin-users'],
      ['Dana Lee', 'admin-user'],
      ['Default', 'admin-workspace'],
      ['web-shop', 'admin-repository'],
    ],
  );
  /* every store of a project answers */
  assert.ok((await wire.call(Status.method.read, { projectId })).revision >= 1);
  assert.ok((await wire.call(Levels.method.read, { projectId })).revision >= 1);
  assert.ok((await wire.call(History.method.read, { projectId })).revision >= 1);
  const git = await wire.call(Git.method.read, { projectId });
  assert.equal(nth(git.roots, 0).branch, 'main');
  /* a user's .adp reads as text */
  const user = named('Dana Lee');
  const text = (await wire.call(Content.method.readFile, { projectId, ownerId: user.id, path: '.adp' })).text;
  assert.match(text, /^name: "Dana Lee"$/m);
  assert.match(text, /^account: \{ email: "dana@example\.test", state: active, /m);

  /* what the administration portal has no use for is refused in words, and nothing is answered before a sign-in */
  for (const run of [
    wire.call(Projects.method.add, { folder: root }),
    wire.call(Projects.method.clone, { address: root }),
    wire.call(Projects.method.create, { name: 'More' }),
    wire.call(Projects.method.forget, { projectId }),
    wire.call(Projects.method.createWorkspace, { name: 'More' }),
  ]) {
    await refused(run, 'not-here');
  }
  const stranger = window();
  await refused(stranger.wire.call(Projects.method.read, {}), 'signed-out');
  await refused(stranger.wire.call(Solution.method.read, { projectId }), 'signed-out');
  await refused(stranger.wire.call(Catalogue.method.read, {}), 'signed-out');
});

test('a repository shows as its file, and nothing below a folder in a workspace is read, listed or answered', async () => {
  const { wire, repository, root } = await portal();
  const { projectId, all, named } = await opened(wire);
  assert.ok(existsSync(join(repository, 'private.md')) && existsSync(join(repository, '.adp')));
  /* neither the project in the repository nor the folder beside it is an item, although each has an .adp */
  assert.deepEqual(
    all.map(item => item.name).filter(name => ['Web Shop', 'Scratch'].includes(name)),
    [],
  );
  const workspace = named('Default');
  const level = await wire.call(Solution.method.expand, { projectId, itemId: workspace.id });
  assert.deepEqual(
    level.items.map(item => item.name),
    ['web-shop'],
  );
  /* no file below them is a file beside the items of the workspace */
  const listed = JSON.stringify(await wire.call(Solution.method.find, { projectId }));
  for (const name of ['private.md', 'draft.md']) {
    assert.ok(!listed.includes(name), `${name} is listed`);
  }
  /* and none is answered, by whatever item it is asked of */
  for (const [owner, path] of [
    [workspace, 'web-shop/private.md'],
    [workspace, 'web-shop/.adp'],
    [workspace, 'web-shop/.git/config'],
    [workspace, 'scratch/draft.md'],
    [named('Dana Lee'), 'default/web-shop/private.md'],
    [named('Administration'), 'users/dana-lee/default/web-shop/private.md'],
  ] as const) {
    const no = await refused(wire.call(Content.method.readFile, { projectId, ownerId: owner.id, path }), 'outside');
    assert.equal(no.message, 'What is in a folder of a workspace is its user’s, and is not read here.');
    await refused(wire.call(Content.method.writeFile, { projectId, ownerId: owner.id, path, text: 'x' }), 'outside');
  }
  assert.equal(await readFile(join(repository, 'private.md'), 'utf8'), '# Nobody else reads this\n');
  /* git of the data folder names nothing below them either */
  assert.ok(!gitIn(root)('status', '--porcelain', '--untracked-files=all').includes('web-shop/'));
});

test('a name is changed without its folder moving, and what would take a folder away is not done through the hierarchy', async () => {
  const { wire, root, repository } = await portal();
  const { projectId, named } = await opened(wire);
  const user = named('Dana Lee');
  await wire.call(Solution.method.rename, { projectId, itemId: user.id, name: 'Dana Park' });
  const kept = readSettings(await readFile(join(root, 'users', 'dana-lee', '.adp'), 'utf8'));
  assert.ok('settings' in kept);
  assert.equal(kept.settings.name, 'Dana Park');
  assert.ok(!existsSync(join(root, 'users', 'dana-park')), 'the folder of the user moved with the name');
  assert.ok(existsSync(join(repository, '.git')), 'the repository is not where it was');
  /* Undo takes it back */
  await wire.call(History.method.undo, { projectId });
  const back = readSettings(await readFile(join(root, 'users', 'dana-lee', '.adp'), 'utf8'));
  assert.ok('settings' in back && back.settings.name === 'Dana Lee');

  /* a user, a workspace and a repository are added, deleted and moved by the calls of the administration portal,
     which say what goes with them: not as any item of a project is */
  const users = named('Users');
  for (const run of [
    wire.call(Solution.method.delete, { projectId, itemId: user.id }),
    wire.call(Solution.method.delete, { projectId, itemId: named('web-shop').id }),
    wire.call(Solution.method.move, { projectId, itemId: named('Default').id, parentId: users.id }),
    wire.call(Solution.method.add, { projectId, parentId: users.id, kind: 'admin-user' }),
  ]) {
    const no = await refused(run, 'not-here');
    assert.equal(no.message, 'That is done with the actions of the administration portal.');
  }
  assert.ok(existsSync(join(root, 'users', 'dana-lee', 'default', 'web-shop.adp')));
});

test('a change of the data folder is committed in the administrator’s name, whoever git says the person at the computer is', async () => {
  const { wire, root, dana, repository } = await portal();
  const { projectId, named } = await opened(wire);
  const user = named('Dana Lee');
  await wire.call(Solution.method.rename, { projectId, itemId: user.id, name: 'Dana Park' });
  const done = await wire.call(Git.method.commit, {
    projectId,
    message: 'Dana has another name',
    files: [{ itemId: user.id, path: '.adp' }],
  });
  assert.equal(done.message, 'Committed 1 file to main');
  const said = (...format: string[]) => gitIn(root)('log', '-1', ...format).trim();
  assert.equal(
    said('--format=%an <%ae> | %cn <%ce> | %s'),
    'administrator <administrator@administration.invalid> | administrator <administrator@administration.invalid> | Dana has another name',
  );
  assert.equal(said('--name-only', '--format='), 'users/dana-lee/.adp');
  /* an amended commit is the administrator's as well */
  await wire.call(Git.method.commit, { projectId, message: 'Dana Park', amend: true });
  assert.equal(said('--format=%an | %s'), 'administrator | Dana Park');

  /* a commit of a user, in a repository of its own, is by who git says that person is: the program names nobody */
  const mine = await dana.wire.call(Projects.method.read, {});
  const shopId = nth(mine.projects, 0).id;
  await dana.wire.call(Projects.method.open, { projectId: shopId });
  const shop = await dana.wire.call(Solution.method.read, { projectId: shopId });
  gitIn(repository)('config', 'user.name', 'Dana at her desk');
  gitIn(repository)('config', 'user.email', 'dana@desk.example.test');
  await dana.wire.call(Git.method.commit, {
    projectId: shopId,
    message: 'The first of the shop',
    files: [{ itemId: shop.rootId, path: '.adp' }],
  });
  assert.equal(
    gitIn(repository)('log', '-1', '--format=%an <%ae>').trim(),
    'Dana at her desk <dana@desk.example.test>',
  );
});

test('the user portal opens no data folder as a project', async () => {
  const { dana, root } = await portal();
  /* it is no folder of the person's own: nothing is said of what it holds (FR-018) */
  const no = await refused(dana.wire.call(Projects.method.add, { folder: root }), 'outside');
  assert.match(no.message, /is in the data folder, and not in one of your workspaces/);
});
