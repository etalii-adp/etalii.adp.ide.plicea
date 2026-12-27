/* The remote questions of the browser's git against git itself (etalii.adp spec 106, T006): two copies of one repository,
   the one changed by git and the other by the browser's git, one by one; after each git itself reads both and finds
   their remotes, their configuration of remotes and branches, and their branches the same, and where git refuses, the
   browser's git refuses with the same code. */
// tag: real git
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { browserGit, NOT_HERE } from '../../src/core/git/browser';
import { programGit } from '../../src/core/git/program/answers';
import type { GitRow } from '../../src/core/git/program/run';
import { ask, said } from './git-asking';
import { utcOfGit } from './git-utc';

const top = mkdtempSync(join(tmpdir(), 'browser-remotes-'));
after(() => {
  rmSync(top, { recursive: true, force: true });
});
const A = join(top, 'git');
const B = join(top, 'browser');
const browser = browserGit({ fs, address: 'https://example.test/repo.git', now: () => new Date(), utc: utcOfGit() });

const plain = (dir: string, ...args: string[]): string => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
const quiet = (dir: string, ...args: string[]): string => {
  try {
    return plain(dir, ...args);
  } catch {
    return '';
  }
};
/* what git reads of a copy's remotes: each line sorted, as a section the browser's git writes anew is last in the file */
const stateOf = (dir: string): string =>
  [
    plain(dir, 'remote', '-v'),
    quiet(dir, 'config', '--get-regexp', '^(remote|branch)\\.').split('\n').sort().join('\n'),
    plain(dir, 'for-each-ref', '--format=%(refname) %(objectname) %(symref)'),
  ].join('\n--\n');

/* one question on both copies: to git in the one, to the browser's git in the other */
async function both(name: GitRow, ...values: unknown[]): Promise<unknown> {
  const fromGit = await said(() => ask(programGit, A, name, values));
  const fromBrowser = await said(() => ask(browser, B, name, values));
  const both = `${name}(${JSON.stringify(values)}): git ${JSON.stringify(fromGit)}, browser ${JSON.stringify(fromBrowser)}`;
  assert.deepEqual([fromBrowser.refused, fromBrowser.code], [fromGit.refused, fromGit.code], both);
  if (fromGit.refused) {
    assert.equal(String(fromBrowser.answer).trim(), String(fromGit.answer).trim(), both);
  } else {
    assert.deepEqual(fromBrowser.answer, fromGit.answer, both);
  }
  assert.equal(stateOf(B), stateOf(A), both);
  return fromGit.answer;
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

  assert.deepEqual(await both('remotesWithAddresses'), []);
  await both('remoteAdd', 'origin', 'https://example.org/shop.git');
  await both('remoteAdd', 'origin', 'https://example.org/other.git');
  await both('remoteAdd', 'mirror', 'git@example.org:shop.git');
  assert.deepEqual(await both('remotesWithAddresses'), [
    { name: 'mirror', address: 'git@example.org:shop.git', pushAddress: '' },
    { name: 'origin', address: 'https://example.org/shop.git', pushAddress: '' },
  ]);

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
  assert.deepEqual(await both('remotesWithAddresses'), []);
});

test('the clone of the published examples keeps its remotes as the online version made them', async () => {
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
    const refused = await said(() => ask(browser, C, row, values));
    assert.deepEqual([refused.refused, refused.answer], [true, NOT_HERE], row);
  }
  assert.equal(
    plain(C, 'remote', '-v'),
    'origin\thttps://example.test/repo.git (fetch)\norigin\thttps://example.test/repo.git (push)\n',
  );
});
