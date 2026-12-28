/* Saving text in a real workspace (FR-017, FR-018, FR-020, FR-022, SC-004; research R9, R10): a save changes the file
   on disk and only what was edited in it, is refused over a file that changed since it was read, with neither text
   lost, and is what Undo takes back. A file an error disables is not saved, unless the error is repaired in its own
   text. */
import { nth, present } from '../../src/core/platform/present';
import './no-git';
import assert from 'node:assert/strict';
import { chmod, readFile, stat, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fromBinary } from '@bufbuild/protobuf';
import { Content, ContentChangesSchema } from '../../src/core/storage/gen/adp/storage/v1/content_pb';
import { History, HistorySnapshotSchema } from '../../src/core/storage/gen/adp/storage/v1/history_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { Solution } from '../../src/core/storage/gen/adp/storage/v1/solution_pb';
import { Status } from '../../src/core/storage/gen/adp/storage/v1/status_pb';
import * as text from '../../src/core/service/workspace/files/text';
import { adp, commit, moments, tempFolder, write } from './on-disk';
import { account, program, SILENT, told, type Page } from './program';
import { hierarchy, refused } from './support';

const MD = 'kind: adp/document-markdown@0.0.1';
const PICTURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0xff]);
const CONFLICT = '<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> theirs\n';
const WINDOWS = '# Windows\r\nfirst\r\nsecond\r\nthird\r\n';
const FILES: Record<string, string | Uint8Array> = {
  '.adp': adp('root0000', 'Shop', 'structure-solution', [
    'id: docs0000, folder: docs',
    'id: twic0000, folder: twice',
    `id: note0000, file: notes.md, name: "Notes", ${MD}`,
    `id: wind0000, file: windows.md, name: "Windows", ${MD}`,
    `id: merg0000, file: merged.md, name: "Merged", ${MD}`,
    `id: pict0000, file: picture.md, name: "Picture", ${MD}`,
  ]),
  '.gitignore': '.user.adp\npreview.cache\n',
  '.gitattributes': '.adp text eol=lf merge=union\n',
  'notes.md': '# Notes\nfirst\nsecond\n',
  'windows.md': WINDOWS,
  'merged.md': '# Merged\n' + CONFLICT,
  'picture.md': PICTURE,
  'readme.txt': 'beside the items\n',
  'docs/.adp': adp('docs0000', 'Docs', 'structure-area', [`id: guid0000, file: guide.md, name: "Guide", ${MD}`]),
  'docs/guide.md': '# Guide\n',
  /* an id two elements carry: both are disabled, and so are the two settings files */
  'twice/.adp': adp('twic0000', 'Twice', 'structure-group', [
    `id: same0000, file: one.md, name: "One", ${MD}`,
    'id: more0000, folder: more',
  ]),
  'twice/one.md': '# One\n',
  'twice/more/.adp': adp('more0000', 'More', 'structure-group', [`id: same0000, file: two.md, name: "Two", ${MD}`]),
  'twice/more/two.md': '# Two\n',
};

async function shop(files = FILES) {
  const folder = join(await tempFolder('write'), 'shop');
  await write(folder, files);
  const git = commit(folder);
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const open = async (name: string, email: string): Promise<{ page: Page; projectId: string }> => {
    const page = await account(workspace, name, email);
    const projectId = present((await page.wire.call(Projects.method.add, { folder })).project, 'its project').id;
    await page.wire.call(Projects.method.open, { projectId });
    await hierarchy(page.wire, projectId);
    return { page, projectId };
  };
  const { page, projectId } = await open('Dana Lee', 'dana@example.test');
  const read = (itemId: string) => page.wire.call(Content.method.read, { projectId, itemId });
  /* a text that a person typed, as the page saves it (a Markdown document is written by its tool otherwise) */
  const save = (itemId: string, baseVersion: string, written: string) =>
    page.wire.call(Content.method.write, { projectId, itemId, baseVersion, text: written, typed: true });
  const file = (ownerId: string, path: string) => page.wire.call(Content.method.readFile, { projectId, ownerId, path });
  const saveFile = (ownerId: string, path: string, baseVersion: string, written: string) =>
    page.wire.call(Content.method.writeFile, { projectId, ownerId, path, baseVersion, text: written });
  const onDisk = (path: string): Promise<Buffer> => readFile(join(folder, path));
  const history = async (of: Page = page) => {
    const read = await of.wire.call(History.method.read, { projectId });
    return [read.undoLabel, read.redoLabel, read.entries.map(entry => entry.label + (entry.undone ? ' (undone)' : ''))];
  };
  return { folder, git, workspace, page, projectId, open, read, save, file, saveFile, onDisk, history };
}
const staleTold = (page: Page, from: number): string[] =>
  told(page.events.slice(from), 'Content').flatMap(event => fromBinary(ContentChangesSchema, event.changes).stale);

test('a save changes the file on disk and only the line that was edited, and git sees that edit alone', async () => {
  const { git, page, open, read, save, onDisk, history } = await shop();
  const other = await open('Sam Ode', 'sam@example.test');
  const [mine, theirs] = [page.events.length, other.page.events.length];

  const before = await read('wind0000');
  assert.equal(before.text, '# Windows\nfirst\nsecond\nthird\n');
  const saved = await save('wind0000', before.version, '# Windows\nfirst\nSECOND\nthird\n');
  const bytes = await onDisk('windows.md');
  assert.equal(bytes.toString(), '# Windows\r\nfirst\r\nSECOND\r\nthird\r\n');
  /* the answer names the version of what is on disk now, which is what reading it again says */
  assert.equal(saved.version, text.versionOf(bytes));
  assert.equal((await read('wind0000')).version, saved.version);
  assert.equal(git('diff', '--numstat').trim(), '1\t1\twindows.md');
  assert.equal(git('status', '--porcelain').trim(), 'M windows.md');

  /* every window that has the project open is told that the document may read differently */
  assert.deepEqual(staleTold(page, mine), ['wind0000']);
  assert.deepEqual(staleTold(other.page, theirs), ['wind0000']);
  /* and it is a command of who saved it, and of nobody else */
  assert.deepEqual(await history(), ['Edit windows.md', '', ['Edit windows.md']]);
  assert.deepEqual(await history(other.page), ['', '', []]);
  const historyTold = (of: Page, from: number) =>
    told(of.events.slice(from), 'History').map(event => fromBinary(HistorySnapshotSchema, event.changes).undoLabel);
  assert.deepEqual(historyTold(page, mine), ['Edit windows.md']);
  assert.deepEqual(historyTold(other.page, theirs), []);
});

test('a text that is saved as the file is writes nothing, and is no command', async () => {
  const { folder, git, read, save, history } = await shop();
  const before = await moments(folder);
  for (const id of ['note0000', 'wind0000', 'guid0000']) {
    const document = await read(id);
    assert.equal((await save(id, document.version, document.text)).version, document.version);
  }
  assert.deepEqual(await moments(folder), before);
  assert.equal(git('status', '--porcelain'), '');
  assert.deepEqual(await history(), ['', '', []]);
});

test('a save over a file that changed since it was read is refused, and neither text is lost', async () => {
  const { folder, read, save, onDisk } = await shop();
  const mine = await read('note0000');
  /* somebody changes the file in another editor */
  await writeFile(join(folder, 'notes.md'), '# Notes\nfirst, as somebody else has it\nsecond\n');
  const error = await refused(save('note0000', mine.version, '# Notes\nfirst\nsecond, as I have it\n'));
  assert.equal(error.code, 'conflict');
  assert.equal(error.message, 'notes.md changed on disk since it was opened here. Nothing was written.');
  assert.equal((await onDisk('notes.md')).toString(), '# Notes\nfirst, as somebody else has it\nsecond\n');
  /* a writer that names no version, or the version of another file, is refused the same way */
  assert.equal((await refused(save('note0000', '', 'x\n'))).code, 'conflict');
  assert.equal((await refused(save('note0000', (await read('guid0000')).version, 'x\n'))).code, 'conflict');
  /* who reads it again and saves on what is there is written */
  const theirs = await read('note0000');
  await save('note0000', theirs.version, theirs.text + 'third\n');
  assert.equal((await onDisk('notes.md')).toString(), '# Notes\nfirst, as somebody else has it\nsecond\nthird\n');
});

test('a file beside the items is saved as text, a settings file among them, and what it says shows', async () => {
  const { page, projectId, file, saveFile, onDisk, git } = await shop();
  const beside = await file('root0000', 'readme.txt');
  const saved = await saveFile('root0000', 'readme.txt', beside.version, 'beside the items\nand changed\n');
  assert.equal((await onDisk('readme.txt')).toString(), 'beside the items\nand changed\n');
  assert.equal(saved.version, text.versionOf(await onDisk('readme.txt')));

  /* the settings of a level, as text: the name it gives the level is the name the hierarchy shows */
  const settings = await file('docs0000', '.adp');
  const from = page.events.length;
  await saveFile('docs0000', '.adp', settings.version, settings.text.replace('"Docs"', '"Documents"'));
  assert.equal(git('diff', '--numstat', '--', 'docs/.adp').trim(), '1\t1\tdocs/.adp');
  const items = (await hierarchy(page.wire, projectId)).items;
  assert.equal(items.find(item => item.id === 'docs0000')?.name, 'Documents');
  assert.equal(told(page.events.slice(from), 'Solution').length, 1);

  /* a file of an item that is a file holds none, a path that leaves the folder is refused, and so is a stale one */
  assert.equal((await refused(saveFile('note0000', 'x.txt', '', 'x'))).code, 'invalid');
  assert.equal((await refused(saveFile('root0000', '../outside.txt', '', 'x'))).code, 'outside');
  assert.equal((await refused(saveFile('root0000', 'readme.txt', beside.version, 'x'))).code, 'conflict');
  assert.equal((await refused(saveFile('root0000', 'nowhere.txt', '', 'x'))).code, 'gone');
});

test('a document and a file beside the items are saved as one command, which one Undo takes back (spec 120)', async () => {
  const { page, projectId, read, file, onDisk, history } = await shop();
  const several = (documents: object[]) =>
    page.wire.call(Content.method.writeSeveral, { projectId, label: 'Edit both', documents });
  const note = await read('note0000');
  const beside = await file('root0000', 'readme.txt');
  const saved = await several([
    { itemId: 'note0000', baseVersion: note.version, text: '# Notes\nfirst\nsecond\nthird\n' },
    { ownerId: 'root0000', path: 'readme.txt', baseVersion: beside.version, text: 'beside the items\nchanged\n' },
  ]);
  assert.equal((await onDisk('notes.md')).toString(), '# Notes\nfirst\nsecond\nthird\n');
  assert.equal((await onDisk('readme.txt')).toString(), 'beside the items\nchanged\n');
  assert.deepEqual(saved.versions, [
    text.versionOf(await onDisk('notes.md')),
    text.versionOf(await onDisk('readme.txt')),
  ]);
  assert.deepEqual(await history(), ['Edit both', '', ['Edit both']]);

  /* one Undo takes both back */
  await page.wire.call(History.method.undo, { projectId });
  assert.equal((await onDisk('notes.md')).toString(), '# Notes\nfirst\nsecond\n');
  assert.equal((await onDisk('readme.txt')).toString(), 'beside the items\n');

  /* a stale version of either writes neither */
  const again = await file('root0000', 'readme.txt');
  const error = await refused(
    several([
      { itemId: 'note0000', baseVersion: (await read('note0000')).version, text: '# Notes\nnot written\n' },
      { ownerId: 'root0000', path: 'readme.txt', baseVersion: beside.version + 'x', text: 'not written\n' },
    ]),
  );
  assert.equal(error.code, 'conflict');
  assert.equal((await onDisk('notes.md')).toString(), '# Notes\nfirst\nsecond\n');
  assert.equal((await onDisk('readme.txt')).toString(), again.text);

  /* a path that leaves the folder is refused, and a file named twice */
  assert.equal(
    (await refused(several([{ ownerId: 'root0000', path: '../outside.txt', baseVersion: '', text: 'x' }]))).code,
    'outside',
  );
  assert.equal(
    (
      await refused(
        several([
          { ownerId: 'root0000', path: 'notes.md', baseVersion: note.version, text: 'x' },
          { itemId: 'note0000', baseVersion: note.version, text: 'y' },
        ]),
      )
    ).code,
    'invalid',
  );
});

test('a file an error disables is not saved, unless the error is repaired in its own text', async () => {
  const { page, projectId, read, save, file, saveFile, onDisk } = await shop();
  const problems = async (): Promise<string[]> =>
    (await page.wire.call(Status.method.read, { projectId })).problems.map(problem => problem.code).sort();
  assert.deepEqual(await problems(), ['conflict', 'duplicate-id', 'unreadable-document']);

  /* a document whose id another element carries is disabled: it is read, said to be read-only, and not saved */
  await page.wire.call(Solution.method.expand, { projectId, itemId: 'twic0000' });
  const one = present(
    (await hierarchy(page.wire, projectId)).items.find(item => item.name === 'One'),
    'the value',
  );
  const disabled = await read(one.id);
  assert.deepEqual([disabled.readOnly, disabled.editable], [true, false]);
  const error = await refused(save(one.id, disabled.version, '# One, changed\n'));
  assert.equal(error.code, 'disabled');
  assert.match(error.message, /carry the same id/);
  assert.equal((await onDisk('twice/one.md')).toString(), '# One\n');
  /* a document that is not text is not saved as text */
  assert.deepEqual([(await read('pict0000')).readOnly, (await read('pict0000')).editable], [true, false]);
  assert.equal((await refused(save('pict0000', (await read('pict0000')).version, 'words\n'))).code, 'disabled');
  assert.deepEqual([...(await onDisk('picture.md'))], [...PICTURE]);

  /* a conflict is resolved in the file that holds it: it is not read-only, and saving it without the markers repairs it */
  const merged = await read('merg0000');
  assert.deepEqual([merged.readOnly, merged.editable], [true, true]);
  await save('merg0000', merged.version, '# Merged\nours and theirs\n');
  assert.deepEqual(await problems(), ['duplicate-id', 'unreadable-document']);

  /* the id is put right in the settings file that gives it, which is opened as text for that */
  const settings = await file('twic0000', 'more/.adp');
  assert.deepEqual([settings.readOnly, settings.editable], [true, true]);
  await saveFile('twic0000', 'more/.adp', settings.version, settings.text.replace('same0000', 'othr0000'));
  assert.deepEqual(await problems(), ['unreadable-document']);
  /* and the document it disabled is saved from then on */
  const enabled = await read(one.id);
  assert.deepEqual([enabled.readOnly, enabled.editable], [false, true]);
  await save(one.id, enabled.version, '# One, changed\n');
  assert.equal((await onDisk('twice/one.md')).toString(), '# One, changed\n');
});

test('what is no text is not saved as one, and a level has no document to save', async () => {
  const { folder, read, save, file, saveFile } = await shop();
  const outside = await tempFolder('outside');
  await write(outside, { 'secret.md': 'what is outside the project\n' });
  await symlink(join(outside, 'secret.md'), join(folder, 'away.txt'));
  const notes = await read('note0000');
  assert.equal((await refused(save('note0000', notes.version, 'a\0b'))).code, 'invalid');
  assert.equal((await refused(save('docs0000', '', 'x'))).code, 'invalid');
  assert.equal((await refused(save('nobody00', '', 'x'))).code, 'gone');
  /* a link that leads out of the project is not written through */
  const away = await file('root0000', 'away.txt');
  assert.equal((await refused(saveFile('root0000', 'away.txt', away.version, 'x'))).code, 'outside');
  assert.equal(await readFile(join(outside, 'secret.md'), 'utf8'), 'what is outside the project\n');
  /* a text that would be larger than what is opened is not written */
  const error = await refused(save('note0000', notes.version, 'a'.repeat(text.LARGEST + 1)));
  assert.equal(error.code, 'invalid');
  assert.equal((await stat(join(folder, 'notes.md'))).size, '# Notes\nfirst\nsecond\n'.length);
});

test('Undo takes a saved file back to what it was, Redo saves it again, and neither goes over what changed since', async () => {
  const { folder, page, projectId, open, read, save, onDisk, history } = await shop();
  const undo = (of: Page = page) => of.wire.call(History.method.undo, { projectId });
  const redo = (of: Page = page) => of.wire.call(History.method.redo, { projectId });
  assert.equal((await refused(undo())).code, 'nothing');
  assert.equal((await refused(redo())).code, 'nothing');

  /* a text that is saved twice in a row, as it is while somebody types, is one command */
  const first = await save('wind0000', (await read('wind0000')).version, '# Windows\nfirst\nSECOND\nthird\n');
  const second = await save('wind0000', first.version, '# Windows\nfirst\nSECOND\nthird\nfourth\n');
  assert.deepEqual(await history(), ['Edit windows.md', '', ['Edit windows.md']]);
  /* and a save of another file is another */
  await save('note0000', (await read('note0000')).version, '# Notes\n');
  assert.deepEqual(await history(), ['Edit notes.md', '', ['Edit windows.md', 'Edit notes.md']]);

  /* somebody else has nothing to take back of this */
  const other = await open('Sam Ode', 'sam@example.test');
  assert.equal((await refused(undo(other.page))).code, 'nothing');

  const from = page.events.length;
  assert.equal((await undo()).message, 'Undid: Edit notes.md');
  assert.equal((await onDisk('notes.md')).toString(), '# Notes\nfirst\nsecond\n');
  assert.deepEqual(staleTold(page, from), ['note0000']);
  assert.deepEqual(await history(), [
    'Edit windows.md',
    'Edit notes.md',
    ['Edit windows.md', 'Edit notes.md (undone)'],
  ]);
  assert.equal((await undo()).message, 'Undid: Edit windows.md');
  assert.equal((await onDisk('windows.md')).toString(), WINDOWS);
  assert.equal((await refused(undo())).code, 'nothing');

  /* done again in the order they were done in */
  assert.equal((await redo()).message, 'Redid: Edit windows.md');
  assert.equal((await onDisk('windows.md')).toString(), '# Windows\r\nfirst\r\nSECOND\r\nthird\r\nfourth\r\n');
  assert.equal((await read('wind0000')).version, second.version);
  assert.equal((await redo()).message, 'Redid: Edit notes.md');
  assert.equal((await onDisk('notes.md')).toString(), '# Notes\n');
  assert.equal((await refused(redo())).code, 'nothing');

  /* a file that changed since is not gone over: Undo says which file, and changes nothing */
  await writeFile(join(folder, 'notes.md'), '# Notes, as somebody else has them\n');
  const error = await refused(undo());
  assert.equal(error.code, 'changed');
  assert.equal(error.message, 'Edit notes.md cannot be taken back: notes.md changed since. Nothing was changed.');
  assert.equal((await onDisk('notes.md')).toString(), '# Notes, as somebody else has them\n');
  assert.deepEqual(await history(), ['Edit notes.md', '', ['Edit windows.md', 'Edit notes.md']]);

  /* a new command ends what could be done again */
  await writeFile(join(folder, 'notes.md'), '# Notes\n');
  await undo();
  await save('guid0000', (await read('guid0000')).version, '# Guide, changed\n');
  assert.deepEqual(await history(), ['Edit guide.md', '', ['Edit windows.md', 'Edit guide.md']]);
  /* only the last command is taken back by its name */
  const entries = (await page.wire.call(History.method.read, { projectId })).entries;
  assert.equal(
    (await refused(page.wire.call(History.method.undo, { projectId, entryId: nth(entries, 0).id }))).code,
    'later-changes',
  );
  await page.wire.call(History.method.undo, { projectId, entryId: nth(entries, 1).id });
  assert.equal((await onDisk('docs/guide.md')).toString(), '# Guide\n');
});

test('a file that is read-only on disk is read as one that is not written, a save of it is refused with the reason and writes nothing, and it is written once it is no longer read-only', async () => {
  const { folder, git, read, save, file, saveFile, onDisk, history } = await shop();
  const before = await read('note0000');
  assert.deepEqual([before.readOnly, before.editable], [false, true]);
  /* somebody marks the file as read-only, as `chmod a-w` and the Properties of a file on Windows do */
  await chmod(join(folder, 'notes.md'), 0o444);
  const fixed = await read('note0000');
  assert.deepEqual(
    [fixed.text, fixed.version, fixed.readOnly, fixed.editable],
    [before.text, before.version, true, false],
  );
  const error = await refused(save('note0000', fixed.version, '# Notes\nfirst\nsecond, as I have it\n'));
  assert.deepEqual([error.code, error.message], ['read-only', 'notes.md is read-only on disk. Nothing was written.']);
  assert.equal((await onDisk('notes.md')).toString(), '# Notes\nfirst\nsecond\n');
  assert.equal((await stat(join(folder, 'notes.md'))).mode & 0o777, 0o444);
  assert.equal(git('status', '--porcelain'), '');
  assert.deepEqual(await history(), ['', '', []]);
  /* the same holds for a file beside the items */
  await chmod(join(folder, 'readme.txt'), 0o444);
  const beside = await file('root0000', 'readme.txt');
  assert.deepEqual([beside.readOnly, beside.editable], [true, false]);
  assert.equal((await refused(saveFile('root0000', 'readme.txt', beside.version, 'another\n'))).code, 'read-only');
  assert.equal((await onDisk('readme.txt')).toString(), 'beside the items\n');
  /* and it is written once it can be */
  await chmod(join(folder, 'notes.md'), 0o644);
  const free = await read('note0000');
  assert.deepEqual([free.readOnly, free.editable], [false, true]);
  await save('note0000', free.version, '# Notes\nfirst\nsecond, as I have it\n');
  assert.equal((await onDisk('notes.md')).toString(), '# Notes\nfirst\nsecond, as I have it\n');
});
