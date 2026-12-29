/* What the Tests view gathers at a level: the owners of a folder are the solutions below it (or, where it holds none,
   the projects), what each owner's service finds is listed together, a run's results are given to the tests they are of
   by their full names, a test no file says is listed once it ran, and Run Failed asks each owner to run only the tests
   of its own that failed. */
import type { KindName } from '../../../../../core/platform/shapes';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import { runOf, type Discovered, type Tested, type TestResult } from '../../../../libraries/library-rust/0.0.1/public';
import { isDocs, tests } from '../client/tests';
import { standIn } from '../../../../../../test/support/stand-in';

const { discover, ownersOf, projectsAt, resultsAt, runTests, tookAt } = tests;

const item = (id: string, kind: KindName, parent: Item | null): Item => ({ id, name: id, kind, parent });
const area = item('area', 'structure-area', null);
const meters = item('meters', 'code-rust-solution', area);
const crates = item('crates', 'structure-group', area);
const readings = item('readings', 'code-rust-project', crates);
const loose = item('loose', 'structure-group', null);
const cli = item('cli', 'code-rust-project', loose);
const service = item('service', 'code-rust-project', loose);

const PATH = 'crates/readings/Cargo.toml';
const FILE = 'crates/readings/src/lib.rs';
const SUMS = 'readings tests::sums';
const PEAKS = 'readings tests::peaks';
const DOCS = 'readings::doc crates/readings/src/lib.rs - total (line 5)';
const found = (name: string, line: number) => ({ fullName: `readings ${name}`, name, line, file: FILE });
const came = (name: string, outcome: TestResult['outcome']): TestResult => ({
  name,
  outcome,
  path: PATH,
  crate: 'readings',
});

const asked: Array<{ item: string; name: string; args: unknown }> = [];
const nothing = (): void => undefined;
const host = standIn<ToolHost>({
  hierarchy: {
    everyItem: () => [area, meters, crates, readings, loose, cli, service],
    byPath: () => undefined,
    byId: () => undefined,
  },
  problems: { report: nothing, failed: nothing },
  shell: { toast: nothing },
  service: {
    on: () => nothing,
    call: (of: Item, name: string, args: unknown) => {
      asked.push({ item: of.id, name, args });
      if (name === 'discover') {
        return Promise.resolve({
          crates:
            of.id === 'meters'
              ? [{ path: PATH, name: 'readings', tests: [found('tests::sums', 3), found('tests::peaks', 9)] }]
              : [],
        } satisfies Discovered);
      }
      const wanted = (args as { tests: string[] }).tests;
      const all = [came(SUMS, 'passed'), came(PEAKS, 'failed'), came(DOCS, 'passed')];
      const results = of.id !== 'meters' ? [] : wanted.length ? all.filter(one => wanted.includes(one.name)) : all;
      return Promise.resolve({
        ok: false,
        code: 101,
        diagnostics: [],
        tail: '',
        run: runOf(results, 40),
      } satisfies Tested);
    },
  },
});

test('a folder is owned by the solutions below it, or else by its projects', () => {
  const ids = (level: Item): string[] => ownersOf(host, level).map(one => one.item.id);
  assert.deepEqual(ids(area), ['meters']);
  assert.deepEqual(ids(loose), ['cli', 'service']);
  assert.deepEqual(
    ownersOf(host, readings).map(one => one.type),
    ['adp/code-rust-project'],
  );
});

test("the tests of the owners are found and run together, and Run Failed runs an owner's failed ones alone", async () => {
  const names = (): string[] => projectsAt(host, area).flatMap(one => one.tests.map(each => each.fullName));
  await discover(host, area);
  assert.deepEqual(names(), [SUMS, PEAKS]);
  assert.equal(resultsAt(host, area).get(SUMS)?.outcome, 'not run');
  await runTests(host, area, 'all');
  assert.deepEqual(
    [SUMS, PEAKS, DOCS].map(name => resultsAt(host, area).get(name)?.outcome),
    ['passed', 'failed', 'passed'],
  );
  assert.equal(tookAt(host, area), 40);
  /* the test of the documentation, which no file says, is listed with its crate now that it ran */
  assert.deepEqual(names(), [SUMS, PEAKS, DOCS]);
  const [crate] = projectsAt(host, area);
  assert.ok(crate);
  assert.deepEqual(
    crate.tests.map(one => isDocs(crate, one)),
    [false, false, true],
  );
  asked.length = 0;
  await runTests(host, area, 'failed');
  assert.deepEqual(
    asked.filter(one => one.name === 'test').map(one => [one.item, (one.args as { tests: string[] }).tests]),
    [['meters', [PEAKS]]],
  );
});
