/* The data folder as the program makes and reads it (spec 101, the folder contract; T017): the root, the two files of
   git, the users' folder, its own git repository with one commit by the administrator, a user's folder with a
   workspace, and the names folders get. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { readSettings } from '../../src/core/disk/write-settings';
import { DataFolder } from '../../src/core/service/workspace/admin/data-folder-class';
import { IGNORED } from '../../src/core/service/workspace/admin/data-folder';
import { tempFolder } from './on-disk';
import { leading, nth } from '../../src/core/platform/present';

const NOW = '2026-12-05T10:00:00.000Z';
let made = 0;
const ids = (): string => `id${String(++made).padStart(23, '0')}`;
const git = (folder: string, ...args: string[]): string =>
  execFileSync('git', args, { cwd: folder, encoding: 'utf8' }).trim();
const settingsOf = async (file: string) => {
  const read = readSettings(await readFile(file, 'utf8'));
  assert.ok('settings' in read, 'error' in read ? `${file}: ${read.error}` : '');
  return read.settings;
};
const make = async (name: string): Promise<{ root: string; data: DataFolder }> => {
  const root = join(await tempFolder(name), 'data');
  const data = await DataFolder.make(root, {
    administrator: 'ada',
    scratch: join(root, '..', 'scratch'),
    newId: ids,
    now: () => NOW,
  });
  return { root, data };
};

test('a data folder that is made holds its root, the two files of git and the users, in a repository of its own with one commit', async () => {
  const { root } = await make('data-folder-made');
  assert.deepEqual((await readdir(root)).sort(), ['.adp', '.git', '.gitattributes', '.gitignore', 'users']);
  const top = await settingsOf(join(root, '.adp'));
  assert.equal(top.kind, 'adp/admin-portal@0.0.1');
  assert.equal(top.name, 'Administration');
  assert.deepEqual(
    top.children.map(child => child.folder),
    ['users'],
  );
  const users = await settingsOf(join(root, 'users', '.adp'));
  assert.deepEqual([users.kind, users.name, users.id], ['adp/admin-users@0.0.1', 'Users', nth(top.children, 0).id]);
  assert.equal(await readFile(join(root, '.gitattributes'), 'utf8'), '*.adp text eol=lf merge=union\n');
  assert.deepEqual((await readFile(join(root, '.gitignore'), 'utf8')).trim().split('\n'), [...IGNORED]);
  assert.deepEqual(IGNORED, ['.user.adp', 'preview.cache', '/users/*/*/*/', '/former/*/*/*/']);
  /* one commit, by the administrator, of these four files and no other; nothing is left to commit */
  assert.equal(git(root, 'log', '--format=%an|%s'), 'ada|Set up the data folder');
  assert.deepEqual(git(root, 'ls-files').split('\n').sort(), ['.adp', '.gitattributes', '.gitignore', 'users/.adp']);
  assert.equal(git(root, 'status', '--porcelain'), '');
});

test('a folder that is a data folder already is taken as it is: nothing of it is written, and nothing is committed', async () => {
  const { root } = await make('data-folder-again');
  const before = git(root, 'rev-parse', 'HEAD');
  const text = await readFile(join(root, '.adp'), 'utf8');
  const again = await DataFolder.make(root, {
    administrator: 'bob',
    scratch: join(root, '..', 'scratch'),
    newId: ids,
    now: () => NOW,
  });
  assert.equal(git(root, 'rev-parse', 'HEAD'), before);
  assert.equal(await readFile(join(root, '.adp'), 'utf8'), text);
  assert.deepEqual((await again.read()).users, []);
  /* one that lost a file of git or its repository gets it again, and that is a commit of what was written */
  const { root: bare } = await make('data-folder-bare');
  execFileSync('git', ['rm', '--quiet', '.gitignore'], { cwd: bare });
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', 'commit', '--quiet', '-m', 'gone'], {
    cwd: bare,
  });
  await DataFolder.make(bare, {
    administrator: 'ada',
    scratch: join(bare, '..', 'scratch'),
    newId: ids,
    now: () => NOW,
  });
  assert.ok(existsSync(join(bare, '.gitignore')));
  assert.equal(git(bare, 'log', '-1', '--format=%an|%s'), 'ada|Set up the data folder');
  assert.equal(git(bare, 'status', '--porcelain'), '');
});

test("a user that is added is a folder with the account in its .adp and a workspace Default, each one new line of its parent's file", async () => {
  const { root, data } = await make('data-folder-user');
  const priya = await data.addUser({
    id: 'aaaa1111bbbb2222cccc3333',
    name: 'Priya Nair',
    email: 'priya.nair@example.org',
  });
  assert.equal(priya.folder, 'priya-nair');
  const file = await settingsOf(join(root, 'users', 'priya-nair', '.adp'));
  assert.deepEqual(
    [file.id, file.name, file.kind, file.account],
    [
      'aaaa1111bbbb2222cccc3333',
      'Priya Nair',
      'adp/admin-user@0.0.1',
      { email: 'priya.nair@example.org', state: 'active', created: NOW },
    ],
  );
  assert.deepEqual(
    file.children.map(child => child.folder),
    ['default'],
  );
  const workspace = await settingsOf(join(root, 'users', 'priya-nair', 'default', '.adp'));
  assert.deepEqual(
    [workspace.id, workspace.name, workspace.kind],
    [nth(file.children, 0).id, 'Default', 'adp/admin-workspace@0.0.1'],
  );
  /* git says of it what it says of any change: one file changed by one line, and the new folder */
  assert.deepEqual(git(root, 'status', '--porcelain', '--untracked-files=all').split('\n').sort(), [
    '?? users/priya-nair/.adp',
    '?? users/priya-nair/default/.adp',
    'M users/.adp',
  ]);
  /* the first user is the key of the list and its own line; every further one is one line */
  assert.equal(git(root, 'diff', '--numstat'), '2\t0\tusers/.adp');

  /* a second user of the same name, and names no folder can have, get a folder all the same */
  const second = await data.addUser({ id: 'dddd', name: 'Priya Nair', email: 'priya@example.org' });
  assert.equal(git(root, 'diff', '--numstat'), '3\t0\tusers/.adp');
  const odd = await data.addUser({ id: 'eeee', name: '…', email: 'odd@example.org' });
  const dots = await data.addUser({ id: 'ffff', name: 'CON', email: 'con@example.org' });
  assert.equal(second.folder, 'priya-nair-2');
  assert.match(odd.folder, /^user(-\d+)?$/);
  assert.notEqual(dots.folder.toLowerCase(), 'con');
  const read = await data.read();
  assert.deepEqual(read.problems, []);
  assert.deepEqual(
    read.users.map(user => [user.id, user.name, user.folder, user.account.email, user.account.state]),
    [
      ['aaaa1111bbbb2222cccc3333', 'Priya Nair', 'priya-nair', 'priya.nair@example.org', 'active'],
      ['dddd', 'Priya Nair', 'priya-nair-2', 'priya@example.org', 'active'],
      ['eeee', '…', odd.folder, 'odd@example.org', 'active'],
      ['ffff', 'CON', dots.folder, 'con@example.org', 'active'],
    ],
  );
  assert.deepEqual(
    (await data.workspaces(priya)).map(found => [found.name, found.folder]),
    [['Default', 'default']],
  );
});

test('what is wrong with a user is said as the folder contract has it, and the others are read all the same', async () => {
  const { root, data } = await make('data-folder-wrong');
  await data.addUser({ id: 'a1', name: 'Ada One', email: 'one@example.org' });
  await data.addUser({ id: 'b2', name: 'Bo Two', email: 'ONE@example.org' });
  await data.addUser({ id: 'c3', name: 'Cy Three', email: 'three@example.org' });
  const cy = join(root, 'users', 'cy-three', '.adp');
  await writeFile(cy, (await readFile(cy, 'utf8')).replace(/^account: .*\n/m, ''));
  /* a folder without an .adp is no user, and no problem */
  await mkdir(join(root, 'users', 'left-behind'));
  const read = await data.read();
  assert.deepEqual(
    read.users.map(user => user.id),
    ['a1', 'b2'],
  );
  assert.deepEqual(
    read.problems.map(problem => [problem.file, problem.says]),
    [
      ['users/cy-three/.adp', 'The account of this user is not complete: it has no account.'],
      ['users/ada-one/.adp', 'Two users have the email one@example.org: Ada One and Bo Two.'],
      ['users/bo-two/.adp', 'Two users have the email one@example.org: Ada One and Bo Two.'],
    ],
  );
  /* a user's state and settings are written as one line each, and read back */
  const [ada] = leading(read.users, 1);
  await data.writeUser({ ...ada, account: { ...ada.account, state: 'locked' }, settings: { theme: 'dark' } });
  const after = nth((await data.read()).users, 0);
  assert.deepEqual([after.account.state, after.settings], ['locked', { theme: 'dark' }]);
});
