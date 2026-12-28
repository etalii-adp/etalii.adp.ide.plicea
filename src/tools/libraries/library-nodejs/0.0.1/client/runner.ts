/* What a page keeps of installing, building, testing and running a Node.js solution or package (the calls of
   ../calls.ts): what is being done, the script that runs, and what the last run of tests came to, one record
   per item, shared by every view of the item (its designer, its Tests view and the run configurations of the title
   bar), as WebStorm's Run and Test windows show the same runs wherever they were started.

   What they write shows in the Console tool window (ide-console), where each can be stopped and done again.
   What a build finds wrong goes to the Problems, as the item's problems (each opens its file where it names one); a call
   that is refused goes there too, as a failure of the item (host.problems.failed); a script that starts and ends is
   said in a toast. */
import { useEffect, useState } from 'preact/hooks';
import type { Item, ToolHost, ToolProblem } from '../../../../../core/client/portal/tool/kit';
import { hearItem, startOutput, type Started } from '../../../../ide/ide-console/0.0.1/client/public';
import { ENDED, OUTPUTS, STARTED, scriptOutput, type WorkEnded, type WorkStarted } from '../following';
import type { BuildDiagnostic, TestResult, TestRun } from '../results';
import { EXITED, type Built, type RunExited, type StartedRun, type Tested } from '../calls/results';

/** What is done to an item now. */
export type Doing = 'install' | 'build' | 'test' | 'run';

/** What a page knows of the runs of one item. */
export interface NodeState {
  readonly doing: Doing | null;
  /* the script that runs, by the id the service started it under, and what started it */
  readonly running: string | null;
  readonly command: string | null;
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
}

const EMPTY: NodeState = {
  doing: null,
  running: null,
  command: null,
  tested: null,
  testing: null,
  built: null,
  working: null,
  last: null,
  stopped: false,
  compiler: null,
};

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

/* what an installation or a build came to, and what is wrong in the Problems */
const finished = (host: ToolHost, item: Item, doing: WorkStarted['doing'], built: Built): void => {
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
  /* an installation or a build, which another window or the agent may have started */
  host.service.on(type, STARTED, body => {
    const { run, item: id, doing } = body as WorkStarted;
    runOf.set(run, id);
    set(id, { doing, working: run });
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
    set(id, { doing: null, running: null });
    host.shell.toast(`${host.hierarchy.byId(id)?.name ?? 'The script'} ended with exit code ${told.code}.`);
  });
};

/** The runs of an item, for a page that is not a view (the run configurations of the title bar). */
export function nodeOf(host: ToolHost, item: Item, type: string): NodeRuns {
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
  /* an install or a build, whose output the Console shows and what is wrong the Problems */
  const made = async (doing: 'install' | 'build'): Promise<boolean> => {
    if (keptOf(id).state.doing) {
      return false;
    }
    asked.add(id);
    set(id, { doing });
    const output = shown({ ...OUTPUTS[doing], again: () => void made(doing) });
    try {
      const built = await host.service.call<Built>(item, doing, {});
      output.done(built.tail);
      finished(host, item, doing, built);
      return built.ok;
    } catch (error) {
      output.refused(error);
      set(id, { doing: null, working: null, last: doing, built: false, stopped: false });
      return false;
    } finally {
      asked.delete(id);
    }
  };
  const install = (): Promise<boolean> => made('install');
  const build = (): Promise<boolean> => made('build');
  const test = async (tests: readonly string[] = []): Promise<TestRun | null> => {
    set(id, { doing: 'test', testing: tests });
    const output = shown({ ...OUTPUTS.test, again: () => void test(tests) });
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
      const tested: TestRun = {
        results,
        passed: results.filter(one => one.outcome === 'passed').length,
        failed: results.filter(one => one.outcome === 'failed').length,
        skipped: results.filter(one => one.outcome === 'skipped').length,
      };
      set(id, { doing: null, stopped: false, testing: null, tested, built: done.ok || done.run.results.length > 0 });
      return tested;
    } catch (error) {
      output.refused(error);
      set(id, { doing: null, testing: null });
      return null;
    }
  };
  const run = async (script: string, options: { readonly package?: string } = {}): Promise<void> => {
    const now = keptOf(id).state;
    if (now.running) {
      return;
    }
    set(id, { doing: 'run' });
    const output = shown({ ...scriptOutput(script, options.package), again: () => void run(script, options) });
    try {
      const started = await host.service.call<StartedRun>(item, 'run', { script, ...options });
      runOf.set(started.run, id);
      set(id, { running: started.run, command: started.command });
      host.shell.toast(`${script} of ${item.name} started.`);
    } catch (error) {
      output.refused(error);
      set(id, { doing: null });
    }
  };
  const stop = (): void => {
    const { running, working } = keptOf(id).state;
    const run = running ?? working;
    if (!run) {
      return;
    }
    void host.service.call(item, 'stop', { run }).catch(failed);
  };
  return { ...keptOf(id).state, install, build, test, run, stop };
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
    /* what runs already, as what the agent started, shows in the Console */
    hearItem(host, item, type);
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
