/* What the clients of a WebSocket, TCP and UDP share: a request sent over a connection of its own, which listens for
   what it waits for and closes, and the log of what was said. */
import type { SocketAsked, SocketOpened, ToolCallIo } from '../../../../../core/platform/service/tool-service';
import type { Body, Exchanged, Said } from '../format/answer';
import { asText, bytesOf, toBase64 } from '../format/bytes';
import type { Message } from '../document';

/** What was sent or received, as a page and the checks read it. */
export function bodyOf(data: string | Uint8Array, type?: string): Body {
  const kind = type ? { type } : {};
  if (typeof data === 'string') {
    return { text: data, size: new TextEncoder().encode(data).length, ...kind };
  }
  const text = asText(data);
  return text === undefined
    ? { base64: toBase64(data), size: data.length, ...kind }
    : { text, size: data.length, ...kind };
}
export const noteOf = (text: string): Body => ({ text, size: 0 });

/** When a request over a connection has what it waits for: a number of messages, a while in which nothing more came
    after the first, or the other side closed it. */
export interface Until {
  readonly answers?: number;
  readonly quietMs?: number;
}
/** The most that is kept of what one connection receives. */
export const MOST_HEARD = 5_000_000;

/** Sends messages over a connection of their own and answers what was received. A connection that could not be made is
    refused; one over which nothing was received is an answer that is not good. */
export async function talked(
  io: ToolCallIo,
  asked: SocketAsked,
  messages: readonly Message[],
  until: Until,
  /* TCP is a stream: what came of it in several pieces is one answer */
  joined = false,
): Promise<Exchanged> {
  const sending = messages.map(bytesOf);
  const started = performance.now();
  const since = (): number => Math.round((performance.now() - started) * 10) / 10;
  const log: Said[] = [];
  const heard: Array<string | Uint8Array> = [];
  let size = 0;
  let first: number | undefined;
  let done = (): void => undefined;
  const over = new Promise<void>(resolve => {
    done = resolve;
  });
  let quiet: ReturnType<typeof setTimeout> | undefined;
  let cut = false as boolean;
  const socket: SocketOpened = await io.open(asked, {
    heard: data => {
      if (size > MOST_HEARD) {
        return;
      }
      first ??= since();
      const body = bodyOf(data);
      size += body.size;
      heard.push(data);
      log.push({ at: since(), way: 'heard', body });
      cut = size > MOST_HEARD;
      if (cut || (until.answers !== undefined && heard.length >= until.answers)) {
        done();
      } else if (until.quietMs !== undefined) {
        clearTimeout(quiet);
        quiet = setTimeout(done, until.quietMs);
      }
    },
    closed: why => {
      log.push({ at: since(), way: 'note', body: noteOf(why ? `Closed: ${why}` : 'Closed by the other side') });
      done();
    },
  });
  const connect = since();
  log.unshift({ at: connect, way: 'note', body: noteOf(`Connected${socket.said ? ` ${socket.said}` : ''}`) });
  for (const data of sending) {
    socket.send(data);
    log.push({ at: since(), way: 'sent', body: bodyOf(data) });
  }
  const timer = setTimeout(done, until.answers === 0 ? 0 : asked.timeoutMs);
  await over;
  clearTimeout(timer);
  clearTimeout(quiet);
  const all = since();
  socket.close();
  const received = joined ? (heard.length ? [bodyOf(whole(heard))] : []) : heard.map(data => bodyOf(data));
  const wants = until.answers ?? 1;
  return {
    status: heard.length ? 'answered' : 'no answer',
    good: received.length >= wants,
    address: asked.address,
    received,
    took: { connect, ...(first === undefined ? {} : { first }), all },
    log: [...log],
    ...(cut ? { cut } : {}),
  };
}
/* pieces of a stream as one */
function whole(pieces: ReadonlyArray<string | Uint8Array>): Uint8Array {
  const bytes = pieces.map(piece => (typeof piece === 'string' ? new TextEncoder().encode(piece) : piece));
  const all = new Uint8Array(bytes.reduce((sum, one) => sum + one.length, 0));
  let at = 0;
  for (const one of bytes) {
    all.set(one, at);
    at += one.length;
  }
  return all;
}
