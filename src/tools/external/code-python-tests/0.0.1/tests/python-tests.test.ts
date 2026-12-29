/* What the Tests view gathers at a level: the owners of a folder are the solutions below it (or, where it holds none,
   the projects), what each owner's service finds is listed together, a run's results are given to the tests they are of
   by their full names, a test that ran for several values is listed as its cases, and Run Failed asks each owner to run
   only the tests of its own that failed. */
import type { KindName } from '../../../../../core/platform/shapes';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import {
  runOf,
  type Discovered,
  type Tested,
  type TestResult,
} from '../../../../libraries/library-python/0.0.1/public';
import { tests } from '../client/tests';
import { standIn } from '../../../../../../test/support/stand-in';

const { discover, ownersOf, projectsAt, resultsAt, runTests, tookAt } = tests;

const item = (id: string, kind: KindName, parent: Item | null): Item => ({ id, name: id, kind, parent });
const area = item('area', 'structure-area', null);
const forecast = item('forecast', 'code-python-solution', area);
const packages = item('packages', 'structure-group', area);
const readings = item('readings', 'code-python-project', packages);
const loose = item('loose', 'structure-group', null);
const cli = item('cli', 'code-python-project', loose);
const service = item('service', 'code-python-project', loose);

const FILE = 'packages/readings/tests/test_readings.py';
const SUMS = `${FILE}::test_sums`;
const PEAKS = `${FILE}::TestPeaks::test_highest`;
const CASES = [`${SUMS}[one]`, `${SUMS}[two]`];
const found = (name: string, line: number) => ({ fullName: `${FILE}::${name}`, name, line, file: FILE });
const came = (name: string, outcome: TestResult['outcome']): TestResult => ({ name, outcome, ms: 20 });

const asked: Array<{ item: string; name: string; args: unknown }> = [];
const nothing = (): void => undefined;
const host = standIn<ToolHost>({
  hierarchy: {
    everyItem: () => [area, forecast, packages, readings, loose, cli, service],
    byPath: () => undefined,
    byId: () => undefined,
    onArrive: () => nothing,
  },
  problems: { report: nothing, failed: nothing },
  shell: { toast: nothing },
  service: {
    on: () => nothing,
    call: (of: Item, name: string, args: unknown) => {
      asked.push({ item: of.id, name, args });
      if (name === 'discover') {
        return Promise.resolve({
          projects:
            of.id === 'forecast'
              ? [
                  {
                    path: 'packages/readings',
                    name: 'readings',
                    tests: [found('test_sums', 3), found('TestPeaks::test_highest', 9)],
                  },
                ]
              : [],
        } satisfies Discovered);
      }
      const wanted = (args as { tests: string[] }).tests;
      const all = [...CASES.map(one => came(one, 'passed')), came(PEAKS, 'failed')];
      const results = of.id !== 'forecast' ? [] : wanted.length ? all.filter(one => wanted.includes(one.name)) : all;
      return Promise.resolve({ ok: false, code: 1, diagnostics: [], tail: '', run: runOf(results) } satisfies Tested);
    },
  },
});

test('a folder is owned by the solutions below it, or else by its projects', () => {
  const ids = (level: Item): string[] => ownersOf(host, level).map(one => one.item.id);
  assert.deepEqual(ids(area), ['forecast']);
  assert.deepEqual(ids(loose), ['cli', 'service']);
  assert.deepEqual(
    ownersOf(host, readings).map(one => one.type),
    ['adp/code-python-project'],
  );
});

test("the tests of the owners are found and run together, and Run Failed runs an owner's failed ones alone", async () => {
  const names = (): string[] => projectsAt(host, area).flatMap(one => one.tests.map(each => each.fullName));
  await discover(host, area);
  assert.deepEqual(names(), [SUMS, PEAKS]);
  assert.equal(resultsAt(host, area).get(SUMS)?.outcome, 'not run');
  await runTests(host, area, 'all');
  /* the test that ran for two values is its two cases now */
  assert.deepEqual([...names()].sort(), [PEAKS, ...CASES].sort());
  assert.deepEqual(
    [...CASES, PEAKS].map(name => resultsAt(host, area).get(name)?.outcome),
    ['passed', 'passed', 'failed'],
  );
  assert.equal(tookAt(host, area), 60);
  asked.length = 0;
  await runTests(host, area, 'failed');
  assert.deepEqual(
    asked.filter(one => one.name === 'test').map(one => [one.item, (one.args as { tests: string[] }).tests]),
    [['forecast', [PEAKS]]],
  );
});
