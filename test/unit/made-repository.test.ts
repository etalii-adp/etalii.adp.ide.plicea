/* A repository made from given commits (etalii.adp spec 109, research R7): git itself reads what `makeRepository`
   wrote, on disk, and finds a sound repository whose working files are as committed, whose branches, tags and remote
   are as given, and whose remote is a repository of its own. The same commits give the same ids, on disk and in
   memory, however often they are made. */
// tag: real git
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { memoryFs } from '../../src/core/client/worker/memory-fs';
import type { RunnerFs } from '../../src/core/git/browser/file-system';
import { installLocks } from './locks';
import { makeRepository, type Made, type MadeCommit } from '../../src/core/git/browser/made';

process.env.TZ = 'UTC';
installLocks();
const top = mkdtempSync(join(tmpdir(), 'made-repository-'));
after(() => rmSync(top, { recursive: true, force: true }));
const plain = (dir: string, ...args: string[]): string =>
  execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const start = Date.parse('2026-03-02T08:00:00Z') / 1000;
let step = 0;
function commit(id: string, parents: string[], files: Record<string, string | null>, name = 'Sam Rivera'): MadeCommit {
  return {
    id,
    parents,
    message: `The commit ${id}`,
    name,
    email: `${name.toLowerCase().replace(' ', '.')}@example.test`,
    at: start + 3600 * step++,
    files: new Map(Object.entries(files).map(([path, text]) => [path, text === null ? null : bytes(text)])),
  };
}
function made(remoteFolder: string): Made {
  step = 0;
  return {
    commits: [
      commit('first', [], { 'README.md': '# Atlas\n', 'examples/atlas/notes.md': 'one\n', 'old.txt': 'gone soon\n' }),
      commit('second', ['first'], { 'examples/atlas/notes.md': 'one\ntwo\n', 'old.txt': null }, 'Priya Nair'),
      commit('side', ['first'], { 'examples/atlas/deep/er/file.yaml': 'a: 1\n' }, 'Jonas Weber'),
      commit('merged', ['second', 'side'], {}),
      commit('theirs', ['merged'], { 'examples/atlas/theirs.md': 'theirs\n' }, 'Mei Tanaka'),
      commit('mine', ['merged'], { 'examples/atlas/mine.md': 'mine\n' }),
    ],
    head: 'develop',
    branches: { develop: 'mine', 'features/side': 'side' },
    tags: { 'v0.1.0': 'second' },
    remote: { name: 'origin', folder: remoteFolder, branches: { develop: 'theirs', 'features/side': 'side' } },
    follows: { develop: 'develop' },
  };
}

test('git reads the repository that was made, and its remote', async () => {
  const [repo, remote] = [join(top, 'one', 'repo'), join(top, 'one', 'remote.git')];
  const ids = await makeRepository(fs as unknown as RunnerFs, repo, made(remote));

  assert.equal(plain(repo, 'fsck', '--strict', '--no-dangling'), '');
  assert.equal(plain(remote, 'fsck', '--strict', '--no-dangling'), '');
  assert.equal(plain(repo, 'status', '--porcelain'), '', 'the files are as committed');
  assert.equal(plain(repo, 'rev-parse', '--abbrev-ref', 'HEAD'), 'develop');
  assert.equal(plain(repo, 'rev-parse', 'HEAD'), ids.mine);
  assert.equal(plain(repo, 'rev-parse', 'origin/develop'), ids.theirs);
  assert.equal(plain(repo, 'rev-parse', 'v0.1.0'), ids.second);
  assert.equal(plain(repo, 'rev-parse', '--abbrev-ref', 'develop@{upstream}'), 'origin/develop');
  assert.equal(plain(repo, 'rev-list', '--left-right', '--count', 'develop...origin/develop'), '1\t1');
  assert.equal(
    plain(repo, 'log', '-1', '--format=%an <%ae> %at %s', ids.second),
    `Priya Nair <priya.nair@example.test> ${Date.parse('2026-03-02T09:00:00Z') / 1000} The commit second`,
  );
  assert.equal(plain(repo, 'rev-list', '--parents', '-1', ids.merged), `${ids.merged} ${ids.second} ${ids.side}`);
  assert.deepEqual(plain(repo, 'ls-tree', '-r', '--name-only', 'HEAD').split('\n'), [
    'README.md',
    'examples/atlas/deep/er/file.yaml',
    'examples/atlas/mine.md',
    'examples/atlas/notes.md',
  ]);
  assert.equal(plain(repo, 'show', 'HEAD:examples/atlas/notes.md'), 'one\ntwo');
  assert.equal(fs.readFileSync(join(repo, 'examples/atlas/notes.md'), 'utf8'), 'one\ntwo\n');
  assert.equal(fs.existsSync(join(repo, 'old.txt')), false);

  /* the remote is a repository of its own: git fetches from it and finds nothing new */
  assert.equal(plain(remote, 'rev-parse', 'develop'), ids.theirs);
  assert.equal(plain(remote, 'rev-parse', 'v0.1.0'), ids.second);
  plain(repo, 'fetch', '--quiet', 'origin');
  assert.equal(plain(repo, 'rev-parse', 'origin/develop'), ids.theirs);
  assert.equal(plain(repo, 'status', '--porcelain'), '');
});

test('the same commits give the same ids, on disk and in memory', async () => {
  const again = await makeRepository(
    fs as unknown as RunnerFs,
    join(top, 'two', 'repo'),
    made(join(top, 'two', 'remote.git')),
  );
  const first = { ...again };
  const memory = memoryFs();
  const inMemory = await makeRepository(memory as unknown as RunnerFs, '/plicea', made('/remotes/atlas.git'));
  assert.deepEqual(inMemory, first);
  assert.equal(plain(join(top, 'one', 'repo'), 'rev-parse', 'HEAD'), first.mine);
  /* and the index has the same bytes wherever it was written */
  const onDisk = fs.readFileSync(join(top, 'two', 'repo', '.git', 'index'));
  const kept = (await memory.promises.readFile('/plicea/.git/index')) as Uint8Array;
  assert.deepEqual(Buffer.from(kept), onDisk);
});

test('a commit that follows one not given before it is refused', async () => {
  const wrong = made(join(top, 'three', 'remote.git'));
  wrong.commits.reverse();
  await assert.rejects(
    makeRepository(fs as unknown as RunnerFs, join(top, 'three', 'repo'), wrong),
    /not given before it/,
  );
});
