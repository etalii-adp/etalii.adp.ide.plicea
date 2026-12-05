/* What the administrator does with a user (spec 101, FR-021 to FR-028, FR-047; T036): a new user, another name, email
   or state, a password, the end of its sign-ins and its deletion. What changes a file and can be taken back is a
   command of the data folder's history; a lock-out holds at once, committed or not; and nothing that authenticates is
   in the data folder or in an answer. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, readFile, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fromBinary } from '@bufbuild/protobuf';
import { Refused } from '../../src/storage/backend';
import { Wire } from '../../src/storage/backends/common/wire/client';
import { noFaults, pair } from '../../src/storage/backends/loopback/pair';
import { Admin, UsersChangedSchema, UserState } from '../../src/storage/gen/adp/storage/v1/admin_pb';
import type { Event } from '../../src/storage/gen/adp/storage/v1/envelope_pb';
import { History } from '../../src/storage/gen/adp/storage/v1/history_pb';
import { Identity, IdentityChangesSchema } from '../../src/storage/gen/adp/storage/v1/identity_pb';
import { Projects } from '../../src/storage/gen/adp/storage/v1/projects_pb';
import { readSettings } from '../../src/storage/disk/settings';
import { newShortGuid } from '../../src/storage/ids';
import { attachAdmin, makeAdmin } from '../../workspace/admin/service';
import { SetUp } from '../../workspace/admin/setup';
import { makeWorkspace } from '../../workspace/service';
import type { Workspace } from '../../workspace/stores/shared';
import { clock, CODE, page, PASSWORD, SILENT, told, type Page } from './program';
import { ADMIN } from './set-up';

const refused = async (run: Promise<unknown>, code: string): Promise<Refused> => {
  let caught: unknown;
  await run.catch((error: unknown) => (caught = error));
  assert.ok(caught instanceof Refused, `refused with ${code}: ${String(caught)}`);
  assert.equal(caught.code, code);
  return caught;
};
const OTHER = 'another pass phrase of the test';
const NOW = '2026-12-05T10:00:00.000Z';

/* a program that is set up, with the administrator signed in at the administration portal and the data folder open */
async function portal() {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'adp-admin-users-')));
  const folders = { data: join(home, 'system', 'data'), settings: join(home, 'system', 'settings') };
  const ticking = clock();
  const setUp = await SetUp.open(folders, ticking, newShortGuid);
  let workspace: Workspace | undefined;
  const admin = makeAdmin({
    setUp,
    folders,
    name: 'the computer',
    startCode: CODE,
    clock: ticking,
    userPortal: () => 'http://127.0.0.1:4850/',
    watching: { watcher: SILENT },
    users: () => workspace,
  });
  const events: Event[] = [];
  const held = { token: '' };
  const wire = new Wire(
    'test',
    () => {
      const [near, far] = pair(noFaults(), () => false);
      attachAdmin(admin, far);
      return near;
    },
    { limitMs: 5000, retryMs: [5, 5, 5], pingMs: 0, session: () => held.token },
  );
  wire.watch(event => events.push(event));
  const root = join(home, 'data');
  held.token = (await wire.call(Admin.method.setUp, { ...ADMIN, startCode: CODE.text, folder: root })).session;
  workspace = await makeWorkspace({
    folders,
    name: 'the computer',
    startCode: CODE,
    clock: ticking,
    data: () => setUp.data,
    watching: { watcher: SILENT },
    now: () => NOW,
  });
  const projectId = (await wire.call(Projects.method.read, {})).projects[0].id;
  await wire.call(Projects.method.open, { projectId });
  /* a window of the user portal that signs in, or is refused */
  const signIn = async (email: string, password = PASSWORD): Promise<Page> => {
    const made = page(workspace);
    made.token = (await made.wire.call(Identity.method.signIn, { email, password, keep: false })).session;
    return made;
  };
  const signedIn = async (window: Page): Promise<boolean> =>
    (await window.wire.call(Identity.method.read, {})).signedIn;
  const signedOut = (window: Page): boolean =>
    told(window.events, 'Identity').some(event => fromBinary(IdentityChangesSchema, event.changes).signedOut);
  const add = async (name: string, email: string): Promise<string> =>
    (await wire.call(Admin.method.addUser, { name, email, password: PASSWORD })).userId;
  const facts = async (userId: string) =>
    (await wire.call(Admin.method.readUsers, {})).users.find(user => user.userId === userId);
  const changed = () => told(events, 'Admin').map(event => fromBinary(UsersChangedSchema, event.changes));
  const file = (...path: string[]): Promise<string> => readFile(join(root, ...path), 'utf8');
  const undo = () => wire.call(History.method.undo, { projectId, entryId: '' });
  const status = (): string => execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' });
  return { home, folders, root, wire, projectId, signIn, signedIn, signedOut, add, facts, changed, file, undo, status };
}
/* every file under a folder, as one text */
async function everything(folder: string): Promise<string> {
  let text = '';
  for (const entry of await readdir(folder, { withFileTypes: true, recursive: true }))
    if (entry.isFile() && !entry.parentPath.includes(`${join(folder, '.git')}`))
      text += await readFile(join(entry.parentPath, entry.name), 'latin1');
  return text;
}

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
  });
  assert.ok(changed().some(told => told.users.some(user => user.userId === id)));
  /* the user signs in, and that is when it was last seen */
  await signIn('dana@example.test');
  assert.deepEqual([(await facts(id))?.lastSignIn, (await facts(id))?.openSignIns], [NOW, 1]);
  /* what authenticates is in neither folder git could carry, nor in an answer */
  const kept = await readFile(join(folders.data, 'accounts.yaml'), 'utf8');
  const hash = /hash: (\S+)/.exec(kept)![1];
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
