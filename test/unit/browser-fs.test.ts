/* The file system of the online version's clone (etalii.adp spec 105, T010, research R3): lightning-fs, kept in memory here
   in place of IndexedDB, answers what the program asks of `node:fs/promises`, tells of every write, and is a file
   system isomorphic-git works on. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import LightningFS from '@isomorphic-git/lightning-fs';
import git from 'isomorphic-git';
import { browserFs, normal, type Written } from '../../src/core/client/worker/fs';
import { installLocks } from './locks';
import { insideOf } from '../support/stand-in';

installLocks();
let made = 0;
function fresh(written?: Written) {
  return browserFs(`test-${made++}`, {
    written,
    db: new (insideOf<{ MemoryBackend: new () => unknown }>(LightningFS).MemoryBackend)(),
  }).promises;
}
const code = (error: unknown) => (error as { code?: string }).code;

test('a path is kept as lightning-fs keeps it', () => {
  assert.equal(normal('/a/./b//c/'), '/a/b/c');
  assert.equal(normal('/a/b/../c'), '/a/c');
  assert.equal(normal('a\\b'), '/a/b');
  assert.equal(normal('/'), '/');
});

test('files are written and read as text or bytes, and folders made at any depth', async () => {
  const fs = fresh();
  await fs.mkdir('/plicea/examples/atlas', { recursive: true });
  await fs.mkdir('/plicea/examples/atlas', { recursive: true });
  await fs.writeFile('/plicea/examples/atlas/project.adp', 'kind: project\n');
  await fs.writeFile('/plicea/logo.bin', new Uint8Array([0, 1, 2, 255]));
  assert.equal(await fs.readFile('/plicea/examples/atlas/project.adp', 'utf8'), 'kind: project\n');
  assert.equal(await fs.readFile('/plicea/examples/atlas/project.adp', { encoding: 'utf8' }), 'kind: project\n');
  assert.deepEqual([...((await fs.readFile('/plicea/logo.bin')) as Uint8Array)], [0, 1, 2, 255]);
  await fs.appendFile('/plicea/log.txt', 'one\n');
  await fs.appendFile('/plicea/log.txt', 'two\n');
  assert.equal(await fs.readFile('/plicea/log.txt', 'utf8'), 'one\ntwo\n');
  await assert.rejects(fs.mkdir('/plicea/log.txt', { recursive: true }), (e: unknown) => code(e) === 'EEXIST');
  await assert.rejects(fs.mkdir('/a/b'), (e: unknown) => code(e) === 'ENOENT');
  await assert.rejects(fs.readFile('/nothing', 'utf8'), (e: unknown) => code(e) === 'ENOENT');
});

test('a folder lists its entries in order, with their types where asked', async () => {
  const fs = fresh();
  await fs.mkdir('/r/sub', { recursive: true });
  await fs.writeFile('/r/b.md', 'b');
  await fs.writeFile('/r/a.md', 'a');
  await fs.symlink('a.md', '/r/link');
  assert.deepEqual(await fs.readdir('/r'), ['a.md', 'b.md', 'link', 'sub']);
  const entries = await fs.readdir('/r', { withFileTypes: true });
  assert.deepEqual(
    entries.map(entry => [entry.name, entry.isFile(), entry.isDirectory(), entry.isSymbolicLink(), entry.parentPath]),
    [
      ['a.md', true, false, false, '/r'],
      ['b.md', true, false, false, '/r'],
      ['link', false, false, true, '/r'],
      ['sub', false, true, false, '/r'],
    ],
  );
});

test('the Stats the program reads', async () => {
  const fs = fresh();
  const before = Date.now();
  await fs.writeFile('/notes.md', 'four');
  const stats = await fs.stat('/notes.md');
  assert.equal(stats.size, 4);
  assert.ok(stats.isFile() && !stats.isDirectory() && !stats.isSymbolicLink());
  assert.ok(stats.mtimeMs >= before - 1000);
  assert.equal(stats.mtime.getTime(), stats.mtimeMs);
  assert.ok((await fs.stat('/')).isDirectory());
  await fs.symlink('/notes.md', '/link');
  assert.ok((await fs.lstat('/link')).isSymbolicLink());
  assert.ok((await fs.stat('/link')).isFile());
  assert.equal(await fs.readlink('/link'), '/notes.md');
  await fs.access('/notes.md');
  await assert.rejects(fs.access('/none'), (e: unknown) => code(e) === 'ENOENT');
});

test('a real path follows links in any part of it', async () => {
  const fs = fresh();
  await fs.mkdir('/plicea/examples/atlas', { recursive: true });
  await fs.symlink('/plicea/examples', '/ex');
  await fs.symlink('atlas', '/plicea/examples/here');
  assert.equal(await fs.realpath('/ex/here/'), '/plicea/examples/atlas');
  assert.equal(await fs.realpath('/plicea/./examples'), '/plicea/examples');
  await assert.rejects(fs.realpath('/ex/none'), (e: unknown) => code(e) === 'ENOENT');
});

test('rm takes a folder with all in it, force takes nothing quietly, and a folder is refused without recursive', async () => {
  const fs = fresh();
  await fs.mkdir('/t/a/b', { recursive: true });
  await fs.writeFile('/t/a/b/x', 'x');
  await fs.writeFile('/t/y', 'y');
  await assert.rejects(fs.rm('/t'), (e: unknown) => code(e) === 'EISDIR');
  await fs.rm('/t', { recursive: true });
  assert.deepEqual(await fs.readdir('/'), []);
  await fs.rm('/t', { force: true });
  await assert.rejects(fs.rm('/t'), (e: unknown) => code(e) === 'ENOENT');
  await fs.mkdir('/full');
  await fs.writeFile('/full/f', '');
  await assert.rejects(fs.rmdir('/full'), (e: unknown) => code(e) === 'ENOTEMPTY');
});

test('cp copies a folder with all in it, copyFile and rename a file', async () => {
  const fs = fresh();
  await fs.mkdir('/from/deep', { recursive: true });
  await fs.writeFile('/from/deep/a.md', 'a');
  await fs.writeFile('/from/b.bin', new Uint8Array([9]));
  await fs.cp('/from', '/to/here', { recursive: true });
  assert.equal(await fs.readFile('/to/here/deep/a.md', 'utf8'), 'a');
  assert.deepEqual([...((await fs.readFile('/to/here/b.bin')) as Uint8Array)], [9]);
  await assert.rejects(fs.cp('/from', '/else'), (e: unknown) => code(e) === 'EISDIR');
  await fs.copyFile('/from/deep/a.md', '/c.md');
  assert.equal(await fs.readFile('/c.md', 'utf8'), 'a');
  await fs.rename('/c.md', '/d.md');
  assert.deepEqual((await fs.readdir('/')).sort(), ['d.md', 'from', 'to']);
});

test('every change is told, with whether the path is gone', async () => {
  const seen: string[] = [];
  const fs = fresh((path, gone) => seen.push(`${gone ? '-' : '+'}${path}`));
  await fs.mkdir('/a/b', { recursive: true });
  await fs.writeFile('/a/b/f', 'f');
  await fs.appendFile('/a/b/f', 'g');
  await fs.rename('/a/b/f', '/a/g');
  await fs.copyFile('/a/g', '/a/h');
  await fs.chmod('/a/h', 0o755);
  await fs.rm('/a', { recursive: true });
  assert.deepEqual(seen, [
    '+/a',
    '+/a/b',
    '+/a/b/f',
    '+/a/b/f',
    '-/a/b/f',
    '+/a/g',
    '+/a/h',
    '+/a/h',
    '-/a/b',
    '-/a/g',
    '-/a/h',
    '-/a',
  ]);
});

test('isomorphic-git works on it, and what it writes is told too', async () => {
  const seen = new Set<string>();
  const fs = fresh(path => seen.add(path));
  const dir = '/repo';
  await fs.mkdir(dir);
  await git.init({ fs: { promises: fs }, dir, defaultBranch: 'develop' });
  await fs.writeFile('/repo/notes.md', 'hello\n');
  await git.add({ fs: { promises: fs }, dir, filepath: 'notes.md' });
  const oid = await git.commit({
    fs: { promises: fs },
    dir,
    message: 'first',
    author: { name: 'A visitor', email: 'visitor@example.test', timestamp: 0, timezoneOffset: 0 },
  });
  assert.equal(await git.resolveRef({ fs: { promises: fs }, dir, ref: 'HEAD' }), oid);
  assert.deepEqual(await git.statusMatrix({ fs: { promises: fs }, dir }), [['notes.md', 1, 1, 1]]);
  assert.ok(seen.has('/repo/.git/refs/heads/develop'));
  assert.ok(seen.has('/repo/.git/index'));
});

test('it is told while the files are worked on, and once they were left alone for a moment', async () => {
  const told: boolean[] = [];
  const fs = browserFs(`test-${made++}`, {
    db: new (insideOf<{ MemoryBackend: new () => unknown }>(LightningFS).MemoryBackend)(),
    working: now => void told.push(now),
  }).promises;
  await fs.mkdir('/a');
  await fs.writeFile('/a/one.txt', 'one');
  assert.equal(await fs.readFile('/a/one.txt', 'utf8'), 'one');
  assert.deepEqual(told, [true], 'worked on, and not left alone between two calls');
  await new Promise(after => setTimeout(after, 400));
  assert.deepEqual(told, [true, false]);
  await assert.rejects(fs.readFile('/a/none.txt'));
  await new Promise(after => setTimeout(after, 400));
  assert.deepEqual(told, [true, false, true, false], 'a call that fails is over too');
});

test('a new file is numbered without looking at every file there is, and no two have one number', async () => {
  // @ts-expect-error lightning-fs has no types for its parts
  const { default: CacheFS } = (await import('@isomorphic-git/lightning-fs/src/CacheFS.js')) as {
    default: { prototype: { autoinc: () => number } };
  };
  const { autoinc } = CacheFS.prototype;
  let walks = 0;
  CacheFS.prototype.autoinc = function (this: unknown) {
    walks++;
    return autoinc.call(this as never);
  };
  try {
    const fs = fresh();
    await fs.mkdir('/r');
    for (let n = 0; n < 50; n++) {
      await fs.writeFile(`/r/${n}`, 'a');
    }
    await fs.unlink('/r/49');
    await fs.writeFile('/r/new', 'b');
    const numbers = await Promise.all((await fs.readdir('/r')).map(async name => (await fs.stat(`/r/${name}`)).ino));
    assert.equal(new Set(numbers).size, 50);
    assert.equal(walks, 1);
  } finally {
    CacheFS.prototype.autoinc = autoinc;
  }
});
