/* The workers the tools do work in, in the online version (etalii.adp spec 124, contracts/tool-worker.md, research R2):
   the service runs in a SharedWorker, which can start no worker of its own, so it asks a page over its control port to
   start one from the address of the tool's worker.js, and is handed a port to it. This is the service's side, which its
   worker runs (src/core/client/worker/main.ts); lending.ts beside it is the page's. The worker is the page's and goes with
   it: the page holds a lock of the browser for as long as it lends one, which the service waits for, so that it hears
   of a page that was closed however it went. */
import { PACKAGES } from '../../../loader/packaged';
import { newShortGuid } from '../../../platform/ids';
import type { StartWorker, WorkAnswered } from '../../../platform/service/tool-work';
import { ignored } from '../../../log';

/** What a page is asked: to start a worker, holding the lock, and to end it. */
export type LendAsked =
  { readonly lend: number; readonly url: string; readonly lock: string } | { readonly endLent: number };
/** What a page says of a worker it lends: that it started, with the port to it, or that it failed and why. */
export type LendSaid =
  { readonly lent: number; readonly port: MessagePort } | { readonly lentFailed: number; readonly reason: string };

/* how long a page may take to answer before another is asked: one that is there answers at once, and one that is gone,
   where the browser says nothing of it, never does */
const ANSWERS_WITHIN = 3000;

export interface Lender {
  /** starts the workers of the tools in the pages (offerToolWorkers) */
  readonly start: StartWorker;
  /** a page connected, or is gone */
  readonly page: (control: MessagePort) => void;
  readonly gone: (control: MessagePort) => void;
  /** whether what a page said is of a worker it lends, which is taken in here */
  readonly heard: (word: unknown) => boolean;
}

/** Borrows workers from the pages; `base` is the address the packages of the tools are served beside. */
export function lender(base: string): Lender {
  /* the pages, the one that connected or answered last first: it is the likeliest to be there */
  const pages: MessagePort[] = [];
  let arrived: Array<() => void> = [];
  let last = 0;
  /* what waits for a page's answer, and what hears of a worker that is lent, by its number */
  const asked = new Map<number, (said: LendSaid | undefined) => void>();
  const lent = new Map<number, { readonly control: MessagePort; failed: (reason: string) => void; lost: () => void }>();

  /* a page that can be asked: the next that was not asked yet, or else, once each was, any that connects */
  const pageFor = async (tried: Set<MessagePort>, signal: AbortSignal): Promise<MessagePort> => {
    for (;;) {
      signal.throwIfAborted();
      const next = pages.find(one => !tried.has(one));
      if (next) {
        tried.add(next);
        return next;
      }
      await new Promise<void>(done => {
        const again = setTimeout(done, pages.length ? ANSWERS_WITHIN : 0x7fffffff);
        const go = (): void => {
          clearTimeout(again);
          done();
        };
        arrived.push(go);
        signal.addEventListener('abort', go, { once: true });
      });
      tried.clear();
    }
  };
  /* asks one page for a worker: what it says, or nothing where it does not answer */
  const ask = (control: MessagePort, id: number, url: string, lock: string, signal: AbortSignal) =>
    new Promise<LendSaid | undefined>(done => {
      const settled = (said: LendSaid | undefined): void => {
        clearTimeout(limit);
        asked.delete(id);
        signal.removeEventListener('abort', none);
        done(said);
      };
      const none = (): void => {
        settled(undefined);
        /* one that starts it yet is told to end it */
        control.postMessage({ endLent: id } satisfies LendAsked);
      };
      const limit = setTimeout(none, ANSWERS_WITHIN);
      signal.addEventListener('abort', none, { once: true });
      asked.set(id, settled);
      control.postMessage({ lend: id, url, lock } satisfies LendAsked);
    });

  return {
    async start(source, heard, signal) {
      if (!source.packaged) {
        throw new Error('the online version runs the tools Plicea comes with alone');
      }
      const url = new URL(`${PACKAGES}/${source.packaged}`, base).href;
      const tried = new Set<MessagePort>();
      for (;;) {
        const control = await pageFor(tried, signal);
        const id = ++last;
        /* a name no other worker has, of this service or of one before it */
        const lock = `plicea-lent-${newShortGuid()}`;
        const said = await ask(control, id, url, lock, signal);
        signal.throwIfAborted();
        if (!said) {
          continue;
        }
        if ('lentFailed' in said) {
          throw new Error(said.reason);
        }
        const { port } = said;
        const watching = new AbortController();
        const over = (): boolean => {
          watching.abort();
          port.close();
          return lent.delete(id);
        };
        lent.set(id, {
          control,
          failed: reason => {
            if (over()) {
              heard.failed(reason);
            }
          },
          lost: () => {
            if (over()) {
              heard.lost();
            }
          },
        });
        /* the page holds the lock before it answers: it is free once the page is gone */
        const locks = (globalThis.navigator as Navigator | undefined)?.locks;
        void locks
          ?.request(lock, { signal: watching.signal }, () => {
            lent.get(id)?.lost();
          })
          .catch(ignored('backends/lent'));
        port.onmessage = (event: MessageEvent) => {
          heard.answered(event.data as WorkAnswered);
        };
        return {
          post: word => {
            port.postMessage(word);
          },
          end: () => {
            over();
            control.postMessage({ endLent: id } satisfies LendAsked);
          },
        };
      }
    },
    page(control) {
      pages.unshift(control);
      const waiting = arrived;
      arrived = [];
      for (const go of waiting) {
        go();
      }
    },
    gone(control) {
      const at = pages.indexOf(control);
      if (at >= 0) {
        pages.splice(at, 1);
      }
      for (const one of [...lent.values()].filter(each => each.control === control)) {
        one.lost();
      }
    },
    heard(word) {
      if (!word || typeof word !== 'object') {
        return false;
      }
      if ('lent' in word) {
        const said = word as Extract<LendSaid, { lent: number }>;
        const waits = asked.get(said.lent);
        /* one that comes too late: the page was told to end it already */
        if (waits) {
          waits(said);
        } else {
          said.port.close();
        }
        return true;
      }
      if ('lentFailed' in word) {
        const said = word as Extract<LendSaid, { lentFailed: number }>;
        asked.get(said.lentFailed)?.(said);
        lent.get(said.lentFailed)?.failed(said.reason);
        return true;
      }
      return false;
    },
  };
}
