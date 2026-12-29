/* What a language says of its tests, which the Tests view is made of: where they are, how they are found and run, and
   what they are called. */
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import type { RunState } from '../../../library-code-runs/0.0.1/client/public';
import type { Result } from '../../../library-code-runs/0.0.1/public';

/** A test as the source says it. */
export interface Test {
  /* what its result is read back under, and what it is run by */
  readonly fullName: string;
  /* the file it is written in, from the item's folder; empty where no file says it */
  readonly file: string;
  /* why it is left out, where the source says so */
  readonly skip?: string | undefined;
}
/** A result of a test, or of one of its cases. */
export interface Case extends Result {
  /* how long it took, in milliseconds, where the language tells it of each */
  readonly ms?: number;
  readonly stack?: string;
  /* what it wrote */
  readonly output?: string;
}
/** A project with tests, by the path of its file from the item's folder: a package in Node.js, a crate in Rust. */
export interface TestProject<One extends Test> {
  readonly path: string;
  readonly name: string;
  readonly tests: readonly One[];
}

/** A solution or a project whose service finds and runs tests. */
export interface Owner {
  readonly item: Item;
  readonly type: string;
}
/** A project with tests, with the owner that found it. */
export interface FoundProject<One extends Test> extends TestProject<One> {
  readonly owner: Owner;
}

/** What a language says of its tests. */
export interface TestLanguage<One extends Test, Came extends Case> {
  /* the kinds whose services find and run tests, by the name of the kind and the type it is called by; a folder (a group or
     an area) owns nothing itself: its owners are the items below it of the first of the two it holds any of */
  readonly owners: ReadonlyArray<{ readonly kind: string; readonly type: string }>;
  /* asks the service of an owner for its tests */
  readonly discover: (host: ToolHost, owner: Owner) => Promise<ReadonlyArray<TestProject<One>>>;
  /* the tests of an owner in the files the hierarchy holds, for the online version, whose service reads no folders;
     undefined while a file is on its way */
  readonly held: (host: ToolHost, owner: Owner) => ReadonlyArray<TestProject<One>> | undefined;
  /* what is done to an item, and how a page hears that it changed (library-code-runs) */
  readonly stateOf: (item: Item) => RunState;
  readonly watchRuns: (changed: () => void) => () => void;
  /* runs the tests named of an owner, or every test where none is */
  readonly run: (host: ToolHost, owner: Owner, tests: readonly string[]) => Promise<unknown>;
  /* the test a result is of, where a test has cases that are told apart in its name */
  readonly testOf?: (result: Came) => string;
  /* the projects with what a run told of them that no file says, as the tests a macro or a plugin makes */
  readonly ran?: (
    projects: ReadonlyArray<FoundProject<One>>,
    owner: Owner,
    results: readonly Came[],
  ) => ReadonlyArray<FoundProject<One>>;

  /* ---- what the view shows ---- */

  /* a test in the tree, under what it is listed there: its file, unless its language says otherwise */
  readonly labelOf: (test: One) => string;
  readonly groupOf?: (project: FoundProject<One>, test: One) => { readonly label: string; readonly dim: string };
  /* what a test that was left out is called, where it is not skipped */
  readonly skipped?: string;
  /* how a person writes a first test, where there is none */
  readonly none: string;
}
