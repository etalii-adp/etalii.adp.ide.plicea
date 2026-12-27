/* A kernel a Jupyter server runs (etalii.adp spec 123, FR-037, research R4, R6 and R7): spoken to with the messages of
   the Jupyter messaging protocol 5.3, as a Jupyter server passes them over the WebSocket of a kernel's channels, the
   channel named in each. The wire that carries them is handed in: in a notebook's page it is the tool's service, which
   holds the socket and the token; in the service it is the socket itself. What a run says comes back as the output
   messages of protocol.ts, and the run ends once the kernel replied to it and said it is idle again. */
import { newShortGuid } from '../../../../core/platform/ids';
import type { Kernel, KernelSpec, Ran, Status } from './kernel';
import { messageOf, type OutputMessage } from './protocol';

/* one message of the protocol as the WebSocket of a Jupyter server carries it */
export interface WireMessage {
  readonly channel: 'shell' | 'iopub' | 'stdin' | 'control';
  readonly header: { readonly msg_id: string; readonly msg_type: string } & Readonly<Record<string, unknown>>;
  readonly parent_header: Readonly<Record<string, unknown>>;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly content: unknown;
}

/* what carries the messages of one kernel, and asks its server what the protocol leaves to it */
export interface KernelWire {
  send: (message: WireMessage) => void | Promise<void>;
  /* tells every message that arrives, until what it answers is called */
  heard: (message: (one: WireMessage) => void) => () => void;
  /* tells that the kernel ended, or the way to it did */
  ended: (gone: (why: string) => void) => () => void;
  interrupt: () => Promise<void>;
  restart: () => Promise<void>;
  shutdown: () => Promise<void>;
}

/* the statuses a kernel says on iopub, as this library names them */
const STATUS_OF: Readonly<Record<string, Status>> = {
  starting: 'starting',
  restarting: 'starting',
  idle: 'idle',
  busy: 'busy',
  dead: 'dead',
};

/* what a run waits for: the reply to it, and the kernel idle after it */
interface Pending {
  readonly out: (message: OutputMessage) => void;
  reply?: Ran;
  idle: boolean;
  readonly done: (ran: Ran) => void;
}

const ABORTED: Ran = { status: 'aborted', count: null };

/** A message of the protocol, made to be sent on a channel. */
export function made(
  session: string,
  channel: WireMessage['channel'],
  type: string,
  content: unknown,
  parent: Readonly<Record<string, unknown>> = {},
): WireMessage {
  return {
    channel,
    header: {
      msg_id: newShortGuid(),
      msg_type: type,
      session,
      username: 'plicea',
      date: new Date().toISOString(),
      version: '5.3',
    },
    parent_header: parent,
    metadata: {},
    content,
  };
}

/** A kernel of a Jupyter server, over the wire that carries its messages. */
export function remoteKernel(spec: KernelSpec, wire: KernelWire): Kernel {
  const session = newShortGuid();
  const watchers = new Set<(status: Status) => void>();
  const pending = new Map<string, Pending>();
  let status: Status = 'idle';
  const set = (now: Status): void => {
    if (now !== status) {
      status = now;
      for (const one of watchers) {
        one(now);
      }
    }
  };
  /* every run that waits ends as aborted, as when the kernel restarts or ends */
  const abortAll = (): void => {
    for (const one of pending.values()) {
      one.done(ABORTED);
    }
    pending.clear();
  };
  const settle = (id: string, one: Pending): void => {
    if (one.reply && one.idle) {
      pending.delete(id);
      one.done(one.reply);
    }
  };
  wire.heard(message => {
    const parent = typeof message.parent_header['msg_id'] === 'string' ? message.parent_header['msg_id'] : '';
    const one = pending.get(parent);
    const type = message.header.msg_type;
    const content = (message.content ?? {}) as Readonly<Record<string, unknown>>;
    if (type === 'status') {
      const said = STATUS_OF[String(content['execution_state'])];
      if (said) {
        set(said);
      }
      if (one && content['execution_state'] === 'idle') {
        one.idle = true;
        settle(parent, one);
      }
      return;
    }
    if (!one) {
      return;
    }
    if (message.channel === 'shell' && type === 'execute_reply') {
      const ranStatus = content['status'] === 'ok' ? 'ok' : content['status'] === 'aborted' ? 'aborted' : 'error';
      const count = typeof content['execution_count'] === 'number' ? content['execution_count'] : null;
      one.reply = { status: ranStatus, count };
      settle(parent, one);
      return;
    }
    if (message.channel === 'stdin' && type === 'input_request') {
      /* a cell that asks for input is answered with an empty line, and told why (research R4) */
      one.out({ type: 'stream', name: 'stderr', text: 'Plicea answers input() with an empty line.\n' });
      void wire.send(made(session, 'stdin', 'input_reply', { value: '' }, message.header));
      return;
    }
    const output = messageOf({ msg_type: type, content: message.content });
    if (output) {
      one.out(output);
    }
  });
  wire.ended(why => {
    set('dead');
    for (const one of pending.values()) {
      one.out({ type: 'stream', name: 'stderr', text: `${why}\n` });
    }
    abortAll();
  });
  return {
    spec,
    status: () => status,
    watch(changed) {
      watchers.add(changed);
      return () => {
        watchers.delete(changed);
      };
    },
    execute(code, out) {
      const request = made(session, 'shell', 'execute_request', {
        code,
        silent: false,
        store_history: true,
        user_expressions: {},
        allow_stdin: true,
        stop_on_error: true,
      });
      return new Promise<Ran>((done, refuse) => {
        pending.set(request.header.msg_id, { out, idle: false, done });
        Promise.resolve(wire.send(request)).catch((error: unknown) => {
          pending.delete(request.header.msg_id);
          refuse(error instanceof Error ? error : new Error(String(error)));
        });
      });
    },
    interrupt: () => wire.interrupt(),
    async restart() {
      abortAll();
      set('starting');
      await wire.restart();
    },
    async shutdown() {
      abortAll();
      await wire.shutdown();
      set('dead');
    },
  };
}
