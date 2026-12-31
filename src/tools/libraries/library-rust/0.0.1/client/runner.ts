/* What a page keeps of building, checking, testing and running a Rust workspace or crate (the calls of ../calls.ts), shared
   by every view of the item, as RustRover's Run and Test windows show the same runs wherever they were started.
   The record of the runs, what of them goes to the Console and to the Problems, and what is said of a program that starts
   and ends, are library-code-runs'. */
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import { doingOf, runRecord, type RunState } from '../../../library-code-runs/0.0.1/client/public';
import type { Profile } from '../service/calls/calls';
import { runOf as countsOf, type BuildDiagnostic, type TestRun } from '../results';
import { EXITED } from '../service/calls/results';
import { programOutput } from '../service/calls/cargo';

/** What is done to an item now. */
export type Doing = 'build' | 'check' | 'test' | 'run';

/** What a page knows of the runs of one item. */
export interface RustState extends RunState {
  readonly doing: Doing | null;
  readonly tested: TestRun | null;
}
/** Building, testing and running an item, and what came of it. */
export interface RustRuns extends RustState {
  build: (profile?: Profile) => Promise<boolean>;
  check: () => Promise<boolean>;
  test: (tests?: readonly string[]) => Promise<TestRun | null>;
  /* a program of the item, or of one of its crates by the path of its Cargo.toml from the item's folder */
  run: (program: string, options?: { readonly crate?: string; readonly profile?: Profile }) => Promise<void>;
  stop: () => void;
}

/** A diagnostic as the Problems say it: where it is, its code and its message. */
export const saidOf = (one: BuildDiagnostic): string =>
  (one.file ? `${one.file}${one.line ? `:${one.line}${one.column ? `:${one.column}` : ''}` : ''}: ` : '') +
  (one.code ? `${one.code}: ` : '') +
  one.message;

const record = runRecord<RustState, BuildDiagnostic>({
  empty: { doing: null, running: null, command: null, tested: null, testing: null, built: null },
  exited: EXITED,
  program: 'The program',
  said: saidOf,
});

/** The runs of an item, for a page that is not a view (the run configurations of the title bar). */
export function rustOf(host: ToolHost, item: Item, type: string): RustRuns {
  const runs = record.runsOf(host, item, type);
  /* a build or a check, which say what they did in the output and what is wrong in the Problems */
  const made = (doing: 'build' | 'check', given: { readonly profile?: Profile | undefined }): Promise<boolean> =>
    runs.make(doing, given, {
      key: doing,
      label: doing === 'build' ? 'Build' : 'Check',
      again: () => void made(doing, given),
    });
  const test = (tests: readonly string[] = []): Promise<TestRun | null> =>
    runs.test<TestRun>(
      { tests },
      { key: 'test', label: 'Tests', again: () => void test(tests) },
      /* Rust tells how long the tests of a target took together, not each */
      (results, { ms }) => countsOf(results, ms),
    );
  const run = (program: string, options: { readonly crate?: string; readonly profile?: Profile } = {}): Promise<void> =>
    runs.start(
      { program, ...options },
      { ...programOutput(program, options.crate), again: () => void run(program, options) },
      `${program} of ${item.name} started.`,
    );
  return {
    ...runs.now(),
    build: profile => made('build', { profile }),
    check: () => made('check', {}),
    test,
    run,
    stop: () => {
      runs.stop();
    },
  };
}

/** What a view shows of the runs of its item, drawn again whenever it changes. */
export function useRust(host: ToolHost, item: Item, type: string): RustRuns {
  record.useRuns(host, item, type);
  return rustOf(host, item, type);
}

/** Whether something is done to an item now, for a page that is not a view. */
export const stateOf = record.stateOf;
/** Calls back whenever what is done to any item changes; answers how to stop. */
export const watchRuns = record.watchRuns;
export { doingOf };
