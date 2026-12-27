/* How often git is started to read the state of a root (spec 096 SC-004, spec 101 SC-005; record of spec 101, section
   6): a start of git costs about 70 ms on Windows, so the state is read with as few as tell what a terminal would. A
   repository that did not change is asked one thing, its status; its branches and tags are asked for again only when
   the files git keeps them in changed, the message of the commit that is checked out only when another commit is,
   and where the repository is only once. What is read is the same as when everything is asked every time. */
// tag: real git
import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { ChangeState, RefKind } from '../../src/core/storage/gen/adp/storage/v1/git_pb';
import { parseIgnored } from '../../src/core/git/program/answers';
import { readCommit } from '../../src/core/git/program/log/log-of-roots';
import { gitStarts, runGit } from '../../src/core/git/program/run';
import { readRoot, WatchedRoot } from '../../src/core/git/program/status/watched-root';
import type { RootRead } from '../../src/core/git/program/status';
import { write } from './on-disk';
import { SILENT } from './program';
import { shop } from './real-shop';

/* the rows git was started for while something was done, by their names in order */
async function startsOf<T>(done: () => Promise<T>): Promise<[rows: string, result: T]> {
  const before = { ...gitStarts() };
  const result = await done();
  const rows = Object.entries(gitStarts())
    /* which git this is, is asked once a minute whatever is read */
    .filter(([row]) => row !== 'version')
    .flatMap(([row, times]) => Array<string>(times - (before[row] ?? 0)).fill(row))
    .sort()
    .join(' ');
  return [rows, result];
}
/* what a read says, without when the remotes were asked: a few words that follow the clock */
const said = (read: RootRead): RootRead => ({ ...read, fetched: '' });

test('a repository that did not change is asked for its status and nothing else, and says the same', async () => {
  const { repository, git } = await shop('git-starts', 'projects/shop');
  const root = new WatchedRoot(repository, 'projects/shop', () => undefined, undefined, SILENT);
  const whole = (): Promise<RootRead> => readRoot(repository, 'projects/shop');
  /* the read after a change, with the rows git was started for, which says what asking everything says */
  const again = async (rows: string): Promise<RootRead> => {
    const [started, read] = await startsOf(() => root.refresh(false));
    assert.equal(started, rows);
    assert.deepEqual(said(read), said(await whole()));
    return read;
  };

  const [first, read] = await startsOf(() => root.refresh(false));
  assert.equal(first, 'log refs remotesWithAddresses status where');
  assert.deepEqual(said(read), said(await whole()));
  await again('status');
  await again('status');

  /* a file that changed is a change of the status alone */
  await write(repository, { 'projects/shop/new.txt': 'new\n', 'projects/shop/README.md': 'changed\n' });
  assert.ok((await again('status')).changed.some(change => change.path === 'new.txt'));

  /* a commit in a terminal: another commit is checked out, and its branch points at it */
  git('add', '.');
  git('commit', '--quiet', '-m', 'A second commit');
  const committed = await again('log refs status');
  assert.equal(committed.lastMessage, 'A second commit');
  assert.equal(committed.refs.find(ref => ref.name === 'main')?.full, committed.head);
  await again('status');

  /* a branch, a tag and a branch in a folder of its own: the same commit, more names */
  git('branch', 'features/one');
  assert.ok((await again('refs status')).refs.some(ref => ref.name === 'features/one'));
  git('tag', '-a', 'v1', '-m', 'One');
  assert.ok((await again('refs status')).refs.some(ref => ref.kind === RefKind.TAG && ref.name === 'v1'));
  await again('status');

  /* a branch that follows another: git's configuration says which */
  git('branch', '--quiet', '--set-upstream-to=features/one');
  assert.equal(
    (await again('refs remotesWithAddresses status')).refs.find(ref => ref.name === 'main')?.upstream,
    'features/one',
  );
  await again('status');

  /* a remote added in a terminal: git's configuration changed, and only then are the remotes asked again */
  git('remote', 'add', 'origin', 'https://example.org/shop.git');
  assert.deepEqual((await again('refs remotesWithAddresses status')).remotes, [
    { name: 'origin', address: 'https://example.org/shop.git', pushAddress: '' },
  ]);
  await again('status');

  /* the branches packed into one file, and one of them deleted from it */
  git('pack-refs', '--all');
  const packed = await again('refs status');
  assert.ok(packed.refs.some(ref => ref.name === 'features/one'));
  /* the upstream of main named it in git's configuration, which is written again */
  git('branch', '--quiet', '-D', 'features/one');
  assert.ok(!(await again('refs remotesWithAddresses status')).refs.some(ref => ref.name === 'features/one'));

  /* a branch moved to another commit with its name and its length the same */
  git('commit', '--quiet', '--allow-empty', '-m', 'A third commit');
  git('branch', 'side');
  await again('log refs status');
  git('branch', '--quiet', '--force', 'side', 'HEAD~1');
  const moved = await again('refs status');
  assert.notEqual(moved.refs.find(ref => ref.name === 'side')?.full, moved.head);

  /* another branch checked out: the same commit, and nothing of the branches changed but which is checked out */
  git('checkout', '--quiet', '-b', 'other');
  assert.equal((await again('refs status')).branch, 'other');

  /* an amended commit is another commit */
  git('commit', '--quiet', '--amend', '--allow-empty', '-m', 'A third commit, said better');
  assert.equal((await again('log refs status')).lastMessage, 'A third commit, said better');

  /* a folder that is no repository any more is asked where it is again, and says that it is none */
  await rm(join(repository, '.git'), { recursive: true });
  const [gone, none] = await startsOf(() => root.refresh(false));
  assert.equal(none.unavailable, 'This folder is in no git repository.');
  assert.match(gone, /where/);
  root.stop();
});

test('what git ignores is read with the status, and is what git says it ignores when asked for that alone', async () => {
  const { repository, git } = await shop('git-starts-ignored', 'projects/shop');
  const inShop = (files: Record<string, string>): Record<string, string> =>
    Object.fromEntries(Object.entries(files).map(([path, text]) => ['projects/shop/' + path, text]));
  await write(
    repository,
    inShop({
      '.gitignore': 'build/\n*.log\nnode_modules\n/all/**/*.tmp\n',
      'build/out.txt': '1\n',
      'mixed/x.log': '1\n',
      'mixed/y.txt': '1\n',
      'all/one.tmp': '1\n',
      'all/sub/two.tmp': '1\n',
      'node_modules/p/i.js': '1\n',
      'tracked/t.log': '1\n',
      'old name.md': '1\n',
      'a space.log': '1\n',
      'deep/.gitignore': '*.bak\n',
      'deep/x/k.bak': '1\n',
      'deep/x/k.txt': '1\n',
    }),
  );
  await write(repository, { 'top.log': '1\n', '.gitignore': '/top.log\n' });
  git('add', '--force', '--', 'projects/shop/tracked/t.log', 'projects/shop/old name.md', 'projects/shop/.gitignore');
  git('commit', '--quiet', '-m', 'With what is ignored');
  git('mv', 'projects/shop/old name.md', 'projects/shop/new name.md');
  await write(repository, inShop({ 'tracked/t.log': '2\n', 'un/only/z.log': '1\n', 'last.log': '1\n' }));

  const alone = parseIgnored(git('status', '--porcelain=v2', '-z', '--ignored=matching', '--', 'projects/shop'))
    .map(path => path.slice('projects/shop/'.length))
    .sort();
  assert.ok(alone.includes('build/') && alone.includes('all/sub/two.tmp') && alone.includes('a space.log'));
  const [rows, read] = await startsOf(() => readRoot(repository, 'projects/shop'));
  assert.equal(rows, 'log refs remotesWithAddresses status where');
  assert.deepEqual([...read.ignored].sort(), alone);
  assert.deepEqual(
    read.changed
      .map(change => `${change.path} ${ChangeState[change.state]}${change.previous ? ' was ' + change.previous : ''}`)
      .sort(),
    [
      'deep/.gitignore UNVERSIONED',
      'deep/x/k.txt UNVERSIONED',
      'mixed/y.txt UNVERSIONED',
      'new name.md RENAMED was old name.md',
      'tracked/t.log MODIFIED',
    ].sort(),
  );
});

test('what only reads, and what the watcher of git’s own folder says, start git only where git’s own files changed', async () => {
  const { repository, git } = await shop('git-starts-seen', 'projects/shop');
  const hints: Array<() => void> = [];
  let told = 0;
  const root = new WatchedRoot(
    repository,
    'projects/shop',
    () => told++,
    undefined,
    (_folder, hint) => {
      hints.push(() => {
        hint(null);
      });
      return () => undefined;
    },
  );
  /* the watcher says something of git's own folder changed, and a moment later it is looked at */
  const hinted = (): Promise<[string, unknown]> =>
    startsOf(async () => {
      for (const hint of hints) {
        hint();
      }
      await new Promise(done => setTimeout(done, 300));
      await root.state();
    });
  await root.refresh(false);
  assert.ok(hints.length > 0);

  /* nothing of git's own changed: neither asks git anything, and both say what was read */
  const [none, same] = await startsOf(() => root.seen());
  assert.equal(none, '');
  assert.deepEqual(said(same), said(await readRoot(repository, 'projects/shop')));
  assert.equal((await hinted())[0], '');

  /* a file git was told of in a terminal: its index is another */
  await write(repository, { 'projects/shop/new.txt': 'new\n' });
  git('add', '.');
  const [staged, added] = await startsOf(() => root.seen());
  assert.equal(staged, 'status');
  assert.ok(added.changed.some(change => change.path === 'new.txt' && change.state === ChangeState.ADDED));
  assert.equal((await startsOf(() => root.seen()))[0], '');
  /* what is another since it was read last is told, as git did it in a terminal */
  assert.equal(told, 1);

  /* a commit in a terminal, which the watcher says: read once, told, and not read again for what only reads */
  git('commit', '--quiet', '-m', 'A second commit');
  assert.equal((await hinted())[0], 'log refs status');
  assert.equal(told, 2);
  assert.equal((await startsOf(() => root.seen()))[0], '');
  assert.equal((await root.seen()).lastMessage, 'A second commit');
  assert.equal((await hinted())[0], '');

  /* what git is in the middle of, and another branch checked out at the same commit */
  git('checkout', '--quiet', '--detach');
  assert.equal((await startsOf(() => root.seen()))[0], 'status');
  assert.equal((await root.seen()).branch, '');

  /* a file that changed is no change of git's own: whoever watches the project's files asks for a read */
  await write(repository, { 'projects/shop/README.md': 'changed\n' });
  assert.equal((await startsOf(() => root.seen()))[0], '');
  assert.equal((await startsOf(() => root.refresh(false)))[0], 'status');
  assert.ok((await root.seen()).changed.some(change => change.path === 'README.md'));
  root.stop();
});

test('a commit that is asked for again by its whole hash is read once, and its branches every time', async () => {
  const { repository, git } = await shop('git-starts-commit', 'projects/shop');
  await write(repository, { 'projects/shop/new.txt': 'new\n' });
  git('add', '.');
  git('commit', '--quiet', '-m', 'A second commit');
  const hash = git('rev-parse', 'HEAD').trim();
  const [first, read] = await startsOf(() => readCommit(repository, hash, 'projects/shop'));
  assert.equal(first, 'containing diff show');
  assert.deepEqual(read?.files, [{ path: 'new.txt', state: ChangeState.ADDED }]);
  assert.deepEqual(read.branches, ['main']);
  git('branch', 'side');
  const [again, same] = await startsOf(() => readCommit(repository, hash, 'projects/shop'));
  assert.equal(again, 'containing');
  assert.deepEqual([same?.commit, same?.files], [read.commit, read.files]);
  assert.deepEqual(same?.branches, ['main', 'side']);
  /* by a part of its hash it is whatever commit git says that is */
  assert.equal(
    (await startsOf(() => readCommit(repository, hash.slice(0, 8), 'projects/shop')))[0],
    'containing diff show',
  );
  /* and it is the commit of the folder it was asked of */
  assert.deepEqual((await readCommit(repository, hash, ''))?.files, [
    { path: 'projects/shop/new.txt', state: ChangeState.ADDED },
  ]);
});

test('a command of the program reads the state once after what it did, also where the files it touched ask too', async () => {
  const { repository } = await shop('git-starts-settled', 'projects/shop');
  const root = new WatchedRoot(repository, 'projects/shop', () => undefined, undefined, SILENT);
  await root.refresh(false);
  await write(repository, { 'projects/shop/new.txt': 'new\n' });

  /* the program has git do something, the files that touched are said to have changed, and the command asks for
     the state after what it did: one read that began after it says so */
  const [rows, state] = await startsOf(async () => {
    await runGit(repository, 'add', ['projects/shop/new.txt']);
    void root.refresh();
    return root.settled();
  });
  assert.equal(rows, 'add status');
  assert.ok(state.changed.some(change => change.path === 'new.txt' && change.state === ChangeState.ADDED));

  /* a read that began before git did it does not say what it did: the state is read again */
  await write(repository, { 'projects/shop/later.txt': 'later\n' });
  const [again, later] = await startsOf(async () => {
    const before = root.refresh(false);
    await runGit(repository, 'add', ['projects/shop/later.txt']);
    const after = await root.settled();
    await before;
    return after;
  });
  assert.equal(again, 'add status status');
  assert.ok(later.changed.some(change => change.path === 'later.txt' && change.state === ChangeState.ADDED));

  /* and with nothing being read it is read */
  assert.equal((await startsOf(() => root.settled()))[0], 'status');
  root.stop();
});

test('a read that is asked for while one is going on follows it, and does not hold back what the first one read', async () => {
  const { repository } = await shop('git-starts-following', 'projects/shop');
  let told = 0;
  const root = new WatchedRoot(repository, 'projects/shop', () => told++, undefined, SILENT);
  await root.refresh(false);
  await write(repository, { 'projects/shop/new.txt': 'new\n' });
  const before = { ...gitStarts() };
  const first = root.refresh(false);
  /* two that ask meanwhile, one of whom wants a difference told, are answered by one read */
  const second = root.refresh();
  const third = root.refresh(false);
  assert.notEqual(first, second);
  assert.equal(second, third);
  assert.ok((await first).changed.some(change => change.path === 'new.txt'));
  /* the first is there as soon as git answered it, and what it found is told at once, as one who asked wants */
  assert.equal(told, 1);
  await write(repository, { 'projects/shop/later.txt': 'later\n' });
  assert.ok((await second).changed.some(change => change.path === 'later.txt'));
  assert.equal((gitStarts().status ?? 0) - (before.status ?? 0), 2);
  /* the difference the read that followed found is told as well */
  assert.equal(told, 2);
  root.stop();
});
