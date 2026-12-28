/* The tree of the Tests view: projects by their names, the files or what else a language groups by under them, and the
   tests, each group with the worst of what is in it, and with Failed only nothing but what failed and what it is in. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Item } from '../../../../../core/client/portal/tool/kit';
import type { FoundProject, Test, TestLanguage } from '../client/language';
import type { Came } from '../client/levels';
import { rowsOf, tookOf } from '../client/opened';

const item: Item = { id: 'solution', name: 'Solution', kind: 'data-query-sql', parent: null };
const language: TestLanguage<Test, never> = {
  owners: [],
  discover: () => Promise.resolve([]),
  held: () => [],
  stateOf: () => ({ doing: null, running: null, command: null, tested: null, testing: null, built: null }),
  watchRuns: () => () => undefined,
  run: () => Promise.resolve(),
  labelOf: one => one.fullName,
  none: '',
};
const project = (name: string, tests: Test[]): FoundProject<Test> => ({
  path: `${name}/file`,
  name,
  tests,
  owner: { item, type: 'adp/code' },
});
const PROJECTS = [
  project('web', [{ fullName: 'opens', file: 'web/tests/page.test' }]),
  project('api', [
    { fullName: 'reads', file: 'api/tests/read.test' },
    { fullName: 'sums', file: 'api/tests/sum.test' },
    { fullName: 'waits', file: 'api/tests/sum.test', skip: 'not on Windows' },
  ]),
];
const CAME = new Map<string, Came<never>>([
  ['reads', { outcome: 'passed', ms: 3, results: [] }],
  ['sums', { outcome: 'failed', ms: 4, results: [] }],
  ['waits', { outcome: 'skipped', ms: 0, results: [] }],
]);
const drawn = (onlyFailed: boolean, of = language): string[] =>
  rowsOf(of, PROJECTS, CAME, onlyFailed).rows.map(
    one => `${one.kind} ${one.label}${one.dim ? ` (${one.dim})` : ''}: ${one.came.outcome}`,
  );

test('each project shows its files and their tests, with the worst of what they came to', () => {
  assert.deepEqual(drawn(false), [
    'project api: failed',
    'group read.test (api/tests): passed',
    'test reads: passed',
    'group sum.test (api/tests): failed',
    'test sums: failed',
    'test waits (not on Windows): skipped',
    'project web: not run',
    'group page.test (web/tests): not run',
    'test opens: not run',
  ]);
  assert.deepEqual(rowsOf(language, PROJECTS, CAME, false).counts, {
    passed: 1,
    failed: 1,
    skipped: 1,
    'not run': 1,
    running: 0,
  });
});

test('Failed only shows what failed and what it is in, and counts all the same', () => {
  assert.deepEqual(drawn(true), ['project api: failed', 'group sum.test (api/tests): failed', 'test sums: failed']);
  assert.equal(rowsOf(language, PROJECTS, CAME, true).counts.passed, 1);
});

test('a language says what its tests are grouped by', () => {
  const byName = { ...language, groupOf: () => ({ label: 'All', dim: '' }) };
  assert.deepEqual(drawn(true, byName), ['project api: failed', 'group All: failed', 'test sums: failed']);
});

test('how long something took is said in milliseconds, and in seconds from one second on', () => {
  assert.deepEqual([4.4, 999, 1000, 12_345].map(tookOf), ['4 ms', '999 ms', '1.0 s', '12 s']);
});
