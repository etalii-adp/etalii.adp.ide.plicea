/* Running a notebook's cells (etalii.adp spec 123, FR-036 to FR-052): a kernel for each notebook open in the page,
   started the first time a cell of it is run and never on opening (FR-036). The cells asked for run one after another,
   each shown with [*] while it waits or runs and with its outputs as they come (FR-038); when a cell ends, its outputs
   and execution count replace those it had, as one step of Undo (FR-052, Peter's card 2026-12-19), and Run All, Run
   Above and Run Below stop at the first cell that fails (FR-051). Before the kernel starts, the files of the
   notebook's folder are handed to it (FR-044). In a collaboration only the page of the one who runs has a kernel: the
   others see the outputs as they are written, and the status this page shows (FR-050). */
import {
  applied,
  NOTHING_RAN,
  PAGE_PYTHON,
  type CellOutput,
  type FilesOfFolder,
  type Kernel,
  type KernelSpec,
  type Running,
  type Status,
} from '../../../../../libraries/library-jupyter/0.0.1/public';

/* what the editor hands a run: how a cell's outputs are written, which the editor does as one step of Undo, and what
   the files of the notebook's folder are */
export interface RunHost {
  /* writes a cell's outputs and count, by its key; false where the cell is no longer there or cannot be changed */
  readonly write: (key: string, outputs: readonly CellOutput[], count: number | null) => Promise<boolean>;
  readonly files: () => Promise<{ readonly folder: string; readonly files: FilesOfFolder }>;
  /* starts a kernel of the spec chosen (kernels.ts) */
  readonly start: (spec: KernelSpec) => Promise<Kernel>;
  /* says that something failed, in the Problems */
  readonly failed: (message: string) => void;
}

/* a cell as it is run: its key and its code */
export interface Asked {
  readonly key: string;
  readonly code: string;
}

/* how long each cell took the last time it ran, by its key, while the page is open */
export interface Timed {
  readonly ms: number;
  readonly status: 'ok' | 'error' | 'aborted';
}

/* what a notebook's running shows */
export interface RunState {
  readonly spec: KernelSpec;
  readonly status: Status;
  /* the cells that wait to run, in order, and the one that runs, with its outputs so far and when it started */
  readonly waiting: readonly string[];
  readonly current?: { readonly key: string; readonly running: Running; readonly since: number } | undefined;
  readonly timed: Readonly<Record<string, Timed>>;
}

/* a notebook's running, while the page is open */
export class Session {
  private kernel: Kernel | undefined;
  private stopWatching: (() => void) | undefined;
  private queue: Asked[] = [];
  private loop: Promise<void> | undefined;
  private state: RunState;
  private readonly watchers = new Set<() => void>();
  /* whether the kernel it runs with was looked for once the notebook opened (run-cells.ts, useSession) */
  found = false;

  constructor(spec: KernelSpec) {
    this.state = { spec, status: 'none', waiting: [], timed: {} };
  }

  get now(): RunState {
    return this.state;
  }

  watch(changed: () => void): () => void {
    this.watchers.add(changed);
    return () => {
      this.watchers.delete(changed);
    };
  }

  private set(change: Partial<RunState>): void {
    this.state = { ...this.state, ...change };
    for (const one of this.watchers) {
      one();
    }
  }

  private async started(host: RunHost): Promise<Kernel> {
    if (this.kernel) {
      return this.kernel;
    }
    this.set({ status: 'starting' });
    const kernel = await host.start(this.state.spec);
    this.kernel = kernel;
    this.stopWatching = kernel.watch(status => {
      this.set({ status });
    });
    return kernel;
  }

  /** Runs cells one after another; with stopping, the rest are not run once one fails. */
  run(cells: readonly Asked[], host: RunHost, stopping: boolean): Promise<void> {
    this.queue.push(...cells.map(cell => ({ ...cell, ...(stopping ? { stopping: true } : {}) })));
    this.set({ waiting: this.queue.map(cell => cell.key) });
    this.loop ??= this.drain(host).finally(() => {
      this.loop = undefined;
    });
    return this.loop;
  }

  private async drain(host: RunHost): Promise<void> {
    for (;;) {
      const next: (Asked & { stopping?: boolean }) | undefined = this.queue.shift();
      if (!next) {
        return;
      }
      this.set({
        waiting: this.queue.map(cell => cell.key),
        current: { key: next.key, running: NOTHING_RAN, since: Date.now() },
      });
      let kernel: Kernel;
      try {
        kernel = await this.started(host);
      } catch (error) {
        host.failed(error instanceof Error ? error.message : String(error));
        this.queue = [];
        this.set({ status: 'dead', waiting: [], current: undefined });
        return;
      }
      const since = Date.now();
      let running = NOTHING_RAN;
      let ran: Awaited<ReturnType<Kernel['execute']>>;
      try {
        ran = await kernel.execute(next.code, message => {
          running = applied(running, message);
          this.set({ current: { key: next.key, running, since } });
        });
      } catch (error) {
        /* the kernel did not start or ended: nothing more runs, and the cell keeps what it had */
        host.failed(error instanceof Error ? error.message : String(error));
        this.queue = [];
        this.set({ waiting: [], current: undefined });
        return;
      }
      const ms = Date.now() - since;
      /* the cell shows what came of it until that is written, so that it never shows what it had before */
      const written = await host.write(next.key, running.outputs, ran.count);
      this.set({ current: undefined, timed: { ...this.state.timed, [next.key]: { ms, status: ran.status } } });
      if (!written || (ran.status !== 'ok' && (next.stopping || ran.status === 'aborted'))) {
        this.queue = [];
        this.set({ waiting: [] });
      }
    }
  }

  async interrupt(): Promise<void> {
    /* what waits is not run either, as Jupyter does */
    this.queue = [];
    this.set({ waiting: [] });
    await this.kernel?.interrupt();
  }

  async restart(): Promise<void> {
    this.queue = [];
    this.set({ waiting: [] });
    await this.kernel?.restart();
  }

  async shutdown(): Promise<void> {
    this.queue = [];
    this.stopWatching?.();
    this.stopWatching = undefined;
    const kernel = this.kernel;
    this.kernel = undefined;
    await kernel?.shutdown();
    this.set({ status: 'none', waiting: [], current: undefined });
  }

  /** Runs the notebook with another kernel from now on: the one that runs is shut down, and nothing waits. */
  async choose(spec: KernelSpec): Promise<void> {
    if (spec.way === this.state.spec.way && spec.name === this.state.spec.name) {
      return;
    }
    await this.shutdown();
    this.set({ spec });
  }

  /* the files the cells wrote or changed in the notebook's folder since they were handed in */
  async written(): Promise<FilesOfFolder> {
    return (await this.kernel?.written?.()) ?? {};
  }
}

const sessions = new Map<string, Session>();

/** The running of a notebook, by its item's id: made the first time it is asked for, with no kernel started. */
export function sessionOf(item: string, spec?: KernelSpec): Session {
  let session = sessions.get(item);
  if (!session) {
    session = new Session(spec ?? DEFAULT);
    sessions.set(item, session);
  }
  return session;
}

/** Ends the running of a notebook that is closed, with its kernel. */
export async function endSession(item: string): Promise<void> {
  const session = sessions.get(item);
  sessions.delete(item);
  await session?.shutdown();
}

/* the kernel a session shows before the one of FR-040 is known: Python in the page */
const DEFAULT: KernelSpec = PAGE_PYTHON;

/** What a status is called beside the kernel. */
export const STATUS_SAID: Readonly<Record<Status, string>> = {
  none: 'Not started',
  starting: 'Starting',
  idle: 'Idle',
  busy: 'Busy',
  dead: 'Stopped',
};

/** How long a cell took, as Jupyter shows it under a cell. */
export function timeSaid(ms: number): string {
  if (ms < 1000) {
    return `${ms} ms`;
  }
  const seconds = ms / 1000;
  return seconds < 60 ? `${seconds.toFixed(1)} s` : `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} s`;
}
