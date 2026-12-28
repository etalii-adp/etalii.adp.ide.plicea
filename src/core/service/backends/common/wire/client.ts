/* The near end of the wire: a backend that reaches its service with protobuf messages over one connection. Every
   message is an envelope: a hello to open, a request and its response by one id, a cancel, an event for what changed,
   and a ping to see that the other side is there. A request that got no answer is sent again under the same id when the
   connection is back, so a command is carried out once. */
import {
  create,
  fromBinary,
  toBinary,
  type DescMessage,
  type DescMethodUnary,
  type MessageInitShape,
  type MessageShape,
} from '@bufbuild/protobuf';
import {
  methodName,
  Refused,
  StateSignal,
  Unreachable,
  type Backend,
  type BackendState,
  type CallOptions,
} from '../../../../storage/backend';
import { EnvelopeSchema, type Event } from '../../../../storage/gen/adp/storage/v1/envelope_pb';
import { newCallId } from '../../../../storage/ids';
import { Listeners } from '../../../../storage/listeners';
import type { Socket } from './socket';

/* the version of the envelope both sides speak */
export const PROTOCOL = 2;

export interface WireOptions {
  /* how long a call may take before it counts as not answered */
  limitMs: number;
  /* how long to wait before connecting again, longer each time; after the last one the storage counts as offline, and
     the last wait repeats */
  retryMs: number[];
  /* how often an idle connection is checked, and how long the answer may take; 0 leaves it out */
  pingMs: number;
  pongMs: number;
  /* the token of the sign-in, for a service that has accounts: sent with every hello, as it is at that moment */
  session: () => string;
}
export const wireDefaults: WireOptions = {
  limitMs: 8000,
  retryMs: [150, 400, 1000, 2500],
  pingMs: 15000,
  pongMs: 5000,
  session: () => '',
};

interface Waiting {
  bytes: Uint8Array;
  done: (answer: Uint8Array) => void;
  fail: (reason: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/* how many calls of a page wait for their answer; while any does, the page's root says so (data-storage-waiting),
   which is how a test knows that what it reads is what the storage answered */
let asked = 0;
function waitingFor(by: number): void {
  asked += by;
  if (typeof document !== 'undefined') {
    document.documentElement.toggleAttribute('data-storage-waiting', asked > 0);
  }
}

/* The backend that a page reaches the program through, over a socket: it sends the calls and gives the answers and
   the events back. */
export class Wire implements Backend {
  private readonly signal = new StateSignal('connecting');
  private readonly listeners = new Listeners<[event: Event]>();
  private readonly waiting = new Map<string, Waiting>();
  private readonly options: WireOptions;
  private socket: Socket | null = null;
  private greeted = false;
  private failures = 0;
  private closed = false;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private ping: ReturnType<typeof setInterval> | undefined;
  private pong: ReturnType<typeof setTimeout> | undefined;

  readonly name: string;
  private readonly connect: () => Socket;

  constructor(name: string, connect: () => Socket, options: Partial<WireOptions> = {}) {
    this.name = name;
    this.connect = connect;

    this.options = { ...wireDefaults, ...options };
    this.open();
  }

  call<I extends DescMessage, O extends DescMessage>(
    method: DescMethodUnary<I, O>,
    request: MessageInitShape<I>,
    options?: CallOptions,
  ): Promise<MessageShape<O>> {
    const id = options?.id ?? newCallId();
    const limitMs = options?.limitMs ?? this.options.limitMs;
    const bytes = this.envelope({
      case: 'request',
      value: {
        id,
        method: methodName(method),
        message: toBinary(method.input, create(method.input, request)),
        limitMs,
      },
    });
    waitingFor(1);
    return new Promise<Uint8Array>((done, fail) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        if (this.greeted) {
          this.socket?.send(this.envelope({ case: 'cancel', value: { id } }));
        }
        fail(new Unreachable());
      }, limitMs);
      this.waiting.set(id, { bytes, done, fail, timer });
      if (this.greeted) {
        this.socket?.send(bytes);
      }
    })
      .finally(() => {
        waitingFor(-1);
      })
      .then(answer => fromBinary(method.output, answer));
  }
  watch(listener: (event: Event) => void): () => void {
    return this.listeners.add(listener);
  }
  get state(): BackendState {
    return this.signal.state;
  }
  onState(listener: (state: BackendState) => void): () => void {
    return this.signal.on(listener);
  }
  close(): void {
    this.closed = true;
    clearTimeout(this.retry);
    clearInterval(this.ping);
    clearTimeout(this.pong);
    this.socket?.close();
    for (const [, waiting] of this.waiting) {
      clearTimeout(waiting.timer);
      waiting.fail(new Unreachable());
    }
    this.waiting.clear();
  }

  private envelope(kind: NonNullable<MessageInitShape<typeof EnvelopeSchema>['kind']>): Uint8Array {
    return toBinary(EnvelopeSchema, create(EnvelopeSchema, { kind }));
  }

  private open(): void {
    if (this.closed) {
      return;
    }
    let socket: Socket;
    try {
      socket = this.connect();
    } catch {
      this.lost(null);
      return;
    }
    this.socket = socket;
    this.greeted = false;
    socket.onopen = () => {
      socket.send(
        this.envelope({ case: 'hello', value: { protocol: PROTOCOL, peer: 'page', session: this.options.session() } }),
      );
    };
    socket.onmessage = data => {
      if (socket === this.socket) {
        this.receive(data);
      }
    };
    socket.onclose = () => {
      this.lost(socket);
    };
  }

  private lost(socket: Socket | null): void {
    if (this.closed || socket !== this.socket) {
      return;
    }
    this.socket = null;
    this.greeted = false;
    clearInterval(this.ping);
    clearTimeout(this.pong);
    const waits = this.options.retryMs;
    const wait = waits[Math.min(this.failures, waits.length - 1)] ?? 1000;
    this.failures++;
    const offline = this.failures >= waits.length;
    this.signal.set(offline ? 'offline' : 'connecting');
    /* once the storage counts as offline, what waits for an answer is told so at once; it is asked again by whoever
       still wants it when the storage is back */
    if (offline) {
      for (const [, waiting] of this.waiting) {
        clearTimeout(waiting.timer);
        waiting.fail(new Unreachable());
      }
      this.waiting.clear();
    }
    this.retry = setTimeout(() => {
      this.open();
    }, wait);
  }

  private receive(data: Uint8Array): void {
    let kind;
    try {
      kind = fromBinary(EnvelopeSchema, data).kind;
    } catch {
      this.socket?.close();
      return;
    }
    if (kind.case === 'hello') {
      if (kind.value.protocol !== PROTOCOL) {
        this.closed = true;
        this.signal.set('offline');
        this.socket?.close();
        return;
      }
      this.greeted = true;
      this.failures = 0;
      /* what was asked and not answered goes out again, under the ids it had */
      for (const [, waiting] of this.waiting) {
        this.socket?.send(waiting.bytes);
      }
      this.signal.set('ready');
      this.watchOver();
    } else if (kind.case === 'response') {
      const pending = this.waiting.get(kind.value.id);
      const { outcome } = kind.value;
      if (!pending) {
        return;
      }
      this.waiting.delete(kind.value.id);
      clearTimeout(pending.timer);
      if (outcome.case === 'result') {
        pending.done(outcome.value);
      } else if (outcome.case === 'refusal') {
        pending.fail(
          new Refused(outcome.value.code, outcome.value.message, outcome.value.actionLabel, outcome.value.actionMethod),
        );
      } else {
        pending.fail(new Error(outcome.case === 'fault' ? outcome.value.message : 'The storage gave no answer.'));
      }
    } else if (kind.case === 'event') {
      this.listeners.tell(kind.value);
    } else if (kind.case === 'ping') {
      this.socket?.send(this.envelope({ case: 'pong', value: { nonce: kind.value.nonce } }));
    } else if (kind.case === 'pong') {
      clearTimeout(this.pong);
    }
  }

  /* an idle connection is asked now and then whether the other side is still there */
  private watchOver(): void {
    clearInterval(this.ping);
    if (!this.options.pingMs) {
      return;
    }
    let nonce = 0;
    this.ping = setInterval(() => {
      const socket = this.socket;
      if (!socket) {
        return;
      }
      socket.send(this.envelope({ case: 'ping', value: { nonce: ++nonce } }));
      clearTimeout(this.pong);
      this.pong = setTimeout(() => {
        socket.close();
      }, this.options.pongMs);
    }, this.options.pingMs);
  }
}
