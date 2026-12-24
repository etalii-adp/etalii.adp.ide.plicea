/* The workers a page lends the service of the online version (etalii.adp spec 124, research R2; lent.ts
   beside it is the service's side): asked over the page's control port, the page starts a dedicated worker from the
   address of a tool's worker.js and hands the service a port to it, so that the page itself carries nothing of what
   goes to and fro. It holds a lock of the browser while it lends one, which the browser frees when the page goes. */
import type { LendAsked, LendSaid } from './lent';

/** Lends workers to the service at the other end of a control port, for as long as the page is there. */
export function lendWorkers(control: MessagePort): void {
  const lent = new Map<number, () => void>();
  const say = (word: LendSaid, over: Transferable[] = []): void => {
    control.postMessage(word, over);
  };
  const start = async (id: number, url: string, lock: string): Promise<void> => {
    let end = (): void => undefined;
    const ended = new Promise<void>(done => {
      end = done;
    });
    lent.set(id, end);
    try {
      /* only code this site serves */
      if (new URL(url).origin !== location.origin) {
        throw new Error('its code is not of this site');
      }
      /* the lock first, so that the service that waits for it never has it before the page */
      await new Promise<void>((held, failed) => {
        navigator.locks
          .request(lock, async () => {
            held();
            await ended;
          })
          .catch(failed);
      });
      if (!lent.has(id)) {
        return;
      }
      const worker = new Worker(url);
      void ended.then(() => {
        worker.terminate();
      });
      worker.onerror = event => {
        event.preventDefault();
        if (lent.delete(id)) {
          end();
          say({ lentFailed: id, reason: event.message || 'its code could not be loaded' });
        }
      };
      const { port1, port2 } = new MessageChannel();
      worker.postMessage(null, [port1]);
      say({ lent: id, port: port2 }, [port2]);
    } catch (error) {
      if (lent.delete(id)) {
        end();
        say({ lentFailed: id, reason: error instanceof Error ? error.message : String(error) });
      }
    }
  };
  control.addEventListener('message', (event: MessageEvent) => {
    const word = event.data as LendAsked | undefined;
    if (!word || typeof word !== 'object') {
      return;
    }
    if ('lend' in word) {
      void start(word.lend, word.url, word.lock);
    } else if ('endLent' in word) {
      const end = lent.get(word.endLent);
      lent.delete(word.endLent);
      end?.();
    }
  });
}
