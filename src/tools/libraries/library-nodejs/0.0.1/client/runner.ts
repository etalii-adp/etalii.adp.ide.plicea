/* What a page keeps of installing, building, testing and running a Node.js solution or package (the calls of ../calls.ts),
   shared by every view of the item, as WebStorm's Run and Test windows show the same runs wherever they were started. An
   installation or a build that another window or the agent started shows too, and can be stopped (../following.ts).
   The record of the runs, what of them goes to the Console and to the Problems, and what is said of a program that starts
   and ends, are library-code-runs'. */
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import { doingOf as doneOf, runRecord, type RunState } from '../../../library-code-runs/0.0.1/client/public';
import { ENDED, OUTPUTS, STARTED, scriptOutput, type WorkEnded, type WorkStarted } from '../following';
import { runOf as countsOf, type BuildDiagnostic, type TestRun } from '../results';
import { EXITED, type Built } from '../service/calls/results';

/** What is done to an item now. */
export type Doing = 'install' | 'build' | 'test' | 'run';

/** What a page knows of the runs of one item. */
export interface NodeState extends RunState {
  readonly doing: Doing | null;
  /* the installation or the build that runs, by the id the service follows it under, to stop it */
  readonly working: string | null;
  /* what was done last and has ended: an installation or a build; and whether a person stopped it */
  readonly last: 'install' | 'build' | null;
  readonly stopped: boolean;
  /* the version of the TypeScript compiler the last build ran */
  readonly compiler: string | null;
  readonly tested: TestRun | null;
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

/** A diagnostic as the Problems say it: where it is, its code and its message. */
export const saidOf = (one: BuildDiagnostic): string =>
  (one.file ? `${one.file}${one.line ? `(${one.line}${one.column ? `,${one.column}` : ''})` : ''}: ` : '') +
  (one.code ? `${one.code}: ` : '') +
  one.message;

/* the items this page itself installs or builds now, whose end its own call answers */
const asked = new Set<string>();

/* an installation or a build, which another window or the agent may have started */
const hears = (host: ToolHost, type: string): void => {
  host.service.on(type, STARTED, body => {
    const { run, item: id, doing } = body as WorkStarted;
    record.runs.set(run, id);
    record.set(id, { doing, working: run });
  });
  host.service.on(type, ENDED, body => {
    const { run, item: id, doing, built } = body as WorkEnded<Built>;
    record.runs.delete(run);
    const item = host.hierarchy.byId(id);
    if (asked.has(id)) {
      return;
    }
    if (item && built) {
      finished(host, item, type, doing, built);
    } else {
      record.set(id, { doing: null, working: null, last: doing, built: false, stopped: false });
    }
  });
};

const record = runRecord<NodeState, BuildDiagnostic>({
  empty: {
    doing: null,
    running: null,
    command: null,
    working: null,
    last: null,
    stopped: false,
    compiler: null,
    tested: null,
    testing: null,
    built: null,
  },
  exited: EXITED,
  program: 'The script',
  said: saidOf,
  hears,
});

/* what an installation or a build came to, and what is wrong in the Problems */
const finished = (host: ToolHost, item: Item, type: string, doing: WorkStarted['doing'], built: Built): void => {
  if (!built.stopped) {
    host.problems.report(item, record.runsOf(host, item, type).problems(built.unlisted ?? built.diagnostics));
  }
  record.set(item.id, {
    doing: null,
    working: null,
    last: doing,
    built: built.ok,
    stopped: !!built.stopped,
    compiler: built.compiler ?? null,
  });
};

/** The runs of an item, for a page that is not a view (the run configurations of the title bar). */
export function nodeOf(host: ToolHost, item: Item, type: string): NodeRuns {
  const runs = record.runsOf(host, item, type);
  /* an install or a build, whose output the Console shows and what is wrong the Problems */
  const made = async (doing: 'install' | 'build'): Promise<boolean> => {
    if (runs.now().doing) {
      return false;
    }
    asked.add(item.id);
    runs.set({ doing });
    const output = runs.shown({ ...OUTPUTS[doing], again: () => void made(doing) });
    try {
      const built = await host.service.call<Built>(item, doing, {});
      output.done(built.tail);
      finished(host, item, type, doing, built);
      return built.ok;
    } catch (error) {
      output.refused(error);
      runs.set({ doing: null, working: null, last: doing, built: false, stopped: false });
      return false;
    } finally {
      asked.delete(item.id);
    }
  };
  const test = async (tests: readonly string[] = []): Promise<TestRun | null> => {
    const tested = await runs.test<TestRun>({ tests }, { ...OUTPUTS.test, again: () => void test(tests) }, countsOf);
    if (tested) {
      runs.set({ stopped: false });
    }
    return tested;
  };
  const run = (script: string, options: { readonly package?: string } = {}): Promise<void> =>
    runs.start(
      { script, ...options },
      { ...scriptOutput(script, options.package), again: () => void run(script, options) },
      `${script} of ${item.name} started.`,
    );
  return {
    ...runs.now(),
    install: () => made('install'),
    build: () => made('build'),
    test,
    run,
    stop: () => {
      const { running, working } = runs.now();
      runs.stop(running ?? working);
    },
  };
}

/** What a view shows of the runs of its item, drawn again whenever it changes. */
export function useNode(host: ToolHost, item: Item, type: string): NodeRuns {
  record.useRuns(host, item, type);
  return nodeOf(host, item, type);
}

/** Whether something is done to an item now, for a page that is not a view. */
export const stateOf = record.stateOf;
/** Calls back whenever what is done to any item changes; answers how to stop. */
export const watchRuns = record.watchRuns;

/** What the bar of actions says is done now. */
export const doingOf = (runs: NodeRuns): string =>
  !runs.doing && !runs.running && runs.stopped ? 'Stopped' : doneOf(runs);
