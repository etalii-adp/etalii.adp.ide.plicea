/* What the page says of the code of a tool: its files by their folders, and what it came to in a few words. */
import type { Came, Standing } from '../../format/answers';

export interface Folder {
  readonly name: string;
  readonly files: ReadonlyArray<{ readonly path: string; readonly called: string }>;
}
/** The files of the code by the folder they are in, those in none first. */
export function foldersOf({ files }: Pick<Standing, 'files'>): Folder[] {
  const folders = new Map<string, Array<{ path: string; called: string }>>([['', []]]);
  for (const path of files) {
    const at = path.lastIndexOf('/');
    const name = path.slice(0, Math.max(0, at));
    folders.set(name, [...(folders.get(name) ?? []), { path, called: path.slice(at + 1) }]);
  }
  return [...folders].map(([name, each]) => ({ name, files: each })).filter(one => one.files.length);
}

const counted = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;
/** What it came to, in a line. */
export function headOf(came: Came): string {
  switch (came.did) {
    case 'run_tests': {
      const failed = came.is.tests.filter(one => one.failed !== undefined).length;
      return failed
        ? `${failed} of ${counted(came.is.tests.length, 'test')} failed`
        : `${counted(came.is.tests.length, 'test')} passed`;
    }
    case 'try_out': {
      const wrong = came.is.steps.filter(one => !one.fine).length;
      return wrong ? `Tried out: ${counted(wrong, 'step')} went wrong` : 'Tried out: it works';
    }
    case 'check':
    case 'build':
    case 'load': {
      const errors = came.is.findings.filter(one => one.severity === 'error').length;
      if (errors) {
        return `${counted(errors, 'error')} in the code`;
      }
      const warnings = came.is.findings.length ? `, with ${counted(came.is.findings.length, 'warning')}` : '';
      const done = { check: 'The code is right', build: 'It was built', load: 'It was built and loaded' };
      return done[came.did] + warnings;
    }
  }
}
/** Whether nothing went wrong in it: a warning is nothing that went wrong. */
export function isFine(came: Came): boolean {
  switch (came.did) {
    case 'run_tests':
      return came.is.tests.every(one => one.failed === undefined);
    case 'try_out':
      return came.is.steps.every(one => one.fine);
    default:
      return came.is.findings.every(one => one.severity !== 'error');
  }
}
