/* The threads the tools' workers run in where the program runs (etalii.adp spec 124, contracts/tool-worker.md;
   src/core/service/workspace/tools/tool-workers.ts): each from the text of the tool's worker.js, since the program started as
   one executable has no file to start a thread from. A thread has a limit on its memory, and one that passes it ends
   alone: the program goes on. */
import { Worker } from 'node:worker_threads';
import { readText } from '../core/files';
import { PACKAGES } from '../core/loader/packaged';
import type { StartWorker, WorkAnswered } from '../core/platform/service/tool-work';

/* the most memory the objects of a thread may take, in MB: a program with its declarations takes a few hundred */
const MEMORY_MB = 2048;

/** Starts the workers of the tools in threads; `files` gives a file the program serves, by its path from the start
    page, as the packages of the tools it comes with are. */
export const threads =
  (files: (path: string) => { readonly body: Uint8Array } | undefined): StartWorker =>
  async (source, heard) => {
    const code = source.file ? await readText(source.file) : files(`${PACKAGES}/${source.packaged ?? ''}`)?.body;
    if (code === undefined) {
      throw new Error('this Plicea has not its code');
    }
    const thread = new Worker(typeof code === 'string' ? code : new TextDecoder().decode(code), {
      eval: true,
      name: source.tool,
      /* nothing of the program's environment is the tool's to read */
      env: {},
      resourceLimits: { maxOldGenerationSizeMb: MEMORY_MB },
    });
    let ended = false;
    thread.on('message', (word: WorkAnswered) => {
      heard.answered(word);
    });
    thread.on('error', (error: Error & { code?: string }) => {
      ended = true;
      heard.failed(
        error.code === 'ERR_WORKER_OUT_OF_MEMORY' ? `it needs more than ${MEMORY_MB} MB of memory` : error.message,
      );
    });
    thread.on('exit', () => {
      if (!ended) {
        ended = true;
        heard.failed('its worker ended');
      }
    });
    /* a program that stops does not wait for it */
    thread.unref();
    return {
      post: word => {
        thread.postMessage(word);
      },
      end: () => {
        ended = true;
        void thread.terminate();
      },
    };
  };
