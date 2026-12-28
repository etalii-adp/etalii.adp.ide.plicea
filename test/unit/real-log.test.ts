/* The log, a commit and a file of a repository in a real workspace (FR-034, FR-035; research R11): the log a part at
   a time with its graph, a commit by itself, cherry-pick, revert and reset, and a file's difference, history and
   the commit of each of its lines. Each test makes a repository, and git in a terminal says what happened to it. */
// tag: real git
import { nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { ChangeState, Git, Operation, ResetMode } from '../../src/core/storage/gen/adp/storage/v1/git_pb';
import { draw, partOfRoots, placeOf, placesOf, type Reader } from '../../src/core/git/program/log';
import type { CommitRead } from '../../src/core/git/program/update';
import { write } from './on-disk';
import { Storage } from '../../src/core/storage';
import { refused } from './support';

import { lines, opened, shop, until } from './real-shop';

test('the commits of a log are drawn in lanes, each line clear of the commits it passes, and a part goes on where the one before ended', () => {
  const one = (hash: string, ...parents: string[]): CommitRead => ({
    hash,
    short: hash,
    parents,
    author: '',
    email: '',
    at: '',
    committer: '',
    committed: '',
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
  for (const not of ['x', '-1', '1;', '1;--all', '1;abc', '3;abcd,HEAD', '1e3', ' 1']) {
    assert.equal(placeOf(not), null, not);
  }
});

test('the log of several repositories is one list, the newest commit first whichever root it is of, a part at a time with the lines of each root among its own commits', async () => {
  /* a commit by its hash and the minute it was committed in */
  const one = (hash: string, minute: number, parents: string[] = [], author = 'Ann'): CommitRead => {
    const moment = new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString();
    return {
      hash,
      short: hash,
      parents,
      author,
      email: `${author.toLowerCase()}@example.test`,
      at: moment,
      committer: '',
      committed: moment,
      message: `Of ${hash}`,
    };
  };
  /* a root that is read from what it has, and says what it was asked */
  const asked: string[] = [];
  const root =
    (name: string, commits: readonly CommitRead[]): Reader =>
    (count, skip) => {
      asked.push(`${name} ${count} after ${skip}`);
      return Promise.resolve(commits.slice(skip, skip + count));
    };
  const ask = { author: '', text: '', since: '', after: '', limit: 0 };
  const part = async (readers: Reader[], with_: Partial<typeof ask> = {}): Promise<[string[], string]> => {
    const read = await partOfRoots(readers, { ...ask, ...with_ });
    assert.ok(read);
    return [
      read.commits.map(commit => `${commit.root}.${commit.hash} ${commit.lane} [${commit.parentLanes.join(',')}]`),
      read.next,
    ];
  };

  const first = [one('a900', 9, ['a700']), one('a700', 7, ['a300']), one('a300', 3)];
  const second = [one('b800', 8, ['b500']), one('b500', 5, ['b400']), one('b400', 4)];
  const both = (): Reader[] => [root('first', first), root('second', second)];
  /* by when each was committed, each root in a lane of its own, and nothing after the last */
  const whole = ['0.a900 0 [0]', '1.b800 1 [1]', '0.a700 0 [0]', '1.b500 1 [1]', '1.b400 1 []', '0.a300 0 []'];
  assert.deepEqual(await part(both()), [whole, '']);
  /* each root was asked once, for as many as a part takes and one more */
  assert.deepEqual(asked, ['first 101 after 0', 'second 101 after 0']);

  /* a part at a time: where each root is read on, and the lines as the part before left them */
  const [newest, then] = await part(both(), { limit: 2 });
  assert.deepEqual([newest, then], [whole.slice(0, 2), 'r1,1;0.a700,1.b500']);
  const [next, last] = await part(both(), { limit: 2, after: then });
  assert.deepEqual([next, last], [whole.slice(2, 4), 'r2,2;0.a300,1.b400']);
  assert.deepEqual(await part(both(), { limit: 2, after: last }), [whole.slice(4), '']);
  /* a root of which nothing was taken is read from where it was */
  assert.deepEqual(await part([root('first', first), root('second', [one('b100', 1)])], { limit: 2 }), [
    ['0.a900 0 [0]', '0.a700 0 [0]'],
    'r2,0;0.a300',
  ]);
  /* a part that takes all there is has no next one */
  assert.deepEqual((await part(both(), { limit: 6 }))[1], '');
  assert.deepEqual((await part([root('first', first)], { limit: 3 }))[1], '');
  assert.deepEqual((await part([root('first', first)], { limit: 2 }))[1], 'r2;0.a300');
  /* The order is that of when a commit was committed, which is the order git has the log of one repository in, and
     not that of when it was written: a commit that was rebased is as new as its rebase. */
  const rebased = [{ ...one('c900', 9), at: one('c100', 1).at }, one('c200', 2)];
  assert.deepEqual(
    (await part([root('second', second), root('rebased', rebased)]))[0].map(commit => commit.split(' ')[0]),
    ['1.c900', '0.b800', '0.b500', '0.b400', '1.c200'],
  );
  assert.deepEqual((await part(both(), { limit: 5 }))[1], 'r2,3;0.a300');

  /* two roots may have a commit by one hash, as two clones of one repository do: each is its root's own, and no line
     of one root goes to a commit of the other */
  const twin = [one('c0de', 6, ['beef']), one('beef', 2)];
  assert.deepEqual(await part([root('one', twin), root('other', twin)]), [
    ['0.c0de 0 [0]', '1.c0de 1 [1]', '0.beef 0 []', '1.beef 1 []'],
    '',
  ]);
  /* a merge in one root runs clear of the lane of the other */
  assert.deepEqual(
    (
      await part([
        root('merged', [
          one('aa09', 9, ['aa05', 'aa06']),
          one('aa06', 6, ['aa01']),
          one('aa05', 5, ['aa01']),
          one('aa01', 1),
        ]),
        root('plain', [one('bb08', 8, ['bb02']), one('bb02', 2)]),
      ])
    )[0],
    ['0.aa09 0 [0,1]', '1.bb08 2 [2]', '0.aa06 1 [1]', '0.aa05 0 [0]', '1.bb02 2 []', '0.aa01 0 []'],
  );
  /* a root that has nothing for the log keeps its place among the roots */
  assert.deepEqual(await part([root('none', []), root('second', second)], { limit: 2 }), [
    ['1.b800 0 [0]', '1.b500 0 [0]'],
    'r0,2;1.b400',
  ]);
  assert.deepEqual(await part([root('none', []), root('nothing', [])]), [[], '']);

  /* kept to an author or a text, a commit shows without lines, and each root is read through for its own */
  const mixed = [one('d900', 9, [], 'Robin'), one('d600', 6), one('d200', 2, [], 'Robin')];
  assert.deepEqual(await part([root('first', first), root('mixed', mixed)], { author: 'ROBIN', limit: 2 }), [
    ['1.d900 0 []', '1.d200 0 []'],
    '',
  ]);
  assert.deepEqual(await part([root('first', first), root('mixed', mixed)], { text: 'of a', limit: 2 }), [
    ['0.a900 0 [0]', '0.a700 0 [0]'],
    'r2,3',
  ]);
  assert.deepEqual(await part(both(), { since: '2026-01-01T00:05:00Z' }), [
    ['0.a900 0 [0]', '1.b800 0 [0]', '0.a700 0 [0]', '1.b500 0 [0]'],
    '',
  ]);

  /* A root that was read through for long without its end may have, further on, a commit that is newer than the next
     one of another root: the part ends before that one, also with no commit, and says where to go on. */
  const long = Array.from({ length: 6000 }, (_, nth) =>
    one('e' + String(nth).padStart(7, '0'), 10_000 - nth, [], 'Robin'),
  );
  long[5500] = { ...nth(long, 5500), author: 'Ann' };
  const short = [one('f900', 9000), one('f600', 6000), one('f200', 200, [], 'Robin'), one('f100', 100)];
  const far = (): Reader[] => [root('long', long), root('short', short)];
  asked.length = 0;
  const [before, on] = await part(far(), { author: 'ann', limit: 10 });
  assert.deepEqual([before, on], [['1.f900 0 []', '1.f600 0 []'], 'r5000,3']);
  assert.equal(asked.filter(what => what.startsWith('long')).length, 10);
  assert.deepEqual(await part(far(), { author: 'ann', limit: 10, after: on }), [
    [`0.${nth(long, 5500).hash} 0 []`, '1.f100 0 []'],
    '',
  ]);
  assert.deepEqual(await part([root('long', long), root('short', short.slice(2))], { author: 'ann', limit: 10 }), [
    [],
    'r5000,1',
  ]);

  /* where a part starts, as a page hands it back: for as many roots as are asked */
  assert.deepEqual(placesOf('', 3), { skips: [0, 0, 0], lanes: [] });
  assert.deepEqual(placesOf('r4,0,12', 3), { skips: [4, 0, 12], lanes: [] });
  assert.deepEqual(placesOf('r1,2;0.abcd,,1.0123456789abcdef', 2), {
    skips: [1, 2],
    lanes: ['0.abcd', '', '1.0123456789abcdef'],
  });
  for (const not of [
    '3',
    'r',
    'r1',
    'r1,2,3',
    'r1,x',
    'r1,2;',
    'r1,2;abcd',
    'r1,2;0.HEAD',
    'r1,2;0.abc',
    'r-1,2',
    ' r1,2',
  ]) {
    assert.equal(placesOf(not, 2), null, not);
  }
  assert.equal(await partOfRoots(both(), { ...ask, after: '100' }), null);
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
  const of = (message: string) =>
    present(
      whole.commits.find(commit => commit.message === message),
      'the one asked of whole.commits',
    );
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
  for (const [row, commit] of whole.commits.entries()) {
    for (const [which, parent] of commit.parents.entries()) {
      const below = whole.commits.findIndex(other => other.fullHash.startsWith(parent));
      assert.ok(below > row, `${commit.message} is before its parent`);
      for (let between = row + 1; between < below; between++) {
        assert.notEqual(
          nth(whole.commits, between).lane,
          commit.parentLanes[which],
          `a line through ${commit.message}`,
        );
      }
    }
  }

  /* a part at a time is the same log with the same graph, and the last part says that it is */
  const parts: Array<(typeof whole.commits)[number]> = [];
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
  for (const not of ['x', '3;--all', '-1']) {
    assert.equal((await refused(log({ after: not }))).code, 'invalid', not);
  }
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
    if (branch) {
      git('switch', '--quiet', '-c', branch);
    }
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
  const merge = await call(Git.method.readCommit, { projectId, hash: nth(log.commits, 3).hash });
  assert.deepEqual(
    [present(merge.commit, 'merge.commit').parents.length, merge.files.map(file => file.path)],
    [2, ['docs/guide.md']],
  );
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
    [
      present(found.commit, 'found.commit').message,
      found.fullMessage,
      present(found.commit, 'found.commit').fullHash,
      present(found.commit, 'found.commit').author,
    ],
    ['Three things', 'Three things\n\nA body.\n\nOf two paragraphs.', three, 'A test'],
  );
  assert.deepEqual(files(found), [
    'docs/guide.md MODIFIED',
    'docs/new.md ADDED',
    'docs/plain/free.txt RENAMED was docs/plain/loose.txt',
  ]);
  assert.equal(
    present(
      found.files.find(file => file.path === 'docs/guide.md'),
      'the one asked of found.files',
    ).itemId,
    id('Guide'),
  );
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
  assert.deepEqual([none.code, none.message.startsWith('fatal: bad object')], ['git', true]);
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
  const both = await within.call(Git.method.readCommit, {
    projectId: within.projectId,
    hash: nth(log.commits, 0).hash,
  });
  assert.deepEqual(
    both.files.map(file => file.path),
    ['notes.md'],
  );
  const whole = await within.call(Git.method.readCommit, {
    projectId: within.projectId,
    hash: nth(log.commits, 1).hash,
  });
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
  assert.deepEqual([no.code, no.message.includes('is a merge but no -m option was given')], ['git', true]);
  assert.deepEqual([head(), await file('docs/plain/loose.txt'), (await changes()).length], [top, 'mine\n', 1]);
  assert.equal(nth((await read()).roots, 0).operation, Operation.UNSPECIFIED);
  assert.equal((await refused(call(Git.method.revert, { projectId, hash: 'HEAD' }))).code, 'invalid');

  /* both changed the same line: the cherry-pick stops, says where, and the repository is in the middle of it */
  const stopped = await call(Git.method.cherryPick, { projectId, hash: notes });
  assert.match(
    stopped.message,
    new RegExp(
      `^Cherry-picking ${short(notes)} stopped at a conflict in 1 file\\. Resolve it and continue the cherry-pick\\. Your uncommitted changes are on the shelf as "Uncommitted changes before Cherry-Pick at .* \\[Changes\\]", and come back with "Unshelve"\\.$`,
    ),
  );
  assert.equal(nth((await read()).roots, 0).operation, Operation.CHERRY_PICK);
  for (const asked of [
    call(Git.method.cherryPick, { projectId, hash: guide }),
    call(Git.method.revert, { projectId, hash: picked }),
    call(Git.method.reset, { projectId, hash: before, mode: ResetMode.HARD }),
  ]) {
    assert.match((await refused(asked)).message, /^The repository is in the middle of a cherry-pick: /);
  }
  git('cherry-pick', '--abort');
  await write(repository, { 'docs/plain/loose.txt': 'mine\n' });

  /* a commit whose change is here already: git's own words, and the cherry-pick is to be concluded or aborted */
  const again = await call(Git.method.cherryPick, { projectId, hash: top });
  assert.match(again.message, new RegExp(`^Cherry-picking ${short(top)} stopped: .*on the shelf as "`, 's'));
  assert.equal(nth((await read()).roots, 0).operation, Operation.CHERRY_PICK);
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

test('a file is compared between commits and with what is on disk, has the commits that changed it as its history, and each of its lines the commit that last changed it', async () => {
  const { repository, folder, git } = await shop('git-file');
  const first = git('rev-parse', 'HEAD').trim();
  await write(repository, { 'notes.md': '# Notes\n\nOne.\nTwo.\nThree.\n' });
  git('commit', '--quiet', '-am', 'Three lines');
  const three = git('rev-parse', 'HEAD').trim();
  await write(repository, {
    'notes.md': '# Notes\n\nOne.\nTwo, changed.\nThree.\n',
    'docs/guide.md': '# Guide\n\nMore.\n',
  });
  git('-c', 'user.name=Another', 'commit', '--quiet', '-am', 'The second line\n\nWith a body.');
  const second = git('rev-parse', 'HEAD').trim();
  git('mv', 'docs/plain/loose.txt', 'docs/plain/free.txt');
  git('commit', '--quiet', '-m', 'Another name');
  const named = git('rev-parse', 'HEAD').trim();
  /* another branch changes the file too */
  git('switch', '--quiet', '-c', 'side', three);
  await write(repository, { 'notes.md': '# Notes\n\nOf the side.\n' });
  git('commit', '--quiet', '-am', 'Of the side');
  git('switch', '--quiet', 'main');
  /* not committed: a line more, a new file, a file that is gone and one that is no text */
  await write(repository, {
    'notes.md': '# Notes\n\nOne.\nTwo, changed.\nThree.\nFour.\n',
    'docs/new.md': '# New\n',
    'docs/picture.bin': 'a\0b',
  });
  await rm(join(repository, 'docs', 'guide.md'));
  const { call, projectId, id, close } = await opened(folder);
  const diff = async (file: { itemId?: string; path?: string }, from = '', to = '', previousPath = '') => {
    const found = await call(Git.method.diff, { projectId, file, from, to, previousPath });
    return [
      found.beforeMissing ? null : found.before,
      found.afterMissing ? null : found.after,
      ...(found.notText ? [found.notText] : []),
    ];
  };

  /* beside what is on disk: the commit that is checked out before, the file as it is after */
  assert.deepEqual(await diff({ itemId: id('Notes') }), [
    '# Notes\n\nOne.\nTwo, changed.\nThree.\n',
    '# Notes\n\nOne.\nTwo, changed.\nThree.\nFour.\n',
  ]);
  /* a commit beside what is on disk, and two commits, by the file's path from the project's root folder */
  assert.deepEqual(await diff({ path: 'notes.md' }, three), [
    '# Notes\n\nOne.\nTwo.\nThree.\n',
    '# Notes\n\nOne.\nTwo, changed.\nThree.\nFour.\n',
  ]);
  assert.deepEqual(await diff({ path: 'notes.md' }, first.slice(0, 7), three), [
    '# Notes\n',
    '# Notes\n\nOne.\nTwo.\nThree.\n',
  ]);
  /* a file that is new has nothing before, one that is gone nothing after, and one neither commit has neither */
  assert.deepEqual(await diff({ path: 'docs/new.md' }), [null, '# New\n']);
  assert.deepEqual(await diff({ path: 'docs/guide.md' }), ['# Guide\n\nMore.\n', null]);
  assert.deepEqual(await diff({ path: 'docs/new.md' }, first, second), [null, null]);
  /* a file that got another name is compared with what it was under the name it had */
  assert.deepEqual(await diff({ path: 'docs/plain/free.txt' }, second, named), [null, 'loose\n']);
  assert.deepEqual(await diff({ path: 'docs/plain/free.txt' }, second, named, 'docs/plain/loose.txt'), [
    'loose\n',
    'loose\n',
  ]);
  /* what is no text is not shown as text, and says so */
  assert.deepEqual(await diff({ path: 'docs/picture.bin' }), [null, '', 'This file is not text.']);
  /* a commit that is not there in git's words, and what is no commit, no file of the project, or above it, refused */
  const none = await refused(diff({ path: 'notes.md' }, '0123456789abcdef0123456789abcdef01234567'));
  assert.deepEqual([none.code, none.message.startsWith('fatal: ')], ['git', true]);
  assert.equal((await refused(diff({ path: 'notes.md' }, '--all'))).code, 'invalid');
  assert.equal((await refused(diff({ path: '../outside.txt' }))).code, 'invalid');
  assert.equal((await refused(diff({ path: '.git/config' }))).code, 'invalid');
  assert.equal((await refused(diff({}))).code, 'invalid');
  /* a folder that is a link in the file system: what is behind it is read where the link leads into the project, and
     refused where it leads out of it, as a file there that is not there yet is; the link itself is the path it leads
     to, as git keeps it */
  const away = join(repository, '..', 'git-file-away');
  await mkdir(away, { recursive: true });
  await writeFile(join(away, 'secret.md'), 'What no page is to read.\n');
  await symlink(away, join(repository, 'docs', 'out'), 'junction');
  await symlink(join(repository, 'docs', 'plain'), join(repository, 'docs', 'same'), 'junction');
  const behind = await refused(diff({ path: 'docs/out/secret.md' }));
  assert.deepEqual(
    [behind.code, behind.message],
    [
      'outside',
      'That file is behind a link in the file system that leads out of the project: nothing there is read or written.',
    ],
  );
  assert.equal((await refused(diff({ path: 'docs/out/new/none.md' }))).code, 'outside');
  assert.equal((await refused(diff({ path: 'docs/out/secret.md' }, first))).code, 'outside');
  assert.deepEqual(await diff({ path: 'docs/same/free.txt' }), [null, 'loose\n']);
  assert.deepEqual(await diff({ path: 'docs/none/new.md' }), [null, null]);
  assert.deepEqual(await diff({ path: 'docs/out/secret.md' }, first, second), [null, null]);
  assert.equal((await diff({ path: 'docs/out' }))[0], null);

  /* the history of a file: the commits of what is checked out that changed it, and none of another branch, the newest
     first, a part at a time */
  const history = (file: { itemId?: string; path?: string }, after = '', limit = 0) =>
    call(Git.method.fileHistory, { projectId, file, after, limit });
  const told = async (file: { itemId?: string; path?: string }): Promise<string[]> =>
    (await history(file)).commits.map(commit => `${commit.message} by ${commit.author}`);
  assert.deepEqual(await told({ itemId: id('Notes') }), [
    'The second line by Another',
    'Three lines by A test',
    'As it was written by A test',
  ]);
  assert.deepEqual(await told({ path: 'docs/guide.md' }), [
    'The second line by Another',
    'As it was written by A test',
  ]);
  const part = await history({ itemId: id('Notes') }, '', 2);
  assert.deepEqual([part.commits.map(commit => commit.fullHash), Boolean(part.next)], [[second, three], true]);
  const rest = await history({ itemId: id('Notes') }, part.next, 2);
  assert.deepEqual([rest.commits.map(commit => commit.fullHash), rest.next], [[first], '']);
  assert.equal((await refused(history({}))).code, 'invalid');

  /* each line of the file as it was committed last, with the commit that last changed it */
  const annotate = (file: { itemId?: string; path?: string }) => call(Git.method.annotate, { projectId, file });
  const lines = (await annotate({ itemId: id('Notes') })).lines;
  assert.deepEqual(
    lines.map(line => `${line.hash} ${line.author}: ${line.message}`),
    [
      `${first.slice(0, 7)} A test: As it was written`,
      `${three.slice(0, 7)} A test: Three lines`,
      `${three.slice(0, 7)} A test: Three lines`,
      `${second.slice(0, 7)} Another: The second line`,
      `${three.slice(0, 7)} A test: Three lines`,
    ],
  );
  assert.ok(lines.every(line => !Number.isNaN(Date.parse(line.at))));
  /* a file that was never committed has no line to say that of */
  assert.equal((await refused(annotate({ path: 'docs/new.md' }))).code, 'git');
  assert.equal((await refused(annotate({}))).code, 'invalid');
  close();

  /* in a folder of a repository: the file by its path from the project's root folder */
  const inFolder = await shop('git-file-root', 'projects/shop');
  inFolder.git('add', '.');
  inFolder.git('commit', '--quiet', '--allow-empty', '-m', 'As it is');
  await write(inFolder.folder, { 'notes.md': '# Notes\n\nIn.\n' });
  const within = await opened(inFolder.folder);
  const ask = { projectId: within.projectId, file: { path: 'notes.md' } };
  const beside = await within.call(Git.method.diff, ask);
  assert.deepEqual([beside.before, beside.after], ['# Notes\n', '# Notes\n\nIn.\n']);
  assert.equal((await within.call(Git.method.fileHistory, ask)).commits.length, 1);
  assert.equal((await within.call(Git.method.annotate, ask)).lines.length, 1);
  /* a link that leads out of the project's root folder leads out, also where it stays in the repository */
  await writeFile(join(inFolder.repository, 'above.md'), 'Above the project.\n');
  await symlink(inFolder.repository, join(inFolder.folder, 'up'), 'junction');
  const above = { projectId: within.projectId, file: { path: 'up/above.md' } };
  assert.equal((await refused(within.call(Git.method.diff, above))).code, 'outside');
  within.close();
});

test('a page reads the next part of a log that is longer than a part when it is asked for, once however often that is, and a log that is kept to something else meanwhile is what it is kept to', async () => {
  const { folder, git } = await shop('git-log-parts');
  git('tag', 'first');
  for (let made = 0; made < 105; made++) {
    git('commit', '--quiet', '--allow-empty', '-m', `Step ${made}`);
  }
  const { page, projectId } = await opened(folder);
  const storage = new Storage(page.wire);
  await Promise.all([storage.catalogue.load(), storage.identity.load(), storage.projects.load()]);
  const log = (await storage.open(projectId)).git;
  const said = (): string[] => log.commits.map(commit => commit.hash);
  await until('the log is read', () => log.commits.length > 0);
  assert.deepEqual([said().length, log.more], [100, true]);
  await Promise.all([log.moreLog(), log.moreLog()]);
  assert.deepEqual(
    [said().length, log.more, present(log.commits.at(-1), 'log.commits.at(-1)').message],
    [106, false, 'As it was written'],
  );
  assert.equal(new Set(said()).size, 106);
  await log.moreLog();
  assert.equal(log.commits.length, 106);
  /* kept to something else while the next part is on its way, the log is what it is kept to */
  await log.keepLogTo({ branch: 'main', author: '', text: '', days: 0 });
  assert.deepEqual([log.commits.length, log.more], [100, true]);
  const further = log.moreLog();
  await log.keepLogTo({ branch: 'first', author: '', text: '', days: 0 });
  await further;
  assert.deepEqual(
    log.commits.map(commit => commit.message),
    ['As it was written'],
  );
});
