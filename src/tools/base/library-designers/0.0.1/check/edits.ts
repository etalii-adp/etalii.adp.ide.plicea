/* What changes a checklist, as plain functions: the table on the page, the Toolbox, the Properties and the agent's
   functions make every change with these, so that all of them do the same. A row is named by its place: r.<row>. */
import { nonEmpty, nth } from '../../../../../core/platform/present';
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { CheckDocument, CheckResult } from './document';

export const rowElement = (at: number): string => `r.${at}`;
/** The place of a row an element names; undefined where there is none. */
export function rowAt(doc: DeepReadonly<CheckDocument>, element: string): number | undefined {
  const [what, at] = element.split('.');
  return what === 'r' && doc.rows[Number(at)] ? Number(at) : undefined;
}
/** Every row with what it is known by: what it checks. */
export const rowsOf = (doc: DeepReadonly<CheckDocument>): Array<[element: string, says: string]> =>
  doc.rows.map(([what], at) => [rowElement(at), what]);

/** Adds a row that was not run yet, behind the one that is chosen or as the last, and answers it. */
export function addRow(doc: CheckDocument, what: string, owner = '', picked = ''): string {
  const after = rowAt(doc, picked) ?? doc.rows.length - 1;
  doc.rows.splice(after + 1, 0, [what.trim(), 'Not run', owner.trim()]);
  return rowElement(after + 1);
}
/** Says something else of a row: what it checks (an empty text is not taken), its result or who it is of. */
export function setRow(
  doc: CheckDocument,
  element: string,
  change: { what?: string; result?: CheckResult; owner?: string },
): void {
  const at = rowAt(doc, element);
  if (at === undefined) {
    return;
  }
  const row = nth(doc.rows, at);
  row[0] = nonEmpty(change.what?.trim()) ?? row[0];
  row[1] = change.result ?? row[1];
  row[2] = change.owner?.trim() ?? row[2];
}
/** Moves a row one place up (-1) or down (1), and answers where it is then. */
export function moveRow(doc: CheckDocument, element: string, by: -1 | 1): string {
  const at = rowAt(doc, element);
  const to = (at ?? 0) + by;
  if (at === undefined || to < 0 || to >= doc.rows.length) {
    return element;
  }
  doc.rows.splice(to, 0, ...doc.rows.splice(at, 1));
  return rowElement(to);
}
/** Takes rows away. */
export function removeRows(doc: CheckDocument, elements: readonly string[]): void {
  const gone = new Set(elements);
  doc.rows = doc.rows.filter((_, at) => !gone.has(rowElement(at)));
}
/** Starts a new run: no row has a result any more, and the checklist says when that was. */
export function newRun(doc: CheckDocument, when: string): void {
  doc.rows.forEach(row => {
    row[1] = 'Not run';
  });
  doc.lastRun = when.trim();
}
/** When a run that starts at a moment is said to have been. */
export const runSaid = (now: Date): string => {
  const two = (value: number): string => String(value).padStart(2, '0');
  return `started ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}:${two(now.getMinutes())}`;
};
/** How many rows have each result, in words: "3 passed, 1 failed, 2 not run". */
export function tally(doc: DeepReadonly<CheckDocument>): string {
  const count = (result: CheckResult): number => doc.rows.filter(row => row[1] === result).length;
  return `${count('Passed')} passed, ${count('Failed')} failed, ${count('Not run')} not run`;
}
