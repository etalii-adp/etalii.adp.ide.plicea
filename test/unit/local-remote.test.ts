/* A remote in the same file system (etalii.adp spec 109, T021, research R8): two copies of one repository, each with a
   remote that is a repository without files beside it. git fetches and pushes in the one, the browser's git in the
   other, and after each step git itself reads both sides of both and finds them the same. Where git rejects a push,
   the browser's git rejects it too, and nothing changed. */
// tag: real git
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { browserGit } from '../../src/core/git/browser';
import { programGit } from '../../src/core/git/program/answers';
import type { GitRow } from '../../src/core/git/program/run';
import { ask, said } from './git-asking';
import { utcOfGit } from './git-utc';
import { leading } from '../../src/core/platform/present';

process.env.TZ = 'UTC';
const top = mkdtempSync(join(tmpdir(), 'local-remote-'));
after(() => {
  rmSync(top, { recursive: true, force: true });
});
let time = Date.parse('2026-02-01T09:00:00Z') / 1000;
const browser = browserGit({
  fs,
  address: 'https://example.test/none.git',
  now: () => new Date(time * 1000),
  utc: utcOfGit(),
});
const plain = (dir: string, ...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=A Visitor', '-c', 'user.email=visitor@example.test', ...args], {
    cwd: dir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    env: { ...process.env, GIT_AUTHOR_DATE: `${++time} +0000`, GIT_COMMITTER_DATE: `${time} +0000` },
  });
const refsOf = (dir: string): string => plain(dir, 'for-each-ref', '--format=%(refname) %(objectname)');
const followed = (dir: string): string =>
  plain(dir, 'for-each-ref', '--format=%(refname:short) %(upstream:short)', 'refs/heads');

/* one side: a repository, its remote beside it, and another clone of that remote, in which somebody else commits */
interface Side {
  repo: string;
  remote: string;
  other: string;
}
function side(name: string): Side {
  const [repo, remote, other] = leading(
    ['repo', 'remote.git', 'other'].map(part => join(top, name, part)),
    3,
  );
  fs.mkdirSync(repo, { recursive: true });
  time = Date.parse('2026-02-01T09:00:00Z') / 1000;
  plain(repo, 'init', '--quiet', '--initial-branch=develop');
  plain(repo, 'config', 'user.name', 'A Visitor');
  plain(repo, 'config', 'user.email', 'visitor@example.test');
  plain(repo, 'config', 'commit.gpgsign', 'false');
  writeFileSync(join(repo, 'notes.md'), 'one\n');
  plain(repo, 'add', '.');
  plain(repo, 'commit', '--quiet', '-m', 'first');
  plain(repo, 'tag', 'v1');
  plain(top, 'clone', '--quiet', '--bare', repo, remote);
  plain(repo, 'remote', 'add', 'origin', remote);
  plain(repo, 'fetch', '--quiet', 'origin');
  plain(repo, 'branch', '--quiet', '--set-upstream-to=origin/develop', 'develop');
  plain(top, 'clone', '--quiet', remote, other);
  return { repo, remote, other };
}
const A = side('git');
const B = side('browser');

/* somebody else commits and pushes, on both sides alike */
function elsewhere(file: string, text: string, branch = 'develop', tag = ''): void {
  for (const { other } of [A, B]) {
    const started = time;
    if (branch !== plain(other, 'branch', '--show-current').trim()) {
      plain(other, 'switch', '--quiet', '-c', branch);
    }
    writeFileSync(join(other, file), text);
    plain(other, 'add', '.');
    plain(other, 'commit', '--quiet', '-m', `elsewhere: ${file}`);
    if (tag) {
      plain(other, 'tag', tag);
    }
    plain(other, 'push', '--quiet', '--tags', 'origin', branch);
    if (other === A.other) {
      time = started;
    }
  }
}
/* a commit of one's own, on both sides alike */
function here(file: string, text: string): void {
  for (const { repo } of [A, B]) {
    const started = time;
    writeFileSync(join(repo, file), text);
    plain(repo, 'add', '.');
    plain(repo, 'commit', '--quiet', '-m', `here: ${file}`);
    if (repo === A.repo) {
      time = started;
    }
  }
}
/* one question on both sides: to git on the one, to the browser's git on the other; what git reads of both is the same */
async function both(name: GitRow, ...values: unknown[]): Promise<boolean> {
  time += 60;
  process.env.GIT_AUTHOR_DATE = `${time} +0000`;
  process.env.GIT_COMMITTER_DATE = `${time} +0000`;
  const fromGit = await said(() => ask(programGit, A.repo, name, values));
  const fromBrowser = await said(() => ask(browser, B.repo, name, values));
  const what = `${name}(${JSON.stringify(values)}): git ${JSON.stringify(fromGit)}, browser ${JSON.stringify(fromBrowser)}`;
  assert.deepEqual([fromBrowser.refused, fromBrowser.code], [fromGit.refused, fromGit.code], what);
  assert.equal(refsOf(B.repo), refsOf(A.repo), `${what}: the repository's refs`);
  assert.equal(refsOf(B.remote), refsOf(A.remote), `${what}: the remote's refs`);
  assert.equal(followed(B.repo), followed(A.repo), `${what}: what is followed`);
  /* the remote holds every commit its branches name */
  plain(B.remote, 'fsck', '--connectivity-only');
  plain(B.repo, 'fsck', '--connectivity-only');
  return !fromGit.refused;
}

test('a fetch from a repository in the same file system brings what git brings', async () => {
  assert.equal(refsOf(B.repo), refsOf(A.repo));
  assert.ok(await both('fetch', 'origin'));
  elsewhere('there.md', 'theirs\n');
  elsewhere('side.md', 'side\n', 'side', 'v2');
  assert.ok(await both('fetch', 'origin'));
  assert.match(refsOf(B.repo), /refs\/remotes\/origin\/side /);
  assert.match(refsOf(B.repo), /refs\/tags\/v2 /);
  assert.deepEqual(
    await browser.aheadBehind(B.repo, 'origin/develop'),
    await programGit.aheadBehind(A.repo, 'origin/develop'),
  );
  assert.deepEqual(
    await browser.log(B.repo, 10, 0, 'origin/develop', ''),
    await programGit.log(A.repo, 10, 0, 'origin/develop', ''),
  );
  /* a branch that is gone from the remote is gone here after the next fetch */
  for (const { remote } of [A, B]) {
    plain(remote, 'branch', '-D', 'side');
  }
  assert.ok(await both('fetch', 'origin'));
  assert.doesNotMatch(refsOf(B.repo), /refs\/remotes\/origin\/side /);
});

test('a push to it moves its branch as git moves it, and is rejected where git rejects it', async () => {
  /* behind the remote: rejected, and nothing changed */
  here('mine.md', 'mine\n');
  assert.equal(await both('push', 'origin', 'develop', 'develop', false), false);
  /* merged with what came in: pushed */
  assert.ok(await both('merge', 'origin/develop'));
  assert.ok(await both('push', 'origin', 'develop', 'develop', false));
  /* nothing to push: said, and nothing changed */
  assert.ok(await both('push', 'origin', 'develop', 'develop', false));
  /* a new branch, followed from then on */
  assert.ok(await both('branch', 'feature', ''));
  assert.ok(await both('pushNew', 'origin', 'feature'));
  assert.match(followed(B.repo), /feature origin\/feature/);
  /* to a branch of another name */
  assert.ok(await both('push', 'origin', 'develop', 'copy', false));
});

test('a lease holds only while the remote is what was last seen of it', async () => {
  here('again.md', 'again\n');
  assert.ok(await both('push', 'origin', 'develop', 'develop', true));
  /* somebody else pushed meanwhile, and it was not fetched: the lease is stale */
  elsewhere('late.md', 'late\n', 'late');
  for (const { other } of [A, B]) {
    plain(other, 'fetch', '--quiet', 'origin');
    plain(other, 'switch', '--quiet', 'develop');
    plain(other, 'reset', '--quiet', '--hard', 'origin/develop');
  }
  elsewhere('late-too.md', 'late\n');
  here('more.md', 'more\n');
  assert.equal(await both('push', 'origin', 'develop', 'develop', true), false);
  assert.equal(await both('push', 'origin', 'develop', 'develop', false), false);
});
