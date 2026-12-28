/* What a page keeps of building, testing and running the code of an item: what is being done, the program that runs, and
   what the last run of tests came to, one record per item, shared by every view of the item (its designer, its Tests
   view and the run configurations of the title bar), so that they show the same runs wherever they were started. The
   library of a language makes its runs of it, with what that language can do: a build, an install, a check.

   What is done writes to the Console tool window (ide-console), where it can be stopped and done again. What a build
   finds wrong goes to the Problems, as the item's problems; a call that is refused goes there too, as a failure of the
   item; a program that starts and ends is said in a toast. */
import { useEffect, useState } from 'preact/hooks';
import type { Item, ToolHost, ToolProblem } from '../../../../../core/client/portal/tool/kit';
import { hearItem, startOutput, type Started } from '../../../../ide/ide-console/0.0.1/client/public';
import { resultsAfter, type Counted, type Diagnostic, type Result } from '../results';
import { failuresOf, problemsOf } from './problems';

/** What a page knows of the runs of one item. */
export interface RunState {
  /* what is done to it now: a test, a run, or what else its language can do */
  readonly doing: string | null;
  /* the program that runs, by the id the service started it under, and what started it */
  readonly running: string | null;
  readonly command: string | null;
  readonly tested: Counted<Result> | null;
  /* the tests that run now, by their full names; every test of the item where the list is empty */
  readonly testing: readonly string[] | null;
  /* whether what was done last did what it is for; null where nothing was */
  readonly built: boolean | null;
}
/* the topic and the body with which the service tells that a program ended */
interface Exited {
  readonly run: string;
  readonly code: number;
}
/* what the service answers of what it built, tested and started */
interface Made {
  readonly ok: boolean;
  readonly tail: string;
  readonly diagnostics: readonly Diagnostic[];
}
interface Ran<Run> extends Made {
  readonly run: Run;
}

/* what the service is given with a call */
type Given = Readonly<Record<string, unknown>>;

/** What a language says of its runs. */
export interface Language<State extends RunState, One extends Diagnostic> {
  /* an item nothing was done to yet */
  readonly empty: State;
  /* the topic its service tells the end of a program under, and what a program is called in it */
  readonly exited: string;
  readonly program: string;
  /* a diagnostic as the Problems say it: where it is, its code and its message */
  readonly said: (one: One) => string;
  /* what else the service of a kind tells the page, heard once for each kind */
  readonly hears?: (host: ToolHost, type: string) => void;
}

/** What is done to one item. */
export interface ItemRuns<State extends RunState, One extends Diagnostic> {
  readonly now: () => State;
  readonly set: (change: Partial<State>) => void;
  /* the output of what is done now in the Console, which can do it again; what it was refused with goes there and to the
     Problems */
  readonly shown: (started: Started) => { done: (tail: string) => void; refused: (error: unknown) => void };
  readonly problems: (found: readonly One[]) => ToolProblem[];
  /* asks the service to build, or what its language has like it, and lists what is wrong in the Problems, with what else
     its language says of it; answers whether it did what it is for */
  readonly make: (
    doing: State['doing'] & string,
    given: Given,
    output: Started,
    also?: (built: Made) => ToolProblem[],
  ) => Promise<boolean>;
  /* runs the tests named, or every test, and lists those that failed in the Problems */
  readonly test: <Run extends Counted<Result>>(
    given: Given & { readonly tests: readonly string[] },
    output: Started,
    counted: (results: Run['results'], run: Run) => Run,
  ) => Promise<Run | null>;
  /* starts a program, unless one runs already */
  readonly start: (given: Given, output: Started, said: string) => Promise<void>;
  /* stops the program that runs, or what is named */
  readonly stop: (run?: string | null) => void;
}

/** The runs a page keeps for one language. */
export interface RunRecord<State extends RunState, One extends Diagnostic> {
  /** Whether something is done to an item now, for a page that is not a view. */
  readonly stateOf: (item: Item) => State;
  readonly set: (id: string, change: Partial<State>) => void;
  /** Which item a run is for, by the run's id. */
  readonly runs: Map<string, string>;
  /** Calls back whenever what is done to any item changes; answers how to stop. */
  readonly watchRuns: (changed: () => void) => () => void;
  /** Draws a view again whenever what is done to its item changes. */
  readonly useRuns: (host: ToolHost, item: Item, type: string) => void;
  /** What is done to an item, for a view or for a page that is not one. */
  readonly runsOf: (host: ToolHost, item: Item, type: string) => ItemRuns<State, One>;
}

/** Makes the record of the runs of one language. */
export function runRecord<State extends RunState, One extends Diagnostic>(
  language: Language<State, One>,
): RunRecord<State, One> {
  interface Kept {
    state: State;
    readonly told: Set<() => void>;
  }
  const kept = new Map<string, Kept>();
  /* the item a program runs for, by the run's id, and the kinds whose pushes are heard */
  const runs = new Map<string, string>();
  const heard = new Set<string>();
  /* what is told of every item (the title bar's run configurations) */
  const watchers = new Set<() => void>();

  const keptOf = (id: string): Kept => {
    const one = kept.get(id) ?? { state: language.empty, told: new Set() };
    kept.set(id, one);
    return one;
  };
  const set = (id: string, change: Partial<State>): void => {
    const one = keptOf(id);
    one.state = { ...one.state, ...change };
    for (const tell of [...one.told, ...watchers]) {
      tell();
    }
  };
  /* what every language keeps, which the state of one adds to */
  const mark = (id: string, change: Partial<RunState>): void => {
    set(id, change as Partial<State>);
  };

  /* hears what the service of a kind tells of the programs it runs, once for each kind */
  const hear = (host: ToolHost, type: string): void => {
    if (heard.has(type)) {
      return;
    }
    heard.add(type);
    language.hears?.(host, type);
    host.service.on(type, language.exited, body => {
      const told = body as Exited;
      const id = runs.get(told.run);
      if (!id) {
        return;
      }
      runs.delete(told.run);
      mark(id, { doing: null, running: null });
      host.shell.toast(`${host.hierarchy.byId(id)?.name ?? language.program} ended with exit code ${told.code}.`);
    });
  };

  const runsOf = (host: ToolHost, item: Item, type: string): ItemRuns<State, One> => {
    hear(host, type);
    const id = item.id;
    const now = (): State => keptOf(id).state;
    const failed = (error: unknown): string => {
      const message = error instanceof Error ? error.message : String(error);
      host.problems.failed(item, message);
      return message;
    };
    const shown = (started: Started) => {
      const output = startOutput(host, item, type, started);
      return {
        done: output.done,
        refused: (error: unknown): void => {
          output.refused(failed(error));
        },
      };
    };
    const problems = (found: readonly One[]): ToolProblem[] => problemsOf(host, item, found, language.said);
    return {
      now,
      set: change => {
        set(id, change);
      },
      shown,
      problems,
      make: async (
        doing: State['doing'] & string,
        given: Given,
        started: Started,
        also?: (built: Made) => ToolProblem[],
      ) => {
        mark(id, { doing });
        const output = shown(started);
        try {
          const built = await host.service.call<Made>(item, doing, given);
          output.done(built.tail);
          host.problems.report(item, [...problems(built.diagnostics as readonly One[]), ...(also?.(built) ?? [])]);
          mark(id, { doing: null, built: built.ok });
          return built.ok;
        } catch (error) {
          output.refused(error);
          mark(id, { doing: null, built: false });
          return false;
        }
      },
      test: async <Run extends Counted<Result>>(
        given: Given & { readonly tests: readonly string[] },
        started: Started,
        counted: (results: Run['results'], run: Run) => Run,
      ) => {
        const { tests } = given;
        mark(id, { doing: 'test', testing: tests });
        const output = shown(started);
        try {
          const done = await host.service.call<Ran<Run>>(item, 'test', given);
          output.done(done.tail);
          const results = resultsAfter(now().tested?.results, done.run.results, tests.length > 0);
          /* what kept the tests from being built or read, and every test that failed */
          host.problems.report(item, [
            ...problems(done.diagnostics as readonly One[]),
            ...failuresOf(host, item, results),
          ]);
          const tested = counted(results, done.run);
          mark(id, { doing: null, testing: null, tested, built: done.ok || done.run.results.length > 0 });
          return tested;
        } catch (error) {
          output.refused(error);
          mark(id, { doing: null, testing: null });
          return null;
        }
      },
      start: async (given, started, said) => {
        if (now().running) {
          return;
        }
        mark(id, { doing: 'run' });
        const output = shown(started);
        try {
          const { run, command } = await host.service.call<{ run: string; command: string }>(item, 'run', given);
          runs.set(run, id);
          mark(id, { running: run, command });
          host.shell.toast(said);
        } catch (error) {
          output.refused(error);
          mark(id, { doing: null });
        }
      },
      stop: (run = now().running) => {
        if (run) {
          void host.service.call(item, 'stop', { run }).catch(failed);
        }
      },
    };
  };

  return {
    stateOf: item => keptOf(item.id).state,
    set,
    runs,
    watchRuns: changed => {
      watchers.add(changed);
      return () => void watchers.delete(changed);
    },
    useRuns: (host, item, type) => {
      const [, tick] = useState(0);
      useEffect(() => {
        const one = keptOf(item.id);
        const tell = (): void => {
          tick(n => n + 1);
        };
        one.told.add(tell);
        /* what runs already, as what the agent started, shows in the Console */
        hearItem(host, item, type);
        return () => void one.told.delete(tell);
      }, [item.id, host, type]);
    },
    runsOf,
  };
}

/* what the bar of actions says of what is done, by what its languages can do */
const DOING: Readonly<Record<string, string>> = {
  install: 'Installing',
  compile: 'Compiling',
  build: 'Building',
  check: 'Checking',
  restore: 'Restoring',
  test: 'Testing',
};
/** What the bar of actions says is done now, or what came of what was done last. */
export function doingOf({ doing, running, built }: Pick<RunState, 'doing' | 'running' | 'built'>): string {
  const now = doing && DOING[doing];
  if (now) {
    return now;
  }
  if (running) {
    return 'Running';
  }
  return built === null ? '' : built ? 'Done' : 'Failed';
}
