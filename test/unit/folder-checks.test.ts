/* What a tool finds wrong in the files of an item that is a folder, taken together (etalii.adp spec 124,
   contracts/folder-checks.md): a test folder note, whose lines say what its check reads and finds
   (test/support/tools/test-folder-note/0.0.1/service/checks/folder.ts). */
// tag: real git
import '../support/with-test-tools';
import assert from 'node:assert/strict';
import { mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { Storage, type Problem } from '../../src/core/storage';
import { userTools } from '../../src/core/loader/set';
import type { FolderChecks } from '../../src/core/platform/service/statement';
import { present, nonEmpty } from '../../src/core/platform/present';
import { until } from '../support/real-files';
import { adp, commit, tempFolder, write } from './on-disk';
import { CODE, page, PASSWORD, program, SILENT } from './program';

const FILES: Record<string, string> = {
  '.adp': adp('root0000', 'Shop', 'structure-solution', [
    'id: note0001, folder: notes',
    'id: read0000, file: readme.md, name: "Read me", kind: adp/document-markdown@0.0.1',
  ]),
  '.gitignore': '.user.adp\nout/\n',
  '.gitattributes': '.adp text eol=lf merge=union\n',
  'readme.md': '# Read me\n',
  'shared/base.txt': 'Base\n',
  'notes/.adp': 'id: note0001\nname: "Notes"\nkind: adp/test-folder-note@0.0.1\n',
  'notes/notes.txt': 'A note\n',
};

/* a page that somebody is signed in on, with the project in its list */
async function listed(more: Record<string, string>) {
  const folder = join(await tempFolder('checked'), 'shop');
  await write(folder, { ...FILES, ...more });
  commit(folder);
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const storage = new Storage(page(workspace).wire);
  await storage.identity.load();
  await storage.identity.createAccount('Dana Lee', 'dana@example.test', PASSWORD, CODE.text, false);
  await Promise.all([storage.catalogue.load(), storage.projects.load()]);
  return { folder, workspace, storage, id: (await storage.projects.add(folder)).id };
}
/* a page with the project open, its notes as they are told now, and a change made in a terminal */
async function shop(more: Record<string, string> = {}) {
  const { folder, workspace, storage, id } = await listed(more);
  const project = await storage.open(id);
  const item = present(await project.solution.revealPath('notes'), 'notes');
  const checked = () => project.status.checked(item);
  const done = (what: string, is: () => boolean) => until(what, () => checked()?.state === 'checked' && is());
  const found = (): Problem[] =>
    project.status.problems.filter(
      one => nonEmpty(one.toolCode) ?? /note is wrong|holds none|could not be checked/.test(one.message),
    );
  const changed = (...paths: string[]) => workspace.opened.changed(project.info.id, paths);
  const typed = async (path: string, text: string): Promise<void> => {
    await mkdir(dirname(join(folder, path)), { recursive: true });
    await writeFile(join(folder, path), text);
    await changed(path);
  };
  const opened = present(await workspace.opened.known(project.info.id), 'the opened project');
  return { folder, workspace, project, item, checked, done, found, changed, typed, opened };
}
/* long enough for a check to start and end, where none is expected */
const aWhile = () => new Promise(go => setTimeout(go, 400));

/* runs a test with another check in place of the test folder note's */
async function withCheck<T>(check: (was: FolderChecks) => FolderChecks, run: () => Promise<T>): Promise<T> {
  const checks = present(userTools().folderChecks, 'folderChecks') as Record<string, FolderChecks>;
  const was = present(checks['test-folder-note'], 'test-folder-note');
  checks['test-folder-note'] = check(was);
  try {
    return await run();
  } finally {
    checks['test-folder-note'] = was;
  }
}

test('a finding is listed on the file it is in, at its place and with its code, and on the item where it is of none', async () => {
  const { done, found, checked, item } = await shop({ 'notes/notes.txt': 'A note\nsee more.txt\nwrong\nnone\n' });
  await done('The first check', () => found().length === 3);
  const [missing, wrong, none] = found();
  assert.deepEqual(
    [missing?.severity, missing?.message, missing?.toolCode, missing?.paths, missing?.line, missing?.column],
    ['error', 'more.txt is not there.', 'NOTE1', ['notes/notes.txt'], 2, 5],
  );
  assert.deepEqual(missing?.action, { label: 'Open as Text', path: 'notes/notes.txt' });
  assert.equal(missing.disables, false);
  assert.deepEqual([wrong?.severity, wrong?.line, wrong?.toolCode], ['warning', 3, undefined]);
  assert.deepEqual([none?.item.id, none?.paths, none?.action], [item.id, [], undefined]);
  assert.deepEqual(checked(), { state: 'checked', errors: 1, warnings: 2, missing: ['more.txt'], by: 'Notes 1.0' });
});

test('it is checked again when a file it read or tried to read changes, is added or is taken away, also outside the item', async () => {
  const { folder, done, found, changed, typed } = await shop({
    'notes/notes.txt': 'see ../shared/more.txt\nsee ../shared/base.txt\n',
  });
  const missing = () => found().map(one => one.message);
  await done('The first check', () => missing().join() === '../shared/more.txt is not there.');
  await typed('shared/more.txt', 'More\n');
  await done('The file that was missing', () => !missing().length);
  await rm(join(folder, 'shared/base.txt'));
  await changed('shared/base.txt');
  await done('The file that is gone', () => missing().join() === '../shared/base.txt is not there.');
  await typed('notes/deep/extra.txt', 'wrong\n');
  await done('The file that was added', () => missing().length === 2);
  await rm(join(folder, 'notes/deep'), { recursive: true });
  await changed('notes/deep');
  await done('The file that was taken away', () => missing().length === 1);
});

test('what git ignores is not listed and can be read, and its changes start no check', async () => {
  let runs = 0;
  const listed: string[][] = [];
  await withCheck(
    was => async folder => {
      runs++;
      listed.push([...(await folder.files())]);
      return was(folder);
    },
    async () => {
      const { done, found, typed } = await shop({
        'notes/notes.txt': 'see out/made.txt\nsee node_modules/one/a.txt\n',
      });
      await done('The first check', () => found().length === 2);
      await typed('notes/out/made.txt', 'wrong\n');
      await done('What was tried to be read', () => found().length === 1);
      await typed('notes/out/other.txt', 'wrong\n');
      const before = runs;
      await typed('notes/node_modules/one/a.txt', 'wrong\n');
      await typed('notes/out/more.txt', 'wrong\n');
      await aWhile();
      assert.equal(runs, before);
      /* what a package manager writes last says that the packages are there */
      await typed('notes/node_modules/.package-lock.json', '{}\n');
      await done('The packages', () => !found().length);
      assert.deepEqual(listed.at(-1), ['.adp', 'notes.txt']);
    },
  );
});

test('nothing outside the folders of the project is read, by .. or by a link that leads out', async () => {
  const outside = await tempFolder('outside');
  await writeFile(join(outside, 'secret.txt'), 'wrong\n');
  const { folder, done, found, typed } = await shop({ 'notes/notes.txt': 'see ../../../etc/hosts\n' });
  await done('The first check', () => found().length === 1);
  await symlink(outside, join(folder, 'notes', 'link'));
  await typed('notes/notes.txt', 'see link/secret.txt\nsee ../shared\n');
  await done(
    'The link',
    () =>
      found()
        .map(one => one.message)
        .join() === 'link/secret.txt is not there.',
  );
});

test('where a file really is, through links within the project, is said by its path from the item', async () => {
  const { folder, done, found, typed } = await shop();
  await symlink(join(folder, 'shared'), join(folder, 'notes', 'linked'));
  await symlink(await tempFolder('outside'), join(folder, 'notes', 'out'));
  await typed('notes/notes.txt', 'real linked/base.txt\nreal notes.txt\nreal out\nreal gone.txt\n');
  await done('The links', () => found().length === 4);
  assert.deepEqual(
    found()
      .map(one => one.message)
      .sort(),
    [
      'This note is wrong: ../shared/base.txt.',
      'This note is wrong: gone.txt.',
      'This note is wrong: notes.txt.',
      'This note is wrong: undefined.',
    ],
  );
});

test('opening the project waits for no check, and a newer change ends the one under way', async () => {
  const signals: AbortSignal[] = [];
  let go = (): void => undefined;
  const wait = new Promise<void>(free => (go = free));
  await withCheck(
    was => async folder => {
      signals.push(folder.signal);
      if (signals.length === 1) {
        await wait;
      }
      return was(folder);
    },
    async () => {
      const { checked, done, found, typed } = await shop();
      await until('The check to start', () => checked()?.state === 'checking');
      await typed('notes/notes.txt', 'wrong\n');
      assert.equal(signals[0]?.aborted, true);
      assert.equal(checked()?.state, 'waiting');
      go();
      await done('The newer check', () => found().length === 1);
      /* the watcher of the folder tells of the same write too, which is one check more where it does so late */
      assert.ok(signals.length === 2 || (signals.length === 3 && signals[1]?.aborted), String(signals.length));
    },
  );
});

test('nothing is checked before somebody asks what is wrong in the project', async () => {
  const { workspace, storage, id } = await listed({ 'notes/notes.txt': 'wrong\n' });
  await storage.projects.open(id);
  const { disk, checks } = present(await workspace.opened.known(id), 'the opened project');
  await disk.whole(true);
  await workspace.opened.changed(id, ['notes/notes.txt']);
  await aWhile();
  assert.deepEqual(checks.states(), []);
  const { status } = await storage.open(id);
  await until('The check', () => status.problems.some(one => one.message.includes('note is wrong')));
});

test('a check that fails is one warning of the item, and the next one is as any other', async () => {
  const { checked, done, found, typed, item } = await shop({ 'notes/notes.txt': 'throw\n' });
  await until('The failure', () => checked()?.state === 'failed');
  assert.deepEqual(
    found().map(one => [one.severity, one.message, one.item.id]),
    [['warning', 'It could not be checked: the notes threw', item.id]],
  );
  await typed('notes/notes.txt', 'A note\n');
  await done('The next check', () => !found().length);
});

test('a setting that says nothing is checked takes the findings away, and the item is checked again on being asked', async () => {
  const { checked, done, found, opened, changed } = await shop({ 'notes/notes.txt': 'wrong\n' });
  await done('The first check', () => found().length === 1);
  opened.disk.useToolSettings({ 'toolSettings.test-folder-note.check': 'false' });
  await changed();
  await until('The check to be off', () => checked()?.state === 'off');
  assert.equal(found().length, 0);
  opened.disk.useToolSettings({});
  await changed();
  await done('The check to be on', () => found().length === 1);
  opened.checks.checkAgain('note0001');
  assert.equal(opened.checks.states()[0]?.state, 'waiting');
  await done('The check that was asked for', () => found().length === 1);
});

test('an item that is gone is checked no more, and neither is a project that is closed', async () => {
  const { folder, done, found, changed, project, opened } = await shop({ 'notes/notes.txt': 'wrong\n' });
  await done('The first check', () => found().length === 1);
  await writeFile(join(folder, '.adp'), adp('root0000', 'Shop', 'structure-solution', []));
  await rm(join(folder, 'notes'), { recursive: true });
  await changed('.adp', 'notes');
  await until('The item to be gone', () => !opened.checks.states().length);
  assert.equal(
    project.status.problems.some(one => one.message.includes('note is wrong')),
    false,
  );
  opened.stop();
  opened.checks.changed(['notes/notes.txt']);
  assert.deepEqual(opened.checks.states(), []);
});
