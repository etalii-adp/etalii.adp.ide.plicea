/* The remote rows of the browser runner against git itself (etalii.adp spec 106, T006): two copies of one repository,
   the one changed by git and the other by the runner, row by row; after every row git itself reads both and finds
   their remotes, their configuration of remotes and branches, and their branches the same, and where git refuses, the
   runner refuses with the same code. */
// tag: real git
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { browserRunner, NOT_HERE } from '../../src/client/clone-worker/runner';
import { GitRefused, runGit, type GitRow, type Ran } from '../../src/service/workspace/git/run';
import { utcOfGit } from './git-utc';

const top = mkdtempSync(join(tmpdir(), 'browser-remotes-'));
after(() => rmSync(top, { recursive: true, force: true }));
const A = join(top, 'git');
const B = join(top, 'runner');
const runner = browserRunner({ fs, address: 'https://example.test/repo.git', now: () => new Date(), utc: utcOfGit() });

const plain = (dir: string, ...args: string[]): string => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
const quiet = (dir: string, ...args: string[]): string => {
  try {
    return plain(dir, ...args);
  } catch {
    return '';
  }
};
/* what git reads of a copy's remotes: each line sorted, as a section the runner writes anew is last in the file */
const stateOf = (dir: string): string =>
  [
    plain(dir, 'remote', '-v'),
    quiet(dir, 'config', '--get-regexp', '^(remote|branch)\\.').split('\n').sort().join('\n'),
    plain(dir, 'for-each-ref', '--format=%(refname) %(objectname) %(symref)'),
  ].join('\n--\n');

const said = async (asking: () => Promise<Ran>): Promise<{ code: number | null; refused: boolean; out: string }> => {
  try {
    const ran = await asking();
    return { code: ran.code, refused: false, out: ran.out };
  } catch (error) {
    if (!(error instanceof GitRefused)) throw error;
    return { code: error.code, refused: true, out: error.words };
  }
};
/* one row on both copies: by git in the one, by the runner in the other */
async function both(name: GitRow, ...values: unknown[]): Promise<string> {
  const fromGit = await said(() => (runGit as (...a: unknown[]) => Promise<Ran>)(A, name, ...values));
  const fromRunner = await said(() => runner(B, name, values));
  const both = `${name}(${JSON.stringify(values)}): git ${JSON.stringify(fromGit)}, runner ${JSON.stringify(fromRunner)}`;
  assert.deepEqual([fromRunner.refused, fromRunner.code], [fromGit.refused, fromGit.code], both);
  if (fromGit.refused) assert.equal(fromRunner.out.trim(), fromGit.out.trim(), both);
  else assert.equal(fromRunner.out, fromGit.out, both);
  assert.equal(stateOf(B), stateOf(A), both);
  return fromGit.out;
}

test('the remote rows leave a repository as git leaves it, and refuse what git refuses', async () => {
  fs.mkdirSync(A);
  plain(A, 'init', '--quiet', '--initial-branch=develop');
  plain(A, 'config', 'user.name', 'A Visitor');
  plain(A, 'config', 'user.email', 'visitor@example.test');
  plain(A, 'config', 'commit.gpgsign', 'false');
  writeFileSync(join(A, 'notes.md'), 'one\n');
  plain(A, 'add', '.');
  plain(A, 'commit', '--quiet', '-m', 'first');
  plain(A, 'branch', 'feature');
  cpSync(A, B, { recursive: true });

  assert.equal(await both('remotesWithAddresses'), '');
  await both('remoteAdd', 'origin', 'https://example.org/shop.git');
  await both('remoteAdd', 'origin', 'https://example.org/other.git');
  await both('remoteAdd', 'mirror', 'git@example.org:shop.git');
  assert.equal(
    await both('remotesWithAddresses'),
    'mirror\tgit@example.org:shop.git (fetch)\nmirror\tgit@example.org:shop.git (push)\n' +
      'origin\thttps://example.org/shop.git (fetch)\norigin\thttps://example.org/shop.git (push)\n',
  );

  /* branches of a remote, as a fetch leaves them, and branches that follow them */
  for (const dir of [A, B]) {
    plain(dir, 'update-ref', 'refs/remotes/origin/develop', 'HEAD');
    plain(dir, 'update-ref', 'refs/remotes/origin/feature', 'HEAD');
    plain(dir, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/develop');
    plain(dir, 'branch', '--quiet', '--set-upstream-to=origin/develop', 'develop');
    plain(dir, 'branch', '--quiet', '--set-upstream-to=origin/feature', 'feature');
  }
  assert.equal(stateOf(B), stateOf(A));

  await both('remoteRename', 'nope', 'other');
  await both('remoteRename', 'origin', 'mirror');
  await both('remoteRename', 'origin', 'upstream');
  await both('remoteSetUrl', 'nope', 'https://example.org/x.git');
  await both('remoteSetUrl', 'upstream', 'https://example.org/moved.git');
  await both('remotesWithAddresses');
  await both('remoteRemove', 'nope');
  await both('remoteRemove', 'upstream');
  await both('remoteRemove', 'mirror');
  assert.equal(await both('remotesWithAddresses'), '');
});

test('the clone of the published examples keeps its remotes as the showcase made them', async () => {
  const C = join(top, 'examples');
  fs.mkdirSync(C);
  plain(C, 'init', '--quiet', '--initial-branch=develop');
  plain(C, 'remote', 'add', 'origin', 'https://example.test/repo.git');
  for (const [row, values] of [
    ['remoteAdd', ['mine', 'https://example.org/mine.git']],
    ['remoteRename', ['origin', 'upstream']],
    ['remoteSetUrl', ['origin', 'https://example.org/mine.git']],
    ['remoteRemove', ['origin']],
  ] as const) {
    const refused = await said(() => runner(C, row, values));
    assert.deepEqual([refused.refused, refused.out], [true, NOT_HERE], row);
  }
  assert.equal(
    plain(C, 'remote', '-v'),
    'origin\thttps://example.test/repo.git (fetch)\norigin\thttps://example.test/repo.git (push)\n',
  );
});
