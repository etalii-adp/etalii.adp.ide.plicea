/* What came of building and testing code, as every language says it. */

/** What a build, a compiler or a linter says is wrong, and where. */
export interface Diagnostic {
  readonly severity: 'error' | 'warning';
  readonly code: string;
  readonly message: string;
  readonly file?: string;
  readonly line?: number;
  readonly column?: number;
}

/** What came of one test. */
export type Outcome = 'passed' | 'failed' | 'skipped';
export interface Result {
  readonly name: string;
  readonly outcome: Outcome;
  readonly message?: string;
  /* where it failed, as file:line or file:line:column, with the file from the item's folder */
  readonly place?: string;
}

/** The results of a run of tests, and how many came to what. */
export interface Counted<One extends Result> {
  readonly results: readonly One[];
  readonly passed: number;
  readonly failed: number;
  readonly skipped: number;
}

/** The counts of a run's results. */
export const countsOf = <One extends Result>(results: readonly One[]): Counted<One> => ({
  results,
  passed: results.filter(one => one.outcome === 'passed').length,
  failed: results.filter(one => one.outcome === 'failed').length,
  skipped: results.filter(one => one.outcome === 'skipped').length,
});

/** What the tests of an item came to after a run of some of them, which keeps what the others came to last time. */
export function resultsAfter<One extends Result>(
  before: readonly One[] | undefined,
  now: readonly One[],
  some: boolean,
): readonly One[] {
  if (!some || !before) {
    return now;
  }
  const fresh = new Set(now.map(one => one.name));
  return [...before.filter(one => !fresh.has(one.name)), ...now];
}
