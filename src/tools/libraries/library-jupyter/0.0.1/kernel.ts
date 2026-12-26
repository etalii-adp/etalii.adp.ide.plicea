/* The kernel interface of the Jupyter library (etalii.adp spec 123, contracts/kernel.md): the ways a host offers of running
   a notebook, the kernels found in each, and a kernel that runs code and says what came of it as the messages of the
   Jupyter messaging protocol (protocol.ts). Python in the page is one such kernel (client/public.ts); a Jupyter on this
   computer and a Jupyter server by its address are the others the spec names, which come with ide-io's long-lived
   processes and sockets. */
import type { OutputMessage } from './protocol';

/* how a notebook is run: Python in the page, a Jupyter on this computer, a Jupyter server at an address */
export type Way = 'page' | 'local' | 'address';
/* how a kernel stands: none started, starting, waiting for code, running code, ended by itself */
export type Status = 'none' | 'starting' | 'idle' | 'busy' | 'dead';

/* a kernel that can be started: its name as a notebook's kernelspec names it, what a person is shown, its language and
   the way it runs in */
export interface KernelSpec {
  readonly name: string;
  readonly display: string;
  readonly language: string;
  readonly way: Way;
}

/* what came of running code: ok, an error of the code, or aborted, as by Interrupt or a kernel that ended; the count is
   the kernel's execution count of the run, none where it did not run */
export interface Ran {
  readonly status: 'ok' | 'error' | 'aborted';
  readonly count: number | null;
}

/* the files of the notebook's folder, by their paths from it, as the kernel finds them beside the notebook */
export type FilesOfFolder = Readonly<Record<string, string>>;

export interface Kernel {
  readonly spec: KernelSpec;
  status: () => Status;
  /* tells of every change of the status, until what it answers is called */
  watch: (changed: (status: Status) => void) => () => void;
  /* runs code; what it says arrives in order, as it says it, and the caller applies update_display_data and
     clear_output (protocol.ts, applied) */
  execute: (code: string, out: (message: OutputMessage) => void) => Promise<Ran>;
  interrupt: () => Promise<void>;
  restart: () => Promise<void>;
  shutdown: () => Promise<void>;
  /* the files as the code left them, by their paths from the notebook's folder: those it changed or wrote since they
     were handed it, where the kernel can say so */
  readonly written?: () => Promise<FilesOfFolder>;
}

export interface Ways {
  /* what this host offers (FR-039) */
  offered: () => readonly Way[];
  specs: (way: Way) => Promise<readonly KernelSpec[]>;
  start: (spec: KernelSpec, notebook: { readonly folder: string; readonly files: FilesOfFolder }) => Promise<Kernel>;
}

/* the one kernel of Python in the page */
export const PAGE_PYTHON: KernelSpec = {
  name: 'python3',
  display: 'Python 3.14 (in the page)',
  language: 'python',
  way: 'page',
};
