/* A package.json read and changed as npm leaves it: what is read of it with where each part is written, that a change
   is written as npm writes the file (its indentation and line endings stay), and what is wrong in a file. The tests of a
   TypeScript file, the diagnostics of a build by tsc and the results of a run in JUnit's form are read as Node.js and
   tsc say them. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addWorkspace,
  diagnosticsOf,
  isTestFile,
  namePatternOf,
  packageNameOf,
  readPackageJson,
  removeDependency,
  removeScript,
  removeWorkspace,
  resultsOfJunit,
  setDependency,
  setField,
  setScript,
  testsInSource,
  workspaceTakes,
} from '../public';

const SOLUTION = `{
    "name": "atlas-outages",
    "version": "0.9.0",
    "private": true,
    "type": "module",
    "workspaces": [
        "packages/*"
    ],
    "scripts": {
        "build": "tsc -b",
        "test": "node --test"
    },
    "devDependencies": {
        "typescript": "^5.7.2"
    }
}
`;

test('a package.json is read with the line each part is written on', () => {
  const read = readPackageJson(SOLUTION);
  assert.equal(read.read, true);
  assert.equal(read.name, 'atlas-outages');
  assert.equal(read.version, '0.9.0');
  assert.equal(read.private, true);
  assert.equal(read.type, 'module');
  assert.deepEqual(read.workspaces, [{ path: 'packages/*', line: 7 }]);
  assert.deepEqual(
    read.scripts.map(one => [one.name, one.command, one.line]),
    [
      ['build', 'tsc -b', 10],
      ['test', 'node --test', 11],
    ],
  );
  assert.deepEqual(
    read.dependencies.map(one => [one.name, one.range, one.dev, one.line]),
    [['typescript', '^5.7.2', true, 14]],
  );
  assert.deepEqual(read.findings, []);
  assert.equal(readPackageJson('{"workspaces": {"packages": ["apps/*"]}}').workspaces[0]?.path, 'apps/*');
  assert.equal(packageNameOf({ name: '' }, 'packages/web/package.json'), 'web');
});

test('what is wrong is said where it is written', () => {
  assert.equal(readPackageJson('{ "name": ').read, false);
  assert.ok(readPackageJson('{ "name": ').findings.some(one => one.severity === 'error'));
  assert.ok(readPackageJson('[]').findings.some(one => one.severity === 'error'));
  const wrong = readPackageJson('{\n  "name": "Atlas Outages",\n  "version": "one",\n  "scripts": { "a": 1 }\n}');
  const said = wrong.findings.map(one => [one.severity, one.line]);
  assert.deepEqual(said, [
    ['warning', 2],
    ['warning', 3],
    ['error', 4],
  ]);
  const twice = readPackageJson('{"dependencies": {"a": "1"}, "devDependencies": {"a": "1"}}');
  assert.ok(twice.findings.some(one => one.message.includes('a') && one.severity === 'warning'));
});

test('a change is written as npm writes the file, with its indentation and line endings kept', () => {
  const named = setField(SOLUTION, 'version', '1.0.0');
  assert.equal(named, SOLUTION.replace('"0.9.0"', '"1.0.0"'));
  const windows = SOLUTION.replace(/\n/g, '\r\n');
  assert.equal(setField(windows, 'version', '1.0.0'), windows.replace('"0.9.0"', '"1.0.0"'));
  const scripted = setScript(SOLUTION, 'start', 'node src/main.ts');
  assert.deepEqual(
    readPackageJson(scripted).scripts.map(one => one.name),
    ['build', 'test', 'start'],
  );
  assert.equal(readPackageJson(removeScript(scripted, 'build')).scripts.length, 2);
  const moved = setDependency(SOLUTION, 'typescript', '^5.8.0', false);
  assert.deepEqual(
    readPackageJson(moved).dependencies.map(one => [one.name, one.range, one.dev]),
    [['typescript', '^5.8.0', false]],
  );
  assert.equal(readPackageJson(removeDependency(moved, 'typescript')).dependencies.length, 0);
  const more = addWorkspace(SOLUTION, 'apps/web');
  assert.deepEqual(
    readPackageJson(more).workspaces.map(one => one.path),
    ['packages/*', 'apps/web'],
  );
  assert.deepEqual(
    readPackageJson(removeWorkspace(more, 'packages/*')).workspaces.map(one => one.path),
    ['apps/web'],
  );
  assert.ok(workspaceTakes('packages/*', 'packages/web'));
  assert.ok(!workspaceTakes('packages/*', 'packages/web/inner'));
  assert.ok(workspaceTakes('packages/**', 'packages/web/inner'));
  assert.ok(workspaceTakes('./apps/web/', 'apps/web'));
});

test('the tests of a file are found as the test runner of Node.js names them', () => {
  assert.ok(isTestFile('summary.test.ts') && isTestFile('test.mjs') && isTestFile('summary_test.js'));
  assert.ok(!isTestFile('summary.ts') && !isTestFile('testing.ts'));
  const source = `import { describe, it, test } from 'node:test';
describe('summarize', () => {
  it('sums the customer minutes', () => {});
  it.skip('rounds', () => {});
  describe(\`per feeder\`, () => {
    test('lists the worst first', { skip: 'no data' }, () => {});
  });
});
test('stands alone', async () => {});
`;
  assert.deepEqual(
    testsInSource(source).map(one => [one.fullName, one.line, one.skip]),
    [
      ['summarize > sums the customer minutes', 3, undefined],
      ['summarize > rounds', 4, 'skip'],
      ['summarize > per feeder > lists the worst first', 6, 'no data'],
      ['stands alone', 9, undefined],
    ],
  );
  const pattern = new RegExp(namePatternOf('summarize > sums (the) minutes'));
  assert.ok(pattern.test('summarize sums (the) minutes'));
  assert.ok(!pattern.test('summarize sums (the) minutes too'));
});

test('a build by tsc and a run of tests are read as they say them', () => {
  const output = [
    "src/summary.ts(4,7): error TS2322: Type 'string' is not assignable to type 'number'.",
    "src/server.ts:12:3 - error TS2304: Cannot find name 'nope'.",
    'error TS5083: Cannot read file tsconfig.json.',
    "src/summary.ts(4,7): error TS2322: Type 'string' is not assignable to type 'number'.",
  ].join('\n');
  assert.deepEqual(
    diagnosticsOf(output).map(one => [one.file, one.line, one.column, one.code]),
    [
      ['src/summary.ts', 4, 7, 'TS2322'],
      ['src/server.ts', 12, 3, 'TS2304'],
      [undefined, undefined, undefined, 'TS5083'],
    ],
  );
  const junit = `<?xml version="1.0" encoding="utf-8"?>
<testsuites>
  <testcase name="/work/packages/outage-tests/src/service.test.ts" time="0.1" classname="test"/>
  <testsuite name="summarize" time="0.01">
    <testcase name="sums the customer minutes" time="0.002" classname="test"/>
    <testcase name="rounds" time="0" classname="test"><skipped type="skipped" message="skip"/></testcase>
    <testcase name="lists the worst first" time="0.003" classname="test">
      <failure type="testCodeFailure" message="Expected values to be strictly equal">AssertionError at summary.test.ts:12</failure>
    </testcase>
  </testsuite>
</testsuites>`;
  const run = resultsOfJunit(junit);
  assert.deepEqual(
    run.results.map(one => [one.name, one.outcome, one.ms]),
    [
      ['summarize > sums the customer minutes', 'passed', 2],
      ['summarize > rounds', 'skipped', 0],
      ['summarize > lists the worst first', 'failed', 3],
    ],
  );
  assert.equal(run.results[2]?.message, 'Expected values to be strictly equal');
  assert.deepEqual([run.passed, run.failed, run.skipped], [1, 1, 1]);
});
