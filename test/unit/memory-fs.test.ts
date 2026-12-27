/* The worker's file system in memory (etalii.adp spec 109, T020, research R6): every call fs.ts makes of lightning-fs
   works on its backend in memory, two of them hold nothing of each other, and the browser's git works on one as on
   the browser's database. That it does so in a worker of a browser as well was shown once (record.md of the spec). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { memoryFs } from '../../src/core/client/worker/memory-fs';
import { browserGit } from '../../src/core/git/browser';
import { installLocks } from './locks';
import { leading } from '../../src/core/platform/present';

process.env.TZ = 'UTC';
installLocks();

test('every call the file system makes works in memory', async () => {
  const told: string[] = [];
  const fs = memoryFs((path, gone) => told.push((gone ? '-' : '+') + path)).promises;
  await fs.mkdir('/a/b', { recursive: true });
  await fs.mkdir('/a/c', { mode: 0o755 });
  await fs.writeFile('/a/b/text.md', 'one\n');
  await fs.writeFile('/a/b/bytes.bin', new Uint8Array([0, 255]), { mode: 0o644 });
  await fs.appendFile('/a/b/text.md', 'two\n');
  assert.equal(await fs.readFile('/a/b/text.md', 'utf8'), 'one\ntwo\n');
  assert.deepEqual([...((await fs.readFile('/a/b/bytes.bin')) as Uint8Array)], [0, 255]);
  assert.deepEqual(await fs.readdir('/a/b'), ['bytes.bin', 'text.md']);
  assert.deepEqual(
    (await fs.readdir('/a', { withFileTypes: true })).map(entry => [entry.name, entry.isDirectory()]),
    [
      ['b', true],
      ['c', true],
    ],
  );
  await fs.symlink('/a/b', '/a/link');
  assert.equal(await fs.readlink('/a/link'), '/a/b');
  assert.equal(await fs.realpath('/a/link/text.md'), '/a/b/text.md');
  assert.ok((await fs.lstat('/a/link')).isSymbolicLink());
  assert.ok((await fs.stat('/a/link')).isDirectory());
  await fs.access('/a/b/text.md');
  await fs.chmod('/a/b/text.md', 0o755);
  await fs.copyFile('/a/b/text.md', '/a/c/copy.md');
  await fs.rename('/a/c/copy.md', '/a/c/moved.md');
  await fs.cp('/a/b', '/a/d', { recursive: true });
  assert.equal(await fs.readFile('/a/d/text.md', 'utf8'), 'one\ntwo\n');
  await fs.unlink('/a/c/moved.md');
  await fs.rmdir('/a/c');
  await fs.rm('/a/d', { recursive: true });
  await fs.rm('/a/nothing', { force: true });
  await fs.flush();
  assert.deepEqual(await fs.readdir('/a'), ['b', 'link']);
  assert.ok(told.includes('+/a/b/text.md') && told.includes('-/a/c'));
});

test('two file systems in memory hold nothing of each other', async () => {
  const [one, other] = [memoryFs().promises, memoryFs().promises];
  await one.writeFile('/only-here.md', 'x');
  await assert.rejects(other.readFile('/only-here.md', 'utf8'), (error: { code?: string }) => error.code === 'ENOENT');
});

test("the browser's git makes a repository and commits in memory", async () => {
  const fs = memoryFs();
  const git = browserGit({
    fs,
    address: 'https://example.test/none.git',
    identity: { name: 'A Visitor', email: 'visitor@example.test' },
    now: () => new Date('2026-02-01T09:00:00Z'),
  });
  await fs.promises.mkdir('/shop');
  await git.init('/shop', 'develop');
  await fs.promises.writeFile('/shop/notes.md', 'one\n');
  await fs.promises.writeFile('/message.txt', 'First\n');
  await git.add('/shop', ['notes.md']);
  await git.commit('/shop', '/message.txt', false, ['notes.md']);
  const [commit] = leading(await git.log('/shop', 10, 0, '', ''), 1);
  assert.equal(commit.message, 'First');
  assert.equal(commit.author, 'A Visitor');
  assert.equal(await git.headBranch('/shop'), 'develop');
  assert.deepEqual((await git.status('/shop', '')).changed, []);
  /* the same sources at the same time give the same commit, in Node as in a worker of a browser, where this was run
     once and gave this id: what the examples' archive relies on */
  assert.equal(commit.hash, '47b26634a5f34b4301d4a1630298d05fe1cd250b');
});
