/* Changing the hierarchy of a real workspace (FR-009, FR-017, FR-019, FR-021, FR-022, FR-025, SC-004; research R7,
   R10): an add, a rename, a move, a delete and an icon change the files and the .adp of the folder together. A new
   entry is the last line and no other line is rewritten; an element keeps its id through a rename and a move, which
   git sees as one rename; an .adp is not written where nothing in it changed; and Undo takes each back. */
import './no-git';
import '../support/with-test-tools';
import assert from 'node:assert/strict';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fromBinary } from '@bufbuild/protobuf';
import { History } from '../../src/core/storage/gen/adp/storage/v1/history_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { Solution, SolutionChangesSchema } from '../../src/core/storage/gen/adp/storage/v1/solution_pb';
import { shortGuidOf } from '../../src/core/storage/ids';
import { starter as newFolderNote } from '../support/tools/test-folder-note/disk/starter';
import { adp, commit, gitIn, moments, tempFolder, write } from './on-disk';
import { account, program, SILENT, told, type Page } from './program';
import { hierarchy, refused } from './support';
import { entryKeysFrom } from '../../src/core/disk/entry-keys';

const MD = 'kind: adp/document-markdown@0.0.1';
const HEADER = '# Shared settings of this folder. Committed with the project.\n';
const CONFLICT = '<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> theirs\n';
const ROOT = adp(
  'root0000',
  'Shop',
  'structure-solution',
  [
    'id: docs0000, folder: docs',
    'id: side0000, folder: side',
    `id: note0000, file: notes.md, name: "Notes", ${MD}`,
    `id: givn0000, file: given.md, name: "Given name", ${MD}`,
    `id: read0000, file: "Read Me.md", name: "Read Me", ${MD}`,
  ],
  [],
  [
    'place: docs0000, x: 10, y: 20',
    'place: note0000, x: 30, y: 40',
    'from: note0000, to: docs0000',
    'from: docs0000, to: side0000',
  ],
);
const DOCS = adp(
  'docs0000',
  'Docs',
  'structure-area',
  [`id: guid0000, file: guide.md, name: "Guide", ${MD}`, 'id: deep0000, folder: deep'],
  ['accepts: [adp/document-markdown, adp/structure-group, adp/data-pipeline]'],
);
const SIDE = adp('side0000', 'Side', 'structure-group', [`id: memo0000, file: memo.md, name: "Memo", ${MD}`]);
const FILES: Record<string, string> = {
  '.adp': ROOT,
  '.user.adp': 'canvas:\n  - { place: note0000, x: 1, y: 2 }\n  - { place: docs0000, x: 3, y: 4 }\n',
  '.gitignore': '.user.adp\npreview.cache\n',
  '.gitattributes': '.adp text eol=lf merge=union\n',
  'notes.md': '# Notes\n',
  'given.md': '# Given\n',
  'Read Me.md': '# Read me\n',
  'docs/.adp': DOCS,
  'docs/guide.md': '# Guide\n',
  /* a file and a folder nobody entered: each is an element all the same */
  'docs/fresh.md': '# Fresh\n',
  'docs/unlisted/.adp': adp('unli0000', 'Unlisted', 'structure-group'),
  'docs/deep/.adp': adp('deep0000', 'Deep', 'structure-group', [`id: innr0000, file: inner.md, name: "Inner", ${MD}`]),
  'docs/deep/inner.md': '# Inner\n',
  'side/.adp': SIDE,
  'side/memo.md': '# Memo\n',
};
const FRESH = shortGuidOf('docs/fresh.md');

async function shop(files: Record<string, string> = FILES) {
  const folder = join(await tempFolder('hierarchy'), 'shop');
  await write(folder, files);
  const git = commit(folder);
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const open = async (name: string, email: string): Promise<{ page: Page; projectId: string }> => {
    const page = await account(workspace, name, email);
    const projectId = (await page.wire.call(Projects.method.add, { folder })).project!.id;
    await page.wire.call(Projects.method.open, { projectId });
    await hierarchy(page.wire, projectId);
    return { page, projectId };
  };
  const { page, projectId } = await open('Dana Lee', 'dana@example.test');
  const call = page.wire.call.bind(page.wire);
  const onDisk = (path: string): Promise<string> => readFile(join(folder, path), 'utf8');
  const there = (path: string): Promise<boolean> =>
    stat(join(folder, path)).then(
      () => true,
      () => false,
    );
  /* every item but the root as "path | name | id", in the order of the hierarchy */
  const items = async (): Promise<string[]> =>
    (await hierarchy(page.wire, projectId)).items.slice(1).map(item => `${item.path} | ${item.name} | ${item.id}`);
  /* what git says changed once everything is staged, so that a rename shows as one */
  const staged = (): string[] => {
    git('add', '--all');
    const lines = git('status', '--porcelain').split('\n').filter(Boolean).sort();
    git('reset', '--quiet');
    return lines;
  };
  /* the lines git diff takes away from a file and adds to it */
  const lines = (path: string): string[] =>
    git('diff', '--', path)
      .split('\n')
      .filter(line => /^[-+]/.test(line) && !/^(---|\+\+\+) /.test(line));
  const history = async (): Promise<[string, string, string[]]> => {
    const read = await call(History.method.read, { projectId });
    return [read.undoLabel, read.redoLabel, read.entries.map(entry => entry.label + (entry.undone ? ' (undone)' : ''))];
  };
  const undo = () => call(History.method.undo, { projectId });
  const redo = () => call(History.method.redo, { projectId });
  const add = (parentId: string, kind: string, folder = '') =>
    call(Solution.method.add, { projectId, parentId, kind, folder });
  const rename = (itemId: string, name: string) => call(Solution.method.rename, { projectId, itemId, name });
  const remove = (itemId: string, id?: string) =>
    call(Solution.method.delete, { projectId, itemId }, id ? { id } : undefined);
  const move = (itemId: string, parentId: string, beforeId = '') =>
    call(Solution.method.move, { projectId, itemId, parentId, beforeId });
  const setIcon = (itemId: string, icon: string) => call(Solution.method.setIcon, { projectId, itemId, icon });
  const setColour = (itemId: string, colour: string) => call(Solution.method.setColour, { projectId, itemId, colour });
  const setAccepts = (itemId: string, accepts: string[]) =>
    call(Solution.method.setAccepts, { projectId, itemId, accepts });
  return {
    folder,
    git,
    workspace,
    page,
    projectId,
    open,
    onDisk,
    there,
    items,
    staged,
    lines,
    history,
    undo,
    redo,
    add,
    rename,
    remove,
    move,
    setIcon,
    setColour,
    setAccepts,
  };
}
/* the names of the items a page was told are new or another since a moment, and how many it was told are gone */
const toldOf = (page: Page, from: number): { upserted: string[]; removed: number }[] =>
  told(page.events.slice(from), 'Solution').map(event => {
    const changes = fromBinary(SolutionChangesSchema, event.changes);
    return { upserted: changes.upserted.map(item => item.name).sort(), removed: changes.removed.length };
  });
const entry = (id: string, file: string, name: string, more = ''): string =>
  `  - { id: ${id}, file: ${file}, name: "${name}", ${MD}${more} }`;

test('Add makes the file of a new item and enters it as the last line of its level, and no other line is rewritten', async () => {
  const { git, page, projectId, open, onDisk, there, items, lines, staged, history, add, undo, redo } = await shop();
  const other = await open('Sam Ode', 'sam@example.test');
  /* one window has the level open, the other only the one above it */
  await page.wire.call(Solution.method.expand, { projectId, itemId: 'side0000' });
  const [mine, theirs] = [page.events.length, other.page.events.length];

  const made = await add('side0000', 'doc');
  assert.match(made.itemId, /^[0-9a-z]{25}$/);
  assert.equal(await onDisk('side/new-markdown-document.md'), '# New Markdown document\n\nStart writing here.\n');
  assert.equal(
    await onDisk('side/.adp'),
    SIDE + entry(made.itemId, 'new-markdown-document.md', 'New Markdown document') + '\n',
  );
  assert.deepEqual(lines('side/.adp'), ['+' + entry(made.itemId, 'new-markdown-document.md', 'New Markdown document')]);
  assert.deepEqual(staged(), ['A  side/new-markdown-document.md', 'M  side/.adp']);
  assert.ok((await items()).includes(`side/new-markdown-document.md | New Markdown document | ${made.itemId}`));
  /* every window that has the project open is told, before the call is answered */
  assert.deepEqual(toldOf(page, mine), [{ upserted: ['New Markdown document', 'Side'], removed: 0 }]);
  assert.deepEqual(toldOf(other.page, theirs), [{ upserted: ['Side'], removed: 0 }]);
  assert.deepEqual(await history(), ['Add New Markdown document', '', ['Add New Markdown document']]);

  /* another of the same kind gets another name, and another name on disk */
  const second = await add('side0000', 'doc');
  assert.ok(await there('side/new-markdown-document-2.md'));
  assert.deepEqual(lines('side/.adp'), [
    '+' + entry(made.itemId, 'new-markdown-document.md', 'New Markdown document'),
    '+' + entry(second.itemId, 'new-markdown-document-2.md', 'New Markdown document 2'),
  ]);

  /* Undo takes the last one back, and the files are as they were before it; Redo makes it again under the id it had */
  await undo();
  assert.equal(await there('side/new-markdown-document-2.md'), false);
  assert.deepEqual(lines('side/.adp'), ['+' + entry(made.itemId, 'new-markdown-document.md', 'New Markdown document')]);
  await redo();
  assert.ok((await items()).includes(`side/new-markdown-document-2.md | New Markdown document 2 | ${second.itemId}`));
  await undo();
  await undo();
  assert.equal(git('status', '--porcelain'), '');
  assert.deepEqual(await history(), [
    '',
    'Add New Markdown document',
    ['Add New Markdown document (undone)', 'Add New Markdown document 2 (undone)'],
  ]);
});

test('a new document named for the first time starts with its name, and one that was changed keeps its words', async () => {
  const { onDisk, add, rename, undo } = await shop();
  const made = await add('side0000', 'doc');
  await rename(made.itemId, 'Meeting notes');
  assert.equal(await onDisk('side/meeting-notes.md'), '# Meeting notes\n\nStart writing here.\n');
  /* Undo gives it back the name and the heading it was made with */
  await undo();
  assert.equal(await onDisk('side/new-markdown-document.md'), '# New Markdown document\n\nStart writing here.\n');
  /* an HTML document says its name in its title and its heading */
  const page = await add('side0000', 'htmldoc');
  await rename(page.itemId, 'Status page');
  const html = await onDisk('side/status-page.html');
  assert.ok(html.includes('<title>Status page</title>') && html.includes('<h1>Status page</h1>'), html);
  /* a document of the same kind that holds anything else is not touched */
  await rename('memo0000', 'Memo of today');
  assert.equal(await onDisk('side/memo-of-today.md'), FILES['side/memo.md']);
});

test('Add makes a folder with an .adp of its own for a level and for a kind that is kept as files, and enters what nobody entered', async () => {
  const { onDisk, items, lines, add } = await shop();

  /* a group takes what its level takes; the level has a file and a folder nobody entered, which are entered with it,
     in the order they show in and before the new one */
  const group = await add('docs0000', 'group');
  assert.equal(
    await onDisk('docs/new-group/.adp'),
    `${HEADER}id: ${group.itemId}\nname: "New group"\nkind: adp/structure-group@0.0.1\naccepts: [adp/document-markdown, adp/structure-group, adp/data-pipeline]\n`,
  );
  assert.deepEqual(lines('docs/.adp'), [
    '+  - { id: unli0000, folder: unlisted }',
    '+' + entry(FRESH, 'fresh.md', 'fresh'),
    `+  - { id: ${group.itemId}, folder: new-group }`,
  ]);
  assert.deepEqual(
    (await items()).filter(item => item.startsWith('docs/') && item.split('/').length === 2),
    [
      'docs/guide.md | Guide | guid0000',
      'docs/deep | Deep | deep0000',
      'docs/unlisted | Unlisted | unli0000',
      `docs/fresh.md | fresh | ${FRESH}`,
      `docs/new-group | New group | ${group.itemId}`,
    ],
  );

  /* a kind that is kept as the files of a folder gets each of them */
  const pipeline = await add('docs0000', 'pipeline');
  assert.equal(
    await onDisk('docs/new-data-pipeline/.adp'),
    `${HEADER}id: ${pipeline.itemId}\nname: "New data pipeline"\nkind: adp/data-pipeline@0.0.1\n`,
  );
  for (const file of ['pipeline.did', 'mapping.yaml', 'transform.sql'])
    assert.equal(await onDisk(`docs/new-data-pipeline/${file}`), '');
  assert.equal(lines('docs/.adp').at(-1), `+  - { id: ${pipeline.itemId}, folder: new-data-pipeline }`);
  /* a kind with a document of its own starts with what its tool starts a new one with */
  const map = await add('docs0000', 'mindmap');
  assert.match(
    await onDisk('docs/new-mind-map.mm'),
    /^\{\n {2}"root": \{\n {4}"id": "[0-9a-z]{12}",\n {4}"text": "New mind map",[^]*\n\}\n$/,
  );
  assert.ok((await items()).includes(`docs/new-mind-map.mm | New mind map | ${map.itemId}`));
});

/* a document that is the files of a folder (a test folder note, test/support/tools/): its .adp and its notes.txt */
const landing = (name: string, more = ''): string =>
  `${HEADER}id: note0001\nname: "${name}"\nkind: adp/test-folder-note@0.0.1\n${more}`;
const LANDING_NOTES = 'Header\nFooter\n';
const STARTED = newFolderNote().notes.join('\n') + '\n';

test('Add makes a document that is the files of a folder in the form: its .adp, and its files as its tool starts them', async () => {
  const { onDisk, items, add, lines } = await shop();
  const note = await add('docs0000', 'testfoldernote');
  assert.equal(
    await onDisk('docs/new-test-folder-note/.adp'),
    `${HEADER}id: ${note.itemId}\nname: "New test folder note"\nkind: adp/test-folder-note@0.0.1\n`,
  );
  assert.equal(await onDisk('docs/new-test-folder-note/notes.txt'), STARTED);
  assert.equal(lines('docs/.adp').at(-1), `+  - { id: ${note.itemId}, folder: new-test-folder-note }`);
  assert.ok((await items()).includes(`docs/new-test-folder-note | New test folder note | ${note.itemId}`));
});

test('a rename, an icon, a move and a delete of a document that is the files of a folder work as for every folder, and leave its files as they are', async () => {
  const withNote = adp(
    'docs0000',
    'Docs',
    'structure-area',
    [
      `id: guid0000, file: guide.md, name: "Guide", ${MD}`,
      'id: deep0000, folder: deep',
      'id: note0001, folder: landing',
    ],
    ['accepts: [adp/document-markdown, adp/structure-group, adp/data-pipeline]'],
  );
  const { onDisk, there, items, rename, setIcon, move, remove, undo } = await shop({
    ...FILES,
    'docs/.adp': withNote,
    'side/.adp': adp(
      'side0000',
      'Side',
      'structure-group',
      [],
      ['accepts: [adp/document-markdown, adp/test-folder-note]'],
    ),
    'docs/landing/.adp': landing('Landing'),
    'docs/landing/notes.txt': LANDING_NOTES,
  });
  assert.ok((await items()).includes('docs/landing | Landing | note0001'));

  await rename('note0001', 'Start');
  assert.equal(await onDisk('docs/start/.adp'), landing('Start'));
  await setIcon('note0001', 'globe');
  assert.equal(await onDisk('docs/start/.adp'), landing('Start', 'icon: globe\n'));
  await move('note0001', 'side0000');
  assert.equal(await onDisk('side/start/.adp'), landing('Start', 'icon: globe\n'));
  /* its file is what it was: nothing of the document is written but its .adp */
  assert.equal(await onDisk('side/start/notes.txt'), LANDING_NOTES);
  assert.ok((await items()).includes('side/start | Start | note0001'));

  await remove('note0001');
  assert.equal(await there('side/start'), false);
  await undo();
  assert.equal(await onDisk('side/start/.adp'), landing('Start', 'icon: globe\n'));
  assert.equal(await onDisk('side/start/notes.txt'), LANDING_NOTES);
});

test('a file nobody entered at the path of one that was entered and moved is entered under an id of its own', async () => {
  const { folder, workspace, projectId, onDisk, items, add, move } = await shop();
  const ids = (settings: string): string[] => [...settings.matchAll(/^ {2}- \{ id: (\w+),/gm)].map(found => found[1]);

  /* the file is entered under the id made from its path, and keeps it where it is moved to */
  await add('docs0000', 'group');
  await move(FRESH, 'side0000');
  assert.ok(ids(await onDisk('side/.adp')).includes(FRESH));
  /* another file comes to the path the id was made from */
  await writeFile(join(folder, 'docs', 'fresh.md'), '# Another\n');
  await workspace.opened.changed(projectId, ['docs/fresh.md']);
  const shown = (await items()).filter(item => item.endsWith('/fresh.md | fresh | ' + FRESH));
  assert.deepEqual(shown, [`side/fresh.md | fresh | ${FRESH}`]);

  /* the next change of its level enters it, under an id nothing else has */
  await add('docs0000', 'doc');
  const entered = [...ids(await onDisk('docs/.adp')), ...ids(await onDisk('side/.adp')), ...ids(await onDisk('.adp'))];
  assert.equal(new Set(entered).size, entered.length, `An id is entered twice: ${entered.join(', ')}`);
  const fresh = (await items()).filter(item => item.includes('/fresh.md | fresh | '));
  assert.equal(fresh.length, 2);
  assert.match(await onDisk('docs/.adp'), /file: fresh\.md/);

  /* and so is a third, after the second was moved as well */
  const second = fresh.find(item => item.startsWith('docs/'))!.split(' | ')[2];
  await move(second, 'deep0000');
  await writeFile(join(folder, 'docs', 'fresh.md'), '# A third\n');
  await workspace.opened.changed(projectId, ['docs/fresh.md']);
  await add('docs0000', 'doc');
  const all = ['docs/.adp', 'side/.adp', 'docs/deep/.adp', '.adp'];
  const now = (await Promise.all(all.map(onDisk))).flatMap(ids);
  assert.equal(new Set(now).size, now.length, `An id is entered twice: ${now.join(', ')}`);
  assert.equal((await items()).filter(item => item.includes('/fresh.md | fresh | ')).length, 3);
});

test('Add of a plain folder makes it a group: its .adp is written in it, it keeps its name and its files, and Undo takes it back', async () => {
  const { onDisk, there, items, lines, add, undo, history } = await shop({
    ...FILES,
    'docs/Plain Notes/memo.md': '# Memo\n',
    'docs/Plain Notes/more/deeper.md': '# Deeper\n',
  });
  const group = await add('docs0000', 'group', 'Plain Notes');
  assert.equal(
    await onDisk('docs/Plain Notes/.adp'),
    `${HEADER}id: ${group.itemId}\nname: "Plain Notes"\nkind: adp/structure-group@0.0.1\naccepts: [adp/document-markdown, adp/structure-group, adp/data-pipeline]\n`,
  );
  assert.equal(lines('docs/.adp').at(-1), `+  - { id: ${group.itemId}, folder: "Plain Notes" }`);
  assert.ok((await items()).includes(`docs/Plain Notes | Plain Notes | ${group.itemId}`));
  /* what the folder holds stays where it is, and is read as what the new level holds */
  assert.equal(await onDisk('docs/Plain Notes/memo.md'), '# Memo\n');
  assert.ok((await items()).some(item => item.startsWith('docs/Plain Notes/memo.md | ')));
  assert.deepEqual((await history())[0], 'Convert Plain Notes to group');

  await undo();
  assert.equal(await there('docs/Plain Notes/.adp'), false);
  assert.equal(await onDisk('docs/Plain Notes/memo.md'), '# Memo\n');
  assert.ok(!(await items()).some(item => item.endsWith(group.itemId)));
});

test('Add of a plain folder is refused for a kind that is no group, for a folder that is an element already, and for one that is not there', async () => {
  const { git, add, history } = await shop({ ...FILES, 'docs/plain/memo.md': '# Memo\n' });
  const pipeline = await refused(add('docs0000', 'pipeline', 'plain'));
  assert.deepEqual([pipeline.code, pipeline.message], ['invalid', 'A folder cannot be converted to data pipeline.']);
  for (const folder of ['unlisted', 'deep', 'nothing', '../side', '..'])
    assert.equal((await refused(add('docs0000', 'group', folder))).code, 'invalid', folder);
  assert.equal(git('status', '--porcelain'), '');
  assert.deepEqual(await history(), ['', '', []]);
});

test('Add is refused for a kind nobody knows, in what holds no items, and for what is no item of a level', async () => {
  const { git, add, history } = await shop();
  assert.equal((await refused(add('docs0000', 'nothing'))).code, 'unknown-kind');
  const file = await refused(add('note0000', 'doc'));
  assert.deepEqual([file.code, file.message], ['invalid', 'Notes does not hold items.']);
  for (const kind of ['solution', 'link', 'file']) assert.equal((await refused(add('docs0000', kind))).code, 'invalid');
  assert.equal((await refused(add('gone0000', 'doc'))).code, 'gone');
  assert.equal(git('status', '--porcelain'), '');
  assert.deepEqual(await history(), ['', '', []]);
});

test('Rename gives an item another name and its file a name made from it, under the id it had, and git sees one rename', async () => {
  const { git, onDisk, there, items, lines, staged, history, rename, undo, redo } = await shop();

  await rename('memo0000', 'Meeting notes');
  assert.equal(await onDisk('side/meeting-notes.md'), '# Memo\n');
  assert.equal(await there('side/memo.md'), false);
  assert.deepEqual(lines('side/.adp'), [
    '-' + entry('memo0000', 'memo.md', 'Memo'),
    '+' + entry('memo0000', 'meeting-notes.md', 'Meeting notes'),
  ]);
  assert.deepEqual(staged(), ['M  side/.adp', 'R  side/memo.md -> side/meeting-notes.md']);
  assert.ok((await items()).includes('side/meeting-notes.md | Meeting notes | memo0000'));
  assert.deepEqual(await history(), ['Rename Memo to Meeting notes', '', ['Rename Memo to Meeting notes']]);
  await undo();
  assert.equal(git('status', '--porcelain'), '');
  assert.ok((await items()).includes('side/memo.md | Memo | memo0000'));
  await redo();
  assert.deepEqual(staged(), ['M  side/.adp', 'R  side/memo.md -> side/meeting-notes.md']);
  await undo();

  /* a file that was given a name on disk of its own keeps it: only its entry says the new name */
  await rename('givn0000', 'Another name');
  assert.ok(await there('given.md'));
  assert.deepEqual(lines('.adp'), [
    '-' + entry('givn0000', 'given.md', 'Given name'),
    '+' + entry('givn0000', 'given.md', 'Another name'),
  ]);
  await undo();
  /* a file whose name on disk is its name as it is written follows the new name as it is written */
  await rename('read0000', 'Read Us');
  assert.equal(await onDisk('Read Us.md'), '# Read me\n');
  assert.deepEqual(lines('.adp'), [
    '-  - { id: read0000, file: "Read Me.md", name: "Read Me", kind: adp/document-markdown@0.0.1 }',
    '+  - { id: read0000, file: "Read Us.md", name: "Read Us", kind: adp/document-markdown@0.0.1 }',
  ]);
  const reserved = await refused(rename('read0000', 'con'));
  assert.deepEqual([reserved.code, reserved.message], ['invalid', '"con.md" is a name Windows keeps for itself.']);
  await undo();
  assert.equal(git('status', '--porcelain'), '');

  /* a file nobody entered is entered by it, under the id it went by, with the other one of its level */
  await rename(FRESH, 'Fresh start');
  assert.equal(await onDisk('docs/fresh-start.md'), '# Fresh\n');
  assert.deepEqual(lines('docs/.adp'), [
    '+  - { id: unli0000, folder: unlisted }',
    '+' + entry(FRESH, 'fresh-start.md', 'Fresh start'),
  ]);
  assert.ok((await items()).includes(`docs/fresh-start.md | Fresh start | ${FRESH}`));
});

test('Rename of a folder renames the folder, says the name in its own .adp, and everything in it keeps its id', async () => {
  const { git, onDisk, there, items, lines, staged, rename, undo } = await shop();
  const before = await items();

  await rename('docs0000', 'Documents');
  assert.equal(await there('docs'), false);
  /* its own .adp is written, so the file and the folder in it that nobody entered are entered */
  assert.equal(
    await onDisk('documents/.adp'),
    DOCS.replace('name: "Docs"', 'name: "Documents"') +
      '  - { id: unli0000, folder: unlisted }\n' +
      entry(FRESH, 'fresh.md', 'fresh') +
      '\n',
  );
  assert.deepEqual(lines('.adp'), ['-  - { id: docs0000, folder: docs }', '+  - { id: docs0000, folder: documents }']);
  assert.deepEqual(
    staged().filter(line => !line.startsWith('R  docs/')),
    ['M  .adp'],
    'Something else than the folder and the two settings files changed.',
  );
  assert.ok(staged().includes('R  docs/deep/inner.md -> documents/deep/inner.md'));
  assert.deepEqual(
    await items(),
    before.map(item => item.replace(/^docs(\/| )/, 'documents$1').replace('| Docs |', '| Documents |')),
  );
  await undo();
  assert.equal(git('status', '--porcelain'), '');
  assert.deepEqual(await items(), before);

  /* a folder nobody entered is renamed all the same, and is entered by it, with the other one of its level */
  await rename('unli0000', 'Listed');
  assert.match(await onDisk('docs/listed/.adp'), /^id: unli0000\nname: "Listed"\n/);
  assert.deepEqual(lines('docs/.adp'), [
    '+  - { id: unli0000, folder: listed }',
    '+' + entry(FRESH, 'fresh.md', 'fresh'),
  ]);
  await undo();

  /* the project itself: its name is in the .adp of its root folder, which stays where it is */
  await rename('root0000', 'Web shop');
  assert.deepEqual(lines('.adp'), ['-name: "Shop"', '+name: "Web shop"']);
  assert.deepEqual(staged(), ['M  .adp']);
});

test('Rename is refused without a name, with a name a file cannot have, and with the name of another item of the level; the name it has changes nothing', async () => {
  const { folder, git, rename, history } = await shop();
  const before = await moments(folder);
  const empty = await refused(rename('note0000', '  '));
  assert.deepEqual([empty.code, empty.message], ['invalid', 'A name is required.']);
  const slash = await refused(rename('note0000', 'a/b'));
  assert.deepEqual([slash.code, slash.message], ['invalid', 'A name cannot contain \\ / : * ? " < > |']);
  const taken = await refused(rename('note0000', 'given NAME'));
  assert.deepEqual([taken.code, taken.message], ['taken', '"given NAME" already exists in Shop.']);
  assert.equal((await rename('note0000', ' Notes ')).message, '');
  assert.equal(git('status', '--porcelain'), '');
  assert.deepEqual(await moments(folder), before);
  assert.deepEqual(await history(), ['', '', []]);
});

test('Delete removes the file of an item, its entry, and what the canvas of its level has of it; Undo puts all of it back', async () => {
  const { folder, git, page, projectId, onDisk, there, items, lines, staged, history, remove, undo } = await shop();
  const before = await items();

  assert.equal((await remove('note0000', 'the-call-that-deleted')).message, 'Deleted Notes');
  /* the command goes by the id of its call, which is what the message that says it was deleted takes it back by */
  assert.deepEqual(
    (await page.wire.call(History.method.read, { projectId })).entries.map(entry => entry.id),
    ['the-call-that-deleted'],
  );
  assert.equal(await there('notes.md'), false);
  assert.deepEqual(lines('.adp'), [
    '-' + entry('note0000', 'notes.md', 'Notes'),
    '-  - { place: note0000, x: 30, y: 40 }',
    '-  - { from: note0000, to: docs0000 }',
  ]);
  /* and the place the person gave it for themselves, which git does not see */
  assert.equal(await onDisk('.user.adp'), 'canvas:\n  - { place: docs0000, x: 3, y: 4 }\n');
  assert.deepEqual(staged(), ['D  notes.md', 'M  .adp']);
  assert.deepEqual(await history(), ['Delete Notes', '', ['Delete Notes']]);
  await undo();
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(await onDisk('.user.adp'), FILES['.user.adp']);
  assert.deepEqual(await items(), before);

  /* a level goes with everything in it */
  assert.equal((await remove('docs0000')).message, 'Deleted Docs and its 4 items');
  assert.equal(await there('docs'), false);
  assert.deepEqual(lines('.adp'), [
    '-  - { id: docs0000, folder: docs }',
    '-  - { place: docs0000, x: 10, y: 20 }',
    '-  - { from: note0000, to: docs0000 }',
    '-  - { from: docs0000, to: side0000 }',
  ]);
  assert.deepEqual(
    (await items()).map(item => item.split(' | ')[1]),
    ['Side', 'Memo', 'Notes', 'Given name', 'Read Me'],
  );
  await undo();
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(await onDisk('docs/deep/inner.md'), '# Inner\n');
  assert.deepEqual(await items(), before);

  /* a file nobody entered: its file goes, and the .adp of its level, which does not name it, is not written */
  const moment = (await stat(join(folder, 'docs', '.adp'))).mtimeMs;
  await remove(FRESH);
  assert.equal(await there('docs/fresh.md'), false);
  assert.equal((await stat(join(folder, 'docs', '.adp'))).mtimeMs, moment);
  assert.deepEqual(staged(), ['D  docs/fresh.md']);

  const root = await refused(remove('root0000'));
  assert.deepEqual([root.code, root.message], ['invalid', 'The project root stays']);
});

test('Move takes an item to another level under the id it had: its file is moved, one entry leaves and one is added, and git sees one rename', async () => {
  const { git, onDisk, there, items, lines, staged, history, move, setIcon, undo } = await shop();
  const before = await items();

  assert.equal((await move('note0000', 'side0000')).message, 'Moved Notes to Side');
  assert.equal(await onDisk('side/notes.md'), '# Notes\n');
  assert.equal(await there('notes.md'), false);
  /* it leaves the canvas of the level it was on, and the place the person gave it there */
  assert.deepEqual(lines('.adp'), [
    '-' + entry('note0000', 'notes.md', 'Notes'),
    '-  - { place: note0000, x: 30, y: 40 }',
    '-  - { from: note0000, to: docs0000 }',
  ]);
  assert.equal(await onDisk('.user.adp'), 'canvas:\n  - { place: docs0000, x: 3, y: 4 }\n');
  assert.deepEqual(lines('side/.adp'), ['+' + entry('note0000', 'notes.md', 'Notes')]);
  assert.deepEqual(staged(), ['M  .adp', 'M  side/.adp', 'R  notes.md -> side/notes.md']);
  assert.ok((await items()).includes('side/notes.md | Notes | note0000'));
  assert.deepEqual(await history(), ['Move Notes to Side', '', ['Move Notes to Side']]);
  await undo();
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(await onDisk('.user.adp'), FILES['.user.adp']);
  assert.deepEqual(await items(), before);

  /* before one of the items of the level it goes to */
  await move('note0000', 'side0000', 'memo0000');
  assert.deepEqual(lines('side/.adp'), ['+' + entry('note0000', 'notes.md', 'Notes')]);
  assert.equal(
    await onDisk('side/.adp'),
    SIDE.replace('  - { id: memo0000', entry('note0000', 'notes.md', 'Notes') + '\n  - { id: memo0000'),
  );
  await undo();

  /* a folder goes with its own .adp and everything in it, and all of it keeps its id */
  await move('deep0000', 'root0000');
  assert.equal(await onDisk('deep/inner.md'), '# Inner\n');
  assert.equal(await onDisk('deep/.adp'), FILES['docs/deep/.adp']);
  assert.equal(lines('.adp').at(-1), '+  - { id: deep0000, folder: deep }');
  const now = await items();
  assert.ok(now.includes('deep | Deep | deep0000') && now.includes('deep/inner.md | Inner | innr0000'), now.join('\n'));
  await undo();

  /* a file nobody entered is entered where it goes, under the id it went by, and the .adp of the level it leaves,
     which does not name it, is not written */
  await move(FRESH, 'side0000');
  assert.deepEqual(lines('side/.adp'), ['+' + entry(FRESH, 'fresh.md', 'fresh')]);
  assert.deepEqual(staged(), ['M  side/.adp', 'R  docs/fresh.md -> side/fresh.md']);
  assert.ok((await items()).includes(`side/fresh.md | fresh | ${FRESH}`));
  /* and what its entry said of it goes with it */
  await setIcon('guid0000', 'star');
  await move('guid0000', 'root0000');
  assert.equal(lines('.adp').at(-1), '+' + entry('guid0000', 'guide.md', 'Guide', ', icon: star'));
});

test('Move within a level gives an item another place in it: the order of the entries changes, and no file is moved', async () => {
  const { folder, git, items, lines, staged, move, undo, history } = await shop();
  const order = async (): Promise<string[]> =>
    (await items()).filter(item => !item.split(' | ')[0].includes('/')).map(item => item.split(' | ')[1]);
  assert.deepEqual(await order(), ['Docs', 'Side', 'Notes', 'Given name', 'Read Me']);

  assert.equal((await move('note0000', 'root0000', 'docs0000')).message, '');
  assert.deepEqual(await order(), ['Notes', 'Docs', 'Side', 'Given name', 'Read Me']);
  assert.deepEqual(lines('.adp'), [
    '+' + entry('note0000', 'notes.md', 'Notes'),
    '-' + entry('note0000', 'notes.md', 'Notes'),
  ]);
  assert.deepEqual(staged(), ['M  .adp']);
  /* last, which is where nothing names what it comes before */
  await move('docs0000', 'root0000');
  assert.deepEqual(await order(), ['Notes', 'Side', 'Given name', 'Read Me', 'Docs']);
  await undo();
  await undo();
  assert.equal(git('status', '--porcelain'), '');

  /* where it is already, nothing is written and nothing is a command */
  const before = await moments(folder);
  const commands = await history();
  await move('docs0000', 'root0000', 'side0000');
  await move('read0000', 'root0000');
  assert.deepEqual(await moments(folder), before);
  assert.deepEqual(await history(), commands);

  /* a level with elements nobody entered: they are entered in the order they show in, and then it is ordered */
  await move(FRESH, 'docs0000', 'guid0000');
  assert.deepEqual(lines('docs/.adp'), [
    '+' + entry(FRESH, 'fresh.md', 'fresh'),
    '+  - { id: unli0000, folder: unlisted }',
  ]);
});

test('Move is refused for the root, into what holds no items, into itself, into a level that does not take the kind, and onto a name that is there', async () => {
  const files = {
    ...FILES,
    'side/notes.md': '# Other notes\n',
    'side/.adp': adp('side0000', 'Side', 'structure-group', [
      `id: memo0000, file: memo.md, name: "Memo", ${MD}`,
      `id: othr0000, file: notes.md, name: "Other notes", ${MD}`,
      `id: same0000, file: same.md, name: "GUIDE", ${MD}`,
    ]),
    'side/same.md': '# Same\n',
    'docs/flow/.adp': adp('flow0000', 'Flow', 'data-pipeline'),
    'docs/flow/pipeline.did': '',
  };
  const { git, onDisk, lines, move, history } = await shop(files);
  const code = async (asked: Promise<unknown>): Promise<[string, string]> => {
    const answer = await refused(asked);
    return [answer.code, answer.message];
  };
  assert.deepEqual(await code(move('root0000', 'docs0000')), ['invalid', 'The project root stays where it is.']);
  assert.deepEqual(await code(move('memo0000', 'note0000')), ['invalid', 'Notes does not hold items.']);
  assert.deepEqual(await code(move('docs0000', 'deep0000')), ['invalid', 'Docs cannot be moved into itself.']);
  assert.deepEqual(await code(move('docs0000', 'docs0000')), ['invalid', 'Docs cannot be moved into itself.']);
  assert.deepEqual(await code(move('flow0000', 'side0000')), ['invalid', 'Side does not take data pipeline.']);
  assert.deepEqual(await code(move('guid0000', 'side0000')), ['taken', '"Guide" already exists in Side.']);
  assert.equal((await code(move('gone0000', 'side0000')))[0], 'gone');
  assert.equal(git('status', '--porcelain'), '');
  assert.deepEqual(await history(), ['', '', []]);

  /* a file of its name on disk is there already, under another name: it gets another name on disk */
  await move('note0000', 'side0000');
  assert.equal(await onDisk('side/notes-2.md'), '# Notes\n');
  assert.equal(await onDisk('side/notes.md'), '# Other notes\n');
  assert.deepEqual(lines('side/.adp'), ['+' + entry('note0000', 'notes-2.md', 'Notes')]);
});

test('SetIcon keeps the icon of a file in its entry and of a folder in its own .adp, and without one the item has the icon of its kind again', async () => {
  const { folder, git, items, lines, staged, history, setIcon, undo } = await shop();

  assert.equal((await setIcon('note0000', 'star')).message, 'Icon saved in .adp');
  assert.deepEqual(lines('.adp'), [
    '-' + entry('note0000', 'notes.md', 'Notes'),
    '+' + entry('note0000', 'notes.md', 'Notes', ', icon: star'),
  ]);
  assert.deepEqual(staged(), ['M  .adp']);
  assert.deepEqual(await history(), ['Change the icon of Notes', '', ['Change the icon of Notes']]);
  assert.equal((await setIcon('note0000', '')).message, 'Icon saved in .adp');
  assert.equal(git('status', '--porcelain'), '');
  await undo();
  await undo();

  assert.equal((await setIcon('docs0000', 'book')).message, 'Icon saved in docs/.adp');
  assert.deepEqual(lines('docs/.adp'), [
    '+icon: book',
    '+  - { id: unli0000, folder: unlisted }',
    '+' + entry(FRESH, 'fresh.md', 'fresh'),
  ]);
  assert.equal(lines('.adp').length, 0);
  await setIcon('docs0000', '');
  assert.ok(!lines('docs/.adp').includes('+icon: book'), 'The icon of a folder is not taken off.');
  await undo();
  await undo();
  assert.equal((await setIcon('root0000', 'shop')).message, 'Icon saved in .adp');
  assert.deepEqual(lines('.adp'), ['+icon: shop']);
  await undo();

  /* the icon it has already, and none for a file nobody entered: nothing is written, and nothing is a command */
  const before = await moments(folder);
  const commands = await history();
  await setIcon(FRESH, '');
  await setIcon('docs0000', '');
  assert.deepEqual(await moments(folder), before);
  assert.deepEqual(await history(), commands);
  /* an icon for a file nobody entered enters it */
  await setIcon(FRESH, 'leaf');
  assert.ok(lines('docs/.adp').includes('+' + entry(FRESH, 'fresh.md', 'fresh', ', icon: leaf')));
  assert.ok((await items()).includes(`docs/fresh.md | fresh | ${FRESH}`));
});

test("SetColour keeps the colour of an icon where the icon is kept, a file's in its entry and a folder's in its own .adp, beside an icon or without one; without a colour the icon has the colour of its kind again, and a colour that is none of the eight is refused", async () => {
  const { folder, git, page, projectId, items, lines, staged, history, setIcon, setColour, rename, move, undo } =
    await shop();

  assert.equal((await setColour('note0000', 'red')).message, 'Colour saved in .adp');
  assert.deepEqual(lines('.adp'), [
    '-' + entry('note0000', 'notes.md', 'Notes'),
    '+' + entry('note0000', 'notes.md', 'Notes', ', colour: red'),
  ]);
  assert.deepEqual(staged(), ['M  .adp']);
  assert.deepEqual(await history(), ['Change the colour of Notes', '', ['Change the colour of Notes']]);
  /* the page is told of the item with its colour */
  const told = (await hierarchy(page.wire, projectId)).items.find(item => item.id === 'note0000');
  assert.equal(told?.colour, 'red');
  /* an icon beside it, a rename, and a move to another level, where it is entered anew, keep it */
  await setIcon('note0000', 'star');
  assert.ok(lines('.adp').includes('+' + entry('note0000', 'notes.md', 'Notes', ', icon: star, colour: red')));
  await rename('note0000', 'Memos');
  assert.ok(
    lines('.adp').some(line =>
      /^\+ {2}- \{ id: note0000, file: [\w.-]+, name: "Memos", .*, icon: star, colour: red \}$/.test(line),
    ),
    lines('.adp').join('\n'),
  );
  await move('note0000', 'side0000');
  assert.ok(
    lines('side/.adp').some(line =>
      /^\+ {2}- \{ id: note0000, file: [\w.-]+, name: "Memos", .*, icon: star, colour: red \}$/.test(line),
    ),
    lines('side/.adp').join('\n'),
  );
  await undo();
  await undo();
  await undo();
  assert.equal((await setColour('note0000', '')).message, 'Colour saved in .adp');
  assert.equal(git('status', '--porcelain'), '');
  await undo();
  await undo();

  assert.equal((await setColour('docs0000', 'teal')).message, 'Colour saved in docs/.adp');
  assert.ok(lines('docs/.adp').includes('+colour: teal'), lines('docs/.adp').join('\n'));
  assert.equal(lines('.adp').length, 0);
  await setColour('docs0000', '');
  assert.ok(!lines('docs/.adp').includes('+colour: teal'), 'The colour of a folder is not taken off.');
  await undo();
  await undo();
  assert.equal((await setColour('root0000', 'purple')).message, 'Colour saved in .adp');
  assert.deepEqual(lines('.adp'), ['+colour: purple']);
  await undo();

  /* the colour it has already: nothing is written, and nothing is a command */
  const before = await moments(folder);
  const commands = await history();
  await setColour('docs0000', '');
  assert.deepEqual(await moments(folder), before);
  assert.deepEqual(await history(), commands);
  /* a colour no icon is drawn in is refused, and nothing is written */
  await assert.rejects(
    setColour('note0000', 'pink'),
    /An icon cannot be pink\. It is one of blue, green, red, yellow, purple, orange, teal, muted\./,
  );
  assert.deepEqual(await moments(folder), before);
  assert.ok((await items()).some(line => line.includes('note0000')));
});

test('what an error touches is not changed: the item it disables, and the level whose .adp it is in', async () => {
  const files = {
    ...FILES,
    'notes.md': '# Notes\n' + CONFLICT,
    /* an entry of a file that is not there: the .adp of the level is disabled until it is put right */
    'side/.adp': adp('side0000', 'Side', 'structure-group', [
      `id: memo0000, file: memo.md, name: "Memo", ${MD}`,
      `id: lost0000, file: lost.md, name: "Lost", ${MD}`,
    ]),
  };
  const { folder, add, rename, remove, move, setIcon, history } = await shop(files);
  const before = await moments(folder);
  const conflict = 'notes.md holds a conflict that is not resolved.';
  for (const asked of [
    rename('note0000', 'Other'),
    remove('note0000'),
    move('note0000', 'docs0000'),
    setIcon('note0000', 'star'),
  ]) {
    const answer = await refused(asked);
    assert.deepEqual([answer.code, answer.message], ['disabled', conflict]);
  }
  const gone = '"Lost" is entered in side/.adp and its file, side/lost.md, is not there.';
  for (const asked of [
    add('side0000', 'doc'),
    rename('memo0000', 'Other'),
    remove('memo0000'),
    move('memo0000', 'docs0000'),
    move('guid0000', 'side0000'),
    setIcon('memo0000', 'star'),
    setIcon('side0000', 'star'),
    rename('side0000', 'Other'),
  ]) {
    const answer = await refused(asked);
    assert.deepEqual([answer.code, answer.message], ['disabled', gone]);
  }
  assert.deepEqual(await moments(folder), before);
  assert.deepEqual(await history(), ['', '', []]);
});

test('two people who each add an item to the same level merge without a conflict, and the level holds both', async () => {
  const { folder, git, add, rename } = await shop();
  /* a second clone of the same repository, with a program of its own */
  const theirs = join(await tempFolder('hierarchy'), 'theirs');
  gitIn(join(folder, '..'))('clone', '--quiet', folder, theirs);
  const { workspace } = await program({ watching: { watcher: SILENT } });
  const page = await account(workspace, 'Sam Ode', 'sam@example.test');
  const projectId = (await page.wire.call(Projects.method.add, { folder: theirs })).project!.id;
  await page.wire.call(Projects.method.open, { projectId });
  await hierarchy(page.wire, projectId);

  const mine = await add('side0000', 'doc');
  await rename(mine.itemId, 'Mine');
  git('add', '--all');
  git('commit', '--quiet', '-m', 'Mine');
  const other = await page.wire.call(Solution.method.add, { projectId, parentId: 'side0000', kind: 'mindmap' });
  await page.wire.call(Solution.method.rename, { projectId, itemId: other.itemId, name: 'Theirs' });
  const there = gitIn(theirs);
  there('add', '--all');
  there('commit', '--quiet', '-m', 'Theirs');
  there('pull', '--quiet', '--no-rebase', '--no-edit');
  assert.equal(there('status', '--porcelain'), '');
  assert.equal(
    await readFile(join(theirs, 'side', '.adp'), 'utf8'),
    SIDE +
      `  - { id: ${other.itemId}, file: theirs.mm, name: "Theirs", kind: adp/knowledge-mind-map@0.0.1 }\n` +
      entry(mine.itemId, 'mine.md', 'Mine') +
      '\n',
  );
});

test('Undo of a command on the hierarchy is refused where one of its files changed since, says which, and changes nothing', async () => {
  const { folder, onDisk, there, history, rename, remove, add, undo } = await shop();
  const tried = async (): Promise<[string, string]> => {
    const error = await refused(undo());
    return [error.code, error.message];
  };

  /* the file that was renamed is another by now */
  await rename('memo0000', 'Meeting notes');
  await writeFile(join(folder, 'side', 'meeting-notes.md'), '# Memo, as somebody else has it\n');
  let before = await moments(folder);
  assert.deepEqual(await tried(), [
    'changed',
    'Rename Memo to Meeting notes cannot be taken back: side/meeting-notes.md changed since. Nothing was changed.',
  ]);
  assert.deepEqual(await moments(folder), before);
  assert.deepEqual((await history()).slice(0, 2), ['Rename Memo to Meeting notes', '']);
  await writeFile(join(folder, 'side', 'meeting-notes.md'), '# Memo\n');
  await undo();
  assert.equal(await onDisk('side/memo.md'), '# Memo\n');

  /* the .adp a delete took the entry out of was written by somebody else */
  await remove('note0000');
  const settings = await onDisk('.adp');
  await writeFile(join(folder, '.adp'), settings + '# a line of somebody else\n');
  before = await moments(folder);
  assert.deepEqual(await tried(), [
    'changed',
    'Delete Notes cannot be taken back: .adp changed since. Nothing was changed.',
  ]);
  assert.deepEqual(await moments(folder), before);
  assert.equal(await there('notes.md'), false);
  await writeFile(join(folder, '.adp'), settings);
  await undo();
  assert.equal(await onDisk('notes.md'), '# Notes\n');

  /* a new item somebody typed in is not removed by taking back that it was added */
  await add('side0000', 'doc');
  await writeFile(join(folder, 'side', 'new-markdown-document.md'), '# Written since\n');
  assert.deepEqual(await tried(), [
    'changed',
    'Add New Markdown document cannot be taken back: side/new-markdown-document.md changed since. Nothing was changed.',
  ]);
  assert.equal(await onDisk('side/new-markdown-document.md'), '# Written since\n');
});

test("the system's rules hold whatever a level says it takes, and no tool says what it is placed in", async () => {
  /* a group never holds an area, and this one says it takes one */
  const files = {
    ...FILES,
    'side/.adp': adp(
      'side0000',
      'Side',
      'structure-group',
      [],
      ['accepts: [adp/structure-area, adp/data-graph-view, adp/document-markdown]'],
    ),
  };
  const { git, add, history } = await shop(files);
  const answer = await refused(add('side0000', 'area'));
  assert.deepEqual([answer.code, answer.message], ['invalid', 'area cannot be placed in group.']);
  assert.equal(git('status', '--porcelain'), '');
  assert.deepEqual(await history(), ['', '', []]);
  /* a view of a knowledge graph is placed where a level takes it: no tool names another as what it is placed in */
  assert.ok((await add('side0000', 'graphview')).itemId);
  assert.ok((await add('side0000', 'doc')).itemId);
});

test('what a level accepts is written to its .adp, undone in one step, and a system kind or one no tool knows stays', async () => {
  const files = {
    ...FILES,
    'docs/.adp': DOCS.replace('adp/data-pipeline]', 'adp/data-pipeline, adp/data-shelf]'),
  };
  const { git, onDisk, history, setAccepts, undo, items } = await shop(files);
  const before = await onDisk('docs/.adp');
  const done = await setAccepts('docs0000', ['doc', 'scribbles']);
  assert.match(done.message, /docs\/\.adp/);
  assert.match(
    await onDisk('docs/.adp'),
    /accepts: \[adp\/structure-group, adp\/data-shelf, adp\/document-markdown, adp\/knowledge-scribbles\]/,
  );
  assert.deepEqual((await history())[2], ['Change what Docs accepts']);
  /* what it holds stays, also of a kind it no longer accepts */
  assert.ok((await items()).some(item => item.includes('Deep')));
  await undo();
  assert.equal(await onDisk('docs/.adp'), before);
  assert.equal(git('status', '--porcelain'), '');
});

test('what a level accepts is refused for what holds no items, for a system kind and for a kind nobody knows', async () => {
  const { git, setAccepts } = await shop();
  assert.equal((await refused(setAccepts('guid0000', ['doc']))).code, 'invalid');
  const system = await refused(setAccepts('docs0000', ['doc', 'area']));
  assert.deepEqual(
    [system.code, system.message],
    ['invalid', 'What area is placed in is a rule of the system, not a choice.'],
  );
  assert.equal((await refused(setAccepts('docs0000', ['shelf']))).code, 'unknown-kind');
  assert.equal(git('status', '--porcelain'), '');
});

test('SetEntryKey keeps a key the kind of a file names in its entry, as one step of Undo, keeps it on a rename, and refuses a key or a value its kind does not allow (etalii.adp spec 117, FR-016)', async () => {
  const { page, projectId, lines, history, rename, undo } = await shop();
  /* Markdown documents named a key for this test, as a NATO Vector Graphics file names its NVG version */
  entryKeysFrom(() => [
    [
      {
        properties: { kind: { const: 'adp/document-markdown@0.0.1' } },
        $defs: { entry: { properties: { nvg: { enum: ['2.0.2'] } } } },
      },
    ],
  ]);
  try {
    const setEntryKey = (itemId: string, key: string, value: string) =>
      page.wire.call(Solution.method.setEntryKey, { projectId, itemId, key, value });
    assert.equal((await setEntryKey('note0000', 'nvg', '2.0.2')).message, 'nvg saved in .adp');
    assert.deepEqual(lines('.adp'), [
      '-' + entry('note0000', 'notes.md', 'Notes'),
      '+' + entry('note0000', 'notes.md', 'Notes', ', nvg: 2.0.2'),
    ]);
    assert.deepEqual((await history())[2], ['Change the nvg of Notes']);
    const told = (await hierarchy(page.wire, projectId)).items.find(item => item.id === 'note0000');
    assert.deepEqual(told?.entryKeys, { nvg: '2.0.2' });
    await rename('note0000', 'Memos');
    assert.ok(
      lines('.adp').some(line => /name: "Memos", .*, nvg: 2\.0\.2 \}$/.test(line)),
      lines('.adp').join('\n'),
    );
    await undo();
    await undo();
    assert.deepEqual(lines('.adp'), []);
    assert.match((await refused(setEntryKey('note0000', 'zoom', '3'))).message, /entry keeps no zoom/);
    assert.match((await refused(setEntryKey('note0000', 'nvg', '1.5.0'))).message, /is one of 2\.0\.2/);
  } finally {
    entryKeysFrom(() => []);
  }
});
