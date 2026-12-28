/* The example data folder (examples/administration): spec 101, FR-050, T052. The folder is a data folder as its
   contract has it (contracts/data-folder.md): it reads without an error with the kinds a data folder is made of, is
   written back as it is, and holds nothing that authenticates; and it names no address that exists. */
import { leading, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ownFiles } from '../../scripts/own-files.mjs';
import { adminCatalogue } from '../../src/core/service/common/catalogue/admin';
import { readProject, writeProject, type Folder, type Part } from '../../src/core/disk/project';
import { readSettings } from '../../src/core/disk/write-settings';
import { ATTRIBUTES, IGNORED } from '../../src/core/service/workspace/admin/data-folder';

const FOLDER = 'examples/administration/';
const files: Record<string, string> = Object.fromEntries(
  (await ownFiles(FOLDER)).map(path => [path, readFileSync(FOLDER + path, 'utf8').replace(/\r\n/g, '\n')]),
);
const KINDS = adminCatalogue().kinds;
const read = (): Part => {
  const project = readProject(new Map(Object.entries(files)), KINDS, []);
  assert.deepEqual(project.errors, [], 'examples/administration');
  return present(project.root, 'project.root');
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
  assert.deepEqual(lines(present(files['.gitattributes'], "files['.gitattributes']")), [ATTRIBUTES]);
  assert.deepEqual(lines(present(files['.gitignore'], "files['.gitignore']")), [...IGNORED]);
  const written = writeProject(root);
  for (const [path, text] of written) {
    assert.equal(text, files[path], `examples/administration/${path}`);
  }
  assert.deepEqual([...written.keys()].sort(), Object.keys(files).sort());
  for (const text of Object.values(files)) {
    assert.ok(!text.includes('\r'), 'a file of the example has a CR');
  }
});

test('it holds five users, each with an account that is complete, an email of its own and a workspace at least', () => {
  const [users, ...more] = leading(held(read()).parts, 1);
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
        const text = present(
          files[`users/${user.disk}/${workspace.disk}/${repository.disk}`],
          'files[`users/${user.disk}/${workspace.disk}/${repository.disk}`]',
        );
        assert.match(text, /^folder: [a-z0-9-]+$/m);
        assert.match(text, /^added: "\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ"$/m);
        assert.ok(!/https?:|git@|outside:/.test(text), `${repository.disk} names an address`);
      }
    }
  }
  assert.equal(emails.size, 5, 'Every user has an email of its own.');
  assert.deepEqual(
    all.map(user => present(held(user).settings.account, 'held(user).settings.account').state).sort(),
    ['active', 'active', 'active', 'active', 'locked'],
    'One user of the example is locked out.',
  );
});

test('no file of the example holds what authenticates, or a file of a clone', () => {
  for (const [path, text] of Object.entries(files)) {
    assert.ok(!/password|passphrase|token|secret|credential|session|\bkey:/i.test(text), `${path} holds a secret`);
    /* what is in a workspace is its file of settings and one file for each repository */
    const names = path.split('/');
    if (names[0] === 'users') {
      assert.ok(names.length <= 4, `${path} is in the folder of a clone`);
    }
    if (path.endsWith('.adp') && path !== '.adp' && !path.endsWith('/.adp')) {
      continue;
    }
    if (path.endsWith('.adp')) {
      assert.ok('settings' in readSettings(text), `${path} cannot be read`);
    }
  }
});
