/* The users of the data folder and the accounts held together (spec 101, research R3 and R8; T018, T019): an account
   that is made gets its folder; what a user's .adp says of the name, the email and the state is the account's at once;
   a locked account is refused in words and its sign-ins end; what does not fit is said; and what the computer had
   before the set-up is taken in. */
import { nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { stringify } from 'yaml';
import { Refused } from '../../src/core/storage/backend';
import { readRepository } from '../../src/core/disk/repository';
import { readSettings } from '../../src/core/disk/write-settings';
import { newShortGuid } from '../../src/core/storage/ids';
import { Accounts } from '../../src/core/service/workspace/accounts';
import { DataFolder } from '../../src/core/service/workspace/admin/data-folder-class';
import { Users } from '../../src/core/service/workspace/admin/users';
import type { Folders } from '../../src/core/service/workspace/system';
import { tempFolder } from './on-disk';
import { clock, PASSWORD } from './program';
import { standIn } from '../support/stand-in';

const NOW = '2026-12-05T10:00:00.000Z';
interface Made {
  folders: Folders;
  root: string;
  accounts: Accounts;
  data: DataFolder;
  users: Users;
}
/* a program's accounts, with or without a data folder that is made at once */
async function made(name: string, withData = true): Promise<Made> {
  const home = await tempFolder(name);
  const folders = { data: join(home, 'system', 'data'), settings: join(home, 'system', 'settings') };
  const root = join(home, 'data');
  const accounts = await Accounts.open(folders.data, clock());
  let data: DataFolder | undefined;
  const users = new Users(accounts, () => data, folders);
  const make = async (): Promise<DataFolder> =>
    (data = await DataFolder.make(
      root,
      { administrator: 'ada', scratch: join(folders.data, 'scratch'), newId: newShortGuid, now: () => NOW },
      folder => users.takeIn(folder),
    ));
  if (withData) {
    await make();
  }
  return standIn<
    Made & {
      make?: () => Promise<DataFolder>;
    }
  >({ folders, root, accounts, users, ...(withData ? { data: present(data, 'data') } : { make }) });
}
const edit = async (file: string, change: (text: string) => string): Promise<void> =>
  writeFile(file, change(await readFile(file, 'utf8')));
const refusedWith = async (run: Promise<unknown>): Promise<{ code: string; message: string }> => {
  try {
    await run;
  } catch (error) {
    assert.ok(error instanceof Refused, String(error));
    return { code: error.code, message: error.message };
  }
  return assert.fail('It was not refused.');
};
const git = (folder: string, ...args: string[]): string =>
  execFileSync('git', args, { cwd: folder, encoding: 'utf8' }).trim();

test('an account that is made gets its folder, and what the folder says of its name and email is the account at once', async () => {
  const { root, accounts, users } = await made('users-held');
  const dana = await accounts.create('Dana Lee', 'dana@example.test', PASSWORD);
  await users.created(dana);
  const file = join(root, 'users', 'dana-lee', '.adp');
  const read = readSettings(await readFile(file, 'utf8'));
  assert.ok('settings' in read);
  assert.deepEqual(
    [read.settings.id, read.settings.account],
    [dana.id, { email: 'dana@example.test', state: 'active', created: NOW }],
  );
  assert.ok(existsSync(join(root, 'users', 'dana-lee', 'default', '.adp')));
  /* nothing of what authenticates is in the data folder */
  const texts = await Promise.all(
    (await readdir(root, { recursive: true, withFileTypes: true }))
      .filter(entry => entry.isFile())
      .map(entry => readFile(join(entry.parentPath, entry.name), 'latin1')),
  );
  assert.ok(texts.length > 6, 'the files of the data folder, those of its git included');
  for (const secret of [dana.hash, dana.salt, PASSWORD]) {
    assert.ok(!texts.some(text => text.includes(secret)), 'what authenticates is in the data folder');
  }

  /* a hand on the file: another name and another email */
  await edit(file, text =>
    text.replace('"Dana Lee"', '"Dana Park"').replace('dana@example.test', 'dana.park@example.test'),
  );
  assert.deepEqual(await users.sync(), []);
  assert.deepEqual([dana.name, dana.email], ['Dana Park', 'dana.park@example.test']);
  assert.equal((await accounts.check('dana.park@example.test', PASSWORD)).id, dana.id);
  assert.equal((await refusedWith(accounts.check('dana@example.test', PASSWORD))).code, 'wrong');
  /* and it is kept: another start has the account as the file has it */
  const again = await Accounts.open(join(root, '..', 'system', 'data'), clock());
  assert.equal(again.byId(dana.id)?.email, 'dana.park@example.test');
  assert.deepEqual(users.problems, []);
});

test('a locked account is refused in words that name the lock-out, its sign-ins end, and it is let in again', async () => {
  const { root, accounts, users } = await made('users-locked');
  const dana = await accounts.create('Dana Lee', 'dana@example.test', PASSWORD);
  await users.created(dana);
  const token = await accounts.signIn(dana, true);
  assert.equal(accounts.who(token)?.id, dana.id);
  const file = join(root, 'users', 'dana-lee', '.adp');
  await edit(file, text => text.replace('state: active', 'state: locked'));
  assert.deepEqual(
    (await users.sync()).map(account => account.id),
    [dana.id],
  );
  assert.equal(accounts.who(token), undefined);
  assert.deepEqual(await refusedWith(accounts.check('dana@example.test', PASSWORD)), {
    code: 'locked',
    message: 'This account is locked out. The administrator of this portal can let it in again.',
  });
  /* a wrong password is answered as for any account: the lock-out is said to who knows the password alone */
  assert.equal((await refusedWith(accounts.check('dana@example.test', 'not it'))).code, 'wrong');
  /* locked a second time, nobody's sign-in ends again */
  assert.deepEqual(await users.sync(), []);
  await edit(file, text => text.replace('state: locked', 'state: active'));
  await users.sync();
  assert.equal((await accounts.check('dana@example.test', PASSWORD)).id, dana.id);
});

test('what does not fit is said: a user no account has, an account whose folder is gone, two users with one email', async () => {
  const { root, accounts, data, users } = await made('users-problems');
  const dana = await accounts.create('Dana Lee', 'dana@example.test', PASSWORD);
  const lee = await accounts.create('Lee Park', 'lee@example.test', PASSWORD);
  const gone = await accounts.create('Gone Away', 'gone@example.test', PASSWORD);
  for (const account of [dana, lee, gone]) {
    await users.created(account);
  }
  await data.addUser({ id: 'nobodysaccount', name: 'New Here', email: 'new@example.test' });
  await rm(join(root, 'users', 'gone-away'), { recursive: true });
  await edit(join(root, 'users', 'lee-park', '.adp'), text => text.replace('lee@example.test', 'Dana@Example.test'));
  await users.sync();
  assert.deepEqual(
    users.problems.map(problem => [problem.file, problem.says, !!problem.warning]),
    [
      ['users/dana-lee/.adp', 'Two users have the email dana@example.test: Dana Lee and Lee Park.', false],
      ['users/lee-park/.adp', 'Two users have the email dana@example.test: Dana Lee and Lee Park.', false],
      ['users/new-here/.adp', 'New Here cannot sign in until a password is set.', true],
      ['users/.adp', 'The folder of the user Gone Away (gone@example.test) is gone.', false],
    ],
  );
  /* neither of the two signs in until one is changed, and the account keeps the email it had */
  assert.equal(lee.email, 'lee@example.test');
  for (const email of ['dana@example.test', 'lee@example.test']) {
    assert.deepEqual(await refusedWith(accounts.check(email, PASSWORD)), {
      code: 'locked',
      message: 'Two users have the email of this account. Neither signs in until the administrator changed one.',
    });
  }
  await edit(join(root, 'users', 'lee-park', '.adp'), text => text.replace('Dana@Example.test', 'lee@example.test'));
  await users.sync();
  assert.equal((await accounts.check('lee@example.test', PASSWORD)).id, lee.id);
  assert.equal((await accounts.check('dana@example.test', PASSWORD)).id, dana.id);
});

test('the settings of a user are read from and written to its .adp, and nowhere else', async () => {
  const { root, folders, accounts, users } = await made('users-settings');
  const dana = await accounts.create('Dana Lee', 'dana@example.test', PASSWORD);
  await users.created(dana);
  assert.deepEqual(await users.settingsOf(dana), {});
  await users.setSettings(dana, { theme: 'dark', fontSize: '', animation: false, update: 'merge' });
  assert.deepEqual(await users.settingsOf(dana), { theme: 'dark', animation: false, update: 'merge' });
  assert.match(
    await readFile(join(root, 'users', 'dana-lee', '.adp'), 'utf8'),
    /\nsettings: \{ theme: dark, animation: false, update: merge \}\n/,
  );
  assert.ok(!existsSync(join(folders.settings, 'accounts', dana.id, 'settings.yaml')));
});

test('at the set-up what the computer had is taken in: every account a folder, its settings, and its projects as repositories outside', async () => {
  const before = (await made('users-taken-in', false)) as Made & { make: () => Promise<DataFolder> };
  const { folders, root, accounts, users } = before;
  const dana = await accounts.create('Dana Lee', 'dana@example.test', PASSWORD);
  const lee = await accounts.create('Lee Park', 'lee@example.test', PASSWORD);
  const kept = join(folders.settings, 'accounts', dana.id, 'settings.yaml');
  await mkdir(join(kept, '..'), { recursive: true });
  await writeFile(kept, stringify({ theme: 'light', fontSize: '', density: 'compact', animation: true }));
  const shop = join(root, '..', 'git', 'web shop');
  await mkdir(join(folders.data, 'accounts', dana.id), { recursive: true });
  await writeFile(
    join(folders.data, 'accounts', dana.id, 'projects.yaml'),
    stringify({
      projects: [
        { id: 'p1', name: 'Web Shop', colour: 'blue', repository: shop, root: '' },
        { id: 'p2', name: 'Charging', colour: 'teal', repository: shop, root: 'examples/charging' },
      ],
      lastOpenedId: 'p1',
    }),
  );
  /* before there is a data folder everybody signs in as before */
  assert.deepEqual(await users.sync(), []);
  assert.equal((await accounts.check('dana@example.test', PASSWORD)).id, dana.id);

  const data = await before.make();
  const read = await data.read();
  assert.deepEqual(read.problems, []);
  assert.deepEqual(
    read.users.map(user => [user.id, user.name, user.folder, user.account.email, user.settings]),
    [
      [dana.id, 'Dana Lee', 'dana-lee', 'dana@example.test', { theme: 'light', density: 'compact', animation: true }],
      [lee.id, 'Lee Park', 'lee-park', 'lee@example.test', {}],
    ],
  );
  /* the settings moved: they are in the user's .adp and no longer in the system's settings folder */
  assert.ok(!existsSync(kept));
  assert.deepEqual(await users.settingsOf(dana), { theme: 'light', density: 'compact', animation: true });
  /* one repository per clone, whatever of it is a project, in the workspace Default, with the path of the clone */
  const workspace = join(root, 'users', 'dana-lee', 'default');
  const listed = readSettings(await readFile(join(workspace, '.adp'), 'utf8'));
  assert.ok('settings' in listed);
  assert.deepEqual(
    listed.settings.children.map(child => child.file),
    ['web-shop.adp'],
  );
  const repository = readRepository(await readFile(join(workspace, 'web-shop.adp'), 'utf8'));
  assert.ok('repository' in repository);
  assert.deepEqual(
    [repository.identity.name, repository.identity.kind, repository.repository],
    ['web shop', 'adp/admin-repository@0.0.1', { outside: shop, added: NOW }],
  );
  assert.equal(repository.identity.id, nth(listed.settings.children, 0).id);
  /* the list of projects is where it was, and it is all one commit of the administrator's with nothing left over */
  assert.ok(existsSync(join(folders.data, 'accounts', dana.id, 'projects.yaml')));
  assert.equal(git(root, 'log', '--format=%an|%s'), 'ada|Set up the data folder');
  assert.equal(git(root, 'status', '--porcelain'), '');
  assert.deepEqual(users.problems, []);
  assert.equal((await accounts.check('lee@example.test', PASSWORD)).id, lee.id);

  /* a set-up on a data folder that holds users already takes them as they are */
  await users.takeIn(data);
  assert.equal((await data.read()).users.length, 2);
  assert.equal(git(root, 'status', '--porcelain'), '');
});
