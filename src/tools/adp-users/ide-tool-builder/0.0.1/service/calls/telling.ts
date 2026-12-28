/* What the pages are told of the code of a tool, whoever had it checked, tested, tried out or built, the agent or a
   person: what it came to, for the page of the .adpt file, and what is wrong in its files, for the Problems. */
import type { FoundInFile, ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import { CAME, type Came, CHANGED } from '../../format/answers';
import { findingsOf } from '../../format/findings';
import type { CodeFinding, Tested } from '../../format/work';
import { joined, type Work } from './code';

const byFile = (
  { address, folder }: Work,
  found: ReadonlyArray<FoundInFile & { readonly path: string }>,
): Record<string, FoundInFile[]> => {
  const files: Record<string, FoundInFile[]> = {};
  for (const { path, ...one } of found) {
    (files[path ? joined(folder, path) : address] ??= []).push(one);
  }
  return files;
};
/* what a check found takes the place of what the one before it found */
function found(host: ToolServiceHost, source: string, files: Record<string, FoundInFile[]>): void {
  host.forgets?.(source);
  if (Object.keys(files).length) {
    host.found?.(source, files);
  }
}

/** Tells what the code came to, for every page that shows the .adpt file. */
export function tellCame(host: ToolServiceHost, came: Came): void {
  host.push(CAME, { item: host.item, came });
}
/** Tells that the files of the tool, or whether it is loaded, are otherwise now. */
export function tellChanged(host: ToolServiceHost): void {
  host.push(CHANGED, { item: host.item });
}
/** Has the Problems list what is wrong in the code, in place of what they listed of it before. */
export function tellFindings(host: ToolServiceHost, work: Work, findings: readonly CodeFinding[]): void {
  /* what the .adpt file itself has wrong is listed by its own checks (service/checks/checks.ts) */
  const own = new Set(findingsOf(work.doc).map(one => one.message));
  found(
    host,
    `Code of ${work.folder}`,
    byFile(
      work,
      findings.filter(one => one.path || !own.has(one.message)),
    ),
  );
}
/** Has the Problems list the tests that failed; where only some were run, those of the others stay as they were. */
export function tellTests(host: ToolServiceHost, work: Work, { tests }: Tested, isAll: boolean): void {
  const failed = tests.flatMap(one =>
    one.failed === undefined
      ? []
      : [
          {
            path: one.file,
            line: 1,
            column: 1,
            severity: 'error' as const,
            message: `${one.name}: ${one.failed.split('\n')[0] ?? ''}`,
          },
        ],
  );
  const source = `Tests of ${work.folder}`;
  const files = byFile(work, failed);
  if (isAll) {
    found(host, source, files);
  } else {
    host.found?.(source, { ...Object.fromEntries(tests.map(one => [joined(work.folder, one.file), []])), ...files });
  }
}
