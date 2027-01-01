/* Has a file checked by its tool beside the service, in a worker that is stopped where the check takes too long
   (worker/check-worker.ts), so that a tool whose code never ends over one file keeps nobody from the rest of Plicea. The unit
   tests, whose entry point says no such worker (src/core/loader/set.ts, CheckingApart), and a browser that starts none
   check in the service's own thread. */
import type { WorkerSource } from '../../../platform/service/tool-work';
import { ignored, log } from '../../../log';
import { checkingApart, type LoadedCode, userTools } from '../../../loader/set';
import { textFormOf } from '../../../loader/documents';
import { askShared, WorkRefused } from '../tools/tool-workers';
import { CheckLanes, type Turn } from './check-lanes';
import {
  type BesideReader,
  type CheckAnswered,
  type CheckAsked,
  type CheckJob,
  type CheckNeed,
  type CheckResult,
  checkedWith,
} from './check-job';

/** How long a check may compute before it is stopped; the time the files beside it take to read is not counted. */
export const CHECK_LIMIT_MS = 20_000;
/* how often a check is begun anew, where the worker that did it ended for what it did beside */
const BEGUN_AT_MOST = 5;

/** What kept a check from ending, in words, for the file it was of. */
export class CheckStopped extends Error {}

/** The folder of the tool that checks the files of a kind, or the files a tool without a kind keeps (its name). */
export const toolChecking = (name: string): string =>
  Object.entries(userTools().added ?? {})
    .find(([, named]) => named.name === name)?.[0]
    .replace(/^adp\//, '') ?? name;

/** Whether the tool of a kind has anything to check in a file, or to read of it where it has to. */
export const isChecked = (kind: string, strict: boolean): boolean => strict || !!userTools().checks?.[kind];

const inThisThread = (kind: string, type: string, job: CheckJob, beside?: BesideReader): Promise<CheckResult> => {
  const { reads, checks } = userTools();
  return checkedWith({ form: textFormOf(type), reads: reads[kind], checks: checks?.[kind] }, job, beside);
};

const lanes = new CheckLanes();
let last = 0;
let unstarted = false;

interface Apart {
  readonly worker: string;
  readonly text: ((path: string) => string) | undefined;
  readonly loaded: readonly LoadedCode[];
  readonly beside: BesideReader | undefined;
}
/* what a check in the worker needs of the service; nothing where it is not there */
async function given({ of, name }: CheckNeed, { text, loaded, beside }: Apart): Promise<unknown> {
  switch (of) {
    case 'beside':
      return beside?.beside(name);
    case 'besideBytes':
      return beside?.besideBytes(name);
    case 'packaged':
      return text?.(name);
    default:
      return loaded.find(one => one.key === name)?.text();
  }
}
/* the worker that checks with the versions of the tools that run: it holds one version of each, so another choice of them
   is another worker */
const sourceOf = ({ worker, loaded }: Pick<Apart, 'worker' | 'loaded'>, lane: number): WorkerSource => ({
  tool: 'the checks',
  key: [`checks ${lane}`, ...loaded.map(one => one.key)].join(' '),
  packaged: worker,
});
/* whether the worker runs at all: one whose script cannot be loaded fails like one whose check took all its memory */
async function runs(source: WorkerSource): Promise<boolean> {
  try {
    return (await askShared(source, { there: true } satisfies CheckAsked, { timeoutMs: CHECK_LIMIT_MS })) === true;
  } catch {
    return false;
  }
}
async function inWorker(job: CheckJob, apart: Apart, lane: number): Promise<CheckResult> {
  const loaded = apart.loaded.map(({ tool, key, imports }) => ({ tool, key, imports }));
  const source = sourceOf(apart, lane);
  const ask = async (asked: CheckAsked): Promise<CheckAnswered> =>
    (await askShared(source, asked, { timeoutMs: CHECK_LIMIT_MS })) as CheckAnswered;
  for (let begun = 0; begun < BEGUN_AT_MOST; begun++) {
    const run = ++last;
    let answer = await ask({ run, job, loaded });
    while ('needs' in answer) {
      const values = await Promise.all(
        answer.needs.map(async need => ({ need, value: await given(need, apart).catch(ignored('workspace/checks')) })),
      );
      answer = await ask({ run, given: values });
    }
    if ('result' in answer) {
      return answer.result;
    }
  }
  throw new Error('it was begun anew too often');
}

/** Whether files are checked in a worker. */
export const checksApart = (): boolean => !!checkingApart().checking && !unstarted;

/** Has the worker started before the first file is checked, where files are checked in one, so that whoever opens a
    project does not wait for it. */
export function readyToCheck(): void {
  const { checking, loaded = [] } = checkingApart();
  if (checking && !unstarted) {
    void runs(sourceOf({ worker: checking.worker, loaded }, 0));
  }
}

/** Checks a file of a kind by its tool. Throws CheckStopped where the check was stopped. */
export async function askCheck(
  kind: { readonly name: string; readonly type: string },
  job: Omit<CheckJob, 'tool'>,
  beside?: BesideReader,
  turn?: Turn,
): Promise<CheckResult> {
  const whole = { ...job, tool: toolChecking(kind.name) };
  const { checking, loaded = [] } = checkingApart();
  if (!checking || unstarted) {
    return inThisThread(kind.name, kind.type, whole, beside);
  }
  try {
    const apart = { worker: checking.worker, text: checking.text, loaded, beside };
    return await lanes.in(lane => inWorker(whole, apart, lane), turn);
  } catch (error) {
    if (!(error instanceof WorkRefused)) {
      throw error;
    }
    if (
      error.why === 'unstarted' ||
      (error.why === 'failed' && !(await runs(sourceOf({ worker: checking.worker, loaded }, 0))))
    ) {
      unstarted = true;
      log.warn(
        'workspace/checks',
        `Files are checked in the service's own thread, in which nothing stops a check`,
        error,
      );
      return inThisThread(kind.name, kind.type, whole, beside);
    }
    throw new CheckStopped(error.reason);
  }
}
