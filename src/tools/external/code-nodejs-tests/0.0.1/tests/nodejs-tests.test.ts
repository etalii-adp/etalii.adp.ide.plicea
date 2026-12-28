/* What the Tests view gathers at a level: the owners of a folder are the solutions below it (or, where it holds none,
   the projects), what each owner's service finds is listed together, a run's results are given to the tests they are
   of by their full names, and Run Failed asks each owner to run only the tests of its own that failed. */
import type { KindName } from '../../../../../core/platform/shapes';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import type { Discovered, Tested } from '../../../../libraries/library-nodejs/0.0.1/public';
import { tests } from '../client/tests';
import { standIn } from '../../../../../../test/support/stand-in';

const { discover, ownersOf, resultsAt, runTests } = tests;

const item = (id: string, kind: KindName, parent: Item | null): Item => ({ id, name: id, kind, parent });
const area = item('area', 'structure-area', null);
const outages = item('outages', 'code-nodejs-solution', area);
const packages = item('packages', 'structure-group', area);
const library = item('library', 'code-nodejs-project', packages);
const loose = item('loose', 'structure-group', null);
const web = item('web', 'code-nodejs-project', loose);
const api = item('api', 'code-nodejs-project', loose);

const found = (suite: string, name: string, line: number) => ({
  fullName: `${suite} > ${name}`,
  suites: [suite],
  name,
  line,
  file: 'packages/outage-tests/src/summary.test.ts',
});

const asked: Array<{ item: string; name: string; args: unknown }> = [];
const host = standIn<ToolHost>({
  hierarchy: {
    everyItem: () => [area, outages, packages, library, loose, web, api],
    byPath: () => undefined,
    byId: () => undefined,
  },
  problems: {
    report: () => {
      /* not needed here */
    },
    failed: () => {
      /* not needed here */
    },
  },
  shell: {
    toast: () => {
      /* not needed here */
    },
    openDoc: () => {
      /* not needed here */
    },
  },
  service: {
    on: () => () => {
      /* not needed here */
    },
    call: (of: Item, name: string, args: unknown) => {
      asked.push({ item: of.id, name, args });
      if (name === 'discover') {
        return Promise.resolve({
          packages:
            of.id === 'outages'
              ? [
                  {
                    path: 'packages/outage-tests/package.json',
                    name: '@atlas/outage-tests',
                    tests: [found('summarize', 'sums the minutes', 3), found('summarize', 'lists the worst first', 9)],
                  },
                ]
              : [],
        } satisfies Discovered);
      }
      const wanted = (args as { tests: string[] }).tests;
      const all = [
        { name: 'summarize > sums the minutes', outcome: 'passed' as const, ms: 2 },
        { name: 'summarize > lists the worst first', outcome: 'failed' as const, ms: 3, message: 'Expected 3' },
      ];
      const results = of.id !== 'outages' ? [] : wanted.length ? all.filter(one => wanted.includes(one.name)) : all;
      return Promise.resolve({
        ok: false,
        code: 1,
        diagnostics: [],
        tail: '',
        run: { results, passed: 0, failed: 0, skipped: 0 },
      } satisfies Tested);
    },
  },
});

test('a folder is owned by the solutions below it, or else by its projects', () => {
  assert.deepEqual(
    ownersOf(host, area).map(one => one.item.id),
    ['outages'],
  );
  assert.deepEqual(
    ownersOf(host, loose).map(one => one.item.id),
    ['web', 'api'],
  );
  assert.deepEqual(
    ownersOf(host, library).map(one => one.type),
    ['adp/code-nodejs-project'],
  );
});

test("the tests of the owners are found and run together, and Run Failed runs an owner's failed ones alone", async () => {
  const now = await discover(host, area);
  assert.deepEqual(
    now.projects.flatMap(one => one.tests.map(test => test.fullName)),
    ['summarize > sums the minutes', 'summarize > lists the worst first'],
  );
  assert.equal(resultsAt(host, area).get('summarize > sums the minutes')?.outcome, 'not run');
  await runTests(host, area, 'all');
  const came = resultsAt(host, area);
  assert.equal(came.get('summarize > sums the minutes')?.outcome, 'passed');
  assert.equal(came.get('summarize > lists the worst first')?.outcome, 'failed');
  asked.length = 0;
  await runTests(host, area, 'failed');
  assert.deepEqual(
    asked.filter(one => one.name === 'test').map(one => [one.item, (one.args as { tests: string[] }).tests]),
    [['outages', ['summarize > lists the worst first']]],
  );
});
