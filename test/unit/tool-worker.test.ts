/* The work a tool does beside the service (etalii.adp spec 124, contracts/tool-worker.md): a tool asks its own worker or
   that of a tool it needs, one ask at a time for each tool in a project; an ask can be ended, a worker that fails or
   takes too long is ended with a sentence, and one nobody asks anything is let go. The program runs the package's
   worker.js in a thread, and the online version borrows a worker from a page, and another where that page goes. */
import { present } from '../../src/core/platform/present';
import '../support/with-test-tools';
import { installLocks } from './locks';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mock, test } from 'node:test';
import { packageTool } from '../../scripts/tool-package.mjs';
import { lender, type LendAsked } from '../../src/core/service/backends/worker/lent';
import { packageRefused, type ToolPackage } from '../../src/core/loader/package-said';
import { setWithLoaded, setWithout, type Statements } from '../../src/core/loader/tool-sets';
import { provideTools, userTools, type ToolWorking } from '../../src/core/loader/set';
import type { StartWorker, WorkAnswered, WorkAsked, WorkerHeard } from '../../src/core/platform/service/tool-work';
import { GIVEN } from '../../src/core/service/workspace/tools/tools-given';
import {
  endWorkersIn,
  endWorkersOf,
  linesOpen,
  offerToolWorkers,
  workersFor,
} from '../../src/core/service/workspace/tools/tool-workers';
import { threads } from '../../src/service/tool-threads';
import { named, refused } from './support';
import { page, until, withNotes } from '../support/stores';
import { standIn } from '../support/stand-in';

/* a set that says a tool that needs another, whose worker is one of the program's */
installLocks();
const TESTS = userTools();
const withWorkers = (workers: Record<string, ToolWorking>): void => {
  provideTools({ ...GIVEN, user: { ...TESTS, workers: { ...TESTS.workers, ...workers } } });
};
const library = (key = 'a-library@1'): Record<string, ToolWorking> => ({
  'a-tool': { asks: ['a-tool', 'a-library'] },
  'a-library': { asks: ['a-library'], source: { tool: 'a-library', key, packaged: 'a-library@1/worker.js' } },
  another: { asks: ['another'], source: { tool: 'another', key: 'another@1', packaged: 'another@1/worker.js' } },
});
/* workers that answer when the test says so, in the order they were started */
interface Stand {
  readonly heard: WorkerHeard;
  readonly posted: WorkAsked[];
  ended: boolean;
}
function stand(): { readonly workers: Stand[]; readonly start: StartWorker } {
  const workers: Stand[] = [];
  return {
    workers,
    start: (_source, heard) => {
      const one: Stand = { heard, posted: [], ended: false };
      workers.push(one);
      return Promise.resolve({
        post: word => {
          one.posted.push(word);
        },
        end: () => {
          one.ended = true;
        },
      });
    },
  };
}
const settled = () => new Promise(done => setImmediate(done));
const answer = (one: Stand | undefined, at: number, value: unknown): void => {
  present(one, 'one').heard.answered({
    id: present(present(one, 'one').posted[at], 'one.posted[at]').id,
    answer: value,
  });
};

test('a call asks the worker of its tool, from the source here, and keeps it for the next', async () => {
  const { project } = await page(await withNotes());
  const notes = named(project, 'Readings');
  const first = await project.tools.call<{ text: string; asked: number }>(notes.id, 'work', { text: 'one' });
  assert.equal(first.text, 'ONE');
  const second = await project.tools.call<{ text: string; asked: number }>(notes.id, 'work', { text: 'two' });
  assert.equal(second.asked, first.asked + 1);
  const failed = await refused(project.tools.call(notes.id, 'work', { text: 'three', fails: true }));
  assert.equal(failed.message, 'The work of test-note failed: three went wrong');
  const slow = await refused(project.tools.call(notes.id, 'work', { text: 'four', waitMs: 3000, timeoutMs: 20 }));
  assert.match(slow.message, /^The work of test-note took longer than/);
});

test('one ask runs at a time for a tool in a project, and other projects do not wait for it', async () => {
  withWorkers(library());
  const { workers, start } = stand();
  offerToolWorkers(start);
  const one = workersFor('a-tool', 'one');
  const first = one.ask('a-library', 1);
  const second = one.ask('a-library', 2);
  const elsewhere = workersFor('a-tool', 'two').ask('a-library', 3);
  await settled();
  assert.equal(workers.length, 2);
  assert.deepEqual(
    workers.map(each => each.posted.map(word => word.request)),
    [[1], [3]],
  );
  answer(workers[1], 0, 'three');
  assert.equal(await elsewhere, 'three');
  answer(workers[0], 0, 'one');
  assert.equal(await first, 'one');
  await settled();
  assert.deepEqual(
    present(workers[0], 'workers[0]').posted.map(word => word.request),
    [1, 2],
  );
  answer(workers[0], 1, 'two');
  assert.equal(await second, 'two');
  endWorkersIn('one');
  assert.deepEqual(
    workers.map(each => each.ended),
    [true, false],
  );
  endWorkersIn('two');
  assert.equal(present(workers[1], 'workers[1]').ended, true);
});

test('an ask ended before it began never runs, and the answer of one that runs is dropped', async () => {
  withWorkers(library());
  const { workers, start } = stand();
  offerToolWorkers(start);
  const { ask } = workersFor('a-tool', 'project');
  const [runs, waits] = [new AbortController(), new AbortController()];
  const first = ask('a-library', 1, { signal: runs.signal });
  const second = ask('a-library', 2, { signal: waits.signal });
  const third = ask('a-library', 3);
  await settled();
  waits.abort();
  runs.abort();
  await assert.rejects(first, { name: 'AbortError' });
  await assert.rejects(second, { name: 'AbortError' });
  await assert.rejects(ask('a-library', 4, { signal: runs.signal }), { name: 'AbortError' });
  /* what runs is let finish before the next */
  assert.deepEqual(
    present(workers[0], 'workers[0]').posted.map(word => word.request),
    [1],
  );
  answer(workers[0], 0, 'dropped');
  await settled();
  assert.deepEqual(
    present(workers[0], 'workers[0]').posted.map(word => word.request),
    [1, 3],
  );
  answer(workers[0], 1, 'three');
  assert.equal(await third, 'three');
  assert.equal(workers.length, 1);
  endWorkersIn('project');
});

test('a worker that fails, passes its time or cannot start is refused with a sentence, and the next ask starts a new one', async () => {
  withWorkers(library());
  const { workers, start } = stand();
  let starts = 0;
  offerToolWorkers((...given) => (++starts === 1 ? Promise.reject(new Error('no code')) : start(...given)));
  const { ask } = workersFor('a-tool', 'project');
  assert.equal((await refused(ask('a-library', 0))).message, 'The worker of a-library could not be started: no code');
  const first = refused(ask('a-library', 1));
  const second = refused(ask('a-library', 2, { timeoutMs: 20 }));
  const third = ask('a-library', 3);
  await settled();
  present(workers[0], 'workers[0]').heard.failed('it broke');
  assert.equal((await first).message, 'The work of a-library failed: it broke');
  assert.match((await second).message, /^The work of a-library took longer than .* and was stopped\.$/);
  await settled();
  assert.deepEqual(
    workers.map(each => each.ended),
    [true, true, false],
  );
  /* what an ended worker still says is not taken for the answer of the next */
  present(workers[1], 'workers[1]').heard.answered({
    id: present(present(workers[2], 'workers[2]').posted[0], 'workers[2].posted[0]').id,
    answer: 'late',
  });
  answer(workers[2], 0, 'three');
  assert.equal(await third, 'three');
  endWorkersIn('project');
});

test('a tool asks itself and the tools it needs, and no other', async () => {
  withWorkers(library());
  offerToolWorkers(stand().start);
  const before = linesOpen();
  const { ask } = workersFor('a-tool', 'project');
  assert.match((await refused(ask('another', 1))).message, /a-tool may not ask the worker of another/);
  assert.match((await refused(ask('a-tool', 1))).message, /a-tool has no worker here/);
  assert.match((await refused(workersFor('nothing', 'project').ask('a-library', 1))).message, /may not ask/);
  assert.equal(linesOpen(), before);
});

test('a worker nobody asks anything for five minutes is ended, and one whose version is unloaded at once', async () => {
  withWorkers(library());
  const { workers, start } = stand();
  offerToolWorkers(start);
  const { ask } = workersFor('a-tool', 'project');
  const before = linesOpen();
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const first = ask('a-library', 1);
    await settled();
    answer(workers[0], 0, 'one');
    await first;
    mock.timers.tick(4 * 60_000);
    const second = ask('a-library', 2);
    await settled();
    answer(workers[0], 1, 'two');
    await second;
    mock.timers.tick(4 * 60_000);
    assert.equal(present(workers[0], 'workers[0]').ended, false);
    mock.timers.tick(60_000);
    assert.equal(present(workers[0], 'workers[0]').ended, true);
    assert.equal(linesOpen(), before);
  } finally {
    mock.timers.reset();
  }
  const last = refused(ask('a-library', 3));
  await settled();
  endWorkersOf('a-library@1');
  assert.equal((await last).message, 'This version of the tool was unloaded.');
  assert.equal(present(workers[1], 'workers[1]').ended, true);
  assert.equal(linesOpen(), before);
});

test('a loaded version brings its own worker, and a tool that is switched off has none', () => {
  const said = { tool: 'test-note', version: '0.2.0', plicea: 'dev' };
  const loaded = {
    package: said,
    shared: standIn<Statements['shared'][number]>({ kind: TESTS.kinds.find(kind => kind.called === 'test-note') }),
    worker: { tool: 'test-note', key: 'test-note@0.2.0@here#1', file: '/tools/worker.js' },
  };
  const statements = { shared: [loaded.shared], served: [] };
  const next = setWithLoaded(TESTS, statements, [loaded]);
  assert.equal(TESTS.workers?.['test-note']?.source?.key, 'test-note@0.0.1');
  assert.equal(next.workers?.['test-note']?.source?.key, 'test-note@0.2.0@here#1');
  assert.equal(setWithout(next, statements, new Set(['test-note'])).workers?.['test-note'], undefined);
});

test('a package holds the work as one file of its own, which the program runs in a thread', async () => {
  const out = await mkdtemp(join(tmpdir(), 'tool-worker-'));
  try {
    const into = await packageTool(join('test', 'support', 'tools', 'test-note'), '0.2.0', out);
    const said = JSON.parse(await readFile(join(into, 'tool.json'), 'utf8')) as ToolPackage;
    assert.equal(said.worker, 'worker.js');
    assert.equal(packageRefused(said), '');
    assert.match(packageRefused({ ...said, worker: '../worker.js' }), /"worker"/);
    const code = await readFile(join(into, 'worker.js'));
    assert.doesNotMatch(code.toString('utf8'), /__pliceaModules|^import\b|\bexport\b/m);
    /* a tool without work has a package as before */
    const none = await packageTool(join('test', 'support', 'tools', 'test-folder-note'), '0.2.0', out);
    assert.equal((JSON.parse(await readFile(join(none, 'tool.json'), 'utf8')) as ToolPackage).worker, undefined);

    const asked: string[] = [];
    offerToolWorkers(
      threads(path => {
        asked.push(path);
        return path === 'tools/packages/a-library@1/worker.js' ? { body: code } : undefined;
      }),
    );
    withWorkers(library());
    const { ask } = workersFor('a-tool', 'project');
    assert.deepEqual(asked, []);
    assert.deepEqual(await ask('a-library', { text: 'one' }), { text: 'ONE', asked: 1 });
    assert.deepEqual(await ask('a-library', { text: 'two' }), { text: 'TWO', asked: 2 });
    assert.equal(asked.length, 1);
    const failed = await refused(ask('a-library', { text: 'three', fails: true }));
    assert.equal(failed.message, 'The work of a-library failed: three went wrong');
    /* a new worker, which counts anew */
    assert.deepEqual(await ask('a-library', { text: 'four' }), { text: 'FOUR', asked: 1 });
    assert.match((await refused(ask('a-library', () => 1))).message, /could not be asked for/);
    assert.deepEqual(await ask('a-library', { text: 'five' }), { text: 'FIVE', asked: 2 });
    assert.match(
      (await refused(workersFor('another', 'project').ask('another', 1))).message,
      /could not be started: this Plicea has not its code/,
    );
    /* and a version that was loaded, from its own file */
    withWorkers({
      'a-library': { asks: ['a-library'], source: { tool: 'a-library', key: 'its', file: join(into, 'worker.js') } },
    });
    assert.deepEqual(await workersFor('a-library', 'project').ask('a-library', { text: 'x' }), { text: 'X', asked: 1 });
    endWorkersIn('project');
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});

/* a page of the online version that lends workers, each answering what it was asked with the page's name */
function lending(name: string) {
  const { port1: control, port2: theirs } = new MessageChannel();
  const asked: LendAsked[] = [];
  const ports: MessagePort[] = [];
  let silent = false;
  let leave = (): void => undefined;
  const left = new Promise<void>(done => {
    leave = done;
  });
  control.onmessage = async event => {
    const word = event.data as LendAsked;
    asked.push(word);
    if ('lend' in word && name !== 'gone') {
      await new Promise<void>(held => {
        void navigator.locks.request(word.lock, async () => {
          held();
          await left;
        });
      });
      const { port1, port2 } = new MessageChannel();
      ports.push(port1);
      port1.onmessage = given => {
        if (!silent) {
          const { id, request } = given.data as WorkAsked;
          port1.postMessage({ id, answer: `${name}: ${String(request)}` } satisfies WorkAnswered);
        }
      };
      control.postMessage({ lent: word.lend, port: port2 }, [port2]);
    }
  };
  return {
    theirs,
    asked,
    quiet: () => (silent = true),
    /* the page is closed, which the browser says by freeing its locks */
    leave: () => {
      leave();
    },
    close: () => {
      leave();
      control.close();
      theirs.close();
      for (const port of ports) {
        port.close();
      }
    },
  };
}

test('the online version borrows a worker from a page, and asks another once that page goes', async () => {
  withWorkers(library());
  const borrows = lender('https://plicea.example/');
  offerToolWorkers(borrows.start);
  const connected = (one: ReturnType<typeof lending>) => {
    one.theirs.onmessage = event => {
      assert.ok(borrows.heard(event.data));
    };
    borrows.page(one.theirs);
  };
  const { ask } = workersFor('a-tool', 'project');
  /* no page is there yet: the ask waits for one */
  const first = ask('a-library', 1);
  const one = lending('one');
  const two = lending('two');
  try {
    connected(one);
    assert.equal(await first, 'one: 1');
    const lent = one.asked[0];
    assert.ok(lent && 'lend' in lent);
    assert.equal(lent.url, 'https://plicea.example/tools/packages/a-library@1/worker.js');
    one.quiet();
    const second = ask('a-library', 2);
    await settled();
    connected(two);
    one.leave();
    assert.equal(await second, 'two: 2');
    /* one that goes in the middle of the ask that was asked again takes it with it */
    endWorkersIn('project');
    await until(() => two.asked.some(word => 'endLent' in word), 'the page was not told to end its worker');
    assert.equal(borrows.heard({ connect: 1 }), false);
  } finally {
    one.close();
    two.close();
  }
});

test('a page that does not answer is passed over for another', { timeout: 20_000 }, async () => {
  withWorkers(library());
  const borrows = lender('https://plicea.example/');
  offerToolWorkers(borrows.start);
  const [there, gone] = [lending('there'), lending('gone')];
  try {
    there.theirs.onmessage = event => void borrows.heard(event.data);
    borrows.page(there.theirs);
    borrows.page(gone.theirs);
    assert.equal(await workersFor('a-tool', 'project').ask('a-library', 1), 'there: 1');
    assert.equal(gone.asked.length > 0, true);
    endWorkersIn('project');
  } finally {
    there.close();
    gone.close();
  }
});
