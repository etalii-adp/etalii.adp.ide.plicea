/* A link in a real workspace (FR-026, FR-038 to FR-040; research R12): it shows as the element the .adp in its root
   folder is, with what that holds under it; every item under it says the link it is read through, and every write
   there is refused with read-only where the link follows a branch or a tag (one that is read as it is checked out is
   changed where it is: beside-links.test.ts); a link that cannot be followed is an error with nothing under it, which leaves
   when it is repaired; and Link, a new branch or tag, and Update. In what git says a repository a link reads from a
   clone the program keeps is a root of its own (FR-041): with its branch, its log, its commits and their differences,
   and Update, and with nothing else. */
// tag: real git
import { leading, nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readdir, readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fromBinary } from '@bufbuild/protobuf';
import { Content } from '../../src/core/storage/gen/adp/storage/v1/content_pb';
import {
  ChangeState,
  Git,
  GitSnapshotSchema,
  RefKind,
  UpdateHow,
} from '../../src/core/storage/gen/adp/storage/v1/git_pb';
import { History } from '../../src/core/storage/gen/adp/storage/v1/history_pb';
import { Levels, ViewMode } from '../../src/core/storage/gen/adp/storage/v1/levels_pb';
import { Projects } from '../../src/core/storage/gen/adp/storage/v1/projects_pb';
import { Solution, SolutionChangesSchema, type Item } from '../../src/core/storage/gen/adp/storage/v1/solution_pb';
import { shortGuidOf } from '../../src/core/storage/ids';
import { Status } from '../../src/core/storage/gen/adp/storage/v1/status_pb';
import { Refused } from '../../src/core/storage/backend';
import { DiskProject } from '../../src/core/service/workspace/project';
import type { Watcher } from '../../src/core/service/workspace/files/watch';
import { adp, commit, moments, tempFolder, write } from './on-disk';
import { account, program, SILENT, told } from './program';
import { hierarchy, refused, wait } from './support';

const MD = 'kind: adp/document-markdown@0.0.1';
const HEADER = '# Shared settings of this folder. Committed with the project.\n';
/* a link as its own file has it: the repository, then the branch or tag and the root folder where it names them */
const linked = (id: string, name: string, to: { ref?: string; root?: string }, more: string[] = []): string =>
  adp(
    id,
    name,
    'structure-link',
    [],
    [
      ...more,
      'link:',
      '  repository: "."',
      ...(to.ref ? [`  ref: ${to.ref}`] : []),
      ...(to.root ? [`  root: ${to.root}`] : []),
    ],
  );
const WIDGET = linked('lwid0000', 'Widget', { root: 'parts/widget' });
const GADGET = linked('lgad0000', 'Gadget', { ref: 'main', root: 'parts/gadget' }, ['icon: lock']);
const SHOP = adp('root0000', 'Shop', 'structure-solution', [
  'id: docs0000, folder: docs',
  'id: lwid0000, folder: widget',
  'id: lgad0000, folder: gadget',
]);
const PART = adp(
  'pwid0000',
  'Widget part',
  'structure-area',
  [`id: wnot0000, file: notes.md, name: "Notes", ${MD}`, 'id: winn0000, folder: inner'],
  ['icon: puzzle', 'accepts: [adp/document-markdown, adp/structure-group]'],
  [
    'place: wnot0000, x: 10, y: 20',
    'from: wnot0000, to: winn0000',
    'note: n1, by: "Priya Nair", at: "2026-11-30T09:00:00.000Z", colour: yellow, box: { x: 1, y: 2, width: 30, height: 40 }, text: "Of the part"',
  ],
);
const FILES: Record<string, string> = {
  'shop/.adp': SHOP,
  'shop/.gitignore': '.user.adp\npreview.cache\n',
  'shop/.gitattributes': '.adp text eol=lf merge=union\n',
  'shop/docs/.adp': adp(
    'docs0000',
    'Docs',
    'structure-group',
    [`id: guid0000, file: guide.md, name: "Guide", ${MD}`],
    ['accepts: [adp/document-markdown, adp/structure-area]'],
  ),
  'shop/docs/guide.md': '# Guide\n',
  'shop/widget/.adp': WIDGET,
  'shop/gadget/.adp': GADGET,
  'parts/widget/.adp': PART,
  'parts/widget/notes.md': '# Notes of the widget\n',
  'parts/widget/readme.txt': 'Beside the elements.\n',
  'parts/widget/inner/.adp': adp('winn0000', 'Inner', 'structure-group', [
    `id: wdee0000, file: deep.md, name: "Deep", ${MD}`,
  ]),
  'parts/widget/inner/deep.md': '# Deep\n',
  'parts/gadget/.adp': adp('pgad0000', 'Gadget part', 'structure-group', [
    `id: gman0000, file: manual.md, name: "Manual", ${MD}`,
  ]),
  'parts/gadget/manual.md': '# Manual\n',
  'parts/alias/.adp': linked('alia0000', 'Alias', { root: 'parts/widget' }),
};

async function shop(files: Record<string, string> = FILES, watcher: Watcher = SILENT) {
  const repository = join(await tempFolder('linked'), 'clone');
  await write(repository, files);
  const git = commit(repository);
  const folder = join(repository, 'shop');
  const { workspace, home } = await program({
    watching: { watcher, timing: { settleMs: 1, longestMs: 5, againMs: 50 } },
  });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  const projectId = present((await page.wire.call(Projects.method.add, { folder })).project, 'its project').id;
  await page.wire.call(Projects.method.open, { projectId });
  const call = page.wire.call.bind(page.wire);
  const read = async (): Promise<Item[]> => (await hierarchy(page.wire, projectId)).items;
  await read();
  const item = async (path: string): Promise<Item> => {
    const found = (await read()).find(one => one.path === path);
    if (!found) {
      throw new Error(`No item is at ${path}.`);
    }
    return found;
  };
  /* every item but the root as "path | name | kind | id | the link it is read through" */
  const items = async (): Promise<string[]> =>
    (await read()).slice(1).map(one => [one.path, one.name, one.kind, one.id, one.fromLink].join(' | '));
  const problems = async (): Promise<string[]> =>
    (await call(Status.method.read, { projectId })).problems.map(problem => `${problem.code}: ${problem.message}`);
  /* a file of the repository changed by somebody else, and the program told so */
  const changed = async (path: string, text: string): Promise<void> => {
    await writeFile(join(repository, 'shop', path), text);
    await workspace.opened.changed(projectId, [path]);
  };
  const head = (at = 'HEAD'): string => git('rev-parse', at).trim();
  return {
    repository,
    folder,
    home,
    git,
    workspace,
    page,
    projectId,
    call,
    read,
    item,
    items,
    problems,
    changed,
    head,
  };
}
const upserted = (events: ReturnType<typeof told>): string[][] =>
  events.map(event =>
    fromBinary(SolutionChangesSchema, event.changes)
      .upserted.map(one => one.name)
      .sort(),
  );

test('a link shows as the element it leads to, with what that holds under it, and nothing is written', async () => {
  const { home, git, call, projectId, item, items, problems, head } = await shop();
  assert.deepEqual(await items(), [
    'docs | Docs | structure-group | docs0000 | ',
    'docs/guide.md | Guide | document-markdown | guid0000 | ',
    /* the link's own id and name, the kind of what it leads to, and its items each say the link they come through */
    'widget | Widget | structure-area | lwid0000 | ',
    'widget/notes.md | Notes | document-markdown | wnot0000 | lwid0000',
    'widget/inner | Inner | structure-group | winn0000 | lwid0000',
    'widget/inner/deep.md | Deep | document-markdown | wdee0000 | lwid0000',
    'gadget | Gadget | structure-group | lgad0000 | ',
    'gadget/manual.md | Manual | document-markdown | gman0000 | lgad0000',
  ]);
  assert.deepEqual(await problems(), []);

  /* what a link says of itself: where it leads, what it can follow, and the commit it reads */
  const widget = await item('widget');
  assert.deepEqual(
    [widget.link?.repository, widget.link?.ref, widget.link?.root, widget.link?.resolved, widget.link?.refs],
    ['.', '', 'parts/widget', '', ['main']],
  );
  /* the icon and what it takes are those of what it leads to, where the link has none of its own */
  assert.deepEqual(
    [widget.icon, widget.accepts, widget.container, widget.childCount],
    ['puzzle', ['document-markdown', 'structure-group'], true, 2],
  );
  assert.deepEqual(widget.files, ['readme.txt']);
  assert.deepEqual(
    widget.flows.map(flow => [flow.fromId, flow.toId]),
    [['wnot0000', 'winn0000']],
  );
  const gadget = await item('gadget');
  assert.deepEqual(
    [gadget.link?.repository, gadget.link?.ref, gadget.link?.root, gadget.link?.resolved, gadget.link?.refs],
    ['.', 'main', 'parts/gadget', head().slice(0, 7), ['main']],
  );
  assert.equal(gadget.icon, 'lock');
  /* an item under a link has no link of its own */
  assert.equal((await item('widget/inner')).link, undefined);

  /* its canvas is that of the folder it leads to */
  const levels = (await call(Levels.method.read, { projectId })).levels;
  const level = present(
    levels.find(one => one.itemId === 'lwid0000'),
    'the one asked of levels',
  );
  assert.deepEqual(
    [
      level.layout.map(place => [place.itemId, place.x, place.y]),
      level.notes.map(note => [note.id, note.text, note.author]),
    ],
    [[['wnot0000', 10, 20]], [['n1', 'Of the part', 'Priya Nair']]],
  );

  /* a document under a link is read from where the link leads: it is edited there where the folder is read as it is
     checked out, and not where it is of a branch */
  const notes = await call(Content.method.read, { projectId, itemId: 'wnot0000' });
  assert.deepEqual([notes.text, notes.readOnly, notes.editable], ['# Notes of the widget\n', false, true]);
  const manual = await call(Content.method.read, { projectId, itemId: 'gman0000' });
  assert.deepEqual([manual.text, manual.readOnly, manual.editable], ['# Manual\n', true, false]);
  const beside = await call(Content.method.readFile, { projectId, ownerId: 'lwid0000', path: 'readme.txt' });
  assert.deepEqual([beside.text, beside.readOnly, beside.editable], ['Beside the elements.\n', false, true]);
  /* the link's own file is the project's: it says that it is a link, and is edited as any settings file */
  const own = await call(Content.method.readFile, { projectId, ownerId: 'lwid0000', path: '.adp' });
  assert.deepEqual([own.text, own.readOnly, own.editable, own.syntax], [WIDGET, false, true, 'settings']);

  /* the branch is read from a clone in the data folder; the project's own repository has nothing of it */
  const kept = await readdir(join(home, 'data', 'links'));
  assert.equal(kept.length, 1);
  assert.deepEqual(await readdir(join(home, 'data', 'links', nth(kept, 0), 'trees')), ['main']);
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(git('worktree', 'list').trim().split('\n').length, 1);
});

test("every write under a link that follows a branch is refused as read-only, and the link itself is the project's own", async () => {
  const { repository, folder, git, call, projectId, items, page } = await shop({
    ...FILES,
    'parts/gadget/.adp': present(FILES['parts/gadget/.adp'], "FILES['parts/gadget/.adp']").replace(
      'items:\n',
      'items:\n  - { id: ginn0000, folder: inner }\n',
    ),
    'parts/gadget/readme.txt': 'Beside the elements.\n',
    'parts/gadget/inner/.adp': adp('ginn0000', 'Inner', 'structure-group', [
      `id: gdee0000, file: deep.md, name: "Deep", ${MD}`,
    ]),
    'parts/gadget/inner/deep.md': '# Deep\n',
  });
  const before = await moments(join(repository, 'parts'));
  const no = async (run: Promise<unknown>, from: string, what: string): Promise<void> => {
    const answer = await refused(run);
    assert.deepEqual([answer.code, answer.message], ['read-only', `Read-only, from ${from}`], what);
  };
  const version = async (itemId: string): Promise<string> =>
    (await call(Content.method.read, { projectId, itemId })).version;
  /* the part has a level under it too */
  for (const [link, child, level, from] of [['lgad0000', 'gman0000', 'ginn0000', 'Gadget @ main']] as const) {
    await no(
      call(Solution.method.add, { projectId, parentId: link, kind: 'document-markdown' }),
      from,
      'adding to the link',
    );
    await no(call(Solution.method.rename, { projectId, itemId: child, name: 'Other' }), from, 'renaming');
    await no(
      call(Solution.method.renameFile, { projectId, itemId: child, name: 'other.md', path: '' }),
      from,
      'renaming a file',
    );
    await no(
      call(Solution.method.addFile, { projectId, ownerId: link, name: 'other.txt', folder: '' }),
      from,
      'adding a file',
    );
    await no(call(Solution.method.delete, { projectId, itemId: child }), from, 'deleting');
    await no(
      call(Solution.method.move, { projectId, itemId: child, parentId: 'docs0000', beforeId: '' }),
      from,
      'moving out',
    );
    await no(
      call(Solution.method.move, { projectId, itemId: 'guid0000', parentId: link, beforeId: '' }),
      from,
      'moving in',
    );
    await no(call(Solution.method.move, { projectId, itemId: child, parentId: link, beforeId: '' }), from, 'ordering');
    await no(call(Solution.method.setIcon, { projectId, itemId: child, icon: 'lock' }), from, 'an icon');
    await no(
      call(Git.method.setIgnored, { projectId, ownerId: link, path: 'readme.txt', ignored: true }),
      from,
      'ignoring a file beside the elements',
    );
    await no(
      call(Content.method.write, { projectId, itemId: child, baseVersion: await version(child), text: '# Other\n' }),
      from,
      'saving a document',
    );
    await no(
      call(Levels.method.addNote, { projectId, itemId: link, text: 'A note', colour: 'yellow' }),
      from,
      'a note',
    );
    await no(
      call(Solution.method.link, {
        projectId,
        parentId: child,
        repository: '.',
        name: 'In',
        ref: '',
        root: 'parts/gadget',
      }),
      from,
      'linking under it',
    );
    await no(
      call(Solution.method.setRef, { projectId, itemId: child, ref: 'main' }),
      from,
      'a ref of an item under it',
    );
    await no(
      call(Solution.method.add, { projectId, parentId: level, kind: 'document-markdown' }),
      from,
      'adding to a level under it',
    );
    await no(
      call(Levels.method.setLayout, { projectId, itemId: level, places: [{ itemId: 'gdee0000', x: 1, y: 2 }] }),
      from,
      'a layout under it',
    );
    await no(call(Levels.method.setView, { projectId, itemId: level, view: ViewMode.FILES }), from, 'a view under it');
    await no(
      call(Content.method.writeFile, {
        projectId,
        ownerId: link,
        path: 'readme.txt',
        baseVersion: '',
        text: 'Other\n',
      }),
      from,
      'saving a file beside',
    );
  }
  const into = await refused(
    call(Solution.method.link, {
      projectId,
      parentId: 'lgad0000',
      repository: '.',
      name: 'In',
      ref: '',
      root: 'parts/widget',
    }),
  );
  assert.deepEqual([into.code, into.message], ['invalid', 'A repository cannot be linked into Gadget.']);
  /* nothing where a link leads was touched, in the folder as in the clone the program keeps */
  assert.deepEqual(await moments(join(repository, 'parts')), before);
  assert.equal(git('status', '--porcelain'), '');

  /* The link is an element of the project: where a person puts it on the canvas is kept beside its own file, and it
     is renamed, given an icon, moved and deleted as any other. */
  await call(Levels.method.setLayout, { projectId, itemId: 'lwid0000', places: [{ itemId: 'wnot0000', x: 5, y: 6 }] });
  assert.equal(
    await readFile(join(folder, 'widget', '.user.adp'), 'utf8').then(text =>
      text.includes('place: wnot0000, x: 5, y: 6'),
    ),
    true,
  );
  const level = present(
    (await call(Levels.method.read, { projectId })).levels.find(one => one.itemId === 'lwid0000'),
    'the value',
  );
  assert.deepEqual(
    level.ownLayout.map(place => [place.itemId, place.x, place.y]),
    [['wnot0000', 5, 6]],
  );

  /* its name is in its own .adp, and its folder keeps its name */
  await call(Solution.method.rename, { projectId, itemId: 'lwid0000', name: 'Widget of ours' });
  await call(Solution.method.setIcon, { projectId, itemId: 'lwid0000', icon: 'star' });
  assert.equal(
    await readFile(join(folder, 'widget', '.adp'), 'utf8'),
    linked('lwid0000', 'Widget of ours', { root: 'parts/widget' }, ['icon: star']),
  );
  /* it goes where the element it shows as may go */
  const misplaced = await refused(
    call(Solution.method.move, { projectId, itemId: 'lgad0000', parentId: 'docs0000', beforeId: '' }),
  );
  assert.deepEqual([misplaced.code, misplaced.message], ['invalid', 'Docs does not take group.']);
  await call(Solution.method.move, { projectId, itemId: 'lwid0000', parentId: 'docs0000', beforeId: '' });
  assert.deepEqual(
    (await items()).filter(one => one.includes('widget')),
    [
      'docs/widget | Widget of ours | structure-area | lwid0000 | ',
      'docs/widget/notes.md | Notes | document-markdown | wnot0000 | lwid0000',
      'docs/widget/inner | Inner | structure-group | winn0000 | lwid0000',
      'docs/widget/inner/deep.md | Deep | document-markdown | wdee0000 | lwid0000',
    ],
  );
  const from = page.events.length;
  const gone = await call(Solution.method.delete, { projectId, itemId: 'lwid0000' });
  assert.equal(gone.message, 'Deleted Widget of ours');
  assert.deepEqual(
    (await items()).filter(one => one.includes('widget')),
    [],
  );
  assert.ok(told(page.events.slice(from), 'Solution').length > 0);
  /* what it led to is as it was, and Undo brings the link back with what is under it */
  assert.deepEqual(await moments(join(repository, 'parts')), before);
  await call(History.method.undo, { projectId });
  assert.equal((await items()).filter(one => one.includes('widget')).length, 4);
});

test('a path under a link that follows a branch is none the project writes, whoever asks, and the files of the link itself are', async () => {
  const { folder, workspace } = await shop();
  const disk = await DiskProject.open('p', folder, workspace.catalogue, workspace.links);
  await disk.ready();
  for (const path of ['gadget/manual.md', 'gadget/new.md', 'gadget/inner/.adp', 'gadget/./.adp']) {
    assert.throws(
      () => {
        disk.writable(path);
      },
      (error: unknown) => error instanceof Refused && error.code === 'read-only',
      path,
    );
  }
  for (const path of ['widget', 'widget/.adp', 'widget/.user.adp', 'docs/guide.md', '.adp']) {
    disk.writable(path);
  }
  /* what is under a link that is read as it is checked out is written where it is */
  for (const path of ['widget/notes.md', 'widget/inner', 'widget/inner/.adp', 'widget/new.md', 'widget/./.adp']) {
    disk.writable(path);
  }
  /* where a path under a link is read from: the folder the link leads to, and the link's own files where it is */
  assert.equal(await disk.absolute('widget/notes.md'), join(folder, '..', 'parts', 'widget', 'notes.md'));
  assert.equal(await disk.absolute('widget/.adp'), join(folder, 'widget', '.adp'));
  assert.equal(await disk.absolute('widget/./.adp'), join(folder, '..', 'parts', 'widget', '.adp'));
});

test('a link that cannot be followed is an error with nothing under it, and leaves when it is repaired', async () => {
  const { call, projectId, items, problems, changed, page, item } = await shop();
  const under = async (): Promise<string[]> => (await items()).filter(one => one.startsWith('widget'));
  assert.equal((await under()).length, 4);
  assert.deepEqual(await problems(), []);
  await call(Solution.method.expand, { projectId, itemId: 'lwid0000' });

  /* its root is changed by hand to a folder that is not there */
  let from = page.events.length;
  await changed('widget/.adp', WIDGET.replace('parts/widget', 'parts/nowhere'));
  assert.deepEqual(await problems(), [
    'link: widget/.adp is a link that cannot be followed. This repository has no folder parts/nowhere.',
  ]);
  /* it shows as a link, and nothing is under it */
  assert.deepEqual(await under(), ['widget | Widget | structure-link | lwid0000 | ']);
  const broken = await item('widget');
  assert.deepEqual(
    [broken.container, broken.childCount, broken.files, broken.link?.root],
    [false, 0, [], 'parts/nowhere'],
  );
  const first = told(page.events.slice(from), 'Solution').map(event =>
    fromBinary(SolutionChangesSchema, event.changes),
  );
  assert.deepEqual(
    [first.flatMap(change => change.upserted.map(one => one.name)), first.flatMap(change => change.removed).sort()],
    [['Widget'], ['winn0000', 'wnot0000']],
  );
  assert.equal(told(page.events.slice(from), 'Status').length, 1);
  /* the error is about the link, names its own file, and that file opens as text to be put right */
  const [problem] = leading((await call(Status.method.read, { projectId })).problems, 1);
  assert.deepEqual(
    [problem.itemId, problem.paths, problem.disables, problem.action?.label, problem.action?.path],
    ['lwid0000', ['widget/.adp'], true, 'Open as Text', 'widget/.adp'],
  );
  /* the link is not changed by a tool while it is wrong: only its text is */
  assert.equal(
    (await refused(call(Solution.method.rename, { projectId, itemId: 'lwid0000', name: 'Other' }))).code,
    'disabled',
  );
  const own = await call(Content.method.readFile, { projectId, ownerId: 'lwid0000', path: '.adp' });
  assert.equal(own.editable, true);

  /* repaired in its text, the error is gone and what it leads to is there again, without the project being opened
     again */
  from = page.events.length;
  await call(Content.method.writeFile, {
    projectId,
    ownerId: 'lwid0000',
    path: '.adp',
    baseVersion: own.version,
    text: WIDGET,
  });
  assert.deepEqual(await problems(), []);
  assert.equal((await under()).length, 4);
  assert.deepEqual(
    upserted(told(page.events.slice(from), 'Solution'))
      .flat()
      .includes('Notes'),
    true,
  );
  assert.equal(told(page.events.slice(from), 'Status').length, 1);

  /* every way a link leads nowhere is said in words */
  for (const [to, why] of [
    [{ root: 'shop' }, "It leads back to its own project: shop holds the project's folder."],
    [{ ref: 'gone', root: 'parts/widget' }, 'This repository has no branch or tag called gone.'],
    [{ root: 'parts' }, 'parts holds no project: it has no .adp file.'],
    [{ root: 'parts/alias' }, 'parts/alias is a link itself, and a link leads to a project.'],
    [
      { root: 'shop/../parts/widget' },
      '"shop/../parts/widget" is not a folder of a repository: a root is written as docs/handbook.',
    ],
  ] as const) {
    await changed('widget/.adp', linked('lwid0000', 'Widget', to));
    assert.deepEqual(await problems(), [`link: widget/.adp is a link that cannot be followed. ${why}`]);
    assert.deepEqual(await under(), ['widget | Widget | structure-link | lwid0000 | ']);
    /* where its repository was read, the link still says what it could follow */
    if ('ref' in to) {
      assert.deepEqual((await item('widget')).link?.refs, ['main']);
    }
  }
  /* a link with no place named */
  await changed('widget/.adp', adp('lwid0000', 'Widget', 'structure-link'));
  assert.ok((await problems()).length > 0);
  assert.equal((await under()).length, 1);
  await changed('widget/.adp', WIDGET);
  assert.deepEqual(await problems(), []);
  assert.equal((await under()).length, 4);
});

test('Link makes a link that is followed, a link follows another branch or tag, and Update reads where its branch is now', async () => {
  const { repository, folder, git, call, projectId, item, items, problems, head, page } = await shop();
  const linkIn = (parentId: string, from: string, name: string, ref: string, root: string) =>
    call(Solution.method.link, { projectId, parentId, repository: from, name, ref, root });
  const under = async (path: string): Promise<string[]> => (await items()).filter(one => one.startsWith(path));
  const first = head();

  /* Link: a folder with an .adp of the kind of a link, entered as the last line of its level */
  const made = await linkIn('docs0000', '.', 'Manuals', 'main', 'parts/gadget');
  assert.match(made.itemId, /^[0-9a-z]{25}$/);
  assert.equal(made.message, 'Manuals is linked. Its items continue the hierarchy here.');
  assert.equal(
    await readFile(join(folder, 'docs', 'manuals', '.adp'), 'utf8'),
    `${HEADER}id: ${made.itemId}\nname: "Manuals"\nkind: adp/structure-link@0.0.1\nlink:\n  repository: "."\n  ref: main\n  root: parts/gadget\n`,
  );
  assert.deepEqual(
    git('diff', '--', 'shop/docs/.adp')
      .split('\n')
      .filter(line => /^[-+] /.test(line)),
    [`+  - { id: ${made.itemId}, folder: manuals }`],
  );
  /* it is followed at once; an id the project has already, as of a folder that is linked twice, is not carried twice,
     and is no error */
  assert.deepEqual(await under('docs/manuals'), [
    `docs/manuals | Manuals | structure-group | ${made.itemId} | `,
    `docs/manuals/manual.md | Manual | document-markdown | ${shortGuidOf('twice\ndocs/manuals/manual.md')} | ${made.itemId}`,
  ]);
  assert.deepEqual(await problems(), []);
  /* it is a command: Undo takes it back, and Redo makes it again */
  await call(History.method.undo, { projectId });
  assert.equal(git('status', '--porcelain'), '');
  assert.deepEqual(await under('docs/manuals'), []);
  await call(History.method.redo, { projectId });
  assert.equal((await under('docs/manuals')).length, 2);

  /* a link that would lead nowhere is refused in the words that say why, and nothing is made of it */
  const invalid = async (run: Promise<unknown>, message: string): Promise<void> => {
    const answer = await refused(run);
    assert.deepEqual([answer.code, answer.message], ['invalid', message]);
  };
  await invalid(
    linkIn('docs0000', '.', 'Nowhere', '', 'parts/nowhere'),
    'This repository has no folder parts/nowhere.',
  );
  await invalid(
    linkIn('docs0000', '.', 'Back', '', 'shop/docs'),
    "It leads back to its own project: shop/docs is in the project's folder.",
  );
  await invalid(
    linkIn('docs0000', '.', 'Gone', 'gone', 'parts/gadget'),
    'This repository has no branch or tag called gone.',
  );
  await invalid(
    linkIn('docs0000', ' ', 'None', 'main', ''),
    'Name the repository, or . for the one this project is in.',
  );
  await invalid(
    linkIn('docs0000', join(repository, '..', 'elsewhere.git'), 'Else', '', ''),
    'It names a repository and no branch or tag of it.',
  );
  await invalid(
    linkIn('docs0000', '.', 'Up', '', '../clone/parts/widget'),
    '"../clone/parts/widget" is not a folder of a repository: a root is written as docs/handbook.',
  );
  await invalid(linkIn('docs0000', '.', 'A/name', '', 'parts/widget'), 'A name cannot contain \\ / : * ? " < > |');
  await invalid(linkIn('guid0000', '.', 'In a file', '', 'parts/widget'), 'Guide does not hold items.');
  assert.equal((await refused(linkIn('docs0000', '.', 'Manuals', '', 'parts/widget'))).code, 'taken');
  assert.deepEqual((await readdir(join(folder, 'docs'))).sort(), ['.adp', 'guide.md', 'manuals']);

  /* another repository, by its address; with no name it is called as the project it leads to is */
  const address = join(repository, '..', 'other.git');
  execFileSync('git', ['clone', '--quiet', '--bare', repository, address]);
  const other = await linkIn('root0000', address, '', 'main', 'parts/widget');
  const theirs = await item('widget-part');
  assert.deepEqual(
    [
      theirs.id,
      theirs.name,
      theirs.kind,
      theirs.link?.repository,
      theirs.link?.ref,
      theirs.link?.root,
      theirs.link?.resolved,
    ],
    [other.itemId, 'Widget part', 'structure-area', address, 'main', 'parts/widget', first.slice(0, 7)],
  );
  assert.equal((await under('widget-part')).length, 4);
  assert.equal(
    (
      await refused(
        call(Solution.method.rename, { projectId, itemId: (await item('widget-part/inner')).id, name: 'X' }),
      )
    ).code,
    'read-only',
  );

  /* the repository goes on: a tag where it was, and a commit that gives the gadget another document */
  git('tag', 'v1');
  await write(repository, {
    'parts/gadget/.adp': adp('pgad0000', 'Gadget part', 'structure-group', [
      `id: gman0000, file: manual.md, name: "Manual", ${MD}`,
      `id: gmor0000, file: more.md, name: "More", ${MD}`,
    ]),
    'parts/gadget/more.md': '# More\n',
  });
  git('add', 'parts');
  git('commit', '--quiet', '-m', 'More of the gadget');
  const second = head();
  /* what follows the branch is where it was until it is updated */
  assert.equal((await under('gadget')).length, 2);

  /* another branch or tag to follow is written in the link's own file */
  const to = await call(Solution.method.setRef, { projectId, itemId: 'lgad0000', ref: 'v1' });
  assert.equal(to.message, 'Gadget now follows v1');
  assert.equal(await readFile(join(folder, 'gadget', '.adp'), 'utf8'), GADGET.replace('ref: main', 'ref: v1'));
  const tagged = await item('gadget');
  assert.deepEqual(
    [tagged.link?.ref, tagged.link?.resolved, tagged.link?.refs],
    ['v1', first.slice(0, 7), ['main', 'v1']],
  );
  assert.equal((await call(Solution.method.setRef, { projectId, itemId: 'lgad0000', ref: 'v1' })).message, '');
  await invalid(
    call(Solution.method.setRef, { projectId, itemId: 'lgad0000', ref: 'gone' }),
    'This repository has no branch or tag called gone.',
  );
  await invalid(
    call(Solution.method.setRef, { projectId, itemId: 'docs0000', ref: 'main' }),
    'Docs is not a linked repository.',
  );
  assert.equal(await readFile(join(folder, 'gadget', '.adp'), 'utf8'), GADGET.replace('ref: main', 'ref: v1'));
  await call(History.method.undo, { projectId });
  assert.equal(await readFile(join(folder, 'gadget', '.adp'), 'utf8'), GADGET);
  assert.equal((await item('gadget')).link?.resolved, first.slice(0, 7));

  /* Update asks the repository and reads where the branch is now: under this link, and under every link that reads
     the same branch */
  const from = page.events.length;
  const updated = await call(Solution.method.updateLink, { projectId, itemId: 'lgad0000' });
  assert.equal(updated.message, `Gadget is updated to ${second.slice(0, 7)} of main`);
  assert.deepEqual(await under('gadget'), [
    'gadget | Gadget | structure-group | lgad0000 | ',
    'gadget/manual.md | Manual | document-markdown | gman0000 | lgad0000',
    'gadget/more.md | More | document-markdown | gmor0000 | lgad0000',
  ]);
  assert.equal((await item('gadget')).link?.resolved, second.slice(0, 7));
  assert.equal((await under('docs/manuals')).length, 3);
  assert.equal((await item('docs/manuals')).link?.resolved, second.slice(0, 7));
  assert.ok(told(page.events.slice(from), 'Solution').length > 0, 'No window was told what the update brought.');
  assert.deepEqual(await problems(), []);
  assert.equal(
    (await call(Solution.method.updateLink, { projectId, itemId: 'lgad0000' })).message,
    'Gadget is up to date with main',
  );
  /* a folder that is read as it is checked out has nothing to update, and an item that is no link is refused */
  assert.equal(
    (await call(Solution.method.updateLink, { projectId, itemId: 'lwid0000' })).message,
    'Widget is read as it is checked out',
  );
  await invalid(
    call(Solution.method.updateLink, { projectId, itemId: 'docs0000' }),
    'Docs is not a linked repository.',
  );
  /* a remote that cannot be asked is said in git's words, and the link stays as it is */
  execFileSync('git', ['-C', address, 'update-ref', '-d', 'refs/heads/main']);
  const asked = await refused(call(Solution.method.updateLink, { projectId, itemId: other.itemId }));
  assert.deepEqual([asked.code, asked.message], ['git', `${address} has no branch or tag called main.`]);
  assert.equal((await under('widget-part')).length, 4);
});

test('what changes in a folder a link leads to as it is checked out shows under the link', async () => {
  const watched = new Map<string, (path: string | null) => void>();
  const watcher: Watcher = (folder, hint) => {
    watched.set(folder, hint);
    return () => watched.delete(folder);
  };
  const { repository, home, call, projectId, items, problems, page } = await shop(FILES, watcher);
  const part = join(repository, 'parts', 'widget');
  const until = async (met: () => boolean | Promise<boolean>, what: string): Promise<void> => {
    for (let tries = 0; tries < 400; tries++) {
      if (await met()) {
        return;
      }
      await wait(5);
    }
    throw new Error(what);
  };
  assert.deepEqual(await problems(), []);
  await until(() => watched.has(part), 'The folder the link leads to is not watched.');
  /* a work tree the program keeps changes only when its link is updated, and is not watched */
  assert.deepEqual(
    [...watched.keys()].filter(folder => folder.startsWith(join(home, 'data'))),
    [],
  );

  await call(Solution.method.expand, { projectId, itemId: 'lwid0000' });
  const from = page.events.length;
  await writeFile(join(part, 'notes.md'), '# Changed where it is checked out\n');
  await writeFile(join(part, 'fresh.md'), '# Fresh\n');
  await mkdir(join(part, 'inner', 'deeper'));
  await writeFile(join(part, 'inner', 'deeper', '.adp'), adp('wdpr0000', 'Deeper', 'structure-group'));
  for (const path of ['notes.md', 'fresh.md', join('inner', 'deeper'), join('inner', 'deeper', '.adp')]) {
    present(watched.get(part), 'watched.get(part)')(path);
  }
  await until(
    async () => (await items()).some(one => one.startsWith('widget/fresh.md')),
    'A new file under the link does not show.',
  );
  const now = await items();
  assert.ok(
    now.includes(`widget/fresh.md | fresh | document-markdown | ${shortGuidOf('widget/fresh.md')} | lwid0000`),
    now.join('\n'),
  );
  assert.ok(now.includes('widget/inner/deeper | Deeper | structure-group | wdpr0000 | lwid0000'), now.join('\n'));
  assert.equal(
    (await call(Content.method.read, { projectId, itemId: 'wnot0000' })).text,
    '# Changed where it is checked out\n',
  );
  assert.deepEqual(
    upserted(told(page.events.slice(from), 'Solution'))
      .flat()
      .includes('fresh'),
    true,
  );
  assert.ok(
    told(page.events.slice(from), 'Content').length > 0,
    'No window was told that a document under the link is another.',
  );

  /* a link that is gone is no longer watched */
  await call(Solution.method.delete, { projectId, itemId: 'lwid0000' });
  await until(() => !watched.has(part), 'The folder of a link that is gone is still watched.');
  assert.equal(await stat(part).then(about => about.isDirectory()), true);
});

test('a linked repository is a root of its own in what git says: its branch, its log, its commits, and Update', async () => {
  const { repository, git, call, projectId, problems, head, page } = await shop();
  const root = 'lgad0000';
  const first = head();
  const roots = async () =>
    (await call(Git.method.read, { projectId })).roots.map(one => ({
      id: one.id,
      name: one.name,
      at: one.branch || `(${one.detached})`,
      readOnly: one.readOnly,
      refs: one.refs.map(ref => `${ref.kind === RefKind.TAG ? 'tag ' : ''}${ref.label} ${ref.hash}`),
    }));
  const until = async (met: () => boolean | Promise<boolean>, what: string): Promise<void> => {
    for (let tries = 0; tries < 400; tries++) {
      if (await met()) {
        return;
      }
      await wait(5);
    }
    throw new Error(what);
  };

  /* the project's own repository is the first, and the link that follows a branch is one beside it, which is only
     read; the folder a link reads as it is checked out is one too, and is changed here */
  const [own, ...beside] = leading(await roots(), 1);
  assert.deepEqual([own.id, own.at, own.readOnly], ['', 'main', false]);
  assert.deepEqual(beside, [
    { id: root, name: 'Gadget', at: 'main', readOnly: true, refs: [`main ${first.slice(0, 7)}`] },
    { id: 'lwid0000', name: 'Widget', at: 'main', readOnly: false, refs: [`main ${first.slice(0, 7)}`] },
  ]);

  /* the repository goes on: a tag where it was, and a commit that gives the gadget another document */
  git('tag', 'v1');
  await write(repository, {
    'parts/gadget/.adp': adp('pgad0000', 'Gadget part', 'structure-group', [
      `id: gman0000, file: manual.md, name: "Manual", ${MD}`,
      `id: gmor0000, file: more.md, name: "More", ${MD}`,
    ]),
    'parts/gadget/more.md': '# More\n',
    'parts/widget/notes.md': '# Not of the gadget\n',
  });
  git('add', 'parts');
  git('commit', '--quiet', '-m', 'More of the gadget\n\nAnd a line of the widget.');
  const second = head();

  /* its log is that of the branch the link follows, as the link reads it: until it is updated, where it was */
  const log = async (more: object = {}): Promise<string[]> =>
    (await call(Git.method.log, { projectId, root, ...more })).commits.map(one => `${one.hash} ${one.message}`);
  assert.deepEqual(await log(), [`${first.slice(0, 7)} As it was written`]);
  /* the log of the project's own repository is its own, as it was */
  assert.deepEqual(
    (await call(Git.method.log, { projectId })).commits.map(one => one.message),
    ['As it was written'],
  );

  /* Update asks its remote and reads where the branch is now: the commits that came in, and the files of the link
     they changed, each under the link and of its item */
  const from = page.events.length;
  const updated = await call(Git.method.update, { projectId, root });
  assert.equal(updated.message, `Gadget is updated to ${second.slice(0, 7)} of main`);
  assert.deepEqual(
    updated.commits.map(one => `${one.hash} ${one.message}`),
    [`${second.slice(0, 7)} More of the gadget`],
  );
  const added = [
    { path: 'gadget/.adp', state: ChangeState.MODIFIED, itemId: root },
    { path: 'gadget/more.md', state: ChangeState.ADDED, itemId: 'gmor0000' },
  ];
  const filesOf = (files: Array<{ path: string; state: ChangeState; itemId: string }>) =>
    files.map(({ path, state, itemId }) => ({ path, state, itemId }));
  assert.deepEqual(filesOf(updated.files), added);
  await until(() => told(page.events.slice(from), 'Git').length > 0, 'No window was told that the root is another.');
  assert.deepEqual(nth(await roots(), 1).refs, [`main ${second.slice(0, 7)}`, `tag v1 ${first.slice(0, 7)}`]);
  assert.deepEqual(await log(), [`${second.slice(0, 7)} More of the gadget`, `${first.slice(0, 7)} As it was written`]);
  /* kept to an item under the link, and to a text */
  assert.deepEqual(await log({ file: { itemId: 'gmor0000' } }), [`${second.slice(0, 7)} More of the gadget`]);
  assert.deepEqual(await log({ text: 'written' }), [`${first.slice(0, 7)} As it was written`]);
  assert.equal((await call(Git.method.update, { projectId, root })).message, 'Gadget is up to date with main');

  /* a commit of it: its whole message, the files of the link's folder it changed and nothing beside them, and the
     branches that have it */
  const commit = await call(Git.method.readCommit, { projectId, root, hash: second.slice(0, 7) });
  assert.equal(commit.fullMessage.trim(), 'More of the gadget\n\nAnd a line of the widget.');
  assert.deepEqual(filesOf(commit.files), added);
  assert.deepEqual(commit.branches, ['main']);
  assert.equal((await refused(call(Git.method.readCommit, { projectId, root, hash: 'abcdef1' }))).code, 'git');

  /* a file of it between two commits, and as the link reads it now */
  const more = { path: 'gadget/more.md' };
  const between = await call(Git.method.diff, { projectId, root, file: more, from: first, to: second });
  assert.deepEqual([between.beforeMissing, between.before, between.after], [true, '', '# More\n']);
  const now = await call(Git.method.diff, { projectId, root, file: { itemId: 'gmor0000' } });
  assert.deepEqual([now.beforeMissing, now.before, now.after], [false, '# More\n', '# More\n']);
  /* a file that is not under the link is none of this repository, and neither is the link itself a file */
  const outside = await refused(call(Git.method.diff, { projectId, root, file: { path: 'docs/guide.md' } }));
  assert.deepEqual([outside.code, outside.message], ['invalid', 'That file is not of Gadget.']);
  const itself = await refused(call(Git.method.diff, { projectId, root, file: { itemId: root } }));
  assert.deepEqual([itself.code, itself.message], ['invalid', 'No file was named.']);
  /* its history, and who wrote each line */
  assert.deepEqual(
    (await call(Git.method.fileHistory, { projectId, root, file: more })).commits.map(one => one.message),
    ['More of the gadget'],
  );
  assert.deepEqual(
    (await call(Git.method.annotate, { projectId, root, file: more })).lines.map(line => line.hash),
    [second.slice(0, 7)],
  );

  /* nothing in it is changed from here, and a repository that is none of the project is not known */
  const no = async (run: Promise<unknown>): Promise<string> => {
    const answer = await refused(run);
    return `${answer.code}: ${answer.message}`;
  };
  const readOnly = 'read-only: Read-only, from Gadget @ main';
  assert.equal(await no(call(Git.method.fetch, { projectId, root })), readOnly);
  assert.equal(await no(call(Git.method.commit, { projectId, root, message: 'x', files: [more] })), readOnly);
  assert.equal(await no(call(Git.method.checkout, { projectId, root, ref: 'v1' })), readOnly);
  assert.equal(await no(call(Git.method.createBranch, { projectId, root, name: 'mine' })), readOnly);
  assert.equal(await no(call(Git.method.push, { projectId, root })), readOnly);
  assert.equal(await no(call(Git.method.reset, { projectId, root, hash: first })), readOnly);
  for (const none of ['docs0000', 'nothing']) {
    assert.equal(
      await no(call(Git.method.log, { projectId, root: none })),
      'unknown: That repository is not one of this project.',
    );
  }

  /* "Update Project" updates the linked repositories with the project's own, and says which came in; where the
     project's own has nothing to update from and no linked one is another, that is what is said, as before */
  const nothing = 'no-remote: This repository has no remote: there is nothing to update from.';
  assert.equal(await no(call(Git.method.update, { projectId, how: UpdateHow.MERGE })), nothing);
  await write(repository, { 'parts/gadget/manual.md': '# Manual\n\nRead it.\n' });
  git('commit', '--quiet', '-am', 'A manual that says something');
  const third = head();
  const whole = await call(Git.method.update, { projectId, how: UpdateHow.MERGE });
  assert.equal(
    whole.message,
    `Gadget is updated to ${third.slice(0, 7)} of main. This repository has no remote: there is nothing to update from`,
  );
  assert.deepEqual(filesOf(whole.files), [
    { path: 'gadget/manual.md', state: ChangeState.MODIFIED, itemId: 'gman0000' },
  ]);
  assert.deepEqual(
    whole.commits.map(one => one.message),
    ['A manual that says something'],
  );
  assert.equal((await call(Content.method.read, { projectId, itemId: 'gman0000' })).text, '# Manual\n\nRead it.\n');

  /* a link that follows a tag is at that tag and on no branch; the files of the project are as they were but for
     what the link's own file says */
  await call(Solution.method.setRef, { projectId, itemId: root, ref: 'v1' });
  await until(async () => nth(await roots(), 1).at === '(v1)', 'The root does not say the tag its link follows now.');
  assert.deepEqual(await log(), [`${first.slice(0, 7)} As it was written`]);
  assert.equal(git('status', '--porcelain'), ' M shop/gadget/.adp\n');

  /* a link that is made is a root from then on, and one that is taken away is none */
  const made = await call(Solution.method.link, {
    projectId,
    parentId: 'docs0000',
    repository: '.',
    name: 'Manuals',
    ref: 'main',
    root: 'parts/gadget',
  });
  await until(
    async () => (await roots()).map(one => one.name).join() === ',Manuals,Gadget,Widget',
    'A link that was made is no root in what git says.',
  );
  const before = page.events.length;
  await call(Solution.method.delete, { projectId, itemId: made.itemId });
  await until(() => told(page.events.slice(before), 'Git').length > 0, 'No window was told that a root is gone.');
  assert.deepEqual(
    (await roots()).map(one => one.name),
    ['', 'Gadget', 'Widget'],
  );

  /* another repository is a root as well, and every window is told where it is once it was updated: also where
     nothing of the project's own repository is another by it */
  const address = join(repository, '..', 'other.git');
  execFileSync('git', ['clone', '--quiet', '--bare', repository, address]);
  const other = await call(Solution.method.link, {
    projectId,
    parentId: 'root0000',
    repository: address,
    name: '',
    ref: 'main',
    root: 'parts/widget',
  });
  await until(async () => (await roots()).length === 4, 'A link to another repository is no root.');
  const theirs = async () =>
    present(
      (await roots()).find(one => one.id === other.itemId),
      'the value',
    );
  assert.deepEqual(
    [(await theirs()).name, (await theirs()).at, (await theirs()).refs],
    ['Widget part', 'main', [`main ${third.slice(0, 7)}`, `tag v1 ${first.slice(0, 7)}`]],
  );
  await write(repository, { 'parts/widget/notes.md': '# Notes that went on\n' });
  git('commit', '--quiet', '-am', 'Notes that went on');
  git('push', '--quiet', address, 'main');
  const fourth = head();
  const toldOf = (since: number): string[][] =>
    told(page.events.slice(since), 'Git').map(
      event =>
        fromBinary(GitSnapshotSchema, event.changes)
          .roots.find(one => one.id === other.itemId)
          ?.refs.map(ref => `${ref.label} ${ref.hash}`) ?? [],
    );
  await wait(50);
  let since = page.events.length;
  assert.equal(
    (await call(Git.method.update, { projectId, root: other.itemId })).message,
    `Widget part is updated to ${fourth.slice(0, 7)} of main`,
  );
  await until(
    () => toldOf(since).some(refs => refs.includes(`main ${fourth.slice(0, 7)}`)),
    'No window was told where another repository is after its update.',
  );
  /* a tag that is new there shows after an update that brought no commit */
  execFileSync('git', ['-C', address, 'tag', 'v9', first]);
  since = page.events.length;
  assert.equal(
    (await call(Git.method.update, { projectId, root: other.itemId })).message,
    'Widget part is up to date with main',
  );
  await until(
    () => toldOf(since).some(refs => refs.includes(`v9 ${first.slice(0, 7)}`)),
    'No window was told of a tag that is new in another repository.',
  );
  assert.deepEqual(await problems(), []);
});

test('the log of every root is one list: the commits of the project and of each linked repository, the newest first, each with the root it is of', async () => {
  const { repository, git, call, projectId, head } = await shop();
  const root = 'lgad0000';
  const first = head().slice(0, 7);
  /* a commit that is made so many hours from now: the order of the log is by when a commit was made */
  const made = async (hours: number, message: string, files: Record<string, string>): Promise<string> => {
    await write(repository, files);
    git('add', '.');
    const moment = new Date(Date.now() + hours * 3_600_000).toISOString();
    execFileSync(
      'git',
      ['-c', 'user.name=A test', '-c', 'user.email=test@example.test', 'commit', '--quiet', '-m', message],
      { cwd: repository, env: { ...process.env, GIT_AUTHOR_DATE: moment, GIT_COMMITTER_DATE: moment } },
    );
    return head().slice(0, 7);
  };
  const guide = await made(1, 'A guide that says more', { 'shop/docs/guide.md': '# Guide\n\nMore.\n' });
  const more = await made(2, 'More of the gadget', { 'parts/gadget/manual.md': '# Manual\n\nMore.\n' });
  const beside = await made(2.5, 'A note beside the gadget', { 'parts/gadget/note.txt': 'Beside the elements.\n' });
  const both = await made(3, 'Of the guide and of the gadget', {
    'shop/docs/guide.md': '# Guide\n\nMore, and more.\n',
    'parts/gadget/manual.md': '# Manual\n\nMore, and more.\n',
  });
  await call(Git.method.update, { projectId, root });

  const part = async (ask: object = {}) => {
    const read = await call(Git.method.log, { projectId, everyRoot: true, ...ask });
    return {
      commits: read.commits.map(
        one => `${one.root || 'own'} ${one.hash} ${one.message} | ${one.lane} [${one.parentLanes.join(',')}]`,
      ),
      next: read.next,
    };
  };
  /* The commits of both, by when they were made. A commit that changed the project and the linked repository is a
     commit of each, as each root is read by itself: the project's own first. The lines of a root are among its own
     commits, in a lane of its own. */
  const whole = [
    `own ${both} Of the guide and of the gadget | 0 [0]`,
    `${root} ${both} Of the guide and of the gadget | 1 [1]`,
    `${root} ${beside} A note beside the gadget | 1 [1]`,
    `${root} ${more} More of the gadget | 1 [1]`,
    `own ${guide} A guide that says more | 0 [0]`,
    `own ${first} As it was written | 0 []`,
    `${root} ${first} As it was written | 1 []`,
    /* the folder the other link reads as it is checked out, which nobody changed since */
    `lwid0000 ${first} As it was written | 0 []`,
  ];
  assert.deepEqual(await part(), { commits: whole, next: '' });
  /* a part at a time is the same list */
  const read: string[] = [];
  let next = '';
  let parts = 0;
  do {
    const one = await part({ limit: 2, after: next });
    read.push(...one.commits);
    next = one.next;
    parts++;
  } while (next);
  assert.deepEqual([read, parts], [whole, 4]);

  /* kept to a file, the log is of the repository the file is of: under a link the one the link reads, and otherwise
     the project's own; a folder has the linked repositories in it with it */
  const messages = async (ask: object): Promise<string[]> =>
    (await part(ask)).commits.map(one => one.slice(0, one.indexOf(' |')));
  assert.deepEqual(await messages({ file: { itemId: 'gman0000' } }), [
    `${root} ${both} Of the guide and of the gadget`,
    `${root} ${more} More of the gadget`,
    `${root} ${first} As it was written`,
  ]);
  assert.deepEqual(await messages({ file: { itemId: 'guid0000' } }), [
    `own ${both} Of the guide and of the gadget`,
    `own ${guide} A guide that says more`,
    `own ${first} As it was written`,
  ]);
  assert.deepEqual(await messages({ file: { itemId: 'docs0000' } }), await messages({ file: { itemId: 'guid0000' } }));
  /* a link is a folder of the project, with the file that says where it leads, and what its repository has */
  assert.deepEqual(await messages({ file: { itemId: root } }), [
    `${root} ${both} Of the guide and of the gadget`,
    `${root} ${beside} A note beside the gadget`,
    `${root} ${more} More of the gadget`,
    `own ${first} As it was written`,
    `${root} ${first} As it was written`,
  ]);
  assert.equal((await messages({ file: { path: '' } })).length, whole.length);
  /* kept to a text, and to a branch of the project's own repository, which a linked one is not kept by */
  assert.deepEqual(await messages({ text: 'more of' }), [`${root} ${more} More of the gadget`]);
  git('branch', 'before', first);
  assert.deepEqual(await messages({ branch: 'before' }), [
    `${root} ${both} Of the guide and of the gadget`,
    `${root} ${beside} A note beside the gadget`,
    `${root} ${more} More of the gadget`,
    `own ${first} As it was written`,
    `${root} ${first} As it was written`,
    `lwid0000 ${first} As it was written`,
  ]);
  /* the log of one linked repository says the root of its commits too */
  assert.deepEqual(
    (await call(Git.method.log, { projectId, root })).commits.map(one => one.root),
    [root, root, root, root],
  );

  /* a part is asked with what the part before it said, and with nothing else: not with what the log of one root says,
     and not once the project has other roots than it had */
  const { next: then } = await part({ limit: 2 });
  assert.equal((await part({ limit: 2, after: then })).commits.length, 2);
  const no = async (after: string): Promise<string> => {
    const answer = await refused(call(Git.method.log, { projectId, everyRoot: true, after }));
    return `${answer.code}: ${answer.message}`;
  };
  const not = 'invalid: That is not where a part of this log ends.';
  for (const after of [
    '2',
    'r1,1',
    `${root}.lwid0000/2`,
    `${root}.lwid0000/r1`,
    `${root}.lwid0000/r1,1`,
    `${root}.lwid0000/r1,1,1,1`,
    `${root}.lwid0000/r1,1,1;--all`,
    `other000/r1,1`,
  ]) {
    assert.equal(await no(after), not, after);
  }
  const link = await call(Solution.method.link, {
    projectId,
    parentId: 'docs0000',
    repository: '.',
    name: 'Manuals',
    ref: 'main',
    root: 'parts/gadget',
  });
  for (let tries = 0; tries < 400 && (await call(Git.method.read, { projectId })).roots.length < 4; tries++) {
    await wait(5);
  }
  assert.equal(await no(then), not);
  /* a folder that is named has the linked repositories in it with it */
  assert.deepEqual(await messages({ file: { itemId: 'docs0000' }, text: 'as it' }), [
    `own ${first} As it was written`,
    `${link.itemId} ${first} As it was written`,
  ]);
  /* as many roots as before, and another one among them: what a part of the log of the ones before said is not
     where a part of this log ends */
  const { next: ofThree } = await part({ limit: 2 });
  assert.ok(ofThree.startsWith(`${link.itemId}.${root}.lwid0000/r`), ofThree);
  await call(Solution.method.delete, { projectId, itemId: link.itemId });
  const other = await call(Solution.method.link, {
    projectId,
    parentId: 'docs0000',
    repository: '.',
    name: 'Guides',
    ref: 'main',
    root: 'parts/gadget',
  });
  for (let tries = 0; tries < 400; tries++) {
    const ids = (await call(Git.method.read, { projectId })).roots.map(one => one.id);
    if (ids.length === 4 && ids.includes(other.itemId)) {
      break;
    }
    await wait(5);
  }
  assert.equal(await no(ofThree), not);
  assert.equal((await part({ limit: 2 })).commits.length, 2);
});

test('a linked repository says where it is and where it goes: nowhere, until its own repository has a remote (spec 106, FR-010)', async () => {
  const { repository, call, projectId } = await shop();
  const roots = async () =>
    (await call(Git.method.read, { projectId })).roots.map(one => ({
      id: one.id,
      repository: one.repository,
      remotes: one.remotes.map(remote => `${remote.name} ${remote.address}`),
    }));
  const until = async (met: () => boolean | Promise<boolean>, what: string): Promise<void> => {
    for (let tries = 0; tries < 400; tries++) {
      if (await met()) {
        return;
      }
      await wait(5);
    }
    throw new Error(what);
  };

  /* a link into the project's own repository goes where the project goes: no repository of its own is named */
  assert.deepEqual((await roots())[1], { id: 'lgad0000', repository: '', remotes: [] });

  /* a link to another repository of this computer names that folder, with the remotes it has: none yet */
  const elsewhere = join(repository, '..', 'elsewhere');
  execFileSync('git', ['clone', '--quiet', repository, elsewhere]);
  execFileSync('git', ['remote', 'remove', 'origin'], { cwd: elsewhere });
  const other = await call(Solution.method.link, {
    projectId,
    parentId: 'root0000',
    repository: elsewhere,
    name: '',
    ref: 'main',
    root: 'parts/widget',
  });
  await until(async () => (await roots()).length === 4, 'A link to another repository is no root.');
  const theirs = async () =>
    present(
      (await roots()).find(one => one.id === other.itemId),
      'the value',
    );
  const real = await realpath(elsewhere);
  assert.deepEqual(await theirs(), { id: other.itemId, repository: real, remotes: [] });

  /* that repository is told where it goes, in a terminal: the next read says so */
  execFileSync('git', ['remote', 'add', 'origin', 'https://example.org/dana/parts.git'], { cwd: elsewhere });
  assert.deepEqual((await theirs()).remotes, ['origin https://example.org/dana/parts.git']);
});
