/* Git in a real workspace (FR-028, FR-029, FR-035, FR-036, FR-042; research R11, R13, R14): the state of the project's
   root as git says it, what a terminal's git did shown by itself, changelists per account and project, and Commit and
   Rollback of the files that are named and of no other. Each test makes a repository, and git in a terminal says
   what happened to it. */
import assert from 'node:assert/strict';
import { chmod, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { fromBinary } from '@bufbuild/protobuf';
import {
  ChangeState,
  Git,
  GitSnapshotSchema,
  Operation,
  RefKind,
  type GitSnapshot,
} from '../../src/storage/gen/adp/storage/v1/git_pb';
import { Projects } from '../../src/storage/gen/adp/storage/v1/projects_pb';
import { listsOf } from '../../workspace/git/changelists';
import { parseRefs, parseStatus } from '../../workspace/git/status';
import { adp, commit, tempFolder, write } from './on-disk';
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
  assert.equal(
    (
      await refused(
        call(Git.method.commit, {
          projectId,
          message: 'x',
          push: true,
          files: [{ itemId: id('Docs'), path: 'plain/loose.txt' }],
        }),
      )
    ).code,
    'not-yet',
  );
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

test('what the views that are not built yet ask of the program is refused as not offered yet', async () => {
  const { folder } = await shop('git-not-yet');
  const { call, projectId, close } = await opened(folder);
  for (const asked of [
    call(Git.method.fetch, { projectId }),
    call(Git.method.update, { projectId }),
    call(Git.method.push, { projectId }),
    call(Git.method.checkout, { projectId, ref: 'main' }),
    call(Git.method.setIgnored, { projectId, ownerId: 'x', path: 'y', ignored: true }),
  ]) {
    const no = await refused(asked);
    assert.deepEqual([no.code, no.message], ['not-yet', 'This is not offered here yet.']);
  }
  assert.deepEqual((await call(Git.method.log, { projectId })).commits, []);
  close();
});
