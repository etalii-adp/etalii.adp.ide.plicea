/* What a page keeps of building, checking, testing and running a Rust workspace or crate (the calls of ../calls.ts):
   what is being done, the program that runs, and what the last run of tests came to, one record per item,
   shared by every view of the item (its designer, its Tests view and the run configurations of the title bar), as
   RustRover's Run and Test windows show the same runs wherever they were started. What they write shows in the Console tool window (ide-console), where
   each can be stopped and done again.

   What a build finds wrong goes to the Problems, as the item's problems (each opens its file where it names one); a call
   that is refused goes there too, as a failure of the item (host.problems.failed); a program that starts and ends
   is said in a toast. */
import { useEffect, useState } from 'preact/hooks';
import type { Item, ToolHost, ToolProblem } from '../../../../../core/client/portal/tool/kit';
import { hearItem, startOutput, type Started } from '../../../../ide/ide-console/0.0.1/client/public';
import type { Profile } from '../calls';
import { runOf as countsOf, type BuildDiagnostic, type TestResult, type TestRun } from '../results';
import { EXITED, type Built, type RunExited, type StartedRun, type Tested } from '../calls/results';
import { programOutput } from '../calls/cargo';

/** What is done to an item now. */
export type Doing = 'build' | 'check' | 'test' | 'run';

/** What a page knows of the runs of one item. */
export interface RustState {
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
export interface RustRuns extends RustState {
  build: (profile?: Profile) => Promise<boolean>;
  check: () => Promise<boolean>;
  test: (tests?: readonly string[]) => Promise<TestRun | null>;
  /* a program of the item, or of one of its crates by the path of its Cargo.toml from the item's folder */
  run: (program: string, options?: { readonly crate?: string; readonly profile?: Profile }) => Promise<void>;
  stop: () => void;
}

const EMPTY: RustState = {
  doing: null,
  running: null,
  command: null,
  tested: null,
  testing: null,
  built: null,
};

interface Kept {
  state: RustState;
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
const set = (id: string, change: Partial<RustState>): void => {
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
  (one.file ? `${one.file}${one.line ? `:${one.line}${one.column ? `:${one.column}` : ''}` : ''}: ` : '') +
  (one.code ? `${one.code}: ` : '') +
  one.message;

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

/* the tests that failed, each a problem of the item they ran from, which opens the file it panicked in, else its Tests
   view */
const failuresOf = (host: ToolHost, item: Item, results: readonly TestResult[]): ToolProblem[] =>
  results
    .filter(one => one.outcome === 'failed')
    .map(one => ({
      severity: 'error' as const,
      message: `The test ${one.name} failed${one.message ? `: ${one.message.split('\n')[0]}` : '.'}`,
      select: () => {
        const file = one.place ? host.hierarchy.byPath(item, one.place.replace(/(?::\d+){1,2}$/, '')) : undefined;
        host.shell.openDoc(file ?? item, file ? 'text' : 'tests');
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
export function rustOf(host: ToolHost, item: Item, type: string): RustRuns {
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
  /* a build or a check, which say what they did in the output and what is wrong in the Problems */
  const made = async (
    doing: 'build' | 'check',
    given: { readonly profile?: Profile | undefined },
  ): Promise<boolean> => {
    set(id, { doing });
    const output = shown({
      key: doing,
      label: doing === 'build' ? 'Build' : 'Check',
      again: () => void made(doing, given),
    });
    try {
      const built = await host.service.call<Built>(item, doing, given);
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
  const build = (profile?: Profile): Promise<boolean> => made('build', { profile });
  const check = (): Promise<boolean> => made('check', {});
  const test = async (tests: readonly string[] = []): Promise<TestRun | null> => {
    set(id, { doing: 'test', testing: tests });
    const output = shown({ key: 'test', label: 'Tests', again: () => void test(tests) });
    try {
      const done = await host.service.call<Tested>(item, 'test', { tests });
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
      const tested = countsOf(results, done.run.ms);
      set(id, { doing: null, testing: null, tested, built: done.ok || done.run.results.length > 0 });
      return tested;
    } catch (error) {
      output.refused(error);
      set(id, { doing: null, testing: null });
      return null;
    }
  };
  const run = async (
    program: string,
    options: { readonly crate?: string; readonly profile?: Profile } = {},
  ): Promise<void> => {
    const now = keptOf(id).state;
    if (now.running) {
      return;
    }
    set(id, { doing: 'run' });
    const output = shown({ ...programOutput(program, options.crate), again: () => void run(program, options) });
    try {
      const started = await host.service.call<StartedRun>(item, 'run', { program, ...options });
      runOf.set(started.run, id);
      set(id, { running: started.run, command: started.command });
      host.shell.toast(`${program} of ${item.name} started.`);
    } catch (error) {
      output.refused(error);
      set(id, { doing: null });
    }
  };
  const stop = (): void => {
    const running = keptOf(id).state.running;
    if (!running) {
      return;
    }
    void host.service.call(item, 'stop', { run: running }).catch(failed);
  };
  return { ...keptOf(id).state, build, check, test, run, stop };
}

/** What a view shows of the runs of its item, drawn again whenever it changes. */
export function useRust(host: ToolHost, item: Item, type: string): RustRuns {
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
  }, [item.id, host, type]);
  return rustOf(host, item, type);
}

/** Whether something is done to an item now, for a page that is not a view. */
export const stateOf = (item: Item): RustState => keptOf(item.id).state;
/** Calls back whenever what is done to any item changes; answers how to stop. */
export function watchRuns(changed: () => void): () => void {
  watchers.add(changed);
  return () => void watchers.delete(changed);
}

/** What the bar of actions says is done now. */
export const doingOf = (runs: RustRuns): string =>
  runs.doing === 'build'
    ? 'Building'
    : runs.doing === 'check'
      ? 'Checking'
      : runs.doing === 'test'
        ? 'Testing'
        : runs.running
          ? 'Running'
          : runs.built === false
            ? 'Failed'
            : runs.built
              ? 'Done'
              : '';
