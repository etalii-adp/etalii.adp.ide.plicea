/* What a page keeps of building, testing and running a .NET solution or project (the calls of ../calls.ts): what is being
   done, what the program that runs writes, and what the last run of tests came to, one record per item, shared by every
   view of the item (its designer, its Tests view and the run configurations of the title bar), as Rider's Build, Run
   and Unit Tests windows show the same runs wherever they were started.

   What a build finds wrong goes to the Problems, as the item's problems (each opens its file where it names one); a call
   that is refused goes there too, as a failure of the item (host.problems.failed); a program that starts and ends is
   said in a toast. */
import { useEffect, useState } from 'preact/hooks';
import type { Item, ToolHost, ToolProblem } from '../../../../../core/client/common/tool/kit';
import { EXITED, OUTPUT, type Built, type RunExited, type RunOutput, type StartedRun, type Tested } from '../calls';
import { defaultBuildType } from './build-type';
import type { BuildDiagnostic, TestResult, TestRun } from '../results';

/** A line a build or a program wrote. */
export interface Written {
  readonly line: string;
  readonly err: boolean;
}
/** What is done to an item now. */
export type Doing = 'build' | 'test' | 'run' | 'restore' | null;

/** What a page knows of the runs of one item. */
export interface DotnetState {
  readonly doing: Doing;
  /* the program that runs, by the id the service started it under, and what started it */
  readonly running: string | null;
  readonly command: string | null;
  readonly output: readonly Written[];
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
  clear: () => void;
}

const EMPTY: DotnetState = {
  doing: null,
  running: null,
  command: null,
  output: [],
  tested: null,
  testing: null,
  built: null,
};
/* the lines of output kept for an item, as a console keeps its last lines */
const KEPT = 4000;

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
const written = (id: string, lines: readonly Written[]): void => {
  const output = [...keptOf(id).state.output, ...lines];
  set(id, { output: output.length > KEPT ? output.slice(-KEPT) : output });
};
const linesOf = (text: string, err = false): Written[] =>
  text
    .split(/\r?\n/)
    .filter(line => line.length)
    .map(line => ({ line, err }));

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
  host.service.on(type, OUTPUT, body => {
    const told = body as RunOutput;
    const id = runOf.get(told.run);
    if (id) {
      written(id, [{ line: told.line, err: told.err }]);
    }
  });
  host.service.on(type, EXITED, body => {
    const told = body as RunExited;
    const id = runOf.get(told.run);
    if (!id) {
      return;
    }
    runOf.delete(told.run);
    written(id, [{ line: `Process finished with exit code ${told.code}.`, err: told.code !== 0 }]);
    set(id, { doing: null, running: null });
    host.shell.toast(`${host.hierarchy.byId(id)?.name ?? 'The program'} ended with exit code ${told.code}.`);
  });
};

/** The runs of an item, for a page that is not a view (the run configurations of the title bar). */
export function dotnetOf(host: ToolHost, item: Item, type: string): DotnetRuns {
  hear(host, type);
  const id = item.id;
  const refused = (error: unknown): void => {
    const message = error instanceof Error ? error.message : String(error);
    written(id, [{ line: message, err: true }]);
    host.problems.failed(item, message);
  };
  const build = async (configuration = defaultBuildType(host)): Promise<boolean> => {
    set(id, { doing: 'build', output: [{ line: `Building ${item.name} (${configuration})`, err: false }] });
    try {
      const built = await host.service.call<Built>(item, 'build', { configuration });
      written(id, [...linesOf(built.tail), { line: built.ok ? 'Build succeeded.' : 'Build failed.', err: !built.ok }]);
      host.problems.report(item, problemsOf(host, item, built.diagnostics));
      set(id, { doing: null, built: built.ok });
      return built.ok;
    } catch (error) {
      refused(error);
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
      output: [{ line: `Testing ${item.name} (${configuration})`, err: false }],
    });
    try {
      const done = await host.service.call<Tested>(item, 'test', { configuration, tests });
      written(id, linesOf(done.tail));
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
      refused(error);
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
    set(id, { doing: 'run', output: [] });
    try {
      const started = await host.service.call<StartedRun>(item, 'run', { configuration, ...options });
      runOf.set(started.run, id);
      written(id, [{ line: started.command, err: false }]);
      set(id, { running: started.run, command: started.command });
      host.shell.toast(`${item.name} started${options.debug ? ' to be debugged' : ''}.`);
    } catch (error) {
      refused(error);
      set(id, { doing: null });
    }
  };
  const restore = async (projects: readonly string[], force = false): Promise<readonly ToolProblem[] | null> => {
    set(id, { doing: 'restore', output: [{ line: 'Restoring packages', err: false }] });
    try {
      const done = await host.service.call<Built>(item, 'restore', { projects, force });
      written(id, [...linesOf(done.tail), { line: done.ok ? 'Restored.' : 'Restore failed.', err: !done.ok }]);
      set(id, { doing: null });
      return problemsOf(host, item, done.diagnostics);
    } catch (error) {
      refused(error);
      set(id, { doing: null });
      return null;
    }
  };
  const stop = (): void => {
    const running = keptOf(id).state.running;
    if (!running) {
      return;
    }
    void host.service.call(item, 'stop', { run: running }).catch(refused);
  };
  const clear = (): void => {
    set(id, { output: [] });
  };
  return { ...keptOf(id).state, build, test, run, restore, stop, clear };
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
