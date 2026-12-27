/* A file that is being written (spec 096, FR-014; spec 099, SC-004 and FR-018): a program that writes a file where it
   is empties it first and fills it a moment later. Read in that moment the file is empty, and what is made of an empty
   file is wrong. So a file that is empty and changed a moment ago is read again once the change has settled, and is
   empty only when it still is then. A file that is being emptied is empty before it says that it changed, so one that
   is empty with the moment of change it had when it held something is read again as well. */
// tag: timing
// tag: real git
import assert from 'node:assert/strict';
import { readFile, stat, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { Storage } from '../../src/core/storage';
import { filled, readFilled, type Clock, type Whole } from '../../src/core/service/workspace/filled';
import { cloneOfExamples, tempFolder } from './on-disk';
import { CODE, page, PASSWORD, program, SILENT } from './program';
import { soon } from './support';
import { nth } from '../../src/core/platform/present';

const TIMING = { settleMs: 100, longestMs: 1000 };
/* a clock a test moves: waiting is the time going on */
function clockAt(start: number): Clock & { waits: number[] } {
  let now = start;
  const waits: number[] = [];
  return {
    waits,
    now: () => now,
    wait: ms => {
      waits.push(ms);
      now += ms;
      return Promise.resolve();
    },
  };
}
/* a file as it is looked at each time, one after the other; the last one stays */
const looks = <T>(
  ...seen: Array<{ size: number; changedMs: number; read: T }>
): (() => Promise<(typeof seen)[number]>) => {
  let at = 0;
  return () => Promise.resolve(nth(seen, Math.min(at++, seen.length - 1)));
};

test('a file that holds something is taken as it is, however short ago it changed', async () => {
  const clock = clockAt(5000);
  assert.equal(await filled(looks({ size: 3, changedMs: 5000, read: 'abc' }), TIMING, clock), 'abc');
  assert.deepEqual(clock.waits, []);
});

test('a file that is empty and has been still for the time a change takes to settle is empty', async () => {
  const clock = clockAt(5000);
  assert.equal(await filled(looks({ size: 0, changedMs: 4900, read: '' }), TIMING, clock), '');
  assert.equal(await filled(looks({ size: 0, changedMs: 100, read: '' }), TIMING, clock), '');
  assert.deepEqual(clock.waits, []);
});

test('a file that was emptied a moment ago is looked at again when the change has settled, and is what it holds then', async () => {
  const clock = clockAt(5000);
  assert.equal(
    await filled(
      looks({ size: 0, changedMs: 4970, read: '' }, { size: 5, changedMs: 5010, read: 'whole' }),
      TIMING,
      clock,
    ),
    'whole',
  );
  /* it changed 30 ms ago, so the rest of the 100 ms is waited */
  assert.deepEqual(clock.waits, [70]);
});

test('a file that stays empty is empty once it has been still, and one that is emptied again and again is not waited for longer than a change is', async () => {
  const still = clockAt(5000);
  assert.equal(await filled(looks({ size: 0, changedMs: 4990, read: '' }), TIMING, still), '');
  assert.deepEqual(still.waits, [90]);
  /* emptied anew whenever it is looked at: 10 ms before each look */
  const busy = clockAt(5000);
  const again = (): Promise<{ size: number; changedMs: number; read: string }> =>
    Promise.resolve({ size: 0, changedMs: busy.now() - 10, read: '' });
  assert.equal(await filled(again, TIMING, busy), '');
  assert.ok(busy.now() - 5000 >= TIMING.longestMs && busy.now() - 5000 < TIMING.longestMs + TIMING.settleMs);
});

test('a file whose moment of change is well ahead of the clock, as on a drive of another computer, is taken as it is; one that changed in this very millisecond is waited for', async () => {
  const clock = clockAt(5000);
  assert.equal(await filled(looks({ size: 0, changedMs: 9000, read: '' }), TIMING, clock), '');
  assert.deepEqual(clock.waits, []);
  /* a file says when it changed more finely than the clock is read: a fraction ahead is now */
  assert.equal(
    await filled(
      looks({ size: 0, changedMs: 5000.4, read: '' }, { size: 2, changedMs: 5050, read: 'ok' }),
      TIMING,
      clock,
    ),
    'ok',
  );
  assert.deepEqual(clock.waits, [100]);
});

test('a file that is being emptied is empty before it says that it changed: found empty with the moment of change it had when it was last found holding something, however long ago that was, it is looked at again when a change has had the time to settle, and is what it holds then', async () => {
  const whole: Whole = new Map();
  const known = { whole, file: 'page.css' };
  const clock = clockAt(5000);
  /* whole since 400 ms */
  assert.equal(await filled(looks({ size: 5, changedMs: 4600, read: 'whole' }), TIMING, clock, known), 'whole');
  assert.deepEqual([clock.waits, whole.get('page.css')], [[], 4600]);
  /* emptied in this moment, which the file does not say yet, and filled 20 ms later */
  assert.equal(
    await filled(
      looks({ size: 0, changedMs: 4600, read: '' }, { size: 5, changedMs: 5020, read: 'again' }),
      TIMING,
      clock,
      known,
    ),
    'again',
  );
  assert.deepEqual([clock.waits, whole.get('page.css')], [[100], 5020]);
  /* one that says at the second look that it changed, and is filled at the third */
  clock.waits.length = 0;
  const from = clock.now();
  assert.equal(
    await filled(
      looks(
        { size: 0, changedMs: 5020, read: '' },
        { size: 0, changedMs: from + 90, read: '' },
        { size: 5, changedMs: from + 130, read: 'third' },
      ),
      TIMING,
      clock,
      known,
    ),
    'third',
  );
  assert.deepEqual(clock.waits, [100, 90]);
  /* another file that is empty and changed at that moment was never found holding something: it is empty */
  clock.waits.length = 0;
  assert.equal(
    await filled(looks({ size: 0, changedMs: from + 130, read: '' }), TIMING, clockAt(9000), {
      whole,
      file: 'other.css',
    }),
    '',
  );
  /* and so is a file nothing is remembered of */
  assert.equal(await filled(looks({ size: 0, changedMs: 4600, read: '' }), TIMING, clockAt(5000)), '');
});

test('a file that is found empty a second time, a change\u2019s time later and with the moment of change it had when it held something, is empty, and is no longer remembered as holding something; a moment of change that was not asked is not remembered', async () => {
  const whole: Whole = new Map([['notes.md', 4600]]);
  const known = { whole, file: 'notes.md' };
  const clock = clockAt(5000);
  assert.equal(await filled(looks({ size: 0, changedMs: 4600, read: '' }), TIMING, clock, known), '');
  assert.deepEqual([clock.waits, whole.has('notes.md')], [[100], false]);
  /* it is empty at once from then on */
  assert.equal(await filled(looks({ size: 0, changedMs: 4600, read: '' }), TIMING, clock, known), '');
  assert.deepEqual(clock.waits, [100]);
  /* a file that holds something and was not asked when it changed says 0: what is remembered of it stays */
  whole.set('notes.md', 4600);
  assert.equal(await filled(looks({ size: 3, changedMs: 0, read: 'abc' }), TIMING, clock, known), 'abc');
  assert.equal(whole.get('notes.md'), 4600);
});

test('the bytes of a real file: one that is emptied and filled a moment later is read whole, also where it does not say yet that it changed, and one that was left empty is read as empty at once', async () => {
  const folder = await tempFolder('filled');
  const file = join(folder, 'page.html');
  /* emptied now, and filled 30 ms later, as a program writes a file where it is */
  await writeFile(file, '');
  const fill = new Promise<void>(done => setTimeout(() => void writeFile(file, '<main></main>').then(done), 30));
  /* with a change that takes a second to settle, so that the test does not depend on how fast it is run */
  assert.equal(Buffer.from(await readFilled(file, { settleMs: 1000, longestMs: 3000 })).toString(), '<main></main>');
  await fill;
  /* The same, read in the moment the system is emptying it: the file is empty by then and says that it changed only
     when the system is done, so it is empty with the moment of change it had when it was whole. That moment is one a
     file can be given again as it was: a whole second. */
  const whole: Whole = new Map();
  const earlier = new Date(Math.floor(Date.now() / 1000) * 1000 - 5000);
  await utimes(file, earlier, earlier);
  assert.equal(
    Buffer.from(await readFilled(file, { settleMs: 1000, longestMs: 3000 }, undefined, whole)).toString(),
    '<main></main>',
  );
  assert.equal(whole.get(file), earlier.getTime());
  await writeFile(file, '');
  await utimes(file, earlier, earlier);
  assert.deepEqual([(await stat(file)).size, (await stat(file)).mtimeMs], [0, earlier.getTime()]);
  const again = new Promise<void>(done => setTimeout(() => void writeFile(file, '<main>2</main>').then(done), 30));
  assert.equal(
    Buffer.from(await readFilled(file, { settleMs: 1000, longestMs: 3000 }, undefined, whole)).toString(),
    '<main>2</main>',
  );
  await again;
  /* left empty a while ago */
  const empty = join(folder, 'empty.html');
  await writeFile(empty, '');
  await utimes(empty, earlier, earlier);
  const started = Date.now();
  assert.equal((await readFilled(empty, undefined, undefined, whole)).length, 0);
  assert.ok(Date.now() - started < 80, 'A file that was left empty is waited for.');
  /* and a file that is not there is not there */
  await assert.rejects(readFilled(join(folder, 'none.html')), /ENOENT/);
});

/* a page of somebody who is signed in on a program, with a clone of an example open; a change takes a second to settle
   there, so that the tests do not depend on how fast they are run */
async function opened(example: string) {
  const clone = await cloneOfExamples(example);
  const { workspace } = await program({
    watching: { watcher: SILENT, timing: { settleMs: 1000, longestMs: 3000, againMs: 2000 } },
  });
  const storage = new Storage(page(workspace).wire);
  await storage.identity.load();
  await storage.identity.createAccount('Dana Lee', 'dana@example.test', PASSWORD, CODE.text, false);
  await Promise.all([storage.catalogue.load(), storage.projects.load()]);
  const project = await storage.open((await storage.projects.add(clone.folder)).id);
  return { clone, workspace, project };
}

/* each with the item that is opened for it to be read: the level itself for its .adp */
for (const [what, example, path, item] of [
  ['the .adp of a level', 'atlas-platform', 'portal/.adp', 'portal'],
  [
    'a document its tool reads',
    'atlas-platform',
    'data-analysis/map-data/regions.geojson',
    'data-analysis/map-data/regions.geojson',
  ],
  ['a knowledge table', 'smart-charging-strategy', 'knowledge/risks.adp', 'knowledge/risks.adp'],
] as const) {
  test(`${what} that is being written where it is, emptied first and filled a moment later, is no error in that moment; left empty, it is one`, async () => {
    const { clone, workspace, project } = await opened(example);
    assert.ok(await project.solution.revealPath(item), item);
    const file = join(clone.folder, path);
    const was = await readFile(file, 'utf8');
    const errors = (): string[] =>
      project.status.problems.filter(problem => problem.paths.includes(path)).map(problem => problem.message);
    const told = async (): Promise<string[]> => {
      await workspace.opened.changed(project.info.id, [path]);
      await soon();
      return errors();
    };
    assert.deepEqual(await told(), []);
    /* emptied, and filled 300 ms later: the program looks at it in between */
    await writeFile(file, '');
    let filledAgain = new Promise<void>(done => setTimeout(() => void writeFile(file, was).then(done), 300));
    assert.deepEqual(await told(), [], `${path} was an error while it was being written.`);
    await filledAgain;
    /* The same, looked at while the system is emptying it: the file is empty and does not say yet that it changed, so
       it is empty with the moment of change it had when the program last read it. That moment is one a file can be
       given again as it was: a whole second. */
    const earlier = new Date(Math.floor(Date.now() / 1000) * 1000 - 5000);
    await utimes(file, earlier, earlier);
    assert.deepEqual(await told(), []);
    await writeFile(file, '');
    await utimes(file, earlier, earlier);
    filledAgain = new Promise<void>(done => setTimeout(() => void writeFile(file, was).then(done), 300));
    assert.deepEqual(await told(), [], `${path} was an error while it was being emptied.`);
    await filledAgain;
    /* and a file that is left empty is the error it was before */
    await writeFile(file, '');
    assert.ok((await told()).length >= 1, `${path} is no error when it is left empty.`);
    await writeFile(file, was);
    assert.deepEqual(await told(), []);
  });
}
