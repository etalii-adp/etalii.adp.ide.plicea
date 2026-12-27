/* The requests of the online version's clone, asked again where GitHub hands out nothing for a moment. The relay reaches
   GitHub from addresses it shares with many others, and GitHub now and then answers those with 403, 429 or an error of
   its own; asked a moment later it answers as ever. A request that falls silent is given up and asked again too, so
   that a page never waits for one that says nothing more. */
import type { BrowserGitSettings } from '../../git/browser';
import { log } from '../../log';

type Http = NonNullable<BrowserGitSettings['http']>;
type Asked = Parameters<Http['request']>[0];
type Answered = Awaited<ReturnType<Http['request']>>;

/** How long to wait before each further try, in ms. A first visit has nothing to show meanwhile; together with the tries
    these stay under the 10 seconds after which a page says that the repository cannot be read (spec 105, SC-006). */
export const FIRST_VISIT: readonly number[] = [1000, 2000, 4000];
/** The same where the browser keeps a clone, which it can work from at once. */
export const LATER_VISIT: readonly number[] = [1000];
/** How long an answer may say nothing, in ms, before it is given up. */
export const SILENT = 20_000;

/** How long to wait before each time the repository is asked for again once the page said that it cannot be read, in ms:
    for about four minutes, after which Try Again is the person's. */
export const BEHIND: readonly number[] = [15_000, 30_000, 60_000, 60_000, 60_000];

/** How long to wait before each further try at a file of Plicea itself that did not load, in ms. */
export const FILES: readonly number[] = [500, 1500, 4000];

/** What `ask` answers, asked again after each of `waits` where it fails: a file of the site that is refused once, as while
    a new version is published, does not stop the start. */
export async function repeated<T>(ask: () => Promise<T>, waits: readonly number[] = FILES): Promise<T> {
  for (const wait of waits) {
    try {
      return await ask();
    } catch (error) {
      log.warn('worker', 'A file of Plicea could not be loaded, and is asked for again', error);
      await new Promise(done => setTimeout(done, wait));
    }
  }
  return ask();
}

/** Whether an answer of this status is one that passes, so that asking again may help. */
export const passing = (status: number): boolean => status === 403 || status === 408 || status === 429 || status >= 500;

/* `what`, or a failure where it takes longer than `ms` */
async function within<T>(what: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const silent = new Promise<never>((_, failed) => {
    timer = setTimeout(() => {
      failed(new Error(`the answer stopped for ${ms / 1000} s`));
    }, ms);
  });
  try {
    return await Promise.race([what, silent]);
  } finally {
    clearTimeout(timer);
  }
}

async function once(http: Http, asked: Asked, silent: number): Promise<Answered> {
  const going = new AbortController();
  try {
    const answer = await within(http.request({ ...asked, signal: going.signal }), silent);
    /* all of it is read here, so that an answer that breaks off is asked for again as a whole */
    const read: Uint8Array[] = [];
    if (answer.body) {
      const parts = answer.body[Symbol.asyncIterator]();
      for (;;) {
        const part = await within(parts.next(), silent);
        if (part.done) {
          break;
        }
        read.push(part.value);
      }
    }
    return { ...answer, body: given(read) };
  } catch (error) {
    going.abort();
    throw error;
  }
}

/* what was read, as a body that is read again */
function given(parts: readonly Uint8Array[]): AsyncIterableIterator<Uint8Array> {
  const each = parts[Symbol.iterator]();
  const body: AsyncIterableIterator<Uint8Array> = {
    next: () => Promise.resolve(each.next()),
    [Symbol.asyncIterator]: () => body,
  };
  return body;
}

/** `http`, with each request asked again after each of `waits` where the answer is one that passes. */
export function patient(http: Http, waits: readonly number[], silent = SILENT): Http {
  return {
    async request(asked) {
      /* what is sent is read once and sent with every try */
      const sent: Uint8Array[] = [];
      if (asked.body) {
        for await (const part of asked.body) {
          sent.push(part);
        }
      }
      for (let n = 0; ; n++) {
        const last = n >= waits.length;
        try {
          const answer = await once(http, { ...asked, ...(asked.body ? { body: given(sent) } : {}) }, silent);
          if (last || !passing(answer.statusCode)) {
            return answer;
          }
          log.warn('worker', `The repository was answered with ${answer.statusCode}, and is asked for again`);
        } catch (error) {
          if (last) {
            throw error;
          }
          log.warn('worker', 'The repository was not answered, and is asked for again', error);
        }
        await new Promise(done => setTimeout(done, waits[n]));
      }
    },
  };
}
