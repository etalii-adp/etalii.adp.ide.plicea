/* What a page keeps of building, testing and running a .NET solution or project (the calls of ../calls.ts): what is being
   done, the program that runs, and what the last run of tests came to, one record per item, shared by every
   view of the item (its designer, its Tests view and the run configurations of the title bar), as Rider's Build, Run
   and Unit Tests windows show the same runs wherever they were started.

   What they write shows in the Console tool window (ide-console), where each can be stopped and done again.
   What a build finds wrong goes to the Problems, as the item's problems (each opens its file where it names one); a call
   that is refused goes there too, as a failure of the item (host.problems.failed); a program that starts and ends is
   said in a toast. */
import { useEffect, useState } from 'preact/hooks';
import type { Item, ToolHost, ToolProblem } from '../../../../../core/client/portal/tool/kit';
import { hearItem, startOutput, type Started } from '../../../../ide/ide-console/0.0.1/client/public';
import { defaultBuildType } from './build-type';
import type { BuildDiagnostic, TestResult, TestRun } from '../results';
import { EXITED, type Built, type RunExited, type StartedRun, type Tested } from '../calls/results';
import { runOutput } from '../calls/dotnet';

/** What is done to an item now. */
export type Doing = 'build' | 'test' | 'run' | 'restore';

/** What a page knows of the runs of one item. */
export interface DotnetState {
  readonly doing: Doing | null;
  /* the program that runs, by the id the service started it under, and what started it */
  readonly running: string | null;
  readonly command: string | null;
  readonly tested: TestRun | null;
  /* the tests that run now, by their full names; every test of the item where the list is empty */
  readonly testing: readonly string[] | null;
  readonly built: boolean | null;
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

const EMPTY: DotnetState = {
  doing: null,
  running: null,
  command: null,
  tested: null,
  testing: null,
  built: null,
};

interface Kept {
  state: DotnetState;
  readonly told: Set<() => void>;
}
const kept = new Map<string, Kept>();
/* the item a program runs for, by the run's id, and the kinds whose pushes are heard */
const runOf = new Map<string, string>();
const heard = new Set<string>();
/* what is told of every item (the title bar's run configurations) */
const watchers = new Set<() => void>();

const keptOf = (id: string): Kept => {
  let one = kept.get(id);
  if (!one) {
    kept.set(id, (one = { state: EMPTY, told: new Set() }));
  }
  return one;
};
const set = (id: string, change: Partial<DotnetState>): void => {
  const one = keptOf(id);
  one.state = { ...one.state, ...change };
  for (const tell of one.told) {
    tell();
  }
  for (const tell of watchers) {
    tell();
  }
};
/** A diagnostic as the Problems say it: where it is, its code and its message. */
export const saidOf = (one: BuildDiagnostic): string =>
  (one.file ? `${one.file}${one.line ? `(${one.line}${one.column ? `,${one.column}` : ''})` : ''}: ` : '') +
  (one.code ? `${one.code}: ` : '') +
  one.message +
  (one.project ? ` [${one.project.split(/[\\/]/).pop()}]` : '');

/* the problems of a build, each opening the file it names */
const problemsOf = (host: ToolHost, item: Item, found: readonly BuildDiagnostic[]): ToolProblem[] =>
  found.map(one => {
    const file = one.file ? host.hierarchy.byPath(item, one.file) : undefined;
    return {
      severity: one.severity,
      message: saidOf(one),
      select: file
        ? () => {
            host.shell.openDoc(file, 'text');
          }
        : undefined,
    };
  });

/* the tests that failed, each a problem of the item they ran from, which opens its Tests view */
const failuresOf = (host: ToolHost, item: Item, results: readonly TestResult[]): ToolProblem[] =>
  results
    .filter(one => one.outcome === 'failed')
    .map(one => ({
      severity: 'error' as const,
      message: `The test ${one.name} failed${one.message ? `: ${one.message.split('\n')[0]}` : '.'}`,
      select: () => {
        host.shell.openDoc(item, 'tests');
      },
    }));

/* hears what the service of a kind tells of the programs it runs, once for each kind */
const hear = (host: ToolHost, type: string): void => {
  if (heard.has(type)) {
    return;
  }
  heard.add(type);
  host.service.on(type, EXITED, body => {
    const told = body as RunExited;
    const id = runOf.get(told.run);
    if (!id) {
      return;
    }
    runOf.delete(told.run);
    set(id, { doing: null, running: null });
    host.shell.toast(`${host.hierarchy.byId(id)?.name ?? 'The program'} ended with exit code ${told.code}.`);
  });
};

/** The runs of an item, for a page that is not a view (the run configurations of the title bar). */
export function dotnetOf(host: ToolHost, item: Item, type: string): DotnetRuns {
  hear(host, type);
  const id = item.id;
  const failed = (error: unknown): string => {
    const message = error instanceof Error ? error.message : String(error);
    host.problems.failed(item, message);
    return message;
  };
  /* shows the output of what is done now in the Console, which can do it again; what it was refused with goes there and to
     the Problems */
  const shown = (started: Started) => {
    const output = startOutput(host, item, type, started);
    return {
      done: output.done,
      refused: (error: unknown): void => {
        output.refused(failed(error));
      },
    };
  };
  const build = async (configuration = defaultBuildType(host)): Promise<boolean> => {
    set(id, { doing: 'build' });
    const output = shown({ key: 'build', label: 'Build', again: () => void build(configuration) });
    try {
      const built = await host.service.call<Built>(item, 'build', { configuration });
      output.done(built.tail);
      host.problems.report(item, problemsOf(host, item, built.diagnostics));
      set(id, { doing: null, built: built.ok });
      return built.ok;
    } catch (error) {
      output.refused(error);
      set(id, { doing: null, built: false });
      return false;
    }
  };
  const test = async (
    configuration = defaultBuildType(host),
    tests: readonly string[] = [],
  ): Promise<TestRun | null> => {
    set(id, {
      doing: 'test',
      testing: tests,
    });
    const output = shown({ key: 'test', label: 'Tests', again: () => void test(configuration, tests) });
    try {
      const done = await host.service.call<Tested>(item, 'test', { configuration, tests });
      output.done(done.tail);
      /* a run of some tests keeps what the others came to last time */
      const before = keptOf(id).state.tested;
      const fresh = new Set(done.run.results.map(one => one.name));
      const results =
        tests.length && before
          ? [...before.results.filter(one => !fresh.has(one.name)), ...done.run.results]
          : done.run.results;
      /* the build's problems and every test that failed, which opens the Tests view */
      host.problems.report(item, [...problemsOf(host, item, done.diagnostics), ...failuresOf(host, item, results)]);
      const tested: TestRun = {
        results,
        passed: results.filter(one => one.outcome === 'passed').length,
        failed: results.filter(one => one.outcome === 'failed').length,
        skipped: results.filter(one => one.outcome === 'skipped').length,
      };
      set(id, { doing: null, testing: null, tested, built: done.ok || done.run.results.length > 0 });
      return tested;
    } catch (error) {
      output.refused(error);
      set(id, { doing: null, testing: null });
      return null;
    }
  };
  const run = async (
    configuration = defaultBuildType(host),
    options: { readonly project?: string; readonly debug?: boolean } = {},
  ): Promise<void> => {
    const now = keptOf(id).state;
    if (now.running) {
      return;
    }
    set(id, { doing: 'run' });
    const output = shown({ ...runOutput(options.project), again: () => void run(configuration, options) });
    try {
      const started = await host.service.call<StartedRun>(item, 'run', { configuration, ...options });
      runOf.set(started.run, id);
      set(id, { running: started.run, command: started.command });
      host.shell.toast(`${item.name} started${options.debug ? ' to be debugged' : ''}.`);
    } catch (error) {
      output.refused(error);
      set(id, { doing: null });
    }
  };
  const restore = async (projects: readonly string[], force = false): Promise<readonly ToolProblem[] | null> => {
    set(id, { doing: 'restore' });
    const output = shown({ key: 'restore', label: 'Restore', again: () => void restore(projects, force) });
    try {
      const done = await host.service.call<Built>(item, 'restore', { projects, force });
      output.done(done.tail);
      set(id, { doing: null });
      return problemsOf(host, item, done.diagnostics);
    } catch (error) {
      output.refused(error);
      set(id, { doing: null });
      return null;
    }
  };
  const stop = (): void => {
    const running = keptOf(id).state.running;
    if (!running) {
      return;
    }
    void host.service.call(item, 'stop', { run: running }).catch(failed);
  };
  return { ...keptOf(id).state, build, test, run, restore, stop };
}

/** What a view shows of the runs of its item, drawn again whenever it changes. */
export function useDotnet(host: ToolHost, item: Item, type: string): DotnetRuns {
  const [, tick] = useState(0);
  useEffect(() => {
    const one = keptOf(item.id);
    const tell = () => {
      tick(n => n + 1);
    };
    one.told.add(tell);
    /* what runs already, as what the agent started, shows in the Console */
    hearItem(host, item, type);
    return () => void one.told.delete(tell);
  }, [item.id]);
  return dotnetOf(host, item, type);
}

/** Whether something is done to an item now, for a page that is not a view. */
export const stateOf = (item: Item): DotnetState => keptOf(item.id).state;
/** Calls back whenever what is done to any item changes; answers how to stop. */
export function watchRuns(changed: () => void): () => void {
  watchers.add(changed);
  return () => void watchers.delete(changed);
}
