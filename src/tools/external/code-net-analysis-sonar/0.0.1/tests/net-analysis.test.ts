/* The Sonar analysis of .NET code: what SonarQube answers read into a report, the findings filtered, ordered and
   grouped, what there is to do first, the blocks of a heat map, the words the scanner and dotnet are run with, and a
   whole analysis against a scanner, a dotnet and a server that the test plays. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ToolCallIo, ToolServiceHost } from '../../../../../core/platform/service/tool-service';
import { blocksIn, branchOf, squarified } from '../client/layout';
import { heatOf, lineOf, roundUp } from '../client/graph';
import { coverageBands, fileRows, metricOf, testRows } from '../client/opened';
import { filtered, findingsSaid, ordered, rulesOf, toDo } from '../format/query';
import { blocksOf, effortOf, fileOf, findingOf } from '../format/reading';
import type { AnalysisReport } from '../format/report';
import { calls } from '../service/calls/calls';
import { scannerRefusal } from '../service/calls/local';
import { serverNamed } from '../settings';
import { standIn } from '../../../../../../test/support/stand-in';

const REPORT: AnalysisReport = {
  at: '2026-12-23T10:00:00.000Z',
  took: 20_000,
  address: 'http://localhost:9000/dashboard?id=k',
  key: 'k',
  server: 'SonarQube 26.12',
  configuration: 'Debug',
  folder: 'code',
  gate: { status: 'passed', conditions: [] },
  totals: { lines: 160, complexity: 20, duplication: 0, coverage: 50, uncovered: 30, ratings: {} },
  files: [
    {
      path: 'src/A.cs',
      lines: 100,
      complexity: 12,
      cognitive: 3,
      duplicated: 0,
      toCover: 40,
      uncovered: 30,
      coverage: 25,
    },
    {
      path: 'src/deep/B.cs',
      lines: 60,
      complexity: 8,
      cognitive: 1,
      duplicated: 0,
      toCover: 20,
      uncovered: 0,
      coverage: 100,
    },
  ],
  findings: [
    {
      key: '1',
      rule: 'cs:S1',
      severity: 'medium',
      quality: 'maintainability',
      message: 'Remove this field',
      path: 'src/A.cs',
      line: 9,
      effort: 5,
      tags: ['unused'],
    },
    {
      key: '2',
      rule: 'cs:S2',
      severity: 'blocker',
      quality: 'reliability',
      message: 'Dispose the stream',
      path: 'src/deep/B.cs',
      line: 3,
      effort: 10,
      tags: [],
      isNew: true,
    },
    {
      key: '3',
      rule: 'cs:S1',
      severity: 'medium',
      quality: 'maintainability',
      message: 'Remove this method',
      path: 'src/A.cs',
      line: 2,
      effort: 5,
      tags: ['unused'],
    },
  ],
  found: 3,
  rules: [
    { key: 'cs:S1', name: 'Unused members are removed', language: 'C#' },
    { key: 'cs:S2', name: 'Disposables are disposed', language: 'C#' },
  ],
  history: [],
  tests: [
    { name: 'Atlas.Tests.LossTests.Grows(load: 5)', outcome: 'passed', ms: 40 },
    { name: 'Atlas.Tests.LossTests.Falls', outcome: 'failed', ms: 2, message: 'Expected 1\nActual 2' },
  ],
  covered: true,
  notes: [],
};
const keys = (list: ReadonlyArray<{ key: string }>): string => list.map(one => one.key).join('');

test('a filter finds the words of a finding, its rule and its file, and narrows by each of its parts', () => {
  assert.equal(keys(filtered(REPORT, { text: 'unused a.cs' })), '13');
  assert.equal(keys(filtered(REPORT, { severities: ['blocker'] })), '2');
  assert.equal(keys(filtered(REPORT, { path: 'src/deep' })), '2');
  assert.equal(keys(filtered(REPORT, { path: 'src/de' })), '', 'part of a name is no folder');
  assert.equal(keys(filtered(REPORT, { tag: 'unused', rules: ['cs:S1'] })), '13');
  assert.equal(keys(filtered(REPORT, { onlyNew: true })), '2');
  assert.equal(keys(ordered(REPORT.findings, 'severity')), '231');
  assert.equal(keys(ordered(REPORT.findings, 'file')), '312');
});

test('what to do first is the test that fails, then the worst rules, then the file with the most untested lines', () => {
  assert.deepEqual(
    toDo(REPORT).map(one => one.key),
    ['test:Atlas.Tests.LossTests.Falls', 'rule:cs:S2', 'rule:cs:S1', 'cover:src/A.cs'],
  );
  assert.equal(toDo(REPORT)[0]?.why, 'Expected 1');
  const [worst, most] = rulesOf(REPORT, REPORT.findings);
  assert.equal(worst?.rule, 'cs:S2');
  assert.deepEqual([most?.count, most?.files, most?.effort], [2, 1, 10]);
  assert.match(findingsSaid(REPORT, REPORT.findings.slice(1, 2), 'code'), /^- code\/src\/deep\/B\.cs:3: Dispose/);
});

test('the files, the tests and the bands of coverage of a report are what its heat maps and bars show', () => {
  const files = fileRows(REPORT);
  assert.deepEqual([files[0]?.findings, files[0]?.effort, files[1]?.worst], [2, 10, 'blocker']);
  assert.equal(metricOf(files, 'uncovered'), 50, 'of the lines of both files together');
  assert.equal(metricOf(files, 'findings'), 3);
  assert.deepEqual(
    coverageBands(REPORT.files).map(one => one.count),
    [0, 1, 0, 0, 1],
  );
  const rows = testRows(REPORT.tests ?? []);
  assert.deepEqual(
    rows.map(one => one.label),
    ['Falls', 'Grows(load: 5)'],
  );
  assert.equal(testRows([{ name: 'Alone', outcome: 'passed', ms: 1 }])[0]?.path, 'Tests/0');
});

test('the blocks of a heat map fill it, each as large as what it stands for, within the frame of its folder', () => {
  const boxes = squarified([6, 6, 4, 3, 2, 2, 1], { x: 0, y: 0, width: 60, height: 40 });
  assert.deepEqual(
    boxes.map(one => Math.round(one.width * one.height)),
    [600, 600, 400, 300, 200, 200, 100],
  );
  for (const one of boxes) {
    assert.ok(one.x >= 0 && one.y >= 0 && one.x + one.width <= 60.001 && one.y + one.height <= 40.001);
  }
  const tree = branchOf(fileRows(REPORT));
  assert.deepEqual(
    blocksIn(tree, { x: 0, y: 0, width: 400, height: 300 }).map(one => `${one.kind} ${one.of.name}`),
    ['frame src', 'block A.cs', 'frame deep', 'block B.cs'],
  );
  assert.equal(branchOf(fileRows(REPORT), 'src/deep').leaves.length, 1);
  /* thousands of files stay a map that can be drawn */
  const many = Array.from({ length: 6000 }, (_, at) => ({ path: `f${at % 60}/g${at % 600}/x${at}.cs`, value: 1 }));
  assert.ok(blocksIn(branchOf(many), { x: 0, y: 0, width: 1800, height: 1200 }).length <= 1500);
});

test('a shade, an axis and a line are what their values are', () => {
  assert.equal(heatOf(0, 10), 0);
  assert.equal(heatOf(10, 10), 1);
  assert.ok(heatOf(0.01, 10) > 0.1, 'a value that is there shows');
  assert.deepEqual([0, 7, 36, 100, 140].map(roundUp), [1, 10, 50, 100, 200]);
  const drawn = lineOf([0, undefined, 10], { width: 112, height: 112 });
  assert.deepEqual(
    drawn.points.map(({ x, y }) => [x, y]),
    [
      [6, 106],
      [106, 6],
    ],
  );
});

test('an effort, an older finding, a file and the text of a rule are read from what SonarQube answers', () => {
  assert.deepEqual(['5min', '1h30min', '2d', undefined, 'long'].map(effortOf), [5, 90, 960, 0, 0]);
  const old = findingOf(
    { key: 'x', rule: 'cs:S3', component: 'k:src/A.cs', severity: 'CRITICAL', type: 'BUG', line: 4 },
    'k',
  );
  assert.deepEqual([old.severity, old.quality, old.path, old.line], ['high', 'reliability', 'src/A.cs', 4]);
  const now = findingOf(
    {
      key: 'y',
      rule: 'cs:S3',
      component: 'k',
      impacts: [
        { softwareQuality: 'MAINTAINABILITY', severity: 'LOW' },
        { softwareQuality: 'SECURITY', severity: 'BLOCKER' },
      ],
    },
    'k',
  );
  assert.deepEqual([now.severity, now.quality, now.path], ['blocker', 'security', '']);
  assert.equal(fileOf({ path: 'src/A.cs', measures: [{ metric: 'ncloc', value: '12' }] })?.lines, 12);
  assert.deepEqual(
    blocksOf('<h3>Why</h3><p>A &lt;b&gt; <code>x</code></p><pre>\n  if (a)\n</pre><ul><li>One</li></ul>'),
    [
      { kind: 'heading', text: 'Why' },
      { kind: 'text', text: 'A <b> x' },
      { kind: 'code', text: '  if (a)' },
      { kind: 'item', text: 'One' },
    ],
  );
  assert.equal(scannerRefusal(['> x', '10:00:00.1  ERROR: Not authorized.', 'more']), 'Not authorized.');
});

test('the server is one on this computer, or one elsewhere that is reached by https', () => {
  assert.equal(serverNamed(''), 'http://localhost:9000');
  assert.equal(serverNamed('localhost:9001/'), 'http://localhost:9001');
  assert.equal(serverNamed('https://sonar.example.test/base/'), 'https://sonar.example.test/base');
  assert.throws(() => serverNamed('http://sonar.example.test'), /by https/);
  assert.throws(() => serverNamed('https://me:secret@sonar.example.test'), /token instead/);
});

/* a computer the test plays: a project whose tests are beside it, a scanner, a dotnet, and a server with one finding */
const TOKEN = 'squ_of_the_test';
const TRX = `<TestRun><Results><UnitTestResult testId="1" testName="Atlas.Tests.LossTests.Grows" outcome="Passed" duration="00:00:00.0040000" /></Results></TestRun>`;
function played({ buildFails = false } = {}) {
  const ran: Array<{ command: string; words: readonly string[]; env: Readonly<Record<string, string | undefined>> }> =
    [];
  const kept = new Map<string, unknown>();
  const pushed: string[] = [];
  const files: Record<string, string> = {
    '/p/Atlas.Tests.csproj':
      '<Project Sdk="Microsoft.NET.Sdk"><ItemGroup><PackageReference Include="xunit" Version="2.9.3" /><PackageReference Include="Microsoft.NET.Test.Sdk" Version="18.0.0" /></ItemGroup></Project>',
    '/p/.sonarqube/out/.sonar/report-task.txt': 'projectKey=k\nceTaskId=T1\n',
  };
  const answers: Record<string, unknown> = {
    'system/status': { status: 'UP', version: '26.12' },
    'ce/task': { task: { status: 'SUCCESS', warnings: [] } },
    'issues/search': {
      paging: { total: 1 },
      issues: [
        {
          key: 'i1',
          rule: 'cs:S1',
          component: 'plicea-item:A.cs',
          message: 'Dispose it',
          line: 2,
          effort: '5min',
          severity: 'MAJOR',
          type: 'BUG',
        },
      ],
      rules: [{ key: 'cs:S1', name: 'Disposables are disposed', langName: 'C#' }],
    },
    'hotspots/search': { paging: { total: 0 }, hotspots: [] },
    'measures/component_tree': {
      paging: { total: 1 },
      components: [{ path: 'A.cs', qualifier: 'FIL', measures: [{ metric: 'ncloc', value: '10' }] }],
    },
    'measures/component': { component: { measures: [{ metric: 'ncloc', value: '10' }] } },
    'qualitygates/project_status': { projectStatus: { status: 'OK', conditions: [] } },
    'measures/search_history': { measures: [] },
  };
  const io = standIn<ToolCallIo>({
    home: '/home',
    files: {
      read: (path: string) => {
        const text = files[path];
        if (text === undefined) {
          return Promise.reject(new Error(`No file ${path}`));
        }
        return Promise.resolve(new TextEncoder().encode(text));
      },
      list: (folder: string) =>
        Promise.resolve(
          folder.includes('TestResults')
            ? [{ name: 'plicea.trx', folder: false }]
            : [{ name: 'Atlas.Tests.csproj', folder: false }],
        ),
    },
    locate: (name: string) => Promise.resolve(`/bin/${name}`),
    run: () => Promise.resolve({ code: 0, out: '10.0.100', err: '' }),
    start: (
      command: string,
      words: readonly string[],
      within: { env?: Readonly<Record<string, string | undefined>> },
      heard: { out: (line: string) => void; exit: (code: number) => void },
    ) => {
      ran.push({ command, words, env: within.env ?? {} });
      const results = words[words.indexOf('--results-directory') + 1];
      if (words[0] === 'test' && results) {
        files[`${results}/plicea.trx`] = TRX;
      }
      setTimeout(() => {
        heard.out(`with ${TOKEN}`);
        if (buildFails && words[0] === 'build') {
          heard.out('/p/A.cs(3,5): error CS1002: ; expected [/p/Atlas.Tests.csproj]');
        }
        heard.exit(buildFails && words[0] === 'build' ? 1 : 0);
      });
      return Promise.resolve({ stop: () => undefined });
    },
    ask: (url: string) => {
      const path = new URL(url).pathname.replace('/api/', '');
      return Promise.resolve(
        new Response(JSON.stringify(answers[path] ?? {}), { status: path in answers ? 200 : 404 }),
      );
    },
  });
  const host = standIn<ToolServiceHost>({
    item: 'item',
    project: 'project',
    account: 'account',
    secret: () => Promise.resolve(TOKEN),
    setting: () => Promise.resolve(undefined),
    settingOf: () => Promise.resolve(undefined),
    kept: (name: string) => Promise.resolve(kept.get(name) ?? null),
    keep: (name: string, value: unknown) => {
      kept.set(name, value);
      return Promise.resolve();
    },
    forget: () => Promise.resolve(undefined),
    push: (topic: string, body: unknown) => void pushed.push(`${topic} ${JSON.stringify(body)}`),
    offered: { ownComputer: true, online: false, processes: true, network: true },
    where: { root: '/p', file: '/p/Atlas.Tests.csproj' },
    io: () => io,
  });
  return { host, ran, pushed, answers };
}

test('an analysis scans, builds, tests with coverage and reads the results, and its token is in no argument and no line', async () => {
  const { host, ran, pushed, answers } = played();
  const { report, failed } = await calls.run.run({}, host);
  assert.equal(failed, undefined);
  assert.deepEqual(
    ran.map(one => `${one.command.split('/').at(-1)} ${one.words[0]}`),
    ['dotnet-sonarscanner begin', 'dotnet build', 'dotnet test', 'dotnet-sonarscanner end'],
  );
  assert.ok(ran[2]?.words.includes('XPlat Code Coverage;Format=opencover'));
  assert.deepEqual([report?.findings.length, report?.tests?.length, report?.gate.status], [1, 1, 'passed']);
  assert.ok(ran[0]?.env.SONARQUBE_SCANNER_PARAMS?.includes(TOKEN), 'the scanner is given the token');
  assert.ok(!ran.some(one => one.words.join(' ').includes(TOKEN)), 'no argument holds the token');
  assert.ok(!pushed.join('\n').includes(TOKEN), 'no line that is told holds the token');
  /* the next analysis says what is new and what is gone */
  const issues = answers['issues/search'] as { issues: Array<{ key: string }> };
  issues.issues = issues.issues.map(one => ({ ...one, key: 'i2' }));
  const second = await calls.run.run({ tests: false }, host);
  assert.deepEqual([second.report?.fixed, second.report?.findings[0]?.isNew], [1, true]);
  assert.equal(second.report?.tests, undefined, 'the tests were left out');
  assert.match(
    calls.findings.agent?.said(await calls.findings.run({ severities: ['medium'] }, host), {}) ?? '',
    /Dispose it/,
  );
  assert.match(calls.summary.agent?.said(await calls.summary.run({}, host), {}) ?? '', /1 new and 1 gone/);
  /* a page that has the last report is not sent it again */
  const at = second.report?.at;
  assert.equal((await calls.state.run({}, host)).report?.at, at);
  const again = await calls.state.run({ has: at }, host);
  assert.deepEqual([again.report, again.same], [null, true]);
});

test('a guest of a collaboration only looks at an analysis', () => {
  const looked = Object.entries(calls).flatMap(([name, call]) => ('looked' in call ? [name] : []));
  assert.deepEqual(looked.sort(), ['rule', 'source', 'state', 'uncovered']);
});

test('an analysis of code that does not compile says where, and leaves the last report', async () => {
  const { host } = played({ buildFails: true });
  const { report, failed } = await calls.run.run({}, host);
  assert.equal(report, null);
  assert.equal(failed?.step, 'build');
  assert.deepEqual([failed.errors[0]?.file, failed.errors[0]?.line, failed.errors[0]?.code], ['A.cs', 3, 'CS1002']);
});
