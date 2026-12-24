/* What a page keeps of installing, building, testing and running a Node.js solution or package (the calls of
   ../calls.ts): what is being done, what the script that runs writes, and what the last run of tests came to, one record
   per item, shared by every view of the item (its designer, its Tests view and the run configurations of the title
   bar), as WebStorm's Run and Test windows show the same runs wherever they were started.

   What a build finds wrong goes to the Problems, as the item's problems (each opens its file where it names one); a call
   that is refused goes there too, as a failure of the item (host.problems.failed); a script that starts and ends is
   said in a toast. */
import { useEffect, useState } from 'preact/hooks';
import type { Item, ToolHost, ToolProblem } from '../../../../../core/client/common/tool/kit';
import { EXITED, type Built, type RunExited, type StartedRun, type Tested } from '../calls';
import { ENDED, OUTPUT, STARTED, type RunOutput, type WorkEnded, type WorkStarted } from '../following';
import type { BuildDiagnostic, TestResult, TestRun } from '../results';

/** A line a build or a program wrote. */
export interface Written {
  readonly line: string;
  readonly err: boolean;
}
/** What is done to an item now. */
export type Doing = 'install' | 'build' | 'test' | 'run' | null;

/** What a page knows of the runs of one item. */
export interface NodeState {
  readonly doing: Doing;
  /* the script that runs, by the id the service started it under, and what started it */
  readonly running: string | null;
  readonly command: string | null;
  readonly output: readonly Written[];
  readonly tested: TestRun | null;
  /* the tests that run now, by their full names; every test of the item where the list is empty */
  readonly testing: readonly string[] | null;
  readonly built: boolean | null;
  /* the installation or the build that runs, by the id the service follows it under, to stop it */
  readonly working: string | null;
  /* what was done last and has ended: an installation or a build; and whether a person stopped it */
  readonly last: 'install' | 'build' | null;
  readonly stopped: boolean;
  /* the version of the TypeScript compiler the last build ran */
  readonly compiler: string | null;
}
/** Building, testing and running an item, and what came of it. */
export interface NodeRuns extends NodeState {
  install: () => Promise<boolean>;
  build: () => Promise<boolean>;
  test: (tests?: readonly string[]) => Promise<TestRun | null>;
  /* a script of the item, or of one of its packages by the path of its package.json from the item's folder */
  run: (script: string, options?: { readonly package?: string }) => Promise<void>;
  stop: () => void;
  clear: () => void;
}

const EMPTY: NodeState = {
  doing: null,
  running: null,
  command: null,
  output: [],
  tested: null,
  testing: null,
  built: null,
  working: null,
  last: null,
  stopped: false,
  compiler: null,
};
/* the lines of output kept for an item, as a console keeps its last lines */
const KEPT = 4000;

interface Kept {
  state: NodeState;
  readonly told: Set<() => void>;
}
const kept = new Map<string, Kept>();
/* the item a program runs for, by the run's id, and the kinds whose pushes are heard */
const runOf = new Map<string, string>();
const heard = new Set<string>();
/* the items this page itself installs or builds now, whose end its own call answers */
const asked = new Set<string>();
/* what is told of every item (the title bar's run configurations) */
const watchers = new Set<() => void>();

const keptOf = (id: string): Kept => {
  let one = kept.get(id);
  if (!one) {
    kept.set(id, (one = { state: EMPTY, told: new Set() }));
  }
  return one;
};
const set = (id: string, change: Partial<NodeState>): void => {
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

/* what an installation or a build starts with in the output of an item */
const starting = (id: string, name: string, doing: WorkStarted['doing']): void => {
  const said = doing === 'install' ? 'Installing the dependencies of' : 'Building';
  set(id, { doing, output: [{ line: `${said} ${name}`, err: false }] });
};
/* what an installation or a build came to: how it ended in the output, what it wrote where that was not told as it
   came, and what is wrong in the Problems */
const finished = (host: ToolHost, item: Item, doing: WorkStarted['doing'], built: Built): void => {
  const word = doing === 'install' ? 'Install' : 'Build';
  const end = built.stopped ? 'was stopped' : built.ok ? 'succeeded' : 'failed';
  written(item.id, [...(built.told ? [] : linesOf(built.tail)), { line: `${word} ${end}.`, err: !built.ok }]);
  if (!built.stopped) {
    host.problems.report(item, problemsOf(host, item, built.unlisted ?? built.diagnostics));
  }
  set(item.id, {
    doing: null,
    working: null,
    last: doing,
    built: built.ok,
    stopped: !!built.stopped,
    compiler: built.compiler ?? null,
  });
};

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
  /* an installation or a build, which another window or the agent may have started */
  host.service.on(type, STARTED, body => {
    const { run, item: id, doing } = body as WorkStarted;
    runOf.set(run, id);
    if (!asked.has(id)) {
      starting(id, host.hierarchy.byId(id)?.name ?? '', doing);
    }
    set(id, { working: run });
  });
  host.service.on(type, ENDED, body => {
    const { run, item: id, doing, built } = body as WorkEnded<Built>;
    runOf.delete(run);
    const item = host.hierarchy.byId(id);
    if (asked.has(id)) {
      return;
    }
    if (item && built) {
      finished(host, item, doing, built);
    } else {
      set(id, { doing: null, working: null, last: doing, built: false, stopped: false });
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
    host.shell.toast(`${host.hierarchy.byId(id)?.name ?? 'The script'} ended with exit code ${told.code}.`);
  });
};

/** The runs of an item, for a page that is not a view (the run configurations of the title bar). */
export function nodeOf(host: ToolHost, item: Item, type: string): NodeRuns {
  hear(host, type);
  const id = item.id;
  const refused = (error: unknown): void => {
    const message = error instanceof Error ? error.message : String(error);
    written(id, [{ line: message, err: true }]);
    host.problems.failed(item, message);
  };
  /* an install or a build, which say what they did in the output and what is wrong in the Problems */
  const made = async (doing: 'install' | 'build'): Promise<boolean> => {
    if (keptOf(id).state.doing) {
      return false;
    }
    asked.add(id);
    starting(id, item.name, doing);
    try {
      const built = await host.service.call<Built>(item, doing, {});
      finished(host, item, doing, built);
      return built.ok;
    } catch (error) {
      refused(error);
      set(id, { doing: null, working: null, last: doing, built: false, stopped: false });
      return false;
    } finally {
      asked.delete(id);
    }
  };
  const install = (): Promise<boolean> => made('install');
  const build = (): Promise<boolean> => made('build');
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
      /* the build's problems and every test that failed, which opens the Tests view */
      host.problems.report(item, [...problemsOf(host, item, done.diagnostics), ...failuresOf(host, item, results)]);
      const tested: TestRun = {
        results,
        passed: results.filter(one => one.outcome === 'passed').length,
        failed: results.filter(one => one.outcome === 'failed').length,
        skipped: results.filter(one => one.outcome === 'skipped').length,
      };
      set(id, { doing: null, stopped: false, testing: null, tested, built: done.ok || done.run.results.length > 0 });
      return tested;
    } catch (error) {
      refused(error);
      set(id, { doing: null, testing: null });
      return null;
    }
  };
  const run = async (script: string, options: { readonly package?: string } = {}): Promise<void> => {
    const now = keptOf(id).state;
    if (now.running) {
      return;
    }
    set(id, { doing: 'run', output: [] });
    try {
      const started = await host.service.call<StartedRun>(item, 'run', { script, ...options });
      runOf.set(started.run, id);
      written(id, [{ line: started.command, err: false }]);
      set(id, { running: started.run, command: started.command });
      host.shell.toast(`${script} of ${item.name} started.`);
    } catch (error) {
      refused(error);
      set(id, { doing: null });
    }
  };
  const stop = (): void => {
    const { running, working } = keptOf(id).state;
    const run = running ?? working;
    if (!run) {
      return;
    }
    void host.service.call(item, 'stop', { run }).catch(refused);
  };
  const clear = (): void => {
    set(id, { output: [] });
  };
  return { ...keptOf(id).state, install, build, test, run, stop, clear };
}

/** What a view shows of the runs of its item, drawn again whenever it changes. */
export function useNode(host: ToolHost, item: Item, type: string): NodeRuns {
  const [, tick] = useState(0);
  useEffect(() => {
    const one = keptOf(item.id);
    const tell = () => {
      tick(n => n + 1);
    };
    one.told.add(tell);
    return () => void one.told.delete(tell);
  }, [item.id]);
  return nodeOf(host, item, type);
}

/** Whether something is done to an item now, for a page that is not a view. */
export const stateOf = (item: Item): NodeState => keptOf(item.id).state;
/** Calls back whenever what is done to any item changes; answers how to stop. */
export function watchRuns(changed: () => void): () => void {
  watchers.add(changed);
  return () => void watchers.delete(changed);
}

/** What the bar of actions says is done now. */
export const doingOf = (runs: NodeRuns): string =>
  runs.doing === 'install'
    ? 'Installing'
    : runs.doing === 'build'
      ? 'Building'
      : runs.doing === 'test'
        ? 'Testing'
        : runs.running
          ? 'Running'
          : runs.stopped
            ? 'Stopped'
            : runs.built === false
              ? 'Failed'
              : runs.built
                ? 'Done'
                : '';
