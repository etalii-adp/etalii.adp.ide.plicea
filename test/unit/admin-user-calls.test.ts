/* What the administrator does with a user (spec 101, FR-021 to FR-028, FR-047; T036): a new user, another name, email
   or state, a password, the end of its sign-ins and its deletion. What changes a file and can be taken back is a
   command of the data folder's history; a lock-out holds at once, committed or not; and nothing that authenticates is
   in the data folder or in an answer. */
import { nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { Admin, UserState } from '../../src/core/storage/gen/adp/storage/v1/admin_pb';
import { Identity } from '../../src/core/storage/gen/adp/storage/v1/identity_pb';
import { readSettings } from '../../src/core/disk/write-settings';
import { NOW, portal, refused } from './admin-portal';
import { PASSWORD } from './program';
import { ADMIN } from './set-up';

const OTHER = 'another pass phrase of the test';
/* every file under a folder, as one text */
async function everything(folder: string): Promise<string> {
  let text = '';
  for (const entry of await readdir(folder, { withFileTypes: true, recursive: true })) {
    if (entry.isFile() && !entry.parentPath.includes(`${join(folder, '.git')}`)) {
      text += await readFile(join(entry.parentPath, entry.name), 'latin1');
    }
  }
  return text;
}

/* waits until something holds, for as long as a telling may take */
const until = async (holds: () => boolean, what: string): Promise<void> => {
  for (let tries = 0; !holds(); tries++) {
    assert.ok(tries < 200, what);
    await new Promise(next => setTimeout(next, 10));
  }
};

test('a new user has its folder and its first workspace, signs in at the user portal, and is taken back with Undo', async () => {
  const { root, folders, wire, signIn, add, facts, changed, file, undo, status } = await portal();
  const id = await add('Dana Lee', 'dana@example.test');
  const read = readSettings(await file('users', 'dana-lee', '.adp'));
  assert.ok('settings' in read);
  assert.deepEqual(
    [read.settings.id, read.settings.name, read.settings.account?.email, read.settings.account?.state],
    [id, 'Dana Lee', 'dana@example.test', 'active'],
  );
  assert.match(await file('users', 'dana-lee', 'default', '.adp'), /^name: "Default"$/m);
  assert.match(await file('users', '.adp'), new RegExp(`${id}.*dana-lee`));
  /* it shows as a change of git, and nothing of it is committed by itself */
  assert.match(status(), /users\/dana-lee\//);
  assert.deepEqual(await facts(id), {
    ...(await facts(id)),
    userId: id,
    lastSignIn: '',
    openSignIns: 0,
    workspaces: 1,
    repositories: 0,
    canSignIn: true,
    /* what its file says of it, so that a table of the users reads no file of theirs */
    name: 'Dana Lee',
    email: 'dana@example.test',
    state: 'active',
    settings: {},
  });
  assert.match((await facts(id))?.created ?? '', /^\d{4}-\d\d-\d\dT[\d:.]+Z$/, 'when it was made, as a time in UTC');
  assert.ok(changed().some(told => told.users.some(user => user.userId === id)));
  /* the user signs in, and that is when it was last seen */
  const there = await signIn('dana@example.test');
  assert.deepEqual([(await facts(id))?.lastSignIn, (await facts(id))?.openSignIns], [NOW, 1]);
  /* the administrator's windows are told of a sign-in and of a sign-out, which change no file */
  const open = (): number | undefined =>
    changed()
      .at(-1)
      ?.users.find(user => user.userId === id)?.openSignIns;
  await until(() => open() === 1, 'the sign-in is told');
  await there.wire.call(Identity.method.signOut, {});
  await until(() => open() === 0, 'the sign-out is told');
  await signIn('dana@example.test');
  /* what authenticates is in neither folder git could carry, nor in an answer */
  const kept = await readFile(join(folders.data, 'accounts.yaml'), 'utf8');
  const hash = nth(present(/hash: (\S+)/.exec(kept), 'the value'), 1);
  const carried = await everything(root);
  assert.ok(!carried.includes(hash) && !carried.includes(PASSWORD));
  assert.ok(!JSON.stringify(await wire.call(Admin.method.readUsers, {})).includes(hash));

  /* refused in words, and nothing is written */
  await refused(
    wire.call(Admin.method.addUser, { name: '', email: 'eli@example.test', password: PASSWORD }),
    'incomplete',
  );
  await refused(
    wire.call(Admin.method.addUser, { name: 'Eli', email: 'eli@example.test', password: '' }),
    'incomplete',
  );
  await refused(
    wire.call(Admin.method.addUser, { name: 'Dan', email: 'DANA@example.test', password: PASSWORD }),
    'taken',
  );
  assert.deepEqual(await readdir(join(root, 'users')), ['.adp', 'dana-lee']);

  /* Undo takes the user back: its folder is gone, and nobody signs in as it */
  await undo();
  assert.ok(!existsSync(join(root, 'users', 'dana-lee')));
  assert.doesNotMatch(await file('users', '.adp'), /dana-lee/);
  await refused(signIn('dana@example.test'), 'locked');
  assert.ok(changed().some(told => told.gone.includes(id)));
});

test('a name and an email are the account at once, and a lock-out ends the sign-ins before anything is committed', async () => {
  const { wire, signIn, signedIn, signedOut, add, file, undo, status } = await portal();
  const id = await add('Dana Lee', 'dana@example.test');
  const eli = await add('Eli Roth', 'eli@example.test');
  await wire.call(Admin.method.setAccount, { userId: id, name: 'Dana Li', email: 'dana.li@example.test' });
  assert.match(await file('users', 'dana-lee', '.adp'), /^name: "Dana Li"$/m);
  assert.match(await file('users', 'dana-lee', '.adp'), /email: "dana\.li@example\.test", state: active/);
  const there = await signIn('dana.li@example.test');
  const other = await signIn('eli@example.test');
  assert.equal((await there.wire.call(Identity.method.read, {})).user?.name, 'Dana Li');

  await wire.call(Admin.method.setAccount, { userId: id, state: UserState.LOCKED });
  assert.match(await file('users', 'dana-lee', '.adp'), /state: locked/);
  assert.ok(signedOut(there), 'the window of the user is told that it is signed out');
  assert.equal(await signedIn(there), false);
  assert.ok(!signedOut(other) && (await signedIn(other)));
  const said = await refused(signIn('dana.li@example.test'), 'locked');
  assert.match(said.message, /locked out/);
  /* nothing was committed for it */
  assert.match(status(), /users\//);

  await wire.call(Admin.method.setAccount, { userId: id, state: UserState.ACTIVE });
  assert.ok(await signedIn(await signIn('dana.li@example.test')));
  /* Undo of the unlocking locks out again, at once */
  const again = await signIn('dana.li@example.test');
  await undo();
  assert.ok(signedOut(again));
  await refused(signIn('dana.li@example.test'), 'locked');

  await refused(wire.call(Admin.method.setAccount, { userId: 'nobody', name: 'No' }), 'unknown');
  await refused(wire.call(Admin.method.setAccount, { userId: eli, email: 'Dana.Li@example.test' }), 'taken');
  await refused(wire.call(Admin.method.setAccount, { userId: eli, name: ' ' }), 'incomplete');
});

test('a password is set, sign-ins are ended, and the administrator is no user', async () => {
  const { wire, folders, signIn, signedIn, signedOut, add, facts } = await portal();
  const id = await add('Dana Lee', 'dana@example.test');
  const one = await signIn('dana@example.test');
  const two = await signIn('dana@example.test');
  assert.equal((await facts(id))?.openSignIns, 2);
  assert.equal((await wire.call(Admin.method.endSignIns, { userId: id })).ended, 2);
  assert.ok(signedOut(one) && signedOut(two));
  assert.equal(await signedIn(one), false);
  assert.equal((await facts(id))?.openSignIns, 0);
  await refused(wire.call(Admin.method.endSignIns, { userId: 'nobody' }), 'unknown');

  const before = await readFile(join(folders.data, 'accounts.yaml'), 'utf8');
  await wire.call(Admin.method.setUserPassword, { userId: id, password: OTHER });
  assert.notEqual(await readFile(join(folders.data, 'accounts.yaml'), 'utf8'), before);
  await refused(signIn('dana@example.test', PASSWORD), 'wrong');
  assert.ok(await signedIn(await signIn('dana@example.test', OTHER)));
  await refused(wire.call(Admin.method.setUserPassword, { userId: id, password: '' }), 'incomplete');
  await refused(wire.call(Admin.method.setUserPassword, { userId: 'nobody', password: OTHER }), 'unknown');

  /* the administrator is in no list of users, and does not sign in at the user portal */
  const users = (await wire.call(Admin.method.readUsers, {})).users;
  assert.deepEqual(
    users.map(user => user.userId),
    [id],
  );
  await refused(signIn(ADMIN.name, ADMIN.password), 'wrong');
});

test('a user is deleted with its data kept, which Undo takes back, or with its data, which nothing takes back', async () => {
  const { root, folders, wire, signIn, signedIn, signedOut, add, changed, file, undo } = await portal();
  const id = await add('Dana Lee', 'dana@example.test');
  const eli = await add('Eli Roth', 'eli@example.test');
  const there = await signIn('dana@example.test');

  await wire.call(Admin.method.deleteUser, { userId: id, withData: false });
  assert.ok(!existsSync(join(root, 'users', 'dana-lee')));
  assert.match(await file('former', '.adp'), /^name: "Without a user"$/m);
  assert.match(await file('former', '.adp'), new RegExp(`${id}.*dana-lee`));
  assert.match(await file('former', 'dana-lee', 'default', '.adp'), /^name: "Default"$/m);
  assert.match(await file('.adp'), /former/);
  assert.doesNotMatch(await file('users', '.adp'), /dana-lee/);
  assert.ok(signedOut(there));
  await refused(signIn('dana@example.test'), 'locked');
  assert.ok(changed().some(told => told.gone.includes(id)));
  assert.deepEqual(
    (await wire.call(Admin.method.readUsers, {})).users.map(user => user.userId),
    [eli],
  );

  /* Undo brings the user back as it was, password and all */
  await undo();
  assert.match(await file('users', 'dana-lee', '.adp'), /^name: "Dana Lee"$/m);
  assert.ok(await signedIn(await signIn('dana@example.test')));

  /* with its data: the folder and the account are gone, and Undo has nothing of it */
  const second = await signIn('dana@example.test');
  await wire.call(Admin.method.deleteUser, { userId: id, withData: true });
  assert.ok(!existsSync(join(root, 'users', 'dana-lee')) && !existsSync(join(root, 'former', 'dana-lee')));
  assert.doesNotMatch(await file('users', '.adp'), /dana-lee/);
  assert.ok(signedOut(second));
  assert.doesNotMatch(await readFile(join(folders.data, 'accounts.yaml'), 'utf8'), /dana@example\.test/);
  await refused(signIn('dana@example.test'), 'wrong');
  await refused(wire.call(Admin.method.deleteUser, { userId: id, withData: true }), 'unknown');
  assert.match(await file('users', 'eli-roth', '.adp'), /^name: "Eli Roth"$/m);
});
