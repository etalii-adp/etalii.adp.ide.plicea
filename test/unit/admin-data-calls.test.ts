/* What the administrator asks of a workspace and a repository (spec 101, FR-031 to FR-036; T045): the details of git
   without what authenticates, a size counted on request, and what is deleted for good: a repository, a workspace and
   a user that was deleted with its data kept, each gone from the disk with its file and its line, and no command of
   the history. */
import { leading, nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { Admin, CheckedOutKind, SizeState } from '../../src/core/storage/gen/adp/storage/v1/admin_pb';
import { History } from '../../src/core/storage/gen/adp/storage/v1/history_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { portal, refused } from './admin-portal';
import { gitIn, write } from './on-disk';

const TOKEN = 'tok3n-of-the-test';

/* a program with one user who has a repository in its first workspace, a second workspace, and a repository whose
   clone is outside the data folder */
async function withData() {
  const made = await portal();
  const { home, root, setUp, add, signIn } = made;
  const userId = await add('Dana Lee', 'dana@example.test');
  const dana = await signIn('dana@example.test');
  const created = await dana.wire.call(Projects.method.create, {
    name: 'Web Shop',
    sizeId: 'web',
    optionIds: ['csharp'],
    recipeIds: ['docs'],
  });
  const clone = present(created.project, 'created.project').repository;
  await dana.wire.call(Projects.method.createWorkspace, { name: 'Lab' });
  const data = present(setUp.data, 'setUp.data');
  const user = present(
    (await data.read()).users.find(one => one.id === userId),
    'the value',
  );
  const [first, lab] = leading(await data.workspaces(user), 2);
  const repository = nth(await data.repositories(user, first), 0);
  const elsewhere = join(home, 'elsewhere');
  await mkdir(elsewhere);
  const outside = await data.addRepository(user, first, 'Elsewhere', { outside: elsewhere });
  return { ...made, root, userId, dana, clone, first, lab, repository, outside, data, user };
}

test('the details of git of a repository are answered without what authenticates', async () => {
  const { wire, clone, repository, outside } = await withData();
  const git = gitIn(clone);
  git('remote', 'add', 'origin', `https://dana:${TOKEN}@example.test/shop.git`);
  git('config', 'http.extraheader', `Authorization: Bearer ${TOKEN}`);
  git('add', '-A');
  git('commit', '-m', 'The first commit');
  await write(clone, { 'new.md': '# New\n' });
  const details = await wire.call(Admin.method.readRepository, { repositoryId: repository.id });
  assert.equal(details.repository, true);
  assert.deepEqual(
    details.remotes.map(remote => [remote.name, remote.fetch, remote.push]),
    [['origin', 'https://example.test/shop.git', 'https://example.test/shop.git']],
  );
  assert.equal(details.checkedOutKind, CheckedOutKind.BRANCH);
  assert.equal(details.checkedOut, git('branch', '--show-current').trim());
  assert.equal(details.lastHash, git('rev-parse', 'HEAD').trim());
  assert.deepEqual([details.lastSubject, details.lastAuthor, !!details.lastDate], ['The first commit', 'A test', true]);
  assert.equal(details.changedFiles, 1);
  assert.deepEqual(details.branches, [details.checkedOut]);
  assert.equal(details.outside, '');
  assert.ok(!JSON.stringify(details).includes(TOKEN));

  /* a clone outside the data folder says where it is; a folder that holds no repository says so */
  const other = await wire.call(Admin.method.readRepository, { repositoryId: outside.id });
  assert.deepEqual([other.repository, other.outside.endsWith('elsewhere')], [false, true]);
  await refused(wire.call(Admin.method.readRepository, { repositoryId: 'nothing' }), 'unknown');
});

test('a size is counted when it is asked for, told as it goes, kept in no file, and stopped on request', async () => {
  const { wire, root, repository, first, outside, sizes, admin, status } = await withData();
  assert.deepEqual((await wire.call(Admin.method.readSizes, {})).sizes, []);
  const before = status();
  await wire.call(Admin.method.calculateSize, { id: repository.id });
  await wire.call(Admin.method.calculateSize, { id: first.id });
  await admin.sizes.ended(repository.id);
  await admin.sizes.ended(first.id);
  /* the answer of the call that follows has every event before it */
  const read = await wire.call(Admin.method.readSizes, {});
  const of = (id: string) =>
    present(
      read.sizes.find(size => size.id === id),
      'read.sizes.find(size => size.id === id)',
    );
  assert.equal(of(repository.id).state, SizeState.DONE);
  assert.ok(of(repository.id).bytes > 0n && of(repository.id).files > 0n && of(repository.id).at);
  /* a workspace is one walk of its folder: the clone and the files beside it */
  assert.ok(of(first.id).bytes > of(repository.id).bytes && of(first.id).files > of(repository.id).files);
  const told = sizes().filter(size => size.id === repository.id);
  assert.equal(told.at(-1)?.state, SizeState.DONE);
  assert.equal(told.at(-1)?.bytes, of(repository.id).bytes);
  /* nothing of it is a change of the data folder */
  assert.equal(status(), before);
  assert.ok(!existsSync(join(root, 'sizes.yaml')));

  await wire.call(Admin.method.stopSize, { id: 'nothing' });
  await refused(wire.call(Admin.method.calculateSize, { id: 'nothing' }), 'unknown');
  await refused(wire.call(Admin.method.calculateSize, { id: outside.id }), 'outside');
});

test('a repository, a workspace and a user that was deleted are deleted for good, and the last workspace of a user stays', async () => {
  const { wire, root, folders, projectId, userId, clone, repository, first, lab, file } = await withData();
  const entries = async () => (await wire.call(History.method.read, { projectId })).entries.length;
  const commands = await entries();
  const at = join(root, 'users', 'dana-lee', 'default');
  assert.ok(existsSync(clone) && existsSync(join(at, repository.file)));
  await wire.call(Admin.method.calculateSize, { id: repository.id });

  await wire.call(Admin.method.deleteData, { id: repository.id });
  assert.ok(!existsSync(clone) && !existsSync(join(at, repository.file)));
  assert.doesNotMatch(await file('users', 'dana-lee', 'default', '.adp'), new RegExp(repository.id));
  /* its size is known no more */
  assert.ok(!(await wire.call(Admin.method.readSizes, {})).sizes.some(size => size.id === repository.id));
  await refused(wire.call(Admin.method.deleteData, { id: repository.id }), 'unknown');

  await wire.call(Admin.method.deleteData, { id: lab.id });
  assert.ok(!existsSync(join(root, 'users', 'dana-lee', 'lab')));
  assert.doesNotMatch(await file('users', 'dana-lee', '.adp'), new RegExp(lab.id));
  const last = await refused(wire.call(Admin.method.deleteData, { id: first.id }), 'in-use');
  assert.match(last.message, /last workspace/);
  assert.ok(existsSync(at));
  /* a user is not deleted this way */
  await refused(wire.call(Admin.method.deleteData, { id: userId }), 'unknown');
  /* none of it is a command of the history */
  assert.equal(await entries(), commands);

  /* a user that was deleted with its data kept: its folder, its line and its account go */
  await wire.call(Admin.method.deleteUser, { userId, withData: false });
  assert.ok(existsSync(join(root, 'former', 'dana-lee', 'default')));
  await wire.call(Admin.method.deleteData, { id: userId });
  assert.ok(!existsSync(join(root, 'former', 'dana-lee')));
  assert.doesNotMatch(await file('former', '.adp'), new RegExp(userId));
  assert.doesNotMatch(await readFile(join(folders.data, 'accounts.yaml'), 'utf8'), /dana@example\.test/);
});
