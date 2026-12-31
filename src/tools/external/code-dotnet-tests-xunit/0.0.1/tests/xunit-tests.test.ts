/* What the Tests view gathers at a level: the owners of a folder are the projects below it, what each project's service
   finds is listed together, a run's results are given to the tests they are of (a theory's cases together, the worst
   counting), and Run Failed asks each owner to run only the tests of its own that failed. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import type { Discovered, Tested } from '../../../../libraries/library-dotnet/0.0.1/public';
import { tests } from '../client/tests';
import { standIn } from '../../../../../../test/support/stand-in';

const { discover, ownersOf, resultsAt, runTests } = tests;

const item = (id: string, kind: string, parent: Item | null): Item => standIn<Item>({ id, name: id, kind, parent });
const folder = item('tests-folder', 'group', null);
const grid = item('grid', 'code-dotnet-project', folder);
const app = item('app', 'code-dotnet-project', folder);
const elsewhere = item('elsewhere', 'code-dotnet-project', null);

const found = (name: string, method: string) => ({
  fullName: `Atlas.${name}Tests.${method}`,
  namespace: 'Atlas',
  className: `${name}Tests`,
  method,
  kind: 'fact' as const,
  cases: [],
  line: 1,
  file: `${name}Tests.cs`,
});

const asked: Array<{ item: string; name: string; args: unknown }> = [];
const host = standIn<ToolHost>({
  hierarchy: { everyItem: () => [folder, grid, app, elsewhere], byPath: () => undefined, byId: () => undefined },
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
  /* the .NET settings say Release */
  settings: {
    setting: (tool: string, key: string) =>
      tool === 'library-dotnet' && key === 'configuration' ? 'Release' : undefined,
  },
  service: {
    on: () => () => {
      /* not needed here */
    },
    call: (of: Item, name: string, args: unknown) => {
      asked.push({ item: of.id, name, args });
      if (name === 'discover') {
        return Promise.resolve({
          projects:
            of.id === 'grid'
              ? [
                  {
                    path: 'Grid.Tests.csproj',
                    name: 'Grid.Tests',
                    tests: [found('Grid', 'Adds'), found('Grid', 'Splits')],
                  },
                ]
              : [],
        } satisfies Discovered);
      }
      const wanted = (args as { tests: string[] }).tests;
      const all = [
        { name: 'Atlas.GridTests.Adds', outcome: 'passed' as const, ms: 4 },
        { name: 'Atlas.GridTests.Splits(parts: 2)', outcome: 'passed' as const, ms: 2 },
        { name: 'Atlas.GridTests.Splits(parts: 3)', outcome: 'failed' as const, ms: 3, message: 'Expected 3' },
      ];
      const results =
        of.id !== 'grid' ? [] : wanted.length ? all.filter(one => wanted.some(name => one.name.startsWith(name))) : all;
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

test('a folder is owned by the projects below it, and their tests are found and run together', async () => {
  assert.deepEqual(
    ownersOf(host, folder).map(one => one.item.id),
    ['grid', 'app'],
  );
  assert.deepEqual(
    ownersOf(host, grid).map(one => one.type),
    ['adp/code-dotnet-project'],
  );
  const now = await discover(host, folder);
  assert.deepEqual(
    now.projects.flatMap(one => one.tests.map(test => test.fullName)),
    ['Atlas.GridTests.Adds', 'Atlas.GridTests.Splits'],
  );
  assert.equal(resultsAt(host, folder).get('Atlas.GridTests.Adds')?.outcome, 'not run');
  await runTests(host, folder, 'all');
  const came = resultsAt(host, folder);
  assert.equal(came.get('Atlas.GridTests.Adds')?.outcome, 'passed');
  assert.equal(came.get('Atlas.GridTests.Splits')?.outcome, 'failed');
  assert.equal(came.get('Atlas.GridTests.Splits')?.results.length, 2);
  asked.length = 0;
  await runTests(host, folder, 'failed');
  assert.deepEqual(
    asked.filter(one => one.name === 'test').map(one => (one.args as { configuration: string }).configuration),
    ['Release'],
    'tests are run in the default build type of the .NET settings',
  );
  assert.deepEqual(
    asked.filter(one => one.name === 'test').map(one => [one.item, (one.args as { tests: string[] }).tests]),
    [['grid', ['Atlas.GridTests.Splits']]],
  );
});
