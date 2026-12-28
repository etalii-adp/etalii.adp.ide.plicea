/* The Debug Adapter Protocol as the .NET tools speak it with netcoredbg (https://microsoft.github.io/debug-adapter-protocol/,
   https://github.com/Samsung/netcoredbg): each message a header that says how many bytes its JSON has, an empty line,
   and the JSON. A request is answered by a response with its sequence number; events come when the debugger has
   something to say. Nothing here starts a process: what writes to the debugger and what it wrote are handed in. */
import { nonEmpty } from '../../../../core/platform/present';
import { ignored } from '../../../../core/log';

/** A message of the protocol, as far as the tools read it. */
export interface DapMessage {
  readonly seq: number;
  readonly type: 'request' | 'response' | 'event';
  readonly command?: string;
  readonly event?: string;
  readonly request_seq?: number;
  readonly success?: boolean;
  readonly message?: string;
  readonly body?: unknown;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();
/* the end of a header: an empty line */
const HEADER_END = [13, 10, 13, 10];

/** A message as it is written: its header and its JSON. */
export function dapFrame(message: object): Uint8Array {
  const json = encoder.encode(JSON.stringify(message));
  const header = encoder.encode(`Content-Length: ${json.length}\r\n\r\n`);
  const frame = new Uint8Array(header.length + json.length);
  frame.set(header);
  frame.set(json, header.length);
  return frame;
}

/* where the empty line that ends a header starts in bytes, from an offset on; -1 where it is not there yet */
function headerEnd(bytes: Uint8Array): number {
  for (let at = 0; at + HEADER_END.length <= bytes.length; at++) {
    if (HEADER_END.every((byte, step) => bytes[at + step] === byte)) {
      return at;
    }
  }
  return -1;
}

/** Reads messages out of what a debugger writes, in pieces as they come: a message cut in two is read once the rest
    of it came. What is not a message of the protocol is skipped up to the next header. */
export class DapReader {
  private held = new Uint8Array(0);

  push(chunk: Uint8Array): DapMessage[] {
    const joined = new Uint8Array(this.held.length + chunk.length);
    joined.set(this.held);
    joined.set(chunk, this.held.length);
    this.held = joined;
    const read: DapMessage[] = [];
    for (;;) {
      const end = headerEnd(this.held);
      if (end < 0) {
        return read;
      }
      const header = decoder.decode(this.held.subarray(0, end));
      const length = Number(/Content-Length:\s*(\d+)/i.exec(header)?.[1] ?? Number.NaN);
      const start = end + HEADER_END.length;
      if (!Number.isFinite(length)) {
        this.held = this.held.subarray(start);
        continue;
      }
      if (this.held.length < start + length) {
        return read;
      }
      const json = decoder.decode(this.held.subarray(start, start + length));
      this.held = this.held.subarray(start + length);
      try {
        read.push(JSON.parse(json) as DapMessage);
      } catch (error) {
        /* a message that is no JSON is left out */ ignored('ide-debug/dap')(error);
      }
    }
  }
}

/** A debugger spoken to: requests answered by their responses, and the events it tells. */
export class DapClient {
  private seq = 1;
  private readonly waiting = new Map<number, { done: (body: unknown) => void; refuse: (error: Error) => void }>();
  private readonly reader = new DapReader();

  private readonly write: (frame: Uint8Array) => void;
  private readonly told: (event: string, body: unknown) => void;

  constructor(write: (frame: Uint8Array) => void, told: (event: string, body: unknown) => void) {
    this.write = write;
    this.told = told;
  }

  /** hands it what the debugger wrote */
  heard(chunk: Uint8Array): void {
    for (const message of this.reader.push(chunk)) {
      if (message.type === 'event' && message.event) {
        this.told(message.event, message.body);
      } else if (message.type === 'response' && message.request_seq !== undefined) {
        const one = this.waiting.get(message.request_seq);
        if (!one) {
          continue;
        }
        this.waiting.delete(message.request_seq);
        if (message.success) {
          one.done(message.body);
        } else {
          one.refuse(new Error(nonEmpty(message.message) ?? `The debugger refused ${message.command ?? 'a request'}.`));
        }
      } else if (message.type === 'request' && message.command) {
        /* a request of the debugger's own, as to run a program in a terminal, is answered as done: the program is
           started by the debugger here */
        this.write(
          dapFrame({
            seq: this.seq++,
            type: 'response',
            request_seq: message.seq,
            success: true,
            command: message.command,
          }),
        );
      }
    }
  }

  /** asks the debugger, and answers with the body of its response */
  ask<T = unknown>(command: string, args?: object): Promise<T> {
    const seq = this.seq++;
    return new Promise<T>((done, refuse) => {
      this.waiting.set(seq, {
        done: body => {
          done(body as T);
        },
        refuse,
      });
      this.write(dapFrame({ seq, type: 'request', command, ...(args ? { arguments: args } : {}) }));
    });
  }

  /** refuses every request that waits, as when the debugger ended */
  ended(why: string): void {
    for (const one of this.waiting.values()) {
      one.refuse(new Error(why));
    }
    this.waiting.clear();
  }
}
