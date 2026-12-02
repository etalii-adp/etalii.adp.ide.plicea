/* Git in a real workspace (FR-028 to FR-031, FR-035, FR-036, FR-042; research R11, R13, R14): the state of the
   project's root as git says it, what a terminal's git did shown by itself, changelists per account and project,
   Commit and Rollback of the files that are named and of no other, the shelf, fetching and updating from a remote,
   and pushing to one. Each test makes a repository, and git in a terminal says what happened to it. */
import assert from 'node:assert/strict';
import { chmod, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fromBinary } from '@bufbuild/protobuf';
import { methodName } from '../../src/storage/backend';
import {
  ChangeState,
  Git,
  GitSnapshotSchema,
  Operation,
  RefKind,
  ResetMode,
  UpdateHow,
  type GitSnapshot,
} from '../../src/storage/gen/adp/storage/v1/git_pb';
import { Projects } from '../../src/storage/gen/adp/storage/v1/projects_pb';
import { listsOf } from '../../workspace/git/changelists';
import { draw, placeOf } from '../../workspace/git/log';
import { changesOf, changing } from '../../workspace/git/run';
import { parseRefs, parseStatus, WatchedRoot } from '../../workspace/git/status';
import type { CommitRead } from '../../workspace/git/update';
import { adp, commit, gitIn, tempFolder, write } from './on-disk';
import { account, program, SILENT, type Page } from './program';
import { hierarchy, refused, wait } from './support';

const MD = 'kind: adp/document-markdown@0.0.1';
const SHOP = {
  '.adp': adp('root0000', 'Shop', 'structure-solution', [
    'id: docs0000, folder: docs',
    `id: note0000, file: notes.md, name: "Notes", ${MD}`,
  ]),
  '.gitignore': '.user.adp\npreview.cache\nbuild/\n',
  '.gitattributes': '.adp text eol=lf merge=union\n',
  'notes.md': '# Notes\n',
  'docs/.adp': adp('docs0000', 'Docs', 'structure-area', [`id: guid0000, file: guide.md, name: "Guide", ${MD}`]),
  'docs/guide.md': '# Guide\n',
  'docs/plain/loose.txt': 'loose\n',
};
type Terminal = (...args: string[]) => string;
/* a repository with the shop committed in it, in a folder of the repository where `root` names one */
async function shop(name: string, root = ''): Promise<{ repository: string; folder: string; git: Terminal }> {
  const repository = join(await tempFolder(name), 'clone');
  const folder = root ? join(repository, ...root.split('/')) : repository;
  await write(folder, SHOP);
  if (root) await write(repository, { 'outside.txt': 'outside\n', 'other/also.txt': 'also\n' });
  const git = commit(repository);
  git('config', 'user.name', 'A test');
  git('config', 'user.email', 'test@example.test');
  return { repository, folder, git };
}
/* a window on a project of the program, by an account that was made on it */
async function windowOn(page: Page, folder: string) {
  const added = await page.wire.call(Projects.method.add, { folder });
  const projectId = added.project!.id;
  await page.wire.call(Projects.method.open, { projectId });
  /* a window that shows the project holds its root open, which is who is told of it */
  const items = (await hierarchy(page.wire, projectId)).items;
  const id = (itemName: string): string => items.find(item => item.name === itemName)!.id;
  const read = (): Promise<GitSnapshot> => page.wire.call(Git.method.read, { projectId });
  /* the changes as lines: the item, the path there, its state and the name of its changelist */
  const changes = async (): Promise<string[]> => {
    const git = await read();
    const lists = new Map(git.changelists.map(list => [list.id, list.name]));
    return git.roots[0].changes.flatMap(group =>
      group.files.map(
        file =>
          `${items.find(item => item.id === group.itemId)?.name}: ${file.path} ${ChangeState[file.state]}` +
          (file.changelist ? ` in ${lists.get(file.changelist)}` : '') +
          (file.previousPath ? ` was ${file.previousPath}` : ''),
      ),
    );
  };
  const told = (from = 0): GitSnapshot[] =>
    page.events
      .slice(from)
      .filter(event => event.store === 'Git')
      .map(event => fromBinary(GitSnapshotSchema, event.changes));
  return { projectId, items, id, read, changes, told, call: page.wire.call.bind(page.wire) };
}
async function opened(folder: string, watched = false) {
  const { workspace, home } = await program(watched ? {} : { watching: { watcher: SILENT } });
  const page = await account(workspace, 'Dana Lee', 'dana@example.test');
  const window = await windowOn(page, folder);
  return {
    workspace,
    home,
    page,
    ...window,
    close: () => {
      page.wire.close();
      workspace.opened.close();
    },
  };
}
/* waits until something is so, as long as a watcher may take */
async function until(what: string, so: () => boolean | Promise<boolean>): Promise<void> {
  for (let tried = 0; tried < 200; tried++) {
    if (await so()) return;
    await wait(25);
  }
  assert.fail(`It did not come to be that ${what}.`);
}

test('what git says of every file is read from its own words, whatever a file is called', () => {
  const status = parseStatus(
    [
      '# branch.oid 0123456789abcdef0123456789abcdef01234567',
      '# branch.head features/one',
      '# branch.upstream origin/features/one',
      '# branch.ab +2 -3',
      '1 .M N... 100644 100644 100644 aaaa bbbb notes.md',
      '1 M. N... 100644 100644 100644 aaaa bbbb docs/a file with spaces.md',
      '1 A. N... 000000 100644 100644 0000 bbbb docs/added.md',
      '1 .A N... 000000 000000 100644 0000 0000 docs/meant to add.md',
      '1 .D N... 100644 100644 000000 aaaa aaaa docs/gone.md',
      '1 D. N... 100644 000000 000000 aaaa 0000 docs/staged gone.md',
      '1 MD N... 100644 100644 000000 aaaa bbbb docs/changed then gone.md',
      '1 T. N... 100644 120000 120000 aaaa bbbb docs/a link now',
      '2 R. N... 100644 100644 100644 aaaa aaaa R100 docs/new name.md',
      'docs/old name.md',
      '2 RM N... 100644 100644 100644 aaaa aaaa R087 moved here.md',
      /* where a file was is not an entry, whatever it reads as */
      '? was not tracked.md',
      'u UU N... 100644 100644 100644 100644 aaaa bbbb cccc docs/both changed.md',
      'u AA N... 000000 100644 100644 100644 0000 bbbb cccc both added.md',
      '? new file.txt',
      '? docs/# not a header',
      '',
    ].join('\0'),
  );
  assert.deepEqual(
    [status.head.slice(0, 4), status.branch, status.upstream, status.ahead, status.behind],
    ['0123', 'features/one', 'origin/features/one', 2, 3],
  );
  assert.deepEqual(
    status.changed.map(
      change => `${change.path}: ${ChangeState[change.state]}${change.previous ? ' was ' + change.previous : ''}`,
    ),
    [
      'notes.md: MODIFIED',
      'docs/a file with spaces.md: MODIFIED',
      'docs/added.md: ADDED',
      'docs/meant to add.md: ADDED',
      'docs/gone.md: DELETED',
      'docs/staged gone.md: DELETED',
      'docs/changed then gone.md: DELETED',
      'docs/a link now: MODIFIED',
      'docs/new name.md: RENAMED was docs/old name.md',
      'moved here.md: RENAMED was ? was not tracked.md',
      'docs/both changed.md: CONFLICTED',
      'both added.md: CONFLICTED',
      'new file.txt: UNVERSIONED',
      'docs/# not a header: UNVERSIONED',
    ],
  );
  /* no branch, no commit and no upstream */
  const fresh = parseStatus(['# branch.oid (initial)', '# branch.head main', '? .adp', ''].join('\0'));
  assert.deepEqual([fresh.head, fresh.branch, fresh.upstream, fresh.changed.length], ['', 'main', '', 1]);
  assert.equal(parseStatus('# branch.oid abcd\0# branch.head (detached)\0').branch, '');

  const full = '0123456789abcdef0123456789abcdef01234567';
  const tagged = 'fedcba9876543210fedcba9876543210fedcba98';
  const refs = parseRefs(
    [
      ['refs/heads/main', full, '0123456', '', 'origin/main', 'ahead 1', '*'],
      ['refs/heads/features/one', full, '0123456', '', '', '', ' '],
      ['refs/remotes/origin/HEAD', full, '0123456', '', '', '', ' '],
      ['refs/remotes/origin/main', full, '0123456', '', '', '', ' '],
      ['refs/remotes/origin/features/one', full, '0123456', '', '', '', ' '],
      ['refs/tags/v1.0', tagged, 'fedcba98', full, '', '', ' '],
      ['refs/tags/light', full, '0123456', '', '', '', ' '],
      ['refs/stash', full, '0123456', '', '', '', ' '],
    ]
      .map(fields => fields.join('\0'))
      .join('\n') + '\n',
  );
  assert.deepEqual(
    refs.map(ref => [ref.name, ref.label, RefKind[ref.kind], ref.hash]),
    [
      ['main', 'main', 'LOCAL', '0123456'],
      ['features/one', 'features/one', 'LOCAL', '0123456'],
      ['origin/main', 'main', 'REMOTE', '0123456'],
      ['origin/features/one', 'features/one', 'REMOTE', '0123456'],
      /* a tag with a message is at the commit it names */
      ['v1.0', 'v1.0', 'TAG', '01234567'],
      ['light', 'light', 'TAG', '0123456'],
    ],
  );
});

test('the state of a root is what git says in a terminal: the branch, its upstream, and the changes of the project by the item each is of', async () => {
  const { folder, git } = await shop('git-state');
  /* a remote to be ahead of and behind */
  const remote = join(folder, '..', 'remote.git');
  git('clone', '--quiet', '--bare', '.', remote);
  git('remote', 'add', 'origin', remote);
  git('fetch', '--quiet', 'origin');
  git('branch', '--quiet', '--set-upstream-to=origin/main');
  git('tag', 'v1.0');
  git('branch', 'features/next');
  await write(folder, { 'notes.md': '# Notes\n\nA line.\n' });
  git('commit', '--quiet', '-am', 'A line in the notes');
  const { read, changes, close } = await opened(folder);

  let root = (await read()).roots[0];
  assert.deepEqual(
    [root.branch, root.detached, root.upstream, root.ahead, root.behind, root.operation, root.unavailable],
    ['main', '', 'origin/main', 1, 0, Operation.UNSPECIFIED, ''],
  );
  assert.match(root.fetched, /^Fetched today \d\d:\d\d$/);
  assert.deepEqual(root.refs.map(ref => `${RefKind[ref.kind]} ${ref.name}`).sort(), [
    'LOCAL features/next',
    'LOCAL main',
    'REMOTE origin/main',
    'TAG v1.0',
  ]);
  assert.equal(root.refs.find(ref => ref.name === 'main')!.hash, git('rev-parse', '--short', 'HEAD').trim());
  assert.deepEqual(await changes(), []);
  const git0 = await read();
  assert.deepEqual(
    [git0.people, git0.changelists.map(list => [list.name, list.active])],
    [['Dana Lee'], [['Changes', true]]],
  );

  /* every kind of change, each under the item it is of */
  await write(folder, {
    'notes.md': '# Notes\n\nAnother line.\n',
    'docs/.adp': SHOP['docs/.adp'] + '# a remark\n',
    'docs/new.md': '# New\n',
    'docs/plain/loose.txt': 'loose, changed\n',
    'docs/plain/more.txt': 'more\n',
    'build/out.txt': 'ignored\n',
    'docs/.user.adp': 'view: files\n',
    'top.txt': 'top\n',
  });
  await rm(join(folder, 'docs', 'guide.md'));
  git('add', 'top.txt');
  const { close: closeAgain, ...again } = await opened(folder);
  assert.deepEqual(await again.changes(), [
    'Shop: top.txt ADDED in Changes',
    'Docs: .adp MODIFIED in Changes',
    'Docs: guide.md DELETED in Changes',
    'Docs: plain/loose.txt MODIFIED in Changes',
    /* a file in a folder that is no element is of the element the folder is in */
    'Docs: plain/more.txt UNVERSIONED',
    /* a file nobody entered is an element all the same, and the change is its own */
    'new: new.md UNVERSIONED',
    'Notes: notes.md MODIFIED in Changes',
  ]);
  /* what the Explorer says of an item is the state of its own file */
  const items = new Map((await again.read()).items.map(item => [item.itemId, ChangeState[item.state]]));
  assert.deepEqual(
    [
      items.get(again.id('Notes')),
      items.get(again.id('Docs')),
      items.get(again.id('new')),
      items.get(again.id('Shop')),
      items.size,
    ],
    ['MODIFIED', 'MODIFIED', 'UNVERSIONED', undefined, 3],
  );

  /* no branch: the tag the commit carries, or the commit */
  git('stash', '--quiet', '--include-untracked');
  git('switch', '--quiet', '--detach', 'v1.0');
  root = (await (await opened(folder)).read()).roots[0];
  assert.deepEqual([root.branch, root.detached, root.upstream], ['', 'v1.0', '']);
  git('switch', '--quiet', '--detach', 'main');
  root = (await (await opened(folder)).read()).roots[0];
  assert.deepEqual([root.branch, root.detached], ['', git('rev-parse', 'HEAD').trim().slice(0, 7)]);
  close();
  closeAgain();
});

test('a project in a folder of a repository has the changes of that folder, and none of what is beside it', async () => {
  const { repository, folder, git } = await shop('git-root', 'projects/shop');
  await write(repository, {
    'outside.txt': 'outside, changed\n',
    'other/new.txt': 'new beside the project\n',
    'projects/shop/notes.md': '# Notes\n\nChanged.\n',
    'projects/shop/docs/new.md': '# New\n',
    'projects/also.txt': 'beside the project\n',
  });
  git('mv', 'other/also.txt', 'projects/shop/came-in.txt');
  const { changes, read, close, workspace, projectId } = await opened(folder);
  assert.deepEqual(await changes(), [
    /* a file that came from outside the project is one that was added, for the project */
    'Shop: came-in.txt ADDED in Changes',
    'new: new.md UNVERSIONED',
    'Notes: notes.md MODIFIED in Changes',
  ]);
  assert.equal((await read()).roots[0].branch, 'main');
  /* the last commit is the repository's, whatever it changed: it is the one an amended commit replaces */
  git('commit', '--quiet', '-m', 'Beside the project', '--', 'outside.txt');
  await workspace.opened.changed(projectId, ['notes.md']);
  assert.equal((await read()).roots[0].lastMessage, 'Beside the project');
  close();
});

test('a folder in no repository, and a repository with no commit yet, are a project all the same', async () => {
  const alone = join(await tempFolder('git-none'), 'shop');
  await write(alone, SHOP);
  const none = await opened(alone);
  const root = (await none.read()).roots[0];
  assert.deepEqual(
    [root.unavailable, root.branch, root.changes.length],
    ['This folder is in no git repository.', '', 0],
  );
  const no = await refused(none.call(Git.method.commit, { projectId: none.projectId, message: 'x' }));
  assert.deepEqual([no.code, no.message], ['unavailable', 'This folder is in no git repository.']);
  none.close();

  /* as the wizard leaves a new project: a repository, and every file a first change */
  const fresh = join(await tempFolder('git-fresh'), 'shop');
  await write(fresh, SHOP);
  const { execFileSync } = await import('node:child_process');
  execFileSync('git', ['init', '--quiet', '--initial-branch=trunk'], { cwd: fresh });
  for (const [key, value] of [
    ['user.name', 'A test'],
    ['user.email', 'test@example.test'],
  ])
    execFileSync('git', ['config', key, value], { cwd: fresh });
  const made = await opened(fresh);
  const first = (await made.read()).roots[0];
  assert.deepEqual([first.unavailable, first.branch, first.detached, first.refs.length], ['', 'trunk', '', 0]);
  assert.deepEqual([first.fetched, first.lastMessage], ['Never fetched', '']);
  const all = await made.changes();
  assert.equal(all.length, 7);
  /* and its log has no commit */
  assert.deepEqual(
    await made.call(Git.method.log, { projectId: made.projectId }),
    await made.call(Git.method.log, { projectId: made.projectId, branch: 'trunk' }),
  );
  assert.deepEqual((await made.call(Git.method.log, { projectId: made.projectId })).commits, []);
  assert.ok(all.every(line => line.endsWith(' UNVERSIONED')));
  /* the first commit of a repository, of two of its files */
  const amend = await refused(made.call(Git.method.commit, { projectId: made.projectId, message: 'x', amend: true }));
  assert.equal(amend.message, 'There is no commit to amend yet.');
  const done = await made.call(Git.method.commit, {
    projectId: made.projectId,
    message: 'The first two',
    files: [
      { itemId: made.id('Shop'), path: '.adp' },
      { itemId: made.id('Notes'), path: 'notes.md' },
    ],
  });
  assert.equal(done.message, 'Committed 2 files to trunk');
  assert.equal(
    execFileSync('git', ['ls-tree', '-r', '--name-only', 'HEAD'], { cwd: fresh, encoding: 'utf8' }),
    '.adp\nnotes.md\n',
  );
  assert.equal((await made.changes()).length, 5);
  made.close();
});

test('what git did in a terminal shows by itself: git’s own folder is watched', async () => {
  const { folder, git } = await shop('git-watched');
  const { read, told, changes, page, close } = await opened(folder, true);
  assert.equal((await read()).roots[0].branch, 'main');
  const branchTold = (): string | undefined => told().at(-1)?.roots[0].branch;

  /* another branch, with nothing changed in the files */
  git('switch', '--quiet', '-c', 'features/one');
  await until('the window was told of the branch', () => branchTold() === 'features/one');
  /* a commit in a terminal: the changes are gone, and the branch is at another commit */
  await write(folder, { 'notes.md': '# Notes\n\nA line.\n' });
  await until('the window was told of the change', async () => (await changes()).length === 1);
  await until('the change was told', () => told().at(-1)?.roots[0].changes.length === 1);
  const before = told().length;
  git('commit', '--quiet', '-am', 'A line');
  await until(
    'the window was told of the commit',
    () => told().length > before && told().at(-1)!.roots[0].changes.length === 0,
  );
  assert.equal(
    told()
      .at(-1)!
      .roots[0].refs.find(ref => ref.name === 'features/one')!.hash,
    git('rev-parse', '--short', 'HEAD').trim(),
  );
  /* a tag, a file that is staged, and a merge that stops in a conflict */
  git('tag', 'v2.0');
  await until(
    'the window was told of the tag',
    () =>
      !!told()
        .at(-1)
        ?.roots[0].refs.some(ref => ref.name === 'v2.0'),
  );
  git('switch', '--quiet', 'main');
  await write(folder, { 'notes.md': '# Notes\n\nAnother line.\n' });
  git('commit', '--quiet', '-am', 'Another line');
  assert.throws(() => git('merge', '--quiet', 'features/one'));
  await until('the window was told of the merge', () => told().at(-1)?.roots[0].operation === Operation.MERGE);
  assert.deepEqual(await changes(), ['Notes: notes.md CONFLICTED in Changes']);
  git('merge', '--abort');
  await until(
    'the window was told the merge is over',
    () => told().at(-1)?.roots[0].operation === Operation.UNSPECIFIED,
  );
  /* every event has a revision of its own, which only goes up, and is of nobody's call */
  const revisions = page.events.filter(event => event.store === 'Git').map(event => event.revision);
  assert.deepEqual(
    revisions,
    [...revisions].sort((a, b) => a - b),
  );
  assert.equal(new Set(revisions).size, revisions.length);
  assert.ok(page.events.filter(event => event.store === 'Git').every(event => event.cause === ''));
  /* reading the state changed nothing git keeps: a terminal finds no lock and the index as it left it */
  assert.equal(git('status', '--porcelain'), '');
  close();
});

test('changelists are a person’s own, of one project, and kept: another account has its own, and git knows of none', async () => {
  const { folder, git } = await shop('git-lists');
  await write(folder, {
    'notes.md': '# Notes\n\nChanged.\n',
    'docs/guide.md': '# Guide\n\nChanged.\n',
    'docs/plain/loose.txt': 'changed\n',
    'docs/new.md': '# New\n',
  });
  const first = await opened(folder);
  const { call, projectId, changes, read, id, told, workspace, home } = first;
  const lists = async (): Promise<string[]> =>
    (await read()).changelists.map(list => list.name + (list.active ? '*' : ''));
  const listId = async (listName: string): Promise<string> =>
    (await read()).changelists.find(list => list.name === listName)!.id;
  const before = git('diff', '--cached', '--name-only') + git('stash', 'list') + git('branch', '--list');

  await call(Git.method.addChangelist, { projectId, name: ' Guide work ', active: false });
  assert.deepEqual(await lists(), ['Changes*', 'Guide work']);
  assert.deepEqual(
    told()
      .at(-1)!
      .changelists.map(list => list.name),
    ['Changes', 'Guide work'],
  );
  assert.equal(
    (await refused(call(Git.method.addChangelist, { projectId, name: 'guide WORK' }))).message,
    'There is a changelist called guide WORK already.',
  );
  assert.equal(
    (await refused(call(Git.method.addChangelist, { projectId, name: ' ' }))).message,
    'A changelist needs a name.',
  );
  await call(Git.method.moveToChangelist, {
    projectId,
    changelist: await listId('Guide work'),
    files: [
      { itemId: id('Guide'), path: 'guide.md' },
      { itemId: id('Docs'), path: 'plain/loose.txt' },
      /* a file git does not track is in no changelist */
      { itemId: id('Docs'), path: 'new.md' },
    ],
  });
  assert.deepEqual(await changes(), [
    'Docs: plain/loose.txt MODIFIED in Guide work',
    'Guide: guide.md MODIFIED in Guide work',
    'new: new.md UNVERSIONED',
    'Notes: notes.md MODIFIED in Changes',
  ]);
  await call(Git.method.renameChangelist, { projectId, id: await listId('Guide work'), name: 'Guide' });
  /* another list is active: what was changed before stays where it was, and what changes from now on is in it */
  await call(Git.method.addChangelist, { projectId, name: 'Later', active: true });
  assert.deepEqual(await lists(), ['Changes', 'Guide', 'Later*']);
  await write(folder, { '.adp': SHOP['.adp'] + '# a remark\n' });
  await workspace.opened.changed(projectId, ['.adp']);
  assert.deepEqual(await changes(), [
    'Shop: .adp MODIFIED in Later',
    'Docs: plain/loose.txt MODIFIED in Guide',
    'Guide: guide.md MODIFIED in Guide',
    'new: new.md UNVERSIONED',
    'Notes: notes.md MODIFIED in Changes',
  ]);
  /* the active one stays; one that goes leaves its files to the active one */
  assert.equal(
    (await refused(call(Git.method.removeChangelist, { projectId, id: await listId('Later') }))).message,
    'Later is the active changelist. Set another one active first.',
  );
  await call(Git.method.removeChangelist, { projectId, id: await listId('Guide') });
  assert.deepEqual(
    (await changes()).filter(line => line.includes('guide.md') || line.includes('loose')),
    ['Docs: plain/loose.txt MODIFIED in Later', 'Guide: guide.md MODIFIED in Later'],
  );
  assert.equal((await refused(call(Git.method.setActiveChangelist, { projectId, id: 'no-such' }))).code, 'gone');
  await call(Git.method.setActiveChangelist, { projectId, id: await listId('Changes') });
  assert.deepEqual(await lists(), ['Changes*', 'Later']);
  assert.ok((await changes()).includes('Guide: guide.md MODIFIED in Later'));
  /* a file that is no longer changed is in no list: changed again, it is in the active one */
  git('checkout', '--', 'docs/guide.md');
  await workspace.opened.changed(projectId, ['docs/guide.md']);
  /* it is seen as not changed before it changes again: a file that is as it was for a moment nobody read it in
     keeps its list */
  assert.ok(!(await changes()).some(line => line.includes('guide.md')));
  await write(folder, { 'docs/guide.md': '# Guide\n\nChanged again.\n' });
  await workspace.opened.changed(projectId, ['docs/guide.md']);
  assert.ok((await changes()).includes('Guide: guide.md MODIFIED in Changes'));
  /* git was told nothing of any of it */
  assert.equal(git('diff', '--cached', '--name-only') + git('stash', 'list') + git('branch', '--list'), before);

  /* another account on the same computer has lists of its own, and the first one's are as they were */
  const other = await account(workspace, 'Lee Park', 'lee@example.test');
  const second = await windowOn(other, folder);
  assert.deepEqual(
    (await second.read()).changelists.map(list => list.name),
    ['Changes'],
  );
  assert.ok((await second.changes()).every(line => !line.includes(' in Later')));
  const toldBefore = second.told().length;
  await call(Git.method.addChangelist, { projectId, name: 'Mine alone', active: false });
  assert.deepEqual(
    second
      .told()
      .slice(toldBefore)
      .at(-1)
      ?.changelists.map(list => list.name) ?? ['Changes'],
    ['Changes'],
  );
  assert.deepEqual(await lists(), ['Changes*', 'Later', 'Mine alone']);

  /* kept in the data folder of the system, in the account's own folder, and in no repository */
  const kept: string[][] = [];
  for (const accountId of await readdir(join(home, 'data', 'accounts'))) {
    const file = join(home, 'data', 'accounts', accountId, 'projects', projectId, 'changelists.yaml');
    const lists_ = listsOf(await readFile(file, 'utf8').catch(() => null));
    kept.push([...lists_.changelists.map(list => list.name), ...Object.keys(lists_.files)]);
  }
  assert.deepEqual(kept.sort(), [
    ['Changes'],
    /* what was changed while Later was the active one stayed in it when another became active */
    ['Changes', 'Later', 'Mine alone', '.adp', 'docs/plain/loose.txt'],
  ]);
  assert.ok(!git('status', '--porcelain', '--ignored').includes('changelists'));
  other.wire.close();
  first.close();
});

test('lists that were changed by hand hold together: one list at least, one active, and no file in a list that is gone', () => {
  assert.deepEqual(listsOf(null), {
    changelists: [{ id: 'changes', name: 'Changes', active: true }],
    files: {},
    messages: [],
    branches: [],
  });
  for (const broken of ['', '- a\n- b\n', 'changelists: 7\n', '{ not yaml', 'changelists: []\nfiles: 3\nmessages: x\n'])
    assert.deepEqual(listsOf(broken).changelists, [{ id: 'changes', name: 'Changes', active: true }], broken);
  const read = listsOf(
    [
      'changelists:',
      '  - { id: a, name: One }',
      '  - { id: b, name: Two, active: true }',
      '  - { id: c, name: Three, active: true }',
      '  - { id: a, name: Again }',
      '  - { id: d, name: two }',
      '  - { name: No id }',
      '  - 7',
      'files: { x.md: a, y.md: b, z.md: gone, w.md: c }',
      'messages: [ "First", "", 7, "Second" ]',
      'branches: [ "main", 7, "", "a", "b", "c", "d", "e", "f" ]',
      '',
    ].join('\n'),
  );
  assert.deepEqual(
    read.changelists.map(list => `${list.id} ${list.name}${list.active ? '*' : ''}`),
    ['a One', 'b Two*', 'c Three'],
  );
  /* a file in the active list is in none by name, as every file is that was put in none */
  assert.deepEqual(read.files, { 'x.md': 'a', 'w.md': 'c' });
  assert.deepEqual(read.messages, ['First', 'Second']);
  /* the branches that were checked out lately: one more than is shown, as the one that is checked out is not shown */
  assert.deepEqual(read.branches, ['main', 'a', 'b', 'c', 'd', 'e']);
});

test('a commit takes the files that are named and no other, with the message as it was typed; Amend replaces the last one', async () => {
  const { repository, folder, git } = await shop('git-commit', 'projects/shop');
  await write(repository, {
    'outside.txt': 'outside, changed\n',
    'projects/shop/notes.md': '# Notes\n\nChanged.\n',
    'projects/shop/docs/guide.md': '# Guide\n\nChanged.\n',
    'projects/shop/docs/new.md': '# New\n',
    'projects/shop/docs/plain/loose.txt': 'changed\n',
  });
  /* something staged beside what is committed, in the project and outside it */
  git('add', 'outside.txt', 'projects/shop/docs/plain/loose.txt');
  const { call, projectId, id, changes, read, told, page, close } = await opened(folder);
  const committed = (): string[] => git('show', '--format=', '--name-status', 'HEAD').split('\n').filter(Boolean);
  const count = (): number => Number(git('rev-list', '--count', 'HEAD').trim());

  assert.equal(
    (
      await refused(
        call(Git.method.commit, { projectId, message: '  ', files: [{ itemId: id('Notes'), path: 'notes.md' }] }),
      )
    ).message,
    'Write a commit message first.',
  );
  assert.equal(
    (await refused(call(Git.method.commit, { projectId, message: 'Nothing' }))).message,
    'Select at least one file to commit.',
  );
  assert.equal((await refused(call(Git.method.commit, { projectId, message: 'x', root: 'another' }))).code, 'unknown');
  /* a file that is not changed, and one that is not of the project, cannot be named */
  for (const [itemId, path] of [
    [id('Docs'), '.adp'],
    [id('Shop'), '../../outside.txt'],
    [id('Shop'), '/etc/passwd'],
    [id('Docs'), '../../../outside.txt'],
  ]) {
    const no = await refused(call(Git.method.commit, { projectId, message: 'x', files: [{ itemId, path }] }));
    assert.equal(no.code, 'gone', path);
  }
  assert.equal(count(), 1);

  const message = 'Change the notes\n\n# not a comment\n--amend, said in a message\n\nAnd "quotes".';
  const from = page.events.length;
  const done = await call(
    Git.method.commit,
    {
      projectId,
      message: `  ${message}\n\n`,
      files: [
        { itemId: id('Notes'), path: 'notes.md' },
        { itemId: id('Docs'), path: 'new.md' },
      ],
    },
    { id: 'commit-1' },
  );
  assert.equal(done.message, 'Committed 2 files to main');
  assert.equal(count(), 2);
  assert.deepEqual(committed(), ['A\tprojects/shop/docs/new.md', 'M\tprojects/shop/notes.md']);
  assert.equal(git('log', '-1', '--format=%B').trimEnd(), message);
  assert.equal(git('log', '-1', '--format=%an <%ae>').trim(), 'A test <test@example.test>');
  /* what was staged beside it is staged still, and what was changed beside it is changed still */
  assert.deepEqual(git('diff', '--cached', '--name-only').split('\n').filter(Boolean), [
    'outside.txt',
    'projects/shop/docs/plain/loose.txt',
  ]);
  assert.deepEqual(await changes(), [
    'Docs: plain/loose.txt MODIFIED in Changes',
    'Guide: guide.md MODIFIED in Changes',
  ]);
  /* the window was told once, by the call that committed */
  const events = page.events.slice(from).filter(event => event.store === 'Git');
  assert.deepEqual(
    events.map(event => event.cause),
    ['commit-1'],
  );
  assert.deepEqual([told().at(-1)!.roots[0].changes.length, told().at(-1)!.recentMessages], [2, [message]]);
  assert.equal(told().at(-1)!.roots[0].refs[0].hash, git('rev-parse', '--short', 'HEAD').trim());
  /* the message of the last commit is told whole: an amended commit starts from it */
  assert.equal(told().at(-1)!.roots[0].lastMessage, message);

  /* amend: the last commit is another one, with what it had and what is named now */
  const amended = await call(Git.method.commit, {
    projectId,
    message: 'Change the notes and the guide',
    files: [{ itemId: id('Guide'), path: 'guide.md' }],
    amend: true,
  });
  assert.equal(amended.message, 'Amended the last commit on main');
  assert.equal(count(), 2);
  assert.deepEqual(committed(), [
    'M\tprojects/shop/docs/guide.md',
    'A\tprojects/shop/docs/new.md',
    'M\tprojects/shop/notes.md',
  ]);
  /* and the message alone */
  await call(Git.method.commit, { projectId, message: 'The notes and the guide', amend: true });
  assert.deepEqual(
    [count(), git('log', '-1', '--format=%s').trim(), committed().length],
    [2, 'The notes and the guide', 3],
  );
  assert.equal((await read()).roots[0].lastMessage, 'The notes and the guide');
  assert.deepEqual((await read()).recentMessages, [
    'The notes and the guide',
    'Change the notes and the guide',
    message,
  ]);
  assert.equal(git('show', 'HEAD:outside.txt'), 'outside\n');
  close();
});

test('a file that is gone, one that has another name and one that was added are committed as that; a hook that refuses is quoted', async () => {
  const { folder, git } = await shop('git-commit-kinds');
  await rm(join(folder, 'docs', 'plain', 'loose.txt'));
  git('mv', 'notes.md', 'remarks.md');
  await write(folder, { 'docs/added.md': '# Added\n' });
  git('add', 'docs/added.md');
  const { call, projectId, id, changes, close } = await opened(folder);
  assert.deepEqual(await changes(), [
    'Docs: plain/loose.txt DELETED in Changes',
    'added: added.md ADDED in Changes',
    'remarks: remarks.md RENAMED in Changes was notes.md',
  ]);

  /* a hook of the repository refuses: nothing is committed, and its words are what the page is given */
  const hook = join(folder, '.git', 'hooks', 'pre-commit');
  await mkdir(join(folder, '.git', 'hooks'), { recursive: true });
  await writeFile(hook, '#!/bin/sh\necho "The notes need a reviewer."\necho "Ask Lee." >&2\nexit 1\n');
  await chmod(hook, 0o755);
  const files = [
    { itemId: id('remarks'), path: 'remarks.md' },
    { itemId: id('added'), path: 'added.md' },
    { itemId: id('Docs'), path: 'plain/loose.txt' },
  ];
  const no = await refused(call(Git.method.commit, { projectId, message: 'Three kinds', files }));
  assert.deepEqual([no.code, no.message], ['git', 'The notes need a reviewer.\nAsk Lee.']);
  assert.equal(git('rev-list', '--count', 'HEAD').trim(), '1');
  assert.equal((await changes()).length, 3);
  await rm(hook);

  assert.equal(
    (await call(Git.method.commit, { projectId, message: 'Three kinds', files })).message,
    'Committed 3 files to main',
  );
  assert.deepEqual(git('show', '--format=', '--name-status', '-M', 'HEAD').split('\n').filter(Boolean), [
    'A\tdocs/added.md',
    'D\tdocs/plain/loose.txt',
    'R100\tnotes.md\tremarks.md',
  ]);
  assert.deepEqual(await changes(), []);
  assert.equal(git('status', '--porcelain'), '');
  close();
});

test('a rollback leaves the named files as the last commit has them, tells every window, and touches no other file', async () => {
  const { repository, folder, git } = await shop('git-rollback', 'projects/shop');
  await write(repository, {
    'outside.txt': 'outside, changed\n',
    'projects/shop/notes.md': '# Notes\n\nChanged.\n',
    'projects/shop/docs/guide.md': '# Guide\n\nChanged.\n',
    'projects/shop/docs/new.md': '# New\n',
    'projects/shop/docs/added.md': '# Added\n',
    'projects/shop/docs/thrown.md': '# Thrown\n',
  });
  await rm(join(folder, 'docs', 'plain', 'loose.txt'));
  git('mv', 'projects/shop/docs/.adp', 'projects/shop/docs/settings.old');
  git('add', 'projects/shop/docs/added.md', 'projects/shop/docs/thrown.md', 'projects/shop/docs/guide.md');
  git('mv', 'projects/shop/docs/settings.old', 'projects/shop/docs/.adp');
  const { call, projectId, id, changes, page, close } = await opened(folder);
  const text = (path: string): Promise<string> => readFile(join(folder, ...path.split('/')), 'utf8');
  assert.deepEqual(await changes(), [
    'Docs: plain/loose.txt DELETED in Changes',
    'added: added.md ADDED in Changes',
    'Guide: guide.md MODIFIED in Changes',
    'new: new.md UNVERSIONED',
    'thrown: thrown.md ADDED in Changes',
    'Notes: notes.md MODIFIED in Changes',
  ]);

  assert.equal(
    (await refused(call(Git.method.rollback, { projectId }))).message,
    'Select at least one file to roll back.',
  );
  assert.equal(
    (await refused(call(Git.method.rollback, { projectId, files: [{ itemId: id('Docs'), path: 'new.md' }] }))).message,
    'docs/new.md is not tracked by git: there is nothing to roll back.',
  );
  for (const path of ['../../outside.txt', '../../../outside.txt', '.adp'])
    assert.equal(
      (await refused(call(Git.method.rollback, { projectId, files: [{ itemId: id('Docs'), path }] }))).code,
      'gone',
      path,
    );
  assert.equal(await text('notes.md'), '# Notes\n\nChanged.\n');

  /* one file, of one item */
  const from = page.events.length;
  const one = await call(
    Git.method.rollback,
    { projectId, files: [{ itemId: id('Notes'), path: 'notes.md' }] },
    { id: 'rollback-1' },
  );
  assert.equal(one.message, 'Rolled back local changes in Notes');
  assert.equal(await text('notes.md'), '# Notes\n');
  const caused = page.events.slice(from).filter(event => event.cause === 'rollback-1');
  assert.deepEqual(caused.map(event => event.store).sort(), ['Content', 'Git']);
  /* the rest: a staged change, a file that is gone, and one that was added and never committed */
  const more = await call(Git.method.rollback, {
    projectId,
    files: [
      { itemId: id('Guide'), path: 'guide.md' },
      { itemId: id('Docs'), path: 'plain/loose.txt' },
      { itemId: id('Docs'), path: 'added.md' },
    ],
  });
  assert.equal(more.message, 'Rolled back local changes in 3 files');
  assert.deepEqual([await text('docs/guide.md'), await text('docs/plain/loose.txt')], ['# Guide\n', 'loose\n']);
  /* the added file stays as a file, and git does not track it again */
  assert.equal(await text('docs/added.md'), '# Added\n');
  assert.deepEqual(await changes(), [
    'added: added.md UNVERSIONED',
    'new: new.md UNVERSIONED',
    'thrown: thrown.md ADDED in Changes',
  ]);
  /* with "Delete local copies of added files" an added file is deleted, and no file git does not track beside it is */
  const thrown = await call(Git.method.rollback, {
    projectId,
    files: [{ itemId: id('Docs'), path: 'thrown.md' }],
    deleteAdded: true,
  });
  assert.equal(thrown.message, 'Rolled back local changes in thrown');
  await assert.rejects(text('docs/thrown.md'), { code: 'ENOENT' });
  assert.deepEqual(await changes(), ['added: added.md UNVERSIONED', 'new: new.md UNVERSIONED']);
  assert.equal(await text('docs/new.md'), '# New\n');
  /* beside the project nothing was touched */
  assert.equal(await readFile(join(repository, 'outside.txt'), 'utf8'), 'outside, changed\n');
  assert.deepEqual(git('status', '--porcelain').split('\n').filter(Boolean).sort(), [
    ' M outside.txt',
    '?? projects/shop/docs/added.md',
    '?? projects/shop/docs/new.md',
  ]);
  close();
});

test('the state that is read is asked of git at that moment: "Refresh" shows what no watcher told of', async () => {
  const { repository, folder } = await shop('git-refresh', 'projects/shop');
  const { changes, told, page, close } = await opened(folder);
  assert.deepEqual(await changes(), []);
  const from = page.events.length;
  await write(repository, { 'projects/shop/notes.md': '# Notes\n\nChanged.\n' });
  assert.deepEqual(await changes(), ['Notes: notes.md MODIFIED in Changes']);
  /* and the windows that have the project open are told of it */
  await until('the window is told', () => told(from).length === 1);
  close();
});

test('what git did in a terminal is told although a call that only reads found it first', async () => {
  const { folder, git } = await shop('git-read-first');
  const { read, told, call, projectId, page, close } = await opened(folder);
  const head = (snapshot: GitSnapshot | undefined): string | undefined =>
    snapshot?.roots[0].refs.find(ref => ref.name === 'main')?.hash;
  await read();
  const from = page.events.length;
  /* a commit in a terminal, and before any watcher says so a window reads the log and a commit: both ask git for the
     state as it is now, and the window that showed the state before is told that it is another */
  git('commit', '--quiet', '--allow-empty', '-m', 'In a terminal');
  const now = git('rev-parse', '--short', 'HEAD').trim();
  assert.equal((await call(Git.method.log, { projectId, limit: 10 })).commits[0].hash, now);
  await call(Git.method.readCommit, { projectId, hash: now });
  await until('the window is told of the commit', () => head(told(from).at(-1)) === now);
  assert.equal(told(from).length, 1);
  close();
});

test('the shelf sets changes aside and brings them back, whole or file by file, with a conflict where it must, and git knows of none of it', async () => {
  const { repository, folder, git } = await shop('git-shelf', 'projects/shop');
  await write(repository, {
    'outside.txt': 'outside, changed\n',
    'projects/shop/notes.md': '# Notes\n\nChanged.\n',
    'projects/shop/docs/guide.md': '# Guide\n\nChanged.\n',
    'projects/shop/docs/new.md': '# New\n',
  });
  await rm(join(folder, 'docs', 'plain', 'loose.txt'));
  const { call, projectId, id, read, changes, close } = await opened(folder);
  const text = (path: string): Promise<string> => readFile(join(folder, ...path.split('/')), 'utf8');
  const status = (): string[] => git('status', '--porcelain').split('\n').filter(Boolean).sort();
  const shelf = async (): Promise<string[]> =>
    (await call(Git.method.readShelf, { projectId })).shelved.map(
      one =>
        `${one.deleted ? '(deleted) ' : ''}${one.name}: ` +
        one.files.map(file => `${file.path} ${ChangeState[file.state]}`).join(', '),
    );
  assert.deepEqual(await shelf(), []);
  assert.equal(
    (await refused(call(Git.method.shelve, { projectId, name: 'Nothing' }))).message,
    'Select at least one file to shelve.',
  );

  /* a changed file, one that is gone and one git does not track are set aside under a name */
  const shelved = await call(Git.method.shelve, {
    projectId,
    name: 'For later',
    files: [
      { itemId: id('Notes'), path: 'notes.md' },
      { itemId: id('Docs'), path: 'plain/loose.txt' },
      { itemId: id('Docs'), path: 'new.md' },
    ],
  });
  assert.equal(shelved.message, 'Shelved 3 files as For later');
  assert.deepEqual([await text('notes.md'), await text('docs/plain/loose.txt')], ['# Notes\n', 'loose\n']);
  await assert.rejects(text('docs/new.md'), { code: 'ENOENT' });
  assert.deepEqual(await changes(), ['Guide: guide.md MODIFIED in Changes']);
  assert.deepEqual(await shelf(), ['For later: notes.md MODIFIED, docs/plain/loose.txt DELETED, docs/new.md ADDED']);
  /* it is nothing of git's: no stash, no file in the clone, and what is beside the named files is as it was */
  assert.equal(git('stash', 'list'), '');
  assert.deepEqual(status(), [' M outside.txt', ' M projects/shop/docs/guide.md']);

  /* one file comes back, into a changelist, and is taken off the shelf */
  const [one] = (await call(Git.method.readShelf, { projectId })).shelved;
  await call(Git.method.addChangelist, { projectId, name: 'Later', active: false });
  const later = (await read()).changelists.find(list => list.name === 'Later')!.id;
  const back = await call(Git.method.unshelve, {
    projectId,
    id: one.id,
    paths: ['notes.md'],
    changelist: later,
    remove: true,
  });
  assert.equal(back.message, 'Unshelved 1 file');
  assert.equal(await text('notes.md'), '# Notes\n\nChanged.\n');
  assert.deepEqual(await changes(), ['Guide: guide.md MODIFIED in Changes', 'Notes: notes.md MODIFIED in Later']);
  assert.deepEqual(await shelf(), ['For later: docs/plain/loose.txt DELETED, docs/new.md ADDED']);

  /* "Delete…" lists it as deleted, from where it is restored */
  await call(Git.method.dropShelved, { projectId, id: one.id });
  assert.deepEqual(await shelf(), ['(deleted) For later: docs/plain/loose.txt DELETED, docs/new.md ADDED']);
  await call(Git.method.restoreShelved, { projectId, id: one.id });
  assert.deepEqual(await shelf(), ['For later: docs/plain/loose.txt DELETED, docs/new.md ADDED']);
  /* the rest comes back whole and stays on the shelf, as nobody asked to take it off */
  assert.equal((await call(Git.method.unshelve, { projectId, id: one.id })).message, 'Unshelved 2 files');
  await assert.rejects(text('docs/plain/loose.txt'), { code: 'ENOENT' });
  assert.equal(await text('docs/new.md'), '# New\n');
  assert.deepEqual(await changes(), [
    'Docs: plain/loose.txt DELETED in Changes',
    'Guide: guide.md MODIFIED in Changes',
    'new: new.md ADDED in Changes',
    'Notes: notes.md MODIFIED in Later',
  ]);
  assert.deepEqual(await shelf(), ['For later: docs/plain/loose.txt DELETED, docs/new.md ADDED']);
  /* what is gone already cannot go a second time: git's words say so, and it stays on the shelf though asked off it */
  const again = await refused(
    call(Git.method.unshelve, { projectId, id: one.id, paths: ['docs/plain/loose.txt'], remove: true }),
  );
  assert.equal(again.code, 'git');
  assert.match(again.message, /loose\.txt: does not exist in index/);
  assert.equal(await text('docs/new.md'), '# New\n');
  assert.deepEqual(await shelf(), ['For later: docs/plain/loose.txt DELETED, docs/new.md ADDED']);
  /* and of two files one of which comes back, the other is told of and stays */
  assert.match(
    (await call(Git.method.unshelve, { projectId, id: one.id, remove: true })).message,
    /^Unshelved 1 file\. 1 file could not be brought back and stays on the shelf: .*loose\.txt/,
  );
  assert.deepEqual(await shelf(), ['For later: docs/plain/loose.txt DELETED']);
  /* deleted, and deleted for good from there */
  await call(Git.method.dropShelved, { projectId, id: one.id });
  await call(Git.method.dropShelved, { projectId, id: one.id });
  assert.deepEqual(await shelf(), []);
  assert.equal((await refused(call(Git.method.unshelve, { projectId, id: one.id }))).code, 'unknown');

  /* a file that changed meanwhile where the shelved change changes it is merged, and is in conflict */
  await call(Git.method.shelve, { projectId, name: 'Guide', files: [{ itemId: id('Guide'), path: 'guide.md' }] });
  assert.equal(await text('docs/guide.md'), '# Guide\n');
  await write(repository, { 'projects/shop/docs/guide.md': '# Guide\n\nOther.\n' });
  git('commit', '--quiet', '-m', 'Another guide', '--', 'projects/shop/docs/guide.md');
  const [guide] = (await call(Git.method.readShelf, { projectId })).shelved;
  assert.equal(
    (await call(Git.method.unshelve, { projectId, id: guide.id, remove: true })).message,
    'Unshelved 1 file, with conflicts in docs/guide.md',
  );
  const merged = await text('docs/guide.md');
  assert.ok(merged.includes('Other.') && merged.includes('Changed.') && merged.includes('<<<<<<<'), merged);
  assert.ok((await changes()).includes('Guide: guide.md CONFLICTED in Changes'), (await changes()).join());
  assert.deepEqual(await shelf(), ['(deleted) Guide: docs/guide.md MODIFIED']);
  close();
});

test('what is read while the program changes the repository takes no file out of its changelist', async () => {
  const { repository, folder, git } = await shop('git-meanwhile');
  const { call, projectId, id, read, changes, close } = await opened(folder);
  await write(repository, { 'docs/plain/loose.txt': 'loose, changed\n' });
  await call(Git.method.addChangelist, { projectId, name: 'Later', active: false });
  const later = (await read()).changelists.find(list => list.name === 'Later')!.id;
  await call(Git.method.moveToChangelist, {
    projectId,
    files: [{ itemId: id('Docs'), path: 'plain/loose.txt' }],
    changelist: later,
  });
  assert.deepEqual(await changes(), ['Docs: plain/loose.txt MODIFIED in Later']);
  /* in the middle of a change of the program's own, as an update is, the change is out of the file for a moment, and
     a window reads just then: the file is in its changelist when the change is back */
  const before = changesOf(repository);
  assert.equal(before % 2, 0);
  await changing(repository, async () => {
    git('stash', '--quiet');
    assert.deepEqual(await changes(), []);
    git('stash', 'pop', '--quiet');
  });
  assert.equal(changesOf(repository), before + 2);
  assert.deepEqual(await changes(), ['Docs: plain/loose.txt MODIFIED in Later']);
  /* with nothing going on, a file that is no longer changed is in no changelist: changed again, it is in the
     active one */
  git('stash', '--quiet');
  assert.deepEqual(await changes(), []);
  git('stash', 'pop', '--quiet');
  assert.deepEqual(await changes(), ['Docs: plain/loose.txt MODIFIED in Changes']);
  close();

  /* a state that began to be read before a change of the program's own, and was read while or after it, is not of
     this moment either, though nothing is going on by the time it is there; one that is read after it is */
  const root = new WatchedRoot(repository, '', () => undefined, undefined, SILENT);
  const across = root.refresh(false);
  await changing(repository, async () => undefined);
  assert.equal(root.isNow(await across), false);
  assert.equal(root.isNow(await root.refresh(false)), true);
  root.stop();
});

/* A remote the clone pushes its branch to and follows, and a clone of that remote somebody else works in: `theirs`
   is git in a terminal there, and `pushed` commits a file there and pushes it. */
async function withRemote(repository: string, git: Terminal) {
  const remote = join(repository, '..', 'remote.git');
  git('init', '--quiet', '--bare', '--initial-branch=main', remote);
  git('remote', 'add', 'origin', remote);
  git('-c', 'push.negotiate=false', 'push', '--quiet', '--set-upstream', 'origin', 'main');
  const other = join(repository, '..', 'other');
  git('clone', '--quiet', remote, other);
  const theirs = gitIn(other);
  const pushed = async (path: string, text: string, message: string): Promise<void> => {
    await write(other, { [path]: text });
    theirs('add', '--', path);
    theirs('commit', '--quiet', '-m', message);
    theirs('push', '--quiet');
  };
  return { remote, other, theirs, pushed };
}

test('an update fetches and then merges or rebases, with local changes set aside on the shelf and put back, and says what came in', async () => {
  const { repository, folder, git } = await shop('git-update', 'projects/shop');
  const { pushed } = await withRemote(repository, git);
  const { call, projectId, id, read, changes, close } = await opened(folder);
  const text = (path: string): Promise<string> => readFile(join(folder, ...path.split('/')), 'utf8');
  const shelf = async (): Promise<string[]> =>
    (await call(Git.method.readShelf, { projectId })).shelved.map(
      one => `${one.deleted ? '(deleted) ' : ''}${one.name}: ${one.files.map(file => file.path).join(', ')}`,
    );
  const far = async (): Promise<number[]> => (root => [root.ahead, root.behind])((await read()).roots[0]);

  /* nothing to take in */
  const none = await call(Git.method.update, { projectId, how: UpdateHow.MERGE });
  assert.deepEqual([none.message, none.commits.length, none.files.length], ['All files are up to date', 0, 0]);

  /* somebody pushed two commits; here is a commit that was not pushed, and a change that is not committed, in a
     changelist of its own */
  await pushed('projects/shop/docs/theirs.md', '# Theirs\n', 'A page of theirs');
  await pushed('projects/shop/docs/guide.md', '# Guide\n\nTheirs.\n', 'The guide, by them\n\nWith a line more.');
  await pushed('outside.txt', 'outside, theirs\n', 'Outside the project');
  await write(repository, { 'projects/shop/notes.md': '# Notes\n\nMine.\n' });
  git('commit', '--quiet', '-m', 'Mine', '--', 'projects/shop/notes.md');
  await write(repository, { 'projects/shop/docs/plain/loose.txt': 'loose, changed\n' });
  await call(Git.method.addChangelist, { projectId, name: 'Later', active: false });
  const later = (await read()).changelists.find(list => list.name === 'Later')!.id;
  await call(Git.method.moveToChangelist, {
    projectId,
    files: [{ itemId: id('Docs'), path: 'plain/loose.txt' }],
    changelist: later,
  });
  /* "Fetch" by itself asks the remote and takes nothing in */
  assert.deepEqual(await far(), [1, 0]);
  assert.equal((await call(Git.method.fetch, { projectId })).message, 'Fetched. origin/main has 3 commits to take in.');
  assert.deepEqual(await far(), [1, 3]);
  assert.equal(await text('docs/guide.md'), '# Guide\n');

  /* merged: what came in is told, the newest first, with the files of the project that are another now */
  const merged = await call(Git.method.update, { projectId, how: UpdateHow.MERGE });
  assert.equal(merged.message, '2 files updated in 3 commits');
  assert.deepEqual(
    merged.commits.map(one => `${one.message} by ${one.author}`),
    ['Outside the project by A test', 'The guide, by them by A test', 'A page of theirs by A test'],
  );
  assert.ok(merged.commits.every(one => /^[0-9a-f]{40}$/.test(one.fullHash) && !Number.isNaN(Date.parse(one.at))));
  assert.deepEqual(merged.files.map(file => `${file.path} ${ChangeState[file.state]}`).sort(), [
    'docs/guide.md MODIFIED',
    'docs/theirs.md ADDED',
  ]);
  assert.equal(merged.files.find(file => file.path === 'docs/guide.md')!.itemId, id('Guide'));
  assert.deepEqual(
    [await text('docs/guide.md'), await text('docs/theirs.md'), await text('notes.md')],
    ['# Guide\n\nTheirs.\n', '# Theirs\n', '# Notes\n\nMine.\n'],
  );
  assert.equal(git('log', '-1', '--format=%P').trim().split(' ').length, 2, 'a merge commit is on top');
  assert.deepEqual(await far(), [2, 0]);
  /* the change that was not committed is back, in its changelist, and its shelf is listed as deleted */
  assert.equal(await text('docs/plain/loose.txt'), 'loose, changed\n');
  assert.deepEqual(await changes(), ['Docs: plain/loose.txt MODIFIED in Later']);
  const kept = await shelf();
  assert.equal(kept.length, 1);
  assert.match(
    kept[0],
    /^\(deleted\) Uncommitted changes before Update at \d+ \w+ \d{4}, \d\d:\d\d \[Later\]: docs\/plain\/loose\.txt$/,
  );

  /* rebased: the commits that were not pushed are on top of what the remote has, and no merge commit is made */
  await pushed('projects/shop/docs/theirs.md', '# Theirs\n\nMore.\n', 'More of theirs');
  /* a window that reads meanwhile is told what is changed at that moment, which the change that is set aside is
     not: it is back in its changelist all the same */
  let going = true;
  const rebasing = call(Git.method.update, { projectId, how: UpdateHow.REBASE }).finally(() => (going = false));
  while (going) await read();
  const rebased = await rebasing;
  assert.equal(rebased.message, '1 file updated in 1 commit');
  assert.deepEqual(
    rebased.files.map(file => `${file.path} ${ChangeState[file.state]}`),
    ['docs/theirs.md MODIFIED'],
  );
  assert.equal(git('rev-list', '--count', '--merges', 'origin/main..main').trim(), '0');
  assert.equal(git('rev-list', '--count', 'origin/main..main').trim(), '1');
  assert.deepEqual(
    [await text('notes.md'), await text('docs/theirs.md')],
    ['# Notes\n\nMine.\n', '# Theirs\n\nMore.\n'],
  );
  assert.deepEqual(await far(), [1, 0]);
  assert.deepEqual(await changes(), ['Docs: plain/loose.txt MODIFIED in Later']);

  /* "Reset to the Remote Branch": the branch is as the remote has it, the commit that was not pushed is gone, and
     the change that was not committed is still there */
  const reset = await call(Git.method.update, { projectId, how: UpdateHow.RESET });
  assert.equal(reset.message, 'main is as origin/main has it: 1 commit that was not pushed is gone');
  assert.equal(git('rev-parse', 'main'), git('rev-parse', 'origin/main'));
  assert.deepEqual([await text('notes.md'), await far()], ['# Notes\n', [0, 0]]);
  assert.deepEqual(await changes(), ['Docs: plain/loose.txt MODIFIED in Later']);
  close();
});

test('an update that meets a conflict says so and keeps the local changes on the shelf, and one git refuses leaves everything as it was', async () => {
  const { repository, folder, git } = await shop('git-update-conflict');
  const { pushed } = await withRemote(repository, git);
  const { call, projectId, read, changes, close } = await opened(folder);
  const text = (path: string): Promise<string> => readFile(join(folder, ...path.split('/')), 'utf8');
  const shelf = async (): Promise<string[]> =>
    (await call(Git.method.readShelf, { projectId })).shelved.map(
      one => `${one.deleted ? '(deleted) ' : ''}${one.files.map(file => file.path).join(', ')}`,
    );

  /* a file git does not track is in the way of one that comes in: git refuses, in its own words, and the change that
     was set aside is back */
  await pushed('docs/clash.md', '# Theirs\n', 'A page of theirs');
  await write(repository, { 'docs/clash.md': '# Mine\n', 'docs/plain/loose.txt': 'loose, changed\n' });
  const no = await refused(call(Git.method.update, { projectId, how: UpdateHow.MERGE }));
  assert.equal(no.code, 'git');
  assert.match(no.message, /untracked working tree files would be overwritten/);
  assert.deepEqual([await text('docs/clash.md'), await text('docs/plain/loose.txt')], ['# Mine\n', 'loose, changed\n']);
  /* the file that was in the way is an item of its own by now: the folder it is in was read again */
  assert.deepEqual((await changes()).map(line => line.slice(line.indexOf(': ') + 2)).sort(), [
    'clash.md UNVERSIONED',
    'plain/loose.txt MODIFIED in Changes',
  ]);
  assert.deepEqual(await shelf(), ['(deleted) docs/plain/loose.txt']);
  assert.equal((await read()).roots[0].operation, Operation.UNSPECIFIED);
  await rm(join(folder, 'docs', 'clash.md'));

  /* both changed the same line: the merge stops at the conflict, which is said, and what was not committed stays on
     the shelf until the merge is concluded */
  await write(repository, { 'notes.md': '# Notes\n\nMine.\n' });
  git('commit', '--quiet', '-m', 'Mine', '--', 'notes.md');
  await pushed('notes.md', '# Notes\n\nTheirs.\n', 'Theirs');
  const stopped = await call(Git.method.update, { projectId, how: UpdateHow.MERGE });
  assert.match(stopped.message, /^origin\/main was merged with a conflict in 1 file\. /);
  assert.match(stopped.message, /on the shelf/);
  const root = (await read()).roots[0];
  assert.equal(root.operation, Operation.MERGE);
  assert.ok((await changes()).includes('Notes: notes.md CONFLICTED in Changes'), (await changes()).join());
  assert.equal(await text('docs/plain/loose.txt'), 'loose\n');
  assert.deepEqual(await shelf(), ['docs/plain/loose.txt', '(deleted) docs/plain/loose.txt']);
  /* in the middle of a merge nothing is updated */
  assert.match(
    (await refused(call(Git.method.update, { projectId, how: UpdateHow.MERGE }))).message,
    /in the middle of a merge/,
  );
  close();
});

test('where there is nothing to update from, an update and a fetch say what is missing', async () => {
  const { repository, folder, git } = await shop('git-update-none');
  const { call, projectId, close } = await opened(folder);
  /* no remote */
  assert.equal(
    (await refused(call(Git.method.update, { projectId, how: UpdateHow.MERGE }))).message,
    'This repository has no remote: there is nothing to update from.',
  );
  assert.equal(
    (await refused(call(Git.method.fetch, { projectId }))).message,
    'This repository has no remote: there is nothing to fetch.',
  );
  /* a remote, and a branch that follows none of its branches */
  await withRemote(repository, git);
  git('switch', '--quiet', '-c', 'solo');
  const no = await refused(call(Git.method.update, { projectId, how: UpdateHow.REBASE }));
  assert.deepEqual(
    [no.code, no.message, no.actionLabel, no.actionMethod],
    [
      'no-upstream',
      'solo follows no branch of a remote, so there is nothing to update it from. Push it, and it follows the branch the push makes.',
      'Push…',
      methodName(Git.method.push),
    ],
  );
  assert.equal((await call(Git.method.fetch, { projectId })).message, 'Fetch successful');
  close();
});

test('a push says what goes out before it goes, sends it, makes a new branch on the remote, and writes over only with a lease', async () => {
  const { repository, folder, git } = await shop('git-push', 'projects/shop');
  const { remote, other, theirs, pushed } = await withRemote(repository, git);
  const { call, projectId, id, read, told, close } = await opened(folder);
  const there = gitIn(remote);
  const at = (where: Terminal, name: string): string => where('rev-parse', name).trim();
  const far = async (): Promise<(string | number)[]> =>
    (root => [root.branch, root.upstream, root.ahead, root.behind])((await read()).roots[0]);
  /* what would go out: the commits by the first line of their message, each with the files of the project it
     changed */
  const going = async (): Promise<string[]> =>
    (await call(Git.method.outgoing, { projectId })).commits.map(
      commit =>
        `${commit.message}: ` + commit.files.map(file => `${file.path} ${ChangeState[file.state]}`.trim()).join(', '),
    );

  /* nothing goes out */
  const none = await call(Git.method.outgoing, { projectId });
  assert.deepEqual(
    [none.branch, none.remote, none.remoteBranch, none.newBranch, none.protectedBranch, none.commits.length],
    ['main', 'origin', 'main', false, true, 0],
  );
  assert.equal((await call(Git.method.push, { projectId })).message, 'Everything is up to date');

  /* three commits that were not pushed: two of the project, the newer with a file more, and one outside its root
     folder */
  await write(repository, { 'projects/shop/notes.md': '# Notes\n\nMine.\n' });
  git('commit', '--quiet', '-m', 'Mine', '--', 'projects/shop/notes.md');
  await write(repository, {
    'projects/shop/docs/plain/loose.txt': 'loose, changed\n',
    'projects/shop/docs/plain/more.txt': 'more\n',
  });
  git('add', '--', 'projects/shop/docs/plain');
  git('commit', '--quiet', '-m', 'Loose and more\n\nWith a line more.');
  await write(repository, { 'outside.txt': 'outside, mine\n' });
  git('commit', '--quiet', '-m', 'Outside', '--', 'outside.txt');
  assert.deepEqual(await going(), [
    'Outside: ',
    'Loose and more: docs/plain/loose.txt MODIFIED, docs/plain/more.txt ADDED',
    'Mine: notes.md MODIFIED',
  ]);
  const files = (await call(Git.method.outgoing, { projectId })).commits[2].files;
  assert.deepEqual([files[0].itemId, files[0].previousPath], [id('Notes'), '']);
  assert.notEqual(at(there, 'main'), at(git, 'main'));
  const from = told().length;
  assert.equal((await call(Git.method.push, { projectId })).message, 'Pushed 3 commits to origin/main');
  assert.equal(at(there, 'main'), at(git, 'main'));
  assert.deepEqual(await far(), ['main', 'origin/main', 0, 0]);
  /* every window is told that nothing is left to push */
  assert.equal(told(from).at(-1)?.roots[0].ahead, 0);
  assert.deepEqual(await going(), []);

  /* somebody pushed meanwhile: the push is rejected, which is told apart from any other refusal, and the remote is
     as they left it; the program fetched, so the page says how far the two are apart */
  theirs('pull', '--quiet', '--ff-only');
  await pushed('projects/shop/docs/theirs.md', '# Theirs\n', 'A page of theirs');
  await write(repository, { 'projects/shop/notes.md': '# Notes\n\nMine, again.\n' });
  git('commit', '--quiet', '-m', 'Mine again', '--', 'projects/shop/notes.md');
  const theirsAt = at(there, 'main');
  const rejected = await refused(call(Git.method.push, { projectId }));
  assert.deepEqual(
    [rejected.code, rejected.message],
    [
      'rejected',
      'Push of main was rejected: origin/main has 1 commit that is not here. Remote changes need to be merged before pushing.',
    ],
  );
  assert.equal(at(there, 'main'), theirsAt);
  assert.deepEqual(await far(), ['main', 'origin/main', 1, 1]);
  /* main is a protected branch: nothing writes over it */
  const kept = await refused(call(Git.method.push, { projectId, forceWithLease: true }));
  assert.deepEqual([kept.code, kept.message], ['invalid', 'main is a protected branch: it is not force pushed.']);
  assert.equal(at(there, 'main'), theirsAt);
  /* after the update the push goes */
  await call(Git.method.update, { projectId, how: UpdateHow.REBASE });
  assert.equal((await call(Git.method.push, { projectId })).message, 'Pushed 1 commit to origin/main');
  assert.equal(at(there, 'main'), at(git, 'main'));

  /* a branch the remote does not have: what goes out is what no branch of the remote has, the push makes the branch
     there, and the branch follows it from then on */
  git('switch', '--quiet', '-c', 'features/one');
  await write(repository, { 'projects/shop/notes.md': '# Notes\n\nOne.\n' });
  git('commit', '--quiet', '-m', 'One', '--', 'projects/shop/notes.md');
  const fresh = await call(Git.method.outgoing, { projectId });
  assert.deepEqual(
    [fresh.branch, fresh.remote, fresh.remoteBranch, fresh.newBranch, fresh.protectedBranch],
    ['features/one', 'origin', 'features/one', true, false],
  );
  assert.deepEqual(await going(), ['One: notes.md MODIFIED']);
  assert.equal(
    (await call(Git.method.push, { projectId })).message,
    'Pushed features/one to new branch origin/features/one',
  );
  assert.equal(at(there, 'features/one'), at(git, 'features/one'));
  assert.deepEqual(await far(), ['features/one', 'origin/features/one', 0, 0]);

  /* a commit that was pushed is amended: a push is rejected, and "Force Push" writes over what the remote has */
  await write(repository, { 'projects/shop/notes.md': '# Notes\n\nOne, amended.\n' });
  git('commit', '--quiet', '--amend', '-m', 'One, amended', '--', 'projects/shop/notes.md');
  assert.equal((await refused(call(Git.method.push, { projectId }))).code, 'rejected');
  assert.equal(
    (await call(Git.method.push, { projectId, forceWithLease: true })).message,
    'Force pushed features/one to origin/features/one',
  );
  assert.equal(at(there, 'features/one'), at(git, 'features/one'));
  assert.deepEqual(await far(), ['features/one', 'origin/features/one', 0, 0]);

  /* with lease: somebody pushed to the branch since it was last fetched here, and a force push does not write over
     what they pushed; the remote's own words say so */
  theirs('fetch', '--quiet');
  theirs('switch', '--quiet', 'features/one');
  await write(other, { 'projects/shop/docs/theirs.md': '# Theirs\n\nOn the branch.\n' });
  theirs('commit', '--quiet', '-m', 'Theirs, on the branch', '--', 'projects/shop/docs/theirs.md');
  theirs('push', '--quiet');
  const onBranch = at(there, 'features/one');
  git('commit', '--quiet', '--amend', '-m', 'One, amended again');
  const stale = await refused(call(Git.method.push, { projectId, forceWithLease: true }));
  assert.equal(stale.code, 'git');
  assert.match(stale.message, /stale info/);
  assert.equal(at(there, 'features/one'), onBranch);

  /* any other refusal is the remote's own words: a hook there that takes nothing */
  await write(remote, { 'hooks/pre-receive': '#!/bin/sh\necho "No pushes on a Friday" >&2\nexit 1\n' });
  await chmod(join(remote, 'hooks', 'pre-receive'), 0o755);
  git('switch', '--quiet', 'main');
  await write(repository, { 'projects/shop/notes.md': '# Notes\n\nFriday.\n' });
  git('commit', '--quiet', '-m', 'Friday', '--', 'projects/shop/notes.md');
  const friday = await refused(call(Git.method.push, { projectId }));
  assert.equal(friday.code, 'git');
  assert.match(friday.message, /No pushes on a Friday/);
  assert.deepEqual(await far(), ['main', 'origin/main', 1, 0]);

  /* no branch is checked out: there is nothing to push */
  git('switch', '--quiet', '--detach');
  assert.equal(
    (await refused(call(Git.method.push, { projectId }))).message,
    'No branch is checked out: there is nothing to push.',
  );
  close();
});

test('a commit that is asked to push as well commits and then pushes, and a first push makes the branch on a remote that has none', async () => {
  const { repository, folder, git } = await shop('git-commit-push');
  const { call, projectId, id, read, close } = await opened(folder);
  const commitAndPush = (message: string) =>
    call(Git.method.commit, { projectId, message, push: true, files: [{ itemId: id('Notes'), path: 'notes.md' }] });
  /* no remote: the commit is made, and the words say that it was, and in git's own why it did not go out */
  await write(repository, { 'notes.md': '# Notes\n\nOne.\n' });
  const alone = await refused(commitAndPush('One'));
  assert.equal(alone.code, 'git');
  assert.match(alone.message, /^Committed 1 file to main\. [^]*origin/);
  assert.equal(git('log', '-1', '--format=%s').trim(), 'One');
  /* a remote that was added and never pushed to: every commit of the branch goes out, the first with every file of
     the project, and the push makes the branch there, which the branch follows from then on */
  const remote = join(repository, '..', 'remote.git');
  git('init', '--quiet', '--bare', '--initial-branch=main', remote);
  git('remote', 'add', 'origin', remote);
  const first = await call(Git.method.outgoing, { projectId });
  assert.deepEqual(
    [first.remote, first.remoteBranch, first.newBranch, first.commits.map(commit => commit.message)],
    ['origin', 'main', true, git('log', '--format=%s').trim().split('\n')],
  );
  assert.deepEqual(
    first.commits[0].files.map(file => `${file.path} ${ChangeState[file.state]}`),
    ['notes.md MODIFIED'],
  );
  assert.ok(first.commits.at(-1)!.files.some(file => file.path === 'notes.md' && file.state === ChangeState.ADDED));
  assert.equal((await call(Git.method.push, { projectId })).message, 'Pushed main to new branch origin/main');
  assert.equal(gitIn(remote)('rev-parse', 'main'), git('rev-parse', 'main'));
  assert.equal((await read()).roots[0].upstream, 'origin/main');
  /* with a remote the commit goes out with it */
  await write(repository, { 'notes.md': '# Notes\n\nTwo.\n' });
  assert.equal((await commitAndPush('Two')).message, 'Committed 1 file to main and pushed to origin/main');
  assert.equal(gitIn(remote)('log', '-1', '--format=%s', 'main').trim(), 'Two');
  close();
});

/* a file with lines enough that a change at its start and one at its end are two changes */
const LINES = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const lines = (first = 'one', last = 'nine'): string => [first, ...LINES.slice(1, -1), last].join('\n') + '\n';

test('a branch is made, checked out, renamed, deleted and restored, and a tag or a commit is checked out with no branch', async () => {
  const { repository, folder, git } = await shop('git-branches');
  const { call, projectId, read, close } = await opened(folder);
  const root = async () => (await read()).roots[0];
  const branches = async () => (await root()).refs.filter(ref => ref.kind === RefKind.LOCAL).map(ref => ref.name);

  assert.equal(
    (await call(Git.method.createBranch, { projectId, name: 'features/one', checkout: true })).message,
    'Branch features/one was created',
  );
  assert.equal(git('branch', '--show-current').trim(), 'features/one');
  assert.deepEqual([(await root()).branch, (await root()).recent], ['features/one', ['main']]);
  /* a name git does not take, and one that is taken */
  assert.equal((await refused(call(Git.method.createBranch, { projectId, name: 'a..b' }))).code, 'invalid');
  assert.equal((await refused(call(Git.method.createBranch, { projectId, name: ' ' }))).code, 'invalid');
  const twice = await refused(call(Git.method.createBranch, { projectId, name: 'features/one' }));
  assert.equal(twice.code, 'git');
  assert.match(twice.message, /already exists/);

  /* a commit on it; the other branch is checked out again, and the files are as that one has them */
  await write(repository, { 'notes.md': '# Notes\n\nOne.\n' });
  git('commit', '--quiet', '-am', 'One');
  assert.equal((await call(Git.method.checkout, { projectId, ref: 'main' })).message, 'Checked out main');
  assert.equal(await readFile(join(folder, 'notes.md'), 'utf8'), '# Notes\n');
  assert.deepEqual([(await root()).branch, (await root()).recent], ['main', ['features/one']]);
  assert.equal((await call(Git.method.checkout, { projectId, ref: 'main' })).message, 'main is checked out already');
  /* a branch from another, which stays where it is */
  await call(Git.method.createBranch, { projectId, name: 'features/two', at: 'features/one' });
  assert.equal(git('rev-parse', 'features/two'), git('rev-parse', 'features/one'));
  assert.equal(git('branch', '--show-current').trim(), 'main');

  assert.equal(
    (await call(Git.method.renameBranch, { projectId, name: 'features/two', to: 'features/second' })).message,
    'Renamed features/two to features/second',
  );
  assert.deepEqual(await branches(), ['features/one', 'features/second', 'main']);
  assert.equal(
    (await refused(call(Git.method.renameBranch, { projectId, name: 'features/second', to: 'main' }))).code,
    'git',
  );

  /* a branch with a commit that is not merged: git keeps it unless it is said, and what is said then is how many */
  assert.equal((await refused(call(Git.method.deleteBranch, { projectId, name: 'features/second' }))).code, 'git');
  const was = git('rev-parse', 'features/second').trim();
  const deleted = await call(Git.method.deleteBranch, { projectId, name: 'features/second', unmerged: true });
  assert.deepEqual(
    [deleted.message, deleted.hash],
    ['Deleted branch features/second, with 1 commit that was not merged', was],
  );
  assert.deepEqual(await branches(), ['features/one', 'main']);
  /* restored: made again at the commit it was at */
  await call(Git.method.createBranch, { projectId, name: 'features/second', at: deleted.hash });
  assert.equal(git('rev-parse', 'features/second').trim(), was);
  /* the branches that were checked out lately, the last first, and under the name a branch has now */
  await call(Git.method.checkout, { projectId, ref: 'features/second' });
  assert.deepEqual((await root()).recent, ['main', 'features/one']);
  await call(Git.method.checkout, { projectId, ref: 'main' });
  assert.deepEqual((await root()).recent, ['features/second', 'features/one']);
  await call(Git.method.renameBranch, { projectId, name: 'features/second', to: 'features/2nd' });
  assert.deepEqual((await root()).recent, ['features/2nd', 'features/one']);
  /* a branch that is merged says nothing of commits, the one that is checked out stays, and one that is not there */
  git('branch', 'merged', 'main');
  assert.equal((await call(Git.method.deleteBranch, { projectId, name: 'merged' })).message, 'Deleted branch merged');
  const current = await refused(call(Git.method.deleteBranch, { projectId, name: 'main', unmerged: true }));
  assert.deepEqual(
    [current.code, current.message],
    ['invalid', 'main is checked out: check out another branch before it is deleted.'],
  );
  assert.equal(git('branch', '--show-current').trim(), 'main');
  assert.equal((await refused(call(Git.method.deleteBranch, { projectId, name: 'nowhere' }))).code, 'unknown');

  /* a tag, and a commit: checked out with no branch */
  git('tag', 'v1', 'features/one');
  assert.equal((await call(Git.method.checkout, { projectId, ref: 'v1' })).message, 'Checked out v1');
  assert.deepEqual([(await root()).branch, (await root()).detached], ['', 'v1']);
  assert.equal(await readFile(join(folder, 'notes.md'), 'utf8'), '# Notes\n\nOne.\n');
  const first = git('rev-parse', '--short', 'main').trim();
  await call(Git.method.checkout, { projectId, ref: first });
  assert.deepEqual([(await root()).branch, (await root()).detached], ['', first]);
  assert.equal(git('rev-parse', 'HEAD'), git('rev-parse', 'main'));
  /* what a branch follows, and by how many commits each differs, is told with it */
  const remote = join(repository, '..', 'remote.git');
  git('init', '--quiet', '--bare', '--initial-branch=main', remote);
  git('remote', 'add', 'origin', remote);
  git('-c', 'push.negotiate=false', 'push', '--quiet', '--set-upstream', 'origin', 'main');
  git('switch', '--quiet', 'main');
  await write(repository, { 'notes.md': '# Notes\n\nMain.\n' });
  git('commit', '--quiet', '-am', 'Main');
  const main = (await root()).refs.find(ref => ref.kind === RefKind.LOCAL && ref.name === 'main')!;
  assert.deepEqual([main.upstream, main.ahead, main.behind], ['origin/main', 1, 0]);
  /* a branch of the remote is checked out as the branch of its name here, which follows it */
  gitIn(remote)('branch', 'theirs', 'main');
  git('fetch', '--quiet');
  assert.equal((await call(Git.method.checkout, { projectId, ref: 'origin/theirs' })).message, 'Checked out theirs');
  assert.equal(git('rev-parse', '--abbrev-ref', 'theirs@{upstream}').trim(), 'origin/theirs');
  /* a branch whose commits the branch it follows has is merged, though what is checked out then has them not */
  await write(repository, { 'docs/guide.md': '# Guide\n\nTheirs.\n' });
  git('commit', '--quiet', '-am', 'Theirs');
  git('-c', 'push.negotiate=false', 'push', '--quiet');
  await call(Git.method.checkout, { projectId, ref: 'main' });
  assert.equal((await call(Git.method.deleteBranch, { projectId, name: 'theirs' })).message, 'Deleted branch theirs');
  close();
});

test('a checkout keeps the changes it writes over none of, names those that are in the way, and is smart or forced', async () => {
  const { repository, folder, git } = await shop('git-checkout');
  await write(repository, { 'notes.md': lines() });
  git('commit', '--quiet', '-am', 'Lines');
  git('switch', '--quiet', '-c', 'features/one');
  await write(repository, { 'notes.md': lines('one', 'nine of one'), 'docs/new.md': '# New\n' });
  git('add', '.');
  git('commit', '--quiet', '-m', 'One');
  git('switch', '--quiet', 'main');
  const { call, projectId, changes, close } = await opened(folder);
  const file = (path: string) => readFile(join(folder, path), 'utf8');

  /* a change the checkout writes over nothing of stays, there and back */
  await write(repository, { 'docs/guide.md': '# Guide\n\nMine.\n' });
  await call(Git.method.checkout, { projectId, ref: 'features/one' });
  assert.deepEqual(await changes(), ['Guide: guide.md MODIFIED in Changes']);
  await call(Git.method.checkout, { projectId, ref: 'main' });
  assert.equal(await file('docs/guide.md'), '# Guide\n\nMine.\n');

  /* a changed file the other branch has another of, and a file git does not track where it has one, are in the way */
  await write(repository, { 'notes.md': lines('one of mine'), 'docs/new.md': '# Mine\n' });
  const way = await refused(call(Git.method.checkout, { projectId, ref: 'features/one' }));
  assert.deepEqual(
    [way.code, way.message],
    [
      'in-the-way',
      'Your local changes to the following files would be overwritten by checkout:\ndocs/new.md\nnotes.md',
    ],
  );
  assert.equal(git('branch', '--show-current').trim(), 'main');
  assert.equal(await file('notes.md'), lines('one of mine'));

  /* smart: the changes are set aside and put back on the other branch, where both changes of the file are in it */
  await rm(join(folder, 'docs', 'new.md'));
  assert.equal(
    (await call(Git.method.checkout, { projectId, ref: 'features/one', smart: true })).message,
    'Checked out features/one',
  );
  assert.equal(git('branch', '--show-current').trim(), 'features/one');
  assert.equal(await file('notes.md'), lines('one of mine', 'nine of one'));
  assert.deepEqual((await changes()).sort(), [
    'Guide: guide.md MODIFIED in Changes',
    'Notes: notes.md MODIFIED in Changes',
  ]);
  assert.match(
    (await call(Git.method.readShelf, { projectId })).shelved.map(one => `${one.name} ${one.deleted}`).join(),
    /^Uncommitted changes before Checkout at .* \[Changes\] true$/,
  );

  /* forced: the changes are given up, as git's forced checkout does, also the one that is not in the way */
  const forced = await refused(call(Git.method.checkout, { projectId, ref: 'main' }));
  assert.equal(forced.message, 'Your local changes to the following file would be overwritten by checkout:\nnotes.md');
  assert.equal((await call(Git.method.checkout, { projectId, ref: 'main', force: true })).message, 'Checked out main');
  assert.equal(await file('notes.md'), lines());
  assert.deepEqual([await changes(), git('status', '--porcelain').trim()], [[], '']);
  /* a file git does not track that is in the way is given up too: the file is as the other branch has it */
  await write(repository, { 'docs/new.md': '# Mine\n' });
  await call(Git.method.checkout, { projectId, ref: 'features/one', force: true });
  assert.deepEqual([git('branch', '--show-current').trim(), await file('docs/new.md')], ['features/one', '# New\n']);
  close();
});

test('a branch is merged and rebased with the changes set aside, stops at a conflict, and is compared with what is checked out', async () => {
  const { repository, folder, git } = await shop('git-merge');
  await write(repository, { 'notes.md': lines() });
  git('commit', '--quiet', '-am', 'Lines');
  git('switch', '--quiet', '-c', 'features/one');
  await write(repository, { 'docs/guide.md': '# Guide\n\nOne.\n' });
  git('commit', '--quiet', '-am', 'One');
  git('switch', '--quiet', 'main');
  await write(repository, { 'notes.md': lines('one of main') });
  git('commit', '--quiet', '-am', 'Main');
  const { call, projectId, read, changes, close } = await opened(folder);
  const file = (path: string) => readFile(join(folder, path), 'utf8');

  /* beside each other: what each has that the other has not, and the files that are another there */
  const beside = await call(Git.method.compare, { projectId, ref: 'features/one' });
  assert.deepEqual(
    [beside.theirs.map(commit => commit.message), beside.ours.map(commit => commit.message)],
    [['One'], ['Main']],
  );
  assert.deepEqual(beside.files.map(one => `${one.path} ${ChangeState[one.state]}`).sort(), [
    'docs/guide.md MODIFIED',
    'notes.md MODIFIED',
  ]);
  assert.ok(beside.files.every(one => one.itemId));

  /* merged, with a change that is not committed set aside and back */
  await write(repository, { 'docs/plain/loose.txt': 'mine\n' });
  assert.equal(
    (await call(Git.method.merge, { projectId, ref: 'features/one' })).message,
    'Merged features/one into main',
  );
  assert.equal(git('log', '-1', '--format=%P').trim().split(' ').length, 2);
  assert.equal(await file('docs/guide.md'), '# Guide\n\nOne.\n');
  assert.equal(await file('docs/plain/loose.txt'), 'mine\n');
  assert.equal((await changes()).length, 1);
  assert.equal((await call(Git.method.merge, { projectId, ref: 'features/one' })).message, 'Already up to date');
  assert.equal((await refused(call(Git.method.merge, { projectId, ref: 'main' }))).code, 'invalid');
  assert.equal((await refused(call(Git.method.merge, { projectId, ref: 'nowhere' }))).code, 'unknown');

  /* rebased: the commit of the branch is on top of the other branch, with no merge commit */
  git('switch', '--quiet', 'features/one');
  await write(repository, { 'docs/guide.md': '# Guide\n\nOne.\n\nTwo.\n' });
  git('commit', '--quiet', '-m', 'Two', '--', 'docs/guide.md');
  assert.equal((await call(Git.method.rebase, { projectId, ref: 'main' })).message, 'Rebased features/one on main');
  assert.equal(git('rev-parse', 'HEAD~1'), git('rev-parse', 'main'));
  assert.equal(await file('docs/plain/loose.txt'), 'mine\n');
  assert.equal(
    (await call(Git.method.rebase, { projectId, ref: 'main' })).message,
    'features/one is up to date with main',
  );

  /* both changed the same line: the merge stops, says where, and the repository is in the middle of it */
  await write(repository, { 'notes.md': lines('one of one') });
  git('commit', '--quiet', '-m', 'Of one', '--', 'notes.md');
  git('switch', '--quiet', 'main');
  await write(repository, { 'notes.md': lines('one of main again') });
  git('commit', '--quiet', '-m', 'Of main', '--', 'notes.md');
  const stopped = await call(Git.method.merge, { projectId, ref: 'features/one' });
  assert.match(
    stopped.message,
    /^features\/one was merged with a conflict in 1 file\. Resolve it and conclude the merge\. Your uncommitted changes are on the shelf as "Uncommitted changes before Merge at .* \[Changes\]", and come back with "Unshelve…"\.$/,
  );
  assert.equal((await read()).roots[0].operation, Operation.MERGE);
  /* in the middle of it nothing else moves the branch */
  for (const asked of [
    call(Git.method.checkout, { projectId, ref: 'features/one' }),
    call(Git.method.rebase, { projectId, ref: 'features/one' }),
    call(Git.method.merge, { projectId, ref: 'features/one' }),
  ])
    assert.match((await refused(asked)).message, /^The repository is in the middle of a merge: /);
  git('merge', '--abort');
  close();
});

test('the commits of a log are drawn in lanes, each line clear of the commits it passes, and a part goes on where the one before ended', () => {
  const one = (hash: string, ...parents: string[]): CommitRead => ({
    hash,
    short: hash,
    parents,
    author: '',
    email: '',
    at: '',
    committer: '',
    message: hash,
  });
  const drawn = (commits: CommitRead[], lanes: string[] = []): string[] =>
    draw(commits, lanes).map(commit => `${commit.hash} ${commit.lane} [${commit.parentLanes.join(',')}]`);
  /* one after the other, in one lane, and nothing is left when the first commit is reached */
  const left: string[] = [];
  assert.deepEqual(drawn([one('c', 'b'), one('b', 'a'), one('a')], left), ['c 0 [0]', 'b 0 [0]', 'a 0 []']);
  assert.deepEqual(left, []);
  /* a merge: the line to its second parent runs to the right, and both end where the branch started */
  assert.deepEqual(drawn([one('m', 'a', 'b'), one('a', 'c'), one('b', 'c'), one('c')]), [
    'm 0 [0,1]',
    'a 0 [0]',
    'b 1 [1]',
    'c 0 []',
  ]);
  /* two branches of one commit: each in its own lane */
  assert.deepEqual(drawn([one('t', 'c'), one('u', 'c'), one('c')]), ['t 0 [0]', 'u 1 [1]', 'c 0 []']);
  /* a merge of a commit that a lane to the left goes to already: its line still runs to the right, clear of the
     commits of its own lane */
  assert.deepEqual(drawn([one('x', 'p'), one('y', 'q', 'p'), one('q', 'p'), one('p')]), [
    'x 0 [0]',
    'y 1 [1,2]',
    'q 1 [1]',
    'p 0 []',
  ]);
  /* a merge of a commit a lane to the right goes to already joins that line */
  assert.deepEqual(drawn([one('x', 'a'), one('s', 'b'), one('a', 'r', 'b'), one('b', 'r'), one('r')]), [
    'x 0 [0]',
    's 1 [1]',
    'a 0 [0,1]',
    'b 1 [1]',
    'r 0 []',
  ]);
  /* a lane that ended is taken again */
  assert.deepEqual(drawn([one('m', 'a', 'b'), one('b', 'a'), one('n', 'a', 'd'), one('a'), one('d')]), [
    'm 0 [0,1]',
    'b 1 [1]',
    'n 2 [2,3]',
    'a 0 []',
    'd 3 []',
  ]);
  /* part by part is as at once */
  const all = [one('m', 'a', 'b'), one('a', 'c'), one('t', 'b'), one('b', 'c'), one('c', 'd'), one('d')];
  const lanes: string[] = [];
  assert.deepEqual(
    [...drawn(all.slice(0, 2), lanes), ...drawn(all.slice(2, 3), lanes), ...drawn(all.slice(3), lanes)],
    drawn(all),
  );

  /* where a part starts, as a page hands it back */
  assert.deepEqual(placeOf(''), { skip: 0, lanes: [] });
  assert.deepEqual(placeOf('100'), { skip: 100, lanes: [] });
  assert.deepEqual(placeOf('3;abcd,,0123456789abcdef'), { skip: 3, lanes: ['abcd', '', '0123456789abcdef'] });
  for (const not of ['x', '-1', '1;', '1;--all', '1;abc', '3;abcd,HEAD', '1e3', ' 1'])
    assert.equal(placeOf(not), null, not);
});

test('the log is read a part at a time with its graph, and is kept to a branch, a file, an author, a text and a moment', async () => {
  const { repository, folder, git } = await shop('git-log');
  const made = async (path: string, text: string, message: string, before: string[] = [], after: string[] = []) => {
    await write(repository, { [path]: text });
    git(...before, 'commit', '--quiet', ...after, '-m', message, '--', path);
  };
  await made('notes.md', '# Notes\n\nTwo.\n', 'Second\n\nWith the word marigold in its body.');
  await made('docs/guide.md', '# Guide\n\nOld.\n', 'An old one', [], ['--date', '2020-02-02T10:00:00+00:00']);
  git('switch', '--quiet', '-c', 'side');
  await made('docs/guide.md', '# Guide\n\nOld.\n\nSide.\n', 'Of the side', [
    '-c',
    'user.name=Robin Other',
    '-c',
    'user.email=robin@elsewhere.test',
  ]);
  git('switch', '--quiet', 'main');
  await made(
    'notes.md',
    '# Notes\n\nThree.\n',
    'Of main',
    ['-c', 'user.name=Somebody Else'],
    ['--author', 'A test <test@example.test>'],
  );
  git('merge', '--quiet', '--no-ff', '--no-edit', 'side');
  git('tag', 'v1', 'HEAD~1');
  await made('notes.md', '# Notes\n\nFour.\n', 'Last');
  git('switch', '--quiet', '-c', 'ahead');
  await made('docs/guide.md', '# Guide\n\nAhead.\n', 'Ahead');
  git('switch', '--quiet', 'main');
  const terminal = (...args: string[]): string[] =>
    git('log', '--date-order', '--format=%h', ...args)
      .trim()
      .split('\n')
      .filter(Boolean);

  const { call, projectId, id, close } = await opened(folder);
  interface Asked {
    root?: string;
    branch?: string;
    file?: { itemId: string };
    author?: string;
    text?: string;
    since?: string;
    after?: string;
    limit?: number;
  }
  const log = (ask: Asked = {}) => call(Git.method.log, { projectId, ...ask });
  const hashes = async (ask: Asked): Promise<string[]> => (await log(ask)).commits.map(commit => commit.hash);
  const messages = async (ask: Asked): Promise<string[]> => (await log(ask)).commits.map(commit => commit.message);

  /* every branch and tag, the newest first, as a terminal has it */
  const whole = await log();
  assert.deepEqual(
    whole.commits.map(commit => commit.hash),
    terminal('--all'),
  );
  assert.deepEqual([whole.commits.length, whole.next], [8, '']);
  const of = (message: string) => whole.commits.find(commit => commit.message === message)!;
  /* the real authors and moments, the first line of a message, and who committed where that is somebody else */
  assert.deepEqual(
    [of('Of the side').author, of('Of the side').authorEmail, of('Of the side').committer],
    ['Robin Other', 'robin@elsewhere.test', ''],
  );
  assert.deepEqual([of('Of main').author, of('Of main').committer], ['A test', 'Somebody Else']);
  assert.equal(new Date(of('An old one').at).toISOString(), '2020-02-02T10:00:00.000Z');
  assert.equal(of('Second').fullHash, git('rev-parse', of('Second').hash).trim());

  /* the graph: a commit is before its parents, the line to a first parent goes on in the lane of the commit, the one
     to a second parent runs in another, and no line passes through a commit that is not its own */
  const merge = of("Merge branch 'side'");
  assert.deepEqual(
    [merge.parents.length, merge.parentLanes[0], of('Of main').lane, of('Of the side').lane],
    [2, merge.lane, merge.lane, merge.parentLanes[1]],
  );
  assert.notEqual(merge.parentLanes[1], merge.lane);
  for (const [row, commit] of whole.commits.entries())
    for (const [which, parent] of commit.parents.entries()) {
      const below = whole.commits.findIndex(other => other.fullHash.startsWith(parent));
      assert.ok(below > row, `${commit.message} is before its parent`);
      for (let between = row + 1; between < below; between++)
        assert.notEqual(whole.commits[between].lane, commit.parentLanes[which], `a line through ${commit.message}`);
    }

  /* a part at a time is the same log with the same graph, and the last part says that it is */
  const parts: (typeof whole.commits)[number][] = [];
  let after = '';
  let asked = 0;
  do {
    const part = await log({ limit: 3, after });
    assert.ok(part.commits.length > 0 && part.commits.length <= 3);
    parts.push(...part.commits);
    after = part.next;
    asked++;
  } while (after);
  const drawn = (commits: typeof whole.commits) =>
    commits.map(commit => [commit.hash, commit.lane, commit.parentLanes]);
  assert.deepEqual([asked, drawn(parts)], [3, drawn(whole.commits)]);
  const half = await log({ limit: 4 });
  const rest = await log({ limit: 4, after: half.next });
  assert.deepEqual([half.commits.length, !!half.next, rest.commits.length, rest.next], [4, true, 4, '']);

  /* kept to what a branch, a tag or a commit has behind it */
  assert.deepEqual(await hashes({ branch: 'main' }), terminal('main'));
  assert.deepEqual(await hashes({ branch: 'side' }), terminal('side'));
  assert.deepEqual(await hashes({ branch: 'v1' }), terminal('v1'));
  assert.deepEqual(await hashes({ branch: of('An old one').hash }), terminal(of('An old one').hash));
  assert.equal((await messages({ branch: 'main' })).includes('Ahead'), false);
  /* to the commits of a file, and of the folder of an item */
  assert.deepEqual(await hashes({ file: { itemId: id('Guide') } }), terminal('--all', '--', 'docs/guide.md'));
  assert.deepEqual(await hashes({ file: { itemId: id('Docs') } }), terminal('--all', '--', 'docs'));
  assert.deepEqual(await hashes({ file: { itemId: id('Notes') }, branch: 'side' }), terminal('side', '--', 'notes.md'));
  /* to an author by a part of the name or of the address, whatever its case */
  assert.deepEqual(await messages({ author: 'ROBIN' }), ['Of the side']);
  assert.deepEqual(await messages({ author: 'elsewhere.test' }), ['Of the side']);
  /* to a text of the message, its body included, and to a hash by its start */
  assert.deepEqual(await messages({ text: 'MARIGOLD' }), ['Second']);
  assert.deepEqual(await messages({ text: of('An old one').fullHash.slice(0, 10) }), ['An old one']);
  assert.deepEqual(await messages({ text: 'no commit says this' }), []);
  /* to a moment and after, and to all of them at once */
  const lately = await messages({ since: '2021-01-01T00:00:00Z' });
  assert.deepEqual([lately.length, lately.includes('An old one')], [7, false]);
  assert.deepEqual(await messages({ author: 'a test', text: 'of ', since: '2021-01-01T00:00:00Z' }), ['Of main']);
  /* a log that is kept to something is read a part at a time as well */
  const theirs: string[] = [];
  after = '';
  do {
    const part = await log({ author: 'a test', limit: 2, after });
    assert.ok(part.commits.length <= 2);
    assert.ok(part.commits.every(commit => commit.lane === 0));
    theirs.push(...part.commits.map(commit => commit.hash));
    after = part.next;
  } while (after);
  assert.deepEqual(theirs, terminal('--all', '--author=A test'));

  /* what is no end of a part, and no repository of the project, is refused */
  for (const not of ['x', '3;--all', '-1']) assert.equal((await refused(log({ after: not }))).code, 'invalid', not);
  assert.equal((await refused(log({ branch: '--all' }))).code, 'invalid');
  assert.equal((await refused(log({ root: 'another' }))).code, 'unknown');
  close();
});

test('the log of a repository has a merge that changed nothing more, which the log of a file leaves out, and a commit before its parents whenever they were committed', async () => {
  const { repository, folder, git } = await shop('git-log-merge');
  git('switch', '--quiet', '-c', 'side');
  await write(repository, { 'docs/guide.md': '# Guide\n\nSide.\n' });
  git('commit', '--quiet', '-am', 'Of the side');
  git('switch', '--quiet', 'main');
  /* the merge has the files of the branch it merged, as a pull request that was up to date leaves it */
  git('merge', '--quiet', '--no-ff', '--no-edit', 'side');
  /* a commit that says it was committed years from now, as a clock that is wrong leaves one, with a commit on top of
     it that says it is older, and another branch that has it */
  const committedAt = async (moment: string, branch: string, message: string): Promise<void> => {
    if (branch) git('switch', '--quiet', '-c', branch);
    await write(repository, { 'notes.md': `# Notes\n\n${message}.\n` });
    process.env.GIT_COMMITTER_DATE = moment;
    try {
      git('commit', '--quiet', '-am', message);
    } finally {
      delete process.env.GIT_COMMITTER_DATE;
    }
  };
  await committedAt('2030-01-01T00:00:00Z', '', 'Late');
  await committedAt('2021-01-01T00:00:00Z', 'early', 'Early');
  git('switch', '--quiet', 'main');
  await write(repository, { 'docs/guide.md': '# Guide\n\nSide.\n\nNow.\n' });
  git('commit', '--quiet', '-am', 'Now');
  const { call, projectId, id, close } = await opened(folder);
  const log = await call(Git.method.log, { projectId });
  assert.deepEqual(
    log.commits.map(commit => commit.message),
    ['Now', 'Early', 'Late', "Merge branch 'side'", 'Of the side', 'As it was written'],
  );
  /* a part goes on in the lanes the part before it left: the commit of the branch that was merged is beside main */
  const head = await call(Git.method.log, { projectId, limit: 4 });
  const rest = await call(Git.method.log, { projectId, limit: 4, after: head.next });
  assert.deepEqual(
    rest.commits.map(commit => [commit.message, commit.lane]),
    [
      ['Of the side', 1],
      ['As it was written', 0],
    ],
  );
  assert.deepEqual(
    [...head.commits, ...rest.commits].map(commit => [commit.lane, ...commit.parentLanes]),
    log.commits.map(commit => [commit.lane, ...commit.parentLanes]),
  );
  const merge = await call(Git.method.readCommit, { projectId, hash: log.commits[3].hash });
  assert.deepEqual([merge.commit!.parents.length, merge.files.map(file => file.path)], [2, ['docs/guide.md']]);
  assert.deepEqual(
    (await call(Git.method.log, { projectId, file: { itemId: id('Notes') } })).commits.map(commit => commit.message),
    ['Early', 'Late', 'As it was written'],
  );
  close();
});

test('a commit is read with its whole message, the files it changed and the branches that have it', async () => {
  const { repository, folder, git } = await shop('git-commit-read');
  await write(repository, { 'docs/guide.md': '# Guide\n\nMore.\n', 'docs/new.md': '# New\n' });
  git('mv', 'docs/plain/loose.txt', 'docs/plain/free.txt');
  git('add', '.');
  git('commit', '--quiet', '-m', 'Three things\n\nA body.\n\nOf two paragraphs.');
  const three = git('rev-parse', 'HEAD').trim();
  git('switch', '--quiet', '-c', 'side');
  await write(repository, { 'docs/guide.md': '# Guide\n\nMore.\n\nSide.\n' });
  git('commit', '--quiet', '-am', 'Of the side');
  const ofSide = git('rev-parse', 'HEAD').trim();
  git('switch', '--quiet', 'main');
  await write(repository, { 'notes.md': '# Notes\n\nMain.\n' });
  git('commit', '--quiet', '-am', 'Of main');
  git('merge', '--quiet', '--no-ff', '--no-edit', 'side');
  const merge = git('rev-parse', 'HEAD').trim();
  git('switch', '--quiet', 'side');
  await write(repository, { 'docs/guide.md': '# Guide\n\nMore.\n\nSide.\n\nOnly.\n' });
  git('commit', '--quiet', '-am', 'Only of the side');
  const only = git('rev-parse', 'HEAD').trim();
  git('switch', '--quiet', 'main');
  const { call, projectId, id, close } = await opened(folder);
  const read = (hash: string) => call(Git.method.readCommit, { projectId, hash });
  const files = (found: Awaited<ReturnType<typeof read>>): string[] =>
    found.files
      .map(file => `${file.path} ${ChangeState[file.state]}${file.previousPath ? ' was ' + file.previousPath : ''}`)
      .sort();

  const found = await read(three);
  assert.deepEqual(
    [found.commit!.message, found.fullMessage, found.commit!.fullHash, found.commit!.author],
    ['Three things', 'Three things\n\nA body.\n\nOf two paragraphs.', three, 'A test'],
  );
  assert.deepEqual(files(found), [
    'docs/guide.md MODIFIED',
    'docs/new.md ADDED',
    'docs/plain/free.txt RENAMED was docs/plain/loose.txt',
  ]);
  assert.equal(found.files.find(file => file.path === 'docs/guide.md')!.itemId, id('Guide'));
  assert.deepEqual([...found.branches].sort(), ['main', 'side']);
  /* by the hash as git abbreviates it, and a commit only one branch has */
  assert.deepEqual(
    [[...(await read(ofSide.slice(0, 7))).branches].sort(), (await read(only)).branches],
    [['main', 'side'], ['side']],
  );
  /* a merge has what it brought in, and the first commit every file it has */
  assert.deepEqual(files(await read(merge)), ['docs/guide.md MODIFIED']);
  const first = await read(git('rev-list', '--max-parents=0', 'HEAD').trim());
  assert.deepEqual([first.files.length, first.files.every(file => file.state === ChangeState.ADDED)], [7, true]);
  /* what is no commit: git's own words for a hash it does not have, and no git for what is no hash */
  const none = await refused(read('0123456789abcdef0123456789abcdef01234567'));
  assert.deepEqual([none.code, /^fatal: bad object/.test(none.message)], ['git', true]);
  assert.equal((await refused(read('--all'))).code, 'invalid');
  close();

  /* in a folder of a repository: the commits and the files of that folder, each by its path from there */
  const inFolder = await shop('git-log-root', 'projects/shop');
  await write(inFolder.repository, { 'outside.txt': 'more\n' });
  inFolder.git('commit', '--quiet', '-am', 'Outside');
  await write(inFolder.folder, { 'notes.md': '# Notes\n\nIn.\n' });
  await write(inFolder.repository, { 'outside.txt': 'and more\n' });
  inFolder.git('commit', '--quiet', '-am', 'Inside and out');
  const within = await opened(inFolder.folder);
  const log = await within.call(Git.method.log, { projectId: within.projectId });
  assert.deepEqual(
    log.commits.map(commit => commit.message),
    ['Inside and out', 'As it was written'],
  );
  const both = await within.call(Git.method.readCommit, { projectId: within.projectId, hash: log.commits[0].hash });
  assert.deepEqual(
    both.files.map(file => file.path),
    ['notes.md'],
  );
  const whole = await within.call(Git.method.readCommit, { projectId: within.projectId, hash: log.commits[1].hash });
  assert.deepEqual([whole.files.length, whole.files.some(file => file.path.includes('outside'))], [7, false]);
  within.close();
});

test('a commit is cherry-picked and reverted with the changes set aside, stops at a conflict, and the branch is reset soft, mixed and hard', async () => {
  const { repository, folder, git } = await shop('git-from-commit');
  await write(repository, { 'notes.md': lines() });
  git('commit', '--quiet', '-am', 'Lines');
  git('switch', '--quiet', '-c', 'side');
  await write(repository, { 'docs/guide.md': '# Guide\n\nSide.\n' });
  git('commit', '--quiet', '-am', 'Guide of the side');
  const guide = git('rev-parse', 'HEAD').trim();
  await write(repository, { 'notes.md': lines('one of the side') });
  git('commit', '--quiet', '-am', 'Notes of the side');
  const notes = git('rev-parse', 'HEAD').trim();
  git('switch', '--quiet', 'main');
  await write(repository, { 'notes.md': lines('one of main') });
  git('commit', '--quiet', '-am', 'Notes of main');
  git('merge', '--quiet', '--no-ff', '--no-edit', '-s', 'ours', 'side');
  const merged = git('rev-parse', 'HEAD').trim();
  git('reset', '--quiet', '--hard', 'HEAD~1');
  const { call, projectId, read, changes, close } = await opened(folder);
  const file = (path: string) => readFile(join(folder, path), 'utf8');
  const head = (): string => git('rev-parse', 'HEAD').trim();
  const short = (hash: string): string => git('rev-parse', '--short', hash).trim();
  const subject = (): string => git('log', '-1', '--format=%s').trim();
  const status = (): string[] => git('status', '--porcelain').split('\n').filter(Boolean);

  /* cherry-picked: a commit of its own on top, with a change that is not committed set aside and back */
  await write(repository, { 'docs/plain/loose.txt': 'mine\n' });
  const before = head();
  assert.equal(
    (await call(Git.method.cherryPick, { projectId, hash: guide })).message,
    `Cherry-pick successful: ${short(guide)} Guide of the side`,
  );
  assert.deepEqual(
    [subject(), git('rev-parse', 'HEAD~1').trim(), await file('docs/guide.md'), await file('docs/plain/loose.txt')],
    ['Guide of the side', before, '# Guide\n\nSide.\n', 'mine\n'],
  );
  assert.deepEqual(await changes(), ['Docs: plain/loose.txt MODIFIED in Changes']);
  /* what came back from the shelf is what git was told to commit */
  assert.deepEqual(status(), ['M  docs/plain/loose.txt']);

  /* reverted: a commit that takes it back */
  const picked = head();
  assert.equal(
    (await call(Git.method.revert, { projectId, hash: picked })).message,
    `Revert successful: ${short(picked)} Guide of the side`,
  );
  assert.deepEqual(
    [subject(), await file('docs/guide.md'), await file('docs/plain/loose.txt')],
    ['Revert "Guide of the side"', '# Guide\n', 'mine\n'],
  );

  /* git refuses a merge commit, in its own words, and everything is as it was */
  const top = head();
  const no = await refused(call(Git.method.cherryPick, { projectId, hash: merged }));
  assert.deepEqual([no.code, /is a merge but no -m option was given/.test(no.message)], ['git', true]);
  assert.deepEqual([head(), await file('docs/plain/loose.txt'), (await changes()).length], [top, 'mine\n', 1]);
  assert.equal((await read()).roots[0].operation, Operation.UNSPECIFIED);
  assert.equal((await refused(call(Git.method.revert, { projectId, hash: 'HEAD' }))).code, 'invalid');

  /* both changed the same line: the cherry-pick stops, says where, and the repository is in the middle of it */
  const stopped = await call(Git.method.cherryPick, { projectId, hash: notes });
  assert.match(
    stopped.message,
    new RegExp(
      `^Cherry-picking ${short(notes)} stopped at a conflict in 1 file\\. Resolve it and continue the cherry-pick\\. Your uncommitted changes are on the shelf as "Uncommitted changes before Cherry-Pick at .* \\[Changes\\]", and come back with "Unshelve…"\\.$`,
    ),
  );
  assert.equal((await read()).roots[0].operation, Operation.CHERRY_PICK);
  for (const asked of [
    call(Git.method.cherryPick, { projectId, hash: guide }),
    call(Git.method.revert, { projectId, hash: picked }),
    call(Git.method.reset, { projectId, hash: before, mode: ResetMode.HARD }),
  ])
    assert.match((await refused(asked)).message, /^The repository is in the middle of a cherry-pick: /);
  git('cherry-pick', '--abort');
  await write(repository, { 'docs/plain/loose.txt': 'mine\n' });

  /* a commit whose change is here already: git's own words, and the cherry-pick is to be concluded or aborted */
  const again = await call(Git.method.cherryPick, { projectId, hash: top });
  assert.match(again.message, new RegExp(`^Cherry-picking ${short(top)} stopped: .*on the shelf as "`, 's'));
  assert.equal((await read()).roots[0].operation, Operation.CHERRY_PICK);
  git('cherry-pick', '--abort');
  await write(repository, { 'docs/plain/loose.txt': 'mine\n', 'docs/untracked.txt': 'new\n' });

  /* reset. Soft: the branch is at the commit, and what the commits after it changed is to be committed */
  const done = await call(Git.method.reset, { projectId, hash: picked, mode: ResetMode.SOFT });
  assert.equal(done.message, `Reset main to ${short(picked)}`);
  assert.deepEqual(
    [head(), status()],
    [picked, ['M  docs/guide.md', ' M docs/plain/loose.txt', '?? docs/untracked.txt']],
  );
  /* mixed: the files are as they were, and nothing is to be committed */
  git('reset', '--quiet', '--soft', top);
  await call(Git.method.reset, { projectId, hash: picked.slice(0, 8), mode: ResetMode.MIXED });
  assert.deepEqual(
    [head(), status()],
    [picked, [' M docs/guide.md', ' M docs/plain/loose.txt', '?? docs/untracked.txt']],
  );
  assert.equal((await changes()).length, 3);
  /* hard: every change that is not committed is gone, and a file git does not track stays */
  await call(Git.method.reset, { projectId, hash: before, mode: ResetMode.HARD });
  assert.deepEqual(
    [head(), status(), await file('docs/plain/loose.txt'), await file('docs/guide.md')],
    [before, ['?? docs/untracked.txt'], 'loose\n', '# Guide\n'],
  );
  assert.deepEqual(await changes(), ['Docs: untracked.txt UNVERSIONED']);

  /* what is no way to reset, no commit, and no branch to reset */
  assert.equal((await refused(call(Git.method.reset, { projectId, hash: before }))).code, 'invalid');
  assert.equal(
    (await refused(call(Git.method.reset, { projectId, hash: 'f'.repeat(40), mode: ResetMode.SOFT }))).code,
    'git',
  );
  git('switch', '--quiet', '--detach', 'HEAD');
  assert.equal(
    (await refused(call(Git.method.reset, { projectId, hash: before, mode: ResetMode.SOFT }))).message,
    'No branch is checked out: there is nothing to reset.',
  );
  close();

  /* in a folder of a repository, a hard reset gives up nothing outside the project */
  const inFolder = await shop('git-reset-root', 'projects/shop');
  await write(inFolder.folder, { 'notes.md': '# Notes\n\nIn.\n' });
  inFolder.git('commit', '--quiet', '-am', 'Inside');
  await write(inFolder.repository, { 'outside.txt': 'not committed\n' });
  await write(inFolder.folder, { 'docs/guide.md': '# Guide\n\nNot committed.\n' });
  const within = await opened(inFolder.folder);
  const to = inFolder.git('rev-parse', 'HEAD~1').trim();
  const lost = await refused(
    within.call(Git.method.reset, { projectId: within.projectId, hash: to, mode: ResetMode.HARD }),
  );
  assert.deepEqual(
    [lost.code, lost.message],
    [
      'invalid',
      'A hard reset would lose a file outside this project that is changed and not committed: outside.txt. Commit or remove it first.',
    ],
  );
  assert.equal(inFolder.git('rev-parse', 'HEAD~1').trim(), to);
  assert.equal(await readFile(join(inFolder.folder, 'docs/guide.md'), 'utf8'), '# Guide\n\nNot committed.\n');
  within.close();
});

test('what the views that are not built yet ask of the program is refused as not offered yet', async () => {
  const { folder } = await shop('git-not-yet');
  const { call, projectId, close } = await opened(folder);
  for (const asked of [
    call(Git.method.annotate, { projectId, file: { path: 'notes.md' } }),
    call(Git.method.setIgnored, { projectId, ownerId: 'x', path: 'y', ignored: true }),
  ]) {
    const no = await refused(asked);
    assert.deepEqual([no.code, no.message], ['not-yet', 'This is not offered here yet.']);
  }
  close();
});
