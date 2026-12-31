/* What the calls of the Python tools answer with. */
import type { CodeDiagnostic, TestRun } from '../../results';
import type { SourceTest } from '../../tests-source';

/** What an install or compiling came to. */
export interface Built {
  readonly ok: boolean;
  readonly code: number;
  readonly diagnostics: readonly CodeDiagnostic[];
  /* the last lines it wrote, for what no diagnostic says */
  readonly tail: string;
}

/** What a run of tests came to: what kept files from being read, and the results. */
export interface Tested extends Built {
  readonly run: TestRun;
}

/** A project with tests, and the tests its files hold, by the path of its pyproject.toml from the item's folder. */
export interface TestProject {
  readonly path: string;
  readonly name: string;
  readonly tests: readonly FoundTest[];
}

/** A test as the source says it, with its file from the item's folder. */
export interface FoundTest extends SourceTest {
  /* its file and its path there, as its result is read back under */
  readonly fullName: string;
  readonly file: string;
}

/** What a workspace or a project holds of tests. */
export interface Discovered {
  readonly projects: readonly TestProject[];
}

/** A program that was started, by the id its output is told under. */
export interface StartedRun {
  readonly run: string;
  readonly command: string;
}

/** What the pages are told once a program ended, under the topic EXITED; what it writes the Console shows. */
export interface RunExited {
  readonly run: string;
  readonly code: number;
}

export const EXITED = 'exited';
