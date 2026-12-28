/* The size of a folder, counted when it is asked for (spec 101, research R12; T044): what its files take on disk and
   how many there are, in turns so that the program goes on answering, told how far it is, stopped on request and when
   its folder goes, kept by id until the program stops, and written to no file. A link is not followed, and a file with
   two names counts once. */
import assert from 'node:assert/strict';
import { link, lstat, mkdir, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { Sizes, type Size } from '../../src/core/service/workspace/admin/sizes';
import { tempFolder, write } from './on-disk';
import { nth } from '../../src/core/platform/present';

/* what a file takes on disk, as the system says it */
const taken = async (file: string): Promise<number> => {
  const about = await lstat(file);
  return about.blocks ? about.blocks * 512 : about.size;
};
const NOW = new Date('2026-12-05T10:00:00.000Z');

test('a folder is counted: what every file in it takes on disk, the folder of git with them, and how many files', async () => {
  const folder = await tempFolder('sizes-counted');
  await write(folder, {
    'readme.md': '# Shop\n',
    'src/core/main.ts': 'x'.repeat(5000),
    'src/core/deep/er/notes.md': 'notes\n',
    '.git/objects/ab/cdef': new Uint8Array(9000),
  });
  let bytes = 0;
  for (const file of ['readme.md', 'src/core/main.ts', 'src/core/deep/er/notes.md', '.git/objects/ab/cdef']) {
    bytes += await taken(join(folder, file));
  }
  const sizes = new Sizes({ now: () => NOW });
  const first = sizes.start('repo', folder);
  assert.deepEqual([first.state, first.bytes, first.files], ['counting', 0, 0]);
  const done = await sizes.ended('repo');
  assert.deepEqual(done, { state: 'done', bytes, files: 4, at: NOW.toISOString() });
  /* it stays in view under its id, and nothing was written beside what was counted */
  assert.deepEqual(sizes.all(), new Map([['repo', done]]));
  assert.deepEqual((await readdir(folder)).sort(), ['.git', 'readme.md', 'src']);
});

test('a link is not followed, and a file with two names counts once', async t => {
  const folder = await tempFolder('sizes-links');
  const outside = await tempFolder('sizes-links-outside');
  await write(outside, { 'large.bin': new Uint8Array(200_000) });
  await write(folder, { 'one.bin': new Uint8Array(20_000) });
  await link(join(folder, 'one.bin'), join(folder, 'again.bin'));
  try {
    await symlink(outside, join(folder, 'elsewhere'), 'junction');
  } catch {
    t.diagnostic('this system makes no link to a folder here: only the file with two names is counted');
  }
  const sizes = new Sizes({ now: () => NOW });
  sizes.start('repo', folder);
  const done = await sizes.ended('repo');
  const once = await taken(join(folder, 'one.bin'));
  /* the link itself is a file of the folder, which takes next to nothing; what it leads to is not counted */
  assert.ok(done.bytes >= once && done.bytes < once + 8192, `${done.bytes} bytes where one file takes ${once}`);
  assert.ok(done.files === 1 || done.files === 2, `${done.files} files`);
});

test('ten thousand files are counted within ten seconds, the program answers within half a second meanwhile, and it is told how far it is', async () => {
  const folder = await tempFolder('sizes-many');
  for (let at = 0; at < 100; at++) {
    await mkdir(join(folder, `d${at}`));
    await Promise.all(
      Array.from({ length: 100 }, (_, file) => writeFile(join(folder, `d${at}`, `f${file}.txt`), 'text\n')),
    );
  }
  const told: Size[] = [];
  const sizes = new Sizes({ told: (_id, size) => told.push(size), everyMs: 20 });
  /* how long the program was away from its other work at most: a timer that is due every few milliseconds */
  let [last, longest] = [performance.now(), 0];
  const beat = setInterval(() => {
    const now = performance.now();
    longest = Math.max(longest, now - last);
    last = now;
  }, 5);
  const started = performance.now();
  sizes.start('workspace', folder);
  const done = await sizes.ended('workspace');
  clearInterval(beat);
  const took = performance.now() - started;
  assert.equal(done.files, 10_000);
  assert.equal(done.state, 'done');
  assert.ok(took < 10_000, `it took ${Math.round(took)} ms`);
  assert.ok(longest < 500, `the program was away for ${Math.round(longest)} ms`);
  /* how far it is, more than once and never less than before, and at last that it is done */
  const counting = told.filter(size => size.state === 'counting');
  assert.ok(counting.length >= 2, `told ${counting.length} times how far it is`);
  assert.ok(counting.every((size, at) => at === 0 || size.files >= nth(counting, at - 1).files));
  assert.deepEqual(told.at(-1), done);
});

test('a count is stopped on request and when its folder goes, and counted again it starts anew', async () => {
  const folder = await tempFolder('sizes-stopped');
  for (let at = 0; at < 20; at++) {
    await mkdir(join(folder, `d${at}`));
    await Promise.all(
      Array.from({ length: 100 }, (_, file) => writeFile(join(folder, `d${at}`, `f${file}.txt`), 'text\n')),
    );
  }
  const sizes = new Sizes({ turn: 50 });
  sizes.start('one', folder);
  sizes.stop('one');
  const stopped = await sizes.ended('one');
  assert.equal(stopped.state, 'stopped');
  assert.ok(stopped.files < 2000, `${stopped.files} files were counted after it was stopped`);
  /* stopping what is not counted, or what was never asked for, is nothing */
  sizes.stop('one');
  sizes.stop('nobody');
  assert.equal(sizes.of('nobody'), undefined);

  sizes.start('one', folder);
  assert.deepEqual([sizes.of('one')?.state, sizes.of('one')?.files], ['counting', 0]);
  assert.deepEqual([(await sizes.ended('one')).state, sizes.of('one')?.files], ['done', 2000]);

  /* a folder that goes while it is counted: the count ends, and says that the folder is gone */
  sizes.start('one', folder);
  await rm(folder, { recursive: true, force: true });
  const gone = await sizes.ended('one');
  assert.ok(gone.state === 'gone' || gone.state === 'done', gone.state);
  sizes.start('never', join(folder, 'not-there'));
  assert.equal((await sizes.ended('never')).state, 'gone');
  /* what is deleted is no longer in view */
  sizes.forget('one');
  assert.equal(sizes.of('one'), undefined);
});
