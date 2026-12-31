/* What a page keeps of building, testing and running a .NET solution or project (the calls of ../calls.ts), shared by every
   view of the item, as Rider's Build, Run and Unit Tests windows show the same runs wherever they were started.
   The record of the runs, what of them goes to the Console and to the Problems, and what is said of a program that starts
   and ends, are library-code-runs'. */
import type { Item, ToolHost, ToolProblem } from '../../../../../core/client/portal/tool/kit';
import { doingOf, runRecord, type RunState } from '../../../library-code-runs/0.0.1/client/public';
import { countsOf } from '../../../library-code-runs/0.0.1/public';
import { defaultBuildType } from './build-type';
import type { BuildDiagnostic, TestRun } from '../results';
import { EXITED, type Built } from '../service/calls/results';
import { runOutput } from '../service/calls/dotnet';

/** What is done to an item now. */
export type Doing = 'build' | 'test' | 'run' | 'restore';

/** What a page knows of the runs of one item. */
export interface DotnetState extends RunState {
  readonly doing: Doing | null;
  readonly tested: TestRun | null;
}
/** Building, testing and running an item, and what came of it. */
export interface DotnetRuns extends DotnetState {
  build: (configuration?: string) => Promise<boolean>;
  test: (configuration?: string, tests?: readonly string[]) => Promise<TestRun | null>;
  run: (configuration?: string, options?: { readonly project?: string; readonly debug?: boolean }) => Promise<void>;
  /* restores the NuGet packages of projects, by their paths from the item's folder; answers what it found wrong, for the
     tool that asked to list, and null where it was refused, which was said */
  restore: (projects: readonly string[], force?: boolean) => Promise<readonly ToolProblem[] | null>;
  stop: () => void;
}

/** A diagnostic as the Problems say it: where it is, its code and its message, and the project it is of. */
export const saidOf = (one: BuildDiagnostic): string =>
  (one.file ? `${one.file}${one.line ? `(${one.line}${one.column ? `,${one.column}` : ''})` : ''}: ` : '') +
  (one.code ? `${one.code}: ` : '') +
  one.message +
  (one.project ? ` [${one.project.split(/[\\/]/).pop()}]` : '');

const record = runRecord<DotnetState, BuildDiagnostic>({
  empty: { doing: null, running: null, command: null, tested: null, testing: null, built: null },
  exited: EXITED,
  program: 'The program',
  said: saidOf,
});

/** The runs of an item, for a page that is not a view (the run configurations of the title bar). */
export function dotnetOf(host: ToolHost, item: Item, type: string): DotnetRuns {
  const runs = record.runsOf(host, item, type);
  const build = (configuration = defaultBuildType(host)): Promise<boolean> =>
    runs.make('build', { configuration }, { key: 'build', label: 'Build', again: () => void build(configuration) });
  const test = (configuration = defaultBuildType(host), tests: readonly string[] = []): Promise<TestRun | null> =>
    runs.test<TestRun>(
      { configuration, tests },
      { key: 'test', label: 'Tests', again: () => void test(configuration, tests) },
      countsOf,
    );
  const run = (
    configuration = defaultBuildType(host),
    options: { readonly project?: string; readonly debug?: boolean } = {},
  ): Promise<void> =>
    runs.start(
      { configuration, ...options },
      { ...runOutput(options.project), again: () => void run(configuration, options) },
      `${item.name} started${options.debug ? ' to be debugged' : ''}.`,
    );
  const restore = async (projects: readonly string[], force = false): Promise<readonly ToolProblem[] | null> => {
    runs.set({ doing: 'restore' });
    const output = runs.shown({ key: 'restore', label: 'Restore', again: () => void restore(projects, force) });
    try {
      const done = await host.service.call<Built>(item, 'restore', { projects, force });
      output.done(done.tail);
      return runs.problems(done.diagnostics);
    } catch (error) {
      output.refused(error);
      return null;
    } finally {
      runs.set({ doing: null });
    }
  };
  return {
    ...runs.now(),
    build,
    test,
    run,
    restore,
    stop: () => {
      runs.stop();
    },
  };
}

/** What a view shows of the runs of its item, drawn again whenever it changes. */
export function useDotnet(host: ToolHost, item: Item, type: string): DotnetRuns {
  record.useRuns(host, item, type);
  return dotnetOf(host, item, type);
}

/** Whether something is done to an item now, for a page that is not a view. */
export const stateOf = record.stateOf;
/** Calls back whenever what is done to any item changes; answers how to stop. */
export const watchRuns = record.watchRuns;
export { doingOf };
