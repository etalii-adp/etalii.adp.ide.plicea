/* The wire's connection over a MessagePort (etalii.adp spec 105, T020, research R2): the page of the online version reaches
   the program in its worker as it reaches the program on a computer over a WebSocket, with the same envelopes. One port
   is one connection. Besides an envelope, a port carries two words of its own: `open`, with the token of the sign-in
   the worker made for the visitor, which the page's side waits for before it counts as open, and `closed`, with why,
   where the worker could not serve it. */
import { ignored } from '../../../log';
import type { Socket } from '../common/wire/socket';
import { present } from '../../../platform/present';
import { asText } from '../../../platform/as-text';

/** What the worker refuses a call with that needs the clone where it could not be brought up: the page says it as a
    storage it cannot reach, with Try Again (amendment 1, research R13). */
export const CLONE_FAILED = 'clone-failed';

/** Where the clone stands, as the worker says it (src/core/client/worker/online.ts); `gone` where there is no worker that
    serves, since it or something it runs with could not be loaded. */
export type CloneState =
  | { state: 'preparing' }
  | { state: 'ready'; outcome: string; record: { differs?: boolean } }
  | { state: 'kept'; reason: string; record: { differs?: boolean } }
  | { state: 'failed'; reason: string; asks?: boolean; gone?: boolean };

/** What a page says where the worker could not be loaded, or could not load what it runs with. */
export const NOT_STARTED = 'A part of Plicea could not be loaded from the website.';

/** What crosses a port besides the envelopes. */
export type PortWord = { open: true; session: string } | { closed: string };

export interface PortSocket extends Socket {
  /** why the other side closed it, where it said */
  readonly reason: string;
  /** the token the worker said it was open with */
  readonly session: string;
}

/**
 * A connection over `port`. The worker's side is open at once (`opened: true`) and tells the page so with `open`; the
 * page's side opens when it is told. Where `kept` is given, what is sent waits for it, in order: the worker sends an
 * answer only once what the call wrote is in the browser's database, so that a page that goes elsewhere at once, and
 * with it the worker, loses nothing.
 */
export function portSocket(
  port: MessagePort,
  { opened = false, kept }: { opened?: boolean; kept?: (() => Promise<void>) | undefined } = {},
): PortSocket {
  let closed = false;
  const early: Uint8Array[] = [];
  let sending = Promise.resolve();
  const socket: PortSocket = {
    reason: '',
    session: '',
    send: data => {
      if (!kept) {
        if (!closed) {
          port.postMessage(data);
        }
        return;
      }
      sending = sending
        .then(kept)
        .catch(ignored('service/backends/worker/port-socket'))
        .then(() => {
          if (!closed) {
            port.postMessage(data);
          }
        });
    },
    close: () => {
      if (closed) {
        return;
      }
      port.postMessage({ closed: '' } satisfies PortWord);
      end('');
    },
    onopen: null,
    onmessage: null,
    onclose: null,
  };
  const end = (reason: string) => {
    if (closed) {
      return;
    }
    closed = true;
    (socket as { reason: string }).reason = reason;
    port.close();
    socket.onclose?.();
  };
  port.onmessage = (event: MessageEvent) => {
    const data: unknown = event.data;
    if (data instanceof Uint8Array) {
      /* what arrives before the other side listens is kept for it, in order */
      if (socket.onmessage) {
        socket.onmessage(data);
      } else {
        early.push(data);
      }
    } else if (data && typeof data === 'object' && 'open' in data) {
      (socket as { session: string }).session = asText((data as { session?: unknown }).session);
      setTimeout(() => socket.onopen?.());
    } else if (data && typeof data === 'object' && 'closed' in data) {
      end(asText((data as { closed?: unknown }).closed));
    }
  };
  port.start();
  /* the side that listens later still hears what came first */
  let listening: Socket['onmessage'] = null;
  Object.defineProperty(socket, 'onmessage', {
    get: () => listening,
    set: (next: Socket['onmessage']) => {
      listening = next;
      while (next && early.length) {
        next(present(early.shift(), 'early.shift()'));
      }
    },
  });
  if (opened) {
    setTimeout(() => socket.onopen?.());
  }
  return socket;
}

/** The worker's side tells the page that its connection is open, with the visitor's token. */
export function sayOpen(port: MessagePort, session: string): void {
  port.postMessage({ open: true, session } satisfies PortWord);
}
/** The worker's side tells the page why it cannot serve it, and lets go of the port. */
export function sayClosed(port: MessagePort, reason: string): void {
  port.postMessage({ closed: reason } satisfies PortWord);
  port.close();
}
