/* What a page keeps of the runs of an item, whatever its language is: what is done now, what it came to, what goes to the
   Problems, and which item a program that ends was started for. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Item, ToolHost, ToolProblem } from '../../../../../core/client/portal/tool/kit';
import { standIn } from '../../../../../../test/support/stand-in';
import { doingOf, runRecord, type RunState } from '../client/runs';
import { countsOf, type Counted, type Diagnostic, type Result } from '../results';

const nothing = (): void => undefined;
const meter: Item = { id: 'meter', name: 'Meter', kind: 'data-query-sql', parent: null };
const source: Item = { id: 'source', name: 'meter.py', kind: 'source-python', parent: meter };

/* a page whose service answers what it is given, and what it was told */
function pageWith(answers: Record<string, unknown>) {
  const pushed = new Map<string, (body: unknown) => void>();
  const said: string[] = [];
  const opened: string[] = [];
  let problems: readonly ToolProblem[] = [];
  const failed: string[] = [];
  const host = standIn<ToolHost>({
    hierarchy: {
      byPath: (_: Item, path: string) => (path === 'meter.py' ? source : undefined),
      byId: (id: string) => (id === meter.id ? meter : undefined),
    },
    problems: {
      report: (_: Item, found: readonly ToolProblem[]) => {
        problems = found;
      },
      failed: (_: Item, message: string) => {
        failed.push(message);
      },
    },
    shell: {
      toast: (text: string) => {
        said.push(text);
      },
      openDoc: (item: Item, way: string) => {
        opened.push(`${item.name} as ${way}`);
      },
    },
    service: {
      on: (_: string, topic: string, hears: (body: unknown) => void) => {
        pushed.set(topic, hears);
        return nothing;
      },
      call: (_: Item, name: string) =>
        answers[name] instanceof Error ? Promise.reject(answers[name]) : Promise.resolve(answers[name]),
    },
  });
  return { host, pushed, said, opened, failed, problems: () => problems };
}
const recordOf = () =>
  runRecord<RunState, Diagnostic>({
    empty: { doing: null, running: null, command: null, tested: null, testing: null, built: null },
    exited: 'exited',
    program: 'The program',
    said: one => `${one.code}: ${one.message}`,
  });
const output = { key: 'one', label: 'One', again: nothing };

test('a build lists what is wrong in the Problems, each opening its file, and one that is refused is a failure of the item', async () => {
  const wrong: Diagnostic = { severity: 'error', code: 'E1', message: 'No such name', file: 'meter.py', line: 3 };
  const page = pageWith({ build: { ok: false, tail: '', diagnostics: [wrong] }, check: new Error('No compiler here') });
  const record = recordOf();
  const runs = record.runsOf(page.host, meter, 'adp/code');
  let changed = 0;
  const stop = record.watchRuns(() => changed++);
  assert.equal(await runs.make('build', {}, output), false);
  assert.deepEqual([record.stateOf(meter).doing, record.stateOf(meter).built], [null, false]);
  assert.equal(changed, 2, 'as it starts and as it ends');
  assert.deepEqual(
    page.problems().map(one => one.message),
    ['E1: No such name'],
  );
  page.problems()[0]?.select?.();
  assert.deepEqual(page.opened, ['meter.py as text']);
  stop();
  assert.equal(await runs.make('check', {}, output), false);
  assert.deepEqual(page.failed, ['No compiler here']);
  assert.equal(changed, 2, 'nothing is told of it once it was stopped');
});

test('a run of some tests keeps what the others came to, and each that failed opens where it failed', async () => {
  const ran = (...results: Result[]) => ({ ok: true, tail: '', diagnostics: [], run: countsOf(results) });
  const answers: Record<string, unknown> = {
    test: ran(
      { name: 'reads', outcome: 'passed' },
      { name: 'sums', outcome: 'failed', message: 'It is 3\nnot 4', place: 'meter.py:12' },
      { name: 'waits', outcome: 'failed' },
    ),
  };
  const page = pageWith(answers);
  const runs = recordOf().runsOf(page.host, meter, 'adp/code');
  const first = await runs.test<Counted<Result>>({ tests: [] }, output, countsOf);
  assert.deepEqual([first?.passed, first?.failed], [1, 2]);
  assert.deepEqual(
    page.problems().map(one => one.message),
    ['The test sums failed: It is 3', 'The test waits failed.'],
  );
  for (const one of page.problems()) {
    one.select?.();
  }
  assert.deepEqual(page.opened, ['meter.py as text', 'Meter as tests']);
  answers.test = ran({ name: 'sums', outcome: 'passed' });
  const second = await runs.test<Counted<Result>>({ tests: ['sums'] }, output, countsOf);
  assert.deepEqual([second?.passed, second?.failed], [2, 1]);
});

test('a program runs until the service says that it ended, for the item it was started for', async () => {
  const page = pageWith({ run: { run: 'r1', command: 'meter --now' } });
  const record = recordOf();
  const runs = record.runsOf(page.host, meter, 'adp/code');
  await runs.start({}, output, 'meter started.');
  assert.deepEqual([runs.now().running, runs.now().command], ['r1', 'meter --now']);
  assert.equal(doingOf(runs.now()), 'Running');
  const ended = page.pushed.get('exited');
  assert.ok(ended);
  ended({ run: 'another', code: 0 });
  assert.equal(runs.now().running, 'r1', 'a run of nobody here changes nothing');
  ended({ run: 'r1', code: 2 });
  assert.deepEqual([runs.now().running, runs.now().doing], [null, null]);
  assert.deepEqual(page.said, ['meter started.', 'Meter ended with exit code 2.']);
});
