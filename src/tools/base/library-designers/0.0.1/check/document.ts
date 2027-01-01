/* The document of the designer of what is checked row by row (etalii.adp spec 110, FR-025): a test suite, an
   evaluation set or a validation procedure. */
export const RESULTS = ['Passed', 'Failed', 'Not run'] as const;
export type CheckResult = (typeof RESULTS)[number];
export type CheckRow = [what: string, result: CheckResult, owner: string];
export interface CheckDocument {
  rows: CheckRow[];
  /* when and where it last ran, in a few words */
  lastRun: string;
}
export const emptyCheck = (): CheckDocument => ({ rows: [], lastRun: '' });
