/* The online version's worker, from a page (etalii.adp spec 105, T021, research R7): one SharedWorker for every tab of the
   site where the browser has it; elsewhere a worker of this tab's own, of which only the one holding the lock runs the
   program (src/core/client/worker/main.ts). Either way the page holds one control port to it. */

/** The control port of the worker at `url`; `alone` asks for a worker of this page alone, which ends with it. */
export function workerPort(url: string, alone = false): MessagePort {
  if (!alone && typeof SharedWorker !== 'undefined') {
    const shared = new SharedWorker(url, { type: 'module', name: 'plicea-showcase' });
    shared.port.start();
    return shared.port;
  }
  const own = new Worker(url, { type: 'module', name: 'plicea-showcase' });
  const { port1, port2 } = new MessageChannel();
  own.postMessage({ control: port2 }, [port2]);
  port1.start();
  return port1;
}
