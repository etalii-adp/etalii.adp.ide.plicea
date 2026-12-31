/* What the calls of the Rust tools answer with. */
import type { BuildDiagnostic, TestRun } from '../../results';
import type { SourceTest } from '../../tests-source';

/** What a build or a check came to. */
export interface Built {
  readonly ok: boolean;
  readonly code: number;
  readonly diagnostics: readonly BuildDiagnostic[];
  /* what it wrote for a person, its last lines */
  readonly tail: string;
}

/** What a run of tests came to: the build before it, and the results. */
export interface Tested extends Built {
  readonly run: TestRun;
}

/** A crate with tests, and the tests its files hold, by the path of its Cargo.toml from the item's folder. */
export interface TestCrate {
  readonly path: string;
  readonly name: string;
  readonly tests: readonly FoundTest[];
}

/** A test as the source says it, with its file from the item's folder. */
export interface FoundTest extends SourceTest {
  /* the target it is of and its path there, as its result is read back under (results.ts, fullNameOf) */
  readonly fullName: string;
  readonly file: string;
}

/** What a workspace or a crate holds of tests. */
export interface Discovered {
  readonly crates: readonly TestCrate[];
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
