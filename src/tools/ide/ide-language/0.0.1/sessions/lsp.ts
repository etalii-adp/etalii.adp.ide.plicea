/* The Language Server Protocol as far as Plicea speaks it (https://microsoft.github.io/language-server-protocol/,
   etalii.adp spec 126, research R1): JSON-RPC messages, each framed as the Debug Adapter Protocol frames its own, which
   ide-debug reads and writes. A request is answered by a response with its id; a notification is answered by nothing;
   and the program asks and tells in turn. Nothing here starts a process or knows a language: what writes to the program
   and what it wrote are handed in. */
import { DapReader, dapFrame } from '../../../ide-debug/0.0.1/public';
import { nonEmpty } from '../../../../../core/platform/present';
import { ignored } from '../../../../../core/log';

/** How long a request may wait for its answer where it says nothing itself. */
export const ASK_MS = 5000;

/** How an ask is ended before its answer. */
export interface LspAskOptions {
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
}

/** What the program asks and tells in turn: a request is answered with what `asked` answers, and with the protocol's
    "method not found" where that is undefined. */
export interface LspHeard {
  told: (method: string, params: unknown) => void;
  asked: (method: string, params: unknown) => unknown;
}

/* a message as it comes: a request has an id and a method, a notification a method, a response an id */
interface LspMessage {
  readonly id?: number | string | null;
  readonly method?: string;
  readonly params?: unknown;
  readonly result?: unknown;
  readonly error?: { readonly code?: number; readonly message?: string };
}

const METHOD_NOT_FOUND = -32601;
const CANCELLED = 'cancelled';

/** An ask that got no answer: it took too long, was ended, or the program went. */
export class Unanswered extends Error {
  readonly why: 'timeout' | typeof CANCELLED | 'ended';

  constructor(why: 'timeout' | typeof CANCELLED | 'ended') {
    super(
      why === 'timeout' ? 'The language service did not answer in time.' : 'The language service was not waited for.',
    );
    this.why = why;
  }
}

/** A program spoken to in the protocol. */
export class LspClient {
  private next = 1;
  private readonly waiting = new Map<number, { done: (result: unknown) => void; refuse: (error: Error) => void }>();
  private readonly reader = new DapReader();
  private over = false;

  private readonly write: (frame: Uint8Array) => void;
  private readonly heard: LspHeard;

  constructor(write: (frame: Uint8Array) => void, heard: LspHeard) {
    this.write = write;
    this.heard = heard;
  }

  /** hands it what the program wrote */
  read(chunk: Uint8Array): void {
    for (const message of this.reader.push(chunk) as LspMessage[]) {
      if (message.method !== undefined && message.id !== undefined && message.id !== null) {
        this.answer(message.id, message.method, message.params);
      } else if (message.method !== undefined) {
        try {
          this.heard.told(message.method, message.params);
        } catch (error) {
          /* what a notification leads to is its reader's own to go wrong */ ignored('ide-language/lsp')(error);
        }
      } else if (typeof message.id === 'number') {
        const one = this.waiting.get(message.id);
        this.waiting.delete(message.id);
        if (message.error) {
          one?.refuse(new Error(nonEmpty(message.error.message) ?? 'The language service refused a request.'));
        } else {
          one?.done(message.result);
        }
      }
    }
  }

  private answer(id: number | string, method: string, params: unknown): void {
    let result: unknown;
    try {
      result = this.heard.asked(method, params);
    } catch {
      result = undefined;
    }
    this.send(
      result === undefined
        ? { jsonrpc: '2.0', id, error: { code: METHOD_NOT_FOUND, message: `${method} is not answered.` } }
        : { jsonrpc: '2.0', id, result },
    );
  }

  private send(message: object): void {
    if (!this.over) {
      this.write(dapFrame(message));
    }
  }

  /** asks the program, and answers with the result of its response; refused with Unanswered where none comes */
  ask<T = unknown>(method: string, params?: unknown, options: LspAskOptions = {}): Promise<T> {
    if (this.over) {
      return Promise.reject(new Unanswered('ended'));
    }
    const id = this.next++;
    return new Promise<T>((done, refuse) => {
      const giveUp = (why: 'timeout' | typeof CANCELLED): void => {
        if (this.waiting.delete(id)) {
          this.send({ jsonrpc: '2.0', method: '$/cancelRequest', params: { id } });
          settle(() => {
            refuse(new Unanswered(why));
          });
        }
      };
      const timer = setTimeout(() => {
        giveUp('timeout');
      }, options.timeoutMs ?? ASK_MS);
      const ended = (): void => {
        giveUp(CANCELLED);
      };
      const settle = (run: () => void): void => {
        clearTimeout(timer);
        options.signal?.removeEventListener('abort', ended);
        run();
      };
      if (options.signal?.aborted) {
        clearTimeout(timer);
        refuse(new Unanswered(CANCELLED));
        return;
      }
      options.signal?.addEventListener('abort', ended, { once: true });
      this.waiting.set(id, {
        done: result => {
          settle(() => {
            done(result as T);
          });
        },
        refuse: error => {
          settle(() => {
            refuse(error);
          });
        },
      });
      this.send({ jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) });
    });
  }

  /** tells the program, which answers nothing */
  tell(method: string, params?: unknown): void {
    this.send({ jsonrpc: '2.0', method, ...(params === undefined ? {} : { params }) });
  }

  /** refuses every request that waits, as when the program ended; nothing is written to it from then on */
  ended(): void {
    this.over = true;
    for (const one of [...this.waiting.values()]) {
      one.refuse(new Unanswered('ended'));
    }
    this.waiting.clear();
  }
}
