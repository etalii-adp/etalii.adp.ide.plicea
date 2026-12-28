/* The one unknown of etalii.adp spec 105 (task T003, research R4): isomorphic-git, as the page runs it, clones
   Plicea's repository at the commit a page was published from, given by its id and not by a branch, one commit deep,
   through the relay's own code; later it fetches a newer commit by its id, and deepens the log on demand. The
   repository is served by the stand-in of GitHub (test/support/git-stand-in.mjs), which hands out commits by id as
   GitHub does. */
// tag: real git
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import git from 'isomorphic-git';
import http from 'isomorphic-git/http/node';
import { ORIGIN, relayed, type Relayed } from './relayed';
import { gitIn } from './on-disk';
import { nth } from '../../src/core/platform/present';

let source: string;
let commits: string[];
let served: Relayed;
const headers = { Origin: ORIGIN };

before(async () => {
  source = await mkdtemp(join(tmpdir(), 'clone-by-commit-source-'));
  const run = gitIn(source);
  run('init', '--quiet', '--initial-branch=develop');
  commits = [];
  for (const n of [1, 2, 3]) {
    await writeFile(join(source, 'notes.md'), `version ${n}\n`);
    run('add', '.');
    run('commit', '--quiet', '-m', `version ${n}`);
    commits.push(run('rev-parse', 'HEAD').trim());
  }
  served = await relayed(source);
});
after(async () => {
  await served.close();
  await rm(source, { recursive: true, force: true });
});

const fresh = () => mkdtemp(join(tmpdir(), 'clone-by-commit-'));

test('a commit that is not the tip of a branch is cloned by its id, one commit deep, in two requests', async () => {
  const dir = await fresh();
  const asked = served.standIn.requests.length;
  await git.clone({ fs, http, dir, url: served.url, ref: commits[1], depth: 1, singleBranch: true, headers });
  assert.equal(served.standIn.requests.length - asked, 2);
  assert.equal(await git.resolveRef({ fs, dir, ref: 'HEAD' }), commits[1]);
  assert.equal(fs.readFileSync(join(dir, 'notes.md'), 'utf8'), 'version 2\n');
  const log = await git.log({ fs, dir });
  assert.deepEqual(
    log.map(entry => entry.oid),
    [commits[1]],
  );
  await rm(dir, { recursive: true, force: true });
});

/* The log deepens to a depth counted from the commit shown, not by `relative`: what git's server answers to a relative
   deepening of a history with two shallow ends differs between git 2.43 and 2.56, and GitHub's version is not ours to
   know. */
test('a newer commit is fetched by its id, and the log deepens on demand', async () => {
  const dir = await fresh();
  await git.clone({ fs, http, dir, url: served.url, ref: commits[1], depth: 1, singleBranch: true, headers });
  await git.fetch({
    fs,
    http,
    dir,
    url: served.url,
    ref: commits[2],
    depth: 1,
    singleBranch: true,
    headers,
    tags: false,
  });
  const newer = await git.readCommit({ fs, dir, oid: nth(commits, 2) });
  assert.equal(newer.commit.message, 'version 3\n');
  await git.checkout({ fs, dir, ref: commits[2], force: true });
  assert.equal(fs.readFileSync(join(dir, 'notes.md'), 'utf8'), 'version 3\n');
  await git.fetch({
    fs,
    http,
    dir,
    url: served.url,
    ref: commits[2],
    depth: 3,
    singleBranch: true,
    headers,
    tags: false,
  });
  const log = await git.log({ fs, dir, ref: commits[2] });
  assert.deepEqual(
    log.map(entry => entry.oid),
    [commits[2], commits[1], commits[0]],
  );
  await rm(dir, { recursive: true, force: true });
});

test('a commit the repository does not hold is refused, and an unreachable GitHub fails the clone', async () => {
  const dir = await fresh();
  await assert.rejects(
    git.clone({
      fs,
      http,
      dir,
      url: served.url,
      ref: '0123456789abcdef0123456789abcdef01234567',
      depth: 1,
      singleBranch: true,
      headers,
    }),
  );
  await rm(dir, { recursive: true, force: true });
  const again = await fresh();
  served.standIn.block(true);
  try {
    await assert.rejects(
      git.clone({ fs, http, dir: again, url: served.url, ref: commits[2], depth: 1, singleBranch: true, headers }),
      (error: Error & { data?: { statusCode?: number } }) => error.data?.statusCode === 502,
    );
  } finally {
    served.standIn.block(false);
    await rm(again, { recursive: true, force: true });
  }
});
