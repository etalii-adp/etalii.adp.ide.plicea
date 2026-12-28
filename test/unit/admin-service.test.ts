/* The storage of the administration portal, and the gate of the user portal (spec 101, FR-005 to FR-012): what is
   answered before the administrator signed in, the set-up with the start code, signing in and out, a new password,
   and a user portal that answers nothing until the set-up is done. */
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Refused } from '../../src/core/storage/backend';
import { Wire } from '../../src/core/service/backends/common/wire/client';
import { noFaults, pair } from '../../src/core/service/backends/loopback/pair';
import { Admin, AdminState } from '../../src/core/storage/gen/adp/storage/v1/admin_pb';
import { Catalogue } from '../../src/core/storage/gen/adp/storage/v1/catalogue_pb';
import { Identity } from '../../src/core/storage/gen/adp/storage/v1/identity_pb';
import { Layer, Layers } from '../../src/core/storage/gen/adp/storage/v1/layers_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { newShortGuid } from '../../src/core/storage/ids';
import { attachAdmin } from '../../src/core/service/workspace/admin/attach-admin';
import { makeAdmin } from '../../src/core/service/workspace/admin/make-admin';
import type { AdminPortal } from '../../src/core/service/workspace/admin/service';
import { SetUp } from '../../src/core/service/workspace/admin/setup';
import { makeWorkspace } from '../../src/core/service/workspace/service';
import { account, clock, CODE, page, PASSWORD, PATIENT } from './program';
import { standIn } from '../support/stand-in';

const made = async (): Promise<{
  portal: AdminPortal;
  setUp: SetUp;
  home: string;
  waited: number[];
  ready: number[];
}> => {
  const home = await mkdtemp(join(tmpdir(), 'adp-admin-'));
  const folders = { data: join(home, 'data'), settings: join(home, 'settings') };
  const ticking = clock();
  const setUp = await SetUp.open(folders, ticking, newShortGuid);
  const ready: number[] = [];
  const portal = makeAdmin({
    setUp,
    folders,
    name: 'the computer',
    startCode: CODE,
    clock: ticking,
    userPortal: () => 'http://127.0.0.1:4850/',
    onReady: () => ready.push(1),
  });
  return { portal, setUp, home, waited: ticking.waited, ready };
};
/* a window of a browser on the administration portal */
const window = (portal: AdminPortal, token = ''): { wire: Wire; token: string } => {
  const held = { wire: standIn<Wire>(), token };
  held.wire = new Wire(
    'test',
    () => {
      const [near, far] = pair(noFaults(), () => false);
      attachAdmin(portal, far);
      return near;
    },
    { ...PATIENT, session: () => held.token },
  );
  return held;
};
const refused = async (run: Promise<unknown>, code: string): Promise<Refused> => {
  let caught: unknown;
  await run.catch((error: unknown) => (caught = error));
  assert.ok(caught instanceof Refused, `refused with ${code}: ${String(caught)}`);
  assert.equal(caught.code, code);
  return caught;
};

test('before the set-up the administration portal answers the set-up alone, and it needs the start code', async () => {
  const { portal, home, waited, ready } = await made();
  const { wire } = window(portal);
  const before = await wire.call(Admin.method.read, {});
  assert.equal(before.state, AdminState.SET_UP);
  assert.equal(before.offeredFolder, join(home, 'data', 'data'));
  /* nothing of where the data is, is told to somebody who is not the administrator */
  assert.equal(before.dataFolder, '');
  assert.equal(before.userPortal, '');
  assert.equal((await wire.call(Identity.method.read, {})).accounts, false);
  /* nothing else is answered, and no account is made the way a user's is */
  await refused(wire.call(Admin.method.chooseFolder, { startCode: CODE.text, folder: home }), 'signed-out');
  await refused(wire.call(Identity.method.signOut, {}), 'signed-out');
  await refused(
    wire.call(Identity.method.createAccount, { name: 'A', email: 'a', password: 'p', startCode: CODE.text }),
    'signed-out',
  );

  const given = { name: 'admin', password: PASSWORD, folder: join(home, 'chosen'), keep: false };
  await refused(wire.call(Admin.method.setUp, { ...given, startCode: '' }), 'start-code');
  await refused(wire.call(Admin.method.setUp, { ...given, startCode: 'WRNG-CODE' }), 'start-code');
  /* a wrong code makes the next one wait, as a wrong password does */
  assert.deepEqual(waited, [500]);
  assert.equal((await wire.call(Admin.method.read, {})).state, AdminState.SET_UP);
  /* a folder that cannot be used is refused in words, and nothing is set up */
  const why = await refused(
    wire.call(Admin.method.setUp, { ...given, startCode: CODE.text, folder: 'relative' }),
    'folder',
  );
  assert.match(why.message, /not a whole path/);
  assert.deepEqual(ready, []);

  const signed = await wire.call(Admin.method.setUp, { ...given, startCode: CODE.text });
  assert.equal(signed.user?.name, 'admin');
  assert.ok(signed.session);
  assert.deepEqual(ready, [1]);
  /* the connection the set-up was made over is the administrator's from then on */
  const after = await wire.call(Admin.method.read, {});
  assert.equal(after.state, AdminState.READY);
  assert.equal(after.dataFolder, join(home, 'chosen'));
  assert.equal(after.userPortal, 'http://127.0.0.1:4850/');
  assert.equal(after.offeredFolder, '');
  await refused(wire.call(Admin.method.setUp, { ...given, startCode: CODE.text }), 'done');
});

test('the administrator signs in with the name and the password, signs out, and sets a new password with the code', async () => {
  const { portal, home, waited } = await made();
  const first = window(portal);
  const signed = await first.wire.call(Admin.method.setUp, {
    name: 'admin',
    password: PASSWORD,
    startCode: CODE.text,
    folder: join(home, 'chosen'),
  });

  /* a window that holds the sign-in is the administrator's; one that holds none is told nothing */
  assert.equal(
    (await window(portal, signed.session).wire.call(Admin.method.read, {})).dataFolder,
    join(home, 'chosen'),
  );
  const other = window(portal);
  assert.equal((await other.wire.call(Admin.method.read, {})).dataFolder, '');
  assert.equal((await other.wire.call(Identity.method.read, {})).signedIn, false);

  /* one message for a wrong name and a wrong password, and a wait before the next try (FR-008) */
  const wrongPassword = await refused(
    other.wire.call(Identity.method.signIn, { email: 'admin', password: 'no' }),
    'wrong',
  );
  const wrongName = await refused(
    other.wire.call(Identity.method.signIn, { email: 'nobody', password: 'no' }),
    'wrong',
  );
  assert.equal(wrongPassword.message, wrongName.message);
  waited.length = 0;
  await refused(other.wire.call(Identity.method.signIn, { email: 'admin', password: 'no' }), 'wrong');
  assert.deepEqual(waited, [500]);
  const again = await other.wire.call(Identity.method.signIn, { email: 'admin', password: PASSWORD });
  assert.equal(again.user?.name, 'admin');
  assert.equal((await other.wire.call(Admin.method.read, {})).userPortal, 'http://127.0.0.1:4850/');

  await other.wire.call(Identity.method.signOut, {});
  assert.equal((await other.wire.call(Admin.method.read, {})).dataFolder, '');

  /* a new password takes the start code, and ends the sign-ins there were (FR-009) */
  await refused(
    other.wire.call(Identity.method.resetPassword, { email: 'admin', startCode: 'WRNG-CODE', password: 'new' }),
    'start-code',
  );
  await other.wire.call(Identity.method.resetPassword, { email: 'admin', startCode: CODE.text, password: 'a new one' });
  await refused(other.wire.call(Identity.method.signIn, { email: 'admin', password: PASSWORD }), 'wrong');
  assert.ok((await other.wire.call(Identity.method.signIn, { email: 'admin', password: 'a new one' })).session);
  assert.equal((await window(portal, signed.session).wire.call(Identity.method.read, {})).signedIn, false);
});

test('until the set-up is done the user portal refuses every call, and then answers without a restart', async () => {
  const { portal, setUp, home } = await made();
  const workspace = await makeWorkspace({
    folders: { data: join(home, 'data'), settings: join(home, 'settings') },
    name: 'the computer',
    startCode: CODE,
    clock: clock(),
    open: () => setUp.ready,
  });
  const visitor = page(workspace);
  for (const call of [
    visitor.wire.call(Identity.method.read, {}),
    visitor.wire.call(Catalogue.method.read, {}),
    visitor.wire.call(Projects.method.read, {}),
    visitor.wire.call(Identity.method.createAccount, {
      name: 'Dana',
      email: 'dana@example.test',
      password: PASSWORD,
      startCode: CODE.text,
    }),
  ]) {
    assert.match((await refused(call, 'not-set-up')).message, /not set up yet/);
  }

  const signed = await window(portal).wire.call(Admin.method.setUp, {
    name: 'admin',
    password: PASSWORD,
    startCode: CODE.text,
    folder: join(home, 'chosen'),
  });
  /* the same connection is answered now */
  assert.equal((await visitor.wire.call(Identity.method.read, {})).signedIn, false);
  const dana = await account(workspace, 'Dana', 'dana@example.test');
  assert.ok(dana.token);

  /* a sign-in of one portal is nothing to the other (user story 5, scenario 4) */
  assert.equal((await window(portal, dana.token).wire.call(Admin.method.read, {})).dataFolder, '');
  assert.equal((await page(workspace, signed.session).wire.call(Identity.method.read, {})).signedIn, false);
  await refused(page(workspace, signed.session).wire.call(Projects.method.read, {}), 'signed-out');
  /* and the administrator is no account of the user portal */
  await refused(visitor.wire.call(Identity.method.signIn, { email: 'admin', password: PASSWORD }), 'wrong');
});

test('the administrator sets the host instance alone, in the file of the settings folder the user portal reads', async () => {
  const { portal, home } = await made();
  const signed = await window(portal).wire.call(Admin.method.setUp, {
    name: 'admin',
    password: PASSWORD,
    startCode: CODE.text,
    folder: join(home, 'chosen'),
  });
  const { wire } = window(portal, signed.session);
  const projectId = 'data';
  const before = await wire.call(Layers.method.read, { projectId });
  assert.equal(before.hostLocked, '');
  assert.notEqual(before.workspaceLocked, '');
  assert.notEqual(before.projectLocked, '');

  await wire.call(Layers.method.set, { projectId, layer: Layer.HOST, key: 'appearance.theme', value: '"dark"' });
  assert.deepEqual((await wire.call(Layers.method.read, { projectId })).host, { 'appearance.theme': '"dark"' });
  assert.match(await readFile(join(home, 'settings', 'host-settings.yaml'), 'utf8'), /^appearance\.theme: dark$/m);

  /* the workspace and the project are the people's of the user portal; nobody signed in sets nothing */
  await refused(
    wire.call(Layers.method.set, { projectId, layer: Layer.PROJECT, key: 'appearance.theme', value: '"light"' }),
    'read-only',
  );
  await refused(
    window(portal).wire.call(Layers.method.set, {
      projectId,
      layer: Layer.HOST,
      key: 'appearance.theme',
      value: '"light"',
    }),
    'signed-out',
  );

  /* an empty value takes it away */
  await wire.call(Layers.method.set, { projectId, layer: Layer.HOST, key: 'appearance.theme', value: '' });
  assert.deepEqual((await wire.call(Layers.method.read, { projectId })).host, {});

  /* the host instance's key of the agent (spec 114) is kept beside its settings, and only its name is told */
  await wire.call(Layers.method.setSecret, { projectId, layer: Layer.HOST, key: 'agent.model.key', value: 'sk-host' });
  const secrets = await wire.call(Layers.method.read, { projectId });
  assert.deepEqual(secrets.hostSecrets, ['agent.model.key']);
  assert.ok(!JSON.stringify(secrets).includes('sk-host'));
  assert.match(await readFile(join(home, 'settings', 'host-secrets.yaml'), 'utf8'), /sk-host/);
  await refused(
    wire.call(Layers.method.setSecret, { projectId, layer: Layer.USER, key: 'agent.model.key', value: 'x' }),
    'read-only',
  );
});
