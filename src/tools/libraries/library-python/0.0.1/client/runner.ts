/* What a page keeps of installing, compiling, testing and running a Python workspace or project (the calls of ../calls.ts):
   what is being done, what the program that runs writes, and what the last run of tests came to, one record per item,
   shared by every view of the item (its designer, its Tests view and the run configurations of the title bar), as
   PyCharm's Run and Test windows show the same runs wherever they were started.

   What compiling finds wrong goes to the Problems, as the item's problems (each opens its file where it names one); a call
   that is refused goes there too, as a failure of the item (host.problems.failed); a program that starts and ends
   is said in a toast. */
import { useEffect, useState } from 'preact/hooks';
import type { Item, ToolHost, ToolProblem } from '../../../../../core/client/common/tool/kit';
import { EXITED, OUTPUT, type Built, type RunExited, type RunOutput, type StartedRun, type Tested } from '../calls';
import type { GivenProgram } from '../programs';
import { runOf as countsOf, type CodeDiagnostic, type TestResult, type TestRun } from '../results';

/** A line an install or a program wrote. */
export interface Written {
  readonly line: string;
  readonly err: boolean;
}
/** What is done to an item now. */
export type Doing = 'install' | 'compile' | 'test' | 'run' | null;

/** What a page knows of the runs of one item. */
export interface PythonState {
  readonly doing: Doing;
  /* the program that runs, by the id the service started it under, and what started it */
  readonly running: string | null;
  readonly command: string | null;
  readonly output: readonly Written[];
  readonly tested: TestRun | null;
  /* the tests that run now, by their full names; every test of the item where the list is empty */
  readonly testing: readonly string[] | null;
  /* whether the last install, compiling or run of tests did what it is for */
  readonly built: boolean | null;
}
/** Installing, compiling, testing and running an item, and what came of it. */
export interface PythonRuns extends PythonState {
  install: () => Promise<boolean>;
  compile: () => Promise<boolean>;
  test: (tests?: readonly string[]) => Promise<TestRun | null>;
  /* a program of the item, or of one of its projects by the path of its pyproject.toml from the item's folder, with what it
     is given on its command line */
  run: (given: GivenProgram) => Promise<void>;
  stop: () => void;
  clear: () => void;
}

const EMPTY: PythonState = {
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
  state: PythonState;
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
const set = (id: string, change: Partial<PythonState>): void => {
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
export const saidOf = (one: CodeDiagnostic): string =>
  (one.file ? `${one.file}${one.line ? `:${one.line}${one.column ? `:${one.column}` : ''}` : ''}: ` : '') +
  (one.code ? `${one.code}: ` : '') +
  one.message;

/* the problems of the code, each opening the file it names */
const problemsOf = (host: ToolHost, item: Item, found: readonly CodeDiagnostic[]): ToolProblem[] =>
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

/* what did not get done, which opens the item, whose Output page says why */
const notDone = (host: ToolHost, item: Item, said: string, tail: string): ToolProblem => ({
  severity: 'error',
  message: `${said}: ${tail.split('\n').at(-1) ?? ''}`,
  select: () => {
    host.shell.openDoc(item, 'designer');
  },
});

/* the tests that failed, each a problem of the item they ran from, which opens the file it failed in, else its Tests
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
export function pythonOf(host: ToolHost, item: Item, type: string): PythonRuns {
  hear(host, type);
  const id = item.id;
  const refused = (error: unknown): void => {
    const message = error instanceof Error ? error.message : String(error);
    written(id, [{ line: message, err: true }]);
    host.problems.failed(item, message);
  };
  /* an install or compiling, which say what they did in the output and what is wrong in the Problems */
  const made = async (doing: 'install' | 'compile'): Promise<boolean> => {
    const [word, now] = doing === 'install' ? ['The install', 'Installing'] : ['Compiling', 'Compiling'];
    set(id, { doing, output: [{ line: `${now} ${item.name}`, err: false }] });
    try {
      const built = await host.service.call<Built>(item, doing, {});
      written(id, [
        ...linesOf(built.tail),
        { line: built.ok ? `${word} succeeded.` : `${word} failed.`, err: !built.ok },
      ]);
      host.problems.report(item, [
        ...problemsOf(host, item, built.diagnostics),
        ...(built.ok || built.diagnostics.length
          ? []
          : [notDone(host, item, `${word} of ${item.name} failed`, built.tail)]),
      ]);
      set(id, { doing: null, built: built.ok });
      return built.ok;
    } catch (error) {
      refused(error);
      set(id, { doing: null, built: false });
      return false;
    }
  };
  const install = (): Promise<boolean> => made('install');
  const compile = (): Promise<boolean> => made('compile');
  const test = async (tests: readonly string[] = []): Promise<TestRun | null> => {
    set(id, { doing: 'test', testing: tests, output: [{ line: `Testing ${item.name}`, err: false }] });
    try {
      const done = await host.service.call<Tested>(item, 'test', { tests });
      written(id, linesOf(done.tail));
      /* a run of some tests keeps what the others came to last time */
      const before = keptOf(id).state.tested;
      const fresh = new Set(done.run.results.map(one => one.name));
      const results =
        tests.length && before
          ? [...before.results.filter(one => !fresh.has(one.name)), ...done.run.results]
          : done.run.results;
      /* what kept a file from being read, and every test that failed, which opens the Tests view */
      host.problems.report(item, [...problemsOf(host, item, done.diagnostics), ...failuresOf(host, item, results)]);
      const tested = countsOf(results);
      set(id, { doing: null, testing: null, tested, built: done.ok || done.run.results.length > 0 });
      return tested;
    } catch (error) {
      refused(error);
      set(id, { doing: null, testing: null });
      return null;
    }
  };
  const run = async (given: GivenProgram): Promise<void> => {
    const now = keptOf(id).state;
    if (now.running) {
      return;
    }
    set(id, { doing: 'run', output: [] });
    try {
      const started = await host.service.call<StartedRun>(item, 'run', { ...given });
      runOf.set(started.run, id);
      written(id, [...linesOf(started.before), { line: started.command, err: false }]);
      set(id, { running: started.run, command: started.command });
      host.shell.toast(`${given.program} of ${item.name} started.`);
    } catch (error) {
      refused(error);
      set(id, { doing: null });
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
  return { ...keptOf(id).state, install, compile, test, run, stop, clear };
}

/** What a view shows of the runs of its item, drawn again whenever it changes. */
export function usePython(host: ToolHost, item: Item, type: string): PythonRuns {
  const [, tick] = useState(0);
  useEffect(() => {
    const one = keptOf(item.id);
    const tell = () => {
      tick(n => n + 1);
    };
    one.told.add(tell);
    return () => void one.told.delete(tell);
  }, [item.id]);
  return pythonOf(host, item, type);
}

/** Whether something is done to an item now, for a page that is not a view. */
export const stateOf = (item: Item): PythonState => keptOf(item.id).state;
/** Calls back whenever what is done to any item changes; answers how to stop. */
export function watchRuns(changed: () => void): () => void {
  watchers.add(changed);
  return () => void watchers.delete(changed);
}

/** What the bar of actions says is done now. */
export const doingOf = (runs: PythonRuns): string =>
  runs.doing === 'install'
    ? 'Installing'
    : runs.doing === 'compile'
      ? 'Compiling'
      : runs.doing === 'test'
        ? 'Testing'
        : runs.running
          ? 'Running'
          : runs.built === false
            ? 'Failed'
            : runs.built
              ? 'Done'
              : '';
