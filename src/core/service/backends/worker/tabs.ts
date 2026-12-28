/* The online version's worker, from a page (etalii.adp spec 105, T021, research R7): one SharedWorker for every tab of the
   site where the browser has it; elsewhere a worker of this tab's own, of which only the one holding the lock runs the
   program (src/core/client/worker/main.ts). Either way the page holds one control port to it. */

import { NOT_STARTED, type CloneState } from './port-socket';
import type { ToolSent } from '../../../loader/sent';

/* tells the page that holds `port` where the script of its worker does not load, as the worker says that something it
   runs with did not (src/core/client/worker/main.ts); an error of the script itself, which a worker of the page alone
   passes on as well, leaves it running */
function saysNotLoaded(worker: AbstractWorker, port: MessagePort): void {
  worker.addEventListener('error', event => {
    if (!(event instanceof ErrorEvent)) {
      port.dispatchEvent(
        new MessageEvent('message', {
          data: { state: 'failed', reason: NOT_STARTED, gone: true } satisfies CloneState,
        }),
      );
    }
  });
}

/** The control port of the worker at `url`; `alone` asks for a worker of this page alone, which ends with it,
    and which takes in `tools`, those the host of a collaboration sent its guest, before it serves the page. */
export function workerPort(url: string, alone = false, tools: readonly ToolSent[] = []): MessagePort {
  if (!alone && typeof SharedWorker !== 'undefined') {
    const shared = new SharedWorker(url, { type: 'module', name: 'plicea-showcase' });
    saysNotLoaded(shared, shared.port);
    shared.port.start();
    return shared.port;
  }
  const own = new Worker(url, { type: 'module', name: 'plicea-showcase' });
  const { port1, port2 } = new MessageChannel();
  saysNotLoaded(own, port1);
  own.postMessage({ control: port2, ...(tools.length ? { tools } : {}) }, [port2]);
  port1.start();
  return port1;
}
