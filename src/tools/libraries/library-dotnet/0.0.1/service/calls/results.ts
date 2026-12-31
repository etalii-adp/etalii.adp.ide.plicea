/* What the calls of the .NET tools answer with. */
import type { BuildDiagnostic, TestRun } from '../../results';
import type { SourceTest } from '../../tests-source';

/** What a build came to. */
export interface Built {
  readonly ok: boolean;
  readonly code: number;
  readonly diagnostics: readonly BuildDiagnostic[];
  /* the last lines it wrote, for what no diagnostic says */
  readonly tail: string;
}

/** What a run of tests came to: the build before it, and the results. */
export interface Tested extends Built {
  readonly run: TestRun;
}

/** A project of tests and the tests its C# files hold, by the path of its project file from the item's folder. */
export interface TestProject {
  readonly path: string;
  readonly name: string;
  readonly tests: readonly FoundTest[];
}

/** A test as the source says it, with its C# file from the item's folder. */
export interface FoundTest extends SourceTest {
  readonly file: string;
}

/** What a solution or a project holds of tests. */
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
