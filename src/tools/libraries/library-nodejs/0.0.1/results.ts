/* What Node.js and the TypeScript compiler say of a build and of a run of tests, read as the tools show it: the errors
   and warnings of tsc, each on a line of its own ("src/outages.ts(12,5): error TS2322: ..." or, where it writes them for
   a person, "src/outages.ts:12:5 - error TS2322: ..."), and the results of the tests from the JUnit XML the test runner
   of Node.js writes with --test-reporter=junit: each test by the names of its suites and its own, its outcome, how long
   it took, and of one that failed its message and stack. */
import { attributeOf, elementsOf, readXml, textOf, type XmlElement } from '../../library-xml/0.0.1/public';
import { JOIN } from './tests-source';
import { nth, present } from '../../../../core/platform/present';

/** An error or warning of a build, where its file says it. */
export interface BuildDiagnostic {
  readonly severity: 'error' | 'warning';
  readonly code: string;
  readonly message: string;
  /* the file as the build names it, from where it ran, and where in it from 1 */
  readonly file?: string;
  readonly line?: number;
  readonly column?: number;
}

const PLAIN = /\((\d+),(\d+)\):\s+(error|warning)\s+(TS\d+):(.*)/;
const PRETTY = /:(\d+):(\d+)\s+-\s+(error|warning)\s+(TS\d+):(.*)/;
const WHOLE = /^\s*(error|warning)\s+(TS\d+):(.*)/;

/** The errors and warnings of a build's output by tsc, each once. */
export function diagnosticsOf(output: string): BuildDiagnostic[] {
  const found = new Map<string, BuildDiagnostic>();
  for (const line of output.replace(/\u001b\[[0-9;]*m/g, '').split(/\r?\n/)) {
    const placed = PLAIN.exec(line) ?? PRETTY.exec(line);
    const whole = placed ? null : WHOLE.exec(line);
    if (!placed && !whole) {
      continue;
    }
    const diagnostic: BuildDiagnostic = placed
      ? {
          severity: placed[3] as 'error' | 'warning',
          code: nth(placed, 4),
          message: nth(placed, 5).trim(),
          file: line.slice(0, placed.index).trim(),
          line: Number(placed[1]),
          column: Number(placed[2]),
        }
      : {
          severity: present(whole, 'whole')[1] as 'error' | 'warning',
          code: nth(present(whole, 'whole'), 2),
          message: nth(present(whole, 'whole'), 3).trim(),
        };
    const key = `${diagnostic.file}|${diagnostic.line}|${diagnostic.column}|${diagnostic.code}|${diagnostic.message}`;
    if (!found.has(key)) {
      found.set(key, diagnostic);
    }
  }
  return [...found.values()];
}

/** What came of one test. */
export type Outcome = 'passed' | 'failed' | 'skipped';
export interface TestResult {
  /* the names of its suites and its own, joined by " > " (tests-source.ts, JOIN) */
  readonly name: string;
  readonly outcome: Outcome;
  /* how long it took, in milliseconds */
  readonly ms: number;
  readonly message?: string;
  readonly stack?: string;
}
export interface TestRun {
  readonly results: readonly TestResult[];
  readonly passed: number;
  readonly failed: number;
  readonly skipped: number;
}

/** The counts of a run's results. */
export const runOf = (results: readonly TestResult[]): TestRun => ({
  results,
  passed: results.filter(one => one.outcome === 'passed').length,
  failed: results.filter(one => one.outcome === 'failed').length,
  skipped: results.filter(one => one.outcome === 'skipped').length,
});

const childOf = (element: XmlElement, name: string): XmlElement | undefined =>
  elementsOf(element).find(one => one.local === name);

/* a test case of the JUnit XML, in the suites it is in */
function resultOf(element: XmlElement, suites: readonly string[]): TestResult {
  const failure = childOf(element, 'failure') ?? childOf(element, 'error');
  const skipped = childOf(element, 'skipped');
  const failed = !!failure || attributeOf(element, 'failure') !== undefined;
  const message = (failure && attributeOf(failure, 'message')) ?? attributeOf(element, 'failure');
  const stack = failure ? textOf(failure).trim() : '';
  return {
    name: [...suites, attributeOf(element, 'name') ?? ''].join(JOIN),
    outcome: failed ? 'failed' : skipped ? 'skipped' : 'passed',
    ms: Math.round(Number(attributeOf(element, 'time') ?? 0) * 1000) || 0,
    ...(message ? { message } : {}),
    ...(stack ? { stack } : {}),
  };
}

/** The results of the JUnit XML of a run of tests. A text that cannot be read has none. */
/* Node's runner reports a test file none of whose tests was asked for as a test named after the file: no test */
const fileOnly = (testcase: XmlElement, suites: readonly string[]): boolean =>
  suites.length === 0 && /[\\/][^\\/]+\.test\.[cm]?[jt]sx?$/.test(attributeOf(testcase, 'name') ?? '');

/* The tests of a run and how each went, read from a JUnit report. */
export function resultsOfJunit(text: string): TestRun {
  const document = readXml(text);
  const results: TestResult[] = [];
  const walk = (element: XmlElement, suites: readonly string[]): void => {
    for (const child of elementsOf(element)) {
      if (child.local === 'testcase' && !fileOnly(child, suites)) {
        results.push(resultOf(child, suites));
      } else if (child.local === 'testsuite') {
        walk(child, [...suites, attributeOf(child, 'name') ?? '']);
      } else if (child.local === 'testsuites') {
        walk(child, suites);
      }
    }
  };
  const root = document.root;
  if (root?.local === 'testsuites') {
    walk(root, []);
  } else if (root?.local === 'testsuite') {
    walk(root, [attributeOf(root, 'name') ?? '']);
  } else if (root?.local === 'testcase') {
    results.push(resultOf(root, []));
  }
  return runOf(results);
}
