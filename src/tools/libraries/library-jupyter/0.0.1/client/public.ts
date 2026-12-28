/* What a page runs a notebook with (etalii.adp spec 123, FR-039, FR-042): the ways this page offers, and Python in the
   page, which is Pyodide in a worker started from the package's assets (../assets.mjs). Nothing is loaded until a kernel
   is started, which a person does by running a cell. Interrupt writes into a buffer the worker shares where the page is
   cross-origin isolated; elsewhere it ends the worker and starts it again, so what the cells had made is gone, as after
   Restart. */
import {
  PAGE_PYTHON,
  type FilesOfFolder,
  type Kernel,
  type KernelSpec,
  type Ran,
  type Status,
  type Ways,
} from '../kernel';
import { messageOf, type OutputMessage } from '../protocol';
import type { WorkerAsked, WorkerSaid } from '../pyodide/worker';
import { ignored } from '../../../../../core/log';

export {
  applied,
  type CellOutput,
  type FilesOfFolder,
  type Kernel,
  type KernelSpec,
  type KernelWire,
  made,
  messageOf,
  type MimeBundle,
  NOTHING_RAN,
  type OutputMessage,
  PAGE_PYTHON,
  type Ran,
  remoteKernel,
  type Running,
  type Status,
  type Way,
  type Ways,
  type WireMessage,
} from '../public';

/* where the worker is, beside the code of the package */
const workerUrl = (): URL => new URL('./assets/worker.js', import.meta.url);

/* a message of the kernel as the worker says it: the content of an IOPub message with its type in it */
function outputOf(json: string): OutputMessage | undefined {
  const { type, ...content } = JSON.parse(json) as { type: string } & Record<string, unknown>;
  const message = messageOf({ msg_type: type, content: { ...content, execution_count: content['count'] } });
  return message;
}

/* the worker that answers, and what it was asked that it did not answer yet */
interface Started {
  readonly worker: Worker;
  readonly runs: Map<number, { out: (message: OutputMessage) => void; done: (ran: Ran) => void }>;
  readonly asks: Map<number, (files: FilesOfFolder) => void>;
  readonly interrupt: Int32Array | undefined;
}

/** Python in the page, as a kernel; the worker is started when it is. */
export function pageKernel(notebook: { readonly folder: string; readonly files: FilesOfFolder }): Kernel {
  let status: Status = 'none';
  const watchers = new Set<(status: Status) => void>();
  const become = (now: Status): void => {
    status = now;
    for (const one of watchers) {
      one(now);
    }
  };
  let last = 0;
  let started: Promise<Started> | undefined;
  /* ends the worker, telling every run that waits that it was aborted */
  const end = (one: Started): void => {
    one.worker.terminate();
    for (const run of one.runs.values()) {
      run.done({ status: 'aborted', count: null });
    }
    one.runs.clear();
    for (const ask of one.asks.values()) {
      ask({});
    }
    one.asks.clear();
  };
  const start = (): Promise<Started> =>
    (started ??= new Promise<Started>((resolve, reject) => {
      become('starting');
      const worker = new Worker(workerUrl(), { type: 'module', name: 'plicea-python' });
      const shared = globalThis.crossOriginIsolated ? new SharedArrayBuffer(4) : undefined;
      const one: Started = {
        worker,
        runs: new Map(),
        asks: new Map(),
        interrupt: shared ? new Int32Array(shared) : undefined,
      };
      let ready = false;
      worker.onmessage = ({ data: said }: MessageEvent<WorkerSaid>) => {
        if ('started' in said) {
          ready = true;
          become('idle');
          resolve(one);
        } else if ('failed' in said) {
          if (!ready) {
            become('dead');
            started = undefined;
            worker.terminate();
            reject(new Error(`Python in the page did not start: ${said.failed}`));
          }
        } else if ('out' in said) {
          const message = outputOf(said.out);
          if (message) {
            one.runs.get(said.id)?.out(message);
          }
        } else if ('ran' in said) {
          const run = one.runs.get(said.id);
          one.runs.delete(said.id);
          if (!one.runs.size) {
            become('idle');
          }
          run?.done(JSON.parse(said.ran) as Ran);
        } else {
          one.asks.get(said.id)?.(said.written);
          one.asks.delete(said.id);
        }
      };
      worker.onerror = event => {
        event.preventDefault();
        become('dead');
        started = undefined;
        end(one);
        reject(new Error(`Python in the page ended: ${event.message || 'its worker failed'}`));
      };
      worker.postMessage({
        do: 'start',
        folder: notebook.folder,
        files: notebook.files,
        ...(shared ? { interrupt: shared } : {}),
      } satisfies WorkerAsked);
    }));
  const stop = async (): Promise<void> => {
    const was = started;
    started = undefined;
    const one = await was?.catch(ignored('library-jupyter/public'));
    if (one) {
      end(one);
    }
  };
  return {
    spec: PAGE_PYTHON,
    status: () => status,
    watch: changed => {
      watchers.add(changed);
      return () => {
        watchers.delete(changed);
      };
    },
    execute: async (code, out) => {
      const one = await start();
      const id = ++last;
      become('busy');
      return new Promise<Ran>(done => {
        one.runs.set(id, { out, done });
        one.worker.postMessage({ do: 'run', id, code } satisfies WorkerAsked);
      });
    },
    interrupt: async () => {
      const one = await started?.catch(ignored('library-jupyter/public'));
      if (!one?.runs.size) {
        return;
      }
      if (one.interrupt) {
        /* SIGINT, which Pyodide raises as KeyboardInterrupt the next time it looks */
        Atomics.store(one.interrupt, 0, 2);
        return;
      }
      await stop();
      become('none');
    },
    restart: async () => {
      await stop();
      await start();
    },
    shutdown: async () => {
      await stop();
      become('none');
    },
    written: async () => {
      const one = await started?.catch(ignored('library-jupyter/public'));
      if (!one) {
        return {};
      }
      const id = ++last;
      return new Promise<FilesOfFolder>(answer => {
        one.asks.set(id, answer);
        one.worker.postMessage({ do: 'written', id } satisfies WorkerAsked);
      });
    },
  };
}

/** The ways this page offers of running a notebook: Python in the page. */
export const pageWays: Ways = {
  offered: () => ['page'],
  specs: way => Promise.resolve(way === 'page' ? [PAGE_PYTHON] : []),
  start: (spec: KernelSpec, notebook) =>
    spec.way === 'page'
      ? new Promise<Kernel>(started => {
          started(pageKernel(notebook));
        })
      : Promise.reject(new Error(`${spec.display} runs in a way this page does not offer`)),
};
