/* The example data folder (examples/administration) and what the showcase is told beside it (admin.yaml): spec 101,
   FR-050, T052. The folder is a data folder as its contract has it (contracts/data-folder.md): it reads without an
   error with the kinds a data folder is made of, is written back as it is, and holds nothing that authenticates;
   admin.yaml says something of every user and repository of it and of nothing else; and it names no address that
   exists. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { data } from '../../src/backend/backends/_example/gen/data';
import { adminCatalogue } from '../../src/backend/backends/common/catalogue/admin';
import { readProject, writeProject, type Folder, type Part } from '../../src/backend/disk/project';
import { readSettings } from '../../src/backend/disk/settings';
import { ATTRIBUTES, IGNORED } from '../../src/backend/workspace/admin/data-folder';

const { administration: files, admin } = data;
const KINDS = adminCatalogue().kinds;
const read = (): Part => {
  const project = readProject(new Map(Object.entries(files)), KINDS, []);
  assert.deepEqual(project.errors, [], 'examples/administration');
  return project.root!;
};
const held = (part: Part): Folder => {
  assert.ok(part.folder, `${part.name} is a folder`);
  return part.folder;
};
const kindOf = (part: Part): string => part.kind.replace(/^adp\//, '').replace(/@.*$/, '');
const lines = (text: string): string[] => text.split('\n').filter(Boolean);

test('the example data folder reads as a data folder without an error, and is written back as it is', () => {
  const root = read();
  assert.equal(kindOf(root), 'admin-portal');
  assert.deepEqual(lines(files['.gitattributes']), [ATTRIBUTES]);
  assert.deepEqual(lines(files['.gitignore']), [...IGNORED]);
  const written = writeProject(root);
  for (const [path, text] of written) assert.equal(text, files[path], `examples/administration/${path}`);
  assert.deepEqual([...written.keys()].sort(), Object.keys(files).sort());
  for (const text of Object.values(files)) assert.ok(!text.includes('\r'), 'a file of the example has a CR');
});

test('it holds five users, each with an account that is complete, an email of its own and a workspace at least', () => {
  const [users, ...more] = held(read()).parts;
  assert.deepEqual([kindOf(users), users.disk, more.length], ['admin-users', 'users', 0]);
  const all = held(users).parts;
  assert.equal(all.length, 5);
  const emails = new Set<string>();
  for (const user of all) {
    assert.equal(kindOf(user), 'admin-user');
    const account = held(user).settings.account;
    assert.ok(account, `${user.name} has an account`);
    assert.match(account.email, /^[a-z.]+@example\.com$/, 'An address of the example is of example.com.');
    assert.match(account.created, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    emails.add(account.email.toLowerCase());
    const workspaces = held(user).parts;
    assert.ok(workspaces.length > 0, `${user.name} has a workspace`);
    for (const workspace of workspaces) {
      assert.equal(kindOf(workspace), 'admin-workspace');
      for (const repository of held(workspace).parts) {
        assert.equal(kindOf(repository), 'admin-repository');
        /* its file says which folder holds the clone, by a name, and when it was added; never an address */
        const text = files[`users/${user.disk}/${workspace.disk}/${repository.disk}`];
        assert.match(text, /^folder: [a-z0-9-]+$/m);
        assert.match(text, /^added: "\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ"$/m);
        assert.ok(!/https?:|git@|outside:/.test(text), `${repository.disk} names an address`);
      }
    }
  }
  assert.equal(emails.size, 5, 'Every user has an email of its own.');
  assert.deepEqual(
    all.map(user => held(user).settings.account!.state).sort(),
    ['active', 'active', 'active', 'active', 'locked'],
    'One user of the example is locked out.',
  );
});

test('no file of the example holds what authenticates, or a file of a clone', () => {
  for (const [path, text] of Object.entries(files)) {
    assert.ok(!/password|passphrase|token|secret|credential|session|\bkey:/i.test(text), `${path} holds a secret`);
    /* what is in a workspace is its file of settings and one file for each repository */
    const names = path.split('/');
    if (names[0] === 'users') assert.ok(names.length <= 4, `${path} is in the folder of a clone`);
    if (path.endsWith('.adp') && path !== '.adp' && !path.endsWith('/.adp')) continue;
    if (path.endsWith('.adp')) assert.ok('settings' in readSettings(text), `${path} cannot be read`);
  }
});

test('admin.yaml says something of every user and every repository of the example, and of nothing else', () => {
  const users = held(held(read()).parts[0]).parts;
  assert.deepEqual(Object.keys(admin.users).sort(), users.map(user => user.disk).sort());
  const clones = users.flatMap(user =>
    held(user).parts.flatMap(workspace =>
      held(workspace).parts.map(
        repository => `${user.disk}/${workspace.disk}/${repository.disk.replace(/\.adp$/, '')}`,
      ),
    ),
  );
  assert.deepEqual(Object.keys(admin.repositories).sort(), clones.sort());
  const people = new Set([...users.map(user => user.name), admin.administrator.name]);
  for (const [path, said] of Object.entries(admin.repositories)) {
    /* an address is of example.com, which is nobody's, and holds no name, password or token */
    if (said.remote)
      assert.match(said.remote, /^(https:\/\/git\.example\.com\/|git@git\.example\.com:)[a-z/-]+\.git$/, path);
    assert.ok(said.branches.includes(said.checkedOut), `${path} has ${said.checkedOut} checked out`);
    assert.ok(people.has(said.last.author), `${said.last.author} is nobody of the example`);
    assert.ok(said.size.bytes > 0 && said.size.files > 0);
  }
  for (const said of Object.values(admin.users))
    assert.ok(said.lastSignIn === '' ? said.openSignIns === 0 : !Number.isNaN(Date.parse(said.lastSignIn)));
  for (const commit of admin.git.commits) assert.ok(people.has(commit.author));
});
