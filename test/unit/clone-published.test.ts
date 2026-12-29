/* The online version's clone brought to the version a page was published from (etalii.adp spec 105, T018, data-model.md,
   research R4 and R8), against the stand-in of GitHub behind the relay's own code: the first visit clones the published
   commit onto the visitor's branch `showcase`; a visit at the same version asks nothing of the network; a newer version
   is fetched and the visitor's commits and changes are put on it; what both changed stays the visitor's, and the rest is
   the publication's; an update that did not finish is taken up again; starting over drops everything; and the log deepens on demand. */
// tag: real git
import { nth, present } from '../../src/core/platform/present';
import { knownAs } from '../../src/core/platform/fields';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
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
let browser: ReturnType<typeof browserGit>;

const commitInSource = async (files: Record<string, string>, message: string): Promise<string> => {
  const run = gitIn(source);
  for (const [name, text] of Object.entries(files)) {
    await mkdir(dirname(join(source, name)), { recursive: true });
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
  await browser.add(p.dir, Object.keys(files));
  const file = join(into, 'message.txt');
  await writeFile(file, message + '\n');
  await browser.commit(p.dir, file, false, Object.keys(files));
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
  browser = browserGit({ fs, http, address: ADDRESS, through: served.url, headers });
  p = {
    fs,
    http,
    address: ADDRESS,
    through: served.url,
    headers,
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

test('what a version and the visitor both changed stays the visitor’s, and the rest of the version arrives', async () => {
  await visitorCommits({ 'notes.md': 'my version of the notes\n' }, 'My notes');
  await writeFile(join(p.dir, 'draft.md'), 'not told to git\n');
  await writeFile(join(p.dir, 'list.md'), 'mine\n');
  const newer = await commitInSource(
    { 'notes.md': 'version 4\n', 'list.md': 'theirs\n', 'examples/new/readme.md': 'a new example\n' },
    'version 4',
  );
  const { outcome, record } = await bringUp(p, newer);
  assert.equal(outcome, 'updated');
  assert.deepEqual(record, { format: 1, published: newer, branch: BRANCH, deepest: newer, differs: true });
  assert.equal(await inClone('examples/new/readme.md'), 'a new example\n');
  assert.equal(await inClone('notes.md'), 'my version of the notes\n');
  assert.equal(await inClone('mine.md'), 'mine\n');
  assert.equal(await inClone('other.md'), 'other, changed and not committed\n');
  assert.equal(await inClone('draft.md'), 'not told to git\n');
  assert.equal(await inClone('list.md'), 'mine\n');
  /* git itself finds the repository whole: the commits in their order, and only what was not committed as changed */
  const run = gitIn(p.dir);
  assert.equal(run('log', '--format=%s', '-3').trim(), 'My notes\nA note of my own\nversion 4');
  assert.equal(run('status', '--porcelain'), ' M list.md\n M other.md\n?? draft.md\n');
  assert.equal(run('symbolic-ref', 'HEAD').trim(), `refs/heads/${BRANCH}`);
  run('fsck', '--strict');

  /* the next version has nothing against the visitor's work, so nothing more is said of it */
  const last = await commitInSource({ 'examples/new/second.md': 'more of it\n' }, 'version 5');
  assert.deepEqual((await bringUp(p, last)).record, { format: 1, published: last, branch: BRANCH, deepest: last });
  assert.equal(await inClone('examples/new/second.md'), 'more of it\n');
  assert.equal(await inClone('list.md'), 'mine\n');

  /* starting over drops the visitor's work and clones the page's version */
  const fresh = await startOver(p, last);
  assert.deepEqual(fresh, { format: 1, published: last, branch: BRANCH, deepest: last });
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
  assert.equal((await git.log({ fs, dir: p.dir, ref: record.published })).length, 5);
});

test('an update that did not finish is taken up again, and its files are not the visitor’s changes', async () => {
  const from = present(await recordOf(p), 'the record').published;
  await visitorCommits({ 'mine.md': 'mine again\n' }, 'Mine again');
  await writeFile(join(p.dir, 'other.md'), 'other, set aside\n');
  const half = await commitInSource(
    { 'notes.md': 'version 6\n', 'list.md': 'list 6\n', 'examples/half/a.md': 'a 6\n' },
    'version 6',
  );
  /* as an update of before left it: the version fetched, the visitor's change put aside in a patch and taken back, and
     some files of the version written and in the index, one written only, and the rest as they were */
  await git.fetch({
    fs,
    http,
    dir: p.dir,
    url: p.through,
    headers: p.headers ?? {},
    ref: half,
    depth: 1,
    singleBranch: true,
  });
  await writeFile(`${p.record}.patch`, await browser.patch(p.dir, ['other.md']));
  await writeFile(join(p.dir, 'other.md'), 'other\n');
  await mkdir(join(p.dir, 'examples/half'), { recursive: true });
  await writeFile(join(p.dir, 'notes.md'), 'version 6\n');
  await writeFile(join(p.dir, 'examples/half/a.md'), 'a 6\n');
  await browser.add(p.dir, ['notes.md']);
  assert.equal((await recordOf(p))?.published, from);

  const newest = await commitInSource(
    { 'notes.md': 'version 7\n', 'examples/half/a.md': 'a 7\n', 'examples/half/b.md': 'b 7\n' },
    'version 7',
  );
  const { record } = await bringUp(p, newest);
  assert.deepEqual(record, { format: 1, published: newest, branch: BRANCH, deepest: newest });
  assert.equal(await inClone('notes.md'), 'version 7\n');
  assert.equal(await inClone('list.md'), 'list 6\n');
  assert.equal(await inClone('examples/half/a.md'), 'a 7\n');
  assert.equal(await inClone('examples/half/b.md'), 'b 7\n');
  assert.equal(await inClone('mine.md'), 'mine again\n');
  assert.equal(await inClone('other.md'), 'other, set aside\n');
  assert.ok(!fs.existsSync(`${p.record}.patch`));
  assert.equal(gitIn(p.dir)('status', '--porcelain'), ' M other.md\n');
});

test('an update that breaks off at any write is finished by the next', async () => {
  await visitorCommits({ 'list.md': 'my list\n' }, 'My list');
  await writeFile(join(p.dir, 'draft.md'), 'a draft\n');
  const files = Object.fromEntries(['a', 'b', 'c'].map(name => [`examples/later/${name}.md`, `${name}\n`]));
  let left = 0;
  const promises = new Proxy(fs.promises, {
    get(of, name: keyof typeof fs.promises) {
      const call = of[name] as (...given: unknown[]) => unknown;
      return name !== 'writeFile'
        ? call
        : (...given: unknown[]) => (left-- > 0 ? call(...given) : Promise.reject(new Error('the browser closed')));
    },
  });
  const breaks = { ...p, fs: knownAs<Published['fs']>({ ...fs, promises }) };
  let broke = 0;
  for (let writes = 1; writes < 60; writes += 3) {
    const newer = await commitInSource({ ...files, 'notes.md': `after ${writes}\n` }, `after ${writes}`);
    left = writes;
    const done = await bringUp(breaks, newer).then(
      () => true,
      () => false,
    );
    broke += done ? 0 : 1;
    const { record } = await bringUp(p, newer);
    assert.equal(record.published, newer);
    assert.ok(!record.differs, `nothing is said to differ after ${writes} writes`);
    assert.equal(await inClone('notes.md'), `after ${writes}\n`);
    assert.equal(await inClone('examples/later/c.md'), 'c\n');
    assert.equal(await inClone('list.md'), 'my list\n');
    assert.equal(gitIn(p.dir)('status', '--porcelain'), ' M other.md\n?? draft.md\n');
  }
  assert.ok(broke > 3, `${broke} updates broke off`);
});
