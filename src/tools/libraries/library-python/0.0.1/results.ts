/* What compiling Python code and a run of its tests came to, as the scripts of scripts.ts tell it: each a line of JSON
   after a mark, so that what a program of the project writes beside it is not taken for it; and the errors of the type
   checker mypy, each a line of JSON of its own (--output=json). */
import { MARK } from './scripts';

/** An error or warning of the code, where its file says it. */
export interface CodeDiagnostic {
  readonly severity: 'error' | 'warning';
  /* what kind it is, as SyntaxError, or arg-type of mypy */
  readonly code: string;
  readonly message: string;
  readonly file?: string;
  readonly line?: number;
  readonly column?: number;
}
/** What came of one test. */
export type Outcome = 'passed' | 'failed' | 'skipped';
export interface TestResult {
  /* the file it is in from the item's folder, and its path there as pytest names it, with its case in brackets */
  readonly name: string;
  readonly outcome: Outcome;
  /* how long it took, in milliseconds */
  readonly ms: number;
  /* why it failed or was left out, in one sentence, and all pytest says of the failure */
  readonly message?: string;
  readonly stack?: string;
  /* where it failed, its file from the item's folder and its line */
  readonly place?: string;
  /* what it wrote */
  readonly output?: string;
}
export interface TestRun {
  readonly results: readonly TestResult[];
  readonly passed: number;
  readonly failed: number;
  readonly skipped: number;
  readonly ms: number;
}

/** The counts of a run's results. */
export const runOf = (results: readonly TestResult[]): TestRun => ({
  results,
  passed: results.filter(one => one.outcome === 'passed').length,
  failed: results.filter(one => one.outcome === 'failed').length,
  skipped: results.filter(one => one.outcome === 'skipped').length,
  ms: results.reduce((sum, one) => sum + one.ms, 0),
});

/** What a script told after its mark, and what else was written; nothing told where it ended before it could. */
export function toldIn<T>(output: string): { readonly told: T | undefined; readonly rest: string } {
  const at = output.lastIndexOf(MARK);
  if (at < 0) {
    return { told: undefined, rest: output };
  }
  const end = output.indexOf('\n', at);
  const line = output.slice(at + MARK.length, end < 0 ? output.length : end);
  const rest = output.slice(0, at) + (end < 0 ? '' : output.slice(end + 1));
  try {
    return { told: JSON.parse(line) as T, rest };
  } catch {
    return { told: undefined, rest: output };
  }
}

/** What the script that runs the tests of a project tells: each test, and what kept a file from being read. */
export interface ToldTests {
  readonly results: ReadonlyArray<{
    readonly id: string;
    readonly outcome: Outcome;
    readonly ms: number;
    readonly message: string;
    readonly stack: string;
    readonly file: string;
    readonly line: number;
    readonly output: string;
  }>;
  readonly errors: ReadonlyArray<{ readonly file: string; readonly line: number; readonly message: string }>;
}
/** The results a script told, each named with the folder of its project before it, and its place by `fileOf`. */
export const resultsOf = (told: ToldTests, folder: string, fileOf: (path: string) => string): TestResult[] =>
  told.results.map(one => ({
    name: fullNameOf(folder, one.id),
    outcome: one.outcome,
    ms: one.ms,
    ...(one.message ? { message: one.message } : {}),
    ...(one.stack ? { stack: one.stack } : {}),
    ...(one.file ? { place: `${fileOf(one.file)}${one.line ? `:${one.line}` : ''}` } : {}),
    ...(one.output.trim() ? { output: one.output.trimEnd() } : {}),
  }));

/** The full name of a test: pytest's name of it, which starts with its file, with the folder of its project from the
    item's folder before it. */
export const fullNameOf = (folder: string, id: string): string => (folder ? `${folder}/${id}` : id);
/** The parts of a full name: its file, and its path there. */
export function partsOfName(name: string): { readonly file: string; readonly test: string } {
  const at = name.indexOf('::');
  return at < 0 ? { file: name, test: '' } : { file: name.slice(0, at), test: name.slice(at + 2) };
}
/** The test a result is a case of: its name without the case in brackets. */
export const testOfCase = (name: string): string => {
  const { file, test } = partsOfName(name);
  const at = test.indexOf('[');
  return at < 0 ? name : `${file}::${test.slice(0, at)}`;
};

/** The errors of mypy, as it writes each with --output=json. */
export function typeErrorsIn(output: string): CodeDiagnostic[] {
  return output.split(/\r?\n/).flatMap((line): CodeDiagnostic[] => {
    if (!line.startsWith('{')) {
      return [];
    }
    try {
      const one = JSON.parse(line) as Record<string, unknown>;
      if (typeof one.message !== 'string' || typeof one.file !== 'string' || one.severity === 'note') {
        return [];
      }
      return [
        {
          severity: one.severity === 'error' ? 'error' : 'warning',
          code: typeof one.code === 'string' ? one.code : 'mypy',
          message: one.message,
          file: one.file,
          line: Math.max(1, Number(one.line) || 1),
          /* mypy counts columns from 0 */
          column: Math.max(0, Number(one.column) || 0) + 1,
        },
      ];
    } catch {
      return [];
    }
  });
}
