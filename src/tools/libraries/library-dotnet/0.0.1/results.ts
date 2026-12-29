/* What the dotnet CLI says of a build and of a run of tests, read as the tools show it: the errors and warnings of the
   compiler and of MSBuild, as each writes them on a line of its own ("src/Meter.cs(12,5): error CS0103: ... [x.csproj]"),
   and the results of the tests from the Visual Studio test results file (.trx) the TRX logger writes, which every test
   framework of .NET writes the same way: each test by its name, its outcome, how long it took, and of one that failed
   its message and stack trace. */
import type { Outcome } from '../../library-code-runs/0.0.1/public';
import { attributeOf, elementsOf, readXml, textOf, type XmlElement } from '../../library-xml/0.0.1/public';
import { present, nonEmpty } from '../../../../core/platform/present';

/** An error or warning of a build, where its file says it. */
export interface BuildDiagnostic {
  readonly severity: 'error' | 'warning';
  readonly code: string;
  readonly message: string;
  /* the file as the build names it, absolute or from where it ran, and where in it from 1; none where it is MSBuild's
     of the project as a whole */
  readonly file?: string;
  readonly line?: number;
  readonly column?: number;
  /* the project it is of */
  readonly project?: string;
}

const PLACED = /:\s+(error|warning)\s+([A-Za-z]+\d+)\s*:(.*)/;
const WHOLE = /^\s*(error|warning)\s+([A-Za-z]+\d+)\s*:(.*)/;
const PLACE = /\((\d+)(?:,(\d+))?(?:,\d+,\d+)?\)$/;
const PROJECT = /(?<!\s)\s+\[([^\]]+)\]$/;

/** The errors and warnings of a build's output, each once, as the dotnet CLI may say one again in its summary. */
export function diagnosticsOf(output: string): BuildDiagnostic[] {
  const found = new Map<string, BuildDiagnostic>();
  for (const line of output.split(/\r?\n/)) {
    const placed = PLACED.exec(line);
    const match = placed ?? WHOLE.exec(line);
    if (!match) {
      continue;
    }
    const [, severity, code, rest] = match;
    const where = placed ? line.slice(0, placed.index).trim() : '';
    const place = PLACE.exec(where);
    const [, row, column] = place ?? [];
    const file = place ? where.slice(0, place.index) : where;
    const said = present(rest, 'rest').trim();
    const ending = PROJECT.exec(said);
    const project = ending?.[1];
    const message = ending ? said.slice(0, ending.index) : said;
    const diagnostic: BuildDiagnostic = {
      severity: severity as 'error' | 'warning',
      code: present(code, 'code'),
      message,
      ...(file && !/^(MSBUILD|CSC|EXEC)$/i.test(file.trim()) ? { file: file.trim() } : {}),
      ...(row ? { line: Number(row) } : {}),
      ...(column ? { column: Number(column) } : {}),
      ...(project ? { project } : {}),
    };
    const key = `${diagnostic.file}|${diagnostic.line}|${diagnostic.column}|${diagnostic.code}|${diagnostic.message}`;
    if (!found.has(key)) {
      found.set(key, diagnostic);
    }
  }
  return [...found.values()];
}

/** What came of one test. */
export type { Outcome };
export interface TestResult {
  /* the name the runner reports it under: Namespace.Class.Method, and the arguments of a theory's case after it */
  readonly name: string;
  readonly outcome: Outcome;
  /* how long it took, in milliseconds */
  readonly ms: number;
  readonly message?: string;
  readonly stack?: string;
  /* what it wrote */
  readonly output?: string;
}
export interface TestRun {
  readonly results: readonly TestResult[];
  readonly passed: number;
  readonly failed: number;
  readonly skipped: number;
}

/* hh:mm:ss.fffffff, as a .trx writes a duration */
function millisecondsOf(duration: string | undefined): number {
  const match = /^(\d+):(\d+):(\d+(?:\.\d+)?)$/.exec(duration ?? '');
  if (!match) {
    return 0;
  }
  return Math.round((Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])) * 1000);
}
const childText = (element: XmlElement | undefined, ...path: string[]): string | undefined => {
  let at = element;
  for (const name of path) {
    at = at && elementsOf(at).find(one => one.local === name);
  }
  const said = at && textOf(at).trim();
  return nonEmpty(said);
};

/** The results of a test results file (.trx). A text that cannot be read has none. */
export function resultsOfTrx(text: string): TestRun {
  const document = readXml(text);
  const results: TestResult[] = [];
  const walk = (element: XmlElement): void => {
    if (element.local === 'UnitTestResult') {
      const said = (attributeOf(element, 'outcome') ?? '').toLowerCase();
      const outcome: Outcome =
        said === 'passed'
          ? 'passed'
          : said === 'failed' || said === 'error' || said === 'timeout'
            ? 'failed'
            : 'skipped';
      const output = elementsOf(element).find(one => one.local === 'Output');
      const message = childText(output, 'ErrorInfo', 'Message');
      const stack = childText(output, 'ErrorInfo', 'StackTrace');
      const written = childText(output, 'StdOut');
      results.push({
        name: attributeOf(element, 'testName') ?? '',
        outcome,
        ms: millisecondsOf(attributeOf(element, 'duration')),
        ...(message ? { message } : {}),
        ...(stack ? { stack } : {}),
        ...(written ? { output: written } : {}),
      });
      return;
    }
    for (const child of elementsOf(element)) {
      walk(child);
    }
  };
  if (document.root) {
    walk(document.root);
  }
  return {
    results,
    passed: results.filter(one => one.outcome === 'passed').length,
    failed: results.filter(one => one.outcome === 'failed').length,
    skipped: results.filter(one => one.outcome === 'skipped').length,
  };
}

/** The test a result is of, by its name: a theory's case is reported as its method with its arguments after it. */
export const testNameOf = (result: Pick<TestResult, 'name'>): string => result.name.replace(/\(.*/s, '');
