/* The program's storage behind a connection: nothing is answered before a sign-in but the calls of signing in, a
   sign-in ends on every connection at once, and a person's settings and list of projects are their own (FR-042 to
   FR-044, FR-050 to FR-056). */
import { nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fromBinary } from '@bufbuild/protobuf';
import { Storage } from '../../src/core/storage';
import { Catalogue } from '../../src/core/storage/gen/adp/storage/v1/catalogue_pb';
import { Content } from '../../src/core/storage/gen/adp/storage/v1/content_pb';
import type { Event } from '../../src/core/storage/gen/adp/storage/v1/envelope_pb';
import { Identity, IdentityChangesSchema, Way } from '../../src/core/storage/gen/adp/storage/v1/identity_pb';
import { Projects, ProjectsSnapshotSchema } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { Solution } from '../../src/core/storage/gen/adp/storage/v1/solution_pb';
import { personal } from '../../src/core/storage/local';
import { account, CODE, page, PASSWORD, program, told } from './program';

const OTHER = 'another pass phrase';
import { refused, soon } from './support';

const signedOutOn = (events: Event[]): boolean =>
  told(events, 'Identity').some(event => fromBinary(IdentityChangesSchema, event.changes).signedOut);

/* a folder with a clone in it: a project at its root, and another in a folder of it */
async function clone(home: string): Promise<string> {
  const folder = join(await realpath(home), 'clone');
  const solution = (name: string): string =>
    `id: ${name.toLowerCase()}\nname: "${name}"\nkind: adp/structure-solution@0.0.1\n`;
  await mkdir(join(folder, '.git'), { recursive: true });
  await writeFile(join(folder, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  await writeFile(join(folder, '.adp'), solution('Shop'));
  await mkdir(join(folder, 'examples', 'charging'), { recursive: true });
  await writeFile(join(folder, 'examples', 'charging', '.adp'), solution('Charging'));
  await mkdir(join(folder, 'area'));
  await writeFile(join(folder, 'area', '.adp'), 'id: a\nname: "Area"\nkind: adp/structure-area@0.0.1\n');
  await mkdir(join(folder, 'empty'));
  return folder;
}

test('before somebody signed in a connection is answered who is signed in and the calls of signing in, and nothing else', async () => {
  const { workspace } = await program();
  const { wire } = page(workspace);
  const read = await wire.call(Identity.method.read, {});
  assert.equal(read.signedIn, false);
  assert.equal(read.user, undefined);
  assert.equal(read.settings, undefined);
  assert.equal(read.workspace, 'the computer');
  assert.equal(read.fixedWorkspace, true);
  assert.equal(read.accounts, false);
  /* the one way this computer can carry out (FR-056) */
  assert.deepEqual(read.ways, [Way.PASSWORD]);
  assert.deepEqual(read.providers, []);
  for (const call of [
    wire.call(Projects.method.read, {}),
    wire.call(Projects.method.add, { folder: '/' }),
    wire.call(Projects.method.open, { projectId: 'any' }),
    wire.call(Catalogue.method.read, {}),
    wire.call(Identity.method.setSettings, { settings: { theme: 'dark' } }),
    wire.call(Identity.method.signOut, {}),
  ]) {
    assert.equal((await refused(call)).code, 'signed-out');
  }
  /* a way that is not offered is refused as that, by whoever asks for it */
  assert.equal((await refused(wire.call(Identity.method.singleSignOn, { workspace: 'acme' }))).code, 'not-offered');
  assert.equal(
    (await refused(wire.call(Identity.method.providerSignIn, { workspace: 'acme', provider: 'GitHub' }))).code,
    'not-offered',
  );
  assert.equal(
    (await refused(wire.call(Identity.method.signIn, { email: 'nobody@example.test', password: PASSWORD }))).code,
    'wrong',
  );
  wire.close();
});

test('an account is made with the start code only, and whoever made it is signed in over that connection', async () => {
  const { workspace, waited } = await program();
  const first = page(workspace);
  const dana = { name: 'Dana Lee', email: 'dana@example.test', password: PASSWORD };
  const no = await refused(first.wire.call(Identity.method.createAccount, { ...dana, startCode: 'AAAA-AAAA' }));
  assert.equal(no.code, 'start-code');
  assert.equal(workspace.accounts.any, false);
  assert.equal((await refused(first.wire.call(Projects.method.read, {}))).code, 'signed-out');
  /* the code as a person types it; the try after a wrong one waited first */
  const signed = await first.wire.call(Identity.method.createAccount, {
    ...dana,
    startCode: CODE.text.replace('-', ' ').toLowerCase(),
  });
  assert.deepEqual(waited, [500]);
  assert.deepEqual(
    [signed.user?.name, signed.user?.email, signed.user?.initials],
    ['Dana Lee', 'dana@example.test', 'DL'],
  );
  assert.ok(signed.session.length >= 40);
  const read = await first.wire.call(Identity.method.read, {});
  assert.deepEqual([read.signedIn, read.accounts, read.user?.id], [true, true, signed.user?.id]);
  assert.deepEqual((await first.wire.call(Projects.method.read, {})).projects, []);
  assert.ok((await first.wire.call(Catalogue.method.read, {})).kinds.length > 0);
  /* a second account is made the same way, and one email has one account */
  const second = page(workspace);
  assert.equal(
    (await refused(second.wire.call(Identity.method.createAccount, { ...dana, startCode: CODE.text }))).code,
    'taken',
  );
  first.wire.close();
  second.wire.close();
});

test('the token a page holds signs its connection in with the hello, and a token that is not good signs nobody in', async () => {
  const { workspace } = await program();
  const first = await account(workspace, 'Dana Lee', 'dana@example.test');
  const again = page(workspace, first.token);
  const read = await again.wire.call(Identity.method.read, {});
  assert.deepEqual([read.signedIn, read.user?.name], [true, 'Dana Lee']);
  assert.deepEqual((await again.wire.call(Projects.method.read, {})).projects, []);
  const stranger = page(workspace, first.token.slice(0, -1) + (first.token.endsWith('A') ? 'B' : 'A'));
  assert.equal((await stranger.wire.call(Identity.method.read, {})).signedIn, false);
  assert.equal((await refused(stranger.wire.call(Projects.method.read, {}))).code, 'signed-out');
  /* a sign-in is answered afresh each time: the same call sent again with the right password is not the first answer */
  const typed = { email: 'dana@example.test', password: 'not it' };
  assert.equal((await refused(stranger.wire.call(Identity.method.signIn, typed, { id: 'one' }))).code, 'wrong');
  const signed = await stranger.wire.call(Identity.method.signIn, { ...typed, password: PASSWORD }, { id: 'one' });
  assert.equal(signed.user?.name, 'Dana Lee');
  assert.notEqual(signed.session, first.token);
  assert.deepEqual((await stranger.wire.call(Projects.method.read, {})).projects, []);
  for (const { wire } of [first, again, stranger]) {
    wire.close();
  }
});

test('signing out ends the sign-ins of the account on every connection at once, and of nobody else', async () => {
  const { workspace } = await program();
  const here = await account(workspace, 'Dana Lee', 'dana@example.test', true);
  const there = page(workspace, here.token);
  const lee = await account(workspace, 'Lee Park', 'lee@example.test');
  await there.wire.call(Projects.method.read, {});
  await here.wire.call(Identity.method.signOut, {});
  await soon();
  /* the other window is told; the one that asked knows, and another person hears nothing */
  assert.equal(signedOutOn(there.events), true);
  assert.equal(signedOutOn(here.events), false);
  assert.deepEqual(told(lee.events, 'Identity'), []);
  assert.equal((await refused(there.wire.call(Projects.method.read, {}))).code, 'signed-out');
  assert.equal((await refused(here.wire.call(Projects.method.read, {}))).code, 'signed-out');
  assert.deepEqual((await lee.wire.call(Projects.method.read, {})).projects, []);
  /* the token is good for nothing any more, kept or not */
  const later = page(workspace, here.token);
  assert.equal((await later.wire.call(Identity.method.read, {})).signedIn, false);
  for (const { wire } of [here, there, lee, later]) {
    wire.close();
  }
});

test('a new password needs the start code, ends every sign-in of the account, and leaves its projects and settings', async () => {
  const { workspace, home } = await program();
  const here = await account(workspace, 'Dana Lee', 'dana@example.test', true);
  const there = page(workspace, here.token);
  const lee = await account(workspace, 'Lee Park', 'lee@example.test');
  const folder = await clone(home);
  await here.wire.call(Projects.method.add, { folder });
  await here.wire.call(Identity.method.setSettings, { settings: { theme: 'dark' } });
  await there.wire.call(Projects.method.read, {});
  there.events.length = 0;

  const forgot = page(workspace);
  const asked = { email: 'dana@example.test', password: OTHER };
  assert.equal(
    (await refused(forgot.wire.call(Identity.method.resetPassword, { ...asked, startCode: 'ZZZZ-ZZZZ' }))).code,
    'start-code',
  );
  assert.deepEqual((await there.wire.call(Projects.method.read, {})).projects.length, 1);
  assert.equal(
    (
      await refused(
        forgot.wire.call(Identity.method.resetPassword, {
          email: 'nobody@example.test',
          password: OTHER,
          startCode: CODE.text,
        }),
      )
    ).code,
    'wrong',
  );
  await forgot.wire.call(Identity.method.resetPassword, { ...asked, startCode: CODE.text });
  await soon();
  assert.equal(signedOutOn(here.events), true);
  assert.equal(signedOutOn(there.events), true);
  assert.deepEqual(told(lee.events, 'Identity'), []);
  assert.equal((await refused(there.wire.call(Projects.method.read, {}))).code, 'signed-out');
  assert.equal((await page(workspace, here.token).wire.call(Identity.method.read, {})).signedIn, false);
  /* setting a password signs nobody in */
  assert.equal((await refused(forgot.wire.call(Projects.method.read, {}))).code, 'signed-out');
  assert.equal(
    (await refused(forgot.wire.call(Identity.method.signIn, { email: asked.email, password: PASSWORD }))).code,
    'wrong',
  );
  const signed = await forgot.wire.call(Identity.method.signIn, asked);
  assert.equal(signed.settings?.theme, 'dark');
  assert.deepEqual(
    (await forgot.wire.call(Projects.method.read, {})).projects.map(project => project.name),
    ['Shop'],
  );
  assert.deepEqual((await lee.wire.call(Projects.method.read, {})).projects, []);
  for (const { wire } of [here, there, lee, forgot]) {
    wire.close();
  }
});

test('the settings of a person are kept by the program for the account, and told to its other windows only', async () => {
  const { workspace, home } = await program();
  const here = await account(workspace, 'Dana Lee', 'dana@example.test', true);
  const there = page(workspace, here.token);
  const lee = await account(workspace, 'Lee Park', 'lee@example.test');
  await there.wire.call(Identity.method.read, {});
  const settings = {
    theme: 'dark',
    fontSize: '14px',
    density: '28px',
    animation: false,
    update: 'rebase',
    pushRejected: 'merge',
  };
  await here.wire.call(Identity.method.setSettings, { settings });
  await soon();
  const heard = told(there.events, 'Identity').map(event => fromBinary(IdentityChangesSchema, event.changes));
  assert.equal(heard.length, 1);
  assert.deepEqual(
    [
      nth(heard, 0).settings?.theme,
      nth(heard, 0).settings?.fontSize,
      nth(heard, 0).settings?.density,
      nth(heard, 0).settings?.animation,
      nth(heard, 0).settings?.update,
      nth(heard, 0).settings?.pushRejected,
    ],
    ['dark', '14px', '28px', false, 'rebase', 'merge'],
  );
  assert.equal(nth(heard, 0).signedOut, false);
  assert.deepEqual(told(lee.events, 'Identity'), []);
  /* another browser has them after signing in, and another person has their own */
  const other = page(workspace);
  const signed = await other.wire.call(Identity.method.signIn, { email: 'DANA@example.test', password: PASSWORD });
  assert.deepEqual(
    [signed.settings?.theme, signed.settings?.animation, signed.settings?.update, signed.settings?.pushRejected],
    ['dark', false, 'rebase', 'merge'],
  );
  assert.equal((await other.wire.call(Identity.method.read, {})).settings?.density, '28px');
  const own = (await lee.wire.call(Identity.method.read, {})).settings;
  assert.deepEqual([own?.theme, own?.fontSize, own?.density, own?.animation, own?.update], ['', '', '', undefined, '']);
  /* one file per account in the system's folder for settings, and none of them in the folder of the accounts */
  const dana = present((await here.wire.call(Identity.method.read, {})).user, 'its user').id;
  assert.deepEqual(await readdir(join(home, 'settings', 'accounts')), [dana]);
  const kept = (): Promise<string> => readFile(join(home, 'settings', 'accounts', dana, 'settings.yaml'), 'utf8');
  assert.match(await kept(), /^theme: dark$/m);
  assert.match(await kept(), /^update: rebase$/m);
  assert.match(await kept(), /^pushRejected: merge$/m);
  /* how "Update Project" updates without asking is to merge or to rebase: anything else asks every time */
  await here.wire.call(Identity.method.setSettings, {
    settings: { ...settings, update: 'reset', pushRejected: 'force' },
  });
  const asks = (await here.wire.call(Identity.method.read, {})).settings;
  assert.deepEqual([asks?.update, asks?.pushRejected], ['', '']);
  assert.doesNotMatch(await kept(), /update|pushRejected/);
  for (const { wire } of [here, there, lee, other]) {
    wire.close();
  }
});

test("how a person's collaborations connect is kept with the account, and the deployment's defaults and shared view are told", async () => {
  const { workspace } = await program();
  workspace.collaborate = {
    relays: ['wss://relay.company.example'],
    stun: [],
    turn: { url: 'turn:turn.company.example:3478', username: 'company', credential: 'c' },
  };
  workspace.sharedView = 'https://ide.example.org/collaborate/';
  /* before anybody signs in, the deployment's TURN credential is told to nobody (second review, recommendation 3) */
  const anybody = page(workspace);
  const before = await anybody.wire.call(Identity.method.read, {});
  assert.equal(before.collaborateDefaults, undefined);
  anybody.wire.close();
  const here = await account(workspace, 'Dana Lee', 'dana@example.test', true);
  const read = await here.wire.call(Identity.method.read, {});
  assert.deepEqual(read.collaborateDefaults?.relays, ['wss://relay.company.example']);
  assert.equal(read.collaborateDefaults.turnUrl, 'turn:turn.company.example:3478');
  assert.equal(read.sharedView, 'https://ide.example.org/collaborate/');
  const collaborate = {
    relays: ['wss://mine.example'],
    stun: ['stun:mine.example:3478'],
    turnUrl: 'turns:mine.example:5349',
    turnUsername: 'dana',
    turnCredential: 'secret',
  };
  await here.wire.call(Identity.method.setSettings, { settings: { theme: 'dark', collaborate } });
  const kept = (await here.wire.call(Identity.method.read, {})).settings?.collaborate;
  assert.deepEqual(
    [kept?.relays, kept?.stun, kept?.turnUrl, kept?.turnUsername, kept?.turnCredential],
    [['wss://mine.example'], ['stun:mine.example:3478'], 'turns:mine.example:5349', 'dana', 'secret'],
  );
  /* nothing set is nothing kept: the defaults hold */
  await here.wire.call(Identity.method.setSettings, {
    settings: { theme: 'dark', collaborate: { relays: [], stun: [] } },
  });
  assert.equal((await here.wire.call(Identity.method.read, {})).settings?.collaborate, undefined);
  here.wire.close();
});

test("a setting a person changes in a page is kept by the program once somebody is signed in, and the program's copy wins", async () => {
  const { workspace, home } = await program();
  const kept = (): Promise<string[]> => readdir(join(home, 'settings', 'accounts')).catch(() => []);
  const made = page(workspace);
  const storage = new Storage(made.wire);
  await storage.identity.load();
  assert.deepEqual([storage.identity.signedIn, storage.identity.fixedWorkspace], [false, true]);
  assert.deepEqual(storage.identity.ways, ['password']);
  assert.equal(storage.identity.accounts, false);
  /* nobody is signed in: the choice stays in the browser */
  personal.set({ theme: 'dark' });
  await soon(20);
  assert.deepEqual(await kept(), []);
  /* signing in takes the settings of the account, which has none yet, in place of the browser's */
  await storage.identity.createAccount('Dana Lee', 'dana@example.test', PASSWORD, CODE.text, false);
  assert.equal(storage.identity.signedIn, true);
  assert.equal(storage.identity.user.name, 'Dana Lee');
  assert.equal(personal.get().theme, null);
  personal.set({ theme: 'light', '--fs': '14px' });
  /* kept once the file of the account is there: its folder is made a moment before the file is written into it */
  const written = async (): Promise<boolean> => {
    const [account] = await kept();
    return !!account && (await readdir(join(home, 'settings', 'accounts', account))).includes('settings.yaml');
  };
  for (let tries = 0; !(await written()); tries++) {
    assert.ok(tries < 100, 'The setting was not kept.');
    await soon();
  }
  const read = await made.wire.call(Identity.method.read, {});
  assert.deepEqual(
    [read.settings?.theme, read.settings?.fontSize, read.settings?.density, read.settings?.animation],
    ['light', '14px', '', undefined],
  );
  /* what another window of the account changed is what this page has, and it is not sent back */
  const other = page(workspace);
  const signed = await other.wire.call(Identity.method.signIn, { email: 'dana@example.test', password: PASSWORD });
  other.token = signed.session;
  made.events.length = 0;
  await other.wire.call(Identity.method.setSettings, {
    settings: { theme: 'dark', density: '28px', update: 'merge', pushRejected: 'rebase' },
  });
  await soon(20);
  assert.deepEqual(
    [
      personal.get().theme,
      personal.get()['--fs'],
      personal.get()['--row'],
      personal.get().update,
      personal.get().pushRejected,
    ],
    ['dark', undefined, '28px', 'merge', 'rebase'],
  );
  assert.equal(told(made.events, 'Identity').length, 1, 'the page answered what it was told with a change of its own');
  /* signing out here ends it there, and a setting changed afterwards stays in the browser */
  await storage.identity.signOut();
  await soon();
  assert.equal(signedOutOn(other.events), true);
  personal.set({ theme: 'light' });
  await soon(20);
  assert.equal(
    (await refused(other.wire.call(Identity.method.read, {}).then(() => other.wire.call(Projects.method.read, {}))))
      .code,
    'signed-out',
  );
  assert.match(
    await readFile(join(home, 'settings', 'accounts', nth(await kept(), 0), 'settings.yaml'), 'utf8'),
    /^theme: dark$/m,
  );
  made.wire.close();
  other.wire.close();
});

test('each account has its own list of projects: a folder in a clone, with its repository, branch and root folder', async () => {
  const { workspace, home } = await program();
  const here = await account(workspace, 'Dana Lee', 'dana@example.test', true);
  const there = page(workspace, here.token);
  const lee = await account(workspace, 'Lee Park', 'lee@example.test');
  const folder = await clone(home);
  const first = await here.wire.call(Projects.method.read, {});
  assert.deepEqual([first.projects, first.lastOpenedId, first.folders], [[], '', true]);
  await there.wire.call(Projects.method.read, {});

  const shop = present((await here.wire.call(Projects.method.add, { folder })).project, 'its project');
  assert.deepEqual(
    [shop.name, shop.initials, shop.repository, shop.ref, shop.branch, shop.root, shop.path],
    ['Shop', 'SH', folder, 'main', 'main', '', folder],
  );
  /* a project in a folder of the repository: named as the folder itself, or as the root folder below the one named */
  const inner = join(folder, 'examples', 'charging');
  const charging = present(
    (await here.wire.call(Projects.method.add, { folder, root: 'examples\\charging/' })).project,
    'its project',
  );
  assert.deepEqual(
    [charging.name, charging.repository, charging.root, charging.path],
    ['Charging', folder, 'examples/charging', inner],
  );
  assert.equal(
    present((await here.wire.call(Projects.method.add, { folder: inner })).project, 'its project').id,
    charging.id,
  );
  assert.notEqual(charging.id, shop.id);
  const listed = await here.wire.call(Projects.method.read, {});
  assert.deepEqual(
    listed.projects.map(project => project.name),
    ['Charging', 'Shop'],
  );
  assert.equal(listed.lastOpenedId, charging.id);
  assert.notEqual(nth(listed.projects, 0).colour, nth(listed.projects, 1).colour);

  /* the other window of the account is told the list, and another account neither hears of it nor has it */
  await soon();
  const heard = told(there.events, 'Projects').map(event => fromBinary(ProjectsSnapshotSchema, event.changes));
  assert.equal(heard.length, 3);
  assert.deepEqual(
    present(heard.at(-1), 'heard.at(-1)').projects.map(project => project.name),
    ['Charging', 'Shop'],
  );
  assert.deepEqual(told(lee.events, 'Projects'), []);
  assert.deepEqual((await lee.wire.call(Projects.method.read, {})).projects, []);
  /* the same clone in another account's list is that account's own */
  await lee.wire.call(Projects.method.add, { folder });
  await lee.wire.call(Projects.method.forget, { projectId: shop.id });
  assert.deepEqual((await lee.wire.call(Projects.method.read, {})).projects, []);
  assert.equal((await here.wire.call(Projects.method.read, {})).projects.length, 2);

  const left = await here.wire.call(Projects.method.forget, { projectId: charging.id });
  assert.deepEqual([left.projects.map(project => project.name), left.lastOpenedId], [['Shop'], shop.id]);
  /* the lists are in the system's folder for data, one per account, and nothing was written into the clone */
  const dana = present((await here.wire.call(Identity.method.read, {})).user, 'its user').id;
  assert.match(await readFile(join(home, 'data', 'accounts', dana, 'projects.yaml'), 'utf8'), /repository: /);
  assert.deepEqual((await readdir(folder)).sort(), ['.adp', '.git', 'area', 'empty', 'examples']);
  assert.deepEqual(await readdir(join(folder, '.git')), ['HEAD']);

  /* a project of the list opens, for the account whose list it is in and for nobody else, and opening writes nothing */
  const opened = present((await here.wire.call(Projects.method.open, { projectId: shop.id })).project, 'its project');
  assert.deepEqual([opened.name, opened.ref, opened.errors], ['Shop', 'main', 0]);
  assert.equal(nth((await here.wire.call(Solution.method.read, { projectId: shop.id })).items, 0).name, 'Shop');
  for (const call of [
    lee.wire.call(Projects.method.open, { projectId: shop.id }),
    lee.wire.call(Solution.method.read, { projectId: shop.id }),
    lee.wire.call(Content.method.readFile, { projectId: shop.id, ownerId: 'shop', path: '.adp' }),
    here.wire.call(Solution.method.read, { projectId: charging.id }),
  ]) {
    assert.equal((await refused(call)).code, 'unknown');
  }
  assert.deepEqual((await readdir(folder)).sort(), ['.adp', '.git', 'area', 'empty', 'examples']);
  for (const { wire } of [here, there, lee]) {
    wire.close();
  }
});

test('a folder that is not a project is refused with what is wrong with it', async () => {
  const { workspace, home } = await program();
  const { wire } = await account(workspace, 'Dana Lee', 'dana@example.test');
  const folder = await clone(home);
  const add = (named: string, root = ''): Promise<string> =>
    refused(wire.call(Projects.method.add, { folder: named, root })).then(refusal => refusal.code);
  assert.equal(await add('  '), 'incomplete');
  assert.equal(await add('clone'), 'not-a-folder');
  assert.equal(await add(join(folder, 'nowhere')), 'not-a-folder');
  assert.equal(await add(join(folder, '.adp')), 'not-a-folder');
  assert.equal(await add(folder, '../elsewhere'), 'outside');
  assert.equal(await add(folder, 'examples/../../elsewhere'), 'outside');
  assert.equal(await add(join(folder, 'empty')), 'no-project');
  assert.equal(await add(folder, 'empty'), 'no-project');
  assert.equal(await add(join(folder, 'area')), 'no-project');
  assert.deepEqual((await wire.call(Projects.method.read, {})).projects, []);
  wire.close();
});

test('the branch of a clone is read from what git keeps of it, also in a worktree and where no branch is checked out', async () => {
  const { refOf } = await import('../../src/core/service/workspace/files/where');
  const home = await mkdtemp(join(tmpdir(), 'adp-ref-'));
  await mkdir(join(home, 'main', '.git', 'worktrees', 'side'), { recursive: true });
  await writeFile(join(home, 'main', '.git', 'HEAD'), 'ref: refs/heads/features/096-real-files\n');
  assert.equal(await refOf(join(home, 'main')), 'features/096-real-files');
  await writeFile(
    join(home, 'main', '.git', 'worktrees', 'side', 'HEAD'),
    '0123456789abcdef0123456789abcdef01234567\n',
  );
  await mkdir(join(home, 'side'));
  await writeFile(join(home, 'side', '.git'), 'gitdir: ../main/.git/worktrees/side\n');
  assert.equal(await refOf(join(home, 'side')), '0123456');
  assert.equal(await refOf(join(home, 'nothing')), '');
});
