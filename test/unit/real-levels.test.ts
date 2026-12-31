/* The settings of the levels of a real workspace, written (FR-017, FR-022, FR-023, FR-025; project-format.md, sections
   5 and 6): what a person sets for themselves goes to the .user.adp of the level, which git ignores and which is no
   command; a note goes to its .adp as one line, is a command, and is taken back by Undo. */
import { nth, present } from '../../src/core/platform/present';
import './no-git';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fromBinary } from '@bufbuild/protobuf';
import { History } from '../../src/core/storage/gen/adp/storage/v1/history_pb';
import { Levels, LevelsSnapshotSchema, ViewMode } from '../../src/core/storage/gen/adp/storage/v1/levels_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { adp, commit, moments, tempFolder, write } from './on-disk';
import { account, program, SILENT, told, type Page } from './program';
import { hierarchy, refused } from './support';

const MD = 'kind: adp/document-markdown@0.0.1';
const USER = '# Your personal overrides for this folder. Ignored by git, so they stay on this computer.\n';
const CONFLICT = '<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> theirs\n';
const NOTE =
  '  - { note: n1, by: "Dana", at: "2026-12-01", colour: yellow, box: { x: 1, y: 2, width: 220, height: 150 }, text: "Ask Lee" }';
const ROOT = adp(
  'root0000',
  'Shop',
  'structure-solution',
  ['id: docs0000, folder: docs', 'id: wide0000, folder: wide', `id: note0000, file: notes.md, name: "Notes", ${MD}`],
  [],
  ['place: docs0000, x: 10, y: 20', NOTE.slice(6, -2)],
);
const DOCS = adp('docs0000', 'Docs', 'structure-area', [`id: guid0000, file: guide.md, name: "Guide", ${MD}`]);
/* a level everybody gets as files */
const WIDE = adp('wide0000', 'Wide', 'structure-group', [], ['view: files']);
const FILES: Record<string, string> = {
  '.adp': ROOT,
  '.gitignore': '.user.adp\npreview.cache\n',
  '.gitattributes': '.adp text eol=lf merge=union\n',
  'notes.md': '# Notes\n',
  'docs/.adp': DOCS,
  'docs/guide.md': '# Guide\n',
  /* a file nobody entered */
  'docs/fresh.md': '# Fresh\n',
  'wide/.adp': WIDE,
};

/* beside: the files of a repository named parts beside the shop */
async function shop(files: Record<string, string> = FILES, beside?: Record<string, string>) {
  const folder = join(await tempFolder('levels'), 'shop');
  if (beside) {
    await write(join(folder, '../parts'), beside);
    commit(join(folder, '../parts'));
  }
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
  const call = page.wire.call.bind(page.wire);
  const onDisk = (path: string): Promise<string> => readFile(join(folder, path), 'utf8');
  const there = (path: string): Promise<boolean> =>
    stat(join(folder, path)).then(
      () => true,
      () => false,
    );
  /* the lines git diff takes away from a file and adds to it */
  const lines = (path: string): string[] =>
    git('diff', '--', path)
      .split('\n')
      .filter(line => /^[-+]/.test(line) && !/^(---|\+\+\+) /.test(line));
  const level = async (itemId: string) =>
    (await call(Levels.method.read, { projectId })).levels.find(one => one.itemId === itemId);
  const history = async (): Promise<[string, string, string[]]> => {
    const read = await call(History.method.read, { projectId });
    return [read.undoLabel, read.redoLabel, read.entries.map(entry => entry.label + (entry.undone ? ' (undone)' : ''))];
  };
  return {
    folder,
    git,
    page,
    projectId,
    open,
    onDisk,
    there,
    lines,
    level,
    history,
    undo: () => call(History.method.undo, { projectId }),
    redo: () => call(History.method.redo, { projectId }),
    setView: (itemId: string, view: ViewMode) => call(Levels.method.setView, { projectId, itemId, view }),
    setShowAll: (itemId: string, showAll: boolean) => call(Levels.method.setShowAll, { projectId, itemId, showAll }),
    setLayout: (itemId: string, places: Array<{ itemId: string; x: number; y: number }>) =>
      call(Levels.method.setLayout, { projectId, itemId, places }),
    resetLayout: (itemId: string) => call(Levels.method.resetLayout, { projectId, itemId }),
    shareLayout: (itemId: string) => call(Levels.method.shareLayout, { projectId, itemId }),
    setFlow: (itemId: string, was: string[], now: string[]) =>
      call(Levels.method.setFlow, {
        projectId,
        itemId,
        fromWas: was[0] ?? '',
        toWas: was[1] ?? '',
        fromId: now[0] ?? '',
        toId: now[1] ?? '',
      }),
    addNote: (
      itemId: string,
      text: string,
      more: { colour?: string; box?: Record<string, number>; of?: string } = {},
    ) => call(Levels.method.addNote, { projectId, itemId, text, ...more }),
    changeNote: (
      itemId: string,
      noteId: string,
      change: { text?: string; colour?: string; box?: Record<string, number> },
    ) => call(Levels.method.changeNote, { projectId, itemId, noteId, ...change }),
    removeNote: (itemId: string, noteId: string) => call(Levels.method.removeNote, { projectId, itemId, noteId }),
  };
}
/* how often a page was told the levels since a moment, and the view the last one says of a level */
const toldOf = (page: Page, from: number, itemId: string): [number, ViewMode | undefined] => {
  const events = told(page.events.slice(from), 'Levels');
  const last = events.at(-1);
  return [
    events.length,
    last && fromBinary(LevelsSnapshotSchema, last.changes).levels.find(level => level.itemId === itemId)?.view,
  ];
};

test('how a person has a level show is kept in its .user.adp, which git does not see, and is no command', async () => {
  const { folder, git, page, open, onDisk, there, level, history, setView } = await shop();
  const other = await open('Sam Ode', 'sam@example.test');
  const [mine, theirs] = [page.events.length, other.page.events.length];
  const before = await moments(folder);

  const done = await setView('docs0000', ViewMode.FILES);
  assert.equal(done.message, 'Docs now shows as File System. Saved in its .user.adp');
  assert.equal(await onDisk('docs/.user.adp'), USER + 'view: files\n');
  assert.equal(git('status', '--porcelain'), '', 'git shows what a person set for themselves.');
  assert.equal(git('status', '--porcelain', '--ignored'), '!! docs/.user.adp\n');
  assert.equal((await level('docs0000'))?.view, ViewMode.FILES);
  /* every window that has the project open is told, before the call is answered */
  assert.deepEqual(toldOf(page, mine, 'docs0000'), [1, ViewMode.FILES]);
  assert.deepEqual(toldOf(other.page, theirs, 'docs0000'), [1, ViewMode.FILES]);
  assert.deepEqual(await history(), ['', '', []]);
  /* and nothing else was written: only the folder it was made in is of another moment */
  const now = await moments(folder);
  delete now['docs/.user.adp'];
  assert.deepEqual({ ...now, docs: 0 }, { ...before, docs: 0 });

  /* as the level above it shows, it keeps no view of its own */
  assert.equal(
    (await setView('docs0000', ViewMode.LOGICAL)).message,
    'Docs now shows as Logical Structure. Saved in its .user.adp',
  );
  assert.equal(await onDisk('docs/.user.adp'), USER);
  /* the same again writes nothing */
  const moment = (await stat(join(folder, 'docs', '.user.adp'))).mtimeMs;
  await setView('docs0000', ViewMode.LOGICAL);
  assert.equal((await stat(join(folder, 'docs', '.user.adp'))).mtimeMs, moment);

  /* the project as files: a level under it that shows as files too keeps nothing, and one that does not says so */
  await setView('root0000', ViewMode.FILES);
  assert.equal(await onDisk('.user.adp'), USER + 'view: files\n');
  await setView('docs0000', ViewMode.FILES);
  assert.equal(await onDisk('docs/.user.adp'), USER);
  await setView('docs0000', ViewMode.LOGICAL);
  assert.equal(await onDisk('docs/.user.adp'), USER + 'view: logical\n');
  await setView('root0000', ViewMode.LOGICAL);
  assert.equal(await onDisk('.user.adp'), USER);

  /* a level everybody gets as files: a person who has it as files keeps nothing, and its .adp is not written */
  await setView('wide0000', ViewMode.FILES);
  assert.equal(await there('wide/.user.adp'), false);
  await setView('wide0000', ViewMode.LOGICAL);
  assert.equal(await onDisk('wide/.user.adp'), USER + 'view: logical\n');
  assert.equal(await onDisk('wide/.adp'), WIDE);
  assert.equal(git('status', '--porcelain'), '');

  const file = await refused(setView('note0000', ViewMode.FILES));
  assert.deepEqual([file.code, file.message], ['invalid', 'Notes is a file, and has no settings of its own.']);
  assert.equal((await refused(setView('docs0000', ViewMode.UNSPECIFIED))).code, 'invalid');
  assert.equal((await refused(setView('gone0000', ViewMode.FILES))).code, 'gone');
});

test('an element that wraps its folder shows its files until a person says otherwise, and that is kept', async () => {
  /* a .NET project in a group: the folder App around App.csproj, with a folder of sources under it */
  const files = {
    ...FILES,
    '.adp': adp('root0000', 'Shop', 'structure-solution', ['id: code0000, folder: code']),
    'code/.adp': adp('code0000', 'Code', 'structure-group', ['id: proj0000, folder: App']),
    'code/App/.adp': adp('proj0000', 'App', 'code-dotnet-project', ['id: srcs0000, folder: src']),
    'code/App/App.csproj': '<Project Sdk="Microsoft.NET.Sdk" />\n',
    'code/App/src/.adp': adp('srcs0000', 'Sources', 'structure-group'),
  };
  const { onDisk, there, level, setView } = await shop(files);
  const own = 'code/App/.user.adp';

  /* Logical Structure is another view than the one it has, also below levels that show so */
  await setView('proj0000', ViewMode.LOGICAL);
  assert.equal(await onDisk(own), USER + 'view: logical\n');
  assert.equal((await level('proj0000'))?.view, ViewMode.LOGICAL);
  /* and File System is the one it has by itself */
  await setView('proj0000', ViewMode.FILES);
  assert.equal(await onDisk(own), USER);
  assert.equal((await level('proj0000'))?.view, undefined);

  /* a level under it shows as it does: files keeps nothing there, and Logical Structure is kept */
  await setView('srcs0000', ViewMode.FILES);
  assert.equal(await there('code/App/src/.user.adp'), false);
  await setView('srcs0000', ViewMode.LOGICAL);
  assert.equal(await onDisk('code/App/src/.user.adp'), USER + 'view: logical\n');

  /* below a level a person has as files it is files all the same, and Logical Structure is still its own */
  await setView('code0000', ViewMode.FILES);
  await setView('proj0000', ViewMode.LOGICAL);
  assert.equal(await onDisk(own), USER + 'view: logical\n');
});

test('a linked repository starts as Logical Structure, and so does what wraps its folder in it', async () => {
  /* the same solution twice: in a repository beside the shop that it links to, and in the shop itself */
  const project = (id: string) => ({
    '.adp': adp(id, 'App', 'code-dotnet-solution', [`id: ${id.slice(0, 4)}proj, folder: Lib`]),
    'App.slnx': '<Solution />\n',
    'Lib/.adp': adp(`${id.slice(0, 4)}proj`, 'Lib', 'code-dotnet-project'),
    'Lib/Lib.csproj': '<Project Sdk="Microsoft.NET.Sdk" />\n',
  });
  const under = (folder: string, files: Record<string, string>) =>
    Object.fromEntries(Object.entries(files).map(([path, text]) => [`${folder}/${path}`, text]));
  const { onDisk, there, level, setView } = await shop(
    {
      ...FILES,
      '.adp': adp('root0000', 'Shop', 'structure-solution', [
        'id: link0000, folder: linked',
        'id: own00000, folder: App',
      ]),
      'linked/.adp': adp('link0000', 'Linked', 'structure-link', [], ['link:', '  repository: "../parts"']),
      ...under('App', project('own00000')),
    },
    project('part0000'),
  );

  /* Logical Structure is what the link and the project in it have by themselves: nothing is kept */
  await setView('link0000', ViewMode.LOGICAL);
  await setView('partproj', ViewMode.LOGICAL);
  assert.equal(await there('linked/.user.adp'), false);
  assert.equal(await there('../parts/Lib/.user.adp'), false);
  /* File System is a person's own */
  await setView('partproj', ViewMode.FILES);
  assert.equal(await onDisk('../parts/Lib/.user.adp'), USER + 'view: files\n');
  await setView('link0000', ViewMode.FILES);
  assert.equal((await level('link0000'))?.view, ViewMode.FILES);
  /* one of the project itself shows its files by itself */
  await setView('own00000', ViewMode.FILES);
  assert.equal(await there('App/.user.adp'), false);
});

test('whether the files git ignores show, and the places a person gave the elements, are kept in the .user.adp beside what it holds already', async () => {
  const files = { ...FILES, 'docs/.user.adp': '# Mine\nview: files\n' };
  const { folder, git, onDisk, there, level, history, setShowAll, setLayout, resetLayout } = await shop(files);

  await setShowAll('docs0000', true);
  assert.equal(await onDisk('docs/.user.adp'), '# Mine\nview: files\nshowAllFiles: true\n');
  assert.equal((await level('docs0000'))?.showAll, true);
  await setShowAll('docs0000', false);
  assert.equal(await onDisk('docs/.user.adp'), '# Mine\nview: files\nshowAllFiles: false\n');

  /* places are whole numbers, as a file keeps them */
  await setLayout('docs0000', [
    { itemId: 'guid0000', x: 12.4, y: 30.6 },
    { itemId: 'frsh0000', x: -5, y: 0 },
  ]);
  assert.equal(
    await onDisk('docs/.user.adp'),
    '# Mine\nview: files\nshowAllFiles: false\ncanvas:\n  - { place: guid0000, x: 12, y: 31 }\n  - { place: frsh0000, x: -5, y: 0 }\n',
  );
  assert.deepEqual(
    (await level('docs0000'))?.ownLayout.map(place => [place.itemId, place.x, place.y]),
    [
      ['guid0000', 12, 31],
      ['frsh0000', -5, 0],
    ],
  );
  await resetLayout('docs0000');
  assert.equal(await onDisk('docs/.user.adp'), '# Mine\nview: files\nshowAllFiles: false\n');
  assert.deepEqual((await level('docs0000'))?.ownLayout, []);

  /* on a level that has none: one is made for the places, and none for taking back places that are not there */
  const before = await moments(folder);
  await resetLayout('root0000');
  assert.deepEqual(await moments(folder), before);
  assert.equal(await there('.user.adp'), false);
  await setLayout('root0000', [{ itemId: 'docs0000', x: 1, y: 2 }]);
  assert.equal(await onDisk('.user.adp'), USER + 'canvas:\n  - { place: docs0000, x: 1, y: 2 }\n');
  /* the places everybody gets are as they were */
  assert.equal(await onDisk('.adp'), ROOT);
  assert.equal(git('status', '--porcelain'), '');
  assert.deepEqual(await history(), ['', '', []]);
});

test('Update shared layout moves the places a person gave the elements from the .user.adp to the .adp, as a command that Undo takes back', async () => {
  const { onDisk, level, history, undo, setLayout, shareLayout } = await shop();
  const places = async (): Promise<Array<[string, number, number]>> =>
    ((await level('root0000'))?.layout ?? []).map(place => [place.itemId, place.x, place.y]);
  /* nothing of their own: nothing to share, and nothing is done */
  assert.equal((await shareLayout('root0000')).message, '');
  assert.equal(await onDisk('.adp'), ROOT);
  await setLayout('root0000', [{ itemId: 'docs0000', x: 1, y: 2 }]);
  const own = await onDisk('.user.adp');
  assert.match((await shareLayout('root0000')).message, /now the shared one/);
  /* the place line stays where it was, before the note, with the place the person gave it */
  assert.equal(await onDisk('.adp'), ROOT.replace('place: docs0000, x: 10, y: 20', 'place: docs0000, x: 1, y: 2'));
  assert.equal(await onDisk('.user.adp'), USER);
  assert.deepEqual((await level('root0000'))?.ownLayout, []);
  assert.deepEqual(await places(), [['docs0000', 1, 2]]);
  assert.deepEqual((await history())[2], ['Share the layout of Shop']);
  await undo();
  assert.equal(await onDisk('.adp'), ROOT);
  assert.equal(await onDisk('.user.adp'), own);
  assert.deepEqual(await places(), [['docs0000', 10, 20]]);
});

test('an arrow between two elements is one line of the .adp of their level, added, changed and removed as commands that Undo takes back', async () => {
  const { onDisk, history, undo, setFlow } = await shop();
  await setFlow('root0000', [], ['docs0000', 'wide0000']);
  assert.equal(await onDisk('.adp'), ROOT + '  - { from: docs0000, to: wide0000 }\n');
  await setFlow('root0000', ['docs0000', 'wide0000'], ['docs0000', 'note0000']);
  assert.equal(await onDisk('.adp'), ROOT + '  - { from: docs0000, to: note0000 }\n');
  /* an arrow to itself, to something that is not on the canvas, twice the same, or one that is not there are refused */
  await assert.rejects(setFlow('root0000', [], ['docs0000', 'docs0000']), /another item than it starts at/);
  await assert.rejects(setFlow('root0000', [], ['docs0000', 'guid0000']), /from an item of the canvas/);
  await assert.rejects(setFlow('root0000', [], ['docs0000', 'note0000']), /already/);
  await assert.rejects(setFlow('root0000', ['wide0000', 'docs0000'], []), /no longer there/);
  assert.equal((await setFlow('root0000', ['docs0000', 'note0000'], [])).message, 'Arrow deleted');
  assert.equal(await onDisk('.adp'), ROOT);
  assert.deepEqual((await history())[2], [
    'Add an arrow from Docs to Wide',
    'Change the arrow from Docs to Wide',
    'Delete the arrow from Docs to Notes',
  ]);
  await undo();
  assert.equal(await onDisk('.adp'), ROOT + '  - { from: docs0000, to: note0000 }\n');
});

test('a note is one line of the .adp of its level, added, changed and removed as commands that Undo takes back', async () => {
  const { git, open, onDisk, lines, level, history, undo, redo, addNote, changeNote, removeNote } = await shop();
  const other = await open('Sam Ode', 'sam@example.test');
  const theirs = other.page.events.length;
  const line = (id: string, more: string): string =>
    `  - { note: ${id}, by: "Dana Lee", at: "1970-01-01T00:16:40.000Z", ${more} }`;

  /* who adds it and when is said by the program; without a color and a size it has the first and the usual */
  const added = await addNote('root0000', 'Ask "Sam"\r\nabout this', {
    box: { x: 40.4, y: 60.6, width: 0, height: 0 },
  });
  assert.match(added.noteId, /^[0-9a-z]{25}$/);
  const first = line(
    added.noteId,
    'colour: yellow, box: { x: 40, y: 61, width: 220, height: 150 }, text: "Ask \\"Sam\\"\\nabout this"',
  );
  assert.equal(await onDisk('.adp'), ROOT + first + '\n');
  assert.deepEqual(lines('.adp'), ['+' + first]);
  assert.equal(git('status', '--porcelain'), ' M .adp\n');
  const kept = present(
    present(await level('root0000'), "(await level('root0000'))").notes.find(note => note.id === added.noteId),
    'the value',
  );
  assert.deepEqual(
    [kept.text, kept.colour, kept.author, kept.addedAt, kept.box?.width],
    ['Ask "Sam"\nabout this', 'yellow', 'Dana Lee', '1970-01-01T00:16:40.000Z', 220],
  );
  assert.equal(told(other.page.events.slice(theirs), 'Levels').length, 1);
  assert.deepEqual(await history(), ['Add a note to Shop', '', ['Add a note to Shop']]);

  /* only what is given changes, and the command says what it was */
  const changes: Array<[Parameters<typeof changeNote>[2], string, string]> = [
    [{ text: 'Asked' }, 'Edit', 'colour: yellow, box: { x: 40, y: 61, width: 220, height: 150 }, text: "Asked"'],
    [{ colour: 'blue' }, 'Recolor', 'colour: blue, box: { x: 40, y: 61, width: 220, height: 150 }, text: "Asked"'],
    [
      { box: { x: 5, y: 6, width: 220, height: 150 } },
      'Move',
      'colour: blue, box: { x: 5, y: 6, width: 220, height: 150 }, text: "Asked"',
    ],
    [
      { box: { x: 5, y: 6, width: 300, height: 10 } },
      'Resize',
      'colour: blue, box: { x: 5, y: 6, width: 300, height: 72 }, text: "Asked"',
    ],
    /* a place without a size keeps the size it has */
    [{ box: { x: 9, y: 8 } }, 'Move', 'colour: blue, box: { x: 9, y: 8, width: 300, height: 72 }, text: "Asked"'],
  ];
  for (const [change, what, now] of changes) {
    await changeNote('root0000', added.noteId, change);
    assert.deepEqual(lines('.adp'), ['+' + line(added.noteId, now)], what);
    assert.equal((await history())[0], `${what} a note on Shop`);
  }
  /* what it is already is no change, and no command */
  const commands = await history();
  await changeNote('root0000', added.noteId, {
    text: 'Asked',
    colour: 'blue',
    box: { x: 9, y: 8, width: 300, height: 72 },
  });
  assert.deepEqual(await history(), commands);
  await undo();
  assert.deepEqual(lines('.adp'), ['+' + line(added.noteId, nth(changes, 3)[2])]);
  await redo();

  /* a note somebody else wrote is removed with the line it is, and no other */
  assert.equal((await removeNote('root0000', 'n1')).message, 'Note deleted');
  assert.deepEqual(lines('.adp'), ['-' + NOTE, '+' + line(added.noteId, nth(changes, 4)[2])]);
  assert.deepEqual((await history())[0], 'Delete a note from Shop');
  await undo();
  assert.deepEqual(lines('.adp'), ['+' + line(added.noteId, nth(changes, 4)[2])]);
  for (let back = 0; back < 6; back++) {
    await undo();
  }
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(await onDisk('.adp'), ROOT);

  /* a level with a file nobody entered: its .adp is written for the note, and the file is entered with it */
  const second = await addNote('docs0000', 'Here', { colour: 'green' });
  assert.equal(lines('docs/.adp').length, 3);
  assert.match(nth(lines('docs/.adp'), 0), /^\+ {2}- \{ id: [0-9a-z]{25}, file: fresh\.md, name: "fresh", /);
  assert.equal(lines('docs/.adp')[1], '+canvas:');
  assert.match(
    nth(lines('docs/.adp'), 2),
    new RegExp(`^\\+  - \\{ note: ${second.noteId}, .*colour: green, .*text: "Here" \\}$`),
  );
});

test('a Markdown document shows as a note in the place of its card: its line keeps no text, typing changes its file, and taking it away shows the card where the note was', async () => {
  const { git, onDisk, lines, level, history, undo, addNote, changeNote, removeNote } = await shop();
  const shown = await addNote('root0000', '', {
    of: 'note0000',
    colour: 'blue',
    box: { x: 70, y: 80, width: 320, height: 240 },
  });
  const line = `  - { note: ${shown.noteId}, of: note0000, by: "Dana Lee", at: "1970-01-01T00:16:40.000Z", colour: blue, box: { x: 70, y: 80, width: 320, height: 240 } }`;
  assert.deepEqual(lines('.adp'), ['+' + line]);
  assert.deepEqual((await history())[0], 'Show Notes as a note');
  const kept = present(
    present(await level('root0000'), "(await level('root0000'))").notes.find(note => note.id === shown.noteId),
    'the value',
  );
  assert.deepEqual([kept.of, kept.text], ['note0000', '']);

  /* its text is the file: one command writes it, and the line of the .adp stays as it is */
  await changeNote('root0000', shown.noteId, { text: '# Notes\n\n- [ ] Ask Lee\n' });
  assert.equal(await onDisk('notes.md'), '# Notes\n\n- [ ] Ask Lee\n');
  assert.deepEqual(lines('.adp'), ['+' + line]);
  assert.equal((await history())[0], 'Edit Notes');
  /* its color is the line's */
  await changeNote('root0000', shown.noteId, { colour: 'green' });
  assert.deepEqual(lines('.adp'), ['+' + line.replace('colour: blue', 'colour: green')]);
  await undo();
  await undo();
  assert.equal(await onDisk('notes.md'), '# Notes\n');

  /* a second note of the same document, a note of what is no Markdown document and a text of its own are refused */
  assert.match((await refused(addNote('root0000', '', { of: 'note0000' }))).message, /shows as a note already/);
  assert.match((await refused(addNote('root0000', '', { of: 'docs0000' }))).message, /cannot show as a note/);
  assert.match((await refused(addNote('root0000', '', { of: 'guid0000' }))).message, /holds no item guid0000/);

  /* taken away, the card is back where the note was */
  await removeNote('root0000', shown.noteId);
  assert.deepEqual(lines('.adp'), ['+  - { place: note0000, x: 70, y: 80 }']);
  assert.equal((await history())[0], 'Show Notes as a card');
  await undo();
  await undo();
  assert.equal(git('status', '--porcelain'), '');
});

test('a note is refused where it cannot be: on what has no canvas, in a color notes do not have, longer than a note holds, and one that is gone', async () => {
  const { folder, addNote, changeNote, removeNote, history } = await shop();
  const before = await moments(folder);
  const code = async (asked: Promise<unknown>): Promise<[string, string]> => {
    const answer = await refused(asked);
    return [answer.code, answer.message];
  };
  assert.deepEqual(await code(addNote('note0000', 'x')), ['invalid', 'Notes has no canvas.']);
  assert.deepEqual(await code(addNote('root0000', 'x', { colour: 'plaid' })), ['invalid', 'A note cannot be plaid.']);
  assert.deepEqual(await code(addNote('root0000', 'x'.repeat(20001))), ['invalid', 'That is more than a note holds.']);
  assert.deepEqual(await code(changeNote('root0000', 'n1', { colour: 'plaid' })), [
    'invalid',
    'A note cannot be plaid.',
  ]);
  assert.deepEqual(await code(changeNote('root0000', 'none', { text: 'x' })), [
    'gone',
    'That note is no longer there.',
  ]);
  assert.deepEqual(await code(removeNote('docs0000', 'n1')), ['gone', 'That note is no longer there.']);
  assert.equal((await code(addNote('gone0000', 'x')))[0], 'gone');
  assert.deepEqual(await moments(folder), before);
  assert.deepEqual(await history(), ['', '', []]);
});

test('the settings of a level an error touches are not written', async () => {
  const files = {
    ...FILES,
    'docs/.adp': DOCS + CONFLICT,
    'wide/.user.adp': 'view: sideways\n',
    '.user.adp': CONFLICT,
  };
  const { folder, addNote, removeNote, setView, setShowAll, setLayout, resetLayout, history } = await shop(files);
  const before = await moments(folder);
  const refusal = async (asked: Promise<unknown>): Promise<string> => {
    const answer = await refused(asked);
    assert.equal(answer.code, 'disabled', answer.message);
    return answer.message;
  };
  assert.equal(await refusal(addNote('docs0000', 'x')), 'docs/.adp holds a conflict that is not resolved.');
  assert.equal(
    await refusal(setView('wide0000', ViewMode.LOGICAL)),
    'wide/.user.adp cannot be read. view is neither logical nor files.',
  );
  for (const asked of [
    setView('root0000', ViewMode.FILES),
    setShowAll('root0000', true),
    setLayout('root0000', []),
    resetLayout('root0000'),
  ]) {
    assert.equal(await refusal(asked), '.user.adp holds a conflict that is not resolved.');
  }
  /* what is beside it and is as it should be can be written: the notes of a level whose .user.adp is in conflict */
  await removeNote('root0000', 'n1');
  assert.deepEqual((await history())[2], ['Delete a note from Shop']);
  const now = await moments(folder);
  for (const path of Object.keys(now)) {
    if (path !== '.adp') {
      assert.equal(now[path], before[path], path);
    }
  }
});
