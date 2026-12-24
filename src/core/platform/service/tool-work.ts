/* Work a tool does beside the service (etalii.adp spec 124, contracts/tool-worker.md): what takes longer than an answer
   may, as checking the types of a project, done in a worker so that nobody else's answer waits for it. A tool says the
   work in its worker/worker.ts (`work`), which its package holds as one file of its own (worker.js), and its calls and
   what it makes ready for the agent ask for it (ToolWorkers). The program runs it in a thread, the online version in a
   dedicated worker that a page lends its service, and the unit tests in the thread of the test. */

/** What a tool's worker/worker.ts exports as `work`. The request and the answer are plain data, which is copied from one
    thread to the other; the code reaches no file, no network and no page, and may keep what it made between two
    requests, as a program it parsed, though a worker is ended when nobody asked it anything for a while. */
export interface ToolWork {
  readonly run: (request: unknown) => unknown;
}

/** How long an ask may take, where it says nothing itself. */
export const WORK_LIMIT_MS = 120_000;

/** How an ask of a worker is ended before its answer. */
export interface ToolAskOptions {
  /** ends the ask: one that did not begin never runs, and the answer of one that runs is dropped */
  readonly signal?: AbortSignal;
  /** how long it may run, from when it begins; WORK_LIMIT_MS where it is not said */
  readonly timeoutMs?: number;
}

/** What a tool's service is handed to ask for work in a worker. */
export interface ToolWorkers {
  /** Asks the worker of a tool, by its folder: the asking tool itself, or one it needs. One ask runs at a time for a
      tool in a project, the others wait in the order they were asked. Refused with a sentence where the work fails or
      takes longer than it may; the next ask starts a new worker then. */
  ask: <R>(tool: string, request: unknown, options?: ToolAskOptions) => Promise<R>;
}

/** Where the code of a tool's worker comes from: the version of the tool that runs, by a key that no other version
    has. One of these is there: its file among the packages Plicea comes with, the file of a version that was loaded,
    or, in the unit tests, the work itself from the tool's folder. */
export interface WorkerSource {
  readonly tool: string;
  readonly key: string;
  /** its path below the folder of the packages (src/core/loader/packaged.ts, PACKAGES) */
  readonly packaged?: string;
  /** its path on the computer the program runs on */
  readonly file?: string;
  readonly work?: () => Promise<ToolWork>;
}

/** What is sent to a worker, and what it answers. */
export interface WorkAsked {
  readonly id: number;
  readonly request: unknown;
}
export type WorkAnswered =
  { readonly id: number; readonly answer: unknown } | { readonly id: number; readonly failed: string };

/** A worker that was started: what it is sent, and its end. */
export interface StartedWorker {
  readonly post: (word: WorkAsked) => void;
  readonly end: () => void;
}
/** What is heard of a worker. */
export interface WorkerHeard {
  readonly answered: (word: WorkAnswered) => void;
  /* it failed as a whole, as where its code cannot be read or it takes more memory than it may, and why */
  readonly failed: (reason: string) => void;
  /* it went through no fault of its own, as with the page that lent it: what it was asked is asked of another */
  readonly lost: () => void;
}
/** Starts a worker from the code of a tool, which may wait, as for a page that lends one, until the signal ends it. */
export type StartWorker = (source: WorkerSource, heard: WorkerHeard, signal: AbortSignal) => Promise<StartedWorker>;
