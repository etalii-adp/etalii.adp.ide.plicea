/* The administration portal on the storage in the page (spec 101, FR-050; T040, T049): the calls of the Admin store
   answered from the example data folder, as the showcase has them. What changes a file of the data folder shows in
   the hierarchy, in the text of the file and among the changes of git, and is taken back with Undo; a size and the
   details of git are what the example says; and what is deleted is gone. Nothing is kept, and nothing authenticates. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Item, ProjectStorage, Storage } from '../../src/storage';
import { administration } from '../../src/service/backends/_example/admin';
import { data } from '../../src/service/backends/_example/gen/data';
import { InPage } from '../../src/service/backends/common/in-page';
import { makeWorld } from '../../src/service/backends/common/server';
import type { World } from '../../src/service/backends/common/server/core';
import { Content } from '../../src/storage/gen/adp/storage/v1/content_pb';
import { named, opened, pageOn, refused, soon, wait } from './support';

const { admin } = data;

/* a window of the administration portal of the showcase: its storage, the data folder open, and its users read */
async function portal(world: World = makeWorld(administration)): Promise<{
  storage: Storage;
  project: ProjectStorage;
  world: World;
  text: (owner: Item) => Promise<string>;
  user: (name: string) => Item;
}> {
  const { storage } = await pageOn(world);
  await storage.admin.load();
  const project = await opened(storage, storage.projects.lastOpenedId);
  await Promise.all([storage.admin.loadUsers(), storage.admin.loadSizes()]);
  const raw = new InPage('memory', world);
  return {
    storage,
    project,
    world,
    text: async owner =>
      (
        await raw.call(Content.method.readFile, {
          projectId: storage.projects.lastOpenedId,
          ownerId: owner.id,
          path: '.adp',
        })
      ).text,
    user: name => named(project, name),
  };
}
const names = (items: readonly Item[] | undefined): string[] => (items ?? []).map(item => item.name);
const until = async (holds: () => boolean, what: string): Promise<void> => {
  for (let tries = 0; !holds(); tries++) {
    assert.ok(tries < 300, what);
    await wait(10);
  }
};

test('the showcase opens on the example data folder, set up and signed in, with what is known of its five users', async () => {
  const { storage, project, user } = await portal();
  assert.equal(storage.admin.state, 'ready');
  assert.equal(storage.admin.dataFolder, admin.dataFolder);
  assert.equal(storage.identity.signedIn, true, 'The showcase asks for no sign-in.');
  assert.deepEqual(names([project.solution.root]), ['Administration']);
  assert.deepEqual(names(project.solution.root.children), ['Users']);
  const users = named(project, 'Users').children!;
  assert.deepEqual(names(users), ['Sam Rivera', 'Priya Nair', 'Jonas Weber', 'Mei Tanaka', 'Lena Okafor']);
  assert.deepEqual(
    users.map(one => storage.admin.users.get(one.id)?.email),
    users.map(one => one.name.toLowerCase().replace(' ', '.') + '@example.com'),
  );
  const sam = storage.admin.users.get(user('Sam Rivera').id)!;
  assert.deepEqual(
    [sam.state, sam.workspaces, sam.repositories, sam.openSignIns, sam.canSignIn, sam.settings],
    ['active', 2, 5, 2, true, { theme: 'dark' }],
  );
  assert.ok(!Number.isNaN(Date.parse(sam.lastSignIn)), 'A user of the example has signed in.');
  assert.equal(storage.admin.users.get(user('Mei Tanaka').id)!.state, 'locked');
  assert.equal(storage.admin.users.get(user('Lena Okafor').id)!.lastSignIn, '', 'One user never signed in.');
  assert.deepEqual(names(user('Sam Rivera').children), ['Default', 'Shared']);
  assert.equal(project.git.changes.length, 0, 'The example starts with nothing to commit.');
  /* the set-up is done, and is refused */
  assert.equal((await refused(storage.admin.setUp('a', 'b', 'c', 'd', false))).code, 'done');
});

test('a user is added with its first workspace, and an email that is taken is refused in words', async () => {
  const { storage, project, text, user } = await portal();
  assert.equal(
    (await refused(storage.admin.addUser('Other', 'SAM.RIVERA@example.com', 'a pass phrase'))).message,
    'A user has the email SAM.RIVERA@example.com already.',
  );
  assert.equal((await refused(storage.admin.addUser('Other', 'no address', 'x'))).code, 'incomplete');
  const id = await storage.admin.addUser('Noor Haddad', 'noor.haddad@example.com', 'a pass phrase');
  await soon();
  const noor = user('Noor Haddad');
  assert.equal(noor.id, id);
  assert.deepEqual(names(noor.children), ['Default']);
  const facts = storage.admin.users.get(id)!;
  assert.deepEqual(
    [facts.email, facts.state, facts.workspaces, facts.repositories, facts.openSignIns],
    ['noor.haddad@example.com', 'active', 1, 0, 0],
  );
  const written = await text(noor);
  assert.match(written, /^account: \{ email: "noor\.haddad@example\.com", state: active, created: "[^"]+Z" \}$/m);
  assert.ok(!/pass phrase|password/.test(written), 'The file of a user holds nothing of a password.');
  assert.ok(
    project.git.changes.some(change => change.item === noor),
    'A new user is a change to commit.',
  );
  /* it is a command of the history, and is taken back */
  assert.equal(project.history.undoLabel, 'New user Noor Haddad');
  await project.history.undo();
  await soon();
  assert.ok(!names(named(project, 'Users').children).includes('Noor Haddad'));
  assert.equal(storage.admin.users.has(id), false, 'A user that was taken back is told as gone.');
});

test('a lock-out, another email and another name change the file of the user, are told to a second window, and are taken back', async () => {
  const world = makeWorld(administration);
  const { storage, project, text, user } = await portal(world);
  const second = await portal(world);
  const sam = user('Sam Rivera');
  await storage.admin.setAccount(sam.id, { state: 'locked' });
  await soon();
  assert.equal(project.history.undoLabel, 'Lock out Sam Rivera');
  assert.deepEqual(
    [storage.admin.users.get(sam.id)!.state, storage.admin.users.get(sam.id)!.openSignIns],
    ['locked', 0],
    'Who is locked out has no sign-in left.',
  );
  assert.equal(second.storage.admin.users.get(sam.id)!.state, 'locked', 'A second window is told.');
  assert.match(await text(sam), /state: locked/);
  assert.ok(project.git.changes.some(change => change.item === sam));
  await storage.admin.setAccount(sam.id, { state: 'active' });
  assert.equal(project.history.undoLabel, 'Unlock Sam Rivera');
  assert.equal(
    (await refused(storage.admin.setAccount(sam.id, { email: 'priya.nair@example.com' }))).message,
    'A user has the email priya.nair@example.com already.',
  );
  await storage.admin.setAccount(sam.id, { email: 'sam@example.com', name: 'Sam R.' });
  await soon();
  assert.equal(sam.name, 'Sam R.');
  assert.equal(second.user('Sam R.').id, sam.id);
  assert.equal(second.storage.admin.users.get(sam.id)!.email, 'sam@example.com');
  await project.history.undo();
  await soon();
  assert.equal(sam.name, 'Sam Rivera');
  assert.equal(storage.admin.users.get(sam.id)!.email, 'sam.rivera@example.com');
  assert.match(await text(sam), /email: "sam\.rivera@example\.com"/);
  /* a name that is changed as the name of any item is told as well */
  await project.solution.rename(sam, 'Samira Rivera');
  await soon();
  assert.equal(storage.admin.users.get(sam.id)!.name, 'Samira Rivera');
});

test('the sign-ins of a user are ended and a password is taken, with nothing kept of it', async () => {
  const { storage, world, user } = await portal();
  const sam = user('Sam Rivera');
  assert.equal(await storage.admin.endSignIns(sam.id), 2);
  assert.equal(storage.admin.users.get(sam.id)!.openSignIns, 0);
  assert.equal(await storage.admin.endSignIns(sam.id), 0);
  const secret = 'pw-that-is-kept-nowhere';
  await storage.admin.setUserPassword(sam.id, secret);
  assert.equal((await refused(storage.admin.setUserPassword(sam.id, ''))).code, 'incomplete');
  assert.ok(
    !Buffer.from(world.keep(storage.projects.lastOpenedId)).includes(secret),
    'What is kept of the data folder holds no password.',
  );
});

test('a user is deleted with its data kept or without, and what is kept is deleted for good', async () => {
  const { storage, project, user } = await portal();
  const jonas = user('Jonas Weber');
  await storage.admin.deleteUser(jonas.id, false);
  await soon();
  assert.deepEqual(names(project.solution.root.children), ['Users', 'Without a user']);
  assert.deepEqual(names(named(project, 'Without a user').children), ['Jonas Weber']);
  assert.equal(storage.admin.users.has(jonas.id), false, 'A former user is no user.');
  assert.equal(project.history.undoLabel, 'Delete the user Jonas Weber');
  /* a former user has no account to change, and its data goes when it is asked */
  assert.equal((await refused(storage.admin.setAccount(jonas.id, { state: 'locked' }))).code, 'unknown');
  assert.equal((await refused(storage.admin.deleteData(user('Sam Rivera').id))).code, 'unknown');
  await storage.admin.deleteData(jonas.id);
  await soon();
  assert.deepEqual(names(named(project, 'Without a user').children), []);
  assert.equal(project.history.undoLabel, '', 'What is deleted for good is not taken back.');
  /* with its data, a user is gone at once */
  const lena = user('Lena Okafor');
  await storage.admin.deleteUser(lena.id, true);
  await soon();
  assert.deepEqual(names(named(project, 'Users').children), ['Sam Rivera', 'Priya Nair', 'Mei Tanaka']);
  assert.equal(storage.admin.users.has(lena.id), false);
});

test('a size is counted as the example says, a workspace with its repositories, and a count is stopped', async () => {
  const { storage, user } = await portal();
  const [standard, shared] = user('Sam Rivera').children!;
  const [atlas, field] = standard.children!;
  assert.equal(storage.admin.sizes.size, 0, 'No size is known before one is asked for.');
  await storage.admin.calculateSize(atlas.id);
  await soon();
  assert.equal(storage.admin.sizes.get(atlas.id)!.state, 'counting');
  await until(() => storage.admin.sizes.get(atlas.id)!.state === 'done', 'The size of a repository is counted.');
  const said = admin.repositories['sam-rivera/default/atlas-platform'].size;
  const counted = storage.admin.sizes.get(atlas.id)!;
  assert.deepEqual([counted.bytes, counted.files], [said.bytes, said.files]);
  assert.ok(!Number.isNaN(Date.parse(counted.at)), 'A size says when it was counted.');
  /* a workspace is its repositories and what it holds beside them */
  await storage.admin.calculateSize(shared.id);
  await until(() => storage.admin.sizes.get(shared.id)?.state === 'done', 'The size of a workspace is counted.');
  const inShared = ['design-system', 'identity-and-access'].map(
    name => admin.repositories['sam-rivera/shared/' + name].size,
  );
  assert.equal(
    storage.admin.sizes.get(shared.id)!.bytes,
    inShared[0].bytes + inShared[1].bytes + admin.otherwise.workspace.bytes,
  );
  /* a count that is stopped says so, and does not end later */
  await storage.admin.calculateSize(field.id);
  await storage.admin.stopSize(field.id);
  await soon();
  assert.equal(storage.admin.sizes.get(field.id)!.state, 'stopped');
  await wait(admin.countMs + 100);
  assert.equal(storage.admin.sizes.get(field.id)!.state, 'stopped');
  assert.equal((await refused(storage.admin.calculateSize(user('Sam Rivera').id))).code, 'unknown');
});

test('a repository says what git says of it in the example, and no address holds what authenticates', async () => {
  const { storage, user } = await portal();
  const [atlas, , tariff] = user('Sam Rivera').children![0].children!;
  const read = await storage.admin.repository(atlas.id);
  assert.ok(read.repository);
  const said = admin.repositories['sam-rivera/default/atlas-platform'];
  assert.deepEqual(read.remotes, [{ name: 'origin', fetch: said.remote, push: said.remote }]);
  assert.deepEqual(
    [read.checkedOut, read.upstream, read.ahead, read.behind, read.changedFiles, read.branches],
    [
      { kind: 'branch', name: said.checkedOut },
      said.upstream,
      said.ahead,
      said.behind,
      said.changedFiles,
      said.branches,
    ],
  );
  assert.deepEqual(
    [read.lastCommit?.hash, read.lastCommit?.author, read.lastCommit?.subject],
    [said.last.hash, said.last.author, said.last.subject],
  );
  const short = await storage.admin.repository(tariff.id);
  assert.ok(short.repository && short.remotes[0].fetch.startsWith('git@git.example.com:'));
  for (const one of Object.values(admin.repositories))
    assert.ok(!/\/\/[^/@]*@|token|password/i.test(one.remote), `${one.remote} holds what authenticates`);
  assert.equal((await refused(storage.admin.repository(user('Sam Rivera').id))).code, 'unknown');
});

test('a repository and a workspace are deleted for good, and the last workspace of a user stays', async () => {
  const { storage, project, user } = await portal();
  const priya = user('Priya Nair');
  const [standard, research] = priya.children!;
  await storage.admin.calculateSize(research.children![0].id);
  await storage.admin.deleteData(research.children![0].id);
  await soon();
  assert.deepEqual(names(research.children), []);
  assert.equal(storage.admin.users.get(priya.id)!.repositories, 1);
  await storage.admin.deleteData(research.id);
  await soon();
  assert.deepEqual(names(priya.children), ['Default']);
  assert.equal(storage.admin.users.get(priya.id)!.workspaces, 1);
  assert.equal(
    (await refused(storage.admin.deleteData(standard.id))).message,
    'Default is the last workspace of Priya Nair, and a user has one at least.',
  );
  assert.equal((await refused(storage.admin.deleteData('no-such-id'))).code, 'unknown');
  assert.equal(project.history.undoLabel, '');
  await wait(admin.countMs + 50);
  assert.equal(storage.admin.sizes.size, 0, 'The size of what is gone is known no more.');
});

test('the showcase says which git answers there, and sets and installs none', async () => {
  const { storage } = await portal();
  const git = await storage.admin.readGit();
  assert.equal(git.problem, '');
  assert.equal(git.installer, '');
  assert.match(git.installHint, /runs git in the page/);
  assert.equal((await storage.admin.testGit('/usr/bin/git')).found, git.found);
  assert.equal((await refused(storage.admin.setGitPath('/usr/bin/git'))).code, 'not-here');
  assert.equal((await refused(storage.admin.installGit())).code, 'not-here');
});
