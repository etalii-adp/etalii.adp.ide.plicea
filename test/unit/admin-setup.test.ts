/* The set-up of the program (spec 101, research R3, R6, R7): which folder can hold the data of all users, the
   administrator and the data folder made together or not at all, and what a later start finds. */
import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Refused } from '../../src/core/storage/backend';
import { newShortGuid } from '../../src/core/storage/ids';
import { ADMIN_NAME, folderFor, SetUp } from '../../src/core/service/workspace/admin/setup';
import type { Folders } from '../../src/core/service/workspace/system';
import { clock } from './program';

const home = async (): Promise<Folders & { home: string }> => {
  const made = await mkdtemp(join(tmpdir(), 'adp-set-up-'));
  return { home: made, data: join(made, 'system', 'data'), settings: join(made, 'system', 'settings') };
};
const open = (folders: Folders): Promise<SetUp> => SetUp.open(folders, clock(), newShortGuid);
const refused = async (run: Promise<unknown>, code: string, words: RegExp): Promise<void> => {
  await assert.rejects(run, (error: unknown) => {
    assert.ok(error instanceof Refused, String(error));
    assert.equal(error.code, code);
    assert.match(error.message, words);
    return true;
  });
};

test('a folder can hold the data of all users when it is not there, empty, or a data folder already', async () => {
  const { home: at } = await home();
  assert.deepEqual(await folderFor(join(at, 'new', 'deeper')), { folder: join(at, 'new', 'deeper'), holds: 'nothing' });
  await mkdir(join(at, 'empty'));
  assert.deepEqual(await folderFor(`  ${join(at, 'empty')} `), { folder: join(at, 'empty'), holds: 'nothing' });
  await mkdir(join(at, 'data'));
  await writeFile(join(at, 'data', '.adp'), 'id: a\nname: "Administration"\nkind: adp/admin-portal@0.0.1\n');
  assert.deepEqual(await folderFor(join(at, 'data')), { folder: join(at, 'data'), holds: 'data' });

  await refused(folderFor(''), 'folder', /Enter the folder/);
  await refused(folderFor('data'), 'folder', /not a whole path/);
  await writeFile(join(at, 'a-file'), 'x');
  await refused(folderFor(join(at, 'a-file')), 'folder', /is a file/);
  /* a folder that holds something else: a project of the user portal, or any files */
  await mkdir(join(at, 'project'));
  await writeFile(join(at, 'project', '.adp'), 'id: b\nname: "Shop"\nkind: adp/structure-solution@0.0.1\n');
  await refused(folderFor(join(at, 'project')), 'folder', /not a data folder's/);
  await mkdir(join(at, 'files'));
  await writeFile(join(at, 'files', 'notes.txt'), 'x');
  await refused(folderFor(join(at, 'files')), 'folder', /not a data folder's/);
});

test(
  'a folder the program cannot write is refused',
  { skip: process.platform === 'win32' || process.getuid?.() === 0 },
  async () => {
    const { home: at } = await home();
    await mkdir(join(at, 'closed'));
    await chmod(join(at, 'closed'), 0o500);
    await refused(folderFor(join(at, 'closed')), 'folder', /cannot be read and written/);
  },
);

test('what the administrator signs in with is a name without spaces', () => {
  for (const name of ['admin', 'peter.vrenken', 'Ada-1']) {
    assert.ok(ADMIN_NAME.valid(name), name);
  }
  for (const name of ['', 'two words', 'tab\tbed', 'x'.repeat(65)]) {
    assert.ok(!ADMIN_NAME.valid(name), name);
  }
});

test('the set-up makes the administrator and the data folder together, and a later start finds both', async () => {
  const folders = await home();
  const setUp = await open(folders);
  assert.equal(setUp.state, 'set-up');
  assert.ok(!setUp.ready);
  assert.equal(setUp.offered, join(folders.data, 'data'));

  /* what is refused leaves the program as it was: no administrator, no folder, no file */
  await refused(setUp.setUp('two words', 'a password', setUp.offered), 'incomplete', /without spaces/);
  await refused(setUp.setUp('admin', '', setUp.offered), 'incomplete', /Enter a password/);
  await writeFile(join(folders.home, 'a-file'), 'x');
  await refused(setUp.setUp('admin', 'a password', join(folders.home, 'a-file')), 'folder', /is a file/);
  assert.equal(setUp.state, 'set-up');
  assert.deepEqual(await readdir(folders.data).catch(() => []), []);

  const data = join(folders.home, 'chosen');
  const account = await setUp.setUp('admin', 'a password', data);
  assert.equal(account.name, 'admin');
  assert.equal(setUp.state, 'ready');
  assert.equal(setUp.dataFolder, data);
  /* the data folder is a folder whose root says it is one, with an id of its own */
  assert.match(
    await readFile(join(data, '.adp'), 'utf8'),
    /^# .*\nid: [0-9a-z]{25}\nname: "Administration"\nkind: adp\/admin-portal@0\.0\.1\nchildren:\n {2}- \{ id: [0-9a-z]{25}, folder: users \}\n$/,
  );
  /* what authenticates is in the system's folder, and nothing of it in the data folder (research R3) */
  assert.deepEqual((await readdir(folders.data)).sort(), ['admin', 'admin.yaml']);
  assert.deepEqual((await readdir(data)).sort(), ['.adp', '.git', '.gitattributes', '.gitignore', 'users']);
  assert.doesNotMatch(await readFile(join(folders.data, 'admin', 'accounts.yaml'), 'utf8'), /a password/);
  /* a second set-up is refused */
  await refused(setUp.setUp('other', 'a password', data), 'done', /set up already/);
  assert.ok(await setUp.accounts.check('admin', 'a password'));

  const again = await open(folders);
  assert.equal(again.state, 'ready');
  assert.equal(again.dataFolder, data);
  assert.ok(await again.accounts.check('admin', 'a password'));
});

test('a data folder that is gone closes the user portal until another is named', async () => {
  const folders = await home();
  const data = join(folders.home, 'chosen');
  await (await open(folders)).setUp('admin', 'a password', data);
  await rm(data, { recursive: true });

  const setUp = await open(folders);
  assert.equal(setUp.state, 'folder');
  assert.ok(!setUp.ready);
  assert.match(setUp.folderProblem, /no data folder any more/);
  await refused(
    setUp.chooseFolder(join(folders.home, 'chosen', '..', 'a-file-that-is-not-there', '\0')),
    'folder',
    /./,
  );
  const other = join(folders.home, 'other');
  await setUp.chooseFolder(other);
  assert.equal(setUp.state, 'ready');
  assert.equal(setUp.dataFolder, other);
  assert.equal((await open(folders)).dataFolder, other);
  /* with a data folder that can be used there is nothing to choose */
  await refused(setUp.chooseFolder(other), 'done', /can be used/);
});
