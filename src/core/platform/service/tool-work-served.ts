/* What a tool's worker.js runs around the tool's work (scripts/tool-package.mjs puts it in each): it answers what is
   asked of it over the port it has. A thread of the program has one to the thread that started it; a worker in a page
   is handed one with its first message, whose other end the page gave the service (src/core/service/backends/worker/
   lending.ts). It is code of its own in every package, so it imports nothing but types. */
import type { ToolWork, WorkAnswered, WorkAsked } from './tool-work';

/* the ends of a port as a thread of Node.js and a worker of a browser have them */
interface NodePort {
  on: (name: 'message', heard: (word: unknown) => void) => void;
  postMessage: (word: unknown) => void;
}
interface Scope {
  /* Node.js answers its own modules without an import, which a worker in a browser would fail on */
  readonly process?: { readonly getBuiltinModule?: (name: string) => { readonly parentPort: NodePort | null } };
  onmessage: ((event: MessageEvent) => void) | null;
}

/** Serves a tool's work in the worker this runs in. */
export function serveWork(work: ToolWork): void {
  const answered = async (asked: WorkAsked, post: (word: WorkAnswered) => void): Promise<void> => {
    try {
      post({ id: asked.id, answer: await work.run(asked.request) });
    } catch (error) {
      /* what the work threw, or an answer that cannot be copied to another thread */
      post({ id: asked.id, failed: error instanceof Error ? error.message : String(error) });
    }
  };
  const scope = globalThis as unknown as Scope;
  const parent = scope.process?.getBuiltinModule?.('node:worker_threads').parentPort;
  if (parent) {
    parent.on('message', word => {
      void answered(word as WorkAsked, answer => {
        parent.postMessage(answer);
      });
    });
    return;
  }
  scope.onmessage = event => {
    const port = event.ports[0];
    if (!port) {
      return;
    }
    scope.onmessage = null;
    port.onmessage = asked => {
      void answered(asked.data as WorkAsked, answer => {
        port.postMessage(answer);
      });
    };
  };
}
