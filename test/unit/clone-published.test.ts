/* The online version's clone brought to the version a page was published from (etalii.adp spec 105, T018, data-model.md,
   research R4 and R8), against the stand-in of GitHub behind the relay's own code: the first visit clones the published
   commit onto the visitor's branch `showcase`; a visit at the same version asks nothing of the network; a newer version
   is fetched and the visitor's commits and changes are put on it; a conflict leaves the visitor's branch as it was and
   says so; starting over drops everything; and the log deepens on demand. */
// tag: real git
import { nth, present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import git from 'isomorphic-git';
import http from 'isomorphic-git/http/node';
import {
  BRANCH,
  bringUp,
  deepen,
  recordOf,
  startOver,
  VISITOR,
  type Published,
} from '../../src/core/client/worker/published';
import { browserGit } from '../../src/core/git/browser';
import { gitIn } from './on-disk';
import { ORIGIN, relayed, type Relayed } from './relayed';

const ADDRESS = 'https://github.com/etalii-adp/etalii.adp.ide.plicea.git';
let source: string;
let into: string;
let served: Relayed;
const commits: string[] = [];
let p: Published;

const commitInSource = async (files: Record<string, string>, message: string): Promise<string> => {
  const run = gitIn(source);
  for (const [name, text] of Object.entries(files)) {
    await writeFile(join(source, name), text);
  }
  run('add', '.');
  run('-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', message);
  served.standIn.update();
  return run('rev-parse', 'HEAD').trim();
};
const inClone = (name: string) => readFile(join(p.dir, name), 'utf8');
const visitorCommits = async (files: Record<string, string>, message: string) => {
  for (const [name, text] of Object.entries(files)) {
    await writeFile(join(p.dir, name), text);
  }
  await p.git.add(p.dir, Object.keys(files));
  const file = join(into, 'message.txt');
  await writeFile(file, message + '\n');
  await p.git.commit(p.dir, file, false, Object.keys(files));
};

before(async () => {
  source = await mkdtemp(join(tmpdir(), 'clone-published-source-'));
  into = await mkdtemp(join(tmpdir(), 'clone-published-'));
  gitIn(source)('init', '--quiet', '--initial-branch=develop');
  served = await relayed(source);
  for (const n of [1, 2, 3]) {
    commits.push(await commitInSource({ 'notes.md': `version ${n}\n`, 'other.md': 'other\n' }, `version ${n}`));
  }
  const headers = { Origin: ORIGIN };
  const git = browserGit({ fs, http, address: ADDRESS, through: served.url, headers });
  p = {
    fs,
    http,
    address: ADDRESS,
    through: served.url,
    headers,
    git,
    dir: join(into, 'plicea'),
    record: join(into, 'settings', 'showcase.json'),
  };
});
after(async () => {
  await served.close();
  await rm(source, { recursive: true, force: true });
  await rm(into, { recursive: true, force: true });
});

test('the first visit clones the published commit onto the visitor’s branch, and a second asks nothing', async () => {
  const asked = served.standIn.requests.length;
  const first = await bringUp(p, nth(commits, 1));
  assert.equal(first.outcome, 'cloned');
  assert.deepEqual(first.record, { format: 1, published: commits[1], branch: BRANCH, deepest: commits[1] });
  assert.equal(await git.currentBranch({ fs, dir: p.dir }), BRANCH);
  assert.equal(await inClone('notes.md'), 'version 2\n');
  assert.equal(await git.getConfig({ fs, dir: p.dir, path: 'remote.origin.url' }), ADDRESS);
  assert.equal(await git.getConfig({ fs, dir: p.dir, path: 'user.name' }), VISITOR.name);
  assert.equal(served.standIn.requests.length - asked, 2);
  const again = served.standIn.requests.length;
  assert.equal((await bringUp(p, nth(commits, 1))).outcome, 'current');
  assert.equal(served.standIn.requests.length, again);
  assert.deepEqual(await recordOf(p), first.record);
});

test('a newer version is fetched, and the visitor’s commits and changes are put on it', async () => {
  await visitorCommits({ 'mine.md': 'mine\n' }, 'A note of my own');
  await writeFile(join(p.dir, 'other.md'), 'other, changed and not committed\n');
  const { outcome, record } = await bringUp(p, nth(commits, 2));
  assert.equal(outcome, 'updated');
  assert.equal(record.published, commits[2]);
  assert.ok(!record.differs);
  assert.equal(await git.currentBranch({ fs, dir: p.dir }), BRANCH);
  assert.equal(await inClone('notes.md'), 'version 3\n');
  assert.equal(await inClone('mine.md'), 'mine\n');
  assert.equal(await inClone('other.md'), 'other, changed and not committed\n');
  const log = await git.log({ fs, dir: p.dir, ref: BRANCH, depth: 2 });
  assert.equal(nth(log, 0).commit.message, 'A note of my own\n');
  assert.equal(nth(log, 0).commit.author.name, VISITOR.name);
  assert.equal(nth(log, 1).oid, commits[2]);
});

test('a version that conflicts with the visitor’s work leaves their branch as it was and says it differs', async () => {
  await visitorCommits({ 'notes.md': 'my version of the notes\n' }, 'My notes');
  const before = await git.resolveRef({ fs, dir: p.dir, ref: BRANCH });
  const newer = await commitInSource({ 'notes.md': 'version 4\n' }, 'version 4');
  const { outcome, record } = await bringUp(p, newer);
  assert.equal(outcome, 'differs');
  assert.equal(record.differs, true);
  assert.equal(record.published, commits[2]);
  assert.equal(await git.resolveRef({ fs, dir: p.dir, ref: BRANCH }), before);
  assert.equal(await git.currentBranch({ fs, dir: p.dir }), BRANCH);
  assert.equal(await inClone('notes.md'), 'my version of the notes\n');
  assert.equal(await inClone('other.md'), 'other, changed and not committed\n');
  assert.ok(!fs.existsSync(join(p.dir, '.git', 'CHERRY_PICK_HEAD')));

  /* starting over drops the visitor's work and clones the page's version */
  const fresh = await startOver(p, newer);
  assert.deepEqual(fresh, { format: 1, published: newer, branch: BRANCH, deepest: newer });
  assert.equal(await inClone('notes.md'), 'version 4\n');
  assert.equal(await inClone('other.md'), 'other\n');
  assert.ok(!fs.existsSync(join(p.dir, 'mine.md')));
});

test('the log deepens on demand, as far as the repository goes', async () => {
  const record = present(await recordOf(p), '(await recordOf(p))');
  const deeper = await deepen(p, record, 2);
  const log = await git.log({ fs, dir: p.dir, ref: record.published });
  assert.equal(log.length, 3);
  assert.equal(deeper.deepest, nth(log, 2).oid);
  const deepest = await deepen(p, deeper, 10);
  assert.equal(deepest.deepest, commits[0]);
  assert.equal((await git.log({ fs, dir: p.dir, ref: record.published })).length, 4);
});
