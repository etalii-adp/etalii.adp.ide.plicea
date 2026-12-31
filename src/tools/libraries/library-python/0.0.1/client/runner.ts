/* What a page keeps of installing, compiling, testing and running a Python workspace or project (the calls of ../calls.ts),
   shared by every view of the item, as PyCharm's Run and Test windows show the same runs wherever they were started.
   The record of the runs, what of them goes to the Console and to the Problems, and what is said of a program that starts
   and ends, are library-code-runs'. */
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import { showOutput } from '../../../../ide/ide-console/0.0.1/client/public';
import { doingOf, runRecord, type RunState } from '../../../library-code-runs/0.0.1/client/public';
import type { GivenProgram } from '../programs';
import { runOf as countsOf, type CodeDiagnostic, type TestRun } from '../results';
import { EXITED } from '../service/calls/results';
import { programOutput } from '../service/calls/python';

/** What is done to an item now. */
export type Doing = 'install' | 'compile' | 'test' | 'run';

/** What a page knows of the runs of one item. */
export interface PythonState extends RunState {
  readonly doing: Doing | null;
  readonly tested: TestRun | null;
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
}

/** A diagnostic as the Problems say it: where it is, its code and its message. */
export const saidOf = (one: CodeDiagnostic): string =>
  (one.file ? `${one.file}${one.line ? `:${one.line}${one.column ? `:${one.column}` : ''}` : ''}: ` : '') +
  (one.code ? `${one.code}: ` : '') +
  one.message;

const record = runRecord<PythonState, CodeDiagnostic>({
  empty: { doing: null, running: null, command: null, tested: null, testing: null, built: null },
  exited: EXITED,
  program: 'The program',
  said: saidOf,
});

/** The runs of an item, for a page that is not a view (the run configurations of the title bar). */
export function pythonOf(host: ToolHost, item: Item, type: string): PythonRuns {
  const runs = record.runsOf(host, item, type);
  /* an install or compiling, which say what they did in the output and what is wrong in the Problems; one that did not
     get done and found nothing to say of the code shows its output, which says why */
  const made = (doing: 'install' | 'compile'): Promise<boolean> =>
    runs.make(
      doing,
      {},
      { key: doing, label: doing === 'install' ? 'Install' : 'Compile', again: () => void made(doing) },
      built =>
        built.ok || built.diagnostics.length
          ? []
          : [
              {
                severity: 'error',
                message: `${doing === 'install' ? 'The install' : 'Compiling'} of ${item.name} failed: ${built.tail.split('\n').at(-1) ?? ''}`,
                select: () => {
                  showOutput(item, doing);
                },
              },
            ],
    );
  const test = (tests: readonly string[] = []): Promise<TestRun | null> =>
    runs.test<TestRun>({ tests }, { key: 'test', label: 'Tests', again: () => void test(tests) }, countsOf);
  const run = (given: GivenProgram): Promise<void> =>
    runs.start(
      { ...given },
      { ...programOutput(given), again: () => void run(given) },
      `${given.program} of ${item.name} started.`,
    );
  return {
    ...runs.now(),
    install: () => made('install'),
    compile: () => made('compile'),
    test,
    run,
    stop: () => {
      runs.stop();
    },
  };
}

/** What a view shows of the runs of its item, drawn again whenever it changes. */
export function usePython(host: ToolHost, item: Item, type: string): PythonRuns {
  record.useRuns(host, item, type);
  return pythonOf(host, item, type);
}

/** Whether something is done to an item now, for a page that is not a view. */
export const stateOf = record.stateOf;
/** Calls back whenever what is done to any item changes; answers how to stop. */
export const watchRuns = record.watchRuns;
export { doingOf };
