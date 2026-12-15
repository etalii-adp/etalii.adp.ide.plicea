/* Every kind of the administration portal's catalogue (spec 101, T014) has a folder in src/tools/adp-admin/, which
   holds what the tool declares, as src/tools/adp-users/ has for the user portal: what the kind is, what it takes (tool.ts), and the schema of what its .adp keeps (settings-schema.json); the folder of each that the portal shows has a client/ folder
   too. The two catalogues share no kind. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';
import { adminCatalogue } from '../../src/core/service/common/catalogue/admin';
import { catalogue } from '../../src/core/service/common/catalogue';
import { readSettings } from '../../src/core/disk/settings';
import { placedIn } from '../../src/tools/relations';

/* the folder of the set, with the folders of its tools and the gatherers of the page in its client/ folder */
const BACK = 'src/tools/adp-admin';
const ROOT = `${BACK}/_client`;
const declared = (folder: string): string => `${BACK}/${folder}`;
const BASE = 'https://plicea.net/admin/tools/';
const KINDS = adminCatalogue().kinds;
const toolOf = (type: string): string => type.slice(0, type.indexOf('@'));
const folderOf = (type: string): string => toolOf(type).slice('adp/'.length);

const schemas = new Ajv2020({ allErrors: true, strictTypes: true });
schemas.addSchema(JSON.parse(readFileSync('src/tools/adp-users/tools-settings-common-schema.json', 'utf8')));
for (const kind of KINDS)
  schemas.addSchema(JSON.parse(readFileSync(`${declared(folderOf(kind.type))}/settings-schema.json`, 'utf8')));
const wrong = (folder: string, value: unknown): string => {
  const check = schemas.getSchema(`${BASE}${folder}/settings-schema.json`);
  assert.ok(check, `no schema of ${folder}`);
  return check(value) ? '' : schemas.errorsText(check.errors);
};

test('the administration portal has five kinds, each a folder with what its tool says of it, and no folder is of another', () => {
  assert.deepEqual(
    KINDS.map(kind => kind.type),
    ['portal', 'users', 'user', 'workspace', 'repository'].map(name => `adp/admin-${name}@0.0.1`),
  );
  const folders = (root: string): string[] =>
    readdirSync(root, { withFileTypes: true })
      .filter(entry => entry.isDirectory())
      .map(entry => entry.name)
      .sort();
  const files = (root: string): string[] =>
    readdirSync(root, { withFileTypes: true })
      .filter(entry => entry.isFile())
      .map(entry => entry.name)
      .sort();
  assert.deepEqual(
    folders(BACK).filter(folder => folder !== '_client' && folder !== '_service'),
    KINDS.map(kind => folderOf(kind.type)).sort(),
  );
  /* a folder of a tool holds its declarations, and what the portal shows of it */
  for (const kind of KINDS) {
    const folder = folderOf(kind.type);
    assert.deepEqual(
      folders(`${BACK}/${folder}`).filter(one => one !== 'disk' && one !== 'client' && one !== 'service'),
      [],
      `${folder} holds a folder of neither`,
    );
  }
  /* what gathers the folders, written by tools.mjs from the statements as for every set (etalii.adp spec 110, FR-021) */
  assert.deepEqual(files(BACK), [
    'tools-disk.generated.ts',
    'tools-documents.generated.ts',
    'tools-html.generated.ts',
    'tools-kinds.generated.ts',
    'tools-reads.generated.ts',
    'tools-starters.generated.ts',
    'tools-statements.generated.ts',
    'tools-wizard.generated.ts',
  ]);
  assert.deepEqual(files(ROOT), [
    'tools-bundled.generated.ts',
    'tools-client.generated.ts',
    'tools-languages.generated.ts',
    'tools-later.generated.ts',
    'tools-parts.generated.ts',
    'tools-properties.generated.ts',
    'tools-views.generated.ts',
  ]);
  for (const kind of KINDS) {
    const folder = folderOf(kind.type);
    assert.equal(kind.name, folder, 'a kind is named as its folder');
    for (const needed of ['tool.ts', 'settings-schema.json'])
      assert.ok(readdirSync(declared(folder)).includes(needed), `${folder} has no ${needed}`);
    assert.ok(readdirSync(`${BACK}/${folder}`).includes('tool.ts'), `${folder} has no tool.ts`);
  }
  /* a repository is one file, and every other kind a folder */
  assert.deepEqual(
    KINDS.filter(kind => kind.storedSuffix).map(kind => [kind.name, kind.storedSuffix, kind.files]),
    [['admin-repository', '.adp', true]],
  );
});

test('the two catalogues share no kind, and neither names a kind of the other', () => {
  const user = catalogue().kinds;
  const names = new Set(KINDS.map(kind => kind.name));
  const types = new Set(KINDS.map(kind => kind.type));
  for (const kind of user) {
    assert.ok(!names.has(kind.name) && !types.has(kind.type), `${kind.name} is in both catalogues`);
    assert.ok(!kind.takes.some(name => names.has(name)), `${kind.name} takes a kind of the administration portal`);
    assert.ok(!kind.type.startsWith('adp/admin-'), `${kind.type} reads as a kind of the administration portal`);
  }
  for (const kind of KINDS)
    for (const taken of kind.takes) assert.ok(names.has(taken), `${kind.name} takes ${taken}, which is no kind here`);
});

test('what a kind takes is what can be placed in it, and the portal is placed in nothing', () => {
  const byName = new Map(KINDS.map(kind => [kind.name, kind]));
  for (const parent of KINDS) {
    const accepted = parent.takes.map(name => toolOf(byName.get(name)!.type));
    for (const child of KINDS)
      assert.equal(
        placedIn(parent.type, child.type, accepted),
        parent.takes.includes(child.name),
        `${child.name} in ${parent.name}`,
      );
  }
  assert.ok(
    KINDS.every(parent => !placedIn(parent.type, 'adp/admin-portal@0.0.1')),
    'the portal is placed in something',
  );
});

test("the schemas take the folder contract's examples, and refuse what authenticates and what is not of the form", () => {
  const user = readSettings(
    [
      'id: 0a1b2c3d4e5f6a7b8c9d0e1f2',
      'name: "Priya Nair"',
      'kind: adp/admin-user@0.0.1',
      'account: { email: "priya.nair@example.org", state: active, created: "2026-11-30T16:05:00Z" }',
      'settings: { theme: dark, update: merge }',
      'children:',
      '  - { id: 0c5f1d3e8a9b47d2a6e0f1b2c, folder: default }',
      '',
    ].join('\n'),
  );
  assert.ok('plain' in user);
  assert.equal(wrong('admin-user', user.plain), '');
  assert.notEqual(wrong('admin-user', { ...user.plain, password: 'x' }), '');
  assert.notEqual(wrong('admin-user', { ...user.plain, account: { ...user.settings.account, hash: 'x' } }), '');
  assert.notEqual(wrong('admin-user', { ...user.plain, account: { ...user.settings.account, state: 'gone' } }), '');
  const { account: _none, ...without } = user.plain;
  assert.notEqual(wrong('admin-user', without), '');

  const level = { id: '0c5f1d3e8a9b47d2a6e0f1b2c', name: 'Default' };
  assert.equal(wrong('admin-workspace', { ...level, kind: 'adp/admin-workspace@0.0.1' }), '');
  assert.equal(wrong('admin-users', { ...level, kind: 'adp/admin-users@0.0.1' }), '');
  assert.equal(wrong('admin-portal', { ...level, kind: 'adp/admin-portal@0.0.1' }), '');
  assert.notEqual(wrong('admin-portal', { ...level, kind: 'adp/structure-solution@0.0.1' }), '');

  const repository = {
    ...level,
    name: 'atlas-platform',
    kind: 'adp/admin-repository@0.0.1',
    added: '2026-12-01T09:12:00Z',
  };
  assert.equal(wrong('admin-repository', { ...repository, folder: 'atlas-platform' }), '');
  assert.equal(wrong('admin-repository', { ...repository, outside: '/home/priya/git/atlas-platform' }), '');
  assert.notEqual(wrong('admin-repository', repository), '');
  assert.notEqual(wrong('admin-repository', { ...repository, folder: 'a', outside: '/b' }), '');
  assert.notEqual(wrong('admin-repository', { ...repository, folder: 'a/b' }), '');
  assert.notEqual(wrong('admin-repository', { ...repository, folder: 'a', remote: 'https://example.org/a.git' }), '');
});
