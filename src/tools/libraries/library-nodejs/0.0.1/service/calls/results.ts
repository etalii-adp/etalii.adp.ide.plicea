/* What the calls of the Node.js tools answer with. */
import type { BuildDiagnostic, TestRun } from '../../results';
import type { SourceTest } from '../../tests-source';

/** What an install or a build came to. */
export interface Built {
  readonly ok: boolean;
  readonly code: number;
  readonly diagnostics: readonly BuildDiagnostic[];
  /* those of the diagnostics that the check of the item's files does not list too, where it has one (FolderChecks), so
     that the Problems have each once */
  readonly unlisted?: readonly BuildDiagnostic[];
  /* the last lines it wrote, for what no diagnostic says */
  readonly tail: string;
  /* whether a person stopped it before it was done */
  readonly stopped?: boolean;
  /* the version of the TypeScript compiler that is installed for the package, which its build runs */
  readonly compiler?: string;
}

/** What a run of tests came to: the install before it where there was one, and the results. */
export interface Tested extends Built {
  readonly run: TestRun;
}

/** A package with tests, and the tests its files hold, by the path of its package.json from the item's folder. */
export interface TestPackage {
  readonly path: string;
  readonly name: string;
  readonly tests: readonly FoundTest[];
}

/** A test as the source says it, with its file from the item's folder. */
export interface FoundTest extends SourceTest {
  readonly file: string;
}

/** What a solution or a package holds of tests. */
export interface Discovered {
  readonly packages: readonly TestPackage[];
}

/** A script that was started, by the id its output is told under. */
export interface StartedRun {
  readonly run: string;
  readonly command: string;
}

/** What the pages are told as a script ended, under the topic EXITED. */
export interface RunExited {
  readonly run: string;
  readonly code: number;
}

export const EXITED = 'exited';
