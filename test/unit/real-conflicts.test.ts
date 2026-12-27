/* Conflicts of a repository in a real workspace (FR-026, FR-035; research R11): the three sides of a file a merge, a
   rebase, a cherry-pick or an unshelved change left in conflict, the file resolved by a text and by either side, and
   what the repository is in the middle of continued and aborted. Each test makes a repository, and git in a terminal
   says what happened to it. */
// tag: real git
import assert from 'node:assert/strict';
import { fromBinary } from '@bufbuild/protobuf';
import { readFile, rename, rm, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { ChangeState, Git, Operation } from '../../src/core/storage/gen/adp/storage/v1/git_pb';
import { Status } from '../../src/core/storage/gen/adp/storage/v1/status_pb';
import { WatchedRoot } from '../../src/core/git/program/status/watched-root';
import { StatusSnapshotSchema } from '../../src/core/storage/gen/adp/storage/v1/status_pb';
import { write } from './on-disk';
import { told } from './program';
import { refused } from './support';

import { lines, opened, shop, until } from './real-shop';
import { leading, nth } from '../../src/core/platform/present';

interface Named {
  itemId?: string;
  path?: string;
}

/* a shop whose main and whose branch `side` each changed the first line of the notes, a file both added and a file
   one changed and the other deleted */
async function apart(name: string) {
  const made = await shop(name);
  const { repository, git } = made;
  await write(repository, { 'notes.md': lines() });
  git('commit', '--quiet', '-am', 'Lines');
  git('switch', '--quiet', '-c', 'side');
  await write(repository, { 'notes.md': lines('one of the side'), 'docs/both.md': 'Of the side.\n' });
  git('rm', '--quiet', 'docs/plain/loose.txt');
  git('add', '.');
  git('commit', '--quiet', '-m', 'Of the side');
  git('switch', '--quiet', 'main');
  await write(repository, {
    'notes.md': lines('one of main'),
    'docs/both.md': 'Of main.\n',
    'docs/plain/loose.txt': 'loose, of main\n',
  });
  git('add', '.');
  git('commit', '--quiet', '-m', 'Of main');
  return made;
}
const BOTH = { path: 'docs/both.md' };
const LOOSE = { path: 'docs/plain/loose.txt' };

test('a merge that stopped at a conflict has the sides of each file, which is resolved by a text, by yours and by theirs, and is concluded or aborted', async () => {
  const { repository, folder, git } = await apart('git-conflicts');
  const { call, projectId, id, read, changes, page, close } = await opened(folder);
  const notes = { itemId: id('Notes') };
  const status = (): string[] => git('status', '--porcelain').split('\n').filter(Boolean);
  const text = (path: string): Promise<string> => readFile(join(repository, path), 'utf8');
  const sides = async (file: Named) => {
    const found = await call(Git.method.conflict, { projectId, file });
    return {
      yours: found.yoursMissing ? null : found.yours,
      base: found.baseMissing ? null : found.base,
      theirs: found.theirsMissing ? null : found.theirs,
    };
  };
  const inConflict = async (): Promise<string[]> =>
    (await page.wire.call(Status.method.read, { projectId })).problems
      .filter(problem => problem.code === 'conflict')
      .map(problem => `${problem.paths.join()} ${problem.disables}`)
      .sort();
  const operation = async (): Promise<Operation> => nth((await read()).roots, 0).operation;

  /* nothing is in conflict, and nothing is in the middle of anything */
  assert.equal((await refused(call(Git.method.conflict, { projectId, file: notes }))).code, 'gone');
  assert.equal((await refused(call(Git.method.continue, { projectId }))).code, 'invalid');
  assert.equal((await refused(call(Git.method.abort, { projectId }))).code, 'invalid');
  assert.deepEqual(await inConflict(), []);

  const head = git('rev-parse', 'HEAD').trim();
  assert.match((await call(Git.method.merge, { projectId, ref: 'side' })).message, /a conflict in 3 files/);
  assert.equal(await operation(), Operation.MERGE);
  assert.deepEqual(
    (await changes()).filter(line => line.includes(ChangeState[ChangeState.CONFLICTED])).length,
    3,
    (await changes()).join('\n'),
  );

  /* yours is what is checked out, theirs what is merged, and the base what both started from; a side that has no
     such file says so */
  assert.deepEqual(await sides(notes), {
    yours: lines('one of main'),
    base: lines(),
    theirs: lines('one of the side'),
  });
  const result = (await call(Git.method.conflict, { projectId, file: notes })).result;
  assert.equal(result, await text('notes.md'));
  assert.match(result, /^<<<<<<< /m);
  assert.deepEqual(await sides(BOTH), { yours: 'Of main.\n', base: null, theirs: 'Of the side.\n' });
  assert.deepEqual(await sides(LOOSE), { yours: 'loose, of main\n', base: 'loose\n', theirs: null });
  /* a file that is in no conflict, no file, and a path that leads out of the project */
  assert.equal((await refused(call(Git.method.conflict, { projectId, file: { itemId: id('Guide') } }))).code, 'gone');
  assert.equal((await refused(call(Git.method.conflict, { projectId }))).code, 'invalid');
  assert.equal(
    (await refused(call(Git.method.conflict, { projectId, file: { path: '../outside.txt' } }))).code,
    'gone',
  );

  /* each file in conflict is an error of the project's files until it is resolved (FR-026) */
  assert.deepEqual(await inConflict(), ['docs/both.md true', 'docs/plain/loose.txt true', 'notes.md true']);

  /* what is in conflict is resolved before the merge is concluded */
  const early = await refused(call(Git.method.continue, { projectId }));
  assert.deepEqual(
    [early.code, early.message.includes('3 files are still in conflict')],
    ['invalid', true],
    early.message,
  );

  /* resolved by a text: the file is that text, and git has it as resolved */
  const before = page.events.length;
  await call(Git.method.resolve, { projectId, file: notes, text: lines('one of both') });
  assert.equal(await text('notes.md'), lines('one of both'));
  assert.ok(status().includes('M  notes.md'), status().join());
  assert.equal((await refused(call(Git.method.conflict, { projectId, file: notes }))).code, 'gone');
  assert.equal((await refused(call(Git.method.resolve, { projectId, file: notes, text: 'again\n' }))).code, 'gone');
  assert.equal(await text('notes.md'), lines('one of both'));
  assert.deepEqual(await inConflict(), ['docs/both.md true', 'docs/plain/loose.txt true']);
  /* the windows are told of the file, of git and of what is wrong */
  const told = new Set(page.events.slice(before).map(event => event.store));
  assert.ok(told.has('Git') && told.has('Status'), [...told].join());

  /* theirs, which deleted the file: it is gone; yours of a file both added: it is as what is checked out has it */
  const beforeTheirs = page.events.length;
  await call(Git.method.acceptTheirs, { projectId, files: [LOOSE] });
  await assert.rejects(text('docs/plain/loose.txt'));
  /* a file that held no markers is no longer an error because git says so, and that is told */
  assert.ok(
    page.events.slice(beforeTheirs).some(event => event.store === 'Status'),
    'Nobody was told that a file is no longer in conflict.',
  );
  await call(Git.method.acceptYours, { projectId, files: [BOTH] });
  assert.equal(await text('docs/both.md'), 'Of main.\n');
  assert.deepEqual(status().sort(), ['D  docs/plain/loose.txt', 'M  notes.md']);
  assert.deepEqual(await inConflict(), []);
  assert.equal((await refused(call(Git.method.acceptYours, { projectId, files: [BOTH] }))).code, 'gone');
  assert.equal((await refused(call(Git.method.acceptTheirs, { projectId, files: [] }))).code, 'invalid');

  /* concluded: a commit with both parents, and the repository in the middle of nothing */
  assert.equal((await call(Git.method.continue, { projectId })).message, 'The merge is concluded.');
  assert.deepEqual(git('rev-list', '--parents', '-1', 'HEAD').trim().split(' ').slice(1), [
    head,
    git('rev-parse', 'side').trim(),
  ]);
  assert.deepEqual(status(), []);
  assert.equal(await operation(), Operation.UNSPECIFIED);

  /* the same merge once more, and aborted: everything is as it was before it */
  git('reset', '--quiet', '--hard', head);
  assert.match((await call(Git.method.merge, { projectId, ref: 'side' })).message, /a conflict in 3 files/);
  await call(Git.method.acceptTheirs, { projectId, files: [notes] });
  assert.equal(await text('notes.md'), lines('one of the side'));
  assert.equal((await call(Git.method.abort, { projectId })).message, 'The merge is aborted.');
  assert.deepEqual([git('rev-parse', 'HEAD').trim(), status()], [head, []]);
  assert.equal(await text('notes.md'), lines('one of main'));
  assert.equal(await text('docs/plain/loose.txt'), 'loose, of main\n');
  assert.equal(await operation(), Operation.UNSPECIFIED);
  assert.deepEqual(await inConflict(), []);

  /* a folder that became a link in the file system leading out of the repository while its files are in conflict:
     nothing behind it is read, written or deleted */
  assert.match((await call(Git.method.merge, { projectId, ref: 'side' })).message, /a conflict in 3 files/);
  const away = join(repository, '..', 'git-conflicts-away');
  await rename(join(repository, 'docs'), away);
  await symlink(away, join(repository, 'docs'), 'junction');
  const out = (path: string): Promise<string> => readFile(join(away, path), 'utf8');
  const [both, loose] = [await out('both.md'), await out('plain/loose.txt')];
  for (const tried of [
    () => call(Git.method.conflict, { projectId, file: BOTH }),
    () => call(Git.method.resolve, { projectId, file: BOTH, text: 'Written through the link.\n' }),
    () => call(Git.method.acceptTheirs, { projectId, files: [LOOSE] }),
  ]) {
    assert.equal((await refused(tried())).code, 'outside');
  }
  assert.deepEqual([await out('both.md'), await out('plain/loose.txt')], [both, loose]);
  await rm(join(repository, 'docs'));
  await rename(away, join(repository, 'docs'));
  assert.equal((await call(Git.method.abort, { projectId })).message, 'The merge is aborted.');
  assert.deepEqual([git('rev-parse', 'HEAD').trim(), status()], [head, []]);
  close();
});

test('in a rebase yours is the commit that is rebased, a cherry-pick is aborted, and an unshelved change in conflict is resolved with nothing to conclude', async () => {
  const { repository, folder, git } = await apart('git-conflicts-rebase');
  await write(repository, { 'notes.md': lines('one of main', 'nine of main') });
  git('commit', '--quiet', '-am', 'Nine of main');
  const { call, projectId, id, read, close } = await opened(folder);
  const notes = { itemId: id('Notes') };
  const text = (path: string): Promise<string> => readFile(join(repository, path), 'utf8');
  const operation = async (): Promise<Operation> => nth((await read()).roots, 0).operation;
  const sides = async (file: Named) => {
    const found = await call(Git.method.conflict, { projectId, file });
    return [found.yours, found.base, found.theirs];
  };

  /* git calls the commit that is rebased theirs; to the person it is their own */
  assert.match((await call(Git.method.rebase, { projectId, ref: 'side' })).message, /stopped at a conflict in 3 files/);
  assert.equal(await operation(), Operation.REBASE);
  assert.deepEqual(await sides(notes), [lines('one of main'), lines(), lines('one of the side')]);
  await call(Git.method.acceptYours, { projectId, files: [notes, BOTH, LOOSE] });
  assert.equal(await text('notes.md'), lines('one of main'));
  assert.equal(await text('docs/both.md'), 'Of main.\n');
  assert.equal(await text('docs/plain/loose.txt'), 'loose, of main\n');
  /* continued: the commits of main are on top of the side's */
  assert.equal((await call(Git.method.continue, { projectId })).message, 'The rebase is concluded.');
  assert.deepEqual(git('log', '--format=%s', '-3').trim().split('\n'), ['Nine of main', 'Of main', 'Of the side']);
  assert.equal(await text('notes.md'), lines('one of main', 'nine of main'));
  assert.equal(await operation(), Operation.UNSPECIFIED);

  /* a cherry-pick that stops is aborted */
  git('switch', '--quiet', '-c', 'other', 'HEAD~2');
  await write(repository, { 'notes.md': lines('one of the other') });
  git('commit', '--quiet', '-am', 'Of the other');
  const other = git('rev-parse', 'HEAD').trim();
  git('switch', '--quiet', 'main');
  const head = git('rev-parse', 'HEAD').trim();
  assert.match(
    (await call(Git.method.cherryPick, { projectId, hash: other })).message,
    /stopped at a conflict in 1 file/,
  );
  assert.equal(await operation(), Operation.CHERRY_PICK);
  assert.deepEqual((await sides(notes))[2], lines('one of the other'));
  assert.equal((await call(Git.method.abort, { projectId })).message, 'The cherry-pick is aborted.');
  assert.deepEqual([git('rev-parse', 'HEAD').trim(), git('status', '--porcelain').trim()], [head, '']);
  assert.equal(await operation(), Operation.UNSPECIFIED);

  /* a shelved change that comes back onto a file that changed meanwhile: yours is the file as it was, theirs the
     change, and there is nothing to continue or to abort */
  await write(repository, { 'notes.md': lines('one of main', 'nine of the shelf') });
  await call(Git.method.shelve, { projectId, name: 'Nine', files: [notes] });
  await write(repository, { 'notes.md': lines('one of main', 'nine of a terminal') });
  git('commit', '--quiet', '-am', 'Nine of a terminal');
  const [shelved] = leading((await call(Git.method.readShelf, { projectId })).shelved, 1);
  assert.match((await call(Git.method.unshelve, { projectId, id: shelved.id })).message, /conflict/);
  assert.equal(await operation(), Operation.UNSPECIFIED);
  assert.deepEqual(await sides(notes), [
    lines('one of main', 'nine of a terminal'),
    lines('one of main', 'nine of main'),
    lines('one of main', 'nine of the shelf'),
  ]);
  assert.equal((await refused(call(Git.method.continue, { projectId }))).code, 'invalid');
  assert.equal((await refused(call(Git.method.abort, { projectId }))).code, 'invalid');
  await call(Git.method.acceptTheirs, { projectId, files: [notes] });
  assert.equal(await text('notes.md'), lines('one of main', 'nine of the shelf'));
  assert.equal((await refused(call(Git.method.conflict, { projectId, file: notes }))).code, 'gone');
  close();
});

test('a project that is opened in the middle of a merge says what is wrong before git answered, and the conflicts once it did', async () => {
  const { folder, git } = await apart('git-conflicts-opened');
  assert.throws(() => git('merge', '--quiet', 'side'));
  /* git's answer is held back until the page has the other problems */
  const state = WatchedRoot.prototype.state;
  let answer!: () => void;
  const held = new Promise<void>(done => (answer = done));
  WatchedRoot.prototype.state = async function (this: WatchedRoot) {
    await held;
    return state.call(this);
  };
  try {
    const { page, projectId, close } = await opened(folder);
    const read = async (): Promise<string[]> =>
      (await page.wire.call(Status.method.read, { projectId })).problems
        .filter(problem => problem.code === 'conflict')
        .flatMap(problem => problem.paths)
        .sort();
    /* the files that have the marks of a conflict in them are known from the files themselves */
    assert.deepEqual(await read(), ['docs/both.md', 'notes.md']);
    const THREE = ['docs/both.md', 'docs/plain/loose.txt', 'notes.md'];
    answer();
    await until('the conflicts are told', () =>
      told(page.events, 'Status').some(
        event =>
          fromBinary(StatusSnapshotSchema, event.changes).problems.filter(problem => problem.code === 'conflict')
            .length === THREE.length,
      ),
    );
    assert.deepEqual(await read(), THREE);
    close();
  } finally {
    answer();
    WatchedRoot.prototype.state = state;
  }
});
