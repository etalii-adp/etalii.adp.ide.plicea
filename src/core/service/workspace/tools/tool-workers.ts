/* The workers the tools do work in beside the service (etalii.adp spec 124, contracts/tool-worker.md;
   src/core/platform/service/tool-work.ts). Each project has a line of its own for each tool whose worker is asked: one ask
   runs at a time, the others wait in their order, and the worker is kept between two asks, so that what it read is not
   read again, until nobody asked it anything for a while. How a worker is started is the entry point's to say
   (offerToolWorkers): the program starts a thread (src/service/tool-threads.ts), the online version asks a page for one
   (src/core/service/backends/worker/lent.ts). The unit tests, which say nothing, run the work of a tool's folder in their own
   thread. */
import { ignored } from '../../../log';
import { Refused } from '../../../storage/backend';
import { allTools } from '../../../loader/set';
import {
  WORK_LIMIT_MS,
  type StartedWorker,
  type StartWorker,
  type ToolAskOptions,
  type ToolWorkers,
  type WorkAnswered,
  type WorkerSource,
} from '../../../platform/service/tool-work';

/* how long a worker nobody asks anything is kept */
const IDLE_MS = 5 * 60_000;

/* the work of a tool's folder, in this thread */
const here: StartWorker = async (source, heard) => {
  const work = await source.work?.();
  if (!work) {
    throw new Error('this Plicea starts no workers');
  }
  let ended = false;
  const told = (word: WorkAnswered): void => {
    if (!ended) {
      heard.answered(word);
    }
  };
  return {
    post: ({ id, request }) => {
      /* what refuses the request, a copy that cannot be made included, is an answer that failed */
      void new Promise(done => {
        done(work.run(structuredClone(request)));
      }).then(
        answer => {
          told({ id, answer: structuredClone(answer) });
        },
        (error: unknown) => {
          told({ id, failed: wordsOf(error) });
        },
      );
    },
    end: () => {
      ended = true;
    },
  };
};
let start: StartWorker = here;
/** Sets how the workers are started where this runs; said once by the entry point as it starts. */
export function offerToolWorkers(starts: StartWorker): void {
  start = starts;
}

const wordsOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));
/* why an ask was ended: what its signal says, as an error */
const endedBy = (signal: AbortSignal | undefined): Error =>
  signal?.reason instanceof Error ? signal.reason : new DOMException('It was ended.', 'AbortError');
const unavailable = (message: string): Refused => new Refused('unavailable', message);
/** Why an ask was not answered, for who goes on without the answer: no worker could be started, the work took longer
    than it may (late), or it failed, as for taking too much memory; and what there is to say of it beside that. */
export class WorkRefused extends Refused {
  readonly why: 'unstarted' | 'late' | 'failed';
  readonly reason: string;
  constructor(message: string, why: WorkRefused['why'], reason: string) {
    super('unavailable', message);
    this.why = why;
    this.reason = reason;
  }
}

/* one ask, from when it was made until it is answered, refused or ended by who asked */
interface Ask {
  readonly request: unknown;
  readonly timeoutMs: number;
  readonly answer: (value: unknown) => void;
  readonly refuse: (error: unknown) => void;
  /* whether who asked has heard how it went, or no longer wants to */
  over: boolean;
  /* whether it is asked again, of another worker than the one that was lost with it */
  again: boolean;
}

/* The asks of one project of one version of a tool's worker, and that worker while there is one. */
class Line {
  private readonly waiting: Ask[] = [];
  private running: { readonly ask: Ask; readonly id: number; limit?: ReturnType<typeof setTimeout> } | undefined;
  private worker: StartedWorker | undefined;
  private starting: AbortController | undefined;
  private idle: ReturnType<typeof setTimeout> | undefined;
  private last = 0;
  /* raised with every worker that ends, so that what is still heard of one that ended is not taken for the next's */
  private turn = 0;

  private readonly source: WorkerSource;
  private readonly gone: () => void;

  constructor(source: WorkerSource, gone: () => void) {
    this.source = source;
    this.gone = gone;
  }

  ask(request: unknown, { signal, timeoutMs = WORK_LIMIT_MS }: ToolAskOptions): Promise<unknown> {
    return new Promise((done, failed) => {
      if (signal?.aborted) {
        failed(endedBy(signal));
        return;
      }
      const ended = (): void => {
        one.over = true;
        const at = this.waiting.indexOf(one);
        if (at >= 0) {
          this.waiting.splice(at, 1);
        }
        failed(endedBy(signal));
      };
      const once =
        <T>(told: (value: T) => void) =>
        (value: T): void => {
          one.over = true;
          signal?.removeEventListener('abort', ended);
          told(value);
        };
      const one: Ask = { request, timeoutMs, answer: once(done), refuse: once(failed), over: false, again: false };
      signal?.addEventListener('abort', ended, { once: true });
      this.waiting.push(one);
      this.next();
    });
  }

  /* begins the next ask where none runs, and counts down to the end of the worker where none waits */
  private next(): void {
    if (this.running) {
      return;
    }
    clearTimeout(this.idle);
    const ask = this.waiting.shift();
    if (!ask) {
      this.idle = setTimeout(() => {
        this.close('');
      }, IDLE_MS);
      (this.idle as { unref?: () => void }).unref?.();
      return;
    }
    this.running = { ask, id: ++this.last };
    void this.begin(this.running).catch(ignored('workspace/tool-workers'));
  }

  private async begin(running: NonNullable<Line['running']>): Promise<void> {
    const { ask, id } = running;
    if (!this.worker) {
      const turn = this.turn;
      const starting = (this.starting = new AbortController());
      const mine =
        <T extends unknown[]>(told: (...of: T) => void) =>
        (...of: T): void => {
          if (turn === this.turn) {
            told(...of);
          }
        };
      try {
        const worker = await (this.source.work ? here : start)(
          this.source,
          {
            answered: mine(word => {
              this.answered(word);
            }),
            failed: mine(reason => {
              this.fail(`The work of ${this.source.tool} failed: ${reason}`, 'failed', reason);
            }),
            lost: mine(() => {
              this.lost();
            }),
          },
          starting.signal,
        );
        if (turn !== this.turn) {
          worker.end();
          return;
        }
        this.worker = worker;
      } catch (error) {
        if (turn === this.turn) {
          this.fail(
            `The worker of ${this.source.tool} could not be started: ${wordsOf(error)}`,
            'unstarted',
            wordsOf(error),
          );
        }
        return;
      } finally {
        if (this.starting === starting) {
          this.starting = undefined;
        }
      }
    }
    /* ended by who asked while its worker was started: it never runs */
    if (ask.over) {
      this.running = undefined;
      this.next();
      return;
    }
    running.limit = setTimeout(() => {
      const late = `took longer than ${Math.round(ask.timeoutMs / 1000)} seconds and was stopped`;
      this.fail(`The work of ${this.source.tool} ${late}.`, 'late', `it ${late}`);
    }, ask.timeoutMs);
    try {
      this.worker.post({ id, request: ask.request });
    } catch (error) {
      /* a request that cannot be copied to another thread: the worker never heard it */
      this.settle(running);
      ask.refuse(unavailable(`The work of ${this.source.tool} could not be asked for: ${wordsOf(error)}`));
      this.next();
    }
  }

  private settle(running: NonNullable<Line['running']>): void {
    clearTimeout(running.limit);
    this.running = undefined;
  }
  private answered(word: WorkAnswered): void {
    const { running } = this;
    if (!running || running.id !== word.id) {
      return;
    }
    if ('failed' in word) {
      this.fail(`The work of ${this.source.tool} failed: ${word.failed}`, 'failed', word.failed);
      return;
    }
    this.settle(running);
    if (!running.ask.over) {
      running.ask.answer(word.answer);
    }
    this.next();
  }
  /* ends the worker, refuses what ran in it, and goes on with a new one where more is asked */
  private fail(message: string, why: WorkRefused['why'], reason: string): void {
    const { running } = this;
    this.end();
    if (running) {
      this.settle(running);
      if (!running.ask.over) {
        running.ask.refuse(new WorkRefused(message, why, reason));
      }
    }
    this.next();
  }
  /* the worker went with the page that lent it: what ran is asked again, once */
  private lost(): void {
    const { running } = this;
    if (running?.ask.again) {
      const lost = 'was lost twice with the page that did it';
      this.fail(`The work of ${this.source.tool} ${lost}.`, 'unstarted', `it ${lost}`);
      return;
    }
    this.end();
    if (running) {
      this.settle(running);
      if (!running.ask.over) {
        running.ask.again = true;
        this.waiting.unshift(running.ask);
      }
    }
    this.next();
  }
  private end(): void {
    this.turn++;
    this.starting?.abort();
    this.worker?.end();
    this.worker = undefined;
  }
  /* ends the line: its worker, and what waits in it, which is refused */
  close(message: string): void {
    clearTimeout(this.idle);
    const left = [...(this.running ? [this.running.ask] : []), ...this.waiting.splice(0)];
    this.end();
    if (this.running) {
      this.settle(this.running);
    }
    this.gone();
    for (const ask of left) {
      if (!ask.over) {
        ask.refuse(unavailable(message));
      }
    }
  }
}

/* the lines there are, by the project and the version of the tool */
const lines = new Map<string, { readonly project: string; readonly key: string; readonly line: Line }>();
const lineOf = (project: string, source: WorkerSource): Line => {
  const at = `${project}\n${source.key}`;
  let one = lines.get(at);
  if (!one) {
    const line = new Line(source, () => {
      if (lines.get(at)?.line === line) {
        lines.delete(at);
      }
    });
    lines.set(at, (one = { project, key: source.key, line }));
  }
  return one.line;
};

/** Asks a worker that is no tool's, as the one that checks files, which every project shares. */
export const askShared = (source: WorkerSource, request: unknown, options: ToolAskOptions = {}): Promise<unknown> =>
  lineOf('', source).ask(request, options);

/** The workers a tool may ask in a project, by its folder: its own and those of the tools it needs, each of the version
    the project runs. */
export function workersFor(tool: string, project: string): ToolWorkers {
  return {
    ask: async <R>(asked: string, request: unknown, options: ToolAskOptions = {}): Promise<R> => {
      const said = (of: string) => allTools().find(set => set.workers?.[of])?.workers?.[of];
      if (!said(tool)?.asks.includes(asked)) {
        throw unavailable(`${tool} may not ask the worker of ${asked}: it does not say that it needs it.`);
      }
      const source = said(asked)?.source;
      if (!source) {
        throw unavailable(`${asked} has no worker here.`);
      }
      return (await lineOf(project, source).ask(request, options)) as R;
    },
  };
}
/** Ends the workers of a version of a tool, by its key, once it is unloaded. */
export function endWorkersOf(key: string): void {
  for (const one of [...lines.values()].filter(each => each.key === key)) {
    one.line.close('This version of the tool was unloaded.');
  }
}
/** Ends the workers of a project, once it is closed. */
export function endWorkersIn(project: string): void {
  for (const one of [...lines.values()].filter(each => each.project === project)) {
    one.line.close('The project was closed.');
  }
}
/** How many workers' lines there are, for the tests. */
export const linesOpen = (): number => lines.size;
